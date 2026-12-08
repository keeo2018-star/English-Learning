import {quickLookup} from '@/lib/quick-translation-provider';
import {learningLanguages} from '@/lib/collections';
export const maxDuration=25;
export async function POST(request:Request){
 try{
  if(Number(request.headers.get('content-length'))>4096)return new Response(null,{status:413});
  const body=await request.json();
  if(typeof body.query!=='string'||typeof body.context!=='string'||body.context.length>500||
   !Object.hasOwn(learningLanguages,body.source)||!Object.hasOwn(learningLanguages,body.target)||!['en','zh-CN'].includes(body.explanation))return new Response(null,{status:400});
  const fetcher:typeof fetch=(input,init)=>fetch(input,{...init,signal:AbortSignal.any([request.signal,...(init?.signal?[init.signal]:[])])});
  const result=await quickLookup(body,fetcher);
  return Response.json({result},{headers:{'Cache-Control':'no-store'}});
 }catch{return Response.json({message:'Translation unavailable. Retry or select a fuller phrase.'},{status:503,headers:{'Cache-Control':'no-store'}});}
}
