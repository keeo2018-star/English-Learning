"use client";

import type {ReactNode} from 'react';
import {DefinitionList,BilingualExample} from '@/components/learning/reference-reading';
import {containsItem,bestDisplayExample} from '@/lib/example-quality';
import {referenceAdvisories,referenceSense} from '@/lib/dictionary-sense';
import {primaryMeaning} from '@/lib/learning-quality';
import type { TargetLanguage } from '@/lib/collections';
import type {DictionaryResult} from '@/lib/dictionary';
import {ReferenceSection} from './reference-section';
import {HighlightWord} from './highlight-word';
import {PronunciationControl} from './pronunciation-control';
import styles from './dictionary.module.css';

export function DictionaryPronunciation({word,phonetics,showErrors=true,activeStyle=false,partOfSpeech,language='en'}:{
  word:string;phonetics:DictionaryResult['phonetics'];showErrors?:boolean;activeStyle?:boolean;partOfSpeech?:string;language?:TargetLanguage;
}){
  const accents = (['UK','US'] as const).map(accent=>({accent, info:phonetics.find(item=>item.accent===accent)}));
  const ipa = accents[0].info?.text;
  const shared = language==='en' && ipa && accents[1].info?.text===ipa;
  const longIpa=language==='en'&&phonetics.some(item=>(item.text?.length||0)>28);
  return <div data-long-ipa={longIpa&&!shared||undefined} data-long-shared={longIpa&&!!shared||undefined} data-has-grammar={!!partOfSpeech||undefined} className={styles.pronunciation} role="group" aria-label="Pronunciation and grammar">
    {partOfSpeech&&!(longIpa&&!shared)&&<small className={styles.pronunciationMeta}>{partOfSpeech}</small>}
    {shared&&<span className={styles.ipa}>{ipa}</span>}
    {language==='en' ? accents.map(({accent,info})=><PronunciationControl
      prefix={longIpa&&!shared&&accent==='UK'?partOfSpeech:undefined} key={accent} text={word} accent={accent} recording={info?.audio}
      phonetic={shared?undefined:info?.text} showErrors={showErrors} activeStyle={activeStyle} utility/>)
      : <PronunciationControl text={word} language={language} showErrors={showErrors} activeStyle={activeStyle} utility/>}
  </div>;
}
export function DictionaryReferenceContent({result:resolved,word,hideChinese=false,savedMeaning='',savedExample,visibleExample='',exploration}:{result:DictionaryResult|null;word:string;hideChinese?:boolean;savedMeaning?:string;savedExample?:string;visibleExample?:string;exploration?:ReactNode}){
  const result=resolved??{word,phonetics:[],chinese:[],english:[],examples:[],synonyms:[]};
  const primary=visibleExample||referenceAdvisories(result,savedMeaning).length?undefined:bestDisplayExample(word,savedMeaning||result.chinese[0]||result.english[0]?.definition||'',result.examples);
  const displayKey=(value?:string)=>value?.normalize('NFC').replace(/\s+/g,' ').trim()||'';
  const seen=new Set<string>();
  const remaining=result.examples.filter(item=>{if(!containsItem(item.source,word))return false;const source=displayKey(item.source),key=JSON.stringify([source,displayKey(item.translation)]);if(seen.has(key))return false;seen.add(key);return source!==displayKey(savedExample)&&source!==displayKey(visibleExample)&&source!==displayKey(primary?.source);});
  const groups=[
    ...(!hideChinese&&result.chinese.length?[{title:'Chinese definitions',entries:result.chinese.filter(definition=>definition.trim()!==savedMeaning.trim()).map(definition=>({definition,partOfSpeech:''}))}]:[]),
    ...(result.english.length?[{title:'English definitions',entries:result.english}]:[]),
  ].filter(group=>group.entries.length>0);
  const examples=(rows:DictionaryResult['examples'])=>rows.map((example,index)=><BilingualExample key={index} dictionary
    source={<HighlightWord text={example.source} target={word}/>} translation={example.translation}/>);
  const exampleGroups=new Map<string,DictionaryResult['examples']>();
  for(const example of remaining){
    const sense=referenceSense(result,word,example.translation||'')||'Sense not verified';
    const group=exampleGroups.get(sense);
    if(group)group.push(example);
    else exampleGroups.set(sense,[example]);
  }
  return <>
    {primary&&<div className={styles.primaryExample}><BilingualExample label="Example" dictionary source={<HighlightWord text={primary.source} target={word}/>} translation={primary.translation}/></div>}
    {exploration}
    {resolved&&<div className={styles.reference}>
    {!!groups.length&&<ReferenceSection label="Definitions / Other meanings">
      {groups.map(({title,entries})=><section key={title}><h3>{title}</h3>{entries.length>0&&<DefinitionList items={entries}/>}</section>)}<small className={styles.credit}>Dictionary reference via UAPI.</small>
    </ReferenceSection>}
    {remaining.length>0&&<ReferenceSection label={`More examples (${remaining.length})`}><p className="wb-supporting">Other senses may appear here. Your meaning: {primaryMeaning(savedMeaning)||'not selected'}.</p>{[...exampleGroups].map(([sense,items])=><section key={sense}><h3>{sense}</h3>{examples(items)}</section>)}</ReferenceSection>}
    {!groups.length&&!result.examples.length&&<p>No definitions or examples available for this entry.</p>}

    </div>}
  </>;
}
