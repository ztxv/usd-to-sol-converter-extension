const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
require('../utils/formatting.js');
require('../content/detector.js');
require('../utils/settings.js');
require('../utils/sites.js');
const {detect} = globalThis.SolifyDetector;
const {convert, format, label} = globalThis.SolifyFormatting;
test('common notations and grouping', () => {
  const cases = {'$5':5, '$5.00':5, '$9.99':9.99, '$100':100, '$1,000':1000, '$1,299.99':1299.99, 'US$49':49, 'US $49':49, 'USD 49':49, 'USD $49':49, '49 USD':49, '49.99 USD':49.99, '$49 USD':49};
  for (const [text, amount] of Object.entries(cases)) {
    assert.deepEqual(detect(text).map(m => m.usd), [amount], text);
    assert.equal(detect(text)[0].original, text);
  }
});
test('surrounding prose and multiple matches remain exact', () => {
  const text = 'The company raised $100 million. Was $199.99, now $149.99.';
  const matches = detect(text);
  assert.deepEqual(matches.map(x => x.usd), [100e6, 199.99, 149.99]);
  for (const m of matches) assert.equal(text.slice(m.start, m.end), m.original);
});
test('reject partial and unrelated currency matches', () => {
  for (const text of ['CA$100', 'AU$49', 'CAD $100', '$1,23', '$1,234,56', '$1.2.3', 'USD 1,00', '1,00 USD', 'abc49 USD', '$10abc', '-$100', '€100', '1.002 $SOL']) {
    assert.equal(detect(text).length, 0, text);
  }
});
test('precision, invalid rates, tiny positive values', () => {
  assert.equal(convert(100,99.82,'normal'), '1.002');
  assert.equal(convert(100,99.82,'meme'), '1.00');
  assert.equal(convert(100,99.82,'degen'), String(100/99.82));
  assert.equal(convert(.5,100,'normal'), '0.005000');
  assert.equal(convert(.000001,100,'normal'), '0.0₇1000');
  assert.equal(convert(.5,100,'meme'), '0.01');
  for (const rate of [0, -1, NaN, Infinity]) assert.equal(convert(100,rate), null);
  for (const mode of ['normal', 'meme', 'degen']) assert.equal(format(0, mode), '0');
});
test('protected subdomains and validated preferences', () => {
  assert.equal(SolifySites.isProtected('secure.chase.com'), true);
  assert.equal(SolifySites.isProtected('notchase.com'), false);
  assert.equal(SolifySites.isProtected('chase.com.evil.test'), false);
  assert.equal(SolifySettings.normalize({precisionMode:'wrong'}).precisionMode, 'normal');
});
test('a saved setting under the old precision name carries over', () => {
  assert.equal(SolifySettings.normalize({precisionMode: 'autistic'}).precisionMode, 'degen');
  assert.equal(SolifySettings.normalize({precisionMode: 'degen'}).precisionMode, 'degen');
});
const amounts = (text, options) => detect(text, options).map(m => m.high === undefined ? m.usd : [m.usd, m.high]);
const expect = (cases, options) => {
  for (const [text, expected] of cases) assert.deepEqual(amounts(text, options), expected, JSON.stringify(text));
};
test('price formats found across stores, articles and pricing pages', () => {
  expect([
    ['$0.99', [0.99]], ['$.99', [0.99]], ['$1,000,000', [1e6]], ['$ 49.99', [49.99]], ['US$49.99', [49.99]],
    ['US $49.99', [49.99]], ['USD 49.99', [49.99]], ['USD $49.99', [49.99]], ['USD$49.99', [49.99]],
    ['49.99 USD', [49.99]], ['$49.99 USD', [49.99]], ['usd 49.99', [49.99]], ['49.99 usd', [49.99]], ['Usd 5', [5]],
    ['$19.99/month', [19.99]], ['$19.99/mo', [19.99]], ['$10 per user', [10]], ['Starting at $29', [29]],
    ['From $9.99', [9.99]], ['$49.99+', [49.99]], ['$0.000001', [0.000001]], ['$0.0₅3065 today', [0.000003065]], ['$0.0₁₂5', [5e-13]], ['$0.0₅', []], ['10 pcs,$0.23/pc', [0.23]], ['1,$5', []], ['f(a,$1)', []], ['(only $5)', [5]],
    ['“$5”, ‘$6’; $7! $8?', [5, 6, 7, 8]], ['Price:$5', [5]], ['[$5]', [5]], ['$5.', [5]], ['$5, then', [5]],
    ['+$10.00 shipping', [10]], ['(+$4)', [4]], ['$5/$10', [5, 10]], ['$3.459/gal', [3.459]], ['$1.50/oz', [1.5]],
    ['$100-million deal', [100e6]], ['A 49.99 USD-denominated fee', [49.99]]
  ]);
});
test('unicode spaces and punctuation', () => {
  expect([
    ['$\u00a049.99', [49.99]], ['$\u202f49', [49]], ['US\u00a0$5', [5]], ['49,99\u00a0€ or $55', [55]],
    ['49.99\u00a0USD', [49.99]], ['USD\u202f12', [12]], ['$5…', [5]], ['$5—now', [5]]
  ]);
});
test('abbreviations and written-out units are part of the amount', () => {
  expect([
    ['$150K', [150000]], ['$150k', [150000]], ['$2.5M', [2.5e6]], ['$1.2B', [1.2e9]], ['$3bn', [3e9]], ['$1T', [1e12]],
    ['2.5M USD', [2.5e6]], ['$100 million', [100e6]], ['$1.2 billion', [1.2e9]]
  ]);
  assert.equal(detect('$2.5M raised')[0].original, '$2.5M');
  // Ambiguous or unrelated letters: deliberately left alone.
  expect([['$5m', []], ['$5Mbps', []], ['$5GB', []], ['$4K-ready', [4000]]]);
});
test('price ranges', () => {
  expect([
    ['$10–$20', [10, 20]], ['$10 - $20', [10, 20]], ['$10-$20', [10, 20]], ['$10‑$20', [10, 20]],
    ['$10-20', [[10, 20]]], ['$10–20', [[10, 20]]], ['$1-2M', [[1e6, 2e6]]], ['$500-1,000', [[500, 1000]]],
    ['$10-$20 USD', [10, 20]]
  ]);
  // Not an ascending range, so converting only the first number would mislead.
  expect([['$100-5', []], ['$10-20%', []], ['$1-800-555-0100', []], ['$10-12-2024', []]]);
});
test('other dollar currencies are never read as US dollars', () => {
  expect([
    ['C$5', []], ['CA$5', []], ['A$5', []], ['AU$5', []], ['NZ$5', []], ['HK$5', []], ['S$5', []], ['SGD 5', []],
    ['NT$100', []], ['R$10', []], ['MX$10', []], ['CA $5', []], ['AU\u00a0$5', []], ['CAD: $5', []], ['CAD$5', []],
    ['$49.99 CAD', []], ['$49.99 (CAD)', []], ['$5 AUD', []], ['$100 MXN', []], ['$100 pesos', []],
    ['$20 Canadian dollars', []], ['$20 Australian dollar', []], ['$1,500 COP', []],
    ['$100 million CAD', []], ['$5 billion Canadian dollars', []], ['$2.5 Million (AUD)', []], ['$3 million pesos', []]
  ]);
  // A second amount that merely starts with a currency code doesn't disqualify the first.
  expect([['$100 (CAD 135)', [100]], ['US$5 or CAD 7', [5]], ['only in CA, $5 extra', [5]]]);
});
test('both ends of a range are read the same way', () => {
  // One end in another currency, or unreadable, says the other can't be trusted either.
  expect([
    ['CA$10-$20', []], ['CAD $10-$20', []], ['A$10 – $20', []], ['$10-$20 CAD', []], ['$10 - $20 CAD', []],
    ['$10–$20 pesos', []], ['$10-$20m', []], ['$5 to $10 CAD', []], ['$10-$20 million CAD', []],
    ['$10 million to $20 million CAD', []], ['$1,23-$5', []], ['$10-$20m and $5', [5]]
  ]);
  // An exchange rate is not a range.
  expect([['$74 to CA$100', [74]], ['$100 to CAD 135', [100]], ['CA$100 to $74', [74]], ['CA$5 and $7', [7]],
    ['$10-$20 million', [10e6, 20e6]], ['$5 to $10', [5, 10]]]);
});
test('a unit after a range covers both ends, unless the near figure is the larger one', () => {
  expect([
    ['$2 billion', [2e9]], ['$2 bn', [2e9]], ['$5 thousand', [5000]], ['$36 Trillion', [36e12]], ['$2 million USD', [2e6]],
    ['2 million USD', [2e6]], ['$10-20 million', [[10e6, 20e6]]], ['$10-$20M', [10e6, 20e6]], ['$5 to $10 million', [5e6, 10e6]],
    ['between $5 and $10 million', [5e6, 10e6]], ['$100 to $1 million', [100, 1e6]], ['$2 and $1 million', [2, 1e6]],
    ['$5 and $10 million', [10e6]], ['$2 and $3 billion', [3e9]], ['$2 or $3 billion', [3e9]], ['$2 to 3 billion', []],
    ['$2 – 3 billion', []], ['$5 to 10 million', []], ['$2, $3 and $4 billion', [4e9]], ['$2 billion to $3 billion', [2e9, 3e9]],
    ['$500 and 2 million', [500]], ['$5 millionaire', [5]], ['$5 thousands', [5]], ['$5 m', [5]]
  ]);
});
test('large amounts are scaled', () => {
  const usd = text => label(detect(text)[0], 58.06, {precisionMode: 'normal', displayStyle: 'clean'});
  assert.equal(usd('$2 billion'), '34.45M SOL');
  assert.equal(format(999994), '999,994.00');
  assert.equal(format(999999.999), '1.00M');
  assert.equal(format(999999999), '1.00B');
  assert.equal(format(2.5e12, 'meme'), '2.50T');
  assert.equal(format(34446000, 'degen'), '34446000', 'the full-precision mode keeps every digit');
});
test('tickers, code, math and malformed numbers', () => {
  expect([
    ['$SOL $BTC $ETH', []], ['buy 1 $SOL', []], ['$5 SOL', []], ['$100 USDC', []], ['100 USDC', []], ['BUSD 5', []],
    ['BTC/USD 97,000', []], ['EUR/USD 1.08', []],
    ['const $1abc = 2', []], ['${price}', []], ['$HOME/bin', []], ['$(id)', []], ['/^a$/', []], ['$1.toFixed(2)', []],
    ['x+$5', []], ['$a$', []], ['$5$', []], ['$$5', []],
    ['$1,23', []], ['$12,34.5', []], ['$1,2345', []], ['$1.234.567', []], ['$1.299,99', []], ['1.299,99 USD', []],
    ["$1'299", []], ['$1\u00a0299', []], ['$1\u202f299,00', []], ['1 299 USD', []], ['1\u00a0000 USD', []],
    ['$99999999999999999999', []], ['−$5', []], ['-$100', []], ['1.002 SOL', []], ['1.002 $SOL', []],
    ['≈0.5 SOL', []]
  ]);
});
test('a number that may go on after a space stays in USD', () => {
  expect([
    ['income is USD 45 284 a year', []], ['OECD average of USD 33 604 and', []], ['a $25 000 grant', []],
    ['$5 100% guaranteed', [5]], ['$20 128GB model', [20]], ['$10 100-pack', [10]], ['$1,500 300 sold', [1500]],
    ['$4.99 100 pieces', [4.99]], ['$5 1000 times', [5]]
  ]);
});
test('a bare "$" can be switched off without losing explicit USD', () => {
  expect([['$5', []], ['$10-20', []], ['US$5', [5]], ['USD 5', [5]], ['5 USD', [5]], ['$5 USD', [5]]], {bareDollar: false});
});
test('detection is stable on long and repetitive text', () => {
  const text = 'Item $12.50 and $1,000. '.repeat(20000);
  const start = Date.now();
  assert.equal(detect(text).length, 40000);
  assert.ok(Date.now() - start < 2000, 'linear in the length of the text');
  assert.equal(detect('$' + '1,000'.repeat(5000)).length, 0);
});
test('labels: ranges, ticker, zero, huge and tiny amounts', () => {
  const settings = {precisionMode: 'normal', displayStyle: 'clean'};
  assert.equal(label({usd: 10, high: 20}, 100, settings), '0.1000–0.2000 SOL');
  assert.equal(label({usd: 10}, 100, {...settings, displayStyle: 'ticker'}), '0.1000 $SOL');
  assert.equal(label({usd: 2.5e6}, 100, settings), '25,000.00 SOL');
  assert.equal(label({usd: 0}, 100, settings), '0 SOL');
  assert.equal(label({usd: 0, high: 20}, 100, {...settings, displayStyle: 'ticker'}), '0–0.2000 $SOL');
  assert.equal(label({usd: 10}, 0, settings), null);
  assert.equal(label({usd: 10, high: Infinity}, 100, settings), null);
  // Degen mode keeps every digit but never switches to exponent notation.
  assert.equal(format(1e-8, 'degen'), '0.00000001');
  assert.equal(format(1.5e-7, 'degen'), '0.00000015');
  assert.match(format(0.000001 / 99.82, 'degen'), /^0\.00000001\d+$/);
  assert.equal(format(0, 'degen'), '0');
  assert.equal(convert(1e12, 100, 'normal'), '10.00B');
});
test('protected hosts, including lookalikes and trailing dots', () => {
  for (const host of ['chase.com', 'chase.com.', 'SECURE.Chase.com', 'www.americanexpress.com', 'client.schwab.com',
    'online.citibank.com', 'pro.coinbase.com', 'www.tax.service.gov.uk', 'mybank.bank', 'onlinebanking.example.com',
    'netbanking.example.in', 'www.firstcreditunion.org']) {
    assert.equal(SolifySites.isProtected(host), true, host);
  }
  for (const host of ['notchase.com', 'chase.com.evil.test', 'chase.community', 'mychase.com.shop.test', 'powerbank.store',
    'bankrate.example', 'banking-news.example', 'square.example', 'gov.uk', 'example.com']) {
    assert.equal(SolifySites.isProtected(host), false, host);
  }
});
test('crypto sites stay in dollars, and sites that only sound like them don\'t', () => {
  for (const host of ['axiom.trade', 'gmgn.ai', 'photon-sol.tinyastro.io', 'neo.bullx.io', 'trade.padre.gg', 'pump.fun',
    'swap.pump.fun', 'www.bonk.fun', 'dexscreener.com', 'www.coingecko.com', 'www.tradingview.com', 'kolscan.io',
    'solscan.io', 'explorer.solana.com', 'jup.ag', 'app.meteora.ag', 'app.hyperliquid.xyz', 'polymarket.com',
    'web3.okx.com', 'magiceden.io', 'app.0.xyz']) {
    assert.equal(SolifySites.isProtected(host), true, host);
  }
  for (const host of ['solana.com', 'pumps.fun', 'mypump.fun', 'axiom.com', 'photon.com', '10.xyz', 'fluid.com',
    'ledger.com', 'dexscreener.com.evil.test']) {
    assert.equal(SolifySites.isProtected(host), false, host);
  }
});
test('checkout and payment addresses', () => {
  const at = url => SolifySites.protection(new URL(url));
  for (const url of ['https://shop.example/checkout', 'https://shop.example/checkout/step-2', 'https://shop.example/Checkouts/abc',
    'https://shop.example/account/billing/', 'https://shop.example/payment.html', 'https://www.amazon.com/gp/buy/spc/handlers',
    'https://shop.example/#/checkout', 'https://checkout.shop.example/', 'https://pay.shop.example/x', 'https://billing.shop.example/']) {
    assert.equal(at(url), 'payment', url);
  }
  for (const url of ['https://shop.example/cart', 'https://shop.example/pricing', 'https://shop.example/checkout-bags',
    'https://shop.example/blog/payments-explained', 'https://payless.example/', 'https://shop.example/#reviews']) {
    assert.equal(at(url), null, url);
  }
  assert.equal(at('https://chase.com/checkout'), 'financial');
});
test('which pages use "$" for another currency', () => {
  const foreign = SolifySites.isForeignDollar;
  for (const context of [{host: 'www.amazon.ca'}, {host: 'shop.com.au'}, {host: 'store.com.mx.'}, {host: 'x.com.co'},
    {host: 'shop.example', lang: 'en-CA'}, {host: 'shop.example', lang: 'es_MX'}, {host: 'shop.example', lang: 'zh-Hant-TW'},
    {host: 'shop.example', currencies: ['AUD']}]) {
    assert.equal(foreign(context), true, JSON.stringify(context));
  }
  for (const context of [{host: 'www.amazon.com'}, {host: 'startup.co'}, {host: 'twitch.tv'}, {host: 'ca.example.com'},
    {host: '127.0.0.1', lang: 'en'}, {host: 'x.com', lang: 'en-US'}, {host: 'x.co.uk', lang: 'en-GB'}, {host: 'x.com', lang: 'ca'},
    {host: 'shop.ca', currencies: ['USD']}, {host: 'x.com', lang: 'en-CA', currencies: ['usd']}]) {
    assert.equal(foreign(context), false, JSON.stringify(context));
  }
});
test('demo site engine copies match the extension source', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const root = path.resolve(__dirname, '..');
  for (const [copy, source] of [['detector.js', 'content/detector.js'], ['formatting.js', 'utils/formatting.js'], ['converter.js', 'content/converter.js'], ['scanner.js', 'content/scanner.js'], ['observer.js', 'content/observer.js']]) {
    assert.equal(fs.readFileSync(path.join(root, 'demo-site/engine', copy), 'utf8'), fs.readFileSync(path.join(root, source), 'utf8'),
      `demo-site/engine/${copy} is stale. Copy ${source} over it.`);
  }
  for (const image of ['assets/solana.svg', 'assets/logo.svg']) {
    assert.equal(fs.readFileSync(path.join(root, 'demo-site', image), 'utf8'), fs.readFileSync(path.join(root, image), 'utf8'));
  }
});
test('the popup fills in fields the bug form has', () => {
  const form = fs.readFileSync(path.join(__dirname, '../.github/ISSUE_TEMPLATE/bug.yml'), 'utf8');
  for (const id of ['site', 'version']) assert.match(form, new RegExp(`^    id: ${id}$`, 'm'));
  assert.match(fs.readFileSync(path.join(__dirname, '../popup/popup.html'), 'utf8'), /issues\/new\?template=bug\.yml"/);
});
test('the newest changelog entry is the version in the manifest', () => {
  const [, newest] = fs.readFileSync(path.join(__dirname, '../CHANGELOG.md'), 'utf8').match(/^## (.+)$/m);
  assert.equal(newest, require('../manifest.json').version);
});
test('the Firefox manifest matches the Chrome one except for what only Firefox needs', () => {
  const {background, browser_specific_settings, ...firefox} = require('../manifest.firefox.json');
  const {background: chrome, ...shared} = require('../manifest.json');
  assert.deepEqual(firefox, shared);
  assert.deepEqual(background, {scripts: [chrome.service_worker]});
  // A different ID would be a new add-on to Mozilla, and its users would stop getting updates.
  assert.equal(browser_specific_settings.gecko.id, 'solify@ztxv.github.io');
});
