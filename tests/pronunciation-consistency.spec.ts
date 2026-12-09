import { test, expect, type Page } from '@playwright/test';
import { mockCloud, cloudUrl, sampleWord } from './helpers/cloud';

type Entry = { kind: string; src?: string; text?: string; voice?: string; lang?: string; rate?: number; pitch?: number; volume?: number; overlap?: boolean };
async function setup(page: Page, recorded: boolean, blockAutoplay = false) {
  await page.addInitScript(({ blockAutoplay }) => {
    let blocked = blockAutoplay;
    Math.random = () => .5;
    const events: Entry[] = [];
    let active: string | null = null;
    let calls = 0;
    const catalog = [
      { name: 'Microsoft George', lang: 'en-GB', voiceURI: 'male-first' },
      { name: 'Google UK English Female', lang: 'en-GB', voiceURI: 'preferred-female' },
      { name: 'English US', lang: 'en-US', voiceURI: 'us' },
    ];
    const target = new EventTarget();
    Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: {
      getVoices: () => ++calls % 2 ? catalog : [...catalog].reverse(),
      speak: (utterance: SpeechSynthesisUtterance) => {
        events.push({ kind: 'speech', text: utterance.text, voice: utterance.voice?.name,
          lang: utterance.lang, rate: utterance.rate, pitch: utterance.pitch, volume: utterance.volume,
          overlap: !!active }); active = 'speech';queueMicrotask(()=>utterance.onstart?.(new Event('start') as SpeechSynthesisEvent));
      },
      cancel: () => { if (active === 'speech') active = null; events.push({ kind: 'cancel' }); },
      addEventListener: target.addEventListener.bind(target),
      removeEventListener: target.removeEventListener.bind(target),
    } });
    Object.defineProperty(window, 'SpeechSynthesisUtterance', { configurable: true, value: class {
      text: string; lang = ''; voice = null; rate = 0; pitch = 0; volume = 0;
      constructor(text: string) { this.text = text; }
    } });
    HTMLMediaElement.prototype.play = function () {
      if (this.src.startsWith('data:audio/')) return Promise.resolve();
      if (blocked) {
        blocked = false;
        Object.assign(window, { blockedRecording: this });
        return Promise.reject(new DOMException('Tap required', 'NotAllowedError'));
      }
      events.push({ kind: 'audio', src: this.src, rate: this.playbackRate,
        volume: this.volume, overlap: !!active }); active = this.src;
      return Promise.resolve();
    };
    HTMLMediaElement.prototype.pause = function () {
      events.push({ kind: 'pause', src: this.src }); if (active === this.src) active = null;
    };
    Object.assign(window, { pronunciationLog: events });
  }, { blockAutoplay });
  const word = recorded ? 'hello' : 'Take it easy.';
  await mockCloud(page, route => route.fulfill({ json: [{ ...sampleWord, word }] }));
  const audio = 'https://uapis.cn/api/v1/dictionary/audio?accent=uk&word=hello';
  await page.route('**/api/dictionary?*', route => route.fulfill({ json: {
    word, phonetics: [{ accent: 'UK', text: recorded ? 'həˈləʊ' : '', ...(recorded ? { audio } : {}) }],
    chinese: [], english: [], examples: [], synonyms: [],
  } }));
  const wav = Buffer.alloc(1644);
  wav.write('RIFF'); wav.writeUInt32LE(1636, 4); wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(8000, 24); wav.writeUInt32LE(16000, 28); wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34); wav.write('data', 36); wav.writeUInt32LE(1600, 40);
  const fixture = { contentType: 'audio/wav', body: wav };
  await page.route('https://uapis.cn/api/v1/dictionary/audio?*', route => route.fulfill(fixture));
  return { word, fixture };
}
const plays = (page: Page) => page.evaluate(() => (window as unknown as { pronunciationLog: Entry[] }).pronunciationLog.filter(event => event.kind === 'audio' || event.kind === 'speech'));

for (const width of [390, 1440]) for (const recorded of [true, false]) {
  test(`${recorded ? 'recordings' : 'deterministic speech fallback'} stay identical across all pronunciation controls (${width}px)`, async ({ page }) => {
    test.skip(!cloudUrl, 'Requires mocked account data');
    await page.setViewportSize({ width, height: 844 });
    const { word, fixture } = await setup(page, recorded);
    if (recorded) await page.route('**/api/pronunciation?*', route => route.fulfill(fixture));
    await page.goto('/library');
    await page.getByRole('button', { name: `Dictionary for ${word}`, exact: true }).click();
    await page.getByRole('dialog').locator('button[data-accent="UK"]').click();
    await expect.poll(async () => (await plays(page)).length).toBe(1);
    await page.getByRole('button', { name: 'Close', exact: true }).click();
    await page.getByRole('navigation', { name: 'Learning navigation' }).getByRole('link', { name: 'Due words', exact: true }).click();
    await page.waitForURL('**/review');
    await expect(page.locator('.review-card')).toBeVisible();
    await expect.poll(async () => (await plays(page)).length).toBe(2);
    await page.locator('.review-card').locator('button[data-accent="UK"]').click();
    await expect.poll(async () => (await plays(page)).length).toBe(3);
    await page.getByRole('button', { name: 'Reveal meaning', exact: true }).click();
    await page.locator('.review-card').getByRole('button', { name: 'Dictionary for ' + word, exact: true }).click();
    await page.getByRole('dialog').locator('button[data-accent="UK"]').click();
    await expect.poll(async () => (await plays(page)).length).toBe(4);
    await page.getByRole('dialog').getByRole('button', { name: 'Close', exact: true }).click();
    await page.getByRole('button', { name: 'Random review', exact: true }).click();
    await expect.poll(async () => (await plays(page)).length).toBe(5);
    await page.getByRole('button', { name: 'Reveal meaning', exact: true }).click();
    expect(await plays(page)).toHaveLength(5);
    await page.getByRole('button', { name: 'Play pronunciation', exact: true }).click();
    await expect.poll(async () => (await plays(page)).length).toBe(6);
    const log = await plays(page);
    expect(log.every(event => !event.overlap)).toBe(true);
    if (recorded) {
      expect(log.every(event => event.kind === 'audio')).toBe(true);
      expect(new Set(log.map(event => event.src)).size).toBe(1);
      expect(log.every(event => event.rate === 1 && event.volume === 1)).toBe(true);
    } else {
      expect(log.every(event => event.kind === 'speech' && event.voice === 'Google UK English Female' &&
        event.lang === 'en-GB' && event.rate === 1 && event.pitch === 1 && event.volume === 1 && event.text === word)).toBe(true);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
}

test('Random Review preloads the next recording and reuses lookup results without replay on reveal', async ({ page }) => {
  test.skip(!cloudUrl, 'Requires mocked account data');
  const { fixture } = await setup(page, true);
  await page.addInitScript(() => {
    Math.random = () => .5;
    const loads: string[] = [];
    HTMLMediaElement.prototype.load = function () { loads.push(this.src); };
    Object.assign(window, { preloadLog: loads });
  });
  await mockCloud(page, route => route.fulfill({ json: [
    { ...sampleWord, word: 'hello' },
    { ...sampleWord, id: 'next-card', word: 'world' },
  ] }));
  const lookups: string[] = [];
  const files: string[] = [];
  await page.route('**/api/pronunciation?*', route => { files.push(new URL(route.request().url()).searchParams.get('source')!); return route.fulfill(fixture); });
  await page.route('**/api/dictionary?*', route => {
    const word = new URL(route.request().url()).searchParams.get('word')!;
    lookups.push(word);
    return route.fulfill({ json: { word, phonetics: [{ accent: 'US', text: '', audio: `https://uapis.cn/api/v1/dictionary/audio?accent=us&word=${word}` }], chinese: [], english: [], examples: [], synonyms: [] } });
  });
  await page.goto('/review?mode=random');
  await expect.poll(async () => (await plays(page)).length).toBe(1);
  await expect.poll(() => files.some(src => src.includes('word=world'))).toBe(true);
  expect(lookups.filter(word => word === 'world')).toHaveLength(1);
  await page.getByRole('button', { name: 'Reveal meaning' }).click();
  expect(await plays(page)).toHaveLength(1);
  await page.getByRole('button', { name: 'Sure', exact: true }).click();
  await expect.poll(async () => (await plays(page)).length).toBe(2);
  const log = await plays(page);
  expect(log.every(event => event.kind === 'audio' && event.src?.startsWith('blob:'))).toBe(true);
  expect(log[1].src).not.toBe(log[0].src);
  expect(files).toEqual(expect.arrayContaining([expect.stringContaining('accent=us&word=hello'), expect.stringContaining('accent=us&word=world')]));
  expect(lookups.filter(word => word === 'world')).toHaveLength(1);
  expect((await plays(page)).every(event => !event.overlap)).toBe(true);
});

test('blocked autoplay keeps dictionary audio for manual replay instead of switching voices', async ({ page }) => {
  test.skip(!cloudUrl, 'Requires mocked account data');
  const { fixture } = await setup(page, true, true);
  await page.route('**/api/pronunciation?*', route => route.fulfill(fixture));
  await page.goto('/review?mode=random');
  await page.waitForFunction(() => 'blockedRecording' in window);
  await expect(page.getByRole('button', { name: 'Play pronunciation', exact: true })).toHaveAttribute('aria-busy', 'false');
  await expect(page.getByText('Tap the speaker to try pronunciation again.')).toHaveCount(0);
  await page.evaluate(() => {
    const audio = (window as unknown as {blockedRecording: HTMLAudioElement}).blockedRecording;
    Object.defineProperty(audio, 'error', { configurable: true, value: { code: 4 } });
    audio.dispatchEvent(new Event('error'));
    Reflect.deleteProperty(audio, 'error');
  });
  expect(await plays(page)).toHaveLength(0);
  await page.getByRole('button', { name: 'Play pronunciation', exact: true }).click();
  await expect.poll(async () => (await plays(page)).length).toBe(1);
  expect((await plays(page))[0].kind).toBe('audio');
  await page.getByRole('button', { name: 'Reveal meaning', exact: true }).click();
  expect(await plays(page)).toHaveLength(1);
});
