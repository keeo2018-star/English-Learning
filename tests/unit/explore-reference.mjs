import test from 'node:test';import assert from 'node:assert/strict';
import {completeExploreSet} from '../../src/lib/explore-reference.ts';import {parseExplore} from '../../src/lib/explore.ts';
const input={topic:'十二星座相关的词',followups:[],exclude:['Aries'],target:'en',explanation:'zh-CN',level:'A1'};
test('explicit complete set bypasses ten-result truncation and validates all canonical members',()=>{
 const result=parseExplore({},input);assert.equal(result.items.length,12);assert.deepEqual(result.items.map(x=>x.term),['Aries','Taurus','Gemini','Cancer','Leo','Virgo','Libra','Scorpio','Sagittarius','Capricorn','Aquarius','Pisces']);assert.equal(result.complete_set.count,12);assert.ok(result.items.every(x=>x.reference==='western-zodiac-12'&&!x.example));
});
test('complete reference sets respect learning and explanation languages without scientific trait claims',()=>{
 for(const target of ['en','fr','es','zh-CN'])for(const explanation of ['en','zh-CN']){const result=completeExploreSet({...input,target,explanation});assert.equal(new Set(result.items.map(x=>x.term)).size,12);assert.ok(result.items.every(x=>x.learning_language===target));}
 assert.equal(completeExploreSet({...input,followups:['日常聊天中如何谈论星座']}),undefined);assert.equal(completeExploreSet({...input,topic:'星座相关的词'}),undefined);assert.equal(completeExploreSet({...input,topic:'all Chinese zodiac animals'}),undefined);assert.equal(completeExploreSet({...input,topic:'all zodiac constellations'}),undefined);
});
test('other curated calendar sets preserve all members, accents and language-specific casing',()=>{
 const months=completeExploreSet({...input,topic:'all twelve months',target:'fr'});assert.equal(completeExploreSet({...input,followups:['all twelve months']}).complete_set.id,'calendar-months-12');assert.equal(months.items.length,12);assert.equal(months.items[1].term,'février');assert.equal(months.items[7].term,'août');assert.ok(months.items.every(x=>!x.usage_note));
 const days=completeExploreSet({...input,topic:'all days of the week',target:'es'});assert.equal(days.items.length,7);assert.equal(days.items[2].term,'miércoles');assert.equal(completeExploreSet({...input,topic:'all weekdays'}),undefined);
});
