import {test,expect,type Page} from '@playwright/test';
import {mockCloud,cloudUrl,cloudOrigin,user} from './helpers/cloud';
test.use({hasTouch:true});
const words=['statistic','station','stationary','statue','status'];
async function setup(page:Page,multilingual=false){
 await mockCloud(page,route=>route.fulfill({json:[]}));
 await page.route('**/api/smart-add/suggestions?*',route=>route.fulfill({json:{suggestions:words.map(word=>({word}))}}));
 await page.route('**/api/dictionary?*',route=>route.fulfill({json:{word:'statistic',phonetics:[],chinese:[],english:[],examples:[],synonyms:[]}}));
 await page.addInitScript(()=>{
  const trace:unknown[]=[];Object.assign(window,{tapTrace:trace});
  for(const type of ['pointerdown','pointerup','pointercancel','gotpointercapture','lostpointercapture','touchstart','touchend','blur','click'])document.addEventListener(type,event=>{const e=event as PointerEvent,target=event.target as HTMLElement;trace.push({type,target:target.closest('button')?.textContent||target.getAttribute('aria-label')||target.tagName,pointer:e.pointerType,expanded:document.querySelector('[role=combobox]')?.getAttribute('aria-expanded')});},true);
 });
 if(multilingual){const base={user_id:user.id,explanation_language:'zh-CN',proficiency_level:'A2',preferences:{},created_at:'2026-01-01T00:00:00Z'};await page.route(cloudOrigin+'/rest/v1/rpc/noted_collections_snapshot',route=>route.fulfill({json:{version:1,multilingual_enabled:true,learning_ready:true,collections:[{...base,id:'88888888-8888-4888-8888-888888888881',target_language:'en',display_order:0},{...base,id:'88888888-8888-4888-8888-888888888882',target_language:'fr',display_order:1}]}}));}
 await page.goto('/add');
}
async function suggestions(page:Page){const input=page.getByRole('combobox',{name:'Word or phrase'});await input.fill('sta');await input.focus();await expect(page.getByRole('option')).toHaveCount(5);return input;}
test.skip(!cloudUrl,'Isolated fixture; no production writes.');
test('native first-suggestion taps above the camera never open acquisition',async({page},testInfo)=>{
 await page.setViewportSize({width:390,height:844});await setup(page);
 for(let n=0;n<12;n++){
  const input=await suggestions(page),first=page.getByRole('option',{name:'statistic',exact:true});const row=(await first.boundingBox())!,camera=(await page.locator('button[aria-label="Scan text from photo"]').boundingBox())!;
  await testInfo.attach(`geometry-${n}`,{body:JSON.stringify({row,camera}),contentType:'application/json'});
  await page.touchscreen.tap(Math.max(row.x+2,Math.min(row.x+row.width-2,camera.x+camera.width/2)),row.y+Math.min(row.height/2,22));
  const trace=await page.evaluate(()=>(window as unknown as {tapTrace:unknown[]}).tapTrace);await testInfo.attach(`events-${n}`,{body:JSON.stringify(trace),contentType:'application/json'});
  await expect(page.getByRole('dialog',{name:'Scan text from photo',exact:true})).toHaveCount(0);await expect(input).toHaveValue('statistic');await expect(page.getByRole('listbox')).toHaveCount(0);await expect(input).toBeFocused();
 }
});
test('blur between pointerdown and pointerup cannot remove a pressed suggestion',async({page})=>{
 await setup(page);const input=await suggestions(page),first=page.getByRole('option',{name:'statistic',exact:true});
 const rect=(await first.boundingBox())!,point={clientX:rect.x+20,clientY:rect.y+20};
 await first.dispatchEvent('pointerdown',{pointerId:9,pointerType:'touch',...point,isPrimary:true,bubbles:true,button:0});await input.evaluate(el=>(el as HTMLTextAreaElement).blur());
 await expect(first).toBeVisible();await first.dispatchEvent('pointerup',{pointerId:9,pointerType:'touch',...point,isPrimary:true,bubbles:true,button:0});
 await expect(first).toBeVisible();await first.dispatchEvent('click',{detail:1,bubbles:true});await expect(input).toHaveValue('statistic');await expect(page.getByRole('listbox')).toHaveCount(0);await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('a delayed compatibility click at the photo button coordinate is consumed by the original option',async({page},testInfo)=>{
 await setup(page);const input=await suggestions(page),first=page.getByRole('option',{name:'statistic',exact:true});const row=(await first.boundingBox())!,camera=(await page.locator('button[aria-label="Scan text from photo"]').boundingBox())!;
 const point={clientX:camera.x+camera.width/2,clientY:Math.max(row.y+2,Math.min(row.y+row.height-2,camera.y+camera.height/2))};
 await first.dispatchEvent('pointerdown',{pointerId:11,pointerType:'touch',...point,button:0,bubbles:true});await first.dispatchEvent('pointerup',{pointerId:11,pointerType:'touch',...point,button:0,bubbles:true});
 const hit=await page.evaluate(point=>{const target=document.elementFromPoint(point.clientX,point.clientY)!;const label=target.closest('button')?.getAttribute('aria-label')||target.closest('button')?.textContent;target.dispatchEvent(new MouseEvent('click',{...point,detail:1,bubbles:true,cancelable:true}));return label;},point);
 await testInfo.attach('compatibility-click-target',{body:JSON.stringify({hit,point}),contentType:'application/json'});
 await expect(page.getByRole('dialog',{name:'Scan text from photo',exact:true})).toHaveCount(0);await expect(input).toHaveValue('statistic');
});

for(const width of [320,375,390,430])test(`native first, middle, last and edge taps remain exact at ${width}px`,async({page})=>{
 await page.setViewportSize({width,height:844});await setup(page);let filePickers=0;page.on('filechooser',()=>filePickers++);
 for(const [index,edge] of [[0,'left'],[2,'center'],[4,'right'],[0,'right'],[4,'left']] as const){const input=await suggestions(page),row=page.getByRole('option').nth(index);await row.scrollIntoViewIfNeeded();const r=(await row.boundingBox())!;await page.touchscreen.tap(edge==='left'?r.x+2:edge==='right'?r.x+r.width-2:r.x+r.width/2,r.y+r.height/2);await expect(input).toHaveValue(words[index]);await expect(page.getByRole('dialog')).toHaveCount(0);await expect(input).toBeFocused();}
 expect(filePickers).toBe(0);
});
test('scroll and pointer cancellation do not choose a word or activate acquisition',async({page})=>{
 await setup(page);const input=await suggestions(page),list=page.getByRole('listbox');await list.evaluate(el=>(el as HTMLElement).style.maxHeight='112px');
 const first=page.getByRole('option').first(),r=(await first.boundingBox())!,point={clientX:r.x+20,clientY:r.y+20};
 await first.dispatchEvent('pointerdown',{pointerType:'touch',pointerId:21,button:0,...point});await first.dispatchEvent('pointermove',{pointerType:'touch',pointerId:21,button:0,...point,clientY:point.clientY+30});await first.dispatchEvent('pointerup',{pointerType:'touch',pointerId:21,button:0,...point});await first.dispatchEvent('click',{detail:1,bubbles:true});await expect(input).toHaveValue('sta');
 await first.dispatchEvent('pointerdown',{pointerType:'touch',pointerId:22,button:0,...point});await first.dispatchEvent('pointercancel',{pointerType:'touch',pointerId:22});await first.dispatchEvent('click',{detail:1,bubbles:true});await expect(input).toHaveValue('sta');
 await list.evaluate(el=>el.scrollTop=el.scrollHeight);const last=page.getByRole('option').last(),l=(await last.boundingBox())!;await page.touchscreen.tap(l.x+l.width/2,l.y+l.height/2);await expect(input).toHaveValue('status');await expect(page.getByRole('dialog')).toHaveCount(0);
});
test('keyboard viewport changes during a press do not move or unmount its target',async({page})=>{
 await page.setViewportSize({width:390,height:844});await setup(page);const input=await suggestions(page),first=page.getByRole('option').first(),r=(await first.boundingBox())!,point={clientX:r.x+20,clientY:r.y+20};
 await first.dispatchEvent('pointerdown',{pointerType:'touch',pointerId:23,button:0,...point});await page.evaluate(()=>{Object.defineProperty(visualViewport,'height',{configurable:true,get:()=>250});visualViewport!.dispatchEvent(new Event('resize'));});await input.evaluate(el=>(el as HTMLTextAreaElement).blur());
 await expect(first).toBeVisible();const next=(await first.boundingBox())!;expect(Math.abs(next.y-r.y)).toBeLessThan(1);await first.dispatchEvent('pointerup',{pointerType:'touch',pointerId:23,button:0,...point});await first.dispatchEvent('click',{detail:1,bubbles:true});await expect(input).toHaveValue('statistic');await expect(page.getByRole('listbox')).toHaveCount(0);await expect(page.getByRole('dialog')).toHaveCount(0);await input.fill('sta');await input.focus();await expect(page.getByRole('option')).toHaveCount(5);const list=(await page.getByRole('listbox').boundingBox())!;expect(list.y+list.height).toBeLessThanOrEqual(250);
});
test('fast edits and Chinese composition discard obsolete suggestions without submitting',async({page})=>{
 await setup(page);const input=await suggestions(page);await input.fill('station');await input.fill('s');await expect(page.getByRole('listbox')).toHaveCount(0);await input.fill('sta');await expect(page.getByRole('option')).toHaveCount(5);
 await input.dispatchEvent('compositionstart',{data:''});await input.evaluate(node=>{const el=node as HTMLTextAreaElement;Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value')!.set!.call(el,'tong ji');el.dispatchEvent(new InputEvent('input',{bubbles:true,isComposing:true,data:'tong ji'}));});await expect(page.getByRole('listbox')).toHaveCount(0);await input.dispatchEvent('keydown',{key:'Enter',isComposing:true,keyCode:229});await expect(input).toHaveValue('tong ji');await expect(page.getByRole('dialog')).toHaveCount(0);
 await input.evaluate(node=>{const el=node as HTMLTextAreaElement;Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value')!.set!.call(el,'统计');el.dispatchEvent(new CompositionEvent('compositionend',{bubbles:true,data:'统计'}));});await expect(input).toHaveValue('统计');await expect(page.getByRole('listbox')).toHaveCount(0);
});
test('keyboard selection and intentional quick actions work after closing suggestions',async({page})=>{
 await setup(page);const input=await suggestions(page);await expect(page.locator('button[aria-label="Scan text from photo"]')).toBeDisabled();await input.press('ArrowDown');await input.press('ArrowDown');await input.press('Enter');await expect(input).toHaveValue('station');await expect(page.getByRole('dialog')).toHaveCount(0);
 await page.getByRole('button',{name:'Scan text from photo',exact:true}).click();const sheet=page.getByRole('dialog',{name:'Scan text from photo',exact:true});await expect(sheet).toBeVisible();const [picker]=await Promise.all([page.waitForEvent('filechooser'),sheet.getByLabel('Choose an image',{exact:true}).click()]);await picker.setFiles([]);await sheet.getByRole('button',{name:'Cancel',exact:true}).click();
 await page.getByRole('button',{name:'Voice input',exact:true}).click();await expect(page.getByRole('dialog',{name:'Voice input',exact:true})).toBeVisible();await page.getByRole('dialog').getByRole('button',{name:'Close',exact:true}).click();
 await page.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:{readText:async()=> 'clipboard expression'}}));await page.reload();await expect(input).toHaveValue('');await page.getByRole('button',{name:'Paste from clipboard',exact:true}).click();await expect(input).toHaveValue('clipboard expression');
});
test('language switching removes old English suggestions and retains Collection drafts',async({page})=>{
 await setup(page,true);const input=await suggestions(page);await page.getByRole('button',{name:'Switch learning Collection',exact:true}).click();await page.getByRole('menuitemradio',{name:'French',exact:true}).click();await expect(page.getByRole('listbox',{name:'English suggestions'})).toHaveCount(0);await input.fill('bonjour');await page.getByRole('button',{name:'Switch learning Collection',exact:true}).click();await page.getByRole('menuitemradio',{name:'English',exact:true}).click();await expect(input).toHaveValue('sta');await input.focus();await expect(page.getByRole('option')).toHaveCount(5);
});
test('late autocomplete responses cannot replace a newer query or resurrect a cleared list',async({page})=>{
 await setup(page);let release=()=>{},started=false,finished=false;const gate=new Promise<void>(resolve=>release=resolve);
 await page.route('**/api/smart-add/suggestions?*',async route=>{
  if(new URL(route.request().url()).searchParams.get('q')==='old'){started=true;await gate;await route.fulfill({json:{suggestions:[{word:'older'}]}}).catch(()=>{});finished=true;}
  else await route.fulfill({json:{suggestions:[{word:'newer'}]}});
 });const input=page.getByRole('combobox',{name:'Word or phrase'});await input.fill('old');await expect.poll(()=>started).toBe(true);await input.fill('new');await expect(page.getByRole('option',{name:'newer',exact:true})).toBeVisible();release();await expect.poll(()=>finished).toBe(true);await expect(page.getByRole('option')).toHaveCount(1);await expect(page.getByRole('option',{name:'newer',exact:true})).toBeVisible();await page.getByRole('button',{name:'Clear input',exact:true}).click();await expect(input).toHaveValue('');await expect(page.getByRole('listbox')).toHaveCount(0);
});
test('touching dropdown padding cannot pass through to acquisition controls',async({page})=>{
 await setup(page);const input=await suggestions(page),list=page.getByRole('listbox'),r=(await list.boundingBox())!,first=(await page.getByRole('option').first().boundingBox())!;
 await page.touchscreen.tap(r.x+3,first.y+first.height/2);await expect(input).toHaveValue('sta');await expect(list).toBeVisible();await expect(page.getByRole('dialog')).toHaveCount(0);
 await page.touchscreen.tap(r.x+r.width/2,r.y+3);await expect(input).toHaveValue('sta');await expect(list).toBeVisible();await expect(page.getByRole('dialog')).toHaveCount(0);
});
