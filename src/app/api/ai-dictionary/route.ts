import {createHash} from 'node:crypto';
import {createClient} from '@supabase/supabase-js';
import {aiConfigured,generateAi} from '@/lib/ai-provider';
import {EnrichmentUnavailable} from '@/lib/dictionary-enrichment-provider';
import {parseAiEntry,searchLanguage,searchText,type Direction} from '@/lib/bilingual-contract';
export const maxDuration=30;
const headers={'Cache-Control':'no-store'};
async function client(request:Request){const token=request.headers.get('authorization')?.replace(/^Bearer /i,'');const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY||process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;if(!token||!url||!key)throw Error('Sign in to use AI help.');const c=createClient(url,key,{global:{headers:{Authorization:'Bearer '+token}},auth:{persistSession:false,autoRefreshToken:false}});const {data,error}=await c.auth.getUser(token);if(error||!data.user)throw Error('Sign in to use AI help.');return c;}
function queryKey(q:string,direction:Direction){return createHash('sha256').update('noted-ai-v1:'+searchLanguage(q,direction)+':'+q).digest('hex');}
export async function GET(request:Request){const query=new URL(request.url).searchParams;if(query.get('mode')==='enrichment')return enrich(request,Object.fromEntries(query),true);if(!query.has('q')&&!aiConfigured())return Response.json({available:false,message:'AI help is not enabled. Dictionary and translation remain available.'},{headers});try{const c=await client(request),url=new URL(request.url),q=url.searchParams.get('q');const check=await c.from('noted_ai_entries').select('query_hash').limit(0);const words=await c.from('words').select('example_source').limit(0);if(check.error||words.error)return Response.json({available:false,message:'AI help is not available yet.'},{headers});if(!q)return Response.json({available:true},{headers});const direction=url.searchParams.get('direction');if(!['auto','en','zh'].includes(direction||''))throw Error('Choose a language direction.');const hit=await c.from('noted_ai_entries').select('payload').eq('query_hash',queryKey(searchText(q),direction as Direction)).maybeSingle();return Response.json({available:true,entry:hit.data?.payload?parseAiEntry(hit.data.payload):null},{headers});}catch{return Response.json({available:false,message:'Sign in to use AI help.'},{headers});}}
export async function POST(request:Request) {
  let c:Awaited<ReturnType<typeof client>>|undefined, hash='', lease='';
  try {
    if(Number(request.headers.get('content-length'))>4096)throw Error('Search text is too long.');
    const body=await request.json();
    if(body?.mode==='enrichment-cache'||body?.mode==='enrichment')return enrich(request,body,body.mode==='enrichment-cache');
    if(body?.mode==='translation')return translate(request,body);
    if(body?.consent!==true||!['auto','en','zh'].includes(body.direction))throw Error('Confirm that this search may be sent to Gemini.');
    const q=searchText(body.q);
    c=await client(request);
    hash=queryKey(q,body.direction);
    const cached=await c.from('noted_ai_entries').select('payload').eq('query_hash',hash).maybeSingle();
    if(cached.error)throw Error('Saved AI content could not be checked.');
    if(cached.data?.payload)return Response.json({entry:parseAiEntry(cached.data.payload),cached:true},{headers});
    if(!aiConfigured())return Response.json({message:'AI help is not enabled. Dictionary and translation remain available.'},{status:503,headers});
    const schema=await c.from('words').select('example_source').limit(0);
    if(schema.error)throw Error('AI help is not available yet.');
    const {data:state,error}=await c.rpc('noted_ai_reserve',{p_hash:hash});
    if(error)throw Error('AI help is not available yet. Dictionary and translation still work.');
    if(state.status==='cached')return Response.json({entry:parseAiEntry(state.payload),cached:true},{headers});
    if(state.status!=='reserved')return unavailableReservation(state.status,'This explanation');
    lease=state.lease;
    const entry=await generateAi(q,body.direction);
    const saved=await c.rpc('noted_ai_finish',{p_hash:hash,p_lease:lease,p_payload:entry});
    if(saved.error||saved.data!==true)throw Error('Could not confirm the saved explanation. Please retry later.');
    return Response.json({entry},{headers});
  }catch(error){
    if(c&&hash&&lease)await c.rpc('noted_ai_fail',{p_hash:hash,p_lease:lease});
    return Response.json({message:error instanceof Error?error.message:'AI help is unavailable.'},{status:503,headers});
  }
}

function unavailableReservation(status:string,description:string){
  const pending=status==='pending';
  return Response.json({
    reason:pending?'pending':'local_limit',
    message:pending?`${description} is already being prepared. Try again shortly.`:'A Noted request safeguard is active. Try again later.',
  },{status:pending?202:429,headers});
}

async function translate(request: Request, body: Record<string, unknown>) {
  const { generateTranslation, TranslationProviderError } = await import('@/lib/translation-provider');
  let c: Awaited<ReturnType<typeof client>> | undefined, hash = '', lease = '';
  try {
    const [{ learningLanguages, inputLanguage }, { parseTranslation }] = await Promise.all([
      import('@/lib/collections'), import('@/lib/translation-candidates'),
    ]);
    const { target, explanation, source } = body;
    if (body.consent !== true || typeof target !== 'string' || !Object.hasOwn(learningLanguages, target) ||
      (explanation !== 'en' && explanation !== 'zh-CN') || typeof source !== 'string' ||
      (source !== 'auto' && !Object.hasOwn(learningLanguages, source))) {
      return Response.json({ message: 'Choose valid languages and confirm AI use.' }, { status: 400, headers });
    }
    type Language = keyof typeof learningLanguages;
    const query = searchText(body.q);
    const context = typeof body.context === 'string' ? body.context.trim() : '';
    if (context.length > 500 || /[<>\x00-\x08]/.test(context)) {
      return Response.json({ message: 'Use up to 500 characters of plain text for translation context.' }, { status: 400, headers });
    }
    const input: import('@/lib/translation-candidates').TranslationInput = { query, context, target: target as Language, explanation,
      source: inputLanguage(query, target as Language, source as Language | 'auto'),
      level: typeof body.level === 'string' && /^(A[12]|B[12]|C[12]|beginner|intermediate|advanced)$/.test(body.level) ? body.level : 'unspecified' };
    c = await client(request);
    hash = createHash('sha256').update('noted-translation-v2:' + JSON.stringify(input)).digest('hex');
    const cached=await c.from('noted_ai_entries').select('payload').eq('query_hash',hash).maybeSingle();
    if(cached.error)throw Error('Saved AI content could not be checked.');
    if(cached.data?.payload)return Response.json({result:parseTranslation(cached.data.payload,input),cached:true},{headers});
    if(!aiConfigured())return Response.json({reason:'configuration',message:'AI translation is disabled.'},{status:503,headers});
    const reserved = await c.rpc('noted_ai_reserve', { p_hash: hash });
    if (reserved.error) {
      console.warn('[noted.ai.translation] quota_rpc_unavailable');
      throw Error('AI translation is unavailable.');
    }
    const state = reserved.data;
    if (state.status === 'cached') return Response.json({ result: parseTranslation(state.payload, input) }, { headers });
    if (state.status !== 'reserved') return unavailableReservation(state.status,'This translation');
    lease = state.lease;
    const result = await generateTranslation(input);
    const saved = await c.rpc('noted_ai_finish', { p_hash: hash, p_lease: lease, p_payload: result });
    if (saved.error || saved.data !== true) throw Error('Could not save the generated translation.');
    return Response.json({ result }, { headers });
  } catch (error) {
    if (c && hash && lease) await c.rpc('noted_ai_fail', { p_hash: hash, p_lease: lease });
    if (error instanceof TranslationProviderError) {
      console.warn('[noted.ai.translation]', { stage: error.stage, upstreamStatus: error.status });
      const message = error.stage === 'quota' ? 'The AI provider has reached its request limit. Try standard lookup or come back later.'
        : error.stage === 'timeout' ? 'AI translation timed out. Try standard lookup or retry.'
        : 'AI translation is temporarily unavailable. Your draft is kept.';
      return Response.json({ message,reason:error.stage==='quota'?'provider_limit':'request' }, { status: error.stage === 'quota' ? 429 : 503, headers });
    }
    return Response.json({ message: 'AI translation is temporarily unavailable. Your draft is kept.' }, { status: 503, headers });
  }
}

async function enrich(request:Request,body:Record<string,unknown>,cacheOnly=false){
  let c:Awaited<ReturnType<typeof client>>|undefined,hash='',lease='';
  try {
    const [{learningLanguages,targetText},{parseEnrichment},{generateEnrichment},{senseEvidence}]=await Promise.all([
      import('@/lib/collections'),import('@/lib/dictionary-enrichment'),import('@/lib/dictionary-enrichment-provider'),import('@/lib/learning-quality'),
    ]);
    const {target,explanation}=body;
    const word=typeof body.q==='string'?body.q.trim():'';
    if((!cacheOnly&&body.consent!==true)||typeof target!=='string'||!Object.hasOwn(learningLanguages,target)
      ||(explanation!=='zh-CN'&&explanation!=='en')||!targetText(word,target as keyof typeof learningLanguages,120))
      return Response.json({message:'Choose valid languages and confirm AI use.'},{status:400,headers});
    const partOfSpeech=typeof body.partOfSpeech==='string'&&/^[\p{L}\p{M} /-]{1,60}$/u.test(body.partOfSpeech)?body.partOfSpeech:'';
    const level=typeof body.level==='string'&&/^(A[12]|B[12]|C[12]|beginner|intermediate|advanced)$/.test(body.level)?body.level:'unspecified';
    const meaning=typeof body.meaning==='string'?body.meaning.trim().slice(0,2000):'';
    const input={word,target,explanation,partOfSpeech,level,meaning} satisfies import('@/lib/dictionary-enrichment').EnrichmentInput;
    c=await client(request);
    // The reservation hash is stable across transient reference POS data.
    const key=(version:number, identity:object)=>createHash('sha256')
      .update(`noted-dictionary-enrichment-v${version}:`+JSON.stringify(identity)).digest('hex');
    hash=key(4,{word,target,explanation,level,meaning});
    const keys=new Map<string, number>([[hash,4]]);
    for(const version of [3,2,1]){
      for(const label of new Set([partOfSpeech,'','noun','verb','adjective','adverb','phrase','expression','transitive verb','intransitive verb'])){
        keys.set(key(version,version===1?{word,target,explanation,partOfSpeech:label,level}:{...input,partOfSpeech:label}),version);
      }
    }
    const lookup = await c.from('noted_ai_entries').select('query_hash,payload').in('query_hash',[...keys.keys()]);
    if(lookup.error)throw Error('AI cache unavailable');
    const stored = new Map((lookup.data??[]).map(row=>[row.query_hash,row.payload]));
    for(const [candidate,version] of keys){
      const payload=stored.get(candidate);
      if(!payload)continue;
      try{
        const result=parseEnrichment(payload,input);
        // v1 was keyed without a saved sense. Do not reuse an ambiguous hit.
        if(version===1&&meaning&&(!result.aiMeaning||!senseEvidence(meaning,result.aiMeaning)))continue;
        return Response.json({available:true,result,cached:true},{headers});
      }catch{ /* An unreadable payload should not mask a valid older result. */ }
    }
    if(cacheOnly)return Response.json({available:true,result:null},{headers});
    if(!aiConfigured())return Response.json({available:false,reason:'configuration',message:'AI learning notes are disabled.'},{status:503,headers});
    const reserved=await c.rpc('noted_ai_reserve',{p_hash:hash});
    if(reserved.error)throw Error('AI quota unavailable');
    const state=reserved.data;
    if(state.status==='cached')return Response.json({result:parseEnrichment(state.payload,input),cached:true},{headers});
    if(state.status!=='reserved')return unavailableReservation(state.status,'This set of learning notes');
    lease=state.lease;
    const result=await generateEnrichment(input);
    const saved=await c.rpc('noted_ai_finish',{p_hash:hash,p_lease:lease,p_payload:result});
    if(saved.error||saved.data!==true)throw Error('Could not save learning notes');
    return Response.json({result},{headers});
  }catch(error){
    if(c&&hash&&lease)await c.rpc('noted_ai_fail',{p_hash:hash,p_lease:lease});
    if(error instanceof Error&&error.message==='AI returned no usable learning notes.')return Response.json({reason:'empty',message:'No useful learning notes were returned. Try a clearer meaning.'},{status:422,headers});
    if(error instanceof EnrichmentUnavailable){
      const message={quota:'Learning notes reached the provider limit. Try again later.',timeout:'Learning notes timed out. Try again later.',response:'Learning notes could not be verified. Try again later.',truncated:'Learning notes were incomplete. Try again later.'}[error.category];
      return Response.json({reason:error.category==='quota'?'provider_limit':error.category,message},{status:error.category==='quota'?429:503,headers});
    }
    return Response.json({reason:'request',message:'AI learning notes are temporarily unavailable. Try again later.'},{status:503,headers});
  }
}
