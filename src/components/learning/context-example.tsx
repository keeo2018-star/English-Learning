'use client';
import {referenceAdvisories} from '@/lib/dictionary-sense';
import {useEffect,useRef,useState,useContext} from 'react';
import {BilingualExample,VisibleReferenceExample} from './reference-reading';
import {cachedExample,type ExampleItem} from '@/lib/context-examples';
import {bestDisplayExample,exampleKey,type ExampleCandidate} from '@/lib/example-quality';
import {cachedAi} from '@/lib/ai-client';
import {dictionaryReference} from '@/lib/dictionary-client';
import {vocabularyDetails} from '@/lib/vocabulary-details';
import {trustedSavedExample} from '@/lib/learning-quality';
import type {TargetLanguage} from '@/lib/collections';
import {HighlightWord} from '@/components/dictionary/highlight-word';
import {Disclosure} from '@/components/ui/disclosure';

export function ContextExample({item,owner,lookup=true,language='en',labelExample=false,review=false,show=true,cachedAiLookup=false}: {
 item:ExampleItem;owner:string;lookup?:boolean;labelExample?:boolean;review?:boolean;show?:boolean;cachedAiLookup?:boolean;language?:TargetLanguage;
}){
 const anchor=useRef<HTMLSpanElement>(null);
 const identity=JSON.stringify([owner,item.id,item.word,item.meaning,item.example,item.learning_details]);
 const [resolved,setResolved]=useState<{key:string;example:ExampleCandidate}|null>(null);
 const trusted=trustedSavedExample({...item,example:item.example||''});
 useEffect(()=>{
  let active=true,visible=review,loading=false,found=false;
  const current={id:item.id,word:item.word,meaning:item.meaning,example:''};
  const load=async()=>{
   if(!active||!visible||trusted||loading||found)return;
   loading=true;
   let reference:ExampleCandidate|undefined;
   if(lookup) {
    try {
     const result=await dictionaryReference(item.word);
     if(!referenceAdvisories(result,item.meaning).length)reference=bestDisplayExample(item.word,item.meaning,result.examples);
    } catch { /* An existing AI cache entry can still supply an example. */ }
   }
   if(!active)return;
   const stored=cachedExample(owner,current);
   if(!reference&&stored)reference={source:stored};
   if(!reference&&cachedAiLookup) {
    const cached=await cachedAi(item.word,'en');
    reference=bestDisplayExample(item.word,item.meaning,(cached?.alternatives||[])
      .filter(candidate=>exampleKey(candidate.english)===exampleKey(item.word))
      .map(candidate=>({source:candidate.example,translation:candidate.exampleTranslation,ai:true})));
   }
   loading=false;
   if(active&&reference){
    found=true;
    setResolved({key:identity,example:reference});
   }
  };
  const observer=!review&&typeof IntersectionObserver==='function'?new IntersectionObserver(entries=>{visible=entries.some(entry=>entry.isIntersecting);if(visible)void load();},{rootMargin:'100px'}):null;
  if(observer&&anchor.current)observer.observe(anchor.current.parentElement||anchor.current);else{visible=true;void load();}
  window.addEventListener('online',load);
  return()=>{active=false;observer?.disconnect();window.removeEventListener('online',load);};
 },[identity,owner,item.id,item.word,item.meaning,lookup,trusted,review,cachedAiLookup]);
 const reference=resolved?.key===identity?resolved.example:undefined;
 const text=trusted?item.example||'':reference?.source||'';
 const details=vocabularyDetails(item.learning_details,text,language);
 const reportExample=useContext(VisibleReferenceExample);
 useEffect(()=>{if(labelExample)reportExample?.(text);return()=>{if(labelExample)reportExample?.('');};},[labelExample,reportExample,text]);
 if(!show)return null;
 const pair=<BilingualExample context sourceLanguage={language} label={(item.example_source==='ai'||details?.exampleSource==='ai')&&trusted||reference?.ai?'AI-generated example':'Example'}
   source={<HighlightWord text={text} target={item.word} surface={trusted?details?.highlight:undefined} language={language}/>} translation={trusted?details?.exampleTranslation:reference?.translation} translationLanguage={details?.explanationLanguage==='en'?'en':'zh'}/>;
 return <>
  <span ref={anchor} aria-hidden="true"/>
  {text&&labelExample?(review&&text.length>1200?<Disclosure label="Read full example">{pair}</Disclosure>:pair):text&&<blockquote className="wb-learning-content" data-quick-text lang={language} data-context-example>
   {(item.example_source==='ai'||details?.exampleSource==='ai')&&trusted?<small className="ai-label">AI-generated example</small>:labelExample&&<small className="saved-learning-note">{trusted?'Saved example':'Dictionary example'}</small>}
   {<HighlightWord text={text} target={item.word} surface={trusted?details?.highlight:undefined} language={language}/>}
   {trusted&&details?.exampleTranslation&&<small className="saved-learning-note">{details.exampleTranslation}</small>}
  </blockquote>}
  {labelExample&&!review&&item.example?.trim()&&!trusted&&<Disclosure label="Saved example"><p className="wb-supporting">This example has not been confirmed for your meaning. Your original text is kept.</p><BilingualExample sourceLanguage={language} source={item.example} translation={vocabularyDetails(item.learning_details,item.example,language)?.exampleTranslation}/></Disclosure>}
  {item.personal_note&&<Disclosure label="Personal note"><p className="saved-learning-note">{item.personal_note}</p></Disclosure>}
 </>;
}
