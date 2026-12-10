'use client';
import {useEffect,useState} from 'react';
import {parseJapaneseReading,kanaRomaji,type JapaneseReading} from '@/lib/japanese';
import type {LearningCollection} from '@/lib/collections';
const cache=new Map<string,JapaneseReading>();const pending=new Map<string,Promise<JapaneseReading|undefined>>();
async function lookup(text:string){try{const stored=JSON.parse(localStorage.getItem('noted-japanese-readings-v1')||'{}'),hit=parseJapaneseReading(stored[text],text);if(hit)cache.set(text,hit);}catch{}if(cache.has(text))return cache.get(text);if(pending.has(text))return pending.get(text)!;const task=fetch('/api/japanese-reference?'+new URLSearchParams({word:text}),{signal:AbortSignal.timeout(8000)}).then(async r=>{if(!r.ok)return;const data=await r.json(),reading=parseJapaneseReading(data.entry?.reading,text);if(reading){if(cache.size>150)cache.delete(cache.keys().next().value!);cache.set(text,reading);try{localStorage.setItem('noted-japanese-readings-v1',JSON.stringify(Object.fromEntries(cache)));}catch{}}return reading;}).catch(()=>undefined).finally(()=>pending.delete(text));pending.set(text,task);return task;}
export function JapaneseReadingText({text,reading:known,collection,showFurigana,lookupReading=true}:{text:string;reading?:unknown;collection?:LearningCollection;showFurigana?:boolean;lookupReading?:boolean}){
 const [resolved,setResolved]=useState<{text:string;reading:JapaneseReading}|null>(null);const japanese=collection?.target_language==='ja-JP';
 useEffect(()=>{if(!japanese||!lookupReading||parseJapaneseReading(known,text)||!/[\p{Script=Han}]/u.test(text))return;let active=true;void lookup(text).then(reading=>{if(active&&reading)setResolved({text,reading});});return()=>{active=false;};},[japanese,known,text,lookupReading]);
 if(!japanese)return <>{text}</>;
 const reading=parseJapaneseReading(known,text)||(resolved?.text===text?resolved.reading:undefined),furigana=(showFurigana??collection.preferences.furigana!==false)&&reading&&/[\p{Script=Han}]/u.test(text),phonetic=reading?.kana||(/^[\p{Script=Hiragana}\p{Script=Katakana}ー・\s]+$/u.test(text)?text:''),romaji=collection.preferences.romaji===true&&phonetic?kanaRomaji(phonetic):'';
 return <span lang="ja-JP" className="wb-japanese-term">{furigana&&Array.from(text).length<=3?<ruby>{text}<rp>（</rp><rt>{reading.kana}</rt><rp>）</rp></ruby>:<>{text}{furigana&&<small className="wb-japanese-reading">{reading.kana}</small>}</>}{romaji&&<small lang="en" className="wb-japanese-reading">{romaji}</small>}</span>;
}
