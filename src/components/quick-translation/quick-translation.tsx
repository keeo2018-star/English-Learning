'use client';
import {createContext,useCallback,useContext,useEffect,useLayoutEffect,useRef,useState,type ReactNode} from 'react';
import {createPortal} from 'react-dom';
import {Button} from '@/components/ui/button';
import {Icon,IconButton} from '@/components/ui/icon';
import {ImeInput} from '@/components/ui/ime-field';
import {imeBlocksSubmit} from '@/lib/ime';
import {PronunciationControl} from '@/components/dictionary/pronunciation-control';
import {captureKey} from '@/lib/add-editor';
import {aiStatus,requestTranslation,type AiStatus} from '@/lib/ai-client';
import {selectionQuery,selectionContext,contextualSelection,selectionLanguage,wordAt,type QuickInput,type QuickResult} from '@/lib/quick-translation';
import {learningLanguages,targetText,type LearningCollection} from '@/lib/collections';
import {quickPopoverPosition} from '@/lib/quick-popover';
import {primaryMeaning} from '@/lib/learning-quality';
import type {RelatedInput} from '@/components/dictionary/related-words';
import styles from './quick-translation.module.css';
export type QuickScope={collection?:LearningCollection;onSave?:(input:RelatedInput)=>Promise<void>;savedWords?:string[];onOpenDictionary?:(word:string,meaning:string)=>void;sense?:{word:string;meaning:string}};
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
 const [entry,setEntry]=useState<Entry|null>(null),[result,setResult]=useState<QuickResult|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false),[attempt,setAttempt]=useState(0),[status,setStatus]=useState<AiStatus|null>(null),[savedKeys,setSavedKeys]=useState<string[]>([]),[saving,setSaving]=useState(false),[saveError,setSaveError]=useState(''),[draft,setDraft]=useState(''),[viewportRevision,setViewportRevision]=useState(0),[contextOpen,setContextOpen]=useState(false),[contextResult,setContextResult]=useState<QuickResult|null>(null),[contextError,setContextError]=useState('');
 const contextualCache=useRef(new Map<string,QuickResult>());
 const active=useRef<AbortController|null>(null),saveActive=useRef(false),requestIds=useRef(new Map<string,string>()),popup=useRef<HTMLDivElement>(null),input=useRef<HTMLInputElement>(null),entryRef=useRef(entry);
 useLayoutEffect(()=>{entryRef.current=entry;scopeRef.current=scope;});
 const close=()=>{active.current?.abort();const previous=entryRef.current?.returnFocus;if(previous?.isConnected&&popup.current?.contains(document.activeElement))previous.focus({preventScroll:true});setEntry(null);};
 const findScope=useCallback((origin?:Element|null)=>{const root=origin?.closest('[data-quick-scope]');return root?scopes.get(root)||scopeRef.current:scopeRef.current;},[scopes]);
 function accept(next:Entry){active.current?.abort();setEntry(next);setBusy(false);setResult(null);setError('');setSavedKeys([]);requestIds.current.clear();setSaveError('');setStatus(null);setContextOpen(false);setContextResult(null);setContextError('');setDraft(next.query);}
 const api:Controller={scopes,open:()=>{
  const selection=window.getSelection(),origin=selection?.anchorNode?.parentElement,next=snippet(findScope(origin),true);
  if(next){accept({...next,focus:true,returnFocus:document.activeElement instanceof HTMLElement?document.activeElement:undefined});return;}
  const originNode=document.activeElement instanceof HTMLElement?document.activeElement:document.body;
  accept({query:'',context:'',source:scopeRef.current.collection?.target_language||'en',scope:findScope(originNode),anchor:originNode.getBoundingClientRect(),origin:originNode,manual:true,fromManual:true,returnFocus:originNode});
 }};
 useEffect(()=>{
  let timer:ReturnType<typeof setTimeout>|undefined,selecting=false,pendingSelection=false,touchHeld=false;
  const changed=()=>{clearTimeout(timer);if(selecting){pendingSelection=true;return;}timer=setTimeout(()=>{
   const selection=window.getSelection();if(selection?.isCollapsed||!selection?.toString().trim())return;
   const next=snippet(findScope(selection.anchorNode?.parentElement));
   if(next&&(!entryRef.current||next.query!==entryRef.current.query||next.origin!==entryRef.current.origin))accept(next);
  },240);};
  const key=(event:KeyboardEvent)=>{if(event.key==='Escape'&&!event.isComposing&&event.keyCode!==229&&entryRef.current){event.preventDefault();event.stopPropagation();const previous=entryRef.current.origin;close();if(previous.matches('button'))previous.focus({preventScroll:true});}};
  const outside=(event:PointerEvent)=>{clearTimeout(timer);if(popup.current?.contains(event.target as Node))return;selecting=true;pendingSelection=false;if(entryRef.current)close();};
  const released=()=>{if(!selecting)return;touchHeld=false;selecting=false;if(pendingSelection){pendingSelection=false;changed();}};
  const cancelled=()=>{if(!touchHeld)selecting=false;clearTimeout(timer);};
  const touchCancelled=()=>{touchHeld=false;selecting=false;pendingSelection=false;clearTimeout(timer);};
  const touching=(event:TouchEvent)=>{if(popup.current?.contains(event.target as Node))return;touchHeld=true;selecting=true;clearTimeout(timer);};
  const scroll=(event:Event)=>{clearTimeout(timer);if(event.type==='resize'||entryRef.current?.manual||entryRef.current?.fromManual){setViewportRevision(value=>value+1);return;}if(entryRef.current&&!popup.current?.contains(event.target as Node))close();};
  document.addEventListener('selectionchange',changed);document.addEventListener('pointerdown',outside,true);document.addEventListener('pointerup',released,true);document.addEventListener('pointercancel',cancelled,true);document.addEventListener('touchstart',touching,{passive:true});document.addEventListener('touchend',released,{passive:true});document.addEventListener('touchcancel',touchCancelled,{passive:true});document.addEventListener('keydown',key,true);window.addEventListener('scroll',scroll,true);window.addEventListener('resize',scroll);window.visualViewport?.addEventListener('resize',scroll);
  return()=>{clearTimeout(timer);active.current?.abort();document.removeEventListener('selectionchange',changed);document.removeEventListener('pointerdown',outside,true);document.removeEventListener('pointerup',released,true);document.removeEventListener('pointercancel',cancelled,true);document.removeEventListener('touchstart',touching);document.removeEventListener('touchend',released);document.removeEventListener('touchcancel',touchCancelled);document.removeEventListener('keydown',key,true);window.removeEventListener('scroll',scroll,true);window.removeEventListener('resize',scroll);window.visualViewport?.removeEventListener('resize',scroll);};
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
  const navigation=document.querySelector('.wb-app-navigation .wb-navigation'),navRect=navigation?.getBoundingClientRect();
  const navTop=navRect&&navRect.width&&navigation&&getComputedStyle(navigation).visibility!=='hidden'?navRect.top:innerHeight;
  const area={left:Math.max(viewport?.offsetLeft||0,bounds?.left||0),top:Math.max(viewport?.offsetTop||0,header?header.bottom+4:0),
   right:Math.min((viewport?.offsetLeft||0)+(viewport?.width||innerWidth),bounds?.right||innerWidth),
   bottom:Math.min((viewport?.offsetTop||0)+(viewport?.height||innerHeight),bounds?.bottom||innerHeight,navTop-8)};
  node.style.maxWidth=Math.max(0,area.right-area.left-16)+'px';node.style.maxHeight=Math.max(0,area.bottom-area.top-16)+'px';
  const rect=node.getBoundingClientRect(),placement=quickPopoverPosition(area,entry.anchor,entry.origin.getBoundingClientRect(),rect,!!(entry.manual||entry.fromManual));
  node.style.left=placement.left+'px';node.style.top=placement.top+'px';node.style.maxHeight=placement.maxHeight+'px';
 },[entry,result,busy,error,saving,saveError,status,viewportRevision,contextOpen,contextResult,contextError]);
 useLayoutEffect(()=>{if(entry?.manual)input.current?.focus({preventScroll:true});else if(entry?.focus)popup.current?.focus({preventScroll:true});},[entry]);
 async function contextual(){
  if(!entry||busy||!status?.available)return;
  if(contextResult){setContextOpen(value=>!value);return;}
  setContextOpen(true);
  const collection=entry.scope.collection,target=collection?.target_language||'en',explanation=collection?.explanation_language||'zh-CN',level=collection?.proficiency_level||'unspecified';
  const context=contextualSelection(entry.context,entry.query,entry.scope.sense);
  const cacheKey=JSON.stringify([collection?.id,entry.query,context,entry.source,target,explanation,level]);
  setContextError('');
  const hit=contextualCache.current.get(cacheKey);if(hit){setContextResult(hit);return;}
  active.current?.abort();const controller=new AbortController();active.current=controller;setBusy(true);setError('');
  try{const data=await requestTranslation({q:entry.query,source:entry.source,target,explanation,context,level},controller.signal),candidate=data.candidates.find(item=>item.id===data.recommendedCandidateId)||data.candidates[0];
   if(!controller.signal.aborted){if(!candidate||!targetText(candidate.english,target,120)||!targetText(candidate.meaning,explanation,2000))throw Error('No reliable contextual meaning found.');const value:QuickResult={word:candidate.english,meaning:primaryMeaning(candidate.meaning,130),fullMeaning:candidate.meaning,source:'ai'};if(contextualCache.current.size>=60)contextualCache.current.delete(contextualCache.current.keys().next().value!);contextualCache.current.set(cacheKey,value);setContextResult(value);}
  }catch(error){if(!controller.signal.aborted)setContextError(error instanceof Error?error.message:'AI context unavailable.');}finally{if(!controller.signal.aborted)setBusy(false);}
 }
 const visibleResult=contextOpen&&contextResult?contextResult:result;
 const saved=!!visibleResult&&savedKeys.includes(captureKey(visibleResult.word));
 async function save(){
  if(!entry||!visibleResult||!entry.scope.onSave||saveActive.current||saved)return;
  saveActive.current=true;setSaving(true);setSaveError('');const current=entry,key=captureKey(visibleResult.word);
  let id=requestIds.current.get(key);if(!id){id=crypto.randomUUID();requestIds.current.set(key,id);}
  try{await entry.scope.onSave({word:visibleResult.word,meaning:visibleResult.fullMeaning,example:'',item_type:/\s/u.test(visibleResult.word)?'expression':'word',request_id:id});if(entryRef.current===current)setSavedKeys(previous=>[...previous,key]);}
  catch(error){if(entryRef.current===current)setSaveError(error instanceof Error?error.message:'Could not save. Try again.');}
  finally{saveActive.current=false;setSaving(false);}
 }
 const known=!!visibleResult&&entry?.scope.savedWords?.some(word=>captureKey(word)===captureKey(visibleResult.word));
 const portal=entry?.origin.closest('dialog')||typeof document!=='undefined'&&document.body;
 return <Context.Provider value={api}>{children}{entry&&portal&&createPortal(<div ref={popup} className={`${styles.popup} wb-quick-popup`} popover="manual" role="dialog" tabIndex={-1} aria-label="Quick translation" aria-modal="false">
  <div className={styles.header}><strong lang={entry.source}>{entry.query||'Translate a word or phrase'}</strong><span className={styles.headerTools}>{visibleResult&&<PronunciationControl text={visibleResult.word} language={entry.scope.collection?.target_language||'en'} compact utility/>}<IconButton icon="close" label="Close quick translation" onClick={close}/></span></div>
  {entry.manual&&<form onSubmit={event=>{event.preventDefault();if(imeBlocksSubmit(event.currentTarget,event.timeStamp))return;const query=selectionQuery(draft);if(query)accept({...entry,query,manual:false,source:selectionLanguage(/[\p{Script=Han}]/u.test(query)?'zh':entry.source,entry.source)});}}><ImeInput ref={input} aria-label="Text to translate" autoCapitalize="none" value={draft} onValueChange={setDraft} maxLength={120}/><Button type="submit" size="small">Translate</Button></form>}
  {busy&&<p role="status">{contextOpen?'Explaining in context…':'Looking up meaning…'}</p>}
  {visibleResult&&<><p className={styles.meaning} lang={entry.scope.collection?.explanation_language||'zh-CN'}>{Array.from(visibleResult.meaning).length>130?primaryMeaning(visibleResult.meaning,130):visibleResult.meaning}</p>{captureKey(visibleResult.word)!==captureKey(entry.query)&&<small>{learningLanguages[entry.scope.collection?.target_language||'en'].label}: {visibleResult.word}</small>}
   <div className={styles.tools}><button type="button" aria-label="Open Dictionary" onClick={()=>{const selected=entry.scope;close();if(selected.onOpenDictionary)selected.onOpenDictionary(visibleResult.word,visibleResult.fullMeaning);else onOpenDictionary(visibleResult.word,visibleResult.fullMeaning,selected);}}>Dictionary <Icon name="chevronRight" size={16}/></button>
   {entry.scope.onSave&&<button type="button" aria-label={saved||known?'Saved':saving?'Saving…':'Save to Library'} disabled={saving||saved||known} onClick={()=>void save()}><Icon name={saved||known?'check':'add'} size={16}/>{saved||known?'Saved':saving?'Saving…':'Save'}</button>}</div></>}

  {error&&<p role="status">{error}<Button size="small" variant="ghost" compactSurface disabled={busy} onClick={()=>setAttempt(value=>value+1)}>Retry translation</Button></p>}
  {saveError&&<p role="status">{saveError}</p>}
  {entry.context&&status?.available&&<button type="button" className={styles.action} aria-expanded={contextOpen} disabled={busy} onClick={()=>void contextual()}>Explain in context</button>}
  {contextOpen&&contextError&&<p role="status">{contextError}<button type="button" className={styles.action} disabled={busy} onClick={()=>void contextual()}>Retry context</button></p>}
  {contextOpen&&contextResult&&<small>AI-assisted · sentence context</small>}
 </div>,portal)}</Context.Provider>;
}
