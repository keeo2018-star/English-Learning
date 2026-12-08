import type {SupabaseClient} from '@supabase/supabase-js';
// Shared authenticated insert and idempotent retry recovery for all capture entry points.
export async function createLearningItem(client:SupabaseClient,owner:string,entry:Record<string,unknown>,requestId?:string){
 let {data,error}=await client.from('words').insert({...entry,...(requestId?{id:requestId}:{}),user_id:owner}).select('*').single();
 if(error?.code==='23505'&&requestId){
  const previous=await client.from('words').select('*').eq('id',requestId).eq('user_id',owner).maybeSingle();
  if(previous.data&&previous.data.word===entry.word&&previous.data.meaning===entry.meaning&&previous.data.example===entry.example&&(previous.data.personal_note||'')===(entry.personal_note||'')&&(!entry.collection_id||previous.data.collection_id===entry.collection_id)){data=previous.data;error=null;}
 }
 return {data,error};
}
