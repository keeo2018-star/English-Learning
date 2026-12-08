import test from 'node:test';
import assert from 'node:assert/strict';
import {selectionQuery,selectionContext,selectionLanguage,wordAt} from '../../src/lib/quick-translation.ts';
import {createLearningItem} from '../../src/lib/create-learning-item.ts';
test('short selected phrases preserve casing, apostrophes and Chinese without accepting whole articles or markup',()=>{
 for(const text of ['take stock of','hors d’oeuvre','London','NASA','iPhone','学习中文','mal à l’aise','dar cuenta'])assert.equal(selectionQuery(text),text);
 assert.equal(selectionQuery('  “caught off guard.”  '),'caught off guard');assert.equal(selectionQuery('<script>'),'');assert.equal(selectionQuery('a'.repeat(121)),'');assert.equal(selectionQuery('a '.repeat(17)),'');assert.equal(selectionQuery('https://example.com'),'');
});
test('language-aware caret lookup respects French accents, Chinese segments and word boundaries',()=>{
 assert.equal(wordAt('We learn English.',4,'en'),'learn');assert.equal(wordAt('学习中文表达',2,'zh-CN'),'中文');assert.equal(wordAt('Il faut réfléchir.',10,'fr'),'réfléchir');assert.equal(wordAt('Estoy incómodo.',8,'es'),'incómodo');
 assert.equal(selectionLanguage('zh-Hans','en'),'zh-CN');assert.equal(selectionLanguage('fr-FR','en'),'fr');assert.equal(selectionLanguage(undefined,'es'),'es');
 const context=selectionContext('a'.repeat(600)+' selected phrase '+'b'.repeat(600),'selected phrase');assert(context.includes('selected phrase'));assert(context.length<=500);
});
test('shared Library insert keeps scheduling/Collection identity and recovers the same retry only',async()=>{
 const calls=[],entry={word:'take stock of',meaning:'审视',example:'',collection_id:'collection',due_at:'2026-12-08T00:00:00Z',interval_days:0},owner='owner',id='stable-id';let previous={...entry,id,user_id:owner};
 const client={from(table){assert.equal(table,'words');return{insert(row){calls.push(row);return{select(){return{single:async()=>({data:null,error:{code:'23505'}})}}}},select(){return{eq(column,value){assert(['id','user_id'].includes(column));assert([id,owner].includes(value));return this;},maybeSingle:async()=>({data:previous})}}}}};
 const result=await createLearningItem(client,owner,entry,id);assert.equal(result.error,null);assert.deepEqual(calls[0],{...entry,id,user_id:owner});
 previous={...previous,collection_id:'another'};assert.equal((await createLearningItem(client,owner,entry,id)).error.code,'23505');
});

const ts=await import('typescript'),fs=await import('node:fs/promises');
const quality=new URL('../../src/lib/learning-quality.ts',import.meta.url).href;
const sense=new URL('../../src/lib/dictionary-sense.ts',import.meta.url).href;
const helpers=new URL('../../src/lib/quick-translation.ts',import.meta.url).href;
let provider=ts.default.transpileModule(await fs.readFile(new URL('../../src/lib/quick-translation-provider.ts',import.meta.url),'utf8'),{compilerOptions:{target:ts.default.ScriptTarget.ES2022,module:ts.default.ModuleKind.ESNext}}).outputText;
const stub='data:text/javascript,'+encodeURIComponent('export async function bilingualLookup(){return globalThis.__notedQuickReference;} export async function collectionLookup(query,target,explanation,source){globalThis.__notedQuickArgs={query,target,explanation,source};return [{english:query,meaning:"你好",source:"translation"}];}');
for(const [from,to] of Object.entries({'./collection-lookup':stub,'./bilingual':stub,'./dictionary-sense':sense,'./quick-translation':helpers,'./learning-quality':quality}))provider=provider.replaceAll("'"+from+"'",JSON.stringify(to));
const {quickLookup}=await import('data:text/javascript;base64,'+Buffer.from(provider).toString('base64'));
test('contextual dictionary selection uses meaning evidence, never spelling alone',async()=>{
 globalThis.__notedQuickReference={items:[{english:'bank',meaning:'银行；河岸',source:'dictionary'}],reference:{chinese:['n. 银行','n. 河岸'],english:[{partOfSpeech:'noun',definition:'An institution or a river edge.'}]}};
 const base={query:'bank',source:'en',target:'en',explanation:'zh-CN'};
 try{assert.equal((await quickLookup({...base,context:'They sat beside the river.'})).meaning,'河岸');assert.equal((await quickLookup({...base,context:'The bank approved the loan.'})).meaning,'银行');assert.equal((await quickLookup({...base,context:'That is the bank.'})).fullMeaning,'银行；河岸');}finally{delete globalThis.__notedQuickReference;}
});
test('non-English lookup passes the whole phrase and explicit Collection languages to the existing provider',async()=>{
 const input={query:'mal à l’aise',context:'Je me sens mal à l’aise.',source:'fr',target:'fr',explanation:'zh-CN'};const result=await quickLookup(input);assert.equal(result.word,input.query);assert.deepEqual(globalThis.__notedQuickArgs,{query:input.query,target:'fr',explanation:'zh-CN',source:'fr'});delete globalThis.__notedQuickArgs;
});
