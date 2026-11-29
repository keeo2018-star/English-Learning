import {createHash} from 'node:crypto';import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs/promises';import ts from 'typescript';
async function compile(path,mapping={}){let source=ts.transpileModule(await fs.readFile(new URL(path,import.meta.url),'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText;for(const[from,to]of Object.entries(mapping))source=source.replaceAll("'"+from+"'",JSON.stringify(to)).replaceAll(JSON.stringify(from),JSON.stringify(to));return'data:text/javascript;base64,'+Buffer.from(source).toString('base64');}
const contract=new URL('../../src/lib/bilingual-contract.ts',import.meta.url).href;
const provider=await compile('../../src/lib/ai-provider.ts',{'./bilingual-contract':contract});
const stub='data:text/javascript,'+encodeURIComponent('export function createClient(){return globalThis.__notedAiClientTest;}');
const enrichment=new URL('../../src/lib/dictionary-enrichment.ts',import.meta.url).href;
const enrichProvider=await compile('../../src/lib/dictionary-enrichment-provider.ts',{'./ai-provider':provider,'./dictionary-enrichment':enrichment});
const route=await import(await compile('../../src/app/api/ai-dictionary/route.ts',{
 '@supabase/supabase-js':stub,'@/lib/ai-provider':provider,'@/lib/bilingual-contract':contract,
 '@/lib/collections':new URL('../../src/lib/collections.ts',import.meta.url).href,
 '@/lib/learning-quality':new URL('../../src/lib/learning-quality.ts',import.meta.url).href,'@/lib/dictionary-enrichment':enrichment,'@/lib/dictionary-enrichment-provider':enrichProvider,
}));
test('AI HTTP route gates auth, schema, persistent budget and cache before any model request',async()=>{
 const originals={fetch:globalThis.fetch,key:process.env.GEMINI_API_KEY,flag:process.env.GEMINI_FREE_TIER_ENABLED};
 const entry={explanation:'区分表达语境。',alternatives:[{english:'awkward',meaning:'令人尴尬',usage:'形容局面'}],related:[]};
 const state={auth:true,schema:true,status:'reserved',modelCalls:0,quota:[],fail:false};
 const builder={select(){return this},limit(){return Promise.resolve({error:state.schema?null:{code:'PGRST205'}})},eq(){return this},gt(){return this},maybeSingle(){return Promise.resolve({data:state.status==='cached'?{payload:entry}:null})}};
 globalThis.__notedAiClientTest={auth:{getUser:async()=>({data:{user:state.auth?{id:'owner'}:null},error:state.auth?null:{message:'invalid'}})},from:()=>builder,rpc:async(name)=>{state.quota.push(name);if(name==='noted_ai_reserve')return{data:{status:state.status,lease:'lease-token',payload:entry}};return{data:true}}};
 globalThis.fetch=async(url,options)=>{assert(String(url).startsWith('https://generativelanguage.googleapis.com/'));state.modelCalls++;const input=JSON.parse(JSON.parse(options.body).contents[0].parts[0].text);assert.deepEqual(input,{language:'zh',query:'尴尬'});return state.fail?new Response('',{status:429}):Response.json({candidates:[{content:{parts:[{text:JSON.stringify(entry)}]}}]});};
 const post=()=>route.POST(new Request('https://noted.test/api/ai-dictionary',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer fake-token'},body:JSON.stringify({q:'尴尬',direction:'zh',consent:true,my_context:'PRIVATE MUST NOT LEAVE',voice:'PRIVATE'})}));
 try{
  process.env.GEMINI_API_KEY='test-only-key';delete process.env.GEMINI_FREE_TIER_ENABLED;assert.equal((await post()).status,503);assert.equal(state.modelCalls,0);assert.deepEqual(state.quota,[]);
  process.env.GEMINI_FREE_TIER_ENABLED='true';state.auth=false;assert.equal((await post()).status,503);assert.equal(state.modelCalls,0);state.auth=true;
  state.schema=false;assert.equal((await post()).status,503);assert.equal(state.modelCalls,0);state.schema=true;
  state.status='limited';assert.equal((await post()).status,429);assert.equal(state.modelCalls,0);
  state.status='pending';assert.equal((await post()).status,202);assert.equal(state.modelCalls,0);
  state.status='cached';assert.equal((await post()).status,200);assert.equal(state.modelCalls,0);
  state.status='reserved';assert.equal((await post()).status,200);assert.equal(state.modelCalls,1);assert(state.quota.includes('noted_ai_finish'));
  state.fail=true;assert.equal((await post()).status,503);assert.equal(state.modelCalls,2);assert.equal(state.quota.at(-1),'noted_ai_fail');
 }finally{globalThis.fetch=originals.fetch;delete globalThis.__notedAiClientTest;for(const[k,v]of Object.entries({GEMINI_API_KEY:originals.key,GEMINI_FREE_TIER_ENABLED:originals.flag})){if(v===undefined)delete process.env[k];else process.env[k]=v;}}
});

test('Dictionary enrichment reuses owner quota, caches validated structured output and isolates locale keys',async()=>{
 const original={fetch:globalThis.fetch,key:process.env.GEMINI_API_KEY,flag:process.env.GEMINI_FREE_TIER_ENABLED};
 let cached=null,limited=false,modelCalls=0,failed=0,invalid=false,upstreamLimited=false;
 const hashes=[];
 const historicalKey=createHash('sha256').update('noted-dictionary-enrichment-v2:'+JSON.stringify({
   word:'bonjour',target:'fr',explanation:'zh-CN',partOfSpeech:'noun',level:'A1',meaning:'',
 })).digest('hex');
 let historical=false;
 const cacheQuery={select(){return this;},in(column,keys){
   assert.equal(column,'query_hash');
   const hash=historical?historicalKey:hashes[0];
   const rows=cached&&keys.includes(hash)?[{query_hash:hash,payload:cached,expires_at:'2000-01-01'}]:[];
   if(historical&&keys.includes(hashes[0]))rows.unshift({query_hash:hashes[0],payload:{word:'unrelated'}});
   return Promise.resolve({data:rows});
 }};
 globalThis.__notedAiClientTest={auth:{getUser:async()=>({data:{user:{id:'owner'}}})},from:()=>cacheQuery,rpc:async(name,args)=>{
  if(name==='noted_ai_reserve'){hashes.push(args.p_hash);return{data:limited?{status:'limited'}:cached?{status:'cached',payload:cached}:{status:'reserved',lease:'lease'}};}
  if(name==='noted_ai_finish'){cached=args.p_payload;return{data:true};}
  if(name==='noted_ai_fail')failed++;
  return{data:true};
 }};
 globalThis.fetch=async (url,options)=>{
  assert.match(String(url),/^https:\/\/generativelanguage.googleapis.com/);
  modelCalls++;
  if(upstreamLimited)return new Response('',{status:429});
  const payload=JSON.parse(options.body), input=JSON.parse(payload.contents[0].parts[0].text);
  assert.deepEqual(Object.keys(input).sort(),['explanation','level','meaning','partOfSpeech','target','word']);
  assert.equal(payload.generationConfig.responseMimeType,'application/json');
  return Response.json({candidates:[{content:{parts:[{text:JSON.stringify({
    word:input.word,target:input.target,explanationLanguage:input.explanation,aiMeaning:invalid?'':'见面时用的问候语。',
    collocations:invalid?[]:[{expression:'dire bonjour',explanation:'打招呼。'}],contexts:[],usage:invalid?'':'白天见面时用来问好。',
  })}]}}]});
 };
 const post=(extra={})=>route.POST(new Request('https://noted.test/api/ai-dictionary',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer test'},
  body:JSON.stringify({mode:'enrichment',q:'bonjour',target:'fr',explanation:'zh-CN',level:'A1',consent:true,privateNote:'private',...extra})}));
 try{
  process.env.GEMINI_API_KEY='test-key';process.env.GEMINI_FREE_TIER_ENABLED='true';
  assert.equal((await post({consent:false})).status,400);
  assert.equal((await post()).status,200);
  const hit=await post();assert.equal(hit.status,200);assert.equal((await hit.json()).cached,true);
  assert.equal(modelCalls,1);assert.equal(hashes.length,1);
  const lookup=()=>route.GET(new Request('https://noted.test/api/ai-dictionary?mode=enrichment&q=bonjour&target=fr&explanation=zh-CN&level=A1',{headers:{Authorization:'Bearer test'}}));
  const snapshot=await (await lookup()).json();
  assert.equal(snapshot.available,true);
  assert.equal(snapshot.result.collocations[0].expression,'dire bonjour');
  assert.equal(snapshot.result.aiMeaning,'见面时用的问候语。');
  const cacheRead=await (await post({mode:'enrichment-cache',consent:false})).json();
  assert.equal(cacheRead.result.aiMeaning,snapshot.result.aiMeaning);
  delete process.env.GEMINI_FREE_TIER_ENABLED;
  assert.equal((await post()).status,200);
  const cacheWithoutProvider=await (await post({mode:'enrichment-cache',consent:false})).json();
  assert.equal(cacheWithoutProvider.result.aiMeaning,snapshot.result.aiMeaning);
  assert.equal(hashes.length,1);
  assert.equal(modelCalls,1);
  process.env.GEMINI_FREE_TIER_ENABLED='true';
  const {aiMeaning,...oldCache}=cached;
  assert.ok(aiMeaning);
  cached=oldCache;historical=true;
  const old=await (await post({mode:'enrichment-cache',consent:false})).json();
  assert.equal(old.result.aiMeaning,undefined);
  assert.equal(old.result.collocations[0].expression,'dire bonjour');
  assert.equal(hashes.length,1);assert.equal(modelCalls,1);
  const goodCache=cached;cached={word:'unrelated'};
  assert.equal((await (await lookup()).json()).result,null);
  cached=goodCache;
  limited=true;
  const local=await post({explanation:'en'});
  assert.equal(local.status,429);assert.equal((await local.json()).reason,'local_limit');
  assert.notEqual(hashes[0],hashes[1]);
  limited=false;cached=null;invalid=true;assert.equal((await post()).status,422);assert.equal(failed,1);
  upstreamLimited=true;
  const providerLimit=await post();
  assert.equal(providerLimit.status,429);assert.equal((await providerLimit.json()).reason,'provider_limit');
  assert.equal(failed,2);
 }finally{globalThis.fetch=original.fetch;delete globalThis.__notedAiClientTest;
  for(const [key,value] of Object.entries({GEMINI_API_KEY:original.key,GEMINI_FREE_TIER_ENABLED:original.flag})){
   if(value===undefined)delete process.env[key];else process.env[key]=value;
  }
 }
});
