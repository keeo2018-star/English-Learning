import { expect, test } from '@playwright/test';
import { cloudOrigin, cloudUrl, mockCloud, sampleWord } from './helpers/cloud';

const pictures = process.env.NOTED_VISUALS_DIR;
const before = process.env.NOTED_VISUAL_BASELINE === '1';
const words = ['understated','callous','expedite','roster','relish','convention','tacky','lucid','subtle','concise','precise','vivid','acute','nimble','astute','clear','exact','terse','incisive','meticulous'];
test.skip(!cloudUrl, 'Requires an isolated authenticated fixture');

test('AI meaning is present from first render and stays in place until generation', async ({page,browserName}) => {
  await page.setViewportSize({width:390,height:844});
  await mockCloud(page,route=>route.fulfill({json:[sampleWord]}));
  let releaseReference!:()=>void, releaseStatus!:()=>void, releaseGeneration!:()=>void;
  const waitingReference=new Promise<void>(resolve=>{releaseReference=resolve;});
  const waitingStatus=new Promise<void>(resolve=>{releaseStatus=resolve;});
  const waitingGeneration=new Promise<void>(resolve=>{releaseGeneration=resolve;});
  let generations=0;
  await page.route('**/api/dictionary?*',async route=>{
    await waitingReference;
    return route.fulfill({json:{word:sampleWord.word,phonetics:[],chinese:[],english:[],examples:[],synonyms:[]}});
  });
  await page.route('**/api/ai-dictionary',async route=>{
    if(route.request().method()==='GET'){
      await waitingStatus;
      return route.fulfill({json:{available:true}});
    }
    if(route.request().postDataJSON().mode==='enrichment-cache')return route.fulfill({json:{available:true,result:null}});
    generations++;
    await waitingGeneration;
    return route.fulfill({json:{result:{word:sampleWord.word,target:'en',explanationLanguage:'zh-CN',aiMeaning:'意外的幸运发现。',usage:'用于出乎意料的发现。'}}});
  });
  await page.goto('/library');
  await page.getByRole('button',{name:'Dictionary for '+sampleWord.word}).click();
  const sheet=page.getByRole('dialog');
  await expect(sheet.getByRole('heading',{name:sampleWord.word})).toBeVisible();
  const button=sheet.getByRole('button',{name:'AI meaning',exact:true});
  if(before){
    await expect(button).toHaveCount(0);
    if(pictures)await page.screenshot({path:`${pictures}/before-${browserName}-ai-button.png`});
    releaseReference();releaseStatus();releaseGeneration();return;
  }
  await expect(button).toBeVisible();
  await expect(button).toBeDisabled();
  const geometry=()=>button.evaluate(node=>{
    const bounds=node.getBoundingClientRect();
    const header=node.closest('dialog')!.querySelector('h2.wb-learning-content')!.getBoundingClientRect();
    return { x:bounds.x-header.x, y:bounds.y-header.bottom, width:bounds.width, height:bounds.height };
  });
  const position=await geometry();
  const surface=button.locator('.wb-button-surface');
  await expect(surface).toHaveCSS('background-color','rgb(193, 255, 50)');
  await expect(surface).toHaveCSS('border-top-width','1px');
  await expect(surface).toHaveCSS('border-top-color','rgb(0, 0, 0)');
  if(pictures)await page.screenshot({path:`${pictures}/after-${browserName}-ai-button.png`});
  releaseReference();releaseStatus();
  await expect(button).toBeEnabled();
  expect(await geometry()).toEqual(position);
  await button.evaluate(node=>{(node as HTMLButtonElement).click();(node as HTMLButtonElement).click();});
  await expect(button).toBeDisabled();
  await expect(button).toContainText('Generating');
  expect(await geometry()).toEqual(position);
  await expect.poll(()=>generations).toBe(1);
  releaseGeneration();
  await expect(sheet.getByText('意外的幸运发现。')).toBeVisible();
  await sheet.getByRole('button',{name:'Close',exact:true}).click();
  await page.getByRole('button',{name:'Dictionary for '+sampleWord.word}).click();
  await expect(sheet.getByText('意外的幸运发现。')).toBeVisible();
  expect(generations).toBe(1);
});

test('twenty Review entries show only eligible examples before grading',async({page,browserName})=>{
  await page.setViewportSize({width:390,height:844});
  await page.emulateMedia({reducedMotion:'reduce'});
  const source=(word:string)=>word==='understated'?'I have always liked understated clothes.':`The report describes the ${word} detail.`;
  const translation=(word:string)=>word==='understated'?'我一向喜欢简朴的衣服。':'该报告表述了清晰的细节。';
  let items=words.map((word,index)=>({...sampleWord,word,id:`22222222-2222-4222-8222-${String(index+1).padStart(12,'0')}`,
    meaning:word==='understated'?'adj. 低调的，不张扬的':'清晰的',example:index%5===1||index%5===2?source(word):'',
    learning_details:index%5===1?{exampleSource:'personal',exampleTranslation:translation(word)}
     :index%5===2?{exampleSource:'dictionary',exampleTranslation:translation(word)}:null,
  }));
  let generated=0, scored=0;
  await mockCloud(page,route=>route.fulfill({json:items}));
  await page.route(cloudOrigin+'/rest/v1/rpc/record_learning_review',route=>{
    const data=route.request().postDataJSON();
    const row=items.find(item=>item.id===data.p_item_id)!;
    items=items.filter(item=>item.id!==row.id);
    scored++;
    return route.fulfill({json:{...row,due_at:data.p_due_at,interval_days:data.p_interval_days,review_state:data.p_review_state}});
  });
  await page.route('**/api/dictionary?*',route=>{
    const word=new URL(route.request().url()).searchParams.get('word')!;
    const index=words.indexOf(word);
    const examples=index%5===0?[{source:source(word),translation:translation(word)}]:[{source:`The word ${word} appears here.`,translation:'另一个无关用法。'}];
    return route.fulfill({json:{word,phonetics:[],chinese:[],english:[],examples,synonyms:[]}});
  });
  await page.route('**/api/ai-dictionary?*',route=>{
    if(route.request().method()!=='GET')generated++;
    const word=new URL(route.request().url()).searchParams.get('q')!;
    return route.fulfill({json:{entry:words.indexOf(word)%5===3?{alternatives:[{english:word,example:source(word),exampleTranslation:translation(word)}]}:null}});
  });
  await page.goto('/review');
  for(const [index,word] of words.entries()){
    await expect(page.getByRole('heading',{name:word,exact:true})).toBeVisible();
    await page.getByRole('button',{name:'Reveal answer'}).click();
    const card=page.locator('.review-card.wb-learning-card');
    const example=card.locator('[data-context-example]');
    if(before){
      await expect(example).toHaveCount(0);
      if(pictures)await page.screenshot({path:`${pictures}/before-${browserName}-review-understated.png`});
      return;
    }
    if(index%5!==4){
      await expect(example.locator('[data-example-source]')).toHaveText(source(word));
      await expect(example.locator('[data-example-translation]')).toHaveText(translation(word));
      await expect(example.locator('mark')).toHaveText(word);
    }else await expect(example).toHaveCount(0);
    if(index===0&&pictures)await page.screenshot({path:`${pictures}/after-${browserName}-review-understated.png`});
    expect(scored).toBe(index);
    await card.getByRole('button',{name:index%2?'Not sure':'Sure',exact:true}).click();
  }
  await expect(page.getByRole('heading',{name:'You’re all caught up.'})).toBeVisible();
  expect(scored).toBe(20);
  expect(generated).toBe(0);
});
