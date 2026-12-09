import test from 'node:test';
import assert from 'node:assert/strict';
import { highlightParts } from '../../src/lib/highlight.ts';
const marked = (text, word) => highlightParts(text, word).filter(part => part.highlighted).map(part => part.text);
test('exact, case insensitive whole words only', () => {
  assert.deepEqual(marked('Satiate, satiate! Insatiate satiated xsatiate satiate2 satiate_name.', 'satiate'), ['Satiate', 'satiate']);
});
test('phrases are highlighted completely while preserving original whitespace', () => {
  const text = 'I was CAUGHT  off guard; caught off guards is different.';
  const parts = highlightParts(text, 'caught off guard');
  assert.deepEqual(parts.filter(part => part.highlighted).map(part => part.text), ['CAUGHT  off guard']);
  assert.equal(parts.map(part => part.text).join(''), text);
});
test('punctuation is escaped and Unicode boundaries do not match unrelated text', () => {
  assert.deepEqual(marked('C++ works. XC++ does not.', 'C++'), ['C++']);
  assert.deepEqual(marked('café décafé caféine café', 'café'), ['café', 'café']);
  assert.deepEqual(marked('<script>satiate</script>', 'satiate'), ['satiate']);
  assert.deepEqual(marked('Anything', ''), []);
});
test('opt-in visual inflections preserve exact validation and safe source text',()=>{
 const text='Crumpled papers, crumpling paper and crumples; statistical statistic statistics.';
 const hits=(target,language='en')=>highlightParts(text,target,{inflect:true,language}).filter(x=>x.highlighted).map(x=>x.text);
 assert.deepEqual(hits('crumple'),['Crumpled','crumpling','crumples']);
 assert.deepEqual(hits('statistic'),['statistic','statistics']);
 assert.deepEqual(highlightParts('ran running runaway','run',{inflect:true}).filter(x=>x.highlighted).map(x=>x.text),['ran','running']);
 for(const [sentence,term,language] of [['Les cafés.','café','fr'],['Las luces.','luz','es'],['你好，世界。','世界','zh-CN']])assert.ok(highlightParts(sentence,term,{inflect:true,language}).some(x=>x.highlighted));
 const hostile='<img src=x onerror=alert(1)> crumples';assert.equal(highlightParts(hostile,'crumple',{inflect:true}).map(x=>x.text).join(''),hostile);
});
test('multiword verb inflections and apostrophes preserve boundaries and punctuation',()=>{
 const text="She took stock of events; takes stock of things; take stock ofmarket is different. I wouldn’t put it that way.";
 assert.deepEqual(highlightParts(text,'take stock of',{inflect:true}).filter(x=>x.highlighted).map(x=>x.text),['took stock of','takes stock of']);
 assert.deepEqual(highlightParts(text,"I wouldn't put it that way.",{inflect:true}).filter(x=>x.highlighted).map(x=>x.text),['I wouldn’t put it that way.']);
});
