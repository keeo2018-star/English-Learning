"use client";
import {frenchMetadataUrl} from '@/lib/french-pronunciation';
import {JapaneseReadingText} from '@/components/ui/japanese-reading';
import {useConnections} from './use-connections';
import {QuickTranslationProvider,QuickTranslationScope,QuickTranslationAction,useQuickTranslation,type QuickScope} from '@/components/quick-translation/quick-translation';
import {VisibleReferenceExample} from '@/components/learning/reference-reading';
import {Disclosure} from '@/components/ui/disclosure';
import {ReferenceSection} from './reference-section';
import {contentIssues,primaryMeaning} from '@/lib/learning-quality';
import { Button } from '@/components/ui/button';
import { useInputModality } from '@/components/ui/use-input-modality';
import {type LearningCollection} from '@/lib/collections';
import {CollectionReference} from './collection-reference';
import {ImeTextarea} from '@/components/ui/ime-field';
import {imeBlocksSubmit,formIsComposing} from '@/lib/ime';
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import type { DictionaryResult } from "@/lib/dictionary";
import { Icon, IconButton } from "@/components/ui/icon";
import { Sheet } from "@/components/ui/sheet";
import { Feedback, LoadingState } from "@/components/ui/states";
import { VocabularyRow } from "@/components/ui/vocabulary-row";
import type { ReactNode } from "react";
import {flushSync} from "react-dom";
import { rememberPronunciations } from "@/lib/pronunciation";
import styles from "./dictionary.module.css";
import {dictionaryReference,ReferenceRequestError} from '@/lib/dictionary-client';
import { RelatedWords,type RelatedInput } from './related-words';
import {stopPronunciation} from '@/lib/pronunciation';
import {DictionaryPronunciation,DictionaryReferenceContent} from './dictionary-reference';
import {BilingualSearch} from './bilingual-search';
import {pronunciationSense,referenceSense,referenceAdvisories} from '@/lib/dictionary-sense';
import {useLearningNotes} from './learning-notes';
import {CompareWords} from './compare-words';
import {AiMeaningPanel} from './ai-meaning-panel';
import { VideoContextSection } from './video-context-section';
export function DictionaryButton({ word, meaning, onSaveMeaning,onRelatedSave,savedWords,collection,example, browse, details, metadata, management, blockClose,reading }: {
    reading?:unknown;browse?:boolean; blockClose?:boolean; details?:ReactNode; management?:ReactNode; metadata?:string; example?:string;collection?:LearningCollection;onRelatedSave?:(input:RelatedInput)=>Promise<void>;savedWords?:string[];
    onSaveMeaning?: (meaning: string) => Promise<void>;
    word: string;
    meaning: string;
}) {
    const [open, setOpen] = useState(false);
    const dialogId = useId();
    const trigger = useRef<HTMLButtonElement>(null);
    const modality = useInputModality(!browse);
    const openEntry=()=>setOpen(true);
    return <>{browse ? <VocabularyRow title={<JapaneseReadingText text={word} collection={collection} reading={reading} lookupReading={false}/>} expression={word} meaning={meaning} metadata={metadata} buttonRef={trigger} onClick={openEntry}/> :
      <Button ref={trigger} variant="secondary" size="medium" className="wb-dictionary-action" data-input-modality={modality} aria-label={"Dictionary for " + word} aria-expanded={open} aria-controls={open?dialogId:undefined} aria-haspopup="dialog" onClick={openEntry}>Dictionary <Icon name="chevronRight" size={16}/></Button>}
      {open && <QuickTranslationRoot collection={collection} onSave={onRelatedSave} savedWords={savedWords}><DictionarySheet reading={reading} returnFocus={trigger} blockClose={blockClose} details={details} management={management} example={example} collection={collection} dialogId={dialogId} word={word} meaning={meaning} onSaveMeaning={onSaveMeaning} onRelatedSave={onRelatedSave} savedWords={savedWords} onClose={() => setOpen(false)}/></QuickTranslationRoot>}</>;
}
function DictionarySheet({returnFocus,searchOnly=false, dialogId, word:rootWord, meaning:rootMeaning, onSaveMeaning:rootSaveMeaning, onClose,onRelatedSave,savedWords,collection,example,details,management,blockClose,reading }: {
    reading?:unknown;blockClose?:boolean; details?: ReactNode; management?: ReactNode; returnFocus?:React.RefObject<HTMLButtonElement|null>;
    example?:string;collection?:LearningCollection;onRelatedSave?:(input:RelatedInput)=>Promise<void>;savedWords?:string[];
    onSaveMeaning?: (meaning: string) => Promise<void>;
    dialogId: string;
    word: string;
    meaning: string;
    onClose: () => void;searchOnly?:boolean;
}) {
    const englishReference=!collection||collection.target_language==='en';
    const [trail,setTrail]=useState<{word:string;scroll:number}[]>([]);
    const word=trail.at(-1)?.word||rootWord,meaning=trail.length?'':rootMeaning,onSaveMeaning=trail.length?undefined:rootSaveMeaning;
    const dialog = useRef<HTMLDivElement>(null), restoreScroll=useRef(0);
    const savingMeaning = useRef(false);
    const meaningInput = useRef<HTMLTextAreaElement>(null);
    const editScroll = useRef(0);
    const editButton = useRef<HTMLButtonElement>(null);
    const [editingMeaning, setEditingMeaning] = useState(false), [draft, setDraft] = useState(meaning),
        [meaningBusy, setMeaningBusy] = useState(false), [meaningError, setMeaningError] = useState(""), [meaningSaved, setMeaningSaved] = useState(false);
    function finishEditing() {
        setEditingMeaning(false);
        setMeaningError('');
        requestAnimationFrame(()=>{
            dialog.current?.scrollTo({top:editScroll.current});
            editButton.current?.focus({preventScroll:true});
        });
    }
    function beginEditing() {
        editScroll.current=dialog.current?.scrollTop??0;
        flushSync(()=>{setDraft(meaning);setMeaningError('');setMeaningSaved(false);setEditingMeaning(true);});
        dialog.current?.scrollTo({top:0});
        meaningInput.current?.focus({preventScroll:true});
    }
    async function saveMeaning(event: React.FormEvent<HTMLFormElement>) {
        event.preventDefault();
        event.stopPropagation();
        if (!onSaveMeaning || savingMeaning.current || imeBlocksSubmit(event.currentTarget,event.timeStamp)) return;
        const value = draft.trim();
        if (!value) { setMeaningError("Enter your meaning before saving."); return; }
        savingMeaning.current = true; setMeaningBusy(true); setMeaningError("");
        try { await onSaveMeaning(value); setMeaningSaved(true); finishEditing(); }
        catch (error) { setMeaningError(error instanceof Error ? error.message : "Could not save your meaning. Please try again."); }
        finally { savingMeaning.current = false; setMeaningBusy(false); }
    }
    const [closeAlert,setCloseAlert]=useState(false);
    function requestClose() {
        if(blockClose){setCloseAlert(true);return;}
        if (savingMeaning.current || formIsComposing(dialog.current)) return;
        if (editingMeaning && draft !== meaning) { setMeaningError("Save or cancel your edit before closing."); meaningInput.current?.focus({preventScroll:true}); return; }
        onClose();
    }
    useEffect(() => { if (editingMeaning) meaningInput.current?.focus({preventScroll:true}); }, [editingMeaning]);
    const [visibleExample,setVisibleExample]=useState('');
    const [result, setResult] = useState<DictionaryResult | null>(null), [error, setError] = useState<{message:string;status?:number}|null>(null), [attempt, setAttempt] = useState(0);
    useEffect(() => {
        if(searchOnly||!englishReference)return;
        const controller = new AbortController();
        (async () => {
            try {
                const data=await dictionaryReference(word);
                if (!controller.signal.aborted) {
                    rememberPronunciations(word, data.phonetics);
                    setResult(data);
                }
            }
            catch (e) {
                if (!controller.signal.aborted) {
                    setError({status:e instanceof ReferenceRequestError?e.status:undefined,
                        message:e instanceof TypeError?"The dictionary couldn’t be reached.":e instanceof Error?e.message:"The dictionary is unavailable."});
                }
            }
        })();
        return () => controller.abort();
    }, [word, attempt,searchOnly,englishReference]);
    function resetEntry(){setVisibleExample('');stopPronunciation();setResult(null);setError(null);setMeaningError('');setMeaningSaved(false);setEditingMeaning(false);}
    function navigate(next:string){if(savingMeaning.current||formIsComposing(dialog.current))return;if(blockClose){setCloseAlert(true);return;}if(editingMeaning){setMeaningError('Save or cancel your edit before exploring another entry.');meaningInput.current?.focus({preventScroll:true});return;}resetEntry();restoreScroll.current=0;setTrail(old=>next.trim().toLowerCase()===rootWord.trim().toLowerCase()?[]:[...old.slice(-18),{word:next,scroll:dialog.current?.scrollTop||0}]);requestAnimationFrame(()=>{dialog.current?.scrollTo({top:0});});}
    function back(){if(editingMeaning)return;if(savingMeaning.current||formIsComposing(dialog.current))return;const top=trail.at(-1)?.scroll||0;resetEntry();restoreScroll.current=top;setTrail(old=>old.slice(0,-1));requestAnimationFrame(()=>dialog.current?.scrollTo({top}));}
    const target=collection?.target_language||'en';
    const explanation=collection?.explanation_language||'zh-CN';
    const level=collection?.proficiency_level||'unspecified';
    const partOfSpeech=result?.english[0]?.partOfSpeech||'';
    const sense=primaryMeaning(meaning);
    const notesReady=!searchOnly&&(!englishReference||!!result||!!error);
    const notesInput=useMemo(()=>notesReady?{word,target,explanation,level,partOfSpeech,meaning:sense}:null,
      [notesReady,word,target,explanation,level,partOfSpeech,sense]);
    const learningNotes=useLearningNotes(notesInput);
    const connectionsInput=useMemo(()=>notesInput?{...notesInput,meaning:meaning.trim().slice(0,400)||notesInput.meaning,partOfSpeech:learningNotes.notes?.senses?.[0]?.partOfSpeech||notesInput.partOfSpeech,selectedSense:primaryMeaning(notesInput.meaning||learningNotes.notes?.senses?.[0]?.meaning||learningNotes.notes?.aiMeaning||'',180),example:((!trail.length?example:undefined)||learningNotes.notes?.usageExample||'').slice(0,400)}:null,[notesInput,learningNotes.notes,example,trail.length,meaning]);
    const connections=useConnections(connectionsInput,learningNotes.cacheReady,learningNotes.status);
    const grammar=referenceSense(result,word,meaning);
    const sensePronunciation=target==='en'?pronunciationSense(word,grammar):null;
    const [relatedCandidates,setRelatedCandidates]=useState<{word:string;meaning:string;terms:string[]}|null>(null);
    const receiveCandidates=useCallback((terms:string[])=>setRelatedCandidates({word,meaning,terms}),[word,meaning]);
    const candidates=useMemo(()=>relatedCandidates?.word===word&&relatedCandidates.meaning===meaning?relatedCandidates.terms:[],[relatedCandidates,word,meaning]);
    const exploration=<>
      {<RelatedWords connections={connections} target={target} explanation={explanation} referenceReady={notesReady} key={JSON.stringify(['related',word,meaning,target,explanation,collection?.id])} word={word} meaning={!trail.length?meaning.trim()||result?.chinese[0]||'':result?.chinese[0]||''} synonyms={result?.synonyms||[]} onOpen={navigate} onSave={onRelatedSave} savedWords={savedWords} onCandidates={receiveCandidates}/>}
      <CompareWords connections={connections} key={JSON.stringify([word,collection?.id,sense])} input={notesInput} state={learningNotes} candidates={candidates}/>
    </>;
    const savedMeaning=meaning.trim();
    const compactMeaning=Array.from(savedMeaning).length>180?primaryMeaning(savedMeaning,150):savedMeaning;
    const issues=[...contentIssues({word,meaning,example}),...referenceAdvisories(result,meaning)];
    const formId=dialogId+'-meaning';
    return <Sheet footer={editingMeaning&&<><Button type="button" variant="secondary" disabled={meaningBusy} onClick={finishEditing}>Cancel</Button><Button type="submit" form={formId} disabled={meaningBusy}>{meaningBusy?'Saving…':'Save meaning'}</Button></>} id={dialogId} portal title={editingMeaning?"Edit meaning":"Dictionary"} wide swipe={!editingMeaning&&!blockClose} onBackdrop bodyRef={dialog} busy={meaningBusy} returnFocus={returnFocus} onClose={requestClose}><QuickTranslationScope collection={collection} sense={{word,meaning:sense}} onSave={onRelatedSave} savedWords={savedWords} onOpenDictionary={navigate}>
 {editingMeaning&&<form id={formId} className={styles.meaningEditor} onSubmit={saveMeaning} aria-label="Edit my meaning">
   <h3>{word}</h3>
   <label>My meaning<ImeTextarea aria-label="My meaning" lang={collection?.explanation_language==='en'?'en':'zh-Hans'} autoCapitalize="none" autoCorrect="off" spellCheck={false} ref={meaningInput} value={draft} onValueChange={setDraft} maxLength={2000} required readOnly={meaningBusy}/></label>
   {meaningError&&<p role="alert">{meaningError}</p>}
 </form>}
 <div hidden={editingMeaning}>
 {searchOnly?<BilingualSearch onSave={onRelatedSave} savedWords={savedWords}/>:<div className={styles.content}>
 {trail.length>0&&<button type="button" className="text-button" onClick={back}>Back to {trail.length>1?trail[trail.length-2].word:rootWord}</button>}
 <h2 className={`${styles.hero} wb-learning-content`}><JapaneseReadingText text={word} collection={collection} reading={!trail.length?reading:undefined}/></h2>
 {sensePronunciation ? <p className="wb-supporting">{grammar}{sensePronunciation.ipa&&
   <> · {sensePronunciation.ipa[0]}{sensePronunciation.ipa[1]!==sensePronunciation.ipa[0]&&<> UK · {sensePronunciation.ipa[1]} US</>}</>}
   <small className={styles.senseAudioNote}>Sense-specific audio is unavailable.</small>
 </p> : <DictionaryPronunciation word={word} language={collection?.target_language} phonetics={result?.phonetics??[]} partOfSpeech={grammar} activeStyle/>}
 <AiMeaningPanel key={JSON.stringify([word,collection?.id,sense])} tools={<QuickTranslationAction/>} state={learningNotes} meaning={meaning} target={target} explanation={explanation}/>
 {!trail.length&&(onSaveMeaning||meaning)&&<aside className={styles.personal}>
 <div className={styles.personalHeader}><h3 className="wb-ui-text">{onSaveMeaning?"My meaning":"Meaning"}</h3>{onSaveMeaning && !editingMeaning && <IconButton ref={editButton} icon="pencil" label="Edit my meaning" onClick={beginEditing}/>}</div>
 <p className="wb-learning-content">{compactMeaning}</p>{compactMeaning!==savedMeaning&&<Disclosure label="Show more"><p className="wb-learning-content">{meaning}</p></Disclosure>}{meaningSaved && <span role="status" className={`${styles.savedNote} wb-ui-text`}>Meaning saved.</span>}
 </aside>}
 {englishReference&&!result && !error && <LoadingState label="Looking up dictionary reference…"/>}
 {error && <div><Feedback>{error.status===404?(/\s/u.test(word)?'No exact reference for this expression.':'No exact dictionary entry available.'):error.message}</Feedback>{error.status!==404&&error.status!==400&&<Button variant="ghost" onClick={() => { setError(null); setResult(null); setAttempt(v => v + 1); }}>Try again</Button>}</div>}
 {!trail.length&&<VisibleReferenceExample.Provider value={setVisibleExample}><div className={styles.savedDetails} data-saved-example>{details}</div></VisibleReferenceExample.Provider>}
 {closeAlert&&blockClose&&<p role="alert">Save or cancel your entry edit before closing.</p>}
 <DictionaryReferenceContent key={word} result={result&&collection?.explanation_language==='en'?{...result,chinese:[],examples:result.examples.map(example=>({...example,translation:''}))}:result} word={word} exploration={exploration} savedMeaning={meaning} savedExample={!trail.length?example:undefined} visibleExample={visibleExample}/>
 {collection&&!englishReference&&<ReferenceSection label="Definitions / Other meanings" lazy><CollectionReference key={collection.target_language + ":" + word} word={word} language={collection.target_language}/>{collection.target_language==='fr'&&frenchMetadataUrl(word)&&<p className={styles.credit}><a href={frenchMetadataUrl(word)!.replace(/\.jsonl$/,'.html')} target="_blank" rel="noreferrer">French recordings · Wiktionary / Wikimedia Commons</a>{' · '}<a href="https://dict.youdao.com/" target="_blank" rel="noreferrer">French TTS · Youdao</a></p>}</ReferenceSection>}
 {!trail.length&&issues.length>0&&<ReferenceSection label="Check saved learning content"><p className="wb-supporting">Your original content is unchanged. Review the intended meaning and edit only if needed.</p><ul>{issues.map(issue=><li key={issue}>{issue}</li>)}</ul>{onSaveMeaning&&<button type="button" className="text-button" onClick={beginEditing}>Choose my meaning</button>}</ReferenceSection>}
 {englishReference&&<>
 <ReferenceSection label="Real-world examples" lazy unmountOnClose><VideoContextSection key={"video:"+word} word={word} /></ReferenceSection>
 </>}


 {!trail.length&&management}
 </div>}
 </div>
 </QuickTranslationScope></Sheet>;
}


export function DictionarySearchButton({onSave,savedWords}:{onSave?:(input:RelatedInput)=>Promise<void>;savedWords?:string[]}){const [open,setOpen]=useState(false),id=useId();return <><button type="button" className="text-button dictionary-shortcut" aria-haspopup="dialog" aria-expanded={open} onClick={()=>setOpen(true)}>Dictionary ↔ 中文</button>{open&&<QuickTranslationRoot onSave={onSave} savedWords={savedWords}><DictionarySheet dialogId={id} word="" meaning="" searchOnly onRelatedSave={onSave} savedWords={savedWords} onClose={()=>setOpen(false)}/></QuickTranslationRoot>}</>;}

export function QuickTranslationRoot({children,resetKey,...scope}:QuickScope&{children:ReactNode;resetKey?:string}){
 const parent=useQuickTranslation(),[entry,setEntry]=useState<{word:string;meaning:string;scope:QuickScope}|null>(null),id=useId();
 useEffect(()=>{queueMicrotask(()=>setEntry(null));},[resetKey,scope.collection?.id]);
 if(parent)return <>{children}</>;
 return <QuickTranslationProvider {...scope} resetKey={resetKey} onOpenDictionary={(word,meaning,selected)=>setEntry({word,meaning,scope:selected})}>{children}{entry&&<DictionarySheet dialogId={id} word={entry.word} meaning={entry.meaning} collection={entry.scope.collection} onRelatedSave={entry.scope.onSave} savedWords={entry.scope.savedWords} onClose={()=>setEntry(null)}/>}</QuickTranslationProvider>;
}
