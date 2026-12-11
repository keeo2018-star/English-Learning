import {test,expect} from '@playwright/test';
import {readFileSync,existsSync,mkdirSync,writeFileSync} from 'node:fs';
import {mockCloud,cloudOrigin,cloudUrl,sampleWord,user} from './helpers/cloud';
const words=['trois','aujourd’hui','beaucoup','je voudrais','s’il vous plaît'];
const id=(n:number)=>`aaaaaaaa-aaaa-4aaa-8aaa-${String(n).padStart(12,'0')}`;
for(const [index,word] of words.entries())test(`real French MP3 decodes and advances the Review player: ${word}`,async({page,browserName})=>{
 const file=process.env.NOTED_FRENCH_AUDIO_DIR+'/'+index+'.mp3';test.skip(!cloudUrl||!process.env.NOTED_FRENCH_AUDIO_DIR||!existsSync(file),'Requires separately retrieved real French audio; no synthetic media playback stub.');
 await mockCloud(page,r=>r.fulfill({json:[{...sampleWord,collection_id:id(2),word,meaning:'法语语音测试',example:''}]}));
 await page.route(cloudOrigin+'/rest/v1/rpc/noted_collections_snapshot',r=>r.fulfill({json:{version:1,multilingual_enabled:true,learning_ready:true,collections:['en','fr'].map((target,i)=>({id:id(i+1),user_id:user.id,target_language:target,explanation_language:'zh-CN',proficiency_level:'A1',display_order:i,preferences:{auto_pronunciation:false},created_at:'2026-01-01T00:00:00Z'}))}}));
 await page.addInitScript(()=>{
  const players:HTMLMediaElement[]=[];Object.assign(window,{frenchRealPlayers:players,frenchAudioReady:0});
  const play=HTMLMediaElement.prototype.play;HTMLMediaElement.prototype.play=function(){if(this.src.startsWith('blob:'))players.push(this);return play.call(this);};
  const create=URL.createObjectURL;URL.createObjectURL=function(blob){Object.assign(window,{frenchAudioReady:(window as unknown as {frenchAudioReady:number}).frenchAudioReady+1});return create.call(this,blob);};
 });
 await page.route('**/api/pronunciation?*',r=>new URL(r.request().url()).searchParams.get('language')==='fr'?r.fulfill({contentType:'audio/mpeg',body:readFileSync(file)}):r.fulfill({status:503,body:'No English fixture'}));
 await page.goto('/review');await page.getByRole('button',{name:'Switch learning Collection',exact:true}).click();await page.getByRole('menuitemradio',{name:'French',exact:true}).click();await expect(page.locator('.review-card h2')).toHaveText(word);
 await expect.poll(()=>page.evaluate(()=>(window as unknown as {frenchAudioReady:number}).frenchAudioReady)).toBeGreaterThan(0);
 await page.getByRole('button',{name:'Play pronunciation',exact:true}).click();
 const state=()=>page.evaluate(()=>(window as unknown as {frenchRealPlayers:HTMLMediaElement[]}).frenchRealPlayers.map(player=>({time:player.currentTime,duration:player.duration,ready:player.readyState,error:player.error?.code||null})));
 await expect.poll(async()=>(await state()).some(row=>row.time>.03&&row.duration>.1&&row.ready>=2&&row.error===null)).toBe(true);
 if(process.env.NOTED_FRENCH_AUDIO_EVIDENCE){mkdirSync(process.env.NOTED_FRENCH_AUDIO_EVIDENCE,{recursive:true});writeFileSync(`${process.env.NOTED_FRENCH_AUDIO_EVIDENCE}/${browserName}-${index}.json`,JSON.stringify({word,sourceFile:file,playback:await state()},null,2));}
});
