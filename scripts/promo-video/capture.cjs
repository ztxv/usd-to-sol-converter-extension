// Runs the real extension on the made-up sites and records what it shows. Every SOL amount in the
// video comes from here, at one fixed rate.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const {RATE} = require('../render-store-images.cjs');
const SITES = require('./sites.cjs');
const root = path.resolve(__dirname, '..', '..');

module.exports = async function capture() {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'solify-video-'));
  const context = await chromium.launchPersistentContext(profile, {
    channel: 'chromium', headless: true, executablePath: process.env.CHROMIUM_PATH, viewport: {width: 1000, height: 640},
    args: [`--disable-extensions-except=${root}`, `--load-extension=${root}`]
  });
  try {
    const worker = context.serviceWorkers()[0] || await context.waitForEvent('serviceworker');
    await worker.evaluate(async usd => {
      globalThis.fetch = async () => { throw new Error('No network while rendering'); };
      await chrome.storage.local.set({rate: {usd, updatedAt: Date.now(), provider: 'Coinbase'}, nextAttempt: 0, rateError: null});
    }, RATE);
    await context.route(/^http:\/\/\w+\.example\//, route => route.fulfill({contentType: 'text/html; charset=utf-8',
      body: `<!doctype html><html lang="en"><meta charset="utf-8"><title>Example</title>${SITES[new URL(route.request().url()).host]}</html>`}));
    const set = settings => worker.evaluate(value => chrome.storage.local.set({settings: value}), settings);
    const page = await context.newPage();
    const read = async (host, converted) => {
      await page.goto(`http://${host}/`);
      await page.evaluate(() => document.fonts.ready);
      if (converted) {
        await page.waitForSelector('[data-solified]');
        await page.waitForFunction(() => !/(?<!CA)\$\d/.test(document.body.innerText));
      }
      return page.evaluate(() => document.body.innerHTML);
    };
    const data = {rate: RATE, pages: {}, precision: {}, popup: {}};
    for (const host of Object.keys(SITES)) {
      if (host === 'hundred.example') continue;
      await set({enabled: false});
      const usd = await read(host, false);
      const css = await page.evaluate(() => [...document.querySelectorAll('style')].map(style => style.textContent).join('\n'));
      await set({enabled: true});
      data.pages[host] = {css: css.replace(/@font-face\{[^}]*\}/g, ''), usd, sol: await read(host, true)};
    }
    for (const mode of ['meme', 'normal', 'degen']) {
      await set({enabled: true, precisionMode: mode});
      await read('hundred.example', true);
      data.precision[mode] = await page.evaluate(() => document.querySelector('[data-solified]').outerHTML);
    }
    // The popup itself, in each state the video shows.
    await read('shop.example', true);
    const tabId = await worker.evaluate(async () => (await chrome.tabs.query({})).at(-1).id);
    const popup = await context.newPage();
    await popup.setViewportSize({width: 352, height: 600});
    await popup.addInitScript(id => { chrome.tabs.query = async () => [{id, url: 'http://shop.example/'}]; }, tabId);
    const states = {off: {enabled: false}, meme: {precisionMode: 'meme'}, normal: {precisionMode: 'normal'}, degen: {precisionMode: 'degen'}};
    for (const [name, settings] of Object.entries(states)) {
      await set({enabled: true, ...settings});
      await popup.goto(`chrome-extension://${new URL(worker.url()).host}/popup/popup.html`);
      await popup.waitForFunction(() => /\$/.test(document.getElementById('price').textContent) && document.getElementById('site').textContent === 'shop.example');
      data.popup[name] = await popup.evaluate(() => {
        for (const input of document.querySelectorAll('input')) input.toggleAttribute('checked', input.checked);
        for (const option of document.querySelectorAll('option')) option.toggleAttribute('selected', option.selected);
        return document.querySelector('main').outerHTML;
      });
    }
    data.popup.css = fs.readFileSync(path.join(root, 'popup/popup.css'), 'utf8');
    return data;
  } finally {
    await context.close();
    fs.rmSync(profile, {recursive: true, force: true});
  }
};
