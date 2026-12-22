// Shared setup for tests that load the real unpacked extension in Chromium.
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const http = require('node:http');
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

async function launch({extension, rate = 100} = {}) {
  extension = path.resolve(extension || path.join(__dirname, '..'));
  // Pages are registered per path, so each test can serve its own markup.
  const pages = new Map();
  let next = 0;
  const server = http.createServer((req, res) => {
    const body = pages.get(req.url.split(/[?#]/)[0]) ?? pages.get('*') ?? '';
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.end(body);
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'solify-test-'));
  const context = await chromium.launchPersistentContext(profile, {
    channel: 'chromium', headless: true, executablePath: process.env.CHROMIUM_PATH,
    args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`]
  });
  const worker = context.serviceWorkers()[0] || await context.waitForEvent('serviceworker');
  // No test may depend on a live market price.
  await worker.evaluate(() => { globalThis.fetch = async () => { throw new Error('Network disabled in tests'); }; });
  const seedRate = (usd, updatedAt) => worker.evaluate(
    ({usd, updatedAt}) => chrome.storage.local.set({rate: {usd, updatedAt: updatedAt || Date.now(), provider: 'Test fixture'}, nextAttempt: 0, rateError: null}),
    {usd, updatedAt});
  await seedRate(rate);
  const wrap = body => /^\s*<!doctype/i.test(body) ? body : `<!doctype html><html lang="en"><head><meta charset="utf-8"></head><body>${body}</body></html>`;
  return {
    extension, context, worker, origin, seedRate,
    id: new URL(worker.url()).host,
    settings: patch => worker.evaluate(settings => chrome.storage.local.set({settings}), patch),
    async goto(page, body, pathname) {
      const url = pathname || `/fixture-${++next}`;
      pages.set(url.split(/[?#]/)[0], wrap(body));
      await page.goto(origin + url);
    },
    serve: (pathname, body) => pages.set(pathname, wrap(body)),
    async command(type) {
      return worker.evaluate(async type => {
        const [tab] = await chrome.tabs.query({active: true, lastFocusedWindow: true});
        return chrome.tabs.sendMessage(tab.id, {type});
      }, type);
    },
    async close() {
      await context.close();
      await new Promise(resolve => server.close(resolve));
      fs.rmSync(profile, {recursive: true, force: true});
    }
  };
}
module.exports = {launch};
