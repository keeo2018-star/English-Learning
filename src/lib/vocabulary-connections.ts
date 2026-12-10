import type {EnrichmentInput} from './dictionary-enrichment';
import {comparisonKey,comparisonTerms} from './word-comparison';
import {conflictingSense} from './learning-quality';
import {containsItem} from './example-quality';
export type ConnectionRelation='similar'|'contrast'|'family'|'related'|'contextual';
export type ConnectionInput=EnrichmentInput&{selectedSense:string;example:string};
export type VocabularyConnection={term:string;short_meaning:string;relation:ConnectionRelation;reason:string;comparable:boolean;item_type:'word'|'expression';example?:string};
export type VocabularyConnections={word:string;target:string;explanationLanguage:string;selected_sense:string;candidates:VocabularyConnection[]};
export const connectionLabels:Record<ConnectionRelation,string>={similar:'Similar meaning',contrast:'Contrast',family:'Word family',related:'Related concept',contextual:'Contextual expression'};
const plain=(value:unknown,max:number)=>typeof value==='string'&&value.length<=max&&!/[<>\x00-\x1f]|https?:\/\//iu.test(value)?value.trim():'';
export function parseConnections(raw:unknown,input:ConnectionInput):VocabularyConnections{
 const data=raw&&typeof raw==='object'?raw as Record<string,unknown>:{};
 if(comparisonKey(plain(data.word,120))!==comparisonKey(input.word)||data.target!==input.target||data.explanationLanguage!==input.explanation||data.selected_sense!==input.selectedSense||!Array.isArray(data.candidates))throw Error('Connections do not match this entry, sense or language.');
 const explains=(value:unknown,max:number)=>{const text=plain(value,max);return (input.explanation==='zh-CN'?/\p{Script=Han}/u:/\p{Script=Latin}/u).test(text)&&(input.explanation!=='en'||!/\p{Script=Han}/u.test(text))?text:'';};
 const seen=new Set([comparisonKey(input.word)]),candidates:VocabularyConnection[]=[];
 for(const row of data.candidates.slice(0,12)){
  if(!row||typeof row!=='object')continue;
  const term=plain(row.term,120),key=comparisonKey(term),short_meaning=explains(row.short_meaning,160),reason=explains(row.reason,220);
  if(!term||seen.has(key)||!short_meaning||!reason||!Object.hasOwn(connectionLabels,row.relation))continue;
  try{comparisonTerms([input.word,term],input.word,input.target);}catch{continue;}
  // These are model-grounded relationships, not exact-string synonym matching.
  // Reject known sense/domain conflicts; do not require a shared Chinese substring.
  if(conflictingSense(input.selectedSense||input.meaning||'',short_meaning+' '+reason))continue;
  const example=plain(row.example,300),validExample=example&&(['zh-CN','ja-JP'].includes(input.target)?example.includes(term):!/\p{Script=Han}/u.test(example)&&containsItem(example,term));
  candidates.push({term,short_meaning,reason,relation:row.relation,comparable:row.comparable===true,item_type:row.item_type==='expression'?'expression':row.item_type==='word'?'word':/\s/u.test(term)?'expression':'word',...(validExample?{example}:{})});seen.add(key);
  if(candidates.length===6)break;
 }
 if(data.candidates.length&&!candidates.length)throw Error('No relevant connections could be verified.');
 return {word:input.word,target:input.target,explanationLanguage:input.explanation,selected_sense:input.selectedSense,candidates};
}
