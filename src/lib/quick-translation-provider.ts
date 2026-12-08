import {bilingualLookup} from './bilingual';
import {primaryDictionaryMeaning} from './dictionary-sense';
import {collectionLookup} from './collection-lookup';
import {selectionQuery,type QuickInput,type QuickResult} from './quick-translation';
import {primaryMeaning,meaningParts,senseEvidence} from './learning-quality';
// Existing dictionary and translation memory only. Gemini remains an explicit
// client action through the existing authenticated, quota-limited AI route.
export async function quickLookup(input:QuickInput,fetcher:typeof fetch=fetch):Promise<QuickResult>{
 const query=selectionQuery(input.query);if(!query)throw Error('Select a word or a short phrase.');
 if(input.source==='en'&&input.target==='en'&&input.explanation==='zh-CN'){
  const lookup=await bilingualLookup(query,'en',fetcher),item=lookup.items[0];
  if(!item?.meaning)throw Error('No reliable meaning found.');
  // Use context only when it provides positive lexical sense evidence. Never
  // infer a Chinese gloss from an unrelated English definition or spelling.
  const reference=lookup.reference,candidates=reference?.chinese.flatMap(meaningParts)
   .filter(gloss=>primaryDictionaryMeaning({chinese:[gloss],english:reference.english})&&senseEvidence(gloss,'',input.context,query))||[];
  const fullMeaning=candidates.length===1?candidates[0]:item.meaning;
  return {word:item.english,meaning:primaryMeaning(fullMeaning,130),fullMeaning,source:item.source};
 }
 if(input.source==='zh-CN'&&input.target==='zh-CN'&&input.explanation==='en'){
  const hits=await import('./cedict').then(module=>module.cedictLookup(query));
  if(hits.length)return {word:query,meaning:primaryMeaning(hits[0].english,130),fullMeaning:hits[0].english,source:'dictionary'};
 }
 const items=await collectionLookup(query,input.target,input.explanation,input.source,fetcher),first=items[0];
 if(!first?.meaning)throw Error('No reliable meaning found. Try another selection.');
 return {word:first.english,meaning:primaryMeaning(first.meaning,130),fullMeaning:first.meaning,source:first.source};
}
