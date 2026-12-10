import bank from '../data/japanese-discover.json' with {type:'json'};
import type {JapaneseReading} from './japanese';
export type JapaneseEntry={source?:'jisho'|'jotoba'|'noted-curated';providerNote?:string;word:string;reading?:JapaneseReading;definitions:{definition:string;partOfSpeech:string}[]};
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
 return {...matches[0],source:'jisho',reading:readings.size===1?matches[0].reading:undefined};
}
export function parseJotobaEntry(raw:unknown,query:string):JapaneseEntry|undefined{
 const data=raw&&typeof raw==='object'?(raw as {words?:unknown}).words:null;if(!Array.isArray(data))return;
 const entries:JapaneseEntry[]=[];
 for(const value of data.slice(0,30)){
  const form=value?.reading;if(!form||typeof form.kana!=='string'||(form.kanji||form.kana).normalize('NFC')!==query.normalize('NFC'))continue;
  const kana=/[\p{Script=Hiragana}\p{Script=Katakana}]/u.test(form.kana)&&/^[\p{Script=Hiragana}\p{Script=Katakana}ー・]+$/u.test(form.kana)&&form.kana.length<=160?form.kana:undefined;
  const definitions=(Array.isArray(value.senses)?value.senses:[]).filter((sense:{language?:string})=>!sense.language||sense.language==='English').slice(0,6).flatMap((sense:{glosses?:unknown;pos?:unknown})=>Array.isArray(sense.glosses)?sense.glosses.filter((d:unknown)=>typeof d==='string'&&d.length<=600&&!/[<>]/.test(d)).slice(0,3).map((definition:string)=>({definition,partOfSpeech:Array.isArray(sense.pos)?sense.pos.flatMap(pos=>pos&&typeof pos==='object'?Object.keys(pos):[]).slice(0,2).join(', '):''})):[]);
  entries.push({word:query,source:'jotoba',reading:kana?{text:query,kana,source:'jotoba'}:undefined,definitions});
 }
 if(!entries.length)return;const readings=new Set(entries.flatMap(item=>item.reading?[item.reading.kana]:[]));return {...entries[0],reading:readings.size===1?entries[0].reading:undefined};
}
class JapaneseProviderError extends Error{readonly reason:string;constructor(reason:string){super('Japanese dictionary unavailable.');this.reason=reason;}}
const cache=new Map<string,{value:JapaneseEntry|undefined;expires:number}>(),pending=new Map<string,Promise<JapaneseEntry|undefined>>();
export async function japaneseEntry(query:string,fetcher:typeof fetch=fetch){
 if(!query||query.length>120||/[<>\x00-\x1f]/.test(query))return;
 const hit=cache.get(query);if(hit&&hit.expires>Date.now())return hit.value;
 if(pending.has(query))return pending.get(query)!;
 const task=(async()=>{
  let note='jisho_no_exact_match',available=false;
  try{
   const response=await fetcher('https://jisho.org/api/v1/search/words?'+new URLSearchParams({keyword:query}),{signal:AbortSignal.timeout(3000),headers:{Accept:'application/json','User-Agent':'NotedVocabulary/1.0 (https://github.com/keeo2018-star/English-Learning)'}});
   if(response.ok){const payload=await response.json();if(!Array.isArray(payload.data))throw Error('Unusable dictionary response');available=true;const entry=parseJapaneseEntry(payload,query);if(entry)return entry;}else note='jisho_http_'+response.status;
  }catch(error){note=error instanceof Error&&['TimeoutError','AbortError'].includes(error.name)?'jisho_timeout':'jisho_network';}
  try{
   const response=await fetcher('https://jotoba.de/api/search/words',{method:'POST',headers:{'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify({query,language:'English',no_english:true}),signal:AbortSignal.timeout(3000)});
   if(response.ok){const payload=await response.json();if(!Array.isArray(payload.words))throw Error('Unusable dictionary response');available=true;const entry=parseJotobaEntry(payload,query);if(entry)return {...entry,providerNote:note};}
   else note+=';jotoba_http_'+response.status;
  }catch{note+=';jotoba_unavailable';}
  // An isolated kanji can have unrelated readings (for example 水); do not guess.
  const curated=Array.from(query).length>1?bank.find(item=>item.word===query):undefined;
  if(curated)return {word:query,source:'noted-curated' as const,reading:{...curated.reading,source:'noted-curated' as const},definitions:[],providerNote:note};
  if(!available)throw new JapaneseProviderError(note);
 })().then(value=>{if(cache.size>=150)cache.delete(cache.keys().next().value!);cache.set(query,{value,expires:Date.now()+3600000});return value;}).finally(()=>pending.delete(query));pending.set(query,task);return task;
}

export const japaneseProviderReason=(error:unknown)=>error instanceof JapaneseProviderError?error.reason:'provider_unavailable';
