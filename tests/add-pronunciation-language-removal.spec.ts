import { expect, test } from '@playwright/test';
import { cloudOrigin, cloudUrl, mockCloud, user } from './helpers/cloud';

test.skip(!cloudUrl, 'Requires a signed-in fixture');

test('Add plays the expression shown in the preview without submitting the form', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => {
    const spoken: string[] = [];
    const target = new EventTarget();
    Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: {
      getVoices: () => [{ name: 'English UK', lang: 'en-GB', voiceURI: 'fixture' }],
      speak: (utterance: SpeechSynthesisUtterance) => spoken.push(utterance.text),
      cancel: () => {},
      addEventListener: target.addEventListener.bind(target),
      removeEventListener: target.removeEventListener.bind(target),
    }});
    Object.defineProperty(window, 'SpeechSynthesisUtterance', { configurable: true, value: class {
      constructor(public text: string) {}
    }});
    Object.assign(window, { notedSpoken: spoken });
  });
  let writes = 0;
  await mockCloud(page, route => {
    if (route.request().method() === 'POST') writes++;
    return route.fulfill({json: []});
  });
  await page.route('**/api/dictionary?*', route => route.fulfill({json:{
    word:'serendipity', phonetics:[], chinese:['意外的好运'], english:[], examples:[], synonyms:[],
  }}));
  await page.goto('/add');
  await page.getByRole('combobox',{name:'Word or phrase'}).fill('serendipity');
  const preview=page.getByRole('region',{name:'Vocabulary card preview'});
  await expect(preview.getByRole('heading',{name:'serendipity',exact:true})).toBeVisible();
  await preview.getByRole('button',{name:'Play pronunciation',exact:true}).click();
  await expect.poll(()=>page.evaluate(()=>Reflect.get(window,'notedSpoken'))).toEqual(['serendipity']);
  expect(writes).toBe(0);
  await expect(page.getByRole('combobox',{name:'Word or phrase'})).toHaveValue('serendipity');
});

test('Profile confirms removal, switches active language, and keeps a non-empty collection', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const base={user_id:user.id,explanation_language:'zh-CN',proficiency_level:'beginner',preferences:{},created_at:'2026-01-01T00:00:00Z'};
  let collections=[
    {...base,id:'11111111-1111-4111-8111-111111111112',target_language:'en',display_order:0},
    {...base,id:'11111111-1111-4111-8111-111111111113',target_language:'fr',display_order:1},
    {...base,id:'11111111-1111-4111-8111-111111111114',target_language:'es',display_order:2},
  ];
  const removals:string[]=[];
  await mockCloud(page,route=>route.fulfill({json:[]}));
  await page.route(cloudOrigin+'/rest/v1/rpc/noted_collections_snapshot',route=>route.fulfill({json:{
    version:1,multilingual_enabled:true,learning_ready:true,collections,
  }}));
  await page.route(cloudOrigin+'/rest/v1/rpc/noted_remove_empty_collection',route=>{
    const id=route.request().postDataJSON().p_id;
    removals.push(id);
    if(id===collections.find(item=>item.target_language==='es')?.id)
      return route.fulfill({status:409,json:{code:'23503',message:'Related records remain'}});
    collections=collections.filter(item=>item.id!==id);
    return route.fulfill({json:true});
  });
  await page.goto('/auth');
  const languages=page.getByRole('region',{name:'My Languages'});
  await languages.getByRole('button',{name:'Settings for French'}).click();
  const sheet=page.getByRole('dialog');
  await sheet.getByRole('button',{name:'Set as active language'}).click();
  await sheet.getByRole('button',{name:'Remove language',exact:true}).click();
  await sheet.getByRole('button',{name:'Cancel',exact:true}).click();
  expect(removals).toHaveLength(0);
  await sheet.getByRole('button',{name:'Remove language',exact:true}).click();
  await sheet.getByRole('button',{name:'Remove language',exact:true}).click();
  await expect(languages.getByRole('button',{name:'Settings for French'})).toHaveCount(0);
  await expect(languages.getByRole('button',{name:'Settings for English'})).toContainText('Active');
  await languages.getByRole('button',{name:'Settings for Spanish'}).click();
  await sheet.getByRole('button',{name:'Remove language',exact:true}).click();
  await sheet.getByRole('button',{name:'Remove language',exact:true}).click();
  await expect(sheet.getByRole('alert')).toContainText('contains saved words or learning records');
  await sheet.getByRole('button',{name:'Close',exact:true}).click();
  await expect(languages.getByRole('button',{name:'Settings for Spanish'})).toBeVisible();
  await languages.getByRole('button',{name:'Settings for English'}).click();
  await expect(sheet.getByRole('button',{name:'Remove language',exact:true})).toHaveCount(0);
});
