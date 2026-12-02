'use client';
import {useId,useState} from 'react';
import {Button} from '@/components/ui/button';
import {Icon} from '@/components/ui/icon';
import {pronunciationSense} from '@/lib/dictionary-sense';
import {LearningNotes,type useLearningNotes} from './learning-notes';
import styles from './dictionary.module.css';

const glossKey=(text:string)=>text.normalize('NFKC').replace(/[\s。.;；,，、]+/gu,'').toLowerCase();
export function AiMeaningPanel({state,meaning='',target,explanation,comparisons=true}:{state:ReturnType<typeof useLearningNotes>;meaning?:string;target:string;explanation:string;comparisons?:boolean}){
 const [expanded,setExpanded]=useState(false),id=useId();
 const {notes,status,error,busy}=state;
 const cached=!!notes,checking=(!status||!state.cacheReady)&&!cached,unavailable=status?.available===false&&!cached;
 const statusText=status?.reason==='quota'?'AI limit reached.':status?.reason==='request'?'AI status unavailable.':'AI not enabled.';
 const sameMeaning=(text:string)=>!!meaning.trim()&&glossKey(text)===glossKey(meaning);
 function toggle(){
  if(expanded){setExpanded(false);return;}
  setExpanded(true);
  if(!cached&&status?.available&&!busy&&!error)void state.generate();
 }
 return <section className={styles.aiPanel} aria-label="AI reference">
  <div className={styles.aiPanelTools}>
   <Button variant="ai" size="small" compactSurface aria-label="AI Meaning" aria-expanded={expanded} aria-controls={id} aria-busy={checking||busy} disabled={checking||busy} onClick={toggle}>AI Meaning <Icon name="chevronDown" size={16}/></Button>
   {checking&&<small role="status">Checking availability…</small>}
   {busy&&<small role="status">Generating…</small>}
   {unavailable&&!expanded&&<small>{statusText}</small>}
  </div>
  <div id={id} hidden={!expanded} className={styles.aiPanelBody}>
   {unavailable&&<p className={styles.status} role="status">{statusText}<Button variant="ghost" size="small" compactSurface onClick={state.checkAgain}>Check again</Button></p>}
   {error&&<p className={styles.status} role="status">{error}<Button variant="ghost" size="small" compactSurface disabled={busy||!status?.available} onClick={()=>void state.generate()}>Retry AI meaning</Button></p>}
   {notes&&<>{(notes.aiMeaning||!!notes.senses?.length)&&<section aria-label="AI meaning" className={styles.aiMeaning}>
    <h3>AI meaning</h3><small className={styles.credit}>AI-generated reference</small>
    {notes.senses?.length?notes.senses.map(sense=>{const ipa=target==='en'?pronunciationSense(notes.word,sense.partOfSpeech)?.ipa:undefined;return <div className={styles.aiSense} key={sense.meaning}>
     <small>{sense.partOfSpeech}{ipa&&<> · {ipa.join(' · ')}</>}</small>
     {!sameMeaning(sense.meaning)&&<p lang={explanation} className="wb-learning-content"><strong>{sense.meaning}</strong></p>}
     <p lang={explanation}>{sense.context}</p>
    </div>; }):notes.aiMeaning&&!sameMeaning(notes.aiMeaning)&&<p lang={explanation} className="wb-learning-content">{notes.aiMeaning}</p>}
   </section>}<LearningNotes notes={notes} comparisons={comparisons||(!notes.aiMeaning&&!notes.senses?.length&&!notes.usage&&!notes.collocations.length&&!notes.contexts.length&&!notes.usageExample)}/></>}
   {!notes&&!busy&&!checking&&!unavailable&&!error&&<p className={styles.status}>No cached explanation. Generate only when you need it.</p>}
   {!notes&&!unavailable&&!busy&&<small className={styles.credit}>Generation sends this entry and learning settings to Gemini.</small>}
  </div>
 </section>;
}
