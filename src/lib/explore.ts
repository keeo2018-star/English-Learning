import {completeExploreSet,type ExploreReference} from './explore-reference';
import {learningLanguages,targetText,type TargetLanguage} from './collections';
import {captureKey} from './add-editor';
import {containsItem} from './example-quality';
import type {VocabularyDetails} from './vocabulary-details';
import {itemType} from './learning';

export type ExploreInput={topic:string;followups:string[];exclude:string[];target:TargetLanguage;explanation:'en'|'zh-CN';level:string};
export type ExploreTerm={term:string;learning_language:TargetLanguage;content_type:'word'|'expression';short_meaning:string;part_of_speech?:string;usage_note?:string;example?:string;example_translation?:string;semantic_category:string;reference?:ExploreReference};
export type ExploreResult={learning_language:TargetLanguage;explanation_language:'en'|'zh-CN';items:ExploreTerm[];directions:string[];complete_set?:{id:string;expected:number;count:number;source:string}};
export type ExploreSave={request_id?:string;word:string;meaning:string;example:string;item_type:'word'|'expression';example_source?:'ai'|'personal'|'dictionary'|null;learning_details?:VocabularyDetails};
export const exploreKey=captureKey;
// Editing a recommendation must not attach another headword's AI learning data.
export function editedExploreTerm(original:ExploreTerm,changes:Partial<ExploreTerm>):ExploreTerm{
 const item={...original,...changes};
 if(item.term!==original.term){
  item.reference=undefined;item.part_of_speech=undefined;item.usage_note=undefined;item.content_type=itemType({word:item.term});
  if(item.example===original.example){item.example=undefined;item.example_translation=undefined;}
 }else{item.part_of_speech=original.part_of_speech;item.usage_note=original.usage_note;}
 return item;
}
export function exploreText(value:unknown,max:number):string{
 if(typeof value!=='string'||value.length>max||/[<>\x00-\x08\x0b\x0c\x0e-\x1f]|https?:\/\//iu.test(value))throw Error('Use plain text within the character limit.');
 return value.trim();
}
export function exploreRequest(body:Record<string,unknown>,context:{target_language:TargetLanguage;explanation_language:'en'|'zh-CN';proficiency_level:string}):ExploreInput{
 const topic=exploreText(body.topic,600);if(!topic)throw Error('Describe what you would like to learn.');
 if(!Array.isArray(body.followups)||body.followups.length>6||!Array.isArray(body.exclude)||body.exclude.length>160)throw Error('Start a new topic to keep exploring.');
 const followups=body.followups.map(value=>exploreText(value,300)).filter(Boolean),exclude=[...new Set(body.exclude.map(value=>exploreText(value,120)).filter(Boolean))];
 if(!Object.hasOwn(learningLanguages,context.target_language)||!['en','zh-CN'].includes(context.explanation_language))throw Error('This Collection is unavailable.');
 return {topic,followups,exclude,target:context.target_language,explanation:context.explanation_language,level:/^(A[12]|B[12]|C[12]|N[1-5]|beginner|intermediate|advanced)$/.test(context.proficiency_level)?context.proficiency_level:'unspecified'};
}
export function parseExplore(raw:unknown,input:ExploreInput):ExploreResult{
 const reference=completeExploreSet(input);if(reference)return reference;
 const data=raw&&typeof raw==='object'?raw as Record<string,unknown>:{};
 if(data.learning_language!==input.target||data.explanation_language!==input.explanation||!Array.isArray(data.items)||data.items.length>16||!Array.isArray(data.directions))throw Error('Exploration does not match this Collection.');
 const explanation=(value:unknown,max:number)=>{const text=exploreText(value,max);if(text&&!(input.explanation==='zh-CN'?/\p{Script=Han}/u.test(text):/\p{Script=Latin}/u.test(text)&&!/\p{Script=Han}/u.test(text)))throw Error('Wrong explanation language.');return text;};
 const seen=new Set(input.exclude.map(exploreKey)),items:ExploreTerm[]=[];let valid=0;
 for(const row of data.items){try{
  if(!row||typeof row!=='object'||row.learning_language!==input.target||!['word','expression'].includes(row.content_type))continue;
  const term=exploreText(row.term,120),key=exploreKey(term),short_meaning=explanation(row.short_meaning,180),semantic_category=explanation(row.semantic_category,60);
  if(!term||!short_meaning||!targetText(term,input.target,120))continue;valid++;if(seen.has(key))continue;
  const item:ExploreTerm={term,learning_language:input.target,content_type:row.content_type,short_meaning,semantic_category};
  if(row.part_of_speech)item.part_of_speech=exploreText(row.part_of_speech,60);
  if(row.usage_note)item.usage_note=explanation(row.usage_note,300);
  if(row.example){const example=exploreText(row.example,500);if(targetText(example,input.target,500)&&(['zh-CN','ja-JP'].includes(input.target)?example.includes(term):containsItem(example,term))){item.example=example;if(row.example_translation)item.example_translation=explanation(row.example_translation,600);}}
  items.push(item);seen.add(key);if(items.length===10)break;
 }catch{/* Reject malformed suggestions individually, never invent missing content. */}}
 if(data.items.length&&!valid)throw Error('No usable vocabulary was returned.');
 const directions:string[]=[];for(const value of data.directions.slice(0,8)){try{const text=explanation(value,150);if(text&&!directions.some(x=>exploreKey(x)===exploreKey(text))&&!input.followups.some(x=>exploreKey(x)===exploreKey(text)))directions.push(text);}catch{/* Optional direction. */}if(directions.length===4)break;}
 return {learning_language:input.target,explanation_language:input.explanation,items,directions};
}
