"use client";
import {Disclosure} from '@/components/ui/disclosure';
import {ExploreWithAi} from '@/components/explore/explore-with-ai';
import type {ExploreSave} from '@/lib/explore';
import {senseEvidence} from '@/lib/learning-quality';
import {VocabularyTitle} from '@/components/ui/vocabulary-title';
import {Icon,IconButton} from '@/components/ui/icon';
import {Sheet} from '@/components/ui/sheet';
import {DictionaryButton} from './dictionary-sheet';
import {PhotoInput} from './photo-input';
import {SpeechInput} from './speech-input';
import {LanguagePicker} from '@/components/ui/language-picker';
import {Button} from '@/components/ui/button';
import {PronunciationControl} from './pronunciation-control';
import {pronunciationSense} from '@/lib/dictionary-sense';
import {inputLanguage,isOriginalEnglish,learningLanguages,targetText,type LearningCollection,type TargetLanguage} from '@/lib/collections';
import {aiStatus,requestTranslation,TranslationRequestError} from '@/lib/ai-client';
import type {TranslationCandidate} from '@/lib/translation-candidates';
import {englishResult,type SearchItem} from '@/lib/bilingual-contract';
import {dictionaryReference,rememberDictionaryReference} from '@/lib/dictionary-client';
import {selectExample} from '@/lib/example-quality';
import {HighlightWord} from './highlight-word';
import {ImeTextarea} from '@/components/ui/ime-field';
import {formIsComposing,imeBlocksSubmit} from '@/lib/ime';
import Link from 'next/link';
import { useEffect, useLayoutEffect, useId, useRef, useState,useMemo,useCallback } from 'react';
import { Card } from '@/components/ui/primitives';
import type { Suggestion, MeaningSuggestion } from '@/lib/smart-add';
import styles from './smart-add.module.css';
import {Microphone} from '@/components/voice-notes/voice-editor';
import {VoiceDraftBox} from '@/components/voice-notes/voice-draft-box';
import {VoiceConfirm} from '@/components/voice-notes/voice-confirm';
import type {VoiceDraft} from '@/lib/voice-notes';
import {itemType} from '@/lib/learning';
import {useAdaptiveEditor} from '@/lib/use-adaptive-editor';
import {captureKey,textLength,extractExpression,ITEM_TEXT_LIMIT,CONTEXT_TEXT_LIMIT,type AddOutcome} from '@/lib/add-editor';
import voiceStyles from '@/components/voice-notes/voice-notes.module.css';
const cache = new Map<string, Suggestion[]>();
const knownMeanings = new Map<string, string>();
type Candidate = SearchItem & Partial<TranslationCandidate>;
const candidateKey = (item: Candidate) => JSON.stringify([item.english, item.meaning, item.partOfSpeech]);
export type AddDraft={translationContext?:string; candidateEdits?:Record<string,string>; candidates?:Candidate[]; selectedId?:string; ambiguous?:boolean;query:string;word:string;meaning:string;type:string;context:string;manual:boolean;voice:VoiceDraft|null;example:string;exampleSource:SearchItem['source'];source:TargetLanguage|'auto';request?:{fingerprint:string;id:string}|null};
type CollectionCapture={owner?:string;onExploreSave?:(input:ExploreSave)=>Promise<void>;collection?:LearningCollection;initialDraft?:AddDraft;onDraftChange?:(draft:AddDraft)=>void;onInteractionBusy?:(busy:boolean)=>void};
export function AddWordFlow(props: CollectionCapture&{
  busy: boolean; canSave: boolean; checkingAccount: boolean;library?:{id:string;word:string}[];
  onManualSubmit: (event: React.FormEvent<HTMLFormElement>,voice?:VoiceDraft,requestId?:string) => Promise<AddOutcome>;
}) {
  if (!props.canSave) return <Card className="wb-ui-text"><p>{props.checkingAccount ? 'Checking your account…' : 'Sign in to save words to your private library.'}</p>{!props.checkingAccount && <Link className="wb-control" href="/auth">Sign in</Link>}</Card>;
  return <SmartAddForm {...props} />;
}
function SmartAddForm({ busy, onManualSubmit,library=[],collection,initialDraft,onDraftChange,onInteractionBusy,owner,onExploreSave }: CollectionCapture&{ busy: boolean;library?:{id:string;word:string}[]; onManualSubmit: (event: React.FormEvent<HTMLFormElement>,voice?:VoiceDraft,requestId?:string) => Promise<AddOutcome> }) {
  const [inputFocused,setInputFocused]=useState(false),[contextExpanded,setContextExpanded]=useState(false);
  const [method,setMethod]=useState<'photo'|'speech'|'paste'|null>(null),[inputError,setInputError]=useState('');
  const [pendingPaste,setPendingPaste]=useState(''),[pasting,setPasting]=useState(false);
  const pendingClipboard=useRef(0);
  useEffect(()=>{const request=pendingClipboard;return()=>{request.current++;};},[]);
  const [voice,setVoice]=useState<VoiceDraft|null>(initialDraft?.voice||null),[voiceBusy,setVoiceBusy]=useState(false),[voiceOpen,setVoiceOpen]=useState(false),[pendingType,setPendingType]=useState<string|null>(null);
  const [query,setQuery]=useState(initialDraft?.query||''),[candidates,setCandidates]=useState<Candidate[]>(initialDraft?.candidates||[]),[resolving,setResolving]=useState(false),[resolveError,setResolveError]=useState(''),[aiAvailable,setAiAvailable]=useState(false),[exampleSource,setExampleSource]=useState<SearchItem['source']>(initialDraft?.exampleSource||'dictionary'),[suggestedExample,setSuggestedExample]=useState(initialDraft?.example||'');
  const queryVersion=useRef(0),queryAbort=useRef<AbortController|null>(null);
  const target=collection?.target_language||'en',explanation=collection?.explanation_language||'zh-CN',legacy=isOriginalEnglish(collection);
  const [editingExpression,setEditingExpression]=useState(false);
  const [translationContext,setTranslationContext]=useState(initialDraft?.translationContext||'');
  const [candidateEdits,setCandidateEdits]=useState<Record<string,string>>(initialDraft?.candidateEdits||{});
  const [showAllCandidates,setShowAllCandidates]=useState(false);
  const [selectedId,setSelectedId]=useState(initialDraft?.selectedId||'');
  const [ambiguous,setAmbiguous]=useState(initialDraft?.ambiguous||false);
  const selectedCandidate=candidates.find(item=>candidateKey(item)===selectedId||(item.id||item.english)===selectedId);
  function clearCandidates(){setCandidates([]);setShowAllCandidates(false);setSelectedId('');setAmbiguous(false);setCandidateEdits({});}
  const [source,setSource]=useState<TargetLanguage|'auto'>(initialDraft?.source||'auto');
  const chinese=inputLanguage(query,target,source)!==target;
  const validTitle=useCallback((value:unknown,max=2000)=>targetText(value,target,max),[target]);

  const [word, setWord] = useState(initialDraft?.word||''), [meaning, setMeaning] = useState(initialDraft?.meaning||''), [type, setType] = useState(initialDraft?.type||'auto');
  const [context,setContext]=useState(initialDraft?.context||''),[noteOpen,setNoteOpen]=useState(false),[pasted,setPasted]=useState(false),[extracting,setExtracting]=useState(false),[selected,setSelected]=useState({start:0,end:0}),[replaceContext,setReplaceContext]=useState<{expression:string;context:string}|null>(null),[saveError,setSaveError]=useState(''),[failed,setFailed]=useState(false),[remoteDuplicate,setRemoteDuplicate]=useState(false),[attemptId,setAttemptId]=useState(initialDraft?.request?.id||'');
  const resolveWithAi=useRef(false);
  const request=useRef<{fingerprint:string;id:string}|null>(initialDraft?.request||null),compositionEnded=useRef(-Infinity);
  const [items, setItems] = useState<Suggestion[]>([]), [open, setOpen] = useState(false), [active, setActive] = useState(-1);
  const [status, setStatus] = useState(''), [revision, setRevision] = useState(0), [composing, setComposing] = useState(false);
  const manual = useRef(initialDraft?.manual||false), focused = useRef(false), submitted = useRef(false), immediate = useRef(false), dismissed = useRef('');
  const explicitLookup = useRef<string | null>(null), manualRevision = useRef(0);
  const optionGesture = useRef<{id:number;x:number;y:number;word:string;released:boolean;valid:boolean}|null>(null);
  const selectingOption=useRef(false),suggestionList=useRef<HTMLDivElement>(null);
  const current = useRef(initialDraft?.word||''), version = useRef(0), meaningInput = useRef<HTMLTextAreaElement>(null);
  const cancel = useRef<() => void>(() => {}), input = useRef<HTMLTextAreaElement>(null), id = useId();
  const {scale,mirror,probe,placement,refresh:refreshEditor,reset:resetSizing}=useAdaptiveEditor(input,query,composing||busy,selectingOption);
  const index=useMemo(()=>new Map(library.map(item=>[captureKey(item.word),item])),[library]);
  const match=word.trim()?index.get(captureKey(word)):undefined,existing=match?.id===attemptId?undefined:match,duplicate=!!existing||remoteDuplicate;
  const learningDetails = selectedCandidate || translationContext.trim() || query.trim() !== word.trim() && word.trim()
    ? {
      reading:selectedCandidate?.english===word?selectedCandidate?.reading:undefined, originalInput: query, sourceLanguage: inputLanguage(query,target,source), explanationLanguage: explanation,
      source: selectedCandidate?.source, reference: selectedCandidate?.reference, expressionType: selectedCandidate?.expressionType,
      lemma: selectedCandidate?.lemma, partOfSpeech: meaning===selectedCandidate?.meaning?selectedCandidate?.partOfSpeech:undefined, usage: selectedCandidate?.usage,
      register: selectedCandidate?.register, region: selectedCandidate?.region,
      exampleSource: suggestedExample ? exampleSource : undefined,
      exampleTranslation: suggestedExample ? selectedCandidate?.exampleTranslation : undefined,
      highlight: suggestedExample ? selectedCandidate?.highlight : undefined, translationContext,
    } : undefined;
  const overItem=textLength(word.trim())>ITEM_TEXT_LIMIT,overContext=textLength(context)>CONTEXT_TEXT_LIMIT;
  const effectiveType=type==='auto'&&target==='ja-JP'&&selectedCandidate?.expressionType?(selectedCandidate.expressionType==='word'?'word':'expression'):type;
  const expression=itemType({word,item_type:effectiveType==='auto'?null:effectiveType as 'word'|'expression'})==='expression';
  const extraction=extractExpression(query,selected.start,selected.end);
  const draftCallback=useRef(onDraftChange);useEffect(()=>{draftCallback.current=onDraftChange;},[onDraftChange]);
  useEffect(()=>{if(!composing)draftCallback.current?.({query,word,meaning,type,context,translationContext,candidateEdits,candidates,selectedId,ambiguous,manual:manual.current,voice,example:suggestedExample,exampleSource,source,request:request.current});},[query,word,meaning,type,context,translationContext,candidateEdits,candidates,selectedId,ambiguous,voice,suggestedExample,exampleSource,source,composing,attemptId]);
  useEffect(()=>{onInteractionBusy?.(voiceBusy||composing||!!method);return()=>onInteractionBusy?.(false);},[voiceBusy,composing,method,onInteractionBusy]);

  useLayoutEffect(()=>{const el=meaningInput.current;if(!el||formIsComposing(el.form))return;const top=el.scrollTop;el.style.height='0px';const cap=Math.max(80,Math.min(200,(window.visualViewport?.height||innerHeight)*.25));el.style.height=Math.max(48,Math.min(el.scrollHeight+2,cap))+'px';el.style.overflowY=el.scrollHeight>cap?'auto':'hidden';el.scrollTop=top;},[meaning]);
  useEffect(()=>{const el=input.current;if(!el)return;const update=()=>{if(document.activeElement===el&&!formIsComposing(el.form))setSelected(old=>old.start===el.selectionStart&&old.end===el.selectionEnd?old:{start:el.selectionStart,end:el.selectionEnd})};document.addEventListener('selectionchange',update);el.addEventListener('select',update);el.addEventListener('pointerup',update);return()=>{document.removeEventListener('selectionchange',update);el.removeEventListener('select',update);el.removeEventListener('pointerup',update)};},[]);
  useEffect(()=>{let active=true;const generation=queryVersion;void aiStatus().then(value=>{if(active)setAiAvailable(value.available)});return()=>{active=false;queryAbort.current?.abort();generation.current++;};},[]);
  function invalidateQuery(){queryVersion.current++;queryAbort.current?.abort();setResolving(false);setResolveError('');}
  function changeQuery(next:string){
    optionGesture.current=null;selectingOption.current=false;
    invalidateQuery();setQuery(next);setSource('auto');setInputError('');clearCandidates();setSuggestedExample('');
    changeWord(inputLanguage(next,target)!==target?'':next);
  }
  function acceptAcquiredText(value:string){
    const text=value.trim();
    if(!text)return;
    changeQuery(text);setPasted(true);setPendingPaste('');setMethod(null);
  }
  async function paste(){
    if(pasting)return;
    setInputError('');
    if(!navigator.clipboard?.readText){setInputError('Use the system Paste action in the text field.');return;}
    const ticket=++pendingClipboard.current;
    setPasting(true);
    let timer:ReturnType<typeof setTimeout>|undefined;
    try {
      const value=await Promise.race([
        navigator.clipboard.readText(),new Promise<never>((_,reject)=>{timer=setTimeout(reject,8000);}),
      ]);
      if(ticket!==pendingClipboard.current)return;
      if(!value.trim()){setInputError('Clipboard is empty or does not contain text.');return;}
      if(input.current?.value.trim()){setPendingPaste(value);setMethod('paste');}
      else acceptAcquiredText(value);
    }catch{if(ticket===pendingClipboard.current)setInputError('Clipboard access is unavailable. Use the system Paste action in the text field.');}
    finally{clearTimeout(timer);if(ticket===pendingClipboard.current)setPasting(false);}
  }
  function selectCandidate(item:Candidate,explicit=false){
    if(formIsComposing(input.current?.form)||!validTitle(item.english))return;
    const key=candidateKey(item);
    changeWord(item.english);setSelectedId(key);setExampleSource(item.source);
    const legacyKey=item.id||item.english;
    const savedEdit=Object.hasOwn(candidateEdits,key)?candidateEdits[key]:
      Object.hasOwn(candidateEdits,legacyKey)?candidateEdits[legacyKey]:undefined;
    const preserveMeaning=savedEdit!==undefined||manual.current&&(explicit?selectedCandidate===item:word===item.english||!selectedCandidate);
    if(savedEdit!==undefined)setMeaning(savedEdit);
    if(!preserveMeaning)setMeaning(item.meaning);
    manual.current=preserveMeaning;
    setSuggestedExample(preserveMeaning?'':item.example||'');
  }
  async function resolveQuery(ai=false){
    if(formIsComposing(input.current?.form)||!query.trim()||submitted.current||
      (queryAbort.current&&!queryAbort.current.signal.aborted))return;
    resolveWithAi.current=ai;
    const controller=new AbortController();queryAbort.current=controller;const ticket=++queryVersion.current,text=query;
    cancel.current();version.current++;setOpen(false);setResolving(true);setResolveError('');
    try{
      let results:Candidate[], unclear=false;
      if(ai){
        const response=await requestTranslation({q:text,source,target,explanation,context:translationContext,
          level:collection?.proficiency_level||'unspecified'},controller.signal);
        results=response.candidates;unclear=response.ambiguous;
      } else {
        const bilingual=legacy&&source==='auto'&&['en','zh-CN'].includes(inputLanguage(text,target,source));
        const response=await fetch(bilingual?'/api/bilingual':'/api/collection-lookup',{method:'POST',headers:{'Content-Type':'application/json'},
          body:JSON.stringify(bilingual?{query:text,direction:'auto'}:{query:text,target,explanation,source}),signal:controller.signal});
        const data=await response.json();if(!response.ok)throw Error('Lookup unavailable. Your draft is kept.');
        results=Array.isArray(data.items)?data.items:[];
        if(data.reference&&ticket===queryVersion.current)rememberDictionaryReference(text,data.reference);
      }
      if(ticket!==queryVersion.current||controller.signal.aborted||submitted.current)return;
      const seen=new Set<string>();
      const clean=results.filter(item=>{
        if(!item||!validTitle(item.english,ITEM_TEXT_LIMIT)||typeof item.meaning!=='string')return false;
        const key=JSON.stringify([item.english.normalize('NFC').replace(/\s+/g,' '),item.meaning.trim(),item.partOfSpeech]);
        if(seen.has(key))return false;seen.add(key);return true;
      }).slice(0,5);
      if(!clean.length)throw Error('No usable match. Try a more specific expression.');
      const multipleSenses = new Set(clean.map(item=>item.english)).size < clean.length;
      setCandidates(clean);setShowAllCandidates(false);setAmbiguous(unclear||multipleSenses);
      const retained=selectedCandidate&&clean.find(item=>item.english===selectedCandidate.english &&
        item.meaning===selectedCandidate.meaning && item.partOfSpeech===selectedCandidate.partOfSpeech);
      if(retained)setSelectedId(candidateKey(retained));
      else if(!multipleSenses&&!selectedCandidate&&(!meaningInput.current?.value.trim()||!manual.current))selectCandidate(clean[0]);
      else {
        setSelectedId('');
        if(multipleSenses||selectedCandidate){
          if(!manual.current&&!selectedCandidate)setMeaning('');
          setSuggestedExample('');
          manual.current=true;
          setStatus('Choose the intended meaning from the translations.');
        }
      }
    }catch(error){
      if(ticket===queryVersion.current&&!controller.signal.aborted)setResolveError(
        error instanceof TranslationRequestError ? error.message
          : ai ? 'AI translation is unavailable. Retry or use standard lookup. Your draft is kept.'
          : 'Lookup couldn’t find a match. Retry or enter a meaning manually.');
    } finally {
      if(ticket===queryVersion.current){queryAbort.current=null;setResolving(false);}
    }
  }
  useEffect(()=>{
    if(selectedCandidate||manual.current||target!=='en'||!word.trim()||!englishResult(word)||composing||suggestedExample)return;let active=true;const ticket=queryVersion.current;const timer=setTimeout(()=>{void dictionaryReference(word).then(reference=>{if(active&&ticket===queryVersion.current&&!submitted.current){setSuggestedExample(selectExample(word,meaning,reference.examples));setExampleSource('dictionary');}}).catch(()=>{});},700);
    return()=>{active=false;clearTimeout(timer)};
  },[word,meaning,composing,suggestedExample,target,selectedCandidate]);
  function changeWord(next: string) {
    cancel.current();version.current++;
    current.current = next;
    if (!manual.current) setMeaning('');
    setAttemptId('');setSelected({start:0,end:0});setSaveError('');setFailed(false);setRemoteDuplicate(false);
    setStatus(''); setWord(next); setItems([]); setOpen(false); setActive(-1); dismissed.current = '';
  }
  function choose(item: Suggestion) { if(formIsComposing(input.current?.form))return; setPasted(false);setExtracting(false);immediate.current = true; changeQuery(item.word); dismissed.current = item.word; setRevision(value => value + 1); input.current?.focus({preventScroll:true}); }
  const cancelOption=useCallback(()=>{
    optionGesture.current=null;selectingOption.current=false;refreshEditor();
    if(!focused.current)setOpen(false);
  },[refreshEditor]);
  function beginOption(event: React.PointerEvent<HTMLButtonElement>, item: Suggestion) {
    // Keep the input/keyboard and the option alive until its final click. Never
    // select on pointerup: iOS can still deliver a compatibility click afterwards.
    if(event.pointerType==='mouse')event.preventDefault();
    event.stopPropagation();
    if(event.button!==0||formIsComposing(input.current?.form))return;
    optionGesture.current={id:event.pointerId,x:event.clientX,y:event.clientY,word:item.word,released:false,valid:true};
    selectingOption.current=true;
    try{event.currentTarget.setPointerCapture(event.pointerId);}catch{/* Synthetic or unsupported pointer capture. */}
  }
  function finishOption(event: React.PointerEvent<HTMLButtonElement>) {
    const start=optionGesture.current;if(!start||start.id!==event.pointerId)return;
    event.stopPropagation();
    const bounds=event.currentTarget.getBoundingClientRect();
    start.released=true;start.valid=start.valid&&event.clientX>=bounds.left&&event.clientX<=bounds.right&&event.clientY>=bounds.top&&event.clientY<=bounds.bottom;
  }
  function clickOption(event: React.MouseEvent<HTMLButtonElement>,item:Suggestion) {
    event.preventDefault();event.stopPropagation();
    const start=optionGesture.current;
    const valid=start?start.released&&start.valid&&start.word===item.word:event.detail===0;
    optionGesture.current=null;selectingOption.current=false;refreshEditor();
    if(valid)choose(item);else if(!focused.current)setOpen(false);
  }
  useEffect(()=>{
    if(!open)return;
    const outside=(event:PointerEvent)=>{
      const node=event.target as Node;
      if(!suggestionList.current?.contains(node)&&node!==input.current){cancelOption();setOpen(false);}
    };
    const interrupted=()=>{if(document.hidden){cancelOption();setOpen(false);}};
    document.addEventListener('pointerdown',outside,true);document.addEventListener('visibilitychange',interrupted);
    return()=>{document.removeEventListener('pointerdown',outside,true);document.removeEventListener('visibilitychange',interrupted);};
  },[open,cancelOption]);
  useEffect(() => {
    const abort = new AbortController();
    const query = word.trim().replace(/\s+/g, ' '), generation = ++version.current;
    const explicit = explicitLookup.current === word, edits = manualRevision.current;
    explicitLookup.current = null;
    const valid = () => !abort.signal.aborted && !submitted.current && version.current === generation && current.current === word;
    let suggestionTimer: ReturnType<typeof setTimeout> | undefined, meaningTimer: ReturnType<typeof setTimeout> | undefined;
    if ((!selectedCandidate||explicit)&&legacy&&!chinese && !composing && query.length >= 1 && textLength(query)<=ITEM_TEXT_LIMIT) {
      if (!word.includes('\n') && query.length >= 2 && query.length <= 64 && /^[a-z][a-z '’-]*$/i.test(query) && dismissed.current !== word) suggestionTimer = setTimeout(async () => {
        try {
          let values = cache.get(query.toLowerCase());
          if (!values) {
            const response = await fetch('/api/smart-add/suggestions?' + new URLSearchParams({ q: query }), { signal: abort.signal });
            if (!response.ok) return;
            const data = await response.json(); values = Array.isArray(data.suggestions) ? data.suggestions.slice(0, 5) : [];
            if (cache.size >= 50) cache.delete(cache.keys().next().value!);
            cache.set(query.toLowerCase(), values!);
          }
          if (valid()&&!selectingOption.current) { setItems(values!.map(item => ({ ...item, meaning: knownMeanings.get(item.word.toLowerCase()) }))); setActive(-1); setOpen(focused.current && dismissed.current !== word && !!values?.length); }
        } catch { /* Optional suggestions must never prevent saving. */ }
      }, 250);
      if (!manual.current || explicit) meaningTimer = setTimeout(async () => {
        if (!valid() || manualRevision.current !== edits || (manual.current && !explicit)) return;
        setStatus('Finding meaning…');
        try {
          const response = await fetch('/api/smart-add/meaning', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ word: query, type }), signal: abort.signal });
          const data: MeaningSuggestion = await response.json();
          if (!valid() || manualRevision.current !== edits || (manual.current && !explicit)) return;
          if (response.ok && typeof data.meaning === 'string' && data.meaning) {
            if (explicit && meaningInput.current?.value.trim()) {
              setStatus('Meaning kept. Edit it or choose another translation to change the sense.');
              return;
            }
            if (knownMeanings.size >= 50) knownMeanings.delete(knownMeanings.keys().next().value!);
            knownMeanings.set(query.toLowerCase(), data.meaning);
            manual.current = false;
            setMeaning(data.meaning); setStatus(data.source === 'translation' ? 'Auto-filled · Editable · Translation' : 'Auto-filled · Editable');
          }
          else setStatus('No meaning available. You can write your own.');
        } catch { if (valid() && manualRevision.current === edits && (!manual.current || explicit)) setStatus('Meaning unavailable. You can write your own.'); }
      }, immediate.current ? 0 : 600);
    }
    immediate.current = false;
    const stop = () => { clearTimeout(suggestionTimer); clearTimeout(meaningTimer); abort.abort(); };
    cancel.current = stop;
    return stop;
  }, [word, type, revision, composing,chinese,legacy,selectedCandidate]);
  useEffect(()=>{
    if(selectedCandidate||legacy||chinese||composing||!word.trim()||manual.current||!validTitle(word)||textLength(word)>ITEM_TEXT_LIMIT)return;
    const abort=new AbortController(),ticket=queryVersion.current,edits=manualRevision.current;
    const timer=setTimeout(()=>{void fetch('/api/collection-lookup',{method:'POST',headers:{'Content-Type':'application/json'},signal:abort.signal,body:JSON.stringify({query:word,target,explanation,source:target})}).then(response=>response.ok?response.json():null).then(data=>{if(!abort.signal.aborted&&ticket===queryVersion.current&&edits===manualRevision.current&&!manual.current&&data?.items?.[0]?.meaning){if(target==='ja-JP'){const item=data.items[0];setCandidates(data.items);setSelectedId(candidateKey(item));setMeaning(item.meaning);setSuggestedExample(item.example||'');setExampleSource(item.source);}else setMeaning(data.items[0].meaning);};}).catch(()=>{});},800);
    return()=>{clearTimeout(timer);abort.abort();};
  },[word,target,explanation,legacy,chinese,composing,validTitle,selectedCandidate]);
  async function suggestMeaning(){
    if(formIsComposing(input.current?.form)||!validTitle(word)||resolving)return;
    if(legacy&&!chinese){
      explicitLookup.current=word;immediate.current=true;setRevision(value=>value+1);return;
    }
    const generation=queryVersion.current, edits=manualRevision.current, expression=word;
    setStatus('Finding meaning…');
    try{
      const response=await fetch('/api/collection-lookup',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({query:expression,target,explanation,source:target})});
      const data=await response.json();
      if(generation!==queryVersion.current||edits!==manualRevision.current||current.current!==expression||submitted.current)return;
      const suggested=response.ok?data.items?.[0]?.meaning:null;
      if(typeof suggested!=='string'||!suggested.trim())throw Error('Meaning unavailable');
      if(meaningInput.current?.value.trim()){
        setStatus('Meaning kept. Edit it or choose another translation to change the sense.');
        return;
      }
      setMeaning(suggested);setSuggestedExample('');setStatus('Suggested meaning');
      if(selectedId)setCandidateEdits(previous=>({...previous,[selectedId]:suggested}));
      manual.current=true;
    }catch{
      if(generation===queryVersion.current&&edits===manualRevision.current&&current.current===expression)
        setStatus('Meaning unavailable. You can write your own.');
    }
  }
  function reset() {
    invalidateQuery();input.current?.blur();setInputFocused(false);setContextExpanded(false);setQuery('');setInputError('');setEditingExpression(false);clearCandidates();setTranslationContext('');setSuggestedExample('');setExampleSource('dictionary');cancel.current(); request.current=null;setAttemptId('');version.current++; current.current = ''; manual.current = false;
    setVoice(null);setVoiceOpen(false);setNoteOpen(false);setContext('');setPasted(false);setExtracting(false);setSaveError('');setFailed(false);setRemoteDuplicate(false);resetSizing();setWord(''); setMeaning(''); setType('auto'); setItems([]); setOpen(false); setStatus(''); setActive(-1);
    requestAnimationFrame(() => {const field=input.current;if(field?.getClientRects().length&&!formIsComposing(field.form)){field.scrollIntoView({block:'nearest',behavior:'instant'});}});
  }
  function acceptExtraction(value:{expression:string;context:string}){changeQuery(value.expression);setContext(value.context);setNoteOpen(true);setType('expression');setPasted(false);setExtracting(false);setReplaceContext(null);setStatus('Expression extracted. Original text kept in My Context.');input.current?.focus({preventScroll:true});}
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();if(submitted.current||busy||voiceBusy||composing||imeBlocksSubmit(event.currentTarget,event.timeStamp))return;
    if(!validTitle(word)){setSaveError('Resolve a word or expression in the learning language before saving.');return;}
    if(duplicate){setSaveError('Already in your Library');return;}
    if(overItem||overContext){setSaveError(overItem?'Extract or shorten the learning item to 120 characters. Your full text is still here.':'My Context supports 3000 characters. Please shorten it before saving.');return;}
    const el=input.current,selection=el?{start:el.selectionStart,end:el.selectionEnd,direction:el.selectionDirection,scroll:el.scrollTop,focused:document.activeElement===el}:null;
    const fingerprint=JSON.stringify([word,meaning,context,suggestedExample,type,voice?.id,learningDetails]);if(request.current?.fingerprint!==fingerprint)request.current={fingerprint,id:crypto.randomUUID()};
    invalidateQuery();setAttemptId(request.current.id);submitted.current=true;cancel.current();version.current++;setOpen(false);setStatus('');setSaveError('');
    try{const result=await onManualSubmit(event,voice||undefined,request.current.id);if(!result.saved){setRemoteDuplicate(!!result.duplicate);setFailed(!result.duplicate);setSaveError(result.message||'Couldn’t save. Please try again.');if(el&&selection){requestAnimationFrame(()=>{if(formIsComposing(el.form)||document.activeElement!==el&&document.activeElement!==document.body)return;if(selection.focused&&el.getClientRects().length)el.focus({preventScroll:true});el.setSelectionRange(selection.start,selection.end,selection.direction);el.scrollTop=selection.scroll;});}}}
    catch{setFailed(true);setSaveError('Couldn’t save. Check your connection and retry.');}
    finally{submitted.current=false;}
  }
  function keyDown(event:React.KeyboardEvent<HTMLTextAreaElement>){
          if(composing||event.nativeEvent.isComposing||event.keyCode===229||event.timeStamp-compositionEnded.current<80)return;
          if(event.key==='Escape'){event.preventDefault();cancelOption();dismissed.current=word;setOpen(false);setActive(-1);}
          else if((event.key==='ArrowDown'||event.key==='ArrowUp')&&items.length&&!event.shiftKey&&!event.ctrlKey&&!event.metaKey){event.preventDefault();setOpen(true);setActive(index=>event.key==='ArrowDown'?(index+1)%items.length:(index<=0?items.length-1:index-1));}
          else if(event.key==='Enter'&&open&&active>=0&&!event.shiftKey&&!event.ctrlKey&&!event.metaKey){event.preventDefault();choose(items[active]);}
          else if(event.key==='Enter'&&(event.metaKey||event.ctrlKey)){event.preventDefault();if(!word.trim())void resolveQuery();else event.currentTarget.form?.requestSubmit();}
          else if(event.key==='Enter'&&!event.shiftKey){event.preventDefault();void resolveQuery();}

  }
  const idle=!query.trim()&&!inputFocused&&!contextExpanded&&!translationContext.trim()&&!word&&!context&&!voice;
  return <form className={`word-form wb-compact-add ${styles.unified}`} data-idle={idle} aria-label="Add learning item" aria-busy={busy} onSubmit={submit} onReset={reset}>
    <div className={styles.queryArea}><div className={styles.field}>
      <ImeTextarea ref={input} id={`${id}-word`} aria-label="Word or phrase" value={query} onValueChange={changeQuery} placeholder="A word, phrase or sentence…" required readOnly={busy} rows={1} style={{lineHeight:1.4}} data-adaptive-editor="true" data-has-value={!!query} data-scale={scale} className={`${styles.english} ${styles.queryInput}`}
        role="combobox" aria-autocomplete="list" aria-expanded={open} aria-controls={open?`${id}-list`:undefined} aria-activedescendant={open&&active>=0?`${id}-${active}`:undefined} aria-describedby={`${id}-help`} enterKeyHint="go" autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false}
        onFocus={()=>{setInputFocused(true);focused.current=true;if(items.length&&dismissed.current!==current.current)setOpen(true)}} onBlur={event=>{setInputFocused(false);focused.current=false;if(!selectingOption.current&&!suggestionList.current?.contains(event.relatedTarget))setOpen(false)}}
        onPaste={()=>{setPasted(true);setExtracting(false)}}
        onSelect={event=>{if(!formIsComposing(event.currentTarget.form))setSelected({start:event.currentTarget.selectionStart,end:event.currentTarget.selectionEnd})}}
        onImeStateChange={active=>{if(active){optionGesture.current=null;selectingOption.current=false;invalidateQuery();cancel.current();version.current++;setOpen(false);setItems([]);setActive(-1);}setComposing(active);}} onCompositionEnd={event=>{compositionEnded.current=event.timeStamp;setComposing(false)}}
        onKeyDown={keyDown}/>
      <div ref={mirror} className={styles.mirror} aria-hidden="true"/>
      <span ref={probe} className={styles.probe} data-scale="0" aria-hidden="true">&#8203;</span>
      {query&&<IconButton icon="close" label="Clear input" className={styles.clear} disabled={busy}
        onPointerDown={event=>event.preventDefault()} onClick={()=>{if(formIsComposing(input.current?.form))return;changeQuery('');setPasted(false);setExtracting(false);resetSizing();input.current?.focus({preventScroll:true});}}/>}
      <IconButton icon="right" label="Translate" variant="primary" className={styles.translate}
        disabled={busy||resolving||!query.trim()} onClick={()=>void resolveQuery()}/>


      {open&&<div ref={suggestionList} onMouseDown={event=>event.preventDefault()} onPointerDown={event=>{if(event.target===event.currentTarget){event.preventDefault();event.stopPropagation();}}} onClick={event=>{event.preventDefault();event.stopPropagation();}} className={styles.list} data-above={placement.above||undefined} style={{maxHeight:placement.height}} role="listbox" onBlur={event=>{if(!selectingOption.current&&!event.currentTarget.contains(event.relatedTarget)&&event.relatedTarget!==input.current)setOpen(false)}} id={`${id}-list`} aria-label={target==='en'?'English suggestions':'Vocabulary suggestions'}>{items.map((item,index)=><button key={item.word} id={`${id}-${index}`} role="option" aria-selected={active===index} tabIndex={-1} type="button" className={styles.option}
        onMouseDown={event=>event.preventDefault()} onPointerDown={event=>beginOption(event,item)} onPointerUp={finishOption} onPointerCancel={cancelOption}
        onLostPointerCapture={()=>{if(!optionGesture.current?.released)cancelOption();}}
        onPointerMove={event=>{const start=optionGesture.current;if(start&&Math.hypot(event.clientX-start.x,event.clientY-start.y)>=12)start.valid=false}}
        onClick={event=>clickOption(event,item)}><span>{item.word}</span>{!item.word.toLowerCase().startsWith(query.toLowerCase())&&<small>Spelling suggestion</small>}{item.meaning&&<small>{item.meaning}</small>}</button>)}</div>}
    </div>
    <div className={styles.toolbar} aria-label="Input methods" role="group" inert={open}>
      <IconButton icon="clipboard" label="Paste from clipboard" variant="soft" disabled={busy||pasting||open} onClick={()=>void paste()}/>
      <IconButton icon="camera" label="Scan text from photo" variant="soft" disabled={busy||open} onClick={()=>setMethod('photo')}/>
      <IconButton icon="microphone" label="Voice input" variant="soft" disabled={busy||open} onClick={()=>setMethod('speech')}/>
      <button className={`text-button ${styles.contextButton}`} aria-expanded={contextExpanded} aria-controls={`${id}-context`} type="button"
        onClick={()=>setContextExpanded(value=>!value)}><Icon name={contextExpanded?'minus':'add'} size={16}/> Context</button>
    </div>
    {onExploreSave&&<ExploreWithAi key={JSON.stringify([owner,collection?.id,collection?.target_language,collection?.explanation_language,collection?.proficiency_level])} owner={owner} collection={collection} library={library} onSave={onExploreSave} disabled={busy||open||voiceBusy}/>}
    {method==='photo'&&<PhotoInput replace={!!query.trim()} onClose={()=>setMethod(null)} onUse={acceptAcquiredText}/>}
    {method==='speech'&&<SpeechInput replace={!!query.trim()} language={target} onClose={()=>setMethod(null)} onUse={acceptAcquiredText}/>}
    {method==='paste'&&<Sheet title="Replace Add text?" onClose={()=>{setPendingPaste('');setMethod(null);}}>
      <p>The clipboard text will replace the current input. Your personal note stays in the draft.</p>
      <div className="language-sheet-fields"><button type="button" onClick={()=>acceptAcquiredText(pendingPaste)}>Replace Add text</button>
      <button type="button" className="text-button" onClick={()=>setMethod(null)}>Cancel</button></div>
    </Sheet>}
    {pasting&&<p role="status">Reading clipboard…</p>}
    {resolving&&<p role="status">Translating…</p>}
    {inputError&&<p role="status" className={styles.meaningStatus}>{inputError}</p>}
    {resolveError&&<p role="alert" className={styles.saveError}>{resolveError}</p>}
    {contextExpanded&&<div id={`${id}-context`} className={styles.contextField}>
      <label>Translation context <span>Optional</span>
        <ImeTextarea aria-label="Translation context" value={translationContext} onValueChange={value=>{
          invalidateQuery();setTranslationContext(value);
          if(selectedCandidate?.source==='ai'){clearCandidates();setSuggestedExample('');if(!manual.current)changeWord('');}
        }} maxLength={500} rows={2} placeholder="Describe the situation or intended meaning…" readOnly={busy}/>
      </label>
      <small>{aiAvailable?'Context helps Gemini interpret your meaning.':'Context is kept in this draft. Basic lookup is available without AI.'}</small>
    </div>}
    {query.trim()&&(aiAvailable||ambiguous||resolveError||candidates.length>0)&&<div className={styles.resolveActions}>
      {aiAvailable&&<Button variant="ai" size="small" compactSurface disabled={busy||resolving} onClick={()=>void resolveQuery(true)}>{selectedCandidate?'Regenerate with AI':'Translate with AI'}</Button>}
      {(ambiguous||resolveError||candidates.length>0)&&<details className={styles.sourceChoice}>
        <summary>Input language · {learningLanguages[inputLanguage(query,target,source)].label}</summary>
        <LanguagePicker plain compact align="start" label="Input language" value={source} disabled={busy}
          options={[{id:'auto',label:'Detect automatically'},...Object.entries(learningLanguages).map(([id,lang])=>({id,label:lang.label}))]}
          onSelect={value=>{
            const next=value as TargetLanguage|'auto';invalidateQuery();setSource(next);clearCandidates();setSuggestedExample('');
            if(!manual.current)changeWord(inputLanguage(query,target,next)===target?query:'');
          }}/>
      </details>}
    </div>}
    {resolveError&&<button type="button" className="text-button" onClick={()=>void resolveQuery(resolveWithAi.current)}>Retry lookup</button>}
    </div>
    {candidates.length>1&&<section className={styles.translationList} aria-label="Translations">
      <h2>Translations</h2>
      <div role="group" aria-label="Translation candidates" className={styles.candidates}>
        {candidates.slice(0,showAllCandidates?candidates.length:3).map((item,index)=>
          <button type="button" key={candidateKey(item)} aria-pressed={item===selectedCandidate}
            onClick={()=>selectCandidate(item,true)} disabled={busy||voiceBusy||resolving}>
            <strong>{item.english}</strong>
            <small>{[index===0?(item.source==='ai'&&!ambiguous?'Best match':'Suggested match'):'',item.partOfSpeech,item.usage,item.register,item.region].filter(Boolean).join(' · ')||item.meaning}</small>
          </button>)}
      </div>
      {candidates.length>3&&<button type="button" className="text-button" aria-expanded={showAllCandidates}
        onClick={()=>setShowAllCandidates(!showAllCandidates)}>{showAllCandidates?'Show fewer':`Show ${candidates.length-3} more translations`}</button>}
    </section>}
    {(word||context||voice||editingExpression)&&<section className={`panel ${styles.preview}`} aria-label="Vocabulary card preview" data-empty={!query.trim()&&!meaning&&!context&&!voice||undefined}>
    <input type="hidden" name="word" value={word}/>
    {(word||editingExpression)&&<div className={styles.titleRow} data-wide={/\s/u.test(word.trim())||/\S{28,}/u.test(word)||undefined}>
      {word&&!overItem&&<VocabularyTitle text={word} fit collection={collection} reading={selectedCandidate?.reading}/>}
      {word&&!overItem&&!editingExpression&&!(target==='en'&&pronunciationSense(word))&&
        <PronunciationControl text={word} language={target} accent={collection?.preferences.accent==='US'?'US':'UK'} compact showErrors/>}
      <IconButton icon="pencil" label="Edit vocabulary" className={styles.editExpression} aria-expanded={editingExpression}
        onClick={()=>setEditingExpression(!editingExpression)} disabled={busy||resolving}/>
    </div>}
    {editingExpression&&<ImeTextarea autoCapitalize="none" autoCorrect="off" spellCheck={false} aria-label="Vocabulary expression" rows={1} value={word} readOnly={busy||resolving}
      onValueChange={value=>{
        invalidateQuery();manual.current=true;manualRevision.current++;changeWord(value);
        setSelectedId('');setSuggestedExample('');
      }}/>}
    {chinese&&!word&&<p className={styles.meaningStatus}>Translate to choose an entry in the learning language.</p>}
    <div id={`${id}-help`} className={styles.captureHelp}>
      {overItem?<span>Keep the learning item within 120 characters. {chinese?'Refine your query or choose a shorter target-language candidate; your original text is preserved.':/\s/u.test(word.trim())?'Extract a phrase below; your pasted text is preserved.':'Shorten it before saving; your text is preserved.'}</span>:null}
      {!chinese&&(pasted||overItem)&&/\s/u.test(word.trim())&&!extracting&&<button type="button" className="text-button" onPointerDown={event=>event.preventDefault()} onClick={()=>{if(formIsComposing(input.current?.form))return;setExtracting(true);input.current?.focus({preventScroll:true});}}>Extract an expression</button>}
      {extracting&&<div className={styles.extraction}><p>Select a phrase in the text, then confirm. The full text will become My Context.</p><div className={styles.inlineActions}><button type="button" disabled={!extraction||busy} onPointerDown={event=>event.preventDefault()} onClick={()=>{if(extraction&&!formIsComposing(input.current?.form)){if(context.trim()&&context!==extraction.context)setReplaceContext(extraction);else acceptExtraction(extraction)}}}>Confirm expression</button><button type="button" className="text-button" onClick={()=>setExtracting(false)}>Cancel extraction</button></div></div>}
      {duplicate&&<div role="status" className={styles.duplicate}><strong>Already in your Library</strong><Link className="wb-control wb-control-outline" href={'/library?q='+encodeURIComponent(existing?.word||word.trim())}>View existing item</Link></div>}
    </div>
    <div className={styles.meaningField}>
      {selectedCandidate?.partOfSpeech&&meaning===selectedCandidate.meaning&&<small className={styles.meaningStatus}>{selectedCandidate.partOfSpeech}</small>}

      <ImeTextarea lang={explanation==='en'?'en':'zh-Hans'} autoCapitalize="none" autoCorrect="off" spellCheck={false} ref={meaningInput} className={styles.meaning} id={`${id}-meaning`} rows={1} aria-label="Meaning" name="meaning" value={meaning} onImeStateChange={active=>{if(active){manual.current=true;manualRevision.current++;setStatus('');}}} onValueChange={value => { manual.current = true; manualRevision.current++; setAttemptId('');setFailed(false);setSaveError('');setMeaning(value); if(selectedId)setCandidateEdits(edits=>({...edits,[selectedId]:value})); setSuggestedExample(''); setStatus(''); }} placeholder={explanation==='en'?'Meaning in your own words…':'中文解释或你的理解'} maxLength={2000} readOnly={busy} />

      {status && <p className={styles.meaningStatus} role="status">{status}</p>}
    </div>
    {suggestedExample&&(exampleSource==='ai'||senseEvidence(meaning,selectedCandidate?.exampleTranslation||'',suggestedExample,word))&&<blockquote className={styles.previewExample}>
      {<HighlightWord text={suggestedExample} target={word} surface={selectedCandidate?.highlight} language={target}/>}
      {selectedCandidate?.exampleTranslation&&<small>{selectedCandidate.exampleTranslation}</small>}
      {exampleSource==='ai'&&<small>AI-generated example</small>}</blockquote>}
    <div className={styles.previewSettings}>
      {word.trim()&&!overItem&&<DictionaryButton word={word} meaning={meaning} collection={collection} example={suggestedExample}/>}
      <input type="hidden" name="item_type" value={effectiveType}/>
      <LanguagePicker plain compact align="start" label="Content type" value={type} disabled={busy||voiceBusy}
        displayValue={type==='auto'?(expression?'Expression · Auto':'Word · Auto'):undefined}
        options={[{id:'auto',label:'Automatic'},{id:'word',label:'Word'},{id:'expression',label:'Expression'}]}
        onSelect={value=>{
          if(formIsComposing(input.current?.form))return;
          if(voice&&itemType({word,item_type:value==='auto'?null:value as 'word'|'expression'})==='word'){setPendingType(value);return;}
          version.current++;setAttemptId('');setType(value);
        }}/>
      <Button variant="ghost" size="small" compactSurface disabled={busy||resolving||!validTitle(word)}
        onClick={()=>void suggestMeaning()}>Suggest meaning</Button>
    </div>

    {selectedCandidate&&aiAvailable&&(!suggestedExample||!selectedCandidate.exampleTranslation)&&
      <button type="button" className="text-button" disabled={resolving||busy} onClick={()=>void resolveQuery(true)}>
        {selectedCandidate.source==='ai'?'Retry learning example':'Generate learning examples with AI'}</button>}
    {word&&<details className={`${styles.contextField} ${styles.personalNote}`} open={noteOpen} onToggle={event=>setNoteOpen(event.currentTarget.open)}>
      <summary>Personal notes <span>Optional</span><Icon name="chevronDown" size={16}/></summary>
      <ImeTextarea aria-label="My Context" name="personal_note" value={context}
        onValueChange={value=>{setAttemptId('');setContext(value);setSaveError('');setFailed(false)}}
        placeholder="Where did you come across this word?" rows={2} readOnly={busy}/>
    </details>}
    {overContext&&<small role="status">Shorten your note to 3000 characters before saving.</small>}
    <input type="hidden" name="example" value={suggestedExample}/>
    {selectedCandidate&&<Disclosure label="Lookup details">    {selectedCandidate&&<p className={styles.meaningStatus}>{selectedCandidate.reference==='cc-cedict'?
      <a href="https://www.mdbg.net/chinese/dictionary?page=cc-cedict" target="_blank" rel="noreferrer">CC-CEDICT dictionary match</a>
      : selectedCandidate.source==='translation'?'Basic translation · Context and examples unavailable'
      : selectedCandidate.source==='ai'?'AI translation':'Dictionary lookup'}</p>}
    {selectedCandidate?.lemma&&selectedCandidate.lemma!==word&&<p className={styles.meaningStatus}>Dictionary form: {selectedCandidate.lemma}</p>}
    {selectedCandidate?.usage&&<p className={styles.meaningStatus}>{selectedCandidate.usage}</p>}

</Disclosure>}
    <input type="hidden" name="learning_details" value={JSON.stringify(learningDetails)??''}/>
    {expression&&<details className={voiceStyles.draft} open={voiceOpen} onToggle={event=>setVoiceOpen(event.currentTarget.open)}><summary><Microphone/>Add a voice note</summary>{voiceOpen&&<VoiceDraftBox draft={voice} onDraft={value=>{setVoice(value);if(value)setType('expression');}} onBusy={setVoiceBusy} disabled={busy}/>}</details>}
    {pendingType!==null&&<VoiceConfirm title="Discard this draft recording?" description="Voice Notes are available only for Expressions. Keep Expression to retain this recording." confirmLabel="Discard and change type" busy={false} onCancel={()=>setPendingType(null)} onConfirm={()=>{setVoice(null);setType(pendingType);setPendingType(null);setVoiceOpen(false);}}/>}
    {replaceContext&&<VoiceConfirm title="Replace My Context?" description="Your existing context will be replaced by the complete text currently in the main input. The text stays unchanged until you confirm." confirmLabel="Use original text as context" busy={busy} onCancel={()=>setReplaceContext(null)} onConfirm={()=>acceptExtraction(replaceContext)}/>}
    {saveError&&!duplicate&&<p role="alert" className={styles.saveError}>Couldn’t save — {saveError}</p>}
    {!duplicate&&<div className="form-bottom"><button type="submit" disabled={busy||voiceBusy||!word.trim()||overItem||overContext}>{busy ? 'Saving…' : failed?'Retry':'Add to my library + '}</button></div>}
    </section>}
  </form>;
}
