'use client';
import {useCallback,useEffect,useRef,useState} from 'react';
import Link from 'next/link';
import {supabase} from '@/lib/supabase';
import {japaneseDiscoverBank,japaneseDiscoverState,type JapaneseDiscoverState} from '@/lib/japanese-discover';
import type {LearningCollection} from '@/lib/collections';
import {stopPronunciation} from '@/lib/pronunciation';
import {Card,Pill} from '@/components/ui/primitives';
import {Button} from '@/components/ui/button';
import {VocabularyTitle} from '@/components/ui/vocabulary-title';
import {DictionaryButton} from '@/components/dictionary/dictionary-sheet';
import type {RelatedInput} from '@/components/dictionary/related-words';
import {PronunciationControl} from '@/components/dictionary/pronunciation-control';
import {BilingualExample} from '@/components/learning/reference-reading';
import {HighlightWord} from '@/components/dictionary/highlight-word';
import styles from './discover.module.css';
export function JapaneseDiscover({collection,onSave}:{collection:LearningCollection;onSave:(input:RelatedInput)=>Promise<void>}){
 const [state,setState]=useState<JapaneseDiscoverState|null>(()=>japaneseDiscoverState(collection.preferences.japanese_discover_v1)),[error,setError]=useState(''),[busy,setBusy]=useState(false),[revealed,setRevealed]=useState('');
 const alive=useRef(true),working=useRef(false),retry=useRef<{action:string;item?:string}>({action:'get'});
 const perform=useCallback(async(action:string,item?:string)=>{if(!supabase||working.current)return;if(!navigator.onLine){setError('Connect to sync Japanese Discover. Offline Review remains available.');return;}working.current=true;setBusy(true);setError('');retry.current={action,item};try{const response=await supabase.rpc('noted_japanese_discover',{p_collection:collection.id,p_action:action,p_item:item||null}).abortSignal(AbortSignal.timeout(10000));if(response.error)throw response.error;const next=japaneseDiscoverState(response.data);if(!next)throw Error('Unreadable Japanese Discover progress.');if(alive.current)setState(next);}catch{if(alive.current)setError('Could not sync Japanese Discover. Your confirmed progress is kept. Retry.');}finally{working.current=false;if(alive.current)setBusy(false);}},[collection.id]);
 useEffect(()=>{alive.current=true;queueMicrotask(()=>{if(alive.current)void perform('get');});return()=>{alive.current=false;stopPronunciation();};},[perform,collection.proficiency_level]);
 const pending=state?.batch.filter(id=>!state.responses[id])||[],item=japaneseDiscoverBank.find(item=>item.id===pending[0]),completed=state?state.batch.length-pending.length:0,explanation=collection.explanation_language;
 useEffect(()=>()=>stopPronunciation(),[item?.id]);
 return <section aria-label="Japanese Discover">
  {error&&<p role="alert">{error} <Button variant="ghost" size="small" compactSurface disabled={busy} onClick={()=>void perform(retry.current.action,retry.current.item)}>Retry</Button></p>}
  {!state&&!error&&<p role="status">Opening Japanese Discover…</p>}
  {state&&<><div className={styles.batchHeader}><div><h2 className="wb-section-title">Your next words</h2><small>{state.level} · JLPT difficulty guidance</small></div><span>{completed} / {state.batch.length}</span></div>
  {item?<Card key={item.id} className={`${styles.blue} wb-learning-card wb-motion-card`}><Pill>{item.level}</Pill><VocabularyTitle text={item.word} collection={collection} reading={item.reading}/><PronunciationControl text={item.word} language="ja-JP" compact/>
   {revealed===item.id?<><p className={styles.meaning} lang={explanation}>{item.meaning[explanation]}</p><BilingualExample label="Example" sourceLanguage="ja-JP" source={<HighlightWord text={item.example} target={item.word} language="ja-JP"/>} translation={item.exampleTranslation[explanation]} translationLanguage={explanation}/><DictionaryButton word={item.word} meaning={item.meaning[explanation]} collection={collection} onRelatedSave={onSave}/><div className={styles.actions}><Button variant="secondary" disabled={busy} onClick={()=>void perform('know',item.id)}>I know it</Button><Button disabled={busy} onClick={()=>void perform('save',item.id)}>Save to Library</Button></div></>:<Button disabled={busy} onClick={()=>setRevealed(item.id)}>Reveal meaning</Button>}
  </Card>:<Card className={styles.blue}><h2>{state.batch.length?'Batch complete.':'You’ve explored this level’s current set.'}</h2><p>Your Japanese progress is saved separately. The starter bank contains six reviewed entries per level; JLPT does not publish an official vocabulary list.</p>{state.batch.length>0&&<Button disabled={busy} onClick={()=>void perform('next')}>Explore next words</Button>}<Link href="/add" className="text-button">Add your own vocabulary</Link></Card>}
  </>}
 </section>;
}
