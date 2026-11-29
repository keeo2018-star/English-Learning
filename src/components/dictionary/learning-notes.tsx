'use client';

import {useEffect,useRef,useState} from 'react';
import {aiStatus,requestEnrichment,cachedEnrichment,type AiStatus} from '@/lib/ai-client';
import type {DictionaryEnrichment,EnrichmentInput} from '@/lib/dictionary-enrichment';
import {Disclosure} from '@/components/ui/disclosure';
import {BilingualExample} from '@/components/learning/reference-reading';
import {HighlightWord} from './highlight-word';
import {Button} from '@/components/ui/button';
import styles from './dictionary.module.css';

export function useLearningNotes(input:EnrichmentInput|null) {
  const [status,setStatus]=useState<{input:EnrichmentInput;check:number;value:AiStatus}|null>(null);
  const [check,setCheck]=useState(0);
  const [cacheChecked,setCacheChecked]=useState<EnrichmentInput|null>(null);
  const [cached,setCached]=useState<{input:EnrichmentInput;notes:DictionaryEnrichment}|null>(null);
  const [failure,setFailure]=useState<{input:EnrichmentInput;message:string}|null>(null);
  const [working,setWorking]=useState<EnrichmentInput|null>(null);
  const active=useRef<AbortController|null>(null);
  useEffect(()=>{
    if(!input)return;
    const controller=new AbortController();
    const readiness=aiStatus();
    void cachedEnrichment(input,AbortSignal.any([controller.signal,AbortSignal.timeout(8000)]))
      .then(async notes=>{
        if(controller.signal.aborted)return;
        if(notes)setCached({input,notes});
        setCacheChecked(input);
        const value=await readiness;
        if(!controller.signal.aborted)setStatus({input,check,value});
      }).catch(()=>{
        if(!controller.signal.aborted)setStatus({input,check,value:{available:false,reason:'request',message:'Saved AI notes could not be checked.'}});
      });
    return()=>{controller.abort();active.current?.abort();active.current=null;};
  },[input,check]);
  async function generate(){
    if(!input||active.current||cacheChecked!==input)return;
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
    status:status?.input===input&&status.check===check&&(cacheChecked===input||!status.value.available)?status.value:null, notes:input&&cached?.input===input?cached.notes:null,
    error:failure?.input===input?failure.message:'', busy:working===input&&!!input,
    generate, checkAgain:()=>setCheck(value=>value+1),
  };
}

export function AiMeaningAction({state}:{state:ReturnType<typeof useLearningNotes>}) {
  const {status,notes,error,busy,generate,checkAgain}=state;
  if(notes)return null;
  const checking=!status;
  const unavailable=status?.available===false;
  return <div className={styles.aiMeaningAction}>
    <Button className={styles.aiMeaningButton} variant="ai" size="small" compactSurface
      aria-label={unavailable?"Check again":error?"Retry AI meaning":notes?"Expand AI meaning":"AI meaning"} disabled={checking||busy} aria-busy={checking||busy}
      onClick={unavailable?checkAgain:()=>void generate()}>
      {busy?'Generating…':checking?'AI meaning · Checking…':unavailable?'AI unavailable · Retry':error?'Retry AI meaning':notes?'Expand AI meaning':'AI meaning'}
    </Button>
    <small>Sends this entry, its meaning and learning settings to Gemini.</small>
    {(error||status?.message)&&<p role="status">{error||status?.message}</p>}
  </div>;
}

export function LearningNotes({notes}:{notes:DictionaryEnrichment}) {
  if(!notes.comparisons.length&&!notes.collocations.length&&!notes.contexts.length&&!notes.usage&&!notes.usageExample)return null;
  return <Disclosure label="Learning notes" className={styles.learningDisclosure} defaultOpen>
    <section className={styles.learningNotes} aria-label="AI learning notes">
      {notes.comparisons.length>0&&<Disclosure label="Compare words" defaultOpen><dl>
        {notes.comparisons.map(item=><div key={item.expression}><dt>{item.expression}</dt><dd>{item.explanation}{item.coreMeaning&&<p><strong>Meaning:</strong> {item.coreMeaning}</p>}{item.register&&<p><strong>Tone:</strong> {item.register}</p>}{item.situation&&<p><strong>Use:</strong> {item.situation}</p>}{item.example&&<p>{item.example}</p>}</dd></div>)}
      </dl></Disclosure>}
      {notes.collocations.length>0&&<section className={styles.collocations}><h4>Collocations</h4><dl>
        {notes.collocations.map(item=><div key={item.expression}><dt>{item.expression}</dt><dd>{item.explanation}</dd></div>)}
      </dl></section>}
      {(notes.contexts.length>0||notes.usage||notes.usageExample)&&<section><h4>Usage</h4>
        {notes.usage&&<p>{notes.usage}</p>}
        {notes.contexts.length>0&&<ul>{notes.contexts.map(context=><li key={context}>{context}</li>)}</ul>}
        {notes.usageExample&&<div className={styles.usageExample}>
          <BilingualExample sourceLanguage={notes.target} translationLanguage={notes.explanationLanguage}
            source={<HighlightWord text={notes.usageExample} target={notes.word} language={notes.target}/>}
            translation={notes.usageExampleTranslation}/>
        </div>}
      </section>}
    </section>
  </Disclosure>;
}
