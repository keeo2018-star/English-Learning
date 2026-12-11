import {test,expect,type Page} from '@playwright/test';
import {mockCloud,cloudOrigin,cloudUrl,sampleWord,user} from './helpers/cloud';
import {mkdirSync} from 'node:fs';
import {discoverFixture} from './helpers/discover';
const dir='/workspace/artifacts/noted/full-ux-audit';
const id=(n:number)=>`aaaaaaaa-aaaa-4aaa-8aaa-${String(n).padStart(12,'0')}`;
const collections=['en','fr','es','zh-CN'].map((target,i)=>({id:id(i+1),user_id:user.id,target_language:target,explanation_language:target==='zh-CN'?'en':'zh-CN',proficiency_level:'A1',display_order:i,preferences:{auto_pronunciation:false},created_at:'2026-01-01T00:00:00Z'}));
async function setup(page:Page){
 await page.addInitScript(()=>{Math.random=()=>.5;});
 const rows:Record<string,unknown>[]=['serendipity','trois','beaucoup','aujourd’hui','je voudrais','s’il vous plaît','hola','你好'].map((word,i)=>({...sampleWord,id:id(i+10),word,meaning:i===1?'三':i===2?'很多':'自然的日常表达；根据语境使用。',example:i===1?'J’ai trois livres.':'',collection_id:collections[i===0?0:i<6?1:i===6?2:3].id}));
 await mockCloud(page,r=>{if(r.request().method()==='POST'){const row={...sampleWord,...r.request().postDataJSON()};rows.push(row);return r.fulfill({json:row});}return r.fulfill({json:rows});});
 await page.route(cloudOrigin+'/rest/v1/rpc/noted_collections_snapshot',r=>r.fulfill({json:{version:1,multilingual_enabled:true,learning_ready:true,collections}}));
 await page.route('**/api/ai-dictionary*',r=>r.fulfill({json:{available:false}}));
 await page.route('**/api/collection-reference?*',r=>r.fulfill({json:{sections:[],source:''}}));
 await page.route('**/api/dictionary?*',r=>r.fulfill({json:{word:'serendipity',phonetics:[],chinese:[],english:[],examples:[],synonyms:[]}}));
 await page.route('**/api/collection-lookup',r=>r.fulfill({json:{items:[]}}));
 await page.route(cloudOrigin+'/rest/v1/rpc/discover_action',r=>r.fulfill({status:503,json:{message:'Fixture service unavailable'}}));
}
async function choose(page:Page,name:string){await page.getByRole('button',{name:'Switch learning Collection',exact:true}).click();await page.getByRole('menuitemradio',{name,exact:true}).click();}
async function shot(page:Page,name:string){mkdirSync(dir,{recursive:true});await page.screenshot({path:`${dir}/${process.env.NOTED_AUDIT_BEFORE?'before':'after'}-${process.env.NOTED_WEBKIT?'webkit':'chromium'}-${name}.png`});}
test.beforeEach(async({page})=>{test.skip(!cloudUrl);await setup(page);});
test('French random review progress stays inline and represents available unique items',async({page})=>{
 await page.goto('/review?mode=random');await choose(page,'French');await expect(page.getByRole('progressbar',{name:'Items reviewed'})).toHaveAttribute('max','5');await page.getByRole('button',{name:'Reveal meaning',exact:true}).click();await expect(page.getByRole('button',{name:'Sure',exact:true})).toBeVisible();await page.waitForTimeout(450);await shot(page,'french-review');
 if(process.env.NOTED_AUDIT_BEFORE)return;
 for(const width of [320,375,390,430]){await page.setViewportSize({width,height:844});const p=page.locator('.review-progress');const sizes=await p.evaluate(el=>{const label=el.querySelector('span')!,bar=el.querySelector('progress')!;return {label:label.getBoundingClientRect().height,line:parseFloat(getComputedStyle(label).lineHeight)||parseFloat(getComputedStyle(label).fontSize)*1.5,bar:bar.getBoundingClientRect().width,overflow:document.documentElement.scrollWidth>innerWidth};});expect(sizes.label).toBeLessThanOrEqual(sizes.line+1);expect(sizes.bar).toBeGreaterThan(120);expect(sizes.overflow).toBe(false);}
});
test('Profile language adding does not offer existing languages and remains keyboard accessible',async({page})=>{
 await page.goto('/auth');await expect(page.getByRole('button',{name:'Settings for French'})).toBeVisible();await shot(page,'profile');await page.getByRole('button',{name:'Add a language',exact:true}).click();await shot(page,'add-language');if(process.env.NOTED_AUDIT_BEFORE)return;
 const dialog=page.getByRole('dialog',{name:'Add a language'});await expect(dialog.getByRole('button',{name:'Add French',exact:true})).toHaveCount(0);await expect(dialog.getByRole('button',{name:'Open French settings',exact:true})).toBeVisible();await dialog.getByRole('button',{name:'Open French settings',exact:true}).click();await expect(page.getByRole('dialog',{name:'Language settings'})).toBeVisible();await page.getByRole('button',{name:'Level for French',exact:true}).click();const menu=page.getByRole('menu',{name:'Level for French'});await expect(menu).toBeVisible();const box=(await menu.boundingBox())!;expect(box.x).toBeGreaterThanOrEqual(0);expect(box.x+box.width).toBeLessThanOrEqual(390);await menu.press('Escape');await expect(page.getByRole('button',{name:'Level for French'})).toBeFocused();
});
test('all primary screens fit narrow viewports',async({page})=>{
 for(const width of [320,390,430]){await page.setViewportSize({width,height:844});for(const path of ['/','/add','/review','/library','/discover','/auth']){await page.goto(path);await expect(page.locator('.wb-app-frame')).toBeVisible();await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);if(width===390)await shot(page,path.slice(1)||'home');}}
});

test('Explore retains full meanings, compact categories and complete ordered French numbers despite Library duplicates',async({page})=>{
 await page.route('**/api/ai-explore',r=>{const terms=['serendipity','candid','assess','review','reflect','evaluate'];return r.fulfill({json:{result:{learning_language:'en',explanation_language:'zh-CN',items:terms.map((term,i)=>({term,learning_language:'en',content_type:'word',short_meaning:'保持自然表达并理解语境；这段较长的中文释义应当完整显示，不能被裁剪。',semantic_category:'不同的分类 '+i})),directions:['日常对话']}}});});
 await page.goto('/add');await page.getByRole('button',{name:'Explore with AI',exact:true}).click();let dialog=page.getByRole('dialog',{name:'Explore with AI',exact:true});await dialog.getByRole('textbox',{name:'What would you like to learn or express?',exact:true}).fill('Useful everyday language');await dialog.getByRole('button',{name:'Explore',exact:true}).click();await expect(dialog.locator('[data-explore-term]')).toHaveCount(6);await shot(page,'explore');if(process.env.NOTED_AUDIT_BEFORE)return;
 expect(await dialog.locator('h3').count()).toBeLessThanOrEqual(2);
 for(const width of [320,375,390,430]){await page.setViewportSize({width,height:844});const clipped=await dialog.locator('[data-explore-term] button[aria-expanded] > span').evaluateAll(nodes=>nodes.some(el=>el.scrollHeight>el.clientHeight+1));expect(clipped).toBe(false);expect(await dialog.evaluate(el=>el.scrollWidth>el.clientWidth)).toBe(false);}
 await dialog.getByRole('button',{name:'Close',exact:true}).click();await choose(page,'French');await page.route('**/api/ai-explore',r=>r.fulfill({json:{result:{}}}));await page.getByRole('button',{name:'Explore with AI',exact:true}).click();dialog=page.getByRole('dialog',{name:'Explore with AI',exact:true});await dialog.getByRole('textbox',{name:'What would you like to learn or express?',exact:true}).fill('French numbers 1–100');await dialog.getByRole('button',{name:'Explore',exact:true}).click();await expect(dialog.locator('[data-explore-term]')).toHaveCount(100);expect((await dialog.locator('[data-explore-term]').evaluateAll(nodes=>nodes.slice(0,3).map(el=>el.getAttribute('data-explore-term'))))).toEqual(['un','deux','trois']);await expect(dialog.getByText('Complete reference set · 100 / 100',{exact:true})).toBeVisible();await shot(page,'french-numbers');await dialog.getByRole('button',{name:'Explore quatre-vingt-un',exact:true}).click();await dialog.getByRole('button',{name:'Close',exact:true}).click();await page.getByRole('button',{name:'Explore with AI',exact:true}).click();await expect(dialog.locator('[data-explore-term]')).toHaveCount(100);await expect(dialog.getByRole('button',{name:'Explore quatre-vingt-un',exact:true})).toHaveAttribute('aria-expanded','true');
 await page.route('**/api/ai-explore',r=>r.fulfill({json:{result:{learning_language:'fr',explanation_language:'zh-CN',items:[{term:'payer',learning_language:'fr',content_type:'word',short_meaning:'付款；支付',semantic_category:'日常交流'}],directions:['日常购物']}}}));await dialog.getByRole('textbox',{name:'Ask more',exact:true}).fill('Use these numbers in daily conversations');await dialog.getByRole('button',{name:'Explore follow-up',exact:true}).click();await expect(dialog.locator('[data-explore-term]')).toHaveCount(101);await page.reload();await page.getByRole('button',{name:'Explore with AI',exact:true}).click();await expect(dialog.locator('[data-explore-term]')).toHaveCount(101);await expect(dialog.locator('[data-explore-term]').first()).toHaveAttribute('data-explore-term','un');
});

for(const word of ['trois','aujourd’hui','beaucoup','je voudrais','s’il vous plaît'])test(`French recording failure falls back to fr-FR, preserving ${word}`,async({page})=>{
 await page.route(cloudOrigin+'/rest/v1/words*',r=>r.fulfill({json:[{...sampleWord,id:id(40),collection_id:id(2),word,meaning:'自然的法语表达',example:''}]}));
 await page.addInitScript(()=>{
  const log:{text:string;lang:string;voice?:string}[]=[];Object.assign(window,{frenchSpeech:log});
  Object.defineProperty(window,'SpeechSynthesisUtterance',{configurable:true,value:class{text:string;lang='';voice:{lang:string}|null=null;onstart:(()=>void)|null=null;constructor(text:string){this.text=text;}}});
  Object.defineProperty(window,'speechSynthesis',{configurable:true,value:{getVoices:()=>['en-GB','fr-FR'].map(lang=>({lang,name:lang,voiceURI:lang})),speak:(u:SpeechSynthesisUtterance)=>{log.push({text:u.text,lang:u.lang,voice:u.voice?.lang});queueMicrotask(()=>u.onstart?.({} as SpeechSynthesisEvent));},cancel:()=>{},resume:()=>{},addEventListener:()=>{},removeEventListener:()=>{}}});
  HTMLMediaElement.prototype.play=function(){return Promise.resolve();};HTMLMediaElement.prototype.pause=function(){};
 });
 const native:string[]=[];await page.route('**/api/pronunciation?*',r=>{native.push(r.request().url());return r.fulfill({status:503,body:'Provider fixture failure'});});
 await page.goto('/review');await choose(page,'French');await expect(page.locator('.review-card h2')).toHaveText(word);await page.getByRole('button',{name:'Play pronunciation',exact:true}).click();
 await expect.poll(()=>page.evaluate(()=>(window as unknown as {frenchSpeech:unknown[]}).frenchSpeech.length)).toBe(1);
 expect(await page.evaluate(()=>(window as unknown as {frenchSpeech:unknown[]}).frenchSpeech)).toEqual([{text:word,lang:'fr-FR',voice:'fr-FR'}]);expect(native.some(url=>new URL(url).searchParams.get('language')==='fr')).toBe(true);expect(native.every(url=>!url.includes('uapis'))).toBe(true);
});
test('missing French voice never silently speaks in English; retry state stays compact',async({page})=>{
 await page.addInitScript(()=>{const log:string[]=[];Object.assign(window,{wrongLanguageSpeech:log});Object.defineProperty(window,'speechSynthesis',{configurable:true,value:{getVoices:()=>[{lang:'en-GB',name:'English',voiceURI:'English'}],speak:(u:SpeechSynthesisUtterance)=>log.push(u.lang),cancel:()=>{},addEventListener:()=>{},removeEventListener:()=>{}}});HTMLMediaElement.prototype.play=function(){return Promise.resolve()};HTMLMediaElement.prototype.pause=function(){};});
 await page.goto('/review');await choose(page,'French');await page.getByRole('button',{name:'Play pronunciation',exact:true}).click();await expect(page.getByText('Audio unavailable · retry',{exact:true})).toBeVisible();expect(await page.evaluate(()=>(window as unknown as {wrongLanguageSpeech:string[]}).wrongLanguageSpeech)).toEqual([]);const error=(await page.getByText('Audio unavailable · retry',{exact:true}).boundingBox())!;expect(error.height).toBeLessThan(40);await expect(page.getByRole('button',{name:'Reveal meaning',exact:true})).toBeVisible();
});

test('French Dictionary keeps one compact pronunciation utility and readable content',async({page})=>{
 await page.goto('/library');await choose(page,'French');await page.getByRole('button',{name:'Dictionary for trois',exact:true}).click();const dialog=page.getByRole('dialog');await expect(dialog).toBeVisible();await expect(dialog.getByRole('group',{name:'Pronunciation and grammar'}).getByRole('button')).toHaveCount(1);await expect(dialog.getByRole('button',{name:'UK',exact:true})).toHaveCount(0);await expect(dialog.getByRole('button',{name:'US',exact:true})).toHaveCount(0);await shot(page,'french-dictionary');await dialog.getByRole('button',{name:'Close',exact:true}).click();await expect(page.getByRole('button',{name:'Dictionary for trois',exact:true})).toBeFocused();
});

test('short French answer and Dictionary fit above stable ratings on compact Safari height',async({page})=>{
 await page.setViewportSize({width:390,height:664});await page.route(cloudOrigin+'/rest/v1/words*',r=>r.fulfill({json:[{...sampleWord,id:id(40),collection_id:id(2),word:'beaucoup',meaning:'很多；非常',example:''}]}));await page.goto('/review');await choose(page,'French');await page.getByRole('button',{name:'Reveal meaning',exact:true}).click();const dictionary=page.locator('.wb-review-reference-tools button').first();await expect(dictionary).toBeVisible();const button=(await dictionary.boundingBox())!,study=(await page.locator('.wb-review-study').boundingBox())!,rating=(await page.getByRole('button',{name:'Sure',exact:true}).boundingBox())!,nav=(await page.getByRole('navigation',{name:'Main navigation'}).boundingBox())!;expect(button.y+button.height).toBeLessThanOrEqual(study.y+study.height+1);expect(rating.y+rating.height).toBeLessThan(nav.y);
});

test('shared language picker uses the same restrained menu motion and reduced-motion alternative',async({page})=>{
 await page.emulateMedia({reducedMotion:'no-preference'});await page.goto('/auth');await page.getByRole('button',{name:'Settings for French',exact:true}).click();const trigger=page.getByRole('button',{name:'Level for French',exact:true});await trigger.click();const menu=page.getByRole('menu',{name:'Level for French'});await expect(menu).toHaveCSS('animation-name','wb-menu-open');await expect(menu).toHaveCSS('animation-duration','0.18s');await menu.press('Escape');await expect(trigger).toBeFocused();await expect(page.locator('.language-menu')).toHaveCount(0);await page.emulateMedia({reducedMotion:'reduce'});await trigger.click();await expect(menu).toHaveCSS('animation-name','none');await menu.press('Escape');await expect(page.locator('.language-menu')).toHaveCount(0);
});

test('Discover learning card and progress fit compact mobile screens',async({page})=>{
 const fixture=discoverFixture();fixture.ready();await page.route(cloudOrigin+'/rest/v1/rpc/discover_action',fixture.handler);await page.goto('/discover');await page.getByRole('button',{name:'Reveal meaning',exact:true}).click();await expect(page.getByRole('button',{name:'I know it',exact:true})).toBeVisible();await shot(page,'discover-learning-card');expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});
