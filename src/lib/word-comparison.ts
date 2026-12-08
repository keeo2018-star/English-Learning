import {containsItem} from './example-quality';
import {conflictingSense} from './learning-quality';
import type {DictionaryEnrichment,EnrichmentInput} from './dictionary-enrichment';
export type ComparisonInput=EnrichmentInput&{terms:string[]};
export type ComparedTerm={term:string;meaning:string;short_meaning?:string;tone_or_register?:string;contrast_example?:string;tone?:string;when_to_use?:string;example?:string;legacyNote?:string};
export type WordComparison={compared_terms:ComparedTerm[];key_difference?:string;legacy?:boolean};
export const comparisonKey=(text:string)=>text.normalize('NFKC').replace(/[’‘]/g,"'").trim().replace(/\s+/gu,' ').toLocaleLowerCase();
function plain(value:unknown,max:number){return typeof value==='string'&&value.length<=max&&!/[<>\x00-\x1f]|https?:\/\//i.test(value)?value.trim():'';}
function record(value:unknown):Record<string,unknown>{return value&&typeof value==='object'&&!Array.isArray(value)?value as Record<string,unknown>:{};}
export function comparisonTerms(terms:unknown,word:string,target:string):string[]{
 if(!Array.isArray(terms)||terms.length<2||terms.length>4)throw Error('Choose two to four terms to compare.');
 const seen=new Set<string>();
 const result=terms.map(raw=>{
  const term=plain(raw,120),key=comparisonKey(term);
  if(!term||seen.has(key)||(target==='zh-CN'?!/\p{Script=Han}/u.test(term):!/[\p{Script=Latin}]/u.test(term)||/\p{Script=Han}/u.test(term)))throw Error('Choose distinct terms in the learning language.');
  seen.add(key);return term;
 });
 if(!seen.has(comparisonKey(word)))throw Error('Include the current entry in the comparison.');
 return result;
}
export function parseComparison(raw:unknown,input:ComparisonInput):WordComparison{
 const requested=comparisonTerms(input.terms,input.word,input.target),data=record(raw),rows=data.compared_terms;
 if(!Array.isArray(rows)||rows.length!==requested.length)throw Error('AI did not compare the requested terms.');
 const explanation=(raw:unknown,max:number)=>{const text=plain(raw,max);return (input.explanation==='zh-CN'?/\p{Script=Han}/u:/\p{Script=Latin}/u).test(text)&&(input.explanation!=='en'||!/\p{Script=Han}/u.test(text))?text:'';};
 const seen=new Set<string>();
 const terms=rows.map(raw=>{
  const item=record(raw),key=comparisonKey(plain(item.term,120)),term=requested.find(term=>comparisonKey(term)===key),meaning=explanation(item.short_meaning??item.meaning,180);
  if(!term||seen.has(key)||!meaning)throw Error('AI returned an unrelated, duplicate or incomplete term.');
  seen.add(key);
  const tone=explanation(item.tone_or_register??item.tone,100),when_to_use=explanation(item.when_to_use,260),example=plain(item.contrast_example??item.example,300);
  // Example is optional, but never display a sentence for a different term.
  const validExample=example&&(input.target==='zh-CN'?/\p{Script=Han}/u:/\p{Script=Latin}/u).test(example)&&(input.target==='zh-CN'?comparisonKey(example).includes(key):containsItem(example,term));
  return {term,meaning,short_meaning:meaning,...(tone?{tone,tone_or_register:tone}:{}),...(when_to_use?{when_to_use}:{}),...(validExample?{example,contrast_example:example}:{})};
 });
 const primary=terms.find(term=>comparisonKey(term.term)===comparisonKey(input.word));
 if(primary&&conflictingSense(input.meaning||'',primary.meaning))throw Error('AI returned a conflicting sense for the current entry.');
 const key_difference=explanation(data.key_difference,300);
 if(!key_difference)throw Error('AI returned no verified key difference.');
 return {compared_terms:requested.map(term=>terms.find(item=>comparisonKey(item.term)===comparisonKey(term))!),key_difference};
}
// Read legacy cache without rewriting it or inventing missing fields. The old
// explanation is retained as optional detail instead of repeated next to its gloss.
export function legacyComparison(notes:DictionaryEnrichment|null,input:EnrichmentInput):WordComparison|null{
 if(!notes?.comparisons.length)return null;
 const baseMeaning=notes.senses?.[0]?.meaning||notes.aiMeaning||input.meaning||'';
 const base=baseMeaning?[{term:input.word,meaning:baseMeaning}]:[];
 const terms=[...base,...notes.comparisons.map(item=>({term:item.expression,meaning:item.coreMeaning||item.explanation,
  ...(item.register?{tone:item.register}:{}),...(item.situation?{when_to_use:item.situation}:{}),...(item.example?{example:item.example}:{}),
  ...(item.coreMeaning&&comparisonKey(item.explanation)!==comparisonKey(item.coreMeaning)?{legacyNote:item.explanation}:{})}))].slice(0,4);
 return {compared_terms:terms,legacy:true};
}
