import test from 'node:test';import assert from 'node:assert/strict';
import {frenchHeadword,frenchMetadataUrl,frenchRecordingMetadata,frenchRecording,frenchSpeechSource} from '../../src/lib/french-pronunciation.ts';
import {frenchNumber,numberMeaning} from '../../src/lib/french-numbers.ts';
import {completeExploreSet} from '../../src/lib/explore-reference.ts';
import {parseExplore,exploreRequest} from '../../src/lib/explore.ts';
import {vocabularyDetails} from '../../src/lib/vocabulary-details.ts';
const input={topic:'French numbers 1–100',followups:[],exclude:[],target:'fr',explanation:'zh-CN',level:'A1'};
test('French native audio metadata preserves accents and apostrophes, rejects unrelated headwords and arbitrary URLs',()=>{
 assert.equal(frenchHeadword('aujourd’hui'),"aujourd'hui");assert.equal(frenchHeadword('s’il vous plaît'),"s'il vous plaît");assert.equal(frenchHeadword('../trois'),undefined);assert.equal(frenchHeadword('三个'),undefined);
 assert.equal(frenchMetadataUrl('trois'),'https://kaikki.org/dictionary/French/meaning/t/tr/trois.jsonl');
 const source='https://upload.wikimedia.org/wikipedia/commons/transcoded/c/cc/Fr-Trois-fr-Paris.ogg/Fr-Trois-fr-Paris.ogg.mp3';
 const row={word:'trois',lang_code:'fr',sounds:[{mp3_url:'https://evil.example/audio.mp3'},{mp3_url:source,tags:['France']}]};
 assert.equal(frenchRecordingMetadata(JSON.stringify(row),'trois'),source);assert.equal(frenchRecordingMetadata(JSON.stringify(row),'troisième'),undefined);assert.equal(frenchRecordingMetadata(JSON.stringify({...row,lang_code:'en'}),'trois'),undefined);
 for(const u of ['https://upload.wikimedia.org.evil.test/a.mp3','http://upload.wikimedia.org/a.mp3','https://upload.wikimedia.org/wikipedia/commons/c/cc/file.mp3?redirect=https://evil.test','https://upload.wikimedia.org@evil.test/file.mp3'])assert.equal(frenchRecordingMetadata(JSON.stringify({...row,sounds:[{mp3_url:u}]}),'trois'),undefined);
});
test('French 1–100 is a complete ordered deterministic reference, including irregular tens and accents',()=>{
 const values={1:'un',16:'seize',17:'dix-sept',21:'vingt et un',61:'soixante et un',70:'soixante-dix',71:'soixante et onze',79:'soixante-dix-neuf',80:'quatre-vingts',81:'quatre-vingt-un',90:'quatre-vingt-dix',91:'quatre-vingt-onze',99:'quatre-vingt-dix-neuf',100:'cent'};
 for(const [n,text] of Object.entries(values))assert.equal(frenchNumber(+n),text);
 const r=completeExploreSet(input);assert.equal(r.items.length,100);assert.equal(new Set(r.items.map(x=>x.term)).size,100);assert.deepEqual(r.complete_set.expected,100);assert.equal(r.items[99].short_meaning,'100 · 一百');assert.equal(r.items[20].short_meaning,'21 · 二十一');assert.equal(numberMeaning(81,'en'),'eighty-one');assert.equal(r.items[0].term,'un');assert.equal(r.items[99].term,'cent');
 assert.equal(parseExplore({},input).items.length,100);assert.equal(completeExploreSet({...input,topic:'Days of the week'}).items.length,7);assert.equal(completeExploreSet({...input,topic:'Months of the year'}).items.length,12);assert.equal(completeExploreSet({...input,topic:'French numbers used in conversations'}),undefined);
 assert.equal(exploreRequest({topic:'French numbers',followups:['Prices'],exclude:r.items.map(x=>x.term)},{target_language:'fr',explanation_language:'zh-CN',proficiency_level:'A1'}).exclude.length,100);
 assert.equal(vocabularyDetails({reference:'french-numbers-1-100',source:'reference'},'','fr').reference,'french-numbers-1-100');
 assert.throws(()=>frenchNumber(0));assert.throws(()=>frenchNumber(101));
});

test('French metadata requests are bounded, deduplicated and negatively cached without affecting other headwords',async()=>{
 let calls=0;const source='https://upload.wikimedia.org/wikipedia/commons/transcoded/c/cc/Fr-nuance.ogg/Fr-nuance.ogg.mp3';
 const provider=async(url,options)=>{calls++;assert.match(url,/nuance\.jsonl$/);assert.equal(options.redirect,'error');assert(options.signal instanceof AbortSignal);return new Response(JSON.stringify({word:'nuance',lang_code:'fr',sounds:[{mp3_url:source}]}));};
 assert.deepEqual(await Promise.all([frenchRecording('nuance',provider),frenchRecording('nuance',provider)]),[source,source]);assert.equal(calls,1);assert.equal(await frenchRecording('nuance',provider),source);assert.equal(calls,1);
 let failed=0;const unavailable=async()=>{failed++;return new Response('',{status:503});};assert.equal(await frenchRecording('introuvable',unavailable),undefined);assert.equal(await frenchRecording('introuvable',unavailable),undefined);assert.equal(failed,1);
 assert.equal(await frenchRecording('immense',async()=>new Response('x'.repeat(256*1024+1))),undefined);
});

test('French online speech fallback is fixed to French, bounded and never accepts a provider URL',()=>{
 for(const text of ['trois','aujourd’hui','beaucoup','je voudrais','s’il vous plaît','Je voudrais trois cafés, s’il vous plaît.']){const u=new URL(frenchSpeechSource(text));assert.equal(u.origin,'https://dict.youdao.com');assert.equal(u.searchParams.get('le'),'fr');assert.equal(u.searchParams.get('audio'),text.replaceAll('’',"'"));}
 for(const text of ['https://evil.test','三个','a'.repeat(121),'hello<script>'])assert.equal(frenchSpeechSource(text),undefined);
});

test('pronunciation proxy prefers native French and falls back only to fixed French speech, with bounded errors',async()=>{
 const fs=await import('node:fs/promises'),ts=await import('typescript');
 const helper=new URL('../../src/lib/french-pronunciation.ts',import.meta.url).href;
 const stub='data:text/javascript,'+encodeURIComponent(`import {frenchHeadword,frenchSpeechSource} from ${JSON.stringify(helper)}; export {frenchSpeechSource};export async function frenchRecording(word){return frenchHeadword(word)?'https://upload.wikimedia.org/wikipedia/commons/transcoded/c/cc/Fr-Trois.ogg/Fr-Trois.ogg.mp3':undefined;}`);
 let source=ts.transpileModule(await fs.readFile(new URL('../../src/app/api/pronunciation/route.ts',import.meta.url),'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText;
 source=source.replaceAll("'@/lib/french-pronunciation'",JSON.stringify(stub)).replaceAll("'@/lib/audio-source'",JSON.stringify(new URL('../../src/lib/audio-source.ts',import.meta.url).href)).replace('fetcher = fetch','fetcher = globalThis.__frenchProxyFetch');
 const {GET}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
 let calls=[],native=true,fail=false;
 globalThis.__frenchProxyFetch=async(url,options)=>{calls.push(url);assert.equal(options.redirect,'error');assert(options.signal instanceof AbortSignal);if(fail||(!native&&new URL(url).hostname==='upload.wikimedia.org'))return new Response('',{status:503});return new Response(new Uint8Array([82,73,70,70]),{headers:{'Content-Type':'audio/wav'}});};
 try{
  let response=await GET(new Request('https://noted.test/api/pronunciation?language=fr&word=trois'));assert.equal(response.status,200);assert.match(response.headers.get('X-Noted-Audio-Source'),/Wikimedia/);assert.equal(calls.length,1);
  calls=[];native=false;response=await GET(new Request('https://noted.test/api/pronunciation?language=fr&word=trois&source=https://evil.test'));assert.equal(response.status,200);assert.equal(response.headers.get('X-Noted-Audio-Source'),'Youdao French TTS');assert.equal(calls.length,2);assert.equal(new URL(calls[1]).searchParams.get('le'),'fr');assert(!calls.some(x=>x.includes('evil.test')));
  calls=[];fail=true;assert.equal((await GET(new Request('https://noted.test/api/pronunciation?language=fr&word=trois'))).status,502);assert.equal(calls.length,2);
  calls=[];assert.equal((await GET(new Request('https://noted.test/api/pronunciation?source=https://evil.test'))).status,400);assert.equal(calls.length,0);
 }finally{delete globalThis.__frenchProxyFetch;}
});
