import test from 'node:test';import assert from 'node:assert/strict';
import {targetText,inputLanguage,parseCollections,japaneseReady} from '../../src/lib/collections.ts';
import {parseJapaneseReading,kanaRomaji} from '../../src/lib/japanese.ts';
import {parseJapaneseEntry,parseJotobaEntry,japaneseEntry} from '../../src/lib/japanese-dictionary.ts';
import {collectionLookup} from '../../src/lib/collection-lookup.ts';
import {parseTranslation} from '../../src/lib/translation-candidates.ts';
import {parseConnections} from '../../src/lib/vocabulary-connections.ts';
import {parseComparison} from '../../src/lib/word-comparison.ts';
import {parseEnrichment} from '../../src/lib/dictionary-enrichment.ts';
import {parseExplore,exploreRequest} from '../../src/lib/explore.ts';
import {highlightParts} from '../../src/lib/highlight.ts';
const reading={text:'学校',kana:'がっこう',source:'jisho'},entry={data:[{japanese:[{word:'学校',reading:'がっこう'}],senses:[{english_definitions:['school'],parts_of_speech:['Noun']}]}]};
const reply=text=>Response.json({responseStatus:200,responseData:{translatedText:text}});
test('Japanese scripts and IME output remain language-aware and activation requires a server capability',()=>{
 for(const text of ['学校','ありがとう','コーヒー','明日、学校に行きます。'])assert.equal(targetText(text,'ja-JP'),true);
 assert.equal(targetText('hello','ja-JP'),false);assert.equal(inputLanguage('コーヒー','ja-JP'),'ja-JP');assert.equal(inputLanguage('吃饭','ja-JP'),'zh-CN');
 const c={id:'j',user_id:'a',target_language:'ja-JP',explanation_language:'zh-CN',proficiency_level:'N5',preferences:{},display_order:0,created_at:'2026-01-01'};
 assert.equal(parseCollections({collections:[c]},'a').length,0);assert.equal(parseCollections({collections:[c],japanese_ready:true},'a').length,1);
 assert.equal(japaneseReady({version:1,multilingual_enabled:true,learning_ready:true,japanese_ready:true}),true);assert.equal(japaneseReady({japanese_ready:true}),false);
});
test('furigana requires exact form, kana and known source; romaji is a deterministic optional view',()=>{
 assert.deepEqual(parseJapaneseEntry(entry,'学校').reading,reading);assert.equal(parseJapaneseEntry(entry,'学'),undefined);assert.equal(parseJapaneseEntry({data:[{japanese:[{word:'生',reading:'せい'}]},{japanese:[{word:'生',reading:'なま'}]}]},'生').reading,undefined);assert.equal(parseJapaneseReading({...reading,text:'生徒'},'学校'),undefined);assert.equal(parseJapaneseReading({...reading,kana:'gakkou'},'学校'),undefined);assert.equal(parseJapaneseReading({...reading,source:'ai'},'学校'),undefined);
 assert.equal(kanaRomaji('がっこう'),'gakkou');assert.equal(kanaRomaji('コーヒー'),'koohii');assert.equal(kanaRomaji('しんよう'),"shin'you");assert.equal(kanaRomaji('学校'),'');
});
test('Japanese lookup resolves exact kanji and Chinese translations without wrong-language titles or duplicate requests',async()=>{
 const calls=[];const fetcher=async url=>{const u=new URL(url);calls.push(u.href);if(u.hostname==='jisho.org')return Response.json(entry);assert.equal(u.searchParams.get('langpair'),'ja|zh-CN');return reply('学校');};
 const [a,b]=await Promise.all([collectionLookup('学校','ja-JP','zh-CN','auto',fetcher),collectionLookup('学校','ja-JP','zh-CN','auto',fetcher)]);assert.equal(a[0].english,'学校');assert.equal(a[0].meaning,'学校');assert.deepEqual(a[0].reading,reading);assert.deepEqual(a,b);assert.equal(calls.length,2);
 const translated=await collectionLookup('日语吃饭测试','ja-JP','zh-CN','zh-CN',async url=>new URL(url).hostname==='jisho.org'?Response.json({data:[]}):reply('食事をする'));assert.equal(translated[0].english,'食事をする');assert.equal(translated[0].meaning,'日语吃饭测试');
 await assert.rejects(collectionLookup('失败的日语翻译','ja-JP','zh-CN','zh-CN',async()=>reply('only Latin')),/No usable/);
 const chinese=await collectionLookup('おはよう','zh-CN','en','ja-JP',async url=>reply(new URL(url).searchParams.get('langpair')==='ja|zh-CN'?'早上好':'good morning'));assert.equal(chinese[0].english,'早上好');
});
test('Japanese AI validators retain sense, language, grammatical distinctions and complete examples',()=>{
 const input={word:'確認',target:'ja-JP',explanation:'zh-CN',meaning:'确认',level:'N3',partOfSpeech:'noun',selectedSense:'确认',example:'内容を確認する。'};
 assert.equal(parseTranslation({candidates:[{expression:'確認',meaning:'确认',example:'内容を確認する。',exampleTranslation:'确认内容。',highlight:'確認'}]},{query:'確認',source:'ja-JP',target:'ja-JP',explanation:'zh-CN',context:'',level:'N3'}).candidates[0].english,'確認');
 const connections=parseConnections({word:'確認',target:'ja-JP',explanationLanguage:'zh-CN',selected_sense:'确认',candidates:[{term:'点検',short_meaning:'检查',reason:'偏重检查设备或具体项目',relation:'related',comparable:true,item_type:'word',example:'設備を点検する。'}]},input);assert.equal(connections.candidates[0].example,'設備を点検する。');
 const comparison=parseComparison({compared_terms:[{term:'確認',short_meaning:'确认',contrast_example:'内容を確認する。'},{term:'点検',short_meaning:'检查',contrast_example:'設備を点検する。'}],key_difference:'確認侧重核实，点検侧重逐项检查。'},{...input,terms:['確認','点検']});assert.equal(comparison.compared_terms.length,2);
 const notes=parseEnrichment({word:'確認',target:'ja-JP',explanationLanguage:'zh-CN',usage:'使用名词加する表示确认。',usageExample:'内容を確認する。',usageExampleTranslation:'确认内容。',collocations:[{expression:'安全確認',explanation:'安全确认'}]},input);assert.equal(notes.collocations.length,1);assert.equal(notes.usageExample,'内容を確認する。');
 assert.ok(highlightParts('内容を確認する。','確認',{language:'ja-JP'}).some(p=>p.highlighted));
});

test('Japanese Explore keeps JLPT guidance and validates target and explanation languages',()=>{
 const input=exploreRequest({topic:'日语日常会话',followups:[],exclude:[]},{target_language:'ja-JP',explanation_language:'zh-CN',proficiency_level:'N4'});assert.equal(input.level,'N4');
 const row={term:'念のため',learning_language:'ja-JP',content_type:'expression',short_meaning:'以防万一',semantic_category:'实用表达',example:'念のため、もう一度確認します。',example_translation:'以防万一，我再确认一次。'};
 const result=parseExplore({learning_language:'ja-JP',explanation_language:'zh-CN',items:[row],directions:['更礼貌的表达']},input);assert.equal(result.items[0].example,row.example);assert.equal(result.directions.length,1);
 assert.throws(()=>parseExplore({learning_language:'en',explanation_language:'zh-CN',items:[row],directions:[]},input),/does not match/);
});

test('Japanese readings fall back to documented exact Jotoba records, never partial matches or invented annotations',async()=>{
 const words=[{reading:{kanji:'図書館',kana:'としょかん'},senses:[{glosses:['library'],pos:[{Noun:'Normal'}],language:'English'}]},{reading:{kanji:'図書',kana:'としょ'},senses:[]}];
 const parsed=parseJotobaEntry({words},'図書館');assert.equal(parsed.reading.kana,'としょかん');assert.equal(parseJotobaEntry({words},'図'),undefined);
 const calls=[];const result=await japaneseEntry('図書館',async(url,init)=>{calls.push(url);if(String(url).includes('jisho'))return new Response(null,{status:403});assert.equal(JSON.parse(init.body).query,'図書館');return Response.json({words});});assert.equal(result.reading.source,'jotoba');assert.equal(result.providerNote,'jisho_http_403');assert.equal(calls.length,2);
 const curated=await japaneseEntry('本末転倒',async()=>new Response(null,{status:503}));assert.equal(curated.reading.source,'noted-curated');assert.deepEqual(curated.definitions,[]);
});
