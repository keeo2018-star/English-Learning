import { expect, test } from '@playwright/test';
import { cloudOrigin, cloudUrl, mockCloud, sampleWord, user } from './helpers/cloud';

const collection = {
  id: '88888888-8888-4888-8888-888888888881', user_id: user.id,
  target_language: 'en', explanation_language: 'zh-CN', proficiency_level: 'B1',
  display_order: 0, preferences: {}, created_at: '2026-01-01T00:00:00Z',
};
const cases = [
  ['console', '安慰', 'verb', '游戏主机', 'noun', 'kənˈsəʊl'],
  ['object', '反对', 'verb', '物体', 'noun', 'əbˈdʒekt'],
  ['present', '呈现', 'verb', '礼物', 'noun', 'prɪˈzent'],
  ['charge', '收费', 'verb', '指控', 'noun', ''],
  ['tacky', '俗气', 'adjective', '发黏', 'adjective', ''],
  ['understated', '低调', 'adjective', '', '', ''],
  ['lethal', '致命', 'adjective', '', '', ''],
] as const;

test.skip(!cloudUrl, 'Requires the isolated authenticated fixture');
for (const width of [320, 390, 1440]) {
  test(`Multi-sense and single-sense notes preserve My meaning at ${width}px`, async ({page, browserName}) => {
    await page.setViewportSize({width, height: 844});
    const rows = cases.map(([word, meaning], index) => ({
      ...sampleWord, word, meaning, example: '', collection_id: collection.id,
      id: `22222222-2222-4222-8222-${String(index+1).padStart(12,'0')}`,
    }));
    await mockCloud(page, route => route.fulfill({json: rows}));
    await page.route(cloudOrigin+'/rest/v1/rpc/noted_collections_snapshot', route => route.fulfill({
      json: {version:1,multilingual_enabled:true,learning_ready:true,collections:[collection]},
    }));
    await page.route('**/api/dictionary?*', route => {
      const word = new URL(route.request().url()).searchParams.get('word');
      const fixture = cases.find(entry => entry[0] === word)!;
      return route.fulfill({json: {word, phonetics:[], english:[], examples:[], synonyms:[],
        chinese: [fixture[3] ? `n. ${fixture[3]}` : '', `${fixture[2] === 'verb' ? 'v.' : 'adj.'} ${fixture[1]}`],
      }});
    });
    let generation = 0;
    await page.route('**/api/ai-dictionary', route => {
      if (route.request().method()==='GET') return route.fulfill({json:{available:true}});
      const input=route.request().postDataJSON();if(input.mode==='connections-cache')return route.fulfill({json:{result:null}});
      if (input.mode!=='enrichment-cache') generation++;
      const [word, meaning, pos, other, otherPos] = cases.find(entry => entry[0] === input.q)!;
      const senses: {partOfSpeech:string;meaning:string;context:string}[] = [{partOfSpeech:pos,meaning,context:`词义指南：${meaning}用于此处的语境。`}];
      if (other) senses.push({partOfSpeech:otherPos,meaning:other,context:`词义指南：${other}出现在另一种语境中。`});
      return route.fulfill({json:{available:true,result:{
        word,target:'en',explanationLanguage:'zh-CN',senses,comparisons:[],collocations:[],contexts:[],usage:'注意搭配。',
      }}});
    });
    await page.goto('/library');
    for (const [word,meaning,,other,,ipa] of cases) {
      await page.getByRole('button',{name:`Dictionary for ${word}`,exact:true}).click();
      const sheet=page.getByRole('dialog',{name:'Dictionary'});
      await sheet.getByRole('button',{name:'AI Meaning',exact:true}).click();
      const ai=sheet.getByRole('region',{name:'AI meaning'});
      await expect(ai.getByText(`词义指南：${meaning}用于此处的语境。`,{exact:true})).toBeVisible();
      if (other) await expect(ai.getByText(other,{exact:true})).toBeVisible();
      if (ipa) {
        await expect(ai.getByText(ipa,{exact:false})).toBeVisible();
        await expect(sheet.getByRole('button',{name:/pronounce/i})).toHaveCount(0);
      }
      await expect(sheet.locator('aside').getByText(meaning,{exact:true})).toBeVisible();
      await expect(sheet.getByRole('heading',{name:'Other common meanings'})).toHaveCount(0);
      expect(await sheet.evaluate(node=>node.scrollWidth<=node.clientWidth)).toBe(true);
      if (process.env.NOTED_VISUALS_DIR && word==='console') {
        await page.screenshot({path:`${process.env.NOTED_VISUALS_DIR}/after-${browserName}-console-${width}.png`});
      }
      await sheet.getByRole('button',{name:'Close',exact:true}).click();
    }
    expect(generation).toBe(0);
  });
}
