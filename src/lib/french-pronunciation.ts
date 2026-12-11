// Exact French headwords from Wiktionary's Kaikki export. Recordings retain
// their Commons file attribution/license; the UI links to that source family.
export function frenchHeadword(value:string){
 const word=value.normalize('NFC').replace(/[’ʼ]/g,"'").trim();
 return word.length>0&&word.length<=120&&/^[\p{Script=Latin}\p{M}' -]+$/u.test(word)&&/\p{Script=Latin}/u.test(word)?word:undefined;
}
export function frenchMetadataUrl(value:string){
 const word=frenchHeadword(value);if(!word)return;
 const chars=Array.from(word);
 return `https://kaikki.org/dictionary/French/meaning/${encodeURIComponent(chars[0])}/${encodeURIComponent(chars.slice(0,2).join(''))}/${encodeURIComponent(word)}.jsonl`;
}
export function frenchRecordingMetadata(raw:string,headword:string){
 const entries=raw.split('\n').slice(0,30).flatMap(line=>{try{return [JSON.parse(line)];}catch{return [];}});
 const sounds=entries.filter(row=>row&&row.lang_code==='fr'&&typeof row.word==='string'&&frenchHeadword(row.word)===frenchHeadword(headword)).flatMap(row=>Array.isArray(row.sounds)?row.sounds:[]);
 const candidates=sounds.filter(row=>row&&typeof row.mp3_url==='string').sort((a,b)=>Number(!(Array.isArray(a.tags)&&a.tags.includes('France')))-Number(!(Array.isArray(b.tags)&&b.tags.includes('France'))));
 for(const sound of candidates){try{
  const url=new URL(sound.mp3_url);
  if(url.origin!=='https://upload.wikimedia.org'||url.username||url.password||url.search||url.hash||!/^\/wikipedia\/commons\/(?:transcoded\/)?[a-f\d]\/[a-f\d]{2}\/[^/]+(?:\/[^/]+)?\.mp3$/i.test(url.pathname))continue;
  return url.href;
 }catch{/* Never accept arbitrary hosts from upstream metadata. */}}
}
const metadata=new Map<string,{expires:number;pending:Promise<string|undefined>}>();
export async function frenchRecording(value:string,fetcher:typeof fetch=fetch){
 const word=frenchHeadword(value),url=word&&frenchMetadataUrl(word);if(!url)return;
 const hit=metadata.get(word!);if(hit&&hit.expires>Date.now())return hit.pending;
 const pending=(async()=>{
  try{
   const response=await fetcher(url,{headers:{'User-Agent':'Noted/1.0 (https://englishlearning-one.vercel.app; French pronunciation)'},redirect:'error',signal:AbortSignal.timeout(2500)});
   if(!response.ok||!response.body){await response.body?.cancel();return;}
   const reader=response.body.getReader(),decoder=new TextDecoder();let size=0,raw='';
   for(;;){const {value,done}=await reader.read();if(done)break;size+=value.byteLength;if(size>256*1024){await reader.cancel();return;}raw+=decoder.decode(value,{stream:true});}
   raw+=decoder.decode();return frenchRecordingMetadata(raw,word!);
  }catch{return;}
 })();
 if(metadata.size>=64)metadata.delete(metadata.keys().next().value!);
 const entry={expires:Date.now()+30000,pending};metadata.set(word!,entry);
 void pending.then(source=>{if(source)entry.expires=Date.now()+86400000;});return pending;
}

// Public dictionary speech, explicitly French; no key or billing is enabled.
// This remains secondary to exact native recordings. The browser's French
// voice is the final fallback when both online providers are unavailable.
export function frenchSpeechSource(value:string){
 const text=value.normalize('NFC').replace(/[’ʼ]/g,"'").trim();
 if(!text||text.length>120||!/[\p{Script=Latin}]/u.test(text)||!/^[\p{Script=Latin}\p{M}\d .,;:!?…«»"'()–—-]+$/u.test(text))return;
 return 'https://dict.youdao.com/dictvoice?'+new URLSearchParams({audio:text,le:'fr'});
}
