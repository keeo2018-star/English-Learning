import {test,expect,type Page} from '@playwright/test';
import {mockCloud,cloudUrl,cloudOrigin,sampleWord,user} from './helpers/cloud';
const id=(n:number)=>`aaaaaaaa-aaaa-4aaa-8aaa-${String(n).padStart(12,'0')}`;
const en={id:id(1),user_id:user.id,target_language:'en',explanation_language:'zh-CN',proficiency_level:'B1',display_order:0,preferences:{auto_pronunciation:false},created_at:'2026-01-01T00:00:00Z'};
const fr={...en,id:id(2),target_language:'fr',display_order:1};
async function setup(page:Page,{word='calm',meaning='平静的；镇定的',long=false,example=true,count=2}={}){
 const sentence=long?`Stay ${word} while you consider the situation and listen carefully to everyone involved. `.repeat(9):`She stayed ${word} during the meeting.`;
 const translation=long?'在考虑情况、认真听取各方意见时保持冷静。'.repeat(18):'开会时她保持冷静。';
 const rows:Record<string,unknown>[]=Array.from({length:count},(_,i)=>({...sampleWord,id:id(10+i),word:i?'steady':word,meaning:i?'稳定的':meaning,example:example?i?'The pace was steady.':sentence:'',example_source:'personal',learning_details:{exampleSource:'personal',exampleTranslation:i?'速度很稳定。':translation},collection_id:en.id}));
 rows.push({...sampleWord,id:id(30),word:'calme',meaning:'平静的',example:'',collection_id:fr.id});
 const ratings:Record<string,unknown>[]=[],inserts:Record<string,unknown>[]=[];let ratingFailure=false,saveFailure=false,delay=0;
 await mockCloud(page,async route=>{const req=route.request(),query=new URL(req.url()).searchParams,requested=query.get('id')?.replace(/^eq\./,'');
  if(req.method()==='POST'){const body=req.postDataJSON();inserts.push(body);if(delay)await new Promise(resolve=>setTimeout(resolve,delay));if(saveFailure)return route.fulfill({status:503,json:{message:'Could not save this vocabulary.'}});rows.unshift({...body,id:body.id||crypto.randomUUID()});return route.fulfill({json:rows[0]});}
  if(req.method()==='PATCH'){const row=rows.find(row=>row.id===requested)!;Object.assign(row,req.postDataJSON());return route.fulfill({json:row});}
  return route.fulfill({json:requested?rows.find(r=>r.id===requested)||null:rows});
 });
 await page.route(cloudOrigin+'/rest/v1/rpc/noted_collections_snapshot',r=>r.fulfill({json:{version:1,multilingual_enabled:true,learning_ready:true,collections:[en,fr]}}));
 await page.route(cloudOrigin+'/rest/v1/rpc/record_learning_review',async r=>{const body=r.request().postDataJSON();ratings.push(body);if(delay)await new Promise(resolve=>setTimeout(resolve,delay));if(ratingFailure)return r.fulfill({status:503,json:{message:'Could not save review. Please retry.'}});const row=rows.find(row=>row.id===body.p_item_id)!;Object.assign(row,{review_state:body.p_review_state,due_at:body.p_due_at,interval_days:body.p_interval_days});return r.fulfill({json:row});});
 await page.route('**/api/dictionary?*',r=>{const term=new URL(r.request().url()).searchParams.get('word')||word;return r.fulfill({json:{word:term,phonetics:[],chinese:['平静的'],english:[],examples:[],synonyms:[]}});});
 await page.route('**/api/ai-dictionary*',r=>{if(r.request().method()==='GET')return r.fulfill({json:{available:true}});const input=r.request().postDataJSON();if(input.mode==='connections-cache')return r.fulfill({json:{result:{word:input.word,target:input.target,explanationLanguage:input.explanation,selected_sense:input.selectedSense,candidates:[{term:'serene',short_meaning:'安详的；宁静的',relation:'similar',reason:'表示同类平静状态，但语气有所区别。',comparable:true,item_type:'word'}]}}});return r.fulfill({json:{result:null}});});
 await page.addInitScript(({owner,entries})=>{Math.random=()=>.5;localStorage.setItem('noted-review-session-v1:'+owner,JSON.stringify({version:1,id:'fixture-session',account:owner,queue:entries.map((entry,index)=>({id:entry.id,direction:'forward',eventId:'review-event-'+index})),completed:[],startedAt:new Date().toISOString()}));},{owner:user.id,entries:rows.filter(row=>row.collection_id===en.id)});
 return {ratings,inserts,rows,failRating:(value:boolean)=>ratingFailure=value,failSave:(value:boolean)=>saveFailure=value,delay:(ms:number)=>delay=ms};
}

const shots=process.env.NOTED_GLOBAL_SHOTS;
test.beforeEach(()=>test.skip(!cloudUrl));
for(const width of [320,375,390,430,768,1280])test(`stable Review controls and scrollable long content at ${width}px`,async({page})=>{
 await page.setViewportSize({width,height:width===320?568:844});await setup(page,{long:true,word:'pot calling the kettle black'});await page.goto('/review');
 const reveal=page.getByRole('button',{name:/Reveal (meaning|answer)/,exact:true});await expect(reveal).toBeVisible();await page.evaluate(()=>document.fonts.ready);await page.evaluate(()=>Promise.all(document.getAnimations().map(a=>a.finished.catch(()=>{}))));const before=await reveal.boundingBox();
 if(shots&&width===390)await page.screenshot({animations:'disabled',path:shots+'/review-before-reveal.png'});
 await reveal.click();await expect(page.getByRole('button',{name:'Sure',exact:true})).toBeVisible();
 if(shots&&width===390)await page.screenshot({animations:'disabled',path:shots+'/review-revealed.png'});
 if(process.env.NOTED_BEFORE)return;
 await page.evaluate(()=>Promise.all(document.getAnimations().map(a=>a.finished.catch(()=>{}))));const after=await page.getByRole('button',{name:'Sure',exact:true}).boundingBox(),nav=await page.getByRole('navigation',{name:'Main navigation'}).boundingBox();
 expect(Math.abs(before!.y-after!.y)).toBeLessThan(2);expect(after!.y+after!.height).toBeLessThanOrEqual(nav!.y-8);
 const study=page.getByRole('region',{name:'Vocabulary and answer'});expect(await study.evaluate(el=>el.scrollHeight>el.clientHeight)).toBe(true);
 await study.evaluate(el=>el.scrollTop=el.scrollHeight);await expect(page.getByRole('button',{name:'Sure',exact:true})).toBeInViewport();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 await page.getByRole('button',{name:'Sure',exact:true}).click();await expect(page.locator('.review-card h2')).toHaveText('steady');expect(await study.evaluate(el=>el.scrollTop)).toBe(0);
});
test('inline highlight, reduced motion and Dictionary scroll preservation',async({page})=>{
 await page.setViewportSize({width:390,height:844});await page.emulateMedia({reducedMotion:'reduce'});await setup(page);await page.goto('/review');await page.getByRole('button',{name:/Reveal (meaning|answer)/}).click();
 if(!process.env.NOTED_BEFORE){const emphasis=page.locator('[data-context-example] .wb-word-highlight').first();await expect(emphasis).toHaveCSS('font-weight','700');await expect(emphasis).toHaveCSS('background-color','rgb(193, 255, 50)');expect(await emphasis.evaluate(el=>el.tagName)).toBe('MARK');}
 const study=page.locator('.wb-review-study');if(!process.env.NOTED_BEFORE)await study.evaluate(el=>el.scrollTop=el.scrollHeight);
 await page.getByRole('button',{name:'Dictionary for calm',exact:true}).click();const dialog=page.getByRole('dialog',{name:'Dictionary',exact:true});await expect(dialog).toBeVisible();if(shots)await page.screenshot({animations:'disabled',path:shots+'/dictionary.png'});await dialog.getByRole('button',{name:'Close',exact:true}).click();await expect(page.locator('.review-ratings')).toBeVisible();
});
for(const mode of ['due','random'])test(`short word centres and large text preserves fixed ${mode} controls`,async({page})=>{
 await setup(page,{example:false});await page.setViewportSize({width:375,height:667});await page.emulateMedia({reducedMotion:'reduce'});await page.goto(mode==='due'?'/review':'/review?mode=random');
 const study=page.locator('.wb-review-study');await expect(study).toBeVisible();await page.evaluate(()=>document.fonts.ready);
 await expect.poll(()=>study.evaluate(el=>{const region=el.getBoundingClientRect(),body=el.querySelector('.wb-review-study-content')!.getBoundingClientRect(),css=getComputedStyle(el),top=parseFloat(css.paddingTop),bottom=parseFloat(css.paddingBottom);return Math.abs(region.y+top+(region.height-top-bottom)/2-body.y-body.height/2);})).toBeLessThan(2);
 await page.evaluate(()=>document.documentElement.style.fontSize='22px');const before=await page.getByRole('button',{name:'Reveal meaning',exact:true}).boundingBox();await page.getByRole('button',{name:'Reveal meaning',exact:true}).click();const sure=await page.getByRole('button',{name:'Sure',exact:true}).boundingBox(),nav=await page.getByRole('navigation',{name:'Main navigation'}).boundingBox();expect(Math.abs(before!.y-sure!.y)).toBeLessThan(2);expect(sure!.y+sure!.height).toBeLessThan(nav!.y);expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});
