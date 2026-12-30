// Renders the extension's icons, and the demo site's link-preview card and icons, with the preinstalled Playwright.
// No dependencies are added to this repo. Run from the repository root:
//   node scripts/render-brand-assets.cjs
// Sources:  scripts/og-image.html (1200x630 card), scripts/app-icon.svg (large icon), demo-site/favicon.svg (small icon)
// Outputs:  assets/icons/*.png and, in demo-site/, og-image.png, apple-touch-icon.png, icon-*.png, favicon.ico, assets/favicon.png
const fs = require('node:fs');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

const root = path.resolve(__dirname, '..');
const out = name => path.join(root, 'demo-site', name);

(async () => {
  const browser = await chromium.launch(process.env.CHROMIUM_PATH ? {executablePath: process.env.CHROMIUM_PATH} : {});
  try {
    const card = await browser.newPage({viewport: {width: 1200, height: 630}, deviceScaleFactor: 1});
    await card.goto(pathToFileURL(path.join(__dirname, 'og-image.html')).href);
    await card.evaluate(() => document.fonts.ready);
    if (!(await card.evaluate(() => document.fonts.check('800 78px Inter')))) throw new Error('Inter did not load from scripts/fonts/');
    await card.waitForFunction(() => [...document.images].every(img => img.complete && img.naturalWidth > 0));
    await card.screenshot({path: out('og-image.png')});

    const uri = file => 'data:image/svg+xml;base64,' + fs.readFileSync(path.join(root, file)).toString('base64');
    const render = async (size, html, transparent) => {
      const page = await browser.newPage({viewport: {width: size, height: size}, deviceScaleFactor: 1});
      await page.setContent(`<style>html,body{margin:0;${transparent ? '' : 'background:#04040f'}}img{display:block}</style>${html}`);
      await page.waitForFunction(() => document.images[0].complete && document.images[0].naturalWidth > 0);
      const png = await page.screenshot({omitBackground: transparent});
      await page.close();
      return png;
    };
    const square = size => render(size, `<img src="${uri('scripts/app-icon.svg')}" style="width:${size}px;height:${size}px">`, false);
    const tile = size => render(size, `<img src="${uri('demo-site/favicon.svg')}" style="width:${size}px;height:${size}px">`, true);
    for (const [size, name] of [[180, 'apple-touch-icon.png'], [192, 'icon-192.png'], [512, 'icon-512.png']]) fs.writeFileSync(out(name), await square(size));

    const small = {};
    for (const size of [16, 32, 48]) fs.writeFileSync(path.join(root, `assets/icons/${size}.png`), small[size] = await tile(size));
    fs.writeFileSync(out('assets/favicon.png'), small[32]);
    // The Chrome Web Store asks for 96x96 artwork with 16px of clear space around it.
    fs.writeFileSync(path.join(root, 'assets/icons/128.png'),
      await render(128, `<img src="${uri('scripts/app-icon.svg')}" style="width:96px;height:96px;margin:16px;border-radius:21px">`, true));

    // favicon.ico: a directory of the small PNGs.
    const files = Object.entries(small), header = Buffer.alloc(6 + 16 * files.length);
    header.writeUInt16LE(1, 2); header.writeUInt16LE(files.length, 4);
    let offset = header.length;
    files.forEach(([size, png], i) => {
      const at = 6 + 16 * i;
      header.writeUInt8(+size, at); header.writeUInt8(+size, at + 1); header.writeUInt16LE(1, at + 4); header.writeUInt16LE(32, at + 6);
      header.writeUInt32LE(png.length, at + 8); header.writeUInt32LE(offset, at + 12);
      offset += png.length;
    });
    fs.writeFileSync(out('favicon.ico'), Buffer.concat([header, ...files.map(([, png]) => png)]));
  } finally {
    await browser.close();
  }
  console.log('Rendered the extension icons and the demo site images.');
})().catch(error => { console.error(error); process.exit(1); });
