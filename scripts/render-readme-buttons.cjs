// Draws the README's two buttons into docs/buttons/. GitHub strips styles from a README, so they have to be images.
// Uses the preinstalled Playwright. Run from the repository root:
//   node scripts/render-readme-buttons.cjs
// scripts/chrome-web-store.svg is Google's own logo, unchanged.
const fs = require('node:fs');
const path = require('node:path');
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

const root = path.resolve(__dirname, '..');
const data = (type, file) => `data:${type};base64,` + fs.readFileSync(path.join(root, file)).toString('base64');
const buttons = {
  'add-to-chrome': ['scripts/chrome-web-store.svg', 'Add to Chrome', 'background:#ac88f5;color:#17121f'],
  'live-demo': ['assets/logo.svg', 'Try the live demo', 'background:#201c28;color:#eeeef5;box-shadow:inset 0 0 0 1.5px #5b4f78']
};

(async () => {
  const browser = await chromium.launch(process.env.CHROMIUM_PATH ? {executablePath: process.env.CHROMIUM_PATH} : {});
  try {
    fs.mkdirSync(path.join(root, 'docs/buttons'), {recursive: true});
    const page = await browser.newPage({deviceScaleFactor: 3});
    for (const [name, [logo, label, look]] of Object.entries(buttons)) {
      await page.setContent(`<style>
        @font-face{font-family:Inter;src:url(${data('font/woff2', 'scripts/fonts/inter-latin-wght-normal.woff2')});font-weight:100 900}
        body{margin:0;background:transparent}
        a{display:inline-flex;align-items:center;gap:11px;height:48px;padding:0 22px 0 18px;border-radius:12px;font:650 17px/1 Inter;letter-spacing:-.2px;white-space:nowrap;${look}}
        img{width:28px;height:28px}</style><a><img src="${data('image/svg+xml', logo)}">${label}</a>`);
      await page.evaluate(async () => { await document.fonts.load('650 17px Inter'); await document.images[0].decode(); });
      await page.locator('a').screenshot({path: path.join(root, `docs/buttons/${name}.png`), omitBackground: true});
    }
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exit(1); });
