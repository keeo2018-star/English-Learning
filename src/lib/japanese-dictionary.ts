import type {JapaneseReading} from './japanese';
export type JapaneseEntry={word:string;reading?:JapaneseReading;definitions:{definition:string;partOfSpeech:string}[]};
export function parseJapaneseEntry(raw:unknown,query:string):JapaneseEntry|undefined{
 const matches:JapaneseEntry[]=[];
 const data=raw&&typeof raw==='object'?(raw as {data?:unknown}).data:null;if(!Array.isArray(data))return;
 for(const value of data.slice(0,20)){
  if(!value||!Array.isArray(value.japanese))continue;
  const form=value.japanese.find((f:{word?:string;reading?:string})=>(f.word||f.reading)?.normalize('NFC')===query.normalize('NFC'));
  if(!form)continue;
  const kana=typeof form.reading==='string'&&/[\p{Script=Hiragana}\p{Script=Katakana}]/u.test(form.reading)&&/^[\p{Script=Hiragana}\p{Script=Katakana}ー・]+$/u.test(form.reading)&&form.reading.length<=160?form.reading:undefined;
  const definitions=(Array.isArray(value.senses)?value.senses:[]).slice(0,6).flatMap((sense:{english_definitions?:unknown;parts_of_speech?:unknown})=>Array.isArray(sense.english_definitions)?sense.english_definitions.filter((d:unknown)=>typeof d==='string'&&d.length<=600&&!/[<>]/.test(d)).slice(0,3).map((definition:string)=>({definition,partOfSpeech:Array.isArray(sense.parts_of_speech)?sense.parts_of_speech.filter(p=>typeof p==='string').slice(0,2).join(', '):''})):[]);
  matches.push({word:query,reading:kana?{text:query,kana,source:'jisho'}:undefined,definitions});
 }
 if(!matches.length)return;
 const readings=new Set(matches.flatMap(item=>item.reading?[item.reading.kana]:[]));
 return {...matches[0],reading:readings.size===1?matches[0].reading:undefined};
}
const cache=new Map<string,{value:JapaneseEntry|undefined;expires:number}>(),pending=new Map<string,Promise<JapaneseEntry|undefined>>();
export async function japaneseEntry(query:string,fetcher:typeof fetch=fetch){
 if(!query||query.length>120||/[<>\x00-\x1f]/.test(query))return;
 const hit=cache.get(query);if(hit&&hit.expires>Date.now())return hit.value;
 if(pending.has(query))return pending.get(query)!;
 const task=(async()=>{const response=await fetcher('https://jisho.org/api/v1/search/words?'+new URLSearchParams({keyword:query}),{signal:AbortSignal.timeout(6000),headers:{Accept:'application/json'}});if(!response.ok)throw Error('Japanese dictionary unavailable.');return parseJapaneseEntry(await response.json(),query);})().then(value=>{if(cache.size>=150)cache.delete(cache.keys().next().value!);cache.set(query,{value,expires:Date.now()+3600000});return value;}).finally(()=>pending.delete(query));pending.set(query,task);return task;
}
