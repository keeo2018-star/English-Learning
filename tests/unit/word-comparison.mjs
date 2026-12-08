import test from 'node:test';
import assert from 'node:assert/strict';
import {comparisonTerms,parseComparison,legacyComparison} from '../../src/lib/word-comparison.ts';
const input={word:'awkward',target:'en',explanation:'zh-CN',meaning:'尴尬，不自在',level:'B1',partOfSpeech:'adjective',terms:['awkward','embarrassed']};
const result={compared_terms:[{term:'embarrassed',meaning:'感到窘迫',tone:'中性',when_to_use:'因自己的行为感到尴尬',example:'I felt embarrassed.'},{term:'awkward',meaning:'令人不自在',example:'It was awkward.'}],key_difference:'awkward 侧重场面，embarrassed 侧重个人感受。'};
test('structured comparison validates exact requested set and restores input casing/order',()=>{
 assert.deepEqual(parseComparison(result,input).compared_terms.map(t=>t.term),input.terms);
 assert.throws(()=>parseComparison({...result,compared_terms:[...result.compared_terms,{term:'uncomfortable',meaning:'不舒服'}]},input),/requested/);
 assert.throws(()=>parseComparison({...result,compared_terms:[result.compared_terms[0],{term:'clumsy',meaning:'笨拙'}]},input),/unrelated/);
 assert.throws(()=>parseComparison({...result,compared_terms:[result.compared_terms[0],result.compared_terms[0]]},input),/duplicate/);
 assert.throws(()=>parseComparison({...result,key_difference:''},input),/key difference/);
 const proper={...input,word:'iPhone',terms:['iPhone','NASA']};
 assert.deepEqual(parseComparison({...result,compared_terms:[{term:'IPHONE',meaning:'手机'},{term:'nasa',meaning:'航天机构'}]},proper).compared_terms.map(t=>t.term),proper.terms);
});
test('rejects malformed term lists, markup, scripts and unrelated examples',()=>{
 for(const terms of [[],['awkward'],['awkward',' Awkward '],['awkward','<script>'],['NASA','London'],['awkward','尴尬']])assert.throws(()=>comparisonTerms(terms,input.word,input.target));
 assert.throws(()=>parseComparison({...result,compared_terms:[{term:'awkward',meaning:'<script>'},result.compared_terms[0]]},input));
 const parsed=parseComparison({...result,compared_terms:[{term:'awkward',meaning:'令人不自在',example:'An unrelated sentence.'},result.compared_terms[0]]},input);
 assert.equal(parsed.compared_terms[0].example,undefined);
 assert.throws(()=>parseComparison({...result,key_difference:'English only'},input));
});
test('one schema accepts French, Spanish and Chinese terms with optional fields absent',()=>{
 for(const [target,word,other] of [['fr','gêné','mal à l’aise'],['es','incómodo','avergonzado'],['zh-CN','尴尬','窘迫']]){
  const request={...input,target,word,terms:[word,other],explanation:'en'};
  const parsed=parseComparison({compared_terms:request.terms.map(term=>({term,meaning:'Social unease.'})),key_difference:'One refers to the situation, the other to the reaction.'},request);
  assert.equal(parsed.compared_terms.length,2);assert.equal(parsed.compared_terms[0].tone,undefined);
 }
});
test('legacy cache is read without mutation, repeated gloss or invented summary',()=>{
 const notes={word:'awkward',target:'en',explanationLanguage:'zh-CN',comparisons:[{expression:'embarrassed',explanation:'尴尬时侧重个人的感受。',coreMeaning:'窘迫',register:'中性',example:'I felt embarrassed.'}],collocations:[],contexts:[],usage:''},before=JSON.stringify(notes);
 const parsed=legacyComparison(notes,input);assert.equal(JSON.stringify(notes),before);
 assert.equal(parsed.key_difference,undefined);assert.equal(parsed.legacy,true);assert.equal(parsed.compared_terms[1].meaning,'窘迫');assert.equal(parsed.compared_terms[1].legacyNote,'尴尬时侧重个人的感受。');
 assert.equal(legacyComparison(null,input),null);
});

test('known sense conflict is rejected instead of presenting a historical meaning for fruit',()=>{
 const input={word:'satsuma',target:'en',explanation:'en',meaning:'A citrus fruit',level:'B1',partOfSpeech:'noun',terms:['satsuma','mandarin']};
 assert.throws(()=>parseComparison({compared_terms:[{term:'satsuma',meaning:'A historical clan.'},{term:'mandarin',meaning:'A citrus fruit.'}],key_difference:'The main distinction is size.'},input),/conflicting sense/);
});

test('example matching respects complete Latin terms instead of matching embedded spelling',()=>{
 const input={word:'cat',target:'en',explanation:'en',meaning:'An animal',level:'A1',partOfSpeech:'noun',terms:['cat','dog']};
 const parsed=parseComparison({compared_terms:[{term:'cat',meaning:'An animal',example:'An educational book.'},{term:'dog',meaning:'An animal',example:'The dog slept.'}],key_difference:'They are different animals.'},input);
 assert.equal(parsed.compared_terms[0].example,undefined);assert.equal(parsed.compared_terms[1].example,'The dog slept.');
});
