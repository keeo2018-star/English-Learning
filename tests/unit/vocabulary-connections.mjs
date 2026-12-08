import test from 'node:test';
import assert from 'node:assert/strict';
import {parseConnections} from '../../src/lib/vocabulary-connections.ts';
import {parseComparison} from '../../src/lib/word-comparison.ts';
const input={word:'dispute',target:'en',explanation:'zh-CN',meaning:'争议',selectedSense:'争议',partOfSpeech:'noun',level:'B1',example:'The dispute lasted for years.'};
const raw={word:'dispute',target:'en',explanationLanguage:'zh-CN',selected_sense:'争议',candidates:[{term:'disagreement',short_meaning:'意见分歧',reason:'表达不同意见，通常语气较缓和。',relation:'similar',comparable:true,item_type:'word'},{term:'agreement',short_meaning:'一致意见',reason:'表示双方已达成共识，与争议相反。',relation:'contrast',comparable:true,item_type:'word'}]};
test('meaning-aware recommendations do not require identical Chinese substrings',()=>{
 const result=parseConnections(raw,input);assert.equal(result.candidates.length,2);assert.equal(result.candidates[0].short_meaning,'意见分歧');assert.equal(result.candidates[1].relation,'contrast');
 assert.equal(result.candidates[0].comparable,true);assert.equal(JSON.stringify(raw),JSON.stringify({...raw}));
});
test('candidate identity, selected sense, language, duplicate and unsafe output are bounded',()=>{
 for(const change of [{word:'argument'},{target:'fr'},{explanationLanguage:'en'},{selected_sense:'河岸'}])assert.throws(()=>parseConnections({...raw,...change},input));
 const valid=raw.candidates[0],parsed=parseConnections({...raw,candidates:[valid,{...valid,term:'DISAGREEMENT'},{...valid,term:'dispute'},{...valid,term:'<script>'},{...valid,term:'意见'},{...valid,term:'conflict',relation:'spelling'},{...valid,term:'argument',reason:''}]},input);
 assert.equal(parsed.candidates.length,1);
 assert.throws(()=>parseConnections({...raw,candidates:[{...valid,short_meaning:'English only'}]},input));
 assert.equal(parseConnections({...raw,candidates:[]},input).candidates.length,0);
});
test('all learning locales accept correct scripts and preserve proper casing',()=>{
 for(const [target,word,term] of [['fr','prendre du recul','réfléchir'],['es','tomar distancia','reflexionar'],['zh-CN','争议','分歧'],['en','London','Paris']]){
  const i={...input,target,word,explanation:'en',meaning:'The selected meaning',selectedSense:'The selected meaning'};
  const result=parseConnections({word,target,explanationLanguage:'en',selected_sense:i.selectedSense,candidates:[{term,short_meaning:'A related meaning',reason:'Useful for the same learning context.',relation:'related',comparable:false,item_type:'word'}]},i);
  assert.equal(result.candidates[0].term,term);
 }
});
test('known sense conflicts and unrelated example sentences are filtered',()=>{
 const i={...input,word:'satsuma',meaning:'A citrus fruit',selectedSense:'A citrus fruit',explanation:'en'};
 const r={word:i.word,target:'en',explanationLanguage:'en',selected_sense:i.selectedSense,candidates:[{term:'mandarin',short_meaning:'A citrus fruit',reason:'Another citrus fruit.',relation:'similar',comparable:true,example:'A political speech.'},{term:'clan',short_meaning:'A historical family',reason:'A historical clan.',relation:'related',comparable:false}]};
 const parsed=parseConnections(r,i);assert.equal(parsed.candidates.length,1);assert.equal(parsed.candidates[0].example,undefined);
});
test('new comparison field names normalize without invalidating old cached schemas',()=>{
 const i={...input,terms:['dispute','disagreement']};
 const parsed=parseComparison({compared_terms:[{term:'dispute',short_meaning:'争议',tone_or_register:'中性',when_to_use:'正式讨论分歧时',contrast_example:'The dispute continued.'},{term:'disagreement',short_meaning:'意见分歧'}],key_difference:'dispute 通常比 disagreement 更正式或更持续。'},i);
 assert.equal(parsed.compared_terms[0].meaning,'争议');assert.equal(parsed.compared_terms[0].short_meaning,'争议');assert.equal(parsed.compared_terms[0].tone_or_register,'中性');assert.equal(parsed.compared_terms[0].tone,'中性');assert.equal(parsed.compared_terms[0].example,'The dispute continued.');
});
