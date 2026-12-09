'use client';
import {HighlightWord} from './highlight-word';
import {useEffect,useId,useMemo,useRef,useState} from 'react';
import type {EnrichmentInput} from '@/lib/dictionary-enrichment';
import {comparisonKey,legacyComparison,type ComparisonInput,type WordComparison} from '@/lib/word-comparison';
import type {ConnectionsState} from './use-connections';
import {wordComparison} from '@/lib/ai-client';
import {Button} from '@/components/ui/button';
import {Icon} from '@/components/ui/icon';
import {Disclosure} from '@/components/ui/disclosure';
import type {useLearningNotes} from './learning-notes';
import styles from './dictionary.module.css';

export function ComparisonCards({result,language,target}:{result:WordComparison;language:string;target:string}){
 const examples=result.compared_terms.filter(item=>item.example||item.legacyNote);
 return <section aria-label="AI comparison" className={styles.comparisonContent}>
  <p className={styles.credit}>AI-generated comparison</p>
  <div className={styles.comparisonGrid}>{result.compared_terms.map(item=><article key={item.term} className={styles.comparisonCard} data-comparison-card>
   <h4 lang={target} className="wb-learning-content">{item.term}</h4>
   <p data-quick-text lang={language} className={styles.comparisonMeaning}>{item.meaning}</p>
   {(item.tone||item.when_to_use)&&<dl lang={language}>
    {item.tone&&<div><dt>Tone / register</dt><dd>{item.tone}</dd></div>}
    {item.when_to_use&&<div><dt>When to use</dt><dd>{item.when_to_use}</dd></div>}
   </dl>}
  </article>)}</div>
  {result.key_difference&&<section className={styles.keyDifference} aria-label="Key Difference"><h4>Key Difference</h4><p data-quick-text lang={language}>{result.key_difference}</p></section>}
  {examples.length>0&&<Disclosure lazy label={result.legacy?'Examples & earlier notes':'Contrasting examples'}>{examples.map(item=><div key={item.term} className={styles.comparisonExample}><h4 lang={target}>{item.term}</h4>{item.example&&<p data-quick-text lang={target}><HighlightWord text={item.example} target={item.term} language={target}/></p>}{item.legacyNote&&<p data-quick-text lang={language} className={styles.credit}>{item.legacyNote}</p>}</div>)}</Disclosure>}
 </section>;
}
export function CompareWords({input,state,candidates,connections}:{connections?:ConnectionsState;input:EnrichmentInput|null;state:ReturnType<typeof useLearningNotes>;candidates:string[]}){
 const [open,setOpen]=useState(false),[visited,setVisited]=useState(false),id=useId(),active=useRef<AbortController|null>(null);
 const [cached,setCached]=useState<{key:string;result:WordComparison}|null>(null),[checked,setChecked]=useState(''),[failure,setFailure]=useState<{key:string;message:string}|null>(null),[working,setWorking]=useState<{key:string;controller:AbortController}|null>(null);
 const legacy=useMemo(()=>input?legacyComparison(state.notes,input):null,[state.notes,input]);
 const [selection,setSelection]=useState<string[]|null>(null);
 const options=useMemo(()=>{
  if(!input)return [];
  const seen=new Set([comparisonKey(input.word)]),ai=connections?.candidates.filter(item=>item.comparable)||[];
  const source=[...(state.notes?.comparisons.map(item=>({term:item.expression,reason:item.situation||item.explanation}))||[]),...ai.map(item=>({term:item.term,reason:item.reason})),...candidates.map(term=>({term,reason:''}))];
  return source.filter(item=>!seen.has(comparisonKey(item.term))&&!!seen.add(comparisonKey(item.term))).slice(0,6);
 },[input,state.notes,candidates,connections?.candidates]);
 const terms=useMemo(()=>input?[input.word,...(selection===null?(legacy?legacy.compared_terms.filter(item=>comparisonKey(item.term)!==comparisonKey(input.word)).slice(0,3).map(item=>item.term):options.slice(0,2).map(item=>item.term)):selection.filter(term=>options.some(item=>comparisonKey(item.term)===comparisonKey(term))))]:[],[input,options,selection,legacy]);

 const key=JSON.stringify(input&&terms.length>1?{...input,terms}:null);
 const request=useMemo<ComparisonInput|null>(()=>JSON.parse(key),[key]);
 useEffect(()=>{
  if(!request||!state.cacheReady)return;
  const controller=new AbortController();
  void wordComparison(request,controller.signal,true).then(result=>{if(!controller.signal.aborted&&result)setCached({key,result});})
   .catch(()=>{/* Explicit generation can still retry after a cache-read failure. */}).finally(()=>{if(!controller.signal.aborted)setChecked(key);});
  return()=>{controller.abort();active.current?.abort();active.current=null;};
 },[request,key,state.cacheReady]);
 useEffect(()=>()=>active.current?.abort(),[]);
 const result=cached?.key===key?cached.result:legacy&&terms.every(term=>legacy.compared_terms.some(item=>comparisonKey(item.term)===comparisonKey(term)))?legacy:null,error=failure?.key===key?failure.message:'';
 const busy=working?.key===key&&!working.controller.signal.aborted;
 const checking=!state.cacheReady||!!request&&checked!==key||!request&&!!connections?.checking;
 async function generate(){
  if(!request||active.current||checking)return;
  const controller=new AbortController();active.current=controller;setWorking({key,controller});setFailure(null);
  try{const result=await wordComparison(request,controller.signal);if(result&&!controller.signal.aborted)setCached({key,result});}
  catch(error){if(!controller.signal.aborted)setFailure({key,message:error instanceof Error?error.message:'Comparison unavailable. Try again.'});}
  finally{if(active.current===controller)active.current=null;setWorking(current=>current?.controller===controller?null:current);}
 }
 function toggle(){setVisited(true);setOpen(value=>!value);if(!open&&!result&&!error&&state.status?.available&&!checking){if(request&&!connections?.candidates.length)void generate();else if(!request)void connections?.generate();}}
 if(!input||!result&&state.status?.available===false)return null;
 if(!result&&!request&&!connections?.available&&!connections?.checking)return null;
 return <section className={styles.compareWords} aria-label="Compare Words">
  <div className={styles.compareHeader}><h3>Compare Words</h3><Button variant="ghost" size="small" compactSurface aria-expanded={open} aria-controls={id} disabled={checking&&!result} aria-busy={busy} onClick={toggle}>Compare meanings <Icon name="chevronDown" size={16}/></Button></div>
  <div id={id} hidden={!open}>
   {options.length>0&&<><p className={styles.comparisonTerms} lang={input.target}>{terms.join(' · ')}</p><Disclosure label="Choose comparison terms" lazy><fieldset className={styles.comparisonPicker}><legend>Choose terms to compare</legend>{options.map(item=><label key={item.term}>
    <input type="checkbox" aria-label={'Compare '+item.term} checked={terms.includes(item.term)} disabled={busy||!terms.includes(item.term)&&terms.length>=4} onChange={event=>setSelection(event.target.checked?[...terms.slice(1),item.term]:terms.slice(1).filter(term=>term!==item.term))}/>
    <span><strong lang={input.target}>{item.term}</strong>{item.reason&&<small lang={input.explanation}>{item.reason}</small>}</span>
   </label>)}</fieldset></Disclosure></>}
   {!options.length&&connections?.busy&&<p className={styles.status} role="status">Finding comparison terms…</p>}
   {!options.length&&connections?.error&&<p className={styles.status} role="status">{connections.error}</p>}
   {!options.length&&connections?.result&&!connections.busy&&!connections.error&&<p className={styles.status}>No useful comparison candidates for this sense.</p>}
   {!options.length&&connections?.available&&<Button variant="ghost" size="small" compactSurface disabled={connections.checking||connections.busy} onClick={()=>void connections.generate()}>{connections.error?'Retry comparison terms':'Find comparison terms'}</Button>}

   {busy&&<p role="status" className={styles.status}>Comparing selected terms…</p>}
   {error&&<p role="status" className={styles.status}>{error}<Button variant="ghost" size="small" compactSurface disabled={busy||!state.status?.available} onClick={()=>void generate()}>Retry comparison</Button></p>}
   {visited&&result&&<ComparisonCards result={result} language={input.explanation} target={input.target}/>}
   {result?.legacy&&!error&&state.status?.available&&<Button className={styles.updateComparison} variant="ghost" size="small" compactSurface disabled={checking||busy} onClick={()=>void generate()}>Generate key difference</Button>}
   {!result&&!!request&&!busy&&!error&&state.status?.available&&<Button variant="ghost" size="small" compactSurface disabled={checking} onClick={()=>void generate()}>Generate comparison</Button>}
   {!result&&!busy&&!error&&!state.status?.available&&<p className={styles.status}>AI comparison is unavailable. Existing meanings are unchanged.</p>}
  </div>
 </section>;
}
