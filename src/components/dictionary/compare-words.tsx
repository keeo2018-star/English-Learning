'use client';
import {useEffect,useId,useMemo,useRef,useState} from 'react';
import type {EnrichmentInput} from '@/lib/dictionary-enrichment';
import {comparisonKey,legacyComparison,type ComparisonInput,type WordComparison} from '@/lib/word-comparison';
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
  {examples.length>0&&<Disclosure lazy label={result.legacy?'Examples & earlier notes':'Contrasting examples'}>{examples.map(item=><div key={item.term} className={styles.comparisonExample}><h4 lang={target}>{item.term}</h4>{item.example&&<p data-quick-text lang={target}>{item.example}</p>}{item.legacyNote&&<p data-quick-text lang={language} className={styles.credit}>{item.legacyNote}</p>}</div>)}</Disclosure>}
 </section>;
}
export function CompareWords({input,state,candidates}:{input:EnrichmentInput|null;state:ReturnType<typeof useLearningNotes>;candidates:string[]}){
 const [open,setOpen]=useState(false),[visited,setVisited]=useState(false),id=useId(),active=useRef<AbortController|null>(null);
 const [cached,setCached]=useState<{key:string;result:WordComparison}|null>(null),[checked,setChecked]=useState(''),[failure,setFailure]=useState<{key:string;message:string}|null>(null),[working,setWorking]=useState<{key:string;controller:AbortController}|null>(null);
 const legacy=useMemo(()=>input?legacyComparison(state.notes,input):null,[state.notes,input]);
 const terms=useMemo(()=>{
  if(!input)return [];
  const seen=new Set([comparisonKey(input.word)]),source=state.notes?.comparisons.map(item=>item.expression)||[];
  return [input.word,...[...source,...candidates].filter(term=>!seen.has(comparisonKey(term))&&!!seen.add(comparisonKey(term))).slice(0,2)];
 },[input,state.notes,candidates]);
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
 const result=cached?.key===key?cached.result:legacy,error=failure?.key===key?failure.message:'';
 const busy=working?.key===key&&!working.controller.signal.aborted;
 const checking=!state.cacheReady||!!request&&checked!==key;
 async function generate(){
  if(!request||active.current||checking)return;
  const controller=new AbortController();active.current=controller;setWorking({key,controller});setFailure(null);
  try{const result=await wordComparison(request,controller.signal);if(result&&!controller.signal.aborted)setCached({key,result});}
  catch(error){if(!controller.signal.aborted)setFailure({key,message:error instanceof Error?error.message:'Comparison unavailable. Try again.'});}
  finally{if(active.current===controller)active.current=null;setWorking(current=>current?.controller===controller?null:current);}
 }
 function toggle(){setVisited(true);setOpen(value=>!value);if(!open&&!result&&!error&&state.status?.available&&!checking)void generate();}
 if(!input||!result&&(!request||state.status?.available===false))return null;
 return <section className={styles.compareWords} aria-label="Compare Words">
  <div className={styles.compareHeader}><h3>Compare Words</h3><Button variant="ghost" size="small" compactSurface aria-expanded={open} aria-controls={id} disabled={checking&&!result} aria-busy={busy} onClick={toggle}>Compare meanings <Icon name="chevronDown" size={16}/></Button></div>
  <div id={id} hidden={!open}>
   {!result&&<p className={styles.comparisonTerms} lang={input.target}>{terms.join(' · ')}</p>}
   {busy&&<p role="status" className={styles.status}>Comparing selected terms…</p>}
   {error&&<p role="status" className={styles.status}>{error}<Button variant="ghost" size="small" compactSurface disabled={busy||!state.status?.available} onClick={()=>void generate()}>Retry comparison</Button></p>}
   {visited&&result&&<ComparisonCards result={result} language={input.explanation} target={input.target}/>}
   {result?.legacy&&!error&&state.status?.available&&<Button className={styles.updateComparison} variant="ghost" size="small" compactSurface disabled={checking||busy} onClick={()=>void generate()}>Generate key difference</Button>}
   {!result&&!busy&&!error&&state.status?.available&&<Button variant="ghost" size="small" compactSurface disabled={checking} onClick={()=>void generate()}>Generate comparison</Button>}
   {!result&&!busy&&!error&&!state.status?.available&&<p className={styles.status}>AI comparison is unavailable. Existing meanings are unchanged.</p>}
  </div>
 </section>;
}
