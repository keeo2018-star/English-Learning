import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs/promises';import ts from 'typescript';
async function compile(path,mapping={}){mapping={'./japanese-ai':new URL('../../src/lib/japanese-ai.ts',import.meta.url).href,...mapping};let source=ts.transpileModule(await fs.readFile(new URL(path,import.meta.url),'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText;for(const[from,to]of Object.entries(mapping))source=source.replaceAll("'"+from+"'",JSON.stringify(to)).replaceAll(JSON.stringify(from),JSON.stringify(to));return'data:text/javascript;base64,'+Buffer.from(source).toString('base64');}
const contract=new URL('../../src/lib/bilingual-contract.ts',import.meta.url).href;
const provider=await compile('../../src/lib/ai-provider.ts',{'./bilingual-contract':contract});
const stub='data:text/javascript,'+encodeURIComponent('export function createClient(){return globalThis.__notedAiClientTest;}');
const enrichment=new URL('../../src/lib/dictionary-enrichment.ts',import.meta.url).href;
const enrichProvider=await compile('../../src/lib/dictionary-enrichment-provider.ts',{'./ai-provider':provider,'./dictionary-enrichment':enrichment});
const comparison=new URL('../../src/lib/word-comparison.ts',import.meta.url).href;
const comparisonProvider=await compile('../../src/lib/word-comparison-provider.ts',{'./ai-provider':provider,'./dictionary-enrichment-provider':enrichProvider,'./word-comparison':comparison});
const connections=new URL('../../src/lib/vocabulary-connections.ts',import.meta.url).href;
const connectionsProvider=await compile('../../src/lib/vocabulary-connections-provider.ts',{'./ai-provider':provider,'./dictionary-enrichment-provider':enrichProvider,'./vocabulary-connections':connections});
const route=await import(await compile('../../src/app/api/ai-dictionary/route.ts',{
 '@/lib/vocabulary-connections':connections,'@/lib/vocabulary-connections-provider':connectionsProvider,
 '@/lib/word-comparison':comparison,'@/lib/word-comparison-provider':comparisonProvider,
 '@supabase/supabase-js':stub,'@/lib/ai-provider':provider,'@/lib/bilingual-contract':contract,
 '@/lib/collections':new URL('../../src/lib/collections.ts',import.meta.url).href,
 '@/lib/dictionary-enrichment':enrichment,'@/lib/dictionary-enrichment-provider':enrichProvider,
}));
test('AI HTTP route gates auth, schema, persistent budget and cache before any model request',async()=>{
 const originals={fetch:globalThis.fetch,key:process.env.GEMINI_API_KEY,flag:process.env.GEMINI_FREE_TIER_ENABLED};
 const entry={explanation:'区分表达语境。',alternatives:[{english:'awkward',meaning:'令人尴尬',usage:'形容局面'}],related:[]};
 const state={auth:true,schema:true,status:'reserved',modelCalls:0,quota:[],fail:false};
 const builder={select(){return this},limit(){return Promise.resolve({error:state.schema?null:{code:'PGRST205'}})},eq(){return this},gt(){return this},maybeSingle(){return Promise.resolve({data:{payload:entry}})}};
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
 let cached=null,limited=false,modelCalls=0,failed=0,invalid=false;
 const hashes=[];
 const cacheQuery={select(){return this;},eq(column,hash){assert.equal(column,'query_hash');assert.equal(hash,hashes[0]);return this;},
   gt(column){assert.equal(column,'expires_at');return this;},maybeSingle(){return Promise.resolve({data:{payload:cached}});}};
 globalThis.__notedAiClientTest={auth:{getUser:async()=>({data:{user:{id:'owner'}}})},from:()=>cacheQuery,rpc:async(name,args)=>{
  if(name==='noted_ai_reserve'){hashes.push(args.p_hash);return{data:limited?{status:'limited'}:cached?{status:'cached',payload:cached}:{status:'reserved',lease:'lease'}};}
  if(name==='noted_ai_finish'){cached=args.p_payload;return{data:true};}
  if(name==='noted_ai_fail')failed++;
  return{data:true};
 }};
 globalThis.fetch=async (url,options)=>{
  assert.match(String(url),/^https:\/\/generativelanguage.googleapis.com/);
  modelCalls++;
  const payload=JSON.parse(options.body), input=JSON.parse(payload.contents[0].parts[0].text);
  assert.deepEqual(Object.keys(input).sort(),['explanation','level','meaning','partOfSpeech','target','word']);
  assert.equal(payload.generationConfig.responseMimeType,'application/json');
  return Response.json({candidates:[{content:{parts:[{text:JSON.stringify({
    word:input.word,target:input.target,explanationLanguage:input.explanation,aiMeaning:'见面时用的问候语。',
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
  assert.equal(modelCalls,1);assert.equal(hashes[0],hashes[1]);
  const lookup=()=>route.GET(new Request('https://noted.test/api/ai-dictionary?mode=enrichment&q=bonjour&target=fr&explanation=zh-CN&level=A1',{headers:{Authorization:'Bearer test'}}));
  const snapshot=await (await lookup()).json();
  assert.equal(snapshot.available,true);
  assert.equal(snapshot.result.collocations[0].expression,'dire bonjour');
  assert.equal(snapshot.result.aiMeaning,'见面时用的问候语。');
  const cacheRead=await (await post({mode:'enrichment-cache',consent:false})).json();
  assert.equal(cacheRead.result.aiMeaning,snapshot.result.aiMeaning);
  delete process.env.GEMINI_FREE_TIER_ENABLED;
  assert.equal((await post()).status,503);
  const cacheWithoutProvider=await (await post({mode:'enrichment-cache',consent:false})).json();
  assert.equal(cacheWithoutProvider.result.aiMeaning,snapshot.result.aiMeaning);
  assert.equal(hashes.length,2);
  assert.equal(modelCalls,1);
  process.env.GEMINI_FREE_TIER_ENABLED='true';
  const {aiMeaning,...oldCache}=cached;
  assert.ok(aiMeaning);
  cached=oldCache;
  const old=await (await post({mode:'enrichment-cache',consent:false})).json();
  assert.equal(old.result.aiMeaning,undefined);
  assert.equal(old.result.collocations[0].expression,'dire bonjour');
  assert.equal(hashes.length,2);assert.equal(modelCalls,1);
  const goodCache=cached;cached={word:'unrelated'};
  assert.equal((await (await lookup()).json()).result,null);
  cached=goodCache;
  limited=true;assert.equal((await post({explanation:'en'})).status,429);assert.notEqual(hashes[1],hashes[2]);
  limited=false;cached=null;invalid=true;assert.equal((await post()).status,422);assert.equal(failed,1);
 }finally{globalThis.fetch=original.fetch;delete globalThis.__notedAiClientTest;
  for(const [key,value] of Object.entries({GEMINI_API_KEY:original.key,GEMINI_FREE_TIER_ENABLED:original.flag})){
   if(value===undefined)delete process.env[key];else process.env[key]=value;
  }
 }
});

test('comparison route reuses owner cache/quota, validates exact terms and never regenerates a cache read',async()=>{
 const old={fetch:globalThis.fetch,key:process.env.GEMINI_API_KEY,flag:process.env.GEMINI_FREE_TIER_ENABLED};
 let cached=null,modelCalls=0,status='reserved',auth=true,invalid=false,fail=0;const hashes=[];
 const builder={select(){return this;},eq(){return this;},gt(){return this;},maybeSingle(){return Promise.resolve({data:{payload:cached}});}};
 globalThis.__notedAiClientTest={auth:{getUser:async()=>({data:{user:auth?{id:'owner'}:null}})},from:()=>builder,rpc:async(name,args)=>{
  if(name==='noted_ai_reserve'){hashes.push(args.p_hash);return{data:{status:cached?'cached':status,payload:cached,lease:'lease'}};}
  if(name==='noted_ai_finish'){cached=args.p_payload;return{data:true};}
  if(name==='noted_ai_fail')fail++;
  return{data:true};
 }};
 globalThis.fetch=async(url,options)=>{
  modelCalls++;const payload=JSON.parse(options.body),input=JSON.parse(payload.contents[0].parts[0].text);
  assert.deepEqual(input.terms,['awkward','embarrassed']);assert.equal(input.meaning,'尴尬，不自在');assert.equal(input.privateNote,undefined);
  assert.deepEqual(payload.generationConfig.responseSchema.properties.compared_terms.items.properties.term.enum,input.terms);
  return Response.json({candidates:[{content:{parts:[{text:JSON.stringify({compared_terms:[{term:invalid?'clumsy':'awkward',meaning:'令人不自在'},{term:'embarrassed',meaning:'窘迫'}],key_difference:'前者侧重场面，后者侧重个人反应。'})}]}}]});
 };
 const post=(extra={})=>route.POST(new Request('https://noted.test/api/ai-dictionary',{method:'POST',headers:{Authorization:'Bearer test'},body:JSON.stringify({mode:'comparison',consent:true,word:'awkward',terms:['awkward','embarrassed'],target:'en',explanation:'zh-CN',meaning:'尴尬，不自在',privateNote:'PRIVATE',...extra})}));
 try{
  process.env.GEMINI_API_KEY='test-only';process.env.GEMINI_FREE_TIER_ENABLED='true';
  assert.equal((await post({terms:['awkward','awkward']})).status,400);assert.equal(modelCalls,0);
  auth=false;assert.equal((await post()).status,503);assert.equal(modelCalls,0);auth=true;
  assert.equal((await post({mode:'comparison-cache',consent:false})).status,200);assert.equal(modelCalls,0);assert.equal(hashes.length,0);
  status='limited';assert.equal((await post()).status,429);assert.equal(modelCalls,0);
  status='pending';assert.equal((await post()).status,202);assert.equal(modelCalls,0);
  status='reserved';assert.equal((await post()).status,200);assert.equal(modelCalls,1);
  assert.equal((await post()).status,200);assert.equal(modelCalls,1);assert.equal(new Set(hashes).size,1);
  delete process.env.GEMINI_FREE_TIER_ENABLED;
  assert.equal((await post()).status,503);const hit=await(await post({mode:'comparison-cache',consent:false})).json();assert.equal(hit.result.compared_terms.length,2);assert.equal(modelCalls,1);
  process.env.GEMINI_FREE_TIER_ENABLED='true';cached=null;invalid=true;
  assert.equal((await post()).status,503);assert.equal(fail,1);
 }finally{globalThis.fetch=old.fetch;delete globalThis.__notedAiClientTest;for(const [key,value] of Object.entries({GEMINI_API_KEY:old.key,GEMINI_FREE_TIER_ENABLED:old.flag})){if(value===undefined)delete process.env[key];else process.env[key]=value;}}
});

test('connections route authenticates, shares persistent caps/cache and isolates sense/language keys',async()=>{
 const old={fetch:globalThis.fetch,key:process.env.GEMINI_API_KEY,flag:process.env.GEMINI_FREE_TIER_ENABLED};
 const cache=new Map(),hashes=[];let readHash='',calls=0,auth=true,status='reserved',invalid=false,failed=0;
 const builder={select(){return this;},eq(column,value){if(column==='query_hash')readHash=value;return this;},gt(){return this;},maybeSingle(){return Promise.resolve({data:{payload:cache.get(readHash)}});}};
 globalThis.__notedAiClientTest={auth:{getUser:async()=>({data:{user:auth?{id:'owner'}:null}})},from:()=>builder,rpc:async(name,args)=>{
  if(name==='noted_ai_reserve'){hashes.push(args.p_hash);return{data:cache.has(args.p_hash)?{status:'cached',payload:cache.get(args.p_hash)}:{status,lease:'lease'}};}
  if(name==='noted_ai_finish'){cache.set(args.p_hash,args.p_payload);return{data:true};}if(name==='noted_ai_fail')failed++;return{data:true};
 }};
 globalThis.fetch=async(url,options)=>{calls++;assert.match(String(url),/^https:\/\/generativelanguage.googleapis.com/);const payload=JSON.parse(options.body),input=JSON.parse(payload.contents[0].parts[0].text);assert.equal(input.privateNote,undefined);assert.equal(input.example,'The dispute lasted for years.');assert.match(payload.systemInstruction.parts[0].text,/complete current expression/);return Response.json({candidates:[{content:{parts:[{text:JSON.stringify({word:invalid?'unrelated':input.word,target:input.target,explanationLanguage:input.explanation,selected_sense:input.selectedSense,candidates:[{term:'disagreement',short_meaning:'意见分歧',reason:'表示对同一问题意见不同。',relation:'similar',comparable:true,item_type:'word'}]})}]}}]});};
 const post=(extra={})=>route.POST(new Request('https://noted.test/api/ai-dictionary',{method:'POST',headers:{Authorization:'Bearer test'},body:JSON.stringify({mode:'connections',consent:true,word:'dispute',meaning:'争议',selectedSense:'争议',example:'The dispute lasted for years.',target:'en',explanation:'zh-CN',partOfSpeech:'noun',level:'B1',privateNote:'PRIVATE',...extra})}));
 try{
  process.env.GEMINI_API_KEY='test-only';process.env.GEMINI_FREE_TIER_ENABLED='true';
  auth=false;assert.equal((await post()).status,503);assert.equal(calls,0);auth=true;
  assert.equal((await post({consent:false})).status,400);assert.equal((await post({mode:'connections-cache',consent:false})).status,200);assert.equal(calls,0);assert.equal(hashes.length,0);
  status='limited';assert.equal((await post()).status,429);status='pending';assert.equal((await post()).status,202);assert.equal(calls,0);
  status='reserved';const result=await(await post()).json();assert.equal(result.result.candidates[0].term,'disagreement');assert.equal(calls,1);
  await post();assert.equal(calls,1);assert.equal(new Set(hashes).size,1);
  delete process.env.GEMINI_FREE_TIER_ENABLED;const hit=await(await post({mode:'connections-cache',consent:false})).json();assert.equal(hit.result.candidates.length,1);assert.equal(calls,1);assert.equal((await post()).status,503);
  process.env.GEMINI_FREE_TIER_ENABLED='true';invalid=true;assert.equal((await post({selectedSense:'争论'})).status,503);assert.equal(failed,1);assert.notEqual(hashes.at(-1),hashes[0]);assert.equal(cache.size,1);
 }finally{globalThis.fetch=old.fetch;delete globalThis.__notedAiClientTest;for(const [key,value]of Object.entries({GEMINI_API_KEY:old.key,GEMINI_FREE_TIER_ENABLED:old.flag})){if(value===undefined)delete process.env[key];else process.env[key]=value;}}
});
