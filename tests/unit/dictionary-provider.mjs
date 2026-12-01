import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeDictionaryResponse, lookupDictionary, validateDictionaryWord} from '../../src/lib/dictionary.ts';
const raw={found:true,entry:{word:'meticulous',phonetics:{uk:{text:'məˈtɪkjələs',audio:'/api/v1/dictionary/audio?accent=uk&word=meticulous'},us:{audio:'javascript:bad'}},definitions:[{meaning:'一丝不苟'}],english_definitions:[{part_of_speech:'adj.',definition:'Very careful'}],examples:[{source:'Meticulous work.',translation:'细致的工作。'}],synonyms:[{words:['careful','careful']}],raw_unwanted:'secret'}};
test('normalizes UAPI and safely resolves pronunciation without raw data',()=>{const r=normalizeDictionaryResponse(raw);assert.equal(r.phonetics[0].audio,'https://uapis.cn/api/v1/dictionary/audio?accent=uk&word=meticulous');assert.equal(r.phonetics.length,1);assert.deepEqual(r.chinese,['一丝不苟']);assert.equal(r.english[0].partOfSpeech,'adj.');assert.equal(r.examples[0].translation,'细致的工作。');assert.deepEqual(r.synonyms,['careful']);assert.equal('raw_unwanted' in r,false);});
test('missing fields and bounded sections',()=>{assert.deepEqual(normalizeDictionaryResponse({found:true,entry:{word:'test'}}).chinese,[]);assert.equal(normalizeDictionaryResponse({found:true,entry:{word:'test',definitions:Array(50).fill({meaning:'x'})}}).chinese.length,6);});
test('validation rejects empty and unsafe words without fetching',async()=>{for(const w of ['', '../a','https://bad','a'.repeat(121)]) assert.throws(()=>validateDictionaryWord(w),{status:400});let called=false;await assert.rejects(lookupDictionary('../bad',async()=>{called=true;}));assert.equal(called,false);});
test('fixed UAPI host and encoded query',async()=>{let address;await lookupDictionary(' ICE  CREAM ',async u=>{address=u;return Response.json({...raw,entry:{...raw.entry,word:'ice cream'}});});assert.equal(address,'https://uapis.cn/api/v1/dictionary/lookup?word=ice+cream');});
test('not found and upstream failures',async()=>{await assert.rejects(lookupDictionary('a',async()=>new Response('{}',{status:404})),{status:404});assert.throws(()=>normalizeDictionaryResponse({found:false}),{status:404});assert.throws(()=>normalizeDictionaryResponse({code:'WORD_NOT_FOUND'}),{status:404});for(const response of [new Response('{}',{status:503}),new Response('bad'),Response.json({})])await assert.rejects(lookupDictionary('a',async()=>response),{status:502});await assert.rejects(lookupDictionary('a',async()=>{throw new Error('timeout');}),{status:502});});

test('repairs a provider-joined determiner and ordinal without rewriting valid words',()=>{
 const result=normalizeDictionaryResponse({found:true,entry:{word:'question',examples:[
  {source:'Thelast question was hard.'},{source:'Therefore the question was hard.'},{source:'Celui-ci est difficile.'},
 ]}});
 assert.deepEqual(result.examples.map(example=>example.source),[
  'The last question was hard.','Therefore the question was hard.','Celui-ci est difficile.',
 ]);
});
