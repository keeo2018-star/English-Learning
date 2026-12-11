import {editedExploreTerm,exploreKey,parseExplore,exploreText,type ExploreResult,type ExploreTerm,type ExploreInput} from '@/lib/explore';
export type ExploreBatch={label:string;result:ExploreResult};
export type ExploreSession={topic:string;followup:string;followups:string[];batches:ExploreBatch[];expanded:string[];edits:Record<string,ExploreTerm>;saved:string[];scroll:number};
const sessions=new Map<string,ExploreSession>();
export const emptyExplore=():ExploreSession=>({topic:'',followup:'',followups:[],batches:[],expanded:[],edits:{},saved:[],scroll:0});
const storageKey=(scope:string)=>'noted-explore-v1:'+scope;
export function readExplore(scope:string,input:Pick<ExploreInput,'target'|'explanation'|'level'>):ExploreSession{
 const hit=sessions.get(scope);if(hit)return hit;
 try{
  const raw=JSON.parse(sessionStorage.getItem(storageKey(scope))||'null');if(!raw)return emptyExplore();
  const topic=exploreText(raw.topic,600),followup=exploreText(raw.followup,300);
  if(!Array.isArray(raw.followups)||raw.followups.length>6||!Array.isArray(raw.batches)||raw.batches.length>7)throw Error();
  const followups=raw.followups.map((s:unknown)=>exploreText(s,300)),exclude:string[]=[];
  const batches=raw.batches.map((batch:{label:unknown;result:unknown},index:number)=>{const result=parseExplore(batch.result,{...input,topic,followups:followups.slice(0,index),exclude});exclude.push(...result.items.map(x=>x.term));return {label:exploreText(batch.label,600),result};});
  const keys=new Set(exclude.map(exploreKey)),expanded=Array.isArray(raw.expanded)?raw.expanded.filter((s:unknown)=>typeof s==='string'&&keys.has(s)):[];
  const edits:Record<string,ExploreTerm>={};
  // Stored editing drafts may be incomplete. They are validated again before saving.
  for(const [key,value] of Object.entries(raw.edits||{})){if(keys.has(key)&&value&&typeof value==='object'){const row=value as ExploreTerm,original=batches.flatMap((batch:ExploreBatch)=>batch.result.items).find((item:ExploreTerm)=>exploreKey(item.term)===key)!;edits[key]=editedExploreTerm(original,{term:exploreText(row.term,120),short_meaning:exploreText(row.short_meaning,2000),example:exploreText(row.example||'',500),example_translation:row.example===original.example?original.example_translation:undefined});}}
  return {topic,followup,followups,batches,expanded,edits,saved:[],scroll:typeof raw.scroll==='number'?Math.max(0,Math.min(raw.scroll,100000)):0};
 }catch{return emptyExplore();}
}
export function keepExplore(scope:string,state:ExploreSession){
 if(sessions.size>=10&&!sessions.has(scope))sessions.delete(sessions.keys().next().value!);
 sessions.set(scope,state);
 try{sessionStorage.setItem(storageKey(scope),JSON.stringify(state));return true;}catch{return false;}
}
