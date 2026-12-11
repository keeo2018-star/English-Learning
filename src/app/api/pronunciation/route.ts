import {frenchRecording,frenchSpeechSource} from '@/lib/french-pronunciation';
import {audioSource} from '@/lib/audio-source';
const LIMIT=2*1024*1024;
async function proxy(source:string,french:boolean,fetcher:typeof fetch=fetch){
 try{
  const response=await fetcher(source,{headers:{Accept:'audio/*',...(french?{'User-Agent':'Noted/1.0 (https://englishlearning-one.vercel.app; French pronunciation)'}:{})},redirect:'error',signal:AbortSignal.timeout(french?3000:12000)});
  const type=response.headers.get('content-type')?.split(';')[0].trim().toLowerCase()||'';
  if(!response.ok||!type.startsWith('audio/')||Number(response.headers.get('content-length'))>LIMIT||!response.body){await response.body?.cancel();return;}
  const reader=response.body.getReader(),chunks:Uint8Array[]=[];let size=0;
  for(;;){const {value,done}=await reader.read();if(done)break;size+=value.byteLength;if(size>LIMIT){await reader.cancel();return;}chunks.push(value);}
  if(!size)return;
  const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}
  const parts=new URL(source).pathname.split('/'),filename=parts.at(-2)?.includes('.')?parts.at(-2):parts.at(-1),synthesized=new URL(source).hostname==='dict.youdao.com';
  return new Response(bytes,{headers:{
   ...(french?{'Content-Language':'fr','X-Noted-Audio-Source':synthesized?'Youdao French TTS':'Wiktionary / Wikimedia Commons',Link:synthesized?'<https://dict.youdao.com/>; rel="describedby"':`<https://commons.wikimedia.org/wiki/File:${filename}>; rel="describedby"`}:{}),
   'Content-Type':type,'Content-Length':String(size),'X-Content-Type-Options':'nosniff',
   'Cache-Control':'public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400',
  }});
 }catch{return;}
}
export async function GET(request:Request){
 const params=new URL(request.url).searchParams,french=params.get('language')==='fr';
 // Every URL is either the existing English allowlist or constructed/validated
 // server-side. Never proxy a caller-supplied French provider URL.
 const candidates=french?[await frenchRecording(params.get('word')||''),frenchSpeechSource(params.get('word')||'')]:[audioSource(params.get('source'))];
 const sources=candidates.filter((source):source is string=>!!source);
 if(!sources.length)return new Response('Invalid pronunciation source.',{status:400});
 for(const source of sources){const response=await proxy(source,french);if(response)return response;}
 return new Response('Recording unavailable.',{status:502});
}
