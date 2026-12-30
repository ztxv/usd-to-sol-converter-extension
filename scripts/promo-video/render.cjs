// Renders the promo video. From the repository root:
//   node scripts/promo-video/render.cjs stills   one frame per scene, into dist/promo/
//   node scripts/promo-video/render.cjs frame 10.6 12   single frames at those seconds
const fs = require('node:fs');
const path = require('node:path');
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const {FONT} = require('../render-store-images.cjs');
const root = path.resolve(__dirname, '..', '..');
const out = path.join(root, 'dist', 'promo');
const uri = file => 'data:image/svg+xml;base64,' + fs.readFileSync(path.join(root, file)).toString('base64');
const STILLS = {'1-you-think-in-sol': 2.6, '2-the-internet-doesnt': 6.3, '3-switch': 7.62, '3-prices-flip': 9.23, '3-all-at-once': 10.92, '3-now-it-does': 12.4,
  '4-not-just-shopping': 17, '5-precision': 22.4, '6-no-wallet': 25.2, '7-logo': 29};

async function open(browser, data) {
  const page = await browser.newPage({viewport: {width: 1920, height: 1080}});
  page.on('pageerror', error => console.error('page error:', error));
  page.on('console', message => message.type() === 'error' && console.error('page:', message.text()));
  await page.addInitScript(value => { window.DATA = value; }, data);
  await page.goto('file://' + path.join(__dirname, 'stage.html'));
  await page.addStyleTag({content: FONT.split('\n')[0]});
  await page.waitForFunction(() => document.querySelector('#stage[data-ready]'));
  return page;
}
async function main() {
  fs.mkdirSync(out, {recursive: true});
  const cache = path.join(out, 'captured.json');
  let data;
  if (process.env.REUSE && fs.existsSync(cache)) data = JSON.parse(fs.readFileSync(cache, 'utf8'));
  else fs.writeFileSync(cache, JSON.stringify(data = await require('./capture.cjs')()));
  Object.assign(data, {mark: uri('assets/solana.svg'), logo: uri('assets/logo.svg'), icon: fs.readFileSync(path.join(root, 'scripts/app-icon.svg'), 'utf8')});
  const browser = await chromium.launch({executablePath: process.env.CHROMIUM_PATH});
  try {
    const [mode, ...times] = process.argv.slice(2);
    const page = await open(browser, data);
    const list = mode === 'frame' ? Object.fromEntries(times.map(t => [`frame-${t}`, Number(t)])) : STILLS;
    for (const [name, t] of Object.entries(list)) {
      await page.evaluate(time => render(time), t);
      await page.screenshot({path: path.join(out, name + '.png')});
    }
  } finally { await browser.close(); }
}
main().catch(error => { console.error(error); process.exit(1); });
