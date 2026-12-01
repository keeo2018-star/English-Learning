import test from 'node:test';
import assert from 'node:assert/strict';
import { parseEnrichment } from '../../src/lib/dictionary-enrichment.ts';
import { pronunciationSense, referenceSense } from '../../src/lib/dictionary-sense.ts';

test('Console, object and present never use spelling-only pronunciation for a selected sense', () => {
  for (const word of ['console','object','present']) {
    assert.notEqual(pronunciationSense(word,'noun').ipa[0],pronunciationSense(word,'verb').ipa[0]);
    assert.equal(pronunciationSense(word).ipa,undefined);
  }
  assert.equal(referenceSense(null,'console','v. 安慰'), 'verb');
  const reference={chinese:['n. 游戏主机','v. 安慰；慰藉'],english:[{partOfSpeech:'noun',definition:'a games console'}]};
  assert.equal(referenceSense(reference,'console','安慰'), 'verb');
  assert.equal(referenceSense(reference,'console','unknown sense'),undefined);
});
test('Multi-sense enrichment orders matching senses first, keeps alternatives and reads legacy entries', () => {
  const input={ word:'console',target:'en',explanation:'zh-CN',meaning:'安慰',partOfSpeech:'noun',level:'A1' };
  const base={ word:'console',target:'en',explanationLanguage:'zh-CN',usage:'可以使用反身代词。',aiMeaning:'安慰他人。' };
  const parsed=parseEnrichment({...base,usageExample:'The new console is fast.',
    collocations:[{expression:'games console',explanation:'电子游戏设备。'}],senses:[
    {partOfSpeech:'noun',meaning:'游戏主机',context:'用于指运行电子游戏的硬件。'},
    {partOfSpeech:'verb',meaning:'安慰',context:'常用于他人经历悲伤或失落时。'},
    {partOfSpeech:'invented',meaning:'其他意义',context:'无效词性。'},
    {partOfSpeech:'verb',meaning:'安慰',context:'重复意义。'},
  ]},input);
  assert.deepEqual(parsed.senses.map(s=>[s.partOfSpeech,s.meaning]),[['verb','安慰'],['noun','游戏主机']]);
  assert.equal(parsed.usage,'');
  assert.deepEqual(parsed.collocations,[]);
  assert.equal(parsed.usageExample,undefined);
  assert.equal(parseEnrichment(base,input).aiMeaning,'安慰他人。');
});

test('Primary dictionary suggestions distinguish common headword grammar from derivative aliases',async()=>{
 const {primaryDictionaryMeaning,referenceAdvisories}=await import('../../src/lib/dictionary-sense.ts');
 const reference={word:'statistic',phonetics:[],chinese:['adj. 统计的，统计学的（同 statistical）','n. 统计数字；统计数据'],english:[{partOfSpeech:'n.',definition:'A datum represented numerically.'}],examples:[],synonyms:[]};
 assert.equal(primaryDictionaryMeaning(reference),'n. 统计数字；统计数据');
 assert.equal(referenceSense(reference,'statistic','统计数字；统计数据'),'noun');
 assert.equal(referenceSense(reference,'statistic','统计的'),'adjective');
 assert.equal(referenceSense(reference,'statistic',''),'noun');
 assert.match(referenceAdvisories(reference,'统计的')[0],/statistical/);
 assert.deepEqual(referenceAdvisories(reference,'统计数字'),[]);
 assert.equal(reference.chinese[0],'adj. 统计的，统计学的（同 statistical）');
 assert.equal(primaryDictionaryMeaning({...reference,word:'statistical',chinese:['adj. 统计的'],english:[{partOfSpeech:'adj.',definition:'Relating to statistics.'}]}),'adj. 统计的');
});

test('Dictionary exact-form validation rejects derivatives but preserves names and Unicode case',async()=>{
 const {normalizeDictionaryResponse}=await import('../../src/lib/dictionary.ts');
 const payload=word=>({found:true,entry:{word,definitions:[],english_definitions:[]}});
 assert.throws(()=>normalizeDictionaryResponse(payload('statistical'),'statistic'),/exact dictionary/);
 for(const word of ['statistic','statistical','serendipity','take stock of','pedestrian bridge','London','NASA','iPhone','Christmas'])assert.equal(normalizeDictionaryResponse(payload(word),word).word,word);
 assert.equal(normalizeDictionaryResponse(payload('statistic'),'Statistic').word,'statistic');
 assert.equal(normalizeDictionaryResponse(payload("hors d'oeuvre"),'hors d’oeuvre').word,"hors d'oeuvre");
});
