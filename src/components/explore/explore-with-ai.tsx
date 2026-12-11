'use client';
import {useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react';
import {Sheet} from '@/components/ui/sheet';
import {Collapse} from '@/components/ui/collapse';
import {Button} from '@/components/ui/button';
import {Icon,IconButton} from '@/components/ui/icon';
import {ImeInput,ImeTextarea} from '@/components/ui/ime-field';
import {DictionaryButton} from '@/components/dictionary/dictionary-sheet';
import {PronunciationControl} from '@/components/dictionary/pronunciation-control';
import {HighlightWord} from '@/components/dictionary/highlight-word';
import {requestExplore} from '@/lib/ai-client';
import {formIsComposing,imeBlocksSubmit} from '@/lib/ime';
import {editedExploreTerm,exploreKey,exploreText,type ExploreInput,type ExploreSave,type ExploreTerm} from '@/lib/explore';
import {learningLanguages,targetText,type LearningCollection} from '@/lib/collections';
import {primaryMeaning} from '@/lib/learning-quality';
import {stopPronunciation} from '@/lib/pronunciation';
import {emptyExplore,keepExplore,readExplore,type ExploreSession} from './explore-session';
import styles from './explore.module.css';

const prompts={
 'ja-JP':['日语点餐常用表达','Japanese phrases for making plans','日语里委婉拒绝的说法','Expressions for Japanese workplace conversations'],
 en:['星座相关的词','Ways to politely disagree at work','Describing someone who sends mixed signals','Words related to tennis matches','More expressive ways to describe a personality'],
 fr:['French phrases for ordering food','法语日常寒暄','How to politely ask for directions in French','French expressions for making plans'],
 es:['Spanish expressions for everyday conversations','西班牙语旅行表达','How to order food politely in Spanish','Spanish vocabulary for tennis matches'],
 'zh-CN':['Chinese phrases for ordering food','How to politely disagree in Chinese','中文里形容人的性格','Chinese expressions for making plans'],
};

export function ExploreWithAi({collection,owner,library,onSave,disabled=false}:{collection?:LearningCollection;owner?:string;library:{word:string}[];onSave:(input:ExploreSave)=>Promise<void>;disabled?:boolean}){
 const target=collection?.target_language||'en',explanation=collection?.explanation_language||'zh-CN',level=collection?.proficiency_level||'unspecified';
 const scope=JSON.stringify([owner,collection?.id,target,explanation,level]);
 const [session,setSession]=useState(()=>readExplore(scope,{target,explanation,level})),state=useRef(session);
 const [bulkProgress,setBulkProgress]=useState('');
 const [open,setOpen]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[saveErrors,setSaveErrors]=useState<Record<string,string>>({}),[saving,setSaving]=useState<string[]>([]),[batchBusy,setBatchBusy]=useState(false),[saveNotice,setSaveNotice]=useState(''),[editing,setEditing]=useState<string[]>([]),[ideas,setIdeas]=useState(0),[storageWarning,setStorageWarning]=useState(false),[confirmNew,setConfirmNew]=useState(false);
 const lastAttempt=useRef<string|undefined>(undefined);
 const body=useRef<HTMLDivElement>(null),trigger=useRef<HTMLButtonElement>(null),active=useRef<AbortController|null>(null),saveLocks=useRef(new Set<string>()),batchLock=useRef(false),alive=useRef(true),ids=useRef(new Map<string,{fingerprint:string;id:string}>());
 const update=(change:(current:ExploreSession)=>ExploreSession)=>{state.current=change(state.current);const stored=keepExplore(scope,state.current);if(alive.current){setSession(state.current);if(!stored)setStorageWarning(true);}};
 const edited=(item:ExploreTerm,s:ExploreSession=state.current)=>Object.hasOwn(s.edits,exploreKey(item.term))?s.edits[exploreKey(item.term)]:item;
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;active.current?.abort();};},[]);
 useLayoutEffect(()=>{if(open&&body.current)body.current.scrollTop=state.current.scroll;},[open]);
 const known=useMemo(()=>new Set([...library.map(item=>item.word),...session.saved].map(exploreKey)),[library,session.saved]);
 const entries=session.batches.flatMap(batch=>batch.result.items);
 const eligible=entries.filter(item=>!known.has(exploreKey(edited(item,session).term)));
 const directions=session.batches.at(-1)?.result.directions||[];
 const canContinue=session.followups.length<6&&entries.length<140;
 const composition=()=>!!body.current&&formIsComposing(body.current);
 function close(){if(composition())return;active.current?.abort();active.current=null;setBusy(false);if(body.current)update(s=>({...s,scroll:body.current!.scrollTop}));stopPronunciation();setOpen(false);}
 async function generate(followup?:string){
  if(active.current||!collection||!owner||composition())return;
  const current=state.current,topic=current.topic.trim(),more=followup?.trim();
  if(!topic||current.batches.length&&(!more||!canContinue))return;
  const followups=more?[...current.followups,more]:[];
  const input:ExploreInput={topic,followups,exclude:current.batches.flatMap(batch=>batch.result.items.map(item=>item.term)),target,explanation,level};
  lastAttempt.current=more;if(more)update(s=>({...s,followup:more}));
  const controller=new AbortController();active.current=controller;setBusy(true);setError('');
  try{
   const result=await requestExplore(collection.id,input,controller.signal);if(controller.signal.aborted||!alive.current)return;
   // Prioritise new terms once when a batch arrives; saving never reorders rows.
   const libraryKeys=new Set([...library.map(item=>item.word),...state.current.saved].map(exploreKey));
   const ordered=result.complete_set?result:{...result,items:[...result.items].sort((a,b)=>Number(libraryKeys.has(exploreKey(a.term)))-Number(libraryKeys.has(exploreKey(b.term))))};
   update(s=>({...s,followups,followup:'',batches:[...s.batches,{label:more||topic,result:ordered}]}));
  }catch(e){if(!controller.signal.aborted&&alive.current)setError(e instanceof Error?e.message:'Exploration is unavailable. Your draft is kept.');}
  finally{if(active.current===controller){active.current=null;if(alive.current)setBusy(false);}}
 }
 function toggle(key:string){update(s=>({...s,expanded:s.expanded.includes(key)?s.expanded.filter(x=>x!==key):[...s.expanded,key]}));}
 function changeItem(original:ExploreTerm,patch:Partial<ExploreTerm>){const key=exploreKey(original.term);update(s=>({...s,edits:{...s.edits,[key]:editedExploreTerm(original,{...edited(original,s),...patch})}}));setSaveErrors(s=>({...s,[key]:''}));}
 async function save(original:ExploreTerm){
  const key=exploreKey(original.term),item=edited(original),termKey=exploreKey(item.term);
  if(!collection||saveLocks.current.size||known.has(termKey)||composition())return 'duplicate';
  saveLocks.current.add(key);if(alive.current){setSaving([key]);setSaveErrors(s=>({...s,[key]:''}));}
  try{
   const word=exploreText(item.term,120),meaning=exploreText(item.short_meaning,2000),example=exploreText(item.example||'',500);
   if(!targetText(word,target,120)||!meaning)throw Error('Enter a valid vocabulary title and meaning before saving.');
   const changed=word!==original.term||example!==(original.example||''),input:ExploreSave={word,meaning,example,item_type:item.content_type,example_source:example?(changed?'personal':'ai'):null,learning_details:{source:item.reference?'reference':'ai',reference:item.reference,sourceLanguage:target,explanationLanguage:explanation,partOfSpeech:item.part_of_speech,usage:item.usage_note,...(!changed&&example&&item.example_translation?{exampleTranslation:item.example_translation}:{}),...(example?{exampleSource:changed?'personal' as const:'ai' as const}:{})}};
   const fingerprint=JSON.stringify(input);let request=ids.current.get(key);if(!request||request.fingerprint!==fingerprint){request={fingerprint,id:crypto.randomUUID()};ids.current.set(key,request);}
   await onSave({...input,request_id:request.id});
   update(s=>({...s,saved:[...s.saved,item.term]}));return 'saved';
  }catch(e){if(alive.current)setSaveErrors(s=>({...s,[key]:e instanceof Error?e.message:'Could not save. Retry.'}));return 'failed';}
  finally{saveLocks.current.delete(key);if(alive.current)setSaving([]);}
 }
 async function saveAll(){
  if(batchLock.current||saveLocks.current.size||composition())return;
  batchLock.current=true;setBatchBusy(true);setSaveNotice('');setBulkProgress('Preparing…');let saved=0,failed=0;
  const list=entries.filter(item=>!known.has(exploreKey(edited(item).term)));
  const seen=new Set(known);let processed=0;
  try{for(const original of list){if(!alive.current)break;const item=edited(original),key=exploreKey(item.term);if(seen.has(key))continue;const result=await save(original);if(result==='saved'){saved++;seen.add(key);}else if(result==='failed')failed++;processed++;if(alive.current)setBulkProgress(`${processed} / ${list.length} checked · ${saved} saved${failed?` · ${failed} to retry`:''}`);}}
  finally{batchLock.current=false;if(alive.current){setBatchBusy(false);setBulkProgress('');setSaveNotice(`${saved} saved${failed?` · ${failed} couldn’t save — retry individually or Save all new`:''}. Existing entries were kept.`);}}
 }
 function newTopic(){if(batchLock.current||saveLocks.current.size||composition())return;active.current?.abort();active.current=null;setBusy(false);update(()=>emptyExplore());setError('');setEditing([]);setSaveErrors({});setSaveNotice('');setConfirmNew(false);if(body.current)body.current.scrollTop=0;}
 return <>
  <button ref={trigger} type="button" className={`text-button ${styles.entry}`} disabled={disabled} aria-haspopup="dialog" aria-expanded={open} onClick={()=>setOpen(true)}><Icon name="discover" size={16}/> Explore with AI</button>
  {open&&<Sheet title="Explore with AI" swipe={editing.length===0&&!batchBusy&&!saving.length} onClose={close} onBackdrop portal bodyRef={body} returnFocus={trigger}>
   <div className={styles.explore} data-explore data-language-target={target}>
    <p className={styles.disclosure}>Your prompt and follow-ups are sent to Gemini. AI suggestions need your judgment. {learningLanguages[target].label} · {explanation==='zh-CN'?'中文解释':'English explanations'}</p>
    {!collection||!owner?<p role="status">Choose a learning Collection and sign in to explore. Regular Add remains available.</p>:<>
    {!session.batches.length?<>
     <form className={styles.promptForm} onSubmit={event=>{event.preventDefault();event.stopPropagation();if(!imeBlocksSubmit(event.currentTarget,event.timeStamp))void generate();}}>
      <ImeTextarea aria-label="What would you like to learn or express?" placeholder="What would you like to learn or express?" rows={2} maxLength={600} value={session.topic} onValueChange={topic=>{update(s=>({...s,topic}));setError('');}} readOnly={busy} autoCapitalize="sentences" enterKeyHint="go" onInput={event=>{const el=event.currentTarget;el.style.height='auto';el.style.height=Math.min(180,el.scrollHeight)+'px';}} onKeyDown={event=>{if(event.key==='Enter'&&!event.shiftKey){event.preventDefault();event.currentTarget.form?.requestSubmit();}}}/>
      <Button type="submit" variant="ai" size="medium" disabled={busy||!session.topic.trim()} aria-busy={busy}>{busy?'Exploring…':'Explore'}</Button>
     </form>
     <div className={styles.ideas} aria-label="Example prompts">{[0,1,2].map(offset=>{const prompt=prompts[target][(ideas+offset)%prompts[target].length];return <button type="button" key={prompt} disabled={busy} onClick={()=>update(s=>({...s,topic:prompt}))}>{prompt}</button>;})}<button type="button" className="text-button" disabled={busy} onClick={()=>setIdeas(n=>n+1)}>More ideas</button></div>
    </>:<>
     <div className={styles.topic}><strong>{session.topic}</strong><button type="button" className="text-button" disabled={batchBusy||saving.length>0} onClick={()=>setConfirmNew(true)}>New topic</button></div>
     {confirmNew&&<div className={styles.notice} role="group" aria-label="Start a new topic?"><p>Replace this exploration? Saved entries stay in your Library.</p><Button variant="secondary" size="small" onClick={()=>setConfirmNew(false)}>Keep exploring</Button><Button size="small" onClick={newTopic}>Start new topic</Button></div>}
     <div className={styles.resultTools}><span role="status">{batchBusy?bulkProgress:`${entries.length} suggestions · ${entries.length-eligible.length} saved`}</span>{eligible.length>0&&<Button variant="secondary" size="small" compactSurface disabled={batchBusy||saving.length>0} aria-busy={batchBusy} onClick={()=>void saveAll()}>{batchBusy?'Saving…':'Save all new'}</Button>}</div>
     {session.batches.map((batch,index)=>{const categories=[...new Set(batch.result.items.map(item=>item.semantic_category))],fragmented=!batch.result.complete_set&&(categories.length>3||categories.some(category=>batch.result.items.filter(item=>item.semantic_category===category).length<2)),groups=fragmented?['']:categories;return <section className={styles.batch} key={index} aria-label={index?batch.label:'Vocabulary suggestions'}>
      {batch.result.complete_set&&<p className={styles.disclosure}><a href={batch.result.complete_set.source} target="_blank" rel="noreferrer">Complete reference set · {batch.result.complete_set.count} / {batch.result.complete_set.expected}</a></p>}
      {index>0&&<p className={styles.followupLabel}>{batch.label}</p>}
      {!batch.result.items.length&&<p role="status" className={styles.disclosure}>No new useful vocabulary was returned. Refine your request below.</p>}
      {groups.map(group=><section key={group} className={styles.group}>{group&&<h3 lang={explanation}>{group}</h3>}<div className={styles.itemsGrid}>{batch.result.items.filter(item=>fragmented||item.semantic_category===group).map(original=>{
       const key=exploreKey(original.term),item=edited(original,session),preview=primaryMeaning(item.short_meaning,explanation==='zh-CN'?48:90),isSaved=known.has(exploreKey(item.term)),expanded=session.expanded.includes(key),edit=editing.includes(key);
       return <article key={key} className={styles.item} data-wide={expanded||item.term.length>22||item.term.trim().split(/\s+/).length>2||undefined} data-saved={isSaved||undefined} data-explore-term={original.term}>
        <div className={styles.row}><button type="button" className={styles.term} aria-label={'Explore '+item.term} aria-expanded={expanded} onClick={()=>toggle(key)}><strong lang={target}>{item.term||original.term}</strong><span lang={explanation}>{preview} <Icon name="chevronDown" size={16}/></span></button><IconButton icon={isSaved?'check':'add'} label={(isSaved?'Saved ':'Save ')+item.term} disabled={isSaved||batchBusy||saving.length>0} aria-busy={saving.includes(key)} onClick={()=>void save(original)}/></div>
        <Collapse open={expanded}><div className={styles.details}>
         {preview!==item.short_meaning&&<p lang={explanation}>{item.short_meaning}</p>}
         {item.usage_note&&<p lang={explanation}>{item.usage_note}</p>}
         {item.example&&<div className={styles.example}><p lang={target}><HighlightWord text={item.example} target={item.term} language={target}/></p>{item.example_translation&&<p lang={explanation}>{item.example_translation}</p>}</div>}
         <div className={styles.actions}><PronunciationControl text={item.term} language={target} compact/><DictionaryButton word={item.term} meaning={item.short_meaning} example={item.example} collection={collection} savedWords={[...library.map(x=>x.word),...session.saved]} onRelatedSave={onSave}/>{!isSaved&&<button className="text-button" type="button" disabled={batchBusy||saving.length>0} aria-expanded={edit} onClick={()=>setEditing(s=>s.includes(key)?s.filter(x=>x!==key):[...s,key])}>Edit before saving</button>}</div>
         {edit&&!isSaved&&<div className={styles.editor}><label>Vocabulary<ImeInput aria-label={'Vocabulary for '+original.term} lang={target} value={item.term} onValueChange={term=>changeItem(original,{term})} maxLength={120} readOnly={batchBusy||saving.length>0} autoCapitalize="none"/></label><label>My meaning<ImeTextarea aria-label={'Meaning for '+original.term} lang={explanation} value={item.short_meaning} onValueChange={short_meaning=>changeItem(original,{short_meaning})} maxLength={2000} rows={2} readOnly={batchBusy||saving.length>0}/></label><label>Example<ImeTextarea aria-label={'Example for '+original.term} lang={target} value={item.example||''} onValueChange={example=>changeItem(original,{example,example_translation:undefined})} rows={2} maxLength={500} readOnly={batchBusy||saving.length>0}/></label></div>}
        </div></Collapse>
        {Object.hasOwn(saveErrors,key)&&saveErrors[key]&&<p className={styles.error} role="alert">{saveErrors[key]} <button type="button" className="text-button" disabled={batchBusy||saving.length>0} onClick={()=>void save(original)}>Retry save</button></p>}
       </article>;
      })}</div></section>)}
     </section>;})}
     {saveNotice&&<p className={styles.disclosure} role="status">{saveNotice}</p>}
     {canContinue?<div className={styles.deeper}><h3>Explore deeper</h3><div className={styles.directions}>{directions.map(direction=><button type="button" key={direction} disabled={busy} onClick={()=>void generate(direction)} lang={explanation}>{direction}<Icon name="right" size={16}/></button>)}</div><form className={styles.followup} onSubmit={event=>{event.preventDefault();event.stopPropagation();if(!imeBlocksSubmit(event.currentTarget,event.timeStamp))void generate(state.current.followup);}}><ImeInput aria-label="Ask more" placeholder="Ask more…" value={session.followup} maxLength={300} readOnly={busy} onValueChange={followup=>{update(s=>({...s,followup}));setError('');}} enterKeyHint="go"/><IconButton type="submit" icon="right" label="Explore follow-up" disabled={busy||!session.followup.trim()}/></form>{busy&&<p role="status" className={styles.disclosure}>Exploring… Your earlier results are kept.</p>}</div>:<p className={styles.disclosure}>Start a new topic to explore further. Saved entries stay in your Library.</p>}
    </>}
    {error&&<p role="alert" className={styles.error}>{error} <button className="text-button" type="button" disabled={busy} onClick={()=>void generate(lastAttempt.current)}>Retry exploration</button></p>}
    {storageWarning&&<p className={styles.disclosure} role="status">Device storage is unavailable. Keep this page open to retain your exploration.</p>}
    </>}
   </div>
  </Sheet>}
 </>;
}
