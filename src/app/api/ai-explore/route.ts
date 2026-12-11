import {createHash} from 'node:crypto';
import {createClient,type SupabaseClient} from '@supabase/supabase-js';
import {aiConfigured} from '@/lib/ai-provider';
import {exploreRequest,parseExplore} from '@/lib/explore';
import {completeExploreSet} from '@/lib/explore-reference';
import {generateExplore} from '@/lib/explore-provider';
import {EnrichmentUnavailable} from '@/lib/dictionary-enrichment-provider';
export const maxDuration=30;
const headers={'Cache-Control':'no-store'};
export async function POST(request:Request){
 let c:SupabaseClient|undefined,hash='',lease='';
 const deadline=AbortSignal.timeout(27000);
 try{
  const token=request.headers.get('authorization')?.replace(/^Bearer /i,''),url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY||process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if(!token||!url||!key)return Response.json({message:'Sign in to explore vocabulary.'},{status:401,headers});
  // Bound actual bytes even for streamed requests without Content-Length.
  const reader=request.body?.getReader();let raw='',bytes=0;const decoder=new TextDecoder();
  if(!reader)return Response.json({message:'Describe a learning idea.'},{status:400,headers});
  while(true){const chunk=await reader.read();if(chunk.done)break;bytes+=chunk.value.byteLength;if(bytes>20000){await reader.cancel();return Response.json({message:'Start a new topic to keep requests concise.'},{status:413,headers});}raw+=decoder.decode(chunk.value,{stream:true});}raw+=decoder.decode();
  let body;try{body=JSON.parse(raw);if(body?.consent!==true||typeof body.collectionId!=='string'||!/^[a-f\d-]{36}$/i.test(body.collectionId))throw Error();}catch{return Response.json({message:'Choose a Collection and confirm that this prompt may be sent to Gemini.'},{status:400,headers});}
  c=createClient(url,key,{global:{headers:{Authorization:'Bearer '+token},fetch:(url,init)=>fetch(url,{...init,signal:AbortSignal.any([deadline,AbortSignal.timeout(6000),...(init?.signal?[init.signal]:[])])})},auth:{persistSession:false,autoRefreshToken:false}});
  const auth=await c.auth.getUser(token);if(auth.error||!auth.data.user)return Response.json({message:'Sign in to explore vocabulary.'},{status:401,headers});
  const context=await c.from('learning_collections').select('target_language,explanation_language,proficiency_level').eq('id',body.collectionId).eq('user_id',auth.data.user.id).maybeSingle();
  if(context.error||!context.data)return Response.json({message:'This Collection is unavailable. Reopen Explore from your active language.'},{status:403,headers});
  let input;try{input=exploreRequest(body,context.data as Parameters<typeof exploreRequest>[1]);}catch(error){return Response.json({message:error instanceof Error?error.message:'Invalid exploration request.'},{status:400,headers});}
  const reference=completeExploreSet(input);if(reference)return Response.json({result:reference,cached:true},{headers});
  if(!aiConfigured())return Response.json({reason:'configuration',message:'AI exploration is not enabled. Your draft is kept; regular Add still works.'},{status:503,headers});
  // Owner-scoped existing cache/lease/quota RPCs. No new tables or service-role access.
  hash=createHash('sha256').update('noted-explore-v1:'+JSON.stringify(input)).digest('hex');
  const reservation=await c.rpc('noted_ai_reserve',{p_hash:hash});if(reservation.error)throw Error('AI quota unavailable');
  const state=reservation.data;
  if(state?.status==='cached')return Response.json({result:parseExplore(state.payload,input),cached:true},{headers});
  if(state?.status!=='reserved')return Response.json({reason:state?.status==='pending'?'pending':'quota',message:state?.status==='pending'?'This exploration is already being prepared. Retry shortly.':'AI limit reached. Your exploration is kept. Retry later; the server did not report a reset time.'},{status:state?.status==='pending'?202:429,headers});
  lease=state.lease;const result=await generateExplore(input,fetch,deadline),saved=await c.rpc('noted_ai_finish',{p_hash:hash,p_lease:lease,p_payload:result});
  if(saved.error||saved.data!==true)throw Error('Could not cache exploration');
  return Response.json({result},{headers});
 }catch(error){
  if(c&&hash&&lease)await c.rpc('noted_ai_fail',{p_hash:hash,p_lease:lease}).then(()=>{},()=>{});
  const reason=error instanceof EnrichmentUnavailable?error.category:'request';
  return Response.json({reason:reason==='quota'?'provider_quota':reason,message:reason==='quota'?'Gemini has reached its request limit. Your exploration is kept. Try again later.':reason==='timeout'?'Exploration timed out. Your draft is kept. Retry when ready.':'AI exploration is temporarily unavailable. Your draft is kept.'},{status:reason==='quota'?429:503,headers});
 }
}
