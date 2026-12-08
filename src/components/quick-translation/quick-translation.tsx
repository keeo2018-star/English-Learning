'use client';
import {createContext,useCallback,useContext,useEffect,useLayoutEffect,useRef,useState,type ReactNode} from 'react';
import {createPortal} from 'react-dom';
import {Button} from '@/components/ui/button';
import {IconButton} from '@/components/ui/icon';
import {ImeInput} from '@/components/ui/ime-field';
import {imeBlocksSubmit} from '@/lib/ime';
import {PronunciationControl} from '@/components/dictionary/pronunciation-control';
import {captureKey} from '@/lib/add-editor';
import {aiStatus,requestTranslation,type AiStatus} from '@/lib/ai-client';
import {selectionQuery,selectionContext,selectionLanguage,wordAt,type QuickInput,type QuickResult} from '@/lib/quick-translation';
import {learningLanguages,targetText,type LearningCollection} from '@/lib/collections';
import {primaryMeaning} from '@/lib/learning-quality';
import type {RelatedInput} from '@/components/dictionary/related-words';
import styles from './quick-translation.module.css';
export type QuickScope={collection?:LearningCollection;onSave?:(input:RelatedInput)=>Promise<void>;savedWords?:string[];onOpenDictionary?:(word:string,meaning:string)=>void};
type Entry={query:string;context:string;source:QuickInput['source'];scope:QuickScope;anchor:DOMRect;origin:HTMLElement;manual?:boolean;fromManual?:boolean;focus?:boolean;returnFocus?:HTMLElement};
type Controller={scopes:WeakMap<Element,QuickScope>;open:(scope?:QuickScope)=>void};
const Context=createContext<Controller|null>(null);
export const useQuickTranslation=()=>useContext(Context);
const cache=new Map<string,QuickResult>();
export function QuickTranslationScope({children,...scope}:QuickScope&{children:ReactNode}){
 const api=useContext(Context),ref=useRef<HTMLDivElement>(null);
 useLayoutEffect(()=>{const el=ref.current;if(el&&api){api.scopes.set(el,scope);return()=>{api.scopes.delete(el);};}});
 return <div ref={ref} data-quick-scope className={styles.scope}>{children}</div>;
}
export function QuickTranslationAction(){const api=useContext(Context);if(!api)return null;return <button type="button" className={`${styles.action} ${styles.keyboardAction}`} aria-label="Translate selected text" onClick={()=>api.open()}>Translate selection</button>;}
function eligible(element:Element|null){return element?.closest<HTMLElement>('[data-quick-text]')||null;}
function snippet(scope:QuickScope,manual=false):Entry|null{
 const selection=window.getSelection();if(!selection?.anchorNode||!manual&&document.activeElement?.matches('input,textarea,[contenteditable=true]'))return null;
 const origin=eligible(selection.anchorNode.parentElement),end=eligible(selection.focusNode?.parentElement||null);
 const modal=[...document.querySelectorAll('dialog[open]')].at(-1);
 if(!origin||end!==origin||!origin.getClientRects().length||modal&&!modal.contains(origin)||origin.closest('[data-quick-block="true"],input,textarea,[contenteditable="true"],[hidden],.wb-quick-popup'))return null;
 if(origin.closest('a,button')&&!origin.hasAttribute('data-quick-interactive'))return null;
 const query=selectionQuery(selection.isCollapsed&&manual?wordAt(selection.anchorNode.textContent||'',selection.anchorOffset,origin.lang||scope.collection?.target_language||'en'):selection.toString());
 if(!query||!selection.rangeCount)return null;
 const range=selection.getRangeAt(0),anchor=range.getBoundingClientRect();if(!anchor.width&&!manual)return null;
 return {query,context:selectionContext(origin.textContent||'',query),source:selectionLanguage(origin.closest('[lang]')?.getAttribute('lang')||undefined,scope.collection?.target_language||'en'),scope,anchor,origin};
}
export function QuickTranslationProvider({children,resetKey='',onOpenDictionary,...scope}:Omit<QuickScope,'onOpenDictionary'>&{children:ReactNode;resetKey?:string;onOpenDictionary:(word:string,meaning:string,scope:QuickScope)=>void}){
 const [scopes]=useState(()=>new WeakMap<Element,QuickScope>()),scopeRef=useRef(scope);
 const [entry,setEntry]=useState<Entry|null>(null),[result,setResult]=useState<QuickResult|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false),[attempt,setAttempt]=useState(0),[status,setStatus]=useState<AiStatus|null>(null),[saved,setSaved]=useState(false),[saving,setSaving]=useState(false),[saveError,setSaveError]=useState(''),[draft,setDraft]=useState(''),[viewportRevision,setViewportRevision]=useState(0);
 const active=useRef<AbortController|null>(null),saveActive=useRef(false),requestId=useRef(''),popup=useRef<HTMLDivElement>(null),input=useRef<HTMLInputElement>(null),entryRef=useRef(entry);
 useLayoutEffect(()=>{entryRef.current=entry;scopeRef.current=scope;});
 const close=()=>{active.current?.abort();const previous=entryRef.current?.returnFocus;if(previous?.isConnected&&popup.current?.contains(document.activeElement))previous.focus({preventScroll:true});setEntry(null);};
 const findScope=useCallback((origin?:Element|null)=>{const root=origin?.closest('[data-quick-scope]');return root?scopes.get(root)||scopeRef.current:scopeRef.current;},[scopes]);
 function accept(next:Entry){active.current?.abort();setEntry(next);setBusy(false);setResult(null);setError('');setSaved(false);setSaveError('');setStatus(null);setDraft(next.query);requestId.current=crypto.randomUUID();}
 const api:Controller={scopes,open:()=>{
  const selection=window.getSelection(),origin=selection?.anchorNode?.parentElement,next=snippet(findScope(origin),true);
  if(next){accept({...next,focus:true,returnFocus:document.activeElement instanceof HTMLElement?document.activeElement:undefined});return;}
  const originNode=document.activeElement instanceof HTMLElement?document.activeElement:document.body;
  accept({query:'',context:'',source:scopeRef.current.collection?.target_language||'en',scope:findScope(originNode),anchor:originNode.getBoundingClientRect(),origin:originNode,manual:true,fromManual:true,returnFocus:originNode});
 }};
 useEffect(()=>{
  let timer:ReturnType<typeof setTimeout>|undefined;
  const changed=()=>{clearTimeout(timer);timer=setTimeout(()=>{
   const selection=window.getSelection();if(selection?.isCollapsed||!selection?.toString().trim())return;
   const next=snippet(findScope(selection.anchorNode?.parentElement));
   if(next&&(!entryRef.current||next.query!==entryRef.current.query||next.origin!==entryRef.current.origin))accept(next);
  },240);};
  const key=(event:KeyboardEvent)=>{if(event.key==='Escape'&&!event.isComposing&&event.keyCode!==229&&entryRef.current){event.preventDefault();event.stopPropagation();const previous=entryRef.current.origin;close();if(previous.matches('button'))previous.focus({preventScroll:true});}};
  const outside=(event:PointerEvent)=>{clearTimeout(timer);if(entryRef.current&&!popup.current?.contains(event.target as Node))close();};
  const scroll=(event:Event)=>{clearTimeout(timer);if(event.type==='resize'||entryRef.current?.manual||entryRef.current?.fromManual){setViewportRevision(value=>value+1);return;}if(entryRef.current&&!popup.current?.contains(event.target as Node))close();};
  document.addEventListener('selectionchange',changed);document.addEventListener('pointerdown',outside,true);document.addEventListener('keydown',key,true);window.addEventListener('scroll',scroll,true);window.addEventListener('resize',scroll);window.visualViewport?.addEventListener('resize',scroll);
  return()=>{clearTimeout(timer);active.current?.abort();document.removeEventListener('selectionchange',changed);document.removeEventListener('pointerdown',outside,true);document.removeEventListener('keydown',key,true);window.removeEventListener('scroll',scroll,true);window.removeEventListener('resize',scroll);window.visualViewport?.removeEventListener('resize',scroll);};
 },[findScope]);
 useEffect(()=>{active.current?.abort();queueMicrotask(()=>setEntry(null));},[resetKey,scope.collection?.id]);
 useEffect(()=>{
  if(!entry?.query)return;
  const controller=new AbortController();active.current=controller;
  const target=entry.scope.collection?.target_language||'en',explanation=entry.scope.collection?.explanation_language||'zh-CN';
  const body:QuickInput={query:entry.query,context:entry.context,source:entry.source,target,explanation},key=JSON.stringify(body);
  void aiStatus().then(value=>{if(!controller.signal.aborted)setStatus(value);});
  queueMicrotask(()=>{if(!controller.signal.aborted){setBusy(true);setError('');}});
  const hit=cache.get(key);
  void (hit?Promise.resolve(hit):fetch('/api/quick-translation',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.any([controller.signal,AbortSignal.timeout(18000)])}).then(async response=>{const data=await response.json();if(!response.ok||!data.result)throw Error(data.message||'Translation unavailable. Try again.');return data.result as QuickResult;})).then(value=>{
   if(controller.signal.aborted)return;
   if(!selectionQuery(value.word)||!targetText(value.word,target,120)||!targetText(value.meaning,explanation,300)||!targetText(value.fullMeaning,explanation,2000)||!['dictionary','translation'].includes(value.source)||typeof value.meaning!=='string'||!value.meaning.trim()||value.meaning.length>300||typeof value.fullMeaning!=='string'||value.fullMeaning.length>2000||/[<>\x00-\x08]/.test(value.meaning))throw Error('No reliable meaning found.');
   if(cache.size>=120)cache.delete(cache.keys().next().value!);cache.set(key,value);setResult(value);
  }).catch(error=>{if(!controller.signal.aborted)setError(error instanceof Error?error.message:'Translation unavailable. Try again.');}).finally(()=>{if(!controller.signal.aborted)setBusy(false);});
  return()=>{controller.abort();};
 },[entry,attempt]);
 useLayoutEffect(()=>{
  const node=popup.current;if(!node||!entry)return;
  if(typeof node.showPopover==='function')node.showPopover();
  const viewport=window.visualViewport,owner=entry.origin.closest('dialog'),bounds=owner?.getBoundingClientRect(),header=owner?.querySelector('.wb-sheet-header')?.getBoundingClientRect();
  const left=Math.max(viewport?.offsetLeft||0,bounds?.left||0),top=Math.max(viewport?.offsetTop||0,header?header.bottom+4:0),
   right=Math.min((viewport?.offsetLeft||0)+(viewport?.width||innerWidth),bounds?.right||innerWidth),
   bottom=Math.min((viewport?.offsetTop||0)+(viewport?.height||innerHeight),bounds?.bottom||innerHeight),width=right-left,height=bottom-top;
  node.style.maxWidth=Math.max(120,width-24)+'px';node.style.maxHeight=Math.max(120,height-32)+'px';
  const r=node.getBoundingClientRect(),x=Math.max(left+12,Math.min(entry.anchor.left,left+width-r.width-12)),below=entry.anchor.bottom+12;
  const y=below+r.height<top+height-16?below:Math.max(top+12,Math.min(entry.anchor.top-r.height-12,top+height-r.height-12));
  node.style.left=x+'px';node.style.top=y+'px';
 },[entry,result,busy,error,saving,saveError,status,viewportRevision]);
 useLayoutEffect(()=>{if(entry?.manual)input.current?.focus({preventScroll:true});else if(entry?.focus)popup.current?.focus({preventScroll:true});},[entry]);
 async function contextual(){
  if(!entry||busy||!status?.available)return;
  active.current?.abort();const controller=new AbortController();active.current=controller;setBusy(true);setError('');
  try{const collection=entry.scope.collection;const data=await requestTranslation({q:entry.query,source:entry.source,target:collection?.target_language||'en',explanation:collection?.explanation_language||'zh-CN',context:entry.context,level:collection?.proficiency_level||'unspecified'},controller.signal),candidate=data.candidates.find(item=>item.id===data.recommendedCandidateId)||data.candidates[0];
   if(!controller.signal.aborted&&candidate)setResult({word:candidate.english,meaning:primaryMeaning(candidate.meaning,130),fullMeaning:candidate.meaning,source:'ai'});
  }catch(error){if(!controller.signal.aborted)setError(error instanceof Error?error.message:'AI context unavailable.');}finally{if(!controller.signal.aborted)setBusy(false);}
 }
 async function save(){
  if(!entry||!result||!entry.scope.onSave||saveActive.current||saved)return;
  saveActive.current=true;setSaving(true);setSaveError('');const current=entry;
  try{await entry.scope.onSave({word:result.word,meaning:result.fullMeaning,example:'',item_type:/\s/u.test(result.word)?'expression':'word',request_id:requestId.current});if(entryRef.current===current)setSaved(true);}
  catch(error){if(entryRef.current===current)setSaveError(error instanceof Error?error.message:'Could not save. Try again.');}
  finally{saveActive.current=false;setSaving(false);}
 }
 const known=!!result&&entry?.scope.savedWords?.some(word=>captureKey(word)===captureKey(result.word));
 const portal=entry?.origin.closest('dialog')||typeof document!=='undefined'&&document.body;
 return <Context.Provider value={api}>{children}{entry&&portal&&createPortal(<div ref={popup} className={`${styles.popup} wb-quick-popup`} popover="manual" role="dialog" tabIndex={-1} aria-label="Quick translation" aria-modal="false">
  <div className={styles.header}><strong lang={entry.source}>{entry.query||'Translate a word or phrase'}</strong><IconButton icon="close" label="Close quick translation" onClick={close}/></div>
  {entry.manual&&<form onSubmit={event=>{event.preventDefault();if(imeBlocksSubmit(event.currentTarget,event.timeStamp))return;const query=selectionQuery(draft);if(query)accept({...entry,query,manual:false,source:selectionLanguage(/[\p{Script=Han}]/u.test(query)?'zh':entry.source,entry.source)});}}><ImeInput ref={input} aria-label="Text to translate" autoCapitalize="none" value={draft} onValueChange={setDraft} maxLength={120}/><Button type="submit" size="small">Translate</Button></form>}
  {busy&&<p role="status">Looking up meaning…</p>}
  {result&&<><p lang={entry.scope.collection?.explanation_language||'zh-CN'}>{result.meaning}</p>{captureKey(result.word)!==captureKey(entry.query)&&<small>{learningLanguages[entry.scope.collection?.target_language||'en'].label}: {result.word}</small>}<small>{result.source==='ai'?'AI-assisted contextual meaning':result.source==='dictionary'?'Dictionary meaning':'Translation · context may vary'}</small>
   <div className={styles.tools}><PronunciationControl text={result.word} language={entry.scope.collection?.target_language||'en'} utility/><Button variant="ghost" size="small" compactSurface onClick={()=>{const selected=entry.scope;close();if(selected.onOpenDictionary)selected.onOpenDictionary(result.word,result.fullMeaning);else onOpenDictionary(result.word,result.fullMeaning,selected);}}>Open Dictionary</Button>
   {entry.scope.onSave&&<Button variant="secondary" size="small" compactSurface disabled={saving||saved||known} onClick={()=>void save()}>{saved||known?'Saved':saving?'Saving…':'Save to Library'}</Button>}</div></>}
  {error&&<p role="status">{error}<Button size="small" variant="ghost" compactSurface disabled={busy} onClick={()=>setAttempt(value=>value+1)}>Retry translation</Button></p>}
  {saveError&&<p role="status">{saveError}</p>}
  {entry.context&&status?.available&&<button type="button" className={styles.action} disabled={busy} onClick={()=>void contextual()}>Use sentence context · AI</button>}
 </div>,portal)}</Context.Provider>;
}
