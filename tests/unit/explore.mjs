import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import ts from 'typescript';
import {editedExploreTerm,exploreRequest,parseExplore} from '../../src/lib/explore.ts';
const context={target_language:'en',explanation_language:'zh-CN',proficiency_level:'B2'};
const input=exploreRequest({topic:'星座相关的词',followups:[],exclude:[]},context);
const item={term:'zodiac sign',learning_language:'en',content_type:'expression',short_meaning:'星座',semantic_category:'入门',usage_note:'日常问对方星座时使用。',example:'What is your zodiac sign?',example_translation:'你是什么星座？'};
const output={learning_language:'en',explanation_language:'zh-CN',items:[item],directions:['如何谈论星座','性格与关系']};
test('editing a recommendation invalidates headword-specific AI context without destroying personal examples',()=>{
 const changed=editedExploreTerm(item,{term:'NASA'});assert.equal(changed.term,'NASA');assert.equal(changed.content_type,'word');assert.equal(changed.usage_note,undefined);assert.equal(changed.example,undefined);assert.equal(changed.example_translation,undefined);
 const personal=editedExploreTerm(item,{term:'NASA',example:'NASA announced the mission.',example_translation:undefined});assert.equal(personal.example,'NASA announced the mission.');
 assert.equal(editedExploreTerm(item,{short_meaning:'我编辑的星座释义'}).example,item.example);
});

test('Explore validates bounded multilingual intent without accepting client-supplied settings or private Library',()=>{
 assert.equal(input.target,'en');assert.equal(input.level,'B2');
 const parsed=exploreRequest({topic:'How to politely disagree',followups:['More casual expressions'],exclude:['I see your point, but…'],target:'es',level:'C2',library:['PRIVATE']},context);
 assert.equal(parsed.target,'en');assert.equal(parsed.level,'B2');assert.equal(parsed.library,undefined);
 for(const patch of [{topic:''},{topic:'x'.repeat(601)},{topic:'<script>'},{followups:Array(7).fill('x')},{exclude:Array(161).fill('x')},{exclude:['x'.repeat(121)]}])assert.throws(()=>exploreRequest({topic:'a topic',followups:[],exclude:[],...patch},context));
});
test('Explore recommendations preserve casing, semantic grouping, correct type and paired example translations',()=>{
 const result=parseExplore(output,input);assert.equal(result.items[0].term,'zodiac sign');assert.equal(result.items[0].example_translation,'你是什么星座？');
 const terms=['statistic','London','NASA','iPhone','take stock of'];
 const result2=parseExplore({...output,items:terms.map(term=>({...item,term}))},input);
 assert.deepEqual(result2.items.map(x=>x.term),terms);
 assert.equal(result2.items[0].example,undefined);assert.equal(result2.items[0].example_translation,undefined);
 assert.throws(()=>parseExplore({...output,learning_language:'fr'},input));
 assert.throws(()=>parseExplore({...output,items:[{...item,learning_language:'es'}]},input));
});
test('Explore filters unsafe, duplicate and previously recommended vocabulary without inventing verification',()=>{
 const r=parseExplore({...output,items:[item,{...item,term:'ZODIAC SIGN'},{...item,term:'<script>'},{...item,term:'你好'},{...item,term:'horoscope',short_meaning:''},{...item,term:'birth chart',confidence:1,verified:true}]},input);
 assert.deepEqual(r.items.map(x=>x.term),['zodiac sign','birth chart']);assert.equal(r.items[1].confidence,undefined);assert.equal(r.items[1].verified,undefined);
 assert.equal(parseExplore(output,{...input,exclude:['ZODIAC SIGN']}).items.length,0);
 assert.deepEqual(parseExplore({...output,items:[]},input).items,[]);
 assert.throws(()=>parseExplore({...output,items:[{...item,short_meaning:'English only'}]},input));
});
test('English, Chinese, French and Spanish output respects target and explanation scripts',()=>{
 for(const [target,term,example]of [['en','mixed signals','He keeps sending mixed signals.'],['fr',"s’il vous plaît","Un café, s’il vous plaît."],['es','por favor','Un café, por favor.'],['zh-CN','忽冷忽热','他对我忽冷忽热。']]){
  const i={...input,target,explanation:target==='zh-CN'?'en':'zh-CN'};
  const r=parseExplore({learning_language:target,explanation_language:i.explanation,items:[{...item,term,learning_language:target,example,short_meaning:target==='zh-CN'?'Inconsistently affectionate':'自然表达',semantic_category:'',usage_note:target==='zh-CN'?'An everyday expression.':'自然表达。',example_translation:undefined}],directions:[]},i);
  assert.equal(r.items[0].term,term);assert.equal(r.items[0].example,example);
 }
});

async function compile(path,mapping={}){mapping={'./japanese-ai':new URL('../../src/lib/japanese-ai.ts',import.meta.url).href,...mapping};let source=ts.transpileModule(await fs.readFile(new URL(path,import.meta.url),'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText;for(const[from,to]of Object.entries(mapping))source=source.replaceAll("'"+from+"'",JSON.stringify(to)).replaceAll(JSON.stringify(from),JSON.stringify(to));return 'data:text/javascript;base64,'+Buffer.from(source).toString('base64');}
const url=path=>new URL(path,import.meta.url).href;
const ai=await compile('../../src/lib/ai-provider.ts',{'./bilingual-contract':url('../../src/lib/bilingual-contract.ts')});
const unavailable=await compile('../../src/lib/dictionary-enrichment-provider.ts',{'./ai-provider':ai,'./dictionary-enrichment':url('../../src/lib/dictionary-enrichment.ts')});
const provider=await compile('../../src/lib/explore-provider.ts',{'./ai-provider':ai,'./dictionary-enrichment-provider':unavailable,'./explore':url('../../src/lib/explore.ts')});
test('Explore provider uses the configured model, finite deadline and rejects quota, truncated or malformed output without retrying',async()=>{
 const env={GEMINI_API_KEY:process.env.GEMINI_API_KEY,GEMINI_FREE_TIER_ENABLED:process.env.GEMINI_FREE_TIER_ENABLED,GEMINI_MODEL:process.env.GEMINI_MODEL};
 try{
  process.env.GEMINI_API_KEY='test-only';process.env.GEMINI_FREE_TIER_ENABLED='true';process.env.GEMINI_MODEL='gemini-2.5-flash-lite';const {generateExplore}=await import(provider);let calls=0;
  const fixture=async(url,options)=>{calls++;assert.match(url,/gemini-2.5-flash-lite:generateContent$/);assert(options.signal instanceof AbortSignal);const body=JSON.parse(options.body);assert.equal(body.generationConfig.responseMimeType,'application/json');assert.match(body.systemInstruction.parts[0].text,/not independently verified dictionary content/);return Response.json({candidates:[{content:{parts:[{thought:true,text:'not a result'},{text:JSON.stringify(output)}]}}]});};
  assert.equal((await generateExplore(input,fixture)).items[0].term,'zodiac sign');assert.equal(calls,1);
  await assert.rejects(generateExplore(input,async()=>new Response('',{status:429})),e=>e.category==='quota');
  await assert.rejects(generateExplore(input,async()=>Response.json({candidates:[{finishReason:'MAX_TOKENS'}]})),e=>e.category==='truncated');
  await assert.rejects(generateExplore(input,async()=>Response.json({candidates:[{content:{parts:[{text:'not JSON'}]}}]})),e=>e.category==='response');
  await assert.rejects(generateExplore(input,async(_url,options)=>{Object.defineProperty(options.signal,'aborted',{value:true});throw Error('deadline');}),e=>e.category==='timeout');
  process.env.GEMINI_MODEL='not-an-approved-model';await assert.rejects(generateExplore(input,fixture),/not enabled/);assert.equal(calls,1);
 }finally{for(const[k,v]of Object.entries(env)){if(v===undefined)delete process.env[k];else process.env[k]=v;}}
});
const route=await import(await compile('../../src/app/api/ai-explore/route.ts',{
 '@supabase/supabase-js':'data:text/javascript,'+encodeURIComponent('export function createClient(){return globalThis.__exploreClient;}'),
 '@/lib/ai-provider':ai,'@/lib/explore':url('../../src/lib/explore.ts'),'@/lib/explore-provider':provider,'@/lib/dictionary-enrichment-provider':unavailable,
}));
test('Explore route authenticates, enforces Collection ownership, consent, cache leases and existing quotas',async()=>{
 const env={};for(const k of ['GEMINI_API_KEY','GEMINI_FREE_TIER_ENABLED','GEMINI_MODEL','NEXT_PUBLIC_SUPABASE_URL','NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY'])env[k]=process.env[k];
 const oldFetch=globalThis.fetch;let auth=true,owned=true,status='reserved',calls=0,fail=false,finish=true;const cache=new Map(),hashes=[],filters=[],rpcNames=[];
 const builder={select(){return this;},eq(k,v){filters.push([k,v]);return this;},maybeSingle:async()=>({data:owned?context:null})};
 globalThis.__exploreClient={auth:{getUser:async()=>({data:{user:auth?{id:'owner'}:null}})},from:(name)=>{assert.equal(name,'learning_collections');return builder;},rpc:async(name,args)=>{rpcNames.push(name);if(name==='noted_ai_reserve'){hashes.push(args.p_hash);return {data:cache.has(args.p_hash)?{status:'cached',payload:cache.get(args.p_hash)}:{status,lease:'lease'}};}if(name==='noted_ai_finish'){if(finish)cache.set(args.p_hash,args.p_payload);return {data:finish};}return {data:true};}};
 globalThis.fetch=async(url,options)=>{calls++;assert.match(String(url),/generativelanguage.googleapis.com/);const payload=JSON.parse(options.body),sent=JSON.parse(payload.contents[0].parts[0].text);assert.deepEqual(Object.keys(sent).sort(),['exclude','explanation','followups','level','target','topic']);assert.equal(sent.target,'en');assert.equal(sent.level,'B2');assert.equal(options.headers['x-goog-api-key'],'test-only');assert.match(payload.systemInstruction.parts[0].text,/Nuanced near-alternatives/);return fail?new Response('',{status:429}):Response.json({candidates:[{content:{parts:[{text:JSON.stringify(output)}]}}]});};
 const post=(patch={},token=true)=>route.POST(new Request('https://noted.test/api/ai-explore',{method:'POST',headers:token?{Authorization:'Bearer test'}:{},body:JSON.stringify({collectionId:'aaaaaaaa-aaaa-4aaa-8aaa-000000000001',consent:true,topic:input.topic,followups:[],exclude:[],library:['PRIVATE'],...patch})}));
 try{
  process.env.GEMINI_API_KEY='test-only';process.env.GEMINI_FREE_TIER_ENABLED='true';delete process.env.GEMINI_MODEL;process.env.NEXT_PUBLIC_SUPABASE_URL='https://test.supabase.co';process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY='test';
  assert.equal((await post({},false)).status,401);auth=false;assert.equal((await post()).status,401);auth=true;
  assert.equal((await post({consent:false})).status,400);assert.equal((await post({topic:'x'.repeat(21000)})).status,413);
  owned=false;assert.equal((await post()).status,403);owned=true;assert.equal(calls,0);assert.deepEqual(filters.at(-1),['user_id','owner']);
  process.env.GEMINI_FREE_TIER_ENABLED='false';assert.equal((await post()).status,503);assert.equal(calls,0);const complete=await post({topic:'All twelve zodiac signs'});assert.equal(complete.status,200);assert.equal((await complete.json()).result.items.length,12);assert.equal(calls,0);assert.equal(rpcNames.length,0);process.env.GEMINI_FREE_TIER_ENABLED='true';
  status='limited';assert.equal((await post()).status,429);status='pending';assert.equal((await post()).status,202);assert.equal(calls,0);
  status='reserved';assert.equal((await post()).status,200);assert.equal(calls,1);assert.equal((await(await post()).json()).cached,true);assert.equal(calls,1);
  assert.equal(new Set(hashes).size,1);assert(rpcNames.includes('noted_ai_finish'));
  fail=true;assert.equal((await post({followups:['More advanced expressions']})).status,429);assert.equal(rpcNames.at(-1),'noted_ai_fail');assert.notEqual(hashes.at(-1),hashes[0]);assert.equal(cache.size,1);
  fail=false;finish=false;assert.equal((await post({followups:['Focus on conversation']})).status,503);assert.equal(cache.size,1);
 }finally{globalThis.fetch=oldFetch;delete globalThis.__exploreClient;for(const[k,v]of Object.entries(env)){if(v===undefined)delete process.env[k];else process.env[k]=v;}}
});
