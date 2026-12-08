'use client';

import {useEffect,useRef,useState} from 'react';
import {aiStatus,requestEnrichment,cachedEnrichment,type AiStatus} from '@/lib/ai-client';
import type {DictionaryEnrichment,EnrichmentInput} from '@/lib/dictionary-enrichment';
import {BilingualExample} from '@/components/learning/reference-reading';
import {HighlightWord} from './highlight-word';
import styles from './dictionary.module.css';

export function useLearningNotes(input:EnrichmentInput|null) {
  const [status,setStatus]=useState<{input:EnrichmentInput;check:number;value:AiStatus}|null>(null);
  const [check,setCheck]=useState(0);
  const [cached,setCached]=useState<{input:EnrichmentInput;notes:DictionaryEnrichment}|null>(null);
  const [failure,setFailure]=useState<{input:EnrichmentInput;message:string}|null>(null);
  const [cacheChecked,setCacheChecked]=useState<{input:EnrichmentInput;check:number}|null>(null);
  const [working,setWorking]=useState<EnrichmentInput|null>(null);
  const active=useRef<AbortController|null>(null);
  useEffect(()=>{
    if(!input)return;
    const controller=new AbortController();
    void aiStatus().then(value=>{if(!controller.signal.aborted)setStatus({input,check,value});});
    void cachedEnrichment(input,AbortSignal.any([controller.signal,AbortSignal.timeout(8000)]))
      .then(notes=>{if(notes&&!controller.signal.aborted)setCached({input,notes});}).catch(()=>{}).finally(()=>{if(!controller.signal.aborted)setCacheChecked({input,check});});
    return()=>{controller.abort();active.current?.abort();active.current=null;};
  },[input,check]);
  async function generate(){
    if(!input||active.current)return;
    const request=new AbortController();
    active.current=request;
    setWorking(input);setFailure(null);
    try{
      const notes=await requestEnrichment(input,request.signal);
      if(!request.signal.aborted)setCached({input,notes});
    } catch(error) {
      if(!request.signal.aborted)setFailure({input,message:error instanceof Error?error.message:'Could not generate learning notes.'});
    } finally {
      if(active.current===request){active.current=null;setWorking(null);}
    }
  }
  return {
    cacheReady:cacheChecked?.input===input&&cacheChecked.check===check,
    status:status?.input===input&&status.check===check?status.value:null, notes:input&&cached?.input===input?cached.notes:null,
    error:failure?.input===input?failure.message:'', busy:working===input&&!!input,
    generate, checkAgain:()=>setCheck(value=>value+1),
  };
}

/** Presentation only: cached fields remain intact and generation is never triggered here. */
function LearningGroup({title,children}:{title:string;children:import('react').ReactNode}){
 return <section className={styles.learningGroup}><h4>{title}</h4>{children}</section>;
}
export function LearningNotes({notes}:{notes:DictionaryEnrichment}) {
 const [expandedFor,setExpandedFor]=useState(''),key=JSON.stringify([notes.word,notes.target,notes.explanationLanguage]),expanded=expandedFor===key;
 const contexts=[...new Set(notes.contexts.filter(value=>value.trim()))];
 if(!notes.collocations.length&&!contexts.length&&!notes.usage&&!notes.usageExample)return null;
 return <section className={styles.learningNotes} aria-label="AI learning notes" lang={notes.explanationLanguage}>
   {notes.collocations.length>0&&<LearningGroup title="Collocations"><dl className={styles.collocations}>
     {notes.collocations.slice(0,expanded?undefined:3).map(item=><div key={item.expression}><dt lang={notes.target} data-quick-text>{item.expression}</dt><dd data-quick-text>{item.explanation}</dd></div>)}
    </dl>{notes.collocations.length>3&&<button type="button" className="text-button" aria-label={expanded?'Show fewer collocations':'Show more collocations'} aria-expanded={expanded} onClick={()=>setExpandedFor(expanded?'':key)}>{expanded?'Show less':'Show more'}</button>}
   </LearningGroup>}
   {notes.usage&&<LearningGroup title="Usage tip"><p data-quick-text>{notes.usage}</p></LearningGroup>}
   {contexts.length>0&&<LearningGroup title="Common contexts"><ul className={styles.contextTags}>{contexts.map(context=><li data-quick-text key={context}>{context}</li>)}</ul></LearningGroup>}
   {notes.usageExample&&<LearningGroup title="Example"><BilingualExample sourceLanguage={notes.target} translationLanguage={notes.explanationLanguage}
     source={<HighlightWord text={notes.usageExample} target={notes.word} language={notes.target}/>} translation={notes.usageExampleTranslation}/></LearningGroup>}
 </section>;
}
