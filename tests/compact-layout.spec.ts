import {expect,test,type Locator} from '@playwright/test';
import {cloudOrigin,cloudUrl,mockCloud,sampleWord,user} from './helpers/cloud';

const baseline=process.env.NOTED_VISUAL_BASELINE==='1';
const photos=process.env.NOTED_VISUALS_DIR;
const english={id:'88888888-8888-4888-8888-888888888881',user_id:user.id,target_language:'en',
  explanation_language:'zh-CN',proficiency_level:'B1',display_order:0,preferences:{},created_at:'2026-01-01T00:00:00Z'};
const french={...english,id:'88888888-8888-4888-8888-888888888882',target_language:'fr',display_order:1};
const row={...sampleWord,collection_id:english.id,meaning:'意外发现'};
async function geometry(locator:Locator){
  return locator.evaluate(el=>{
    const measurement=getComputedStyle(el);
    const rect=el.getBoundingClientRect();
    return {x:rect.x,y:rect.y,w:rect.width,h:rect.height,left:measurement.paddingLeft,right:measurement.paddingRight,
      border:measurement.borderTopWidth,focus:measurement.outlineStyle,bg:measurement.backgroundColor};
  });
}

test.skip(!cloudUrl,'Requires an isolated authenticated fixture');
for(const width of [320,375,390,430,1440]){
  test(`Compact Add, Dictionary and Profile at ${width}px`,async({page,browserName})=>{
    await page.setViewportSize({width,height:844});
    await mockCloud(page,route=>route.fulfill({json:[row]}));
    await page.route(cloudOrigin+'/rest/v1/rpc/noted_collections_snapshot',route=>route.fulfill({
      json:{version:1,multilingual_enabled:true,learning_ready:true,collections:[english,french]},
    }));
    await page.route(cloudOrigin+'/rest/v1/rpc/learning_collection_calendar',route=>route.fulfill({json:{days:[],tracking_since:'2020-01-01T00:00:00Z'}}));
    await page.route('**/api/smart-add/meaning',route=>route.fulfill({json:{meaning:'冷静镇定',source:'dictionary'}}));
    await page.route('**/api/dictionary?*',route=>route.fulfill({json:{word:sampleWord.word,phonetics:[],chinese:[],english:[],examples:[],synonyms:[]}}));
    await page.route('**/api/ai-dictionary',route=>route.fulfill({json:route.request().method()==='GET'?{available:true}:{available:true,result:{
      word:sampleWord.word,target:'en',explanationLanguage:'zh-CN',aiMeaning:'意外的幸运发现。',
      comparisons:[],collocations:[{expression:'a moment of serendipity',explanation:'一次意外收获'}],contexts:['用于形容不经意间的发现。'],
      usage:'常作不可数名词。',usageExample:'It was pure serendipity.',usageExampleTranslation:'这纯属机缘巧合。',
    }}}));
    const capture=async(name:string,at?:Locator)=>{
      if(!photos||width!==390)return;
      if(at)await at.scrollIntoViewIfNeeded();
      await page.screenshot({path:`${photos}/${baseline?'before':'after'}-${browserName}-${name}.png`});
    };
    await page.goto('/add');
    const query=page.getByRole('combobox',{name:'Word or phrase'});
    await query.fill('collected');
    const card=page.getByRole('region',{name:'Vocabulary card preview'});
    const meaning=page.getByRole('textbox',{name:'Meaning',exact:true});
    await meaning.fill('冷静镇定');
    const translate=page.getByRole('button',{name:'Translate with AI',exact:true});
    await expect(translate).toBeVisible();
    await capture('add',card);
    const type=baseline?page.getByLabel('Content type',{exact:true}):page.getByRole('button',{name:'Content type',exact:true});
    const withSurface=baseline?type:type.locator('.wb-picker-value');
    const measurements:Record<string,unknown>={width,browserName,type:await geometry(withSurface)};
    if(!baseline){
      const surface=translate.locator('.wb-button-surface');
      await expect(surface).toHaveCSS('background-color','rgb(193, 255, 50)');
      await expect(surface).toHaveCSS('border-top-width','1px');
      if(browserName==='webkit')await type.tap();else await type.click();
      const menu=page.getByRole('menu',{name:'Content type'});
      await expect(menu.getByRole('menuitemradio',{name:'Word',exact:true})).toHaveCount(1);
      await expect(menu.getByRole('menuitemradio',{name:'Expression',exact:true})).toHaveCount(1);
      const bounds=await geometry(menu);
      expect(bounds.x).toBeGreaterThanOrEqual(0);
      expect(bounds.x+bounds.w).toBeLessThanOrEqual(width);
      await capture('dropdown');
      const expression=menu.getByRole('menuitemradio',{name:'Expression',exact:true});
      if(browserName==='webkit')await expression.tap();else await expression.click();
      await expect(type).toHaveCSS('outline-style','none');
      await expect(meaning).toHaveValue('冷静镇定');
      await type.press('ArrowDown');
      await expect(menu).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(type).toHaveCSS('outline-style','solid');
      await query.fill('a long expression worth keeping in the language notebook');
      await expect(card.getByRole('heading',{name:/a long expression/})).toBeVisible();
      expect(await card.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
      const title=await geometry(card.getByRole('heading',{name:/a long expression/}));
      const edit=await geometry(card.getByRole('button',{name:'Edit vocabulary'}));
      const speaker=await geometry(card.getByRole('button',{name:'Play pronunciation'}));
      expect(title.x+title.w).toBeLessThanOrEqual(speaker.x);
      expect(speaker.x+speaker.w).toBeLessThanOrEqual(edit.x);
    } else {
      measurements.options=await type.locator('option').allTextContents();
    }

    await page.goto('/library');
    await page.getByRole('button',{name:'Dictionary for serendipity'}).click();
    const notes=page.getByRole('region',{name:'AI learning notes'});
    await expect(notes.getByText('Collocations',{exact:true})).toBeVisible();
    if(!baseline){
      await expect(notes.getByText('这纯属机缘巧合。')).toBeVisible();
      await expect(notes.locator('.wb-word-highlight')).toHaveText('serendipity');
    }
    await capture('learning-notes',notes);

    await page.goto('/auth');
    await page.getByRole('button',{name:'Edit order',exact:true}).click();
    const done=page.getByRole('button',{name:'Done',exact:true});
    const doneSurface=baseline?done:done.locator('.wb-button-surface');
    const doneStyle=await geometry(doneSurface);
    measurements.done=doneStyle;
    if(!baseline){
      expect(doneStyle.h).toBeGreaterThanOrEqual(32);
      expect(parseFloat(doneStyle.left)).toBeGreaterThanOrEqual(12);
      expect(parseFloat(doneStyle.right)).toBeGreaterThanOrEqual(12);
      expect((await geometry(done)).h).toBeGreaterThanOrEqual(44);
    }
    await capture('profile',done);
    const calendar=page.getByRole('button',{name:'Calendar language',exact:true});
    if(!await calendar.isVisible())await page.getByText('Learning calendar',{exact:true}).click();
    const segments=page.getByRole('group',{name:'Calendar activity'});
    const languageHeight=await geometry(baseline?calendar:calendar.locator('.wb-picker-value'));
    const segmentHeight=await geometry(segments);
    measurements.calendar={dropdown:languageHeight.h,segmented:segmentHeight.h};
    if(!baseline){
      expect(languageHeight.h).toBe(38);
      expect(segmentHeight.h).toBe(44);
      expect(Math.abs(languageHeight.y+19-(segmentHeight.y+22))).toBeLessThan(1);
      expect(await segments.evaluate(el=>parseFloat(getComputedStyle(el).borderTopWidth)+parseFloat(getComputedStyle(el).borderBottomWidth))).toBe(6);
    }
    await capture('calendar',segments);
    console.log(JSON.stringify(measurements));
  });
}

test('same-spelling choices retain the selected sense across regeneration',async({page})=>{
  await mockCloud(page,route=>route.fulfill({json:[]}));
  await page.route('**/api/ai-dictionary',route=>route.fulfill({json:route.request().method()==='GET'?{available:true}:{result:{
    ambiguous:true,candidates:[
      {id:'collected-v',english:'collected',partOfSpeech:'verb',meaning:'已收集',source:'ai'},
      {id:'collected-adj',english:'collected',partOfSpeech:'adjective',meaning:'冷静镇定',source:'ai'},
    ],
  }}}));
  await page.goto('/add');
  await page.getByRole('combobox',{name:'Word or phrase'}).fill('collected');
  const meaning=page.getByRole('textbox',{name:'Meaning',exact:true});
  await meaning.fill('我的释义');
  await page.getByRole('button',{name:'Translate with AI',exact:true}).click();
  await expect(meaning).toHaveValue('我的释义');
  await expect(page.getByRole('button',{name:/collected.*verb/})).toBeVisible();
  await page.getByRole('button',{name:/collected.*adjective/}).click();
  await expect(meaning).toHaveValue('冷静镇定');
  const regenerate=page.getByRole('button',{name:'Regenerate with AI',exact:true});
  await Promise.all([
    page.waitForResponse(response=>response.url().endsWith('/api/ai-dictionary')&&response.request().method()==='POST'),
    regenerate.click(),
  ]);
  await expect(regenerate).toBeEnabled();
  await expect(page.getByRole('button',{name:/collected.*adjective/})).toHaveAttribute('aria-pressed','true');
  await expect(meaning).toHaveValue('冷静镇定');
});
