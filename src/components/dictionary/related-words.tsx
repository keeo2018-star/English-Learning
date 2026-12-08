"use client";
import type {ConnectionsState} from './use-connections';
import {connectionLabels} from '@/lib/vocabulary-connections';
import {primaryMeaning} from '@/lib/learning-quality';
import {selectExample} from '@/lib/example-quality';
import {ImeInput} from '@/components/ui/ime-field';
import {imeBlocksSubmit} from '@/lib/ime';
import {useEffect,useMemo,useRef,useState} from 'react';
import {vocabularyKey,componentOnly,relatedQuery,relatedSenseMatches,relatedMeaning,relatedPreview,type RelatedTerm} from '@/lib/related-words';
import {dictionaryReference} from '@/lib/dictionary-client';
import {Button} from '@/components/ui/button';
import {IconButton} from "@/components/ui/icon";
import styles from './dictionary.module.css';
export type RelatedInput={request_id?:string;word:string;meaning:string;example:string;item_type:'word'|'expression';example_source?:'ai'|'dictionary'|'personal'|null};
type Info={meaning:string;example:string;examples:import('@/lib/dictionary').DictionaryResult['examples'];chinese:string[];english:string[]};
const cache=new Map<string,{items:RelatedTerm[];at:number}>(),meanings=new Map<string,Info>();
async function information(term:string){
 const key=vocabularyKey(term),hit=meanings.get(key);if(hit)return hit;
 const d=await dictionaryReference(term);
 const info={meaning:d.chinese.find(x=>typeof x==='string'&&/[\u3400-\u9fff]/u.test(x))||'',example:'',examples:d.examples,chinese:d.chinese,english:d.english.map(x=>x.definition)};
 if(meanings.size>=150)meanings.delete(meanings.keys().next().value!);meanings.set(key,info);return info;
}
export function RelatedWords({word,meaning='',synonyms,onOpen,onSave,savedWords=[],referenceReady,onCandidates,connections,target='en',explanation='zh-CN'}:{connections?:ConnectionsState;target?:string;explanation?:string;onCandidates?:(terms:string[])=>void;word:string;meaning?:string;synonyms:string[];onOpen:(word:string)=>void;onSave?:(input:RelatedInput)=>Promise<void>;savedWords?:string[];referenceReady:boolean}){
 const [items,setItems]=useState<RelatedTerm[]>([]),[phase,setPhase]=useState<'loading'|'ready'|'error'>('loading'),[attempt,setAttempt]=useState(0),[limit,setLimit]=useState(4),[accepted,setAccepted]=useState<RelatedTerm[]>([]),[checked,setChecked]=useState(false),[hasMore,setHasMore]=useState(false),[checking,setChecking]=useState(false),[translations,setTranslations]=useState<Record<string,string>>({}),[saving,setSaving]=useState<string[]>([]),[saved,setSaved]=useState<string[]>([]),[message,setMessage]=useState(''),[needsMeaning,setNeedsMeaning]=useState(''),[custom,setCustom]=useState('');
 const inFlight=useRef(new Set<string>()),alive=useRef(true),section=useRef<HTMLElement|null>(null),[visible,setVisible]=useState(false);
 const scope=JSON.stringify([word,meaning,target,explanation]),scopeRef=useRef(scope);
 const known=useMemo(()=>new Set([...savedWords,...saved].map(vocabularyKey)),[savedWords,saved]);
 useEffect(()=>{alive.current=true;return()=>{alive.current=false}},[]);
 useEffect(()=>{if(target!=='en'){queueMicrotask(()=>{setItems([]);setPhase('ready');});return;}const controller=new AbortController(),timer=setTimeout(()=>{setPhase('error');controller.abort();},9000),key=vocabularyKey(word),old=cache.get(key);
  const accept=(next:RelatedTerm[])=>{if(!controller.signal.aborted){clearTimeout(timer);setItems(next);setPhase('ready');}};
  if(old&&Date.now()-old.at<3600000){queueMicrotask(()=>accept(old.items));return()=>{clearTimeout(timer);controller.abort();};}
  void fetch('/api/related-words?'+new URLSearchParams({word,v:'2'}),{signal:controller.signal}).then(async r=>{if(!r.ok)throw Error();const d=await r.json();if(!Array.isArray(d.items))throw Error();const next=[...d.items,...(Array.isArray(d.family)?d.family.map((x:RelatedTerm)=>({...x,relation:'family'})):[])].filter((x:RelatedTerm)=>typeof x.word==='string'&&(!x.relation||['synonym','antonym','related','family'].includes(x.relation)));if(controller.signal.aborted)return;if(cache.size>=100)cache.delete(cache.keys().next().value!);cache.set(key,{items:next,at:Date.now()});accept(next);}).catch(()=>{if(!controller.signal.aborted)setPhase('error')});return()=>{clearTimeout(timer);controller.abort();};
 },[word,attempt,target]);
 const all=useMemo<RelatedTerm[]>(()=>{if(target!=='en')return [];const key=(text:string)=>relatedQuery(text)||vocabularyKey(text),seen=new Set([key(word)]);return [...items.filter(item=>item.relation==='synonym'||item.relation==='antonym'),...items.filter(item=>item.relation!=='synonym'&&item.relation!=='antonym'),...synonyms.map(word=>({word,relation:'synonym' as const}))].filter(x=>relatedQuery(x.word)&&!componentOnly(word,x.word)&&!seen.has(key(x.word))&&!!seen.add(key(x.word))).slice(0,24)},[items,synonyms,word,target]);
 useEffect(()=>{if(!section.current||!referenceReady)return;const observer=typeof IntersectionObserver==='function'?new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting)){setVisible(true);observer?.disconnect()}},{rootMargin:'100px'}):null;if(observer)observer.observe(section.current);else queueMicrotask(()=>setVisible(true));return()=>observer?.disconnect();},[phase,all.length,referenceReady]);
 useEffect(()=>{
  if(!visible||phase!=='ready')return;
  let cancelled=false,next=0,complete=0,failures=0;
  const timer=setTimeout(()=>{if(!cancelled){cancelled=true;setChecked(true);setChecking(false);setHasMore(false);setPhase('error');}},14000);
  const budget=Math.min(all.length,limit*2);
  const changed=scopeRef.current!==scope;scopeRef.current=scope;
  const publish=(values:RelatedTerm[])=>setAccepted(previous=>{
   const seen=new Set<string>();return (changed?values:[...previous,...values]).filter(item=>!seen.has(vocabularyKey(item.word))&&!!seen.add(vocabularyKey(item.word))).slice(0,limit);
  });
  const found=new Map<number,RelatedTerm>();
  queueMicrotask(()=>{if(!cancelled){setChecking(true);setChecked(false);if(changed)setAccepted([]);}});
  const worker=async()=>{
   while(next<budget&&found.size<limit&&failures<2&&!cancelled){const index=next++,term=all[index];
    try{const info=await information(term.word);if(cancelled)return;
     if((term.relation==='antonym'||term.relation==='synonym'||(!!meaning.trim()&&!!info.meaning))&&relatedSenseMatches(meaning,info.chinese,info.english,term.relation)){
      found.set(index,term);setTranslations(old=>({...old,[vocabularyKey(term.word)]:explanation==='en'?primaryMeaning(info.english[0]||'',140):relatedMeaning(meaning,info.chinese,info.english,term.relation)}));

     }
    }catch{failures++;}
    complete++;
   }
  };
  void Promise.all([worker(),worker()]).then(()=>{clearTimeout(timer);if(!cancelled){publish([...found.entries()].sort((a,b)=>a[0]-b[0]).slice(0,limit).map(([,item])=>item));setHasMore(found.size>0&&limit<6&&(complete<all.length||found.size>limit));setChecked(true);setChecking(false);if(failures>0&&!found.size)setPhase('error');}});
  return()=>{cancelled=true;clearTimeout(timer);};
 },[all,limit,meaning,scope,visible,phase,explanation]);
 useEffect(()=>{onCandidates?.(accepted.filter(item=>item.relation==='synonym'||item.relation==='antonym').map(item=>item.word));},[accepted,onCandidates]);
 const cards=[...accepted.map(item=>({word:item.word,meaning:translations[vocabularyKey(item.word)]||'',label:{synonym:'Synonym',antonym:'Contrast',related:'Related concept',family:'Word family'}[item.relation||'related'],ai:undefined as import('@/lib/vocabulary-connections').VocabularyConnection|undefined})),...(connections?.candidates||[]).map(item=>({word:item.term,meaning:item.short_meaning,label:connectionLabels[item.relation],ai:item}))].filter((item,index,all)=>all.findIndex(other=>vocabularyKey(other.word)===vocabularyKey(item.word))===index).slice(0,6);
 const canGenerate=!!connections?.available&&!connections.result&&!connections.error&&!connections.busy&&cards.length<4&&(checked||phase==='error');
 async function save(term:string){
  const key=vocabularyKey(term);if(!onSave||known.has(key)||inFlight.current.has(key))return;
  inFlight.current.add(key);setSaving(x=>[...x,key]);setMessage('');
  try{
   const card=cards.find(item=>vocabularyKey(item.word)===key),ai=card?.ai;
   let info=ai?undefined:meanings.get(key);if(!info&&!ai){try{info=await information(term);}catch{/* Never invent a translation. */}}
   if(!alive.current)return;
   const gloss=needsMeaning===term?custom.trim():card?.meaning||info?.meaning||'';
   await onSave({word:term,meaning:gloss,example:ai?.example|| (info?selectExample(term,gloss,info.examples):''),item_type:ai?.item_type||(/\s/.test(term)?'expression':'word'),...(ai?.example?{example_source:'ai' as const}:{})});
   if(alive.current){setSaved(x=>[...x,term]);setNeedsMeaning('');setCustom('');}
  }catch(e){if(alive.current){const msg=e instanceof Error?e.message:'Could not save. Try again.';setMessage(msg);if(/meaning|23514/i.test(msg)){setNeedsMeaning(term);if(needsMeaning!==term)setCustom('');}}}
  finally{inFlight.current.delete(key);if(alive.current)setSaving(x=>x.filter(t=>t!==key));}
 }
 function retry(){setPhase('loading');setAttempt(value=>value+1);if(connections?.available)void connections.generate();}

 return <section ref={section} className={styles.related} aria-label="Related Words" data-lexical-state={target==='en'?phase:'unsupported'}><div className={styles.relatedHeader}><h3>Related Words</h3>{!!cards.length&&<details className={styles.relatedSources}><summary>Sources</summary><p className={styles.credit}>Dictionary connections via Datamuse / UAPI when available. AI-labelled connections and meanings are generated by Gemini for the selected sense.</p></details>}</div>
  {!cards.length&&!checked&&phase!=='error'&&!connections?.busy&&<p className={styles.status} role="status">Loading connections…</p>}
  {connections?.busy&&<p className={styles.status} role="status">Finding related vocabulary…</p>}
  {connections?.error&&<p className={styles.status} role="status">{connections.error}<button type="button" className="text-button" disabled={connections.busy} onClick={()=>void connections.generate()}>Retry connections</button></p>}
  {canGenerate&&<Button variant="ai" size="small" compactSurface disabled={connections!.checking||connections!.busy} onClick={()=>void connections!.generate()}>Generate related words</Button>}
  {!cards.length&&(checked||phase==='error')&&!canGenerate&&!connections?.busy&&!connections?.error&&<p className={styles.status}>{phase==='error'?'Connections are unavailable.':'No useful connections yet.'} <button type="button" className="text-button" onClick={retry}>Retry connections</button></p>}
  <div className={styles.relatedGrid}>{cards.map(item=>{const key=vocabularyKey(item.word),isSaved=known.has(key);return <article className={styles.relatedItem} key={key} data-related-card data-connection-source={item.ai?'ai':'dictionary'}>
   <button type="button" className={styles.relatedTerm} aria-label={'Open '+item.word} onClick={event=>{const selection=window.getSelection();if(selection&&!selection.isCollapsed&&selection.anchorNode&&selection.focusNode&&selection.anchorNode.parentElement?.closest('button')===event.currentTarget&&selection.focusNode.parentElement?.closest('button')===event.currentTarget)return;onOpen(item.word);}}><strong data-quick-text data-quick-interactive lang={target} data-long={Array.from(item.word).length>24||undefined} className="wb-learning-content">{item.word}</strong><span className={styles.relation}>{item.ai?'AI · ':''}{item.label}</span>{item.meaning&&<small lang={explanation}>{relatedPreview(item.meaning)}</small>}</button>
   {onSave&&<div className={styles.relatedSave}><IconButton icon={isSaved?'check':'add'} label={(isSaved?'Saved ':'Save ')+item.word} aria-busy={saving.includes(key)} disabled={isSaved||saving.includes(key)} onClick={()=>void save(item.word)}/></div>}
  </article>})}</div>
  {hasMore&&cards.length<6&&<Button variant="ghost" size="small" compactSurface className={styles.explore} disabled={checking} aria-busy={checking} onClick={()=>setLimit(n=>Math.min(6,n+2))}>{checking?'Finding more…':'Explore more'}</Button>}
  {needsMeaning&&<form className={styles.relatedMeaning} onSubmit={e=>{e.preventDefault();if(!imeBlocksSubmit(e.currentTarget,e.timeStamp))void save(needsMeaning)}}><label>Meaning for {needsMeaning}<ImeInput lang="zh-Hans" autoCapitalize="none" autoCorrect="off" spellCheck={false} aria-label="Meaning for related word" value={custom} onValueChange={setCustom} maxLength={2000} required/></label><button disabled={saving.includes(vocabularyKey(needsMeaning))}>Save with meaning</button></form>}
  {message&&<p role="status">{message}</p>}
 </section>;
}
