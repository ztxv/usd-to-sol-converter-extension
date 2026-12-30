// Renders the Chrome Web Store screenshots (1280x800) and promo images into store/images/.
// The pages and the popup in them are the real extension at work on made-up sites, at a fixed rate.
// Run from the repository root:
//   node scripts/render-store-images.cjs
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

const root = path.resolve(__dirname, '..');
const out = path.join(root, 'store', 'images');
const read = (file, type) => `data:${type};base64,${fs.readFileSync(path.join(root, file)).toString('base64')}`;
const LOGO = read('assets/logo.svg', 'image/svg+xml');
const FONT = `@font-face{font-family:Inter;src:url(${read('scripts/fonts/inter-latin-wght-normal.woff2', 'font/woff2')}) format('woff2');font-weight:100 900}
*{box-sizing:border-box;margin:0}body{font-family:Inter,sans-serif;-webkit-font-smoothing:antialiased}`;
const RATE = 99.82; // the same illustration rate as the popup's preview and the README

// ------------------------------------------------------------------ made-up sites
const ART = {
  keyboard: '<rect x="30" y="62" width="180" height="66" rx="10" fill="#2b2640"/>' + [0, 1, 2].map(r => Array.from({length: 11 - r}, (_, i) =>
    `<rect x="${40 + r * 4 + i * 14.8}" y="${70 + r * 16}" width="11.5" height="12" rx="2.5" fill="${(i + r) % 7 === 3 ? '#a98bfa' : '#f3f0ff'}"/>`).join('')).join('') + '<rect x="84" y="117" width="72" height="6" rx="3" fill="#f3f0ff"/>',
  desk: '<rect x="28" y="76" width="184" height="12" rx="4" fill="#8a5a2f"/><rect x="50" y="88" width="9" height="62" fill="#3b3330"/><rect x="181" y="88" width="9" height="62" fill="#3b3330"/><rect x="38" y="148" width="33" height="6" rx="3" fill="#3b3330"/><rect x="169" y="148" width="33" height="6" rx="3" fill="#3b3330"/><rect x="88" y="30" width="64" height="38" rx="4" fill="#3b3330"/><rect x="92" y="34" width="56" height="30" rx="2" fill="#f7dcb9"/><rect x="116" y="68" width="8" height="8" fill="#3b3330"/>',
  headphones: '<path d="M70 108V92a50 50 0 0 1 100 0v16" fill="none" stroke="#164a3c" stroke-width="11" stroke-linecap="round"/><rect x="56" y="96" width="28" height="48" rx="13" fill="#1f6b56"/><rect x="156" y="96" width="28" height="48" rx="13" fill="#1f6b56"/>'
};
const picture = (name, from, to) => `<div class="pic" style="background:linear-gradient(135deg,${from},${to})"><svg viewBox="0 0 240 180">${ART[name]}</svg></div>`;
const split = (whole, cents) => `<span class="split"><span>$</span><span>${whole}</span><sup>${cents}</sup></span>`;
const SITES = {
  'shop.example': `<style>${FONT}
    body{background:#fff;color:#17171c;padding:0 34px 30px}
    header{display:flex;justify-content:space-between;align-items:center;height:74px;font-size:15px;color:#5b5866}
    header b{font-size:23px;letter-spacing:-.04em;color:#17171c}header b i{font-style:normal;color:#6a4fe0}
    .sale{background:#fff0d6;color:#6b4a0f;font-weight:650;font-size:17px;padding:17px 22px;border-radius:13px;margin-bottom:20px}
    main{display:grid;grid-template-columns:repeat(3,1fr);gap:18px}
    article{border:1.5px solid #ecebf1;border-radius:17px;padding:14px 14px 18px}
    .pic{border-radius:12px;height:188px;display:grid;place-items:center}.pic svg{height:172px}
    h2{font-size:17px;letter-spacing:-.015em;margin:15px 2px 9px}
    .price{font-weight:750;font-size:27px;letter-spacing:-.03em;margin:0 2px;height:36px;white-space:nowrap}
    .split sup{font-size:.55em;vertical-align:.62em}
    .sub{font-size:14px;color:#6d6a78;margin:5px 2px 0;height:20px}
    .buy{margin-top:15px;background:#17171c;color:#fff;border-radius:99px;text-align:center;font-weight:650;font-size:14px;padding:11px}</style>
    <header><b>Nimbus<i>Supply</i></b><span>Free shipping on orders over $35</span></header>
    <p class="sale">Winter sale: save up to $250 on desks this week.</p>
    <main>
      <article>${picture('keyboard', '#ece8ff', '#b3a5f5')}<h2>Mechanical keyboard</h2><p class="price">${split(129, 99)}</p><p class="sub">or $11.99/mo</p><div class="buy">Add to cart</div></article>
      <article>${picture('desk', '#fbeedd', '#e2bb88')}<h2>Oak standing desk</h2><p class="price">${split(299, '00')}</p><p class="sub">Was <s>$549.00</s></p><div class="buy">Add to cart</div></article>
      <article>${picture('headphones', '#e0f7ee', '#83d6b6')}<h2>Studio headphones</h2><p class="price">$349.99</p><p class="sub">or 4 payments of $87.50</p><div class="buy">Add to cart</div></article>
    </main>`,
  'ledger.example': `<style>${FONT}
    body{background:#fffdf8;color:#1d1b18;padding:0 60px 34px;font-size:20px;line-height:1.62}
    header{display:flex;justify-content:space-between;align-items:center;height:70px;border-bottom:2px solid #1d1b18;font-size:14px;color:#77716a}
    header b{font:800 21px Inter;letter-spacing:.12em;color:#1d1b18}
    h1{font-size:43px;line-height:1.13;letter-spacing:-.035em;margin:28px 0 12px}.by{font-size:15px;color:#77716a;margin-bottom:18px}p+p{margin-top:16px}
    .live{border-left:4px solid #6a4fe0;background:#f3f0ff;padding:13px 18px;font-weight:600;font-size:18px}</style>
    <header><b>THE LEDGER</b><span>Business &middot; Technology</span></header>
    <h1>Robot maker raises $100 million to build a better toaster</h1>
    <p class="by">By a staff reporter &middot; 4 min read</p>
    <p>The round values the company at $1.2 billion. Its first toaster sells for $249, with a companion app at $9.99 a month.</p>
    <p class="live">Live: early buyers are reselling theirs for $400&ndash;$650.</p>
    <p>In Canada the same toaster costs CA$339, and in Europe &euro;229. A spare crumb tray is $12.50.</p>`
};

// ------------------------------------------------------------------ the images
const css = `<style>${FONT}
  body{color:#eeeef5;overflow:hidden;position:relative;background:radial-gradient(52% 66% at 100% 0,rgba(153,69,255,.34),transparent 72%),radial-gradient(44% 52% at 0 0,rgba(0,255,163,.15),transparent 72%),radial-gradient(60% 46% at 50% 112%,rgba(111,214,255,.12),transparent 72%),#101115}
  h1{font-weight:800;letter-spacing:-.045em;line-height:1.04;font-size:56px}
  h1 span{background:linear-gradient(100deg,#00ffa3,#6fd6ff 50%,#b18cff);-webkit-background-clip:text;color:transparent;padding-bottom:.1em}
  .sub{color:#c0bccb;font-size:23px;line-height:1.42;margin-top:12px}
  .brand{display:flex;align-items:center;gap:.36em;font-weight:800;letter-spacing:-.035em}.brand img{height:.95em}.brand i{font-style:normal;color:#a98bfa}
  .window{position:absolute;border-radius:16px;overflow:hidden;border:1.5px solid #3b3549;box-shadow:0 30px 80px rgba(0,0,0,.55);background:#1b1a20}
  .bar{height:42px;display:flex;align-items:center;gap:16px;padding:0 16px;font-size:14px;color:#d6d2de}
  .bar div{display:flex;gap:7px}.bar div i{width:11px;height:11px;border-radius:50%;background:#ff5f57}.bar div i+i{background:#febc2e}.bar div i+i+i{background:#28c840}
  .bar span{flex:1;background:#2a2832;border-radius:8px;padding:6px 12px}
  .window>img{display:block;width:100%}
  .popup{position:absolute;border-radius:18px;border:1.5px solid #4a4260;box-shadow:0 34px 90px rgba(0,0,0,.65),0 0 70px rgba(153,69,255,.25);display:block}
  .tag{position:absolute;font-weight:700;font-size:19px;padding:9px 18px;border-radius:99px;background:#26232e;border:1.5px solid #4e4462}
  li{list-style:none;font-size:23px;margin-top:26px;line-height:1.35;color:#c0bccb}li b{display:block;color:#eeeef5;font-weight:700;font-size:26px;letter-spacing:-.02em}</style>`;
const head = (title, accent, sub) => `<div style="position:absolute;left:0;right:0;top:42px;text-align:center"><h1>${title} <span>${accent}</span></h1><p class="sub">${sub}</p></div>`;
const win = (host, img, style, width) => `<div class="window" style="${style}"><div class="bar"><div><i></i><i></i><i></i></div><span>${host}</span></div><img src="${img}"${width ? ` style="width:${width}px"` : ''}></div>`;
const brand = size => `<div class="brand" style="font-size:${size}px"><img src="${LOGO}"><b>SOLify<i>.</i></b></div>`;
const images = shot => ({
  'screenshot-1-shop': [1280, 800, head('Dollar prices,', 'now in SOL.', 'Browse like normal. SOLify swaps the prices at the current market rate.')
    + win('shop.example', shot.shop, 'left:150px;width:980px;top:200px')],
  'screenshot-2-before-after': [1280, 800, head('Same page.', 'Different money.', 'Only the numbers change. You can bring the dollars back anytime.')
    + win('shop.example', shot.usd, 'left:40px;width:582px;top:262px', 900) + win('shop.example', shot.shop, 'left:658px;width:582px;top:262px', 900)
    + '<span class="tag" style="left:40px;top:204px">Before</span><span class="tag" style="left:658px;top:204px;color:#5ff5bf">With SOLify</span>'],
  'screenshot-3-popup': [1280, 800, `<div style="position:absolute;left:84px;top:50%;transform:translateY(-50%);width:640px"><h1>Set it up <span>your way.</span></h1><ul style="padding:0;margin-top:44px">
      <li><b>Three looks</b>With the logo, just &ldquo;SOL&rdquo;, or as &ldquo;$SOL&rdquo;.</li>
      <li><b>Your kind of precision</b>Two decimals, a sensible amount, or every last digit.</li>
      <li><b>Off where you want it</b>Turn it off for one site, or bring back dollars on one page.</li>
      <li><b>No account, no wallet, no tracking</b>Your settings stay on your device.</li></ul></div>
    <img class="popup" src="${shot.popup}" style="right:92px;top:50%;transform:translateY(-50%);height:700px">`],
  'screenshot-4-news': [1280, 800, head('Not just', 'shopping.', 'Headlines, millions, billions and price ranges. Other currencies stay as they are.')
    + win('ledger.example', shot.news, 'left:150px;width:980px;top:200px')],
  'promo-small': [440, 280, `<div style="position:absolute;inset:0;display:flex;flex-direction:column;justify-content:center;align-items:center;gap:22px">${brand(62)}<h1 style="font-size:33px"><span>Dollar prices, now in SOL.</span></h1></div>`],
  'promo-marquee': [1400, 560, `<div style="position:absolute;left:84px;top:50%;transform:translateY(-50%);width:600px">${brand(60)}<h1 style="font-size:80px;margin-top:38px">Dollar prices, <span>now in SOL.</span></h1></div>`
    + win('shop.example', shot.shop, 'left:740px;width:800px;top:74px')]
});

async function main() {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'solify-store-'));
  const context = await chromium.launchPersistentContext(profile, {
    channel: 'chromium', headless: true, executablePath: process.env.CHROMIUM_PATH, deviceScaleFactor: 2, viewport: {width: 1000, height: 640},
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
    const uri = async promise => 'data:image/png;base64,' + (await promise).toString('base64');
    const enable = on => worker.evaluate(enabled => chrome.storage.local.set({settings: {enabled}}), on);
    const page = await context.newPage();
    const capture = async (host, converted) => {
      await page.goto(`http://${host}/`);
      await page.evaluate(() => document.fonts.ready);
      if (converted) {
        await page.waitForSelector('[data-solified]');
        await page.waitForFunction(() => !/(?<!CA)\$\d/.test(document.body.innerText));
      }
      return uri(page.screenshot());
    };
    const shot = {};
    await enable(false);
    shot.usd = await capture('shop.example', false);
    await enable(true);
    shot.news = await capture('ledger.example', true);
    shot.shop = await capture('shop.example', true);

    const tabId = await worker.evaluate(async () => (await chrome.tabs.query({})).at(-1).id);
    const popup = await context.newPage();
    await popup.addInitScript(id => { chrome.tabs.query = async () => [{id, url: 'http://shop.example/'}]; }, tabId);
    await popup.goto(`chrome-extension://${new URL(worker.url()).host}/popup/popup.html`);
    await popup.waitForFunction(() => /\$/.test(document.getElementById('price').textContent));
    await popup.waitForTimeout(400);
    shot.popup = await uri(popup.locator('body').screenshot());

    const flat = await chromium.launch({executablePath: process.env.CHROMIUM_PATH});
    try {
      fs.mkdirSync(out, {recursive: true});
      for (const [name, [width, height, body]] of Object.entries(images(shot))) {
        const canvas = await flat.newPage({viewport: {width, height}});
        await canvas.setContent(`<!doctype html>${css}<body style="width:${width}px;height:${height}px">${body}</body>`);
        await canvas.evaluate(async () => { await document.fonts.ready; await Promise.all([...document.images].map(img => img.decode())); });
        await canvas.screenshot({path: path.join(out, name + '.png')});
        await canvas.close();
      }
    } finally {
      await flat.close();
    }
  } finally {
    await context.close();
    fs.rmSync(profile, {recursive: true, force: true});
  }
  console.log('Rendered into store/images/:', fs.readdirSync(out).join(', '));
}

// The promo video (scripts/promo-video/) uses the same pages, colors and rate.
module.exports = {SITES, FONT, RATE, css};
if (require.main === module) main().catch(error => { console.error(error); process.exit(1); });
