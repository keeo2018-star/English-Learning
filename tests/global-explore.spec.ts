import {test,expect,type Page} from '@playwright/test';
import {mockCloud,cloudOrigin,cloudUrl,sampleWord,user} from './helpers/cloud';
const id=(n:number)=>`aaaaaaaa-aaaa-4aaa-8aaa-${String(n).padStart(12,'0')}`;
const collections=[{id:id(1),user_id:user.id,target_language:'en',explanation_language:'zh-CN',proficiency_level:'B2',display_order:0,preferences:{},created_at:'2026-01-01T00:00:00Z'},...['fr','es','zh-CN'].map((target,i)=>({id:id(i+2),user_id:user.id,target_language:target,explanation_language:target==='zh-CN'?'en':'zh-CN',proficiency_level:'A1',display_order:i+1,preferences:{},created_at:'2026-01-01T00:00:00Z'}))];
function result(target='en',later=false){
 const words=target==='fr'?["s’il vous plaît",'je voudrais','la carte',"l’addition",'sur place','à emporter']:target==='es'?['por favor','quisiera','la cuenta','para llevar','una mesa','sin hielo']:target==='zh-CN'?['请问','麻烦你','不用了，谢谢','可以打包吗？','买单','慢慢来']:later?['compatibility','rising sign','air sign','fire sign','earth sign','water sign']:['zodiac sign','horoscope','birth chart','astrology','What’s your sign?','moon sign'];
 return {learning_language:target,explanation_language:target==='zh-CN'?'en':'zh-CN',items:words.map((term,i)=>({term,learning_language:target,content_type:term.includes(' ')||target==='zh-CN'&&term.length>3?'expression':'word',short_meaning:target==='zh-CN'?'A polite everyday expression':['星座','星座运势','出生星盘','占星学','你是什么星座？','月亮星座'][i],semantic_category:target==='zh-CN'?'In conversation':i<3?'从这里开始':'在对话中',usage_note:target==='zh-CN'?'A polite expression for everyday situations.':'根据语境使用；这些词并不是可以互换的同义词。',...(target==='en'&&i===0?{example:later?'Our compatibility surprised me.':'What is your zodiac sign?',example_translation:'你是什么星座？'}:{})})),directions:target==='zh-CN'?['More casual expressions','Workplace conversations']:later?['更自然的日常对话','更深入的词汇']:['谈论性格与关系','更高级的星座表达']};
}
type RequestBody={collectionId:string;topic:string;followups:string[];exclude:string[]};
async function setup(page:Page){
 const rows:Record<string,unknown>[]=[{...sampleWord,collection_id:id(1),word:'zodiac sign',meaning:'我原来写的意思',example:'My personal example.'}];
 const inserts:Record<string,unknown>[]=[],calls:RequestBody[]=[];let failure='',saveFailure='',delay=0,custom:ReturnType<typeof result>|null=null;
 await mockCloud(page,async route=>{const req=route.request();if(req.method()==='POST'){const body=req.postDataJSON();inserts.push(body);if(saveFailure&&body.word===saveFailure)return route.fulfill({status:503,json:{message:'Fixture save failed'}});const old=rows.find(row=>row.id===body.id);if(old)return route.fulfill({status:409,json:{code:'23505',message:'Duplicate'}});const row={...sampleWord,...body,id:body.id||crypto.randomUUID()};rows.push(row);return route.fulfill({json:row});}const query=new URL(req.url()).searchParams;const requested=query.get('id')?.replace(/^eq\./,'');return route.fulfill({json:requested?rows.find(row=>row.id===requested)||null:rows});});
 await page.route(cloudOrigin+'/rest/v1/rpc/noted_collections_snapshot',r=>r.fulfill({json:{version:1,multilingual_enabled:true,learning_ready:true,collections}}));
 await page.route('**/api/ai-dictionary*',r=>r.fulfill({json:r.request().method()==='GET'?{available:true}:{result:null}}));
 await page.route('**/api/dictionary?*',r=>{const word=new URL(r.request().url()).searchParams.get('word')||'horoscope';return r.fulfill({json:{word,phonetics:[],chinese:['参考释义'],english:[],examples:[],synonyms:[]}});});
 await page.route('**/api/collection-reference?*',r=>r.fulfill({json:{sections:[],source:''}}));
 await page.route('**/api/collection-lookup',r=>r.fulfill({json:{items:[]}}));
 await page.route('**/api/ai-explore',async r=>{const body=r.request().postDataJSON();calls.push(body);const thisFailure=failure,thisDelay=delay;const target=collections.find(c=>c.id===body.collectionId)!.target_language;const payload=custom||result(target,body.followups.length>0);if(target==='en'&&!body.followups.length&&payload.items[1]){payload.items[1].example='Read your horoscope for today.';payload.items[1].example_translation='读一下你今天的星座运势。';}if(thisDelay)await new Promise(resolve=>setTimeout(resolve,thisDelay));await r.fulfill(thisFailure?{status:thisFailure==='quota'?429:503,json:{reason:thisFailure,message:thisFailure==='quota'?'AI request limit reached. Your exploration is kept.':'AI exploration is not enabled. Your draft is kept.'}}:{json:{result:payload}}).catch(()=>{});});
 return {rows,inserts,calls,setFailure:(s:string)=>failure=s,setSaveFailure:(s:string)=>saveFailure=s,setDelay:(ms:number)=>delay=ms,setResult:(value:ReturnType<typeof result>)=>custom=value};
}
const sheet=(page:Page)=>page.getByRole('dialog',{name:'Explore with AI',exact:true});
async function open(page:Page){await page.getByRole('button',{name:'Explore with AI',exact:true}).click();await expect(sheet(page)).toBeVisible();}
test.beforeEach(()=>{test.skip(!cloudUrl);});


for(const width of [320,375,390,430])test(`compact adaptive Explore with verified twelve-sign set at ${width}px`,async({page})=>{
 const f=await setup(page);await page.setViewportSize({width,height:844});await page.goto('/add');await open(page);
 await sheet(page).getByRole('textbox',{name:'What would you like to learn or express?',exact:true}).fill('十二星座相关的词');await sheet(page).getByRole('button',{name:'Explore',exact:true}).click();await expect(sheet(page).locator('[data-explore-term]')).not.toHaveCount(0);
 if(process.env.NOTED_GLOBAL_SHOTS&&width===390)await page.screenshot({animations:'disabled',path:process.env.NOTED_GLOBAL_SHOTS+'/explore.png'});
 if(process.env.NOTED_BEFORE)return;
 await expect(sheet(page).locator('[data-explore-term]')).toHaveCount(12);await expect(sheet(page).getByText('Complete reference set · 12 / 12')).toBeVisible();
 const first=sheet(page).locator('[data-explore-term]').first(),second=sheet(page).locator('[data-explore-term]').nth(1);const a=await first.boundingBox(),b=await second.boundingBox();if(width>=375)expect(Math.abs(a!.y-b!.y)).toBeLessThan(2);else expect(b!.y).toBeGreaterThan(a!.y);expect(a!.height).toBeLessThan(110);
 expect(await sheet(page).evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
 await sheet(page).getByRole('button',{name:'Save Aries',exact:true}).click();await expect(sheet(page).getByRole('button',{name:'Saved Aries',exact:true})).toBeDisabled();expect(f.inserts).toHaveLength(1);expect(f.inserts[0].collection_id).toBe(id(1));
 await sheet(page).getByRole('button',{name:'Save all new',exact:true}).click();await expect(sheet(page).getByRole('button',{name:'Saved Pisces',exact:true})).toBeDisabled();expect(f.inserts).toHaveLength(12);
 expect((f.inserts[0].learning_details as {source:string}).source).toBe('reference');expect(f.calls).toHaveLength(1);
});
test('a complete-set session can explore deeper without replacing earlier signs or repeating the reference set',async({page})=>{
 const f=await setup(page);await page.goto('/add');await open(page);await sheet(page).getByRole('textbox',{name:'What would you like to learn or express?',exact:true}).fill('十二星座相关的词');await sheet(page).getByRole('button',{name:'Explore',exact:true}).click();await expect(sheet(page).locator('[data-explore-term]')).toHaveCount(12);
 await sheet(page).getByRole('button',{name:'日常聊天中如何谈论星座',exact:true}).click();await expect(sheet(page).locator('[data-explore-term]')).toHaveCount(18);await expect(sheet(page).getByRole('button',{name:'Explore Aries',exact:true})).toHaveCount(1);await expect(sheet(page).getByRole('button',{name:'Explore compatibility',exact:true})).toBeVisible();expect(f.calls).toHaveLength(2);expect(f.calls[1].exclude).toHaveLength(12);
});
