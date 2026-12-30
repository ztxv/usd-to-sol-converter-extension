// Layout, framework and safety fixtures run against the real extension in Chromium, or in Firefox.
//   node tests/compat.cjs
//   BROWSER=firefox node tests/compat.cjs
//   EXTENSION_DIR=/path/to/other-build node tests/compat.cjs   (to show what a change fixed)
// The quote is fixed at $100 per SOL, so $19.99 reads as 0.1999 SOL.
const {test, before, after} = require('node:test');
const assert = require('node:assert/strict');
const {launch} = require('./harness.cjs');

let app, page;
before(async () => {
  app = await launch({extension: process.env.EXTENSION_DIR, rate: 100});
  page = await app.context.newPage();
});
after(async () => { await app.close(); });

const on = (extra = {}) => app.settings({enabled: true, displayStyle: 'clean', ...extra});
const off = () => app.settings({enabled: false});
const flat = text => text.replace(/\s+/g, ' ').trim();
// Visible markup only: fixture scripts are not part of what a person reads.
const text = selector => page.locator(selector).evaluate(element => {
  const copy = element.cloneNode(true);
  for (const script of copy.querySelectorAll('script,style')) script.remove();
  return copy.textContent;
}).then(flat);
const until = async (read, expected, message) => {
  let actual;
  for (let i = 0; i < 80; i++) {
    actual = await read();
    if (actual === expected) return;
    await page.waitForTimeout(25);
  }
  assert.equal(actual, expected, message);
};
// A plain price on every page: once it has converted, SOLify has been over the whole document.
const control = '<p id="control">$1</p>';
const scanned = () => page.waitForFunction(() => document.querySelector('#control [data-solified]'), null, {timeout: 5000});

async function load(html, {enabled = true, path, settings} = {}) {
  await off();
  await app.goto(page, `${control}<div id="t">${html}</div>`, path);
  await page.waitForTimeout(40);
  if (enabled) { await on(settings); await scanned(); }
}
const snapshot = () => page.evaluate(() => {
  const root = document.getElementById('t');
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  window.textNodes = [];
  while (walker.nextNode()) window.textNodes.push(walker.currentNode);
  return root.innerHTML;
});

// Converts, then restores to identical markup with the very same text nodes.
async function roundTrip(html, expected) {
  await load(html, {enabled: false});
  const markup = await snapshot();
  await on();
  await scanned();
  await until(() => text('#t'), expected);
  await off();
  await until(() => page.locator('#t').innerHTML(), markup, 'restored markup');
  assert.equal(await page.evaluate(() => {
    const walker = document.createTreeWalker(document.getElementById('t'), NodeFilter.SHOW_TEXT);
    return window.textNodes.every(node => walker.nextNode() === node) && !walker.nextNode();
  }), true, 'original text nodes are still the ones in the page');
}
async function untouched(html) {
  await load(html, {enabled: false});
  const markup = await snapshot();
  await on();
  await scanned();
  await page.waitForTimeout(120);
  assert.equal(await page.locator('#t').innerHTML(), markup);
}

// ---------------------------------------------------------------- prices split across the DOM
const splits = {
  'superscript cents': ['<span>$</span><span>19</span><sup>99</sup>', '0.1999 SOL'],
  'currency, amount, decimal and cents spans': ['<span class="currency">$</span><span class="amount">1,299</span><span class="decimal">.</span><span class="cents">99</span>', '13.000 SOL'],
  'cents nested inside the dollars': ['<span>$49<span>.99</span></span>', '0.4999 SOL'],
  'separate currency code': ['<div class="price"><span>USD</span> <strong>49.99</strong></div>', '0.4999 SOL'],
  'code spaced only by CSS': ['<div><span style="margin-right:6px">USD</span><strong>49.99</strong></div>', '0.4999 SOL'],
  'number followed by a code element': ['<div><b>49.99</b> <small>USD</small></div>', '0.4999 SOL'],
  'superscript symbol and cents': ['<sup>$</sup><span style="font-size:32px">19</span><sup>95</sup>', '0.1995 SOL'],
  'cents marked only by class': ['<span>$</span><span style="font-size:28px">24</span><span class="price-cents">98</span>', '0.2498 SOL'],
  'cents raised with flexbox': ['<div style="display:inline-flex;align-items:flex-start"><span>$</span><span style="font-size:32px">24</span><span style="font-size:13px">98</span></div>', '0.2498 SOL'],
  'bold symbol before a sentence': ['<p>The round was <b>$</b>100 million in total.</p>', 'The round was 1.00M SOL in total.'],
  'abbreviation in its own element': ['<span>$2.5</span><span>M</span>', '25,000.00 SOL'],
  'split price inside a label and a unit': ['<p>Plan: <span><span>$</span><span>10</span></span><span>/mo</span></p>', 'Plan: 0.1000 SOL/mo'],
  'two split prices, original struck through': ['<s><span>$</span><span>149</span><sup>99</sup></s> <b><span>$</span><span>99</span><sup>99</sup></b>', '1.500 SOL 0.9999 SOL'],
  'split price next to a whole one': ['<span>Was $5, now <b>$</b>3 only</span>', 'Was 0.05000 SOL, now 0.03000 SOL only'],
  'framework text nodes': ['<p id="x"></p><script>x.append("$", "49.99")</script>', '0.4999 SOL'],
  'framework text nodes with surrounding copy': ['<p id="x"></p><script>x.append("Only $", "1,299", " today")</script>', 'Only 12.990 SOL today'],
  'server-rendered comment separators': ['<p>$<!-- -->49.99</p>', '0.4999 SOL'],
  'a range, then a price with its code': ['<span>$10-$20 </span><span>49.99 USD</span>', '0.1000 SOL-0.2000 SOL 0.4999 SOL'],
  'footnote marker stays a footnote': ['<p><span>$499</span><sup>1</sup></p>', '4.990 SOL1'],
  'label and price in separate spans with a gap': ['<span>Model 15</span><span style="margin-left:12px">$799</span>', 'Model 157.990 SOL']
};
for (const [name, [html, expected]] of Object.entries(splits)) {
  test(`split price: ${name}`, () => roundTrip(html, expected));
}

const unrelated = {
  'digits run straight into the price': '<span>$5</span><span>2 left</span>',
  'symbol and number stacked in blocks': '<div>$</div><div>19</div>',
  'symbol and number in separate table cells': '<table><tbody><tr><td>$</td><td>100</td></tr></tbody></table>',
  'line break between symbol and number': '<p>$<br>19</p>',
  'code and number at opposite ends of a row': '<div style="display:flex;justify-content:space-between;width:500px"><span>USD</span><span>49</span></div>',
  'struck symbol, plain number': '<p><s>$</s><span>49</span></p>',
  'two numbers with nothing marking cents': '<span>$</span><span>19</span><span>99</span>',
  'country code in its own element': '<p><span>CA</span><span>$100</span></p>',
  'currency code in the next element': '<p><span>$100</span> <span>CAD</span></p>',
  'split price in editable text': '<div contenteditable="true"><span>$</span><span>19</span><sup>99</sup></div>',
  'prices in options and inputs': '<select><option>$10</option></select><input value="$10"><textarea>$10</textarea>',
  'code viewers and rendered math': '<div class="blob-code">echo $1 $2</div><div class="monaco-editor"><span>$1</span></div><span class="katex">$1</span><div role="code">$5</div>',
  'payment form with a card field': '<form><p>Total: $49.99</p><p><span>$</span><span>5</span></p><input autocomplete="cc-number"></form>',
  'split price inside a link with its own footnote link': '<p><span>$</span><a href="#1">19</a></p>'
};
for (const [name, html] of Object.entries(unrelated)) {
  test(`leaves alone: ${name}`, () => untouched(html));
}

test('accessible pair: the visible copy converts, the spoken copy keeps USD', async () => {
  await roundTrip('<div><span aria-hidden="true"><span>$</span><span style="font-size:28px">14</span><sup>97</sup></span>' +
    '<span style="position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)">current price $14.97</span></div>',
  '0.1497 SOLcurrent price $14.97');
});

test('links keep their listeners around split prices', async () => {
  await load('<a id="a" href="#x"><span>$</span><span>19</span><sup>99</sup></a><script>window.clicks=0;a.onclick=e=>{e.preventDefault();clicks++}</script>');
  await until(() => text('#a'), '0.1999 SOL');
  await page.locator('#a [data-solified]').click();
  assert.equal(await page.evaluate(() => window.clicks), 1);
});

// ---------------------------------------------------------------- frameworks and dynamic pages
const framework = '<p id="x"></p><script>window.node = document.createTextNode("$5"); x.append(node);</script>';

test('framework: an update to its own text node shows the new price', async () => {
  await load(framework);
  await until(() => text('#x'), '0.05000 SOL');
  await page.evaluate(() => { window.node.data = '$10'; });
  await until(() => text('#x'), '0.1000 SOL');
  await page.evaluate(() => { window.node.nodeValue = 'Sold out'; });
  await until(() => text('#x'), 'Sold out');
});
test('framework: it can still remove, replace and insert around its text node', async () => {
  await load(framework);
  await until(() => text('#x'), '0.05000 SOL');
  assert.equal(await page.evaluate(() => {
    x.insertBefore(document.createTextNode('From '), window.node);
    x.removeChild(window.node);
    return 'ok';
  }), 'ok');
  await until(() => text('#x'), 'From');
  await page.evaluate(() => x.append(window.node));
  await until(() => text('#x'), 'From 0.05000 SOL');
});
test('framework: updating one part of a split price recomputes it', async () => {
  await load('<p id="x"></p><script>window.parts = ["$", "19"].map(t => document.createTextNode(t)); x.append(...parts);</script>');
  await until(() => text('#x'), '0.1900 SOL');
  await page.evaluate(() => { window.parts[1].data = '42'; });
  await until(() => text('#x'), '0.4200 SOL');
  await off();
  await until(() => text('#x'), '$42');
});
test('framework: a price updated while SOLify is paused is not overwritten by restoring', async () => {
  await load(framework);
  await until(() => text('#x'), '0.05000 SOL');
  await off();
  await until(() => text('#x'), '$5');
  await page.evaluate(() => { window.node.data = '$7'; });
  await on();
  await until(() => text('#x'), '0.07000 SOL');
  await off();
  await until(() => text('#x'), '$7');
});
test('a script that removes only the converted span does not lose the price', async () => {
  await load('<p id="x">Now $25 each</p>');
  await until(() => text('#x'), 'Now 0.2500 SOL each');
  await page.evaluate(() => x.querySelector('[data-solified]').remove());
  await until(() => text('#x'), 'Now 0.2500 SOL each');
  await off();
  await until(() => text('#x'), 'Now $25 each');
});
test('cloned markup, as carousels make, is restored too', async () => {
  await load('<div id="slide"><p>$25</p><p><span>$</span><span>19</span><sup>99</sup></p></div>');
  await until(() => text('#slide'), '0.2500 SOL0.1999 SOL');
  await page.evaluate(() => { const copy = slide.cloneNode(true); copy.id = 'copy'; slide.after(copy); });
  await until(() => text('#copy'), '0.2500 SOL0.1999 SOL');
  await off();
  await until(() => text('#copy'), '$25$19.99');
  await until(() => text('#slide'), '$25$1999');
});
test('re-serialised innerHTML is still reversible', async () => {
  await load('<div id="x"><p>Total $25.50</p></div>');
  await until(() => text('#x'), 'Total 0.2550 SOL');
  await page.evaluate(() => { x.innerHTML = x.innerHTML; });
  await page.waitForTimeout(150);
  await off();
  await until(() => text('#x'), 'Total $25.50');
});
test('a removed and later reinserted product converts again and restores', async () => {
  await load('<div id="x"><article id="card"><span>$</span><span>19</span><sup>99</sup></article></div>');
  await until(() => text('#x'), '0.1999 SOL');
  await page.evaluate(() => { window.card = document.getElementById('card'); card.remove(); });
  await page.waitForTimeout(150);
  assert.equal(await page.evaluate(() => window.card.textContent), '$1999', 'detached markup is handed back clean');
  await page.evaluate(() => x.append(window.card));
  await until(() => text('#x'), '0.1999 SOL');
  await off();
  await until(() => text('#x'), '$1999');
});
test('moving converted content around keeps one label per price', async () => {
  await load('<ul id="x"><li id="a">$10</li><li id="b">$20</li></ul>');
  await until(() => text('#x'), '0.1000 SOL0.2000 SOL');
  await page.evaluate(() => x.prepend(b));
  await page.waitForTimeout(150);
  assert.equal(await text('#x'), '0.2000 SOL0.1000 SOL');
  assert.equal(await page.locator('#x [data-solified]').count(), 2);
  await off();
  await until(() => text('#x'), '$20$10');
});
test('cents that arrive after the dollars are folded into one price', async () => {
  await load('<p id="x"><span>$</span><span>19</span></p>');
  await until(() => text('#x'), '0.1900 SOL');
  await page.evaluate(() => x.insertAdjacentHTML('beforeend', '<sup>99</sup>'));
  await until(() => text('#x'), '0.1999 SOL');
});
test('virtualised list: recycled rows show their new prices', async () => {
  await load('<ul id="x"><li>$1.00</li><li><span>$</span><span>2</span><sup>50</sup></li></ul>');
  await until(() => text('#x'), '0.01000 SOL0.02500 SOL');
  for (const [first, second] of [['$3', '4'], ['$5', '6']]) {
    await page.evaluate(([first, second]) => {
      x.children[0].textContent = first;
      x.children[1].children[1].textContent = second;
    }, [first, second]);
  }
  await until(() => text('#x'), '0.05000 SOL0.06500 SOL');
});
test('a site that keeps rewriting the same price is left alone instead of looping', async () => {
  await load('<p id="x">$5</p><script>window.writes = 0; window.timer = setInterval(() => { x.textContent = "$5"; writes++; }, 60);</script>');
  await page.waitForTimeout(2000);
  await until(() => page.locator('#x [data-solified]').count(), 0);
  assert.equal(await text('#x'), '$5');
  await page.evaluate(() => clearInterval(window.timer));
  await until(() => text('#x'), '0.05000 SOL', 'converted once the site is quiet');
});
test('a site that puts its prices back for a while as it loads still ends up converted', async () => {
  const price = '<div class="row" style="display:flex"><span>$</span><span style="font-size:60px">15</span>' +
    '<span style="position:absolute;width:1px;height:1px;overflow:hidden">.</span><span>87</span></div>';
  await load(`${price}<p class="row">Save $6.00 (27%)</p><script>
    const rows = [...document.querySelectorAll('.row')].map(row => [row, [...row.childNodes], [...row.childNodes].map(n => n.textContent)]);
    window.undone = 0;
    const undo = () => { if (undone < 40 && document.querySelector('.row [data-solified]')) { undone++;
      for (const [row, nodes, texts] of rows) { nodes.forEach((n, i) => { n.textContent = texts[i]; }); row.replaceChildren(...nodes); } } };
    window.timer = setInterval(undo, 15); setTimeout(() => clearInterval(timer), 1200);</script>`);
  await page.waitForTimeout(1300);
  assert.ok(await page.evaluate(() => undone) >= 5);
  await until(() => text('#t'), '0.1587 SOL.Save 0.06000 SOL (27%)');
});
test('a site that never lets go keeps its own prices, without endless flicker', async () => {
  await load('<p id="x">$5</p><script>window.fights = 0; new MutationObserver(() => { if (x.querySelector("[data-solified]")) { fights++; x.textContent = "$5"; } }).observe(x, {childList: true, subtree: true, characterData: true});</script>');
  await page.waitForTimeout(2500);
  const fights = await page.evaluate(() => window.fights);
  assert.ok(fights >= 5 && fights <= 15, String(fights));
  assert.equal(await text('#x'), '$5');
});
test('prices in menus, tabs and dialogs convert when they are opened', async () => {
  await load('<style>.closed{display:none}</style><div id="menu" class="closed"><p>$30</p><p><span>$</span><span>40</span></p></div>' +
    '<details id="d"><summary>More</summary><p>$50</p></details>');
  assert.equal(await page.locator('#menu [data-solified]').count(), 0);
  await page.evaluate(() => { menu.classList.remove('closed'); d.open = true; });
  await until(() => text('#menu'), '0.3000 SOL0.4000 SOL');
  await until(() => text('#d p'), '0.5000 SOL');
});
test('prices in page regions marked aria-hidden behind a dialog are still converted', async () => {
  await load('<main aria-hidden="true"><p>Shoes $115</p></main> <div><i aria-hidden="true">$99</i></div>');
  await until(() => text('#t'), 'Shoes 1.150 SOL 0.9900 SOL');
  await load('<p>Socks $14</p>', {enabled: false});
  await page.evaluate(() => t.setAttribute('aria-hidden', 'true'));
  await on();
  await scanned();
  await until(() => text('#t'), 'Socks 0.1400 SOL');
});
test('prices that a dialog has made inert are still converted', async () => {
  await load('<main inert><h2>A $1,000 gift</h2></main> <div inert><b>$5</b></div>');
  await until(() => text('#t'), 'A 10.000 SOL gift 0.05000 SOL');
});
test('a dialog that marks the page aria-hidden does not flip prices back to USD', async () => {
  await load('<div id="x"><p>$10</p></div>');
  await until(() => text('#x'), '0.1000 SOL');
  await page.evaluate(() => x.setAttribute('aria-hidden', 'true'));
  await page.waitForTimeout(150);
  assert.equal(await text('#x'), '0.1000 SOL');
});
test('open shadow roots: initial, updated and restored', async () => {
  await load('<div id="host"></div><script>window.shadow = host.attachShadow({mode:"open"}); shadow.innerHTML = "<p>$12</p><p><span>$</span><span>3</span><sup>50</sup></p>";</script>');
  const read = () => page.evaluate(() => [...window.shadow.children].map(p => p.textContent).join('|'));
  await until(read, '0.1200 SOL|0.03500 SOL');
  await page.evaluate(() => window.shadow.append(Object.assign(document.createElement('p'), {textContent: '$7'})));
  await until(read, '0.1200 SOL|0.03500 SOL|0.07000 SOL');
  await off();
  await until(read, '$12|$350|$7');
});
test('a shadow root inside editable content is left alone', async () => {
  await load('<div contenteditable="true"><div id="host"></div></div><script>host.attachShadow({mode:"open"}).innerHTML = "<p>$12</p>";</script>');
  await page.waitForTimeout(150);
  assert.equal(await page.evaluate(() => host.shadowRoot.textContent), '$12');
});
test('ten fast restore and resume cycles leave identical markup', async () => {
  await load('<p>$5 and <span>$</span><span>19</span><sup>99</sup></p>', {enabled: false});
  const markup = await snapshot();
  await on();
  await scanned();
  await until(() => text('#t'), '0.05000 SOL and 0.1999 SOL');
  for (let i = 0; i < 10; i++) { await off(); await on(); }
  await until(() => text('#t'), '0.05000 SOL and 0.1999 SOL');
  assert.equal(await page.locator('#t [data-solified]').count(), 2);
  await off();
  await until(() => page.locator('#t').innerHTML(), markup);
});
test('display and precision changes apply to split prices', async () => {
  await load('<p><span>$</span><span>19</span><sup>99</sup></p>');
  await on({displayStyle: 'ticker', precisionMode: 'meme'});
  await until(() => text('#t'), '0.20 $SOL');
  await on({displayStyle: 'logo', precisionMode: 'degen'});
  await until(() => text('#t'), String(19.99 / 100) + ' SOL');
  assert.equal(await page.locator('#t [data-solified] > [aria-hidden]').count(), 1);
});

// ---------------------------------------------------------------- changes after conversion
// Each case converts, lets the page change around the price, then restores.
const later = {
  'the page moves a converted text node elsewhere': [
    '<p id="a"></p><p> then </p><p id="b"></p><script>a.append("$10")</script>', '0.1000 SOL then',
    'b.append(a.firstChild)', ' then 0.1000 SOL', ' then $10'],
  'the page reorders its own text nodes': [
    '<p id="a"></p><script>a.append("$10", " and more")</script>', '0.1000 SOL and more',
    'a.append(a.firstChild)', ' and more0.1000 SOL', ' and more$10'],
  'a currency code arrives after the price': [
    '<p id="a"><span>$10</span></p>', '0.1000 SOL',
    'a.insertAdjacentHTML("beforeend", " <span>CAD</span>")', '$10 CAD', '$10 CAD'],
  'a country code arrives before the price': [
    '<p id="a"><span>$10</span></p>', '0.1000 SOL',
    'a.prepend("CA ")', 'CA $10', 'CA $10'],
  '"USD" arrives before the price': [
    '<p id="a"><span>$10</span></p>', '0.1000 SOL',
    'a.prepend("USD ")', '0.1000 SOL', 'USD $10'],
  'removing what stood between the price and more digits': [
    '<p id="a"><b>$10</b><i> or </i><b>19</b></p>', '0.1000 SOL or 19',
    'a.querySelector("i").remove()', '$1019', '$1019'],
  '"USD" and a count appear after a converted price': [
    '<p id="a"><span>$5</span></p>', '0.05000 SOL',
    'a.insertAdjacentHTML("beforeend", " <span>USD</span> <span>3</span> left")', '0.05000 SOL USD 3 left', '$5 USD 3 left'],
  'the amount arrives after "now $" in a text already holding a price': [
    '<p id="a"></p><script>a.append("Was $80, now $")</script>', 'Was 0.8000 SOL, now $',
    'a.append("49")', 'Was 0.8000 SOL, now 0.4900 SOL', 'Was $80, now $49'],
  'a range in another currency is freed when the code before it goes': [
    '<p id="a"><span>CAD</span><span>$10-$20</span></p>', 'CAD$10-$20',
    'a.firstChild.firstChild.data = "Now "', 'Now 0.1000 SOL-0.2000 SOL', 'Now $10-$20'],
  'the page puts something inside a split price': [
    '<p id="a"><span>$</span><span>1,299</span></p>', '12.990 SOL',
    'a.lastChild.before(Object.assign(document.createElement("b"), {textContent: "CAD "}))', '$CAD 1,299', '$CAD 1,299'],
  '"$" arrives before a price written with its code': [
    '<p id="a"><span></span><span> 49.99 USD</span></p>', '0.4999 SOL',
    'a.firstChild.textContent = "now $"', 'now 0.4999 SOL', 'now $ 49.99 USD']
};
for (const [name, [html, first, change, then, restored]] of Object.entries(later)) {
  test(`after conversion: ${name}`, async () => {
    await load(html);
    await until(() => text('#t'), flat(first));
    await page.evaluate(change);
    await page.waitForTimeout(150);
    await until(() => text('#t'), flat(then));
    await off();
    await until(() => text('#t'), flat(restored), 'restored text');
    assert.equal(await page.locator('#t [data-solified]').count(), 0);
  });
}

// Numbers that keep changing near a price, but aren't part of it, must not disturb it.
const tickers = {
  'in the next paragraph': '<p>$10</p><p id="n">0</p>',
  'in the next block': '<div>$10</div><div id="n">0</div>',
  'spaced apart on the same line': '<span>$10</span><span id="n" style="margin-left:30px">0</span>',
  'spaced apart, two digits': '<span>$10</span><span id="n" style="margin-left:30px">00</span>',
  'before the price': '<span id="n">0</span> <span>sold at $10</span>',
  'in the next table cell': '<table><tbody><tr><td>$10</td><td id="n">0</td></tr></tbody></table>'
};
for (const [name, html] of Object.entries(tickers)) {
  test(`a counter ${name} leaves the price converted`, async () => {
    await load(html);
    await until(() => page.locator('#t [data-solified]').count(), 1);
    const reverted = await page.evaluate(async () => {
      let reverted = 0;
      new MutationObserver(list => {
        for (const item of list) for (const node of item.removedNodes) if (node.dataset?.solified) reverted++;
      }).observe(t, {subtree: true, childList: true});
      for (let i = 10; i < 30; i++) {
        n.firstChild.data = String(i);
        await new Promise(resolve => setTimeout(resolve, 60));
      }
      return reverted;
    });
    assert.equal(reverted, 0, 'the converted price was undone');
    assert.match(await text('#t'), /0\.1000 SOL/);
  });
}

// ---------------------------------------------------------------- page-level protections
test('pages in another dollar currency convert only explicit USD', async () => {
  await off();
  await app.goto(page, '<!doctype html><html lang="en-CA"><body><p id="control">US$1</p><div id="t">$49.99 · US$5 · 5 USD</div></body></html>');
  await on();
  await scanned();
  await until(() => text('#t'), '$49.99 · 0.05000 SOL · 0.05000 SOL');
});
test('a page that declares CAD prices is left in CAD', async () => {
  await off();
  await app.goto(page, '<!doctype html><html lang="en"><head><meta property="og:price:currency" content="CAD"></head><body><p id="control">US$1</p><div id="t">$49.99</div></body></html>');
  await on();
  await scanned();
  assert.equal(await text('#t'), '$49.99');
});
test('.ca hosts keep their dollars', async () => {
  await off();
  await page.route('https://store.example.ca/**', route => route.fulfill({contentType: 'text/html', body: '<p id="control">US$1</p><p id="t">$100</p>'}));
  await page.goto('https://store.example.ca/item');
  await on();
  await scanned();
  assert.equal(await text('#t'), '$100');
});
test('checkout addresses are never converted', async () => {
  await off();
  await page.route('https://shop.example.test/**', route => route.fulfill({contentType: 'text/html', body: '<p id="t">$100</p>'}));
  await on();
  await page.goto('https://shop.example.test/checkout/payment');
  await page.waitForTimeout(400);
  assert.equal(await page.locator('#t').innerHTML(), '$100');
});
test('single-page navigation into a checkout restores USD, and out again converts', async () => {
  await load('<p id="x">$10</p><div id="more"></div>');
  await until(() => text('#x'), '0.1000 SOL');
  await page.evaluate(() => { history.pushState({}, '', '/checkout'); more.innerHTML = '<p>$20</p>'; });
  await until(() => text('#x'), '$10');
  await page.waitForTimeout(100);
  assert.equal(await text('#more'), '$20');
  await page.evaluate(() => history.pushState({}, '', '/products'));
  await until(() => text('#x'), '0.1000 SOL');
  await until(() => text('#more'), '0.2000 SOL');
});
test('settings changed while a page sat in the back/forward cache apply on return', async () => {
  await load('<p id="x">$10</p>');
  await until(() => text('#x'), '0.1000 SOL');
  const url = page.url();
  await app.goto(page, '<p>elsewhere</p>');
  await on({displayStyle: 'ticker'});
  // In Firefox, Playwright misses the end of a navigation that comes from the cache, so page.goBack() and
  // locators would wait for it forever.
  await page.evaluate(() => { setTimeout(() => history.back()); });
  await page.waitForFunction(url => location.href === url &&
    document.querySelector('#x').textContent === '0.1000 $SOL', url, {timeout: 5000});
});
test('an expired quote is replaced, or the page returns to USD', async () => {
  await off();
  // The quote expires about two seconds after the page starts using it.
  await app.seedRate(100, Date.now() - 15 * 60_000 + 2500);
  try {
    await app.goto(page, '<p id="control">$1</p><div id="t">$10</div>');
    await on();
    await until(() => text('#t'), '0.1000 SOL');
    await page.waitForTimeout(3500);
    await until(() => text('#t'), '$10', 'providers are unreachable in tests, so the page goes back to USD');
  } finally {
    await app.seedRate(100);
  }
});
test('aggressive page CSS cannot reshape the converted price', async () => {
  await load('<style>span{display:block!important;padding:30px;margin:20px;background:red;font-size:40px}span span{width:100%;padding:10px;background:none!important}</style><p style="font-size:14px">Cost $5 today</p>',
    {settings: {displayStyle: 'logo'}});
  await until(() => page.locator('#t [data-solified]').count(), 1);
  const look = await page.locator('#t [data-solified]').evaluate(span => {
    const style = getComputedStyle(span);
    const img = span.firstChild.getBoundingClientRect();
    return {display: style.display, padding: style.paddingTop, size: style.fontSize, logo: Math.round(img.width)};
  });
  assert.deepEqual(look, {display: 'inline', padding: '0px', size: '14px', logo: 14});
});

const moved = {
  'a waiting "$"': ['<p id="x"><span>$</span></p><div><b id="n">1,299 USD</b></div>', 'x.append(n)', '12.990 SOL'],
  'its superscript cents': ['<p id="x"><sup>99</sup></p><div><span id="n">$19</span></div>', 'x.prepend(n)', '0.1999 SOL'],
  'a currency name': ['<p id="x">CA </p><div><span id="n">$5</span></div>', 'x.append(n)', 'CA $5'],
  'the rest of its suffix': ['<p id="x"><b>M</b></p><div><span id="n">$5</span></div>', 'x.prepend(n)', '50,000.00 SOL']
};
for (const [name, [html, change, want]] of Object.entries(moved)) {
  test(`a converted price moved next to ${name} is read again`, async () => {
    await load(html + '<div id="ready">$1</div>');
    await page.waitForFunction(() => document.querySelector('#ready [data-solified]'));
    await page.evaluate(change);
    await until(() => text('#x'), want);
  });
}

for (const [verb, change] of Object.entries({removes: 'm.firstChild.remove()', 'moves away': 'away.append(m.firstChild)'})) {
  test(`a "$" joins the number behind a price the page ${verb}`, async () => {
    await load('<p id="x"><span>$</span><span id="m"> $5 </span><span>1,299 USD</span></p><p id="away"></p><div id="ready">$1</div>');
    await page.waitForFunction(() => document.querySelectorAll('#x [data-solified]').length === 2);
    await page.evaluate(change);
    await until(() => text('#x'), '12.990 SOL');
  });
}

test('digits given back when a split price is broken up are read with the price beside them', async () => {
  await load('<s id="x"></s><p id="away"></p><div id="ready">$1</div>');
  await page.evaluate(() => {
    window.was = document.createTextNode(' now $ ');
    x.append('$', '19', was, '19');
  });
  await page.waitForFunction(() => x.querySelectorAll('[data-solified]').length === 2);
  await page.evaluate(() => away.append(was));
  // What is left reads "$1919", which SOLify can't tell apart, so both pieces stay as written.
  await until(() => text('#x'), '$1919');
});

test('a "USD" given back when a split price is rewritten joins the price after it', async () => {
  await load('<p id="x"></p><div id="ready">$1</div>');
  await page.evaluate(() => {
    window.first = document.createTextNode('19.99 ');
    x.append(first, document.createTextNode('USD '), '$2.5');
  });
  await until(() => text('#x'), '0.1999 SOL 0.02500 SOL');
  await page.evaluate(() => { first.data = 'now '; });
  await until(() => text('#x'), 'now 0.02500 SOL');
});

test('moving the wrapper around half of a price gives both halves their text back', async () => {
  await load('<p id="x"><span id="half">19.99 </span><span>USD</span></p><p id="away"></p><div id="ready">$1</div>');
  await until(() => text('#x'), '0.1999 SOL');
  await page.evaluate(() => away.append(half));
  await until(() => text('#x'), 'USD');
  assert.equal(await text('#away'), '19.99');
});
test('a range in another currency is converted once the currency name goes', async () => {
  await load('<p id="x">$10-$20<span id="code"> CAD</span></p><div id="ready">$1</div>');
  await page.waitForTimeout(150);
  assert.equal(await text('#x'), '$10-$20 CAD', 'neither end is US dollars');
  await page.evaluate(() => code.remove());
  await until(() => text('#x'), '0.1000 SOL-0.2000 SOL');
});

test('a currency word moved away from its number takes its text with it', async () => {
  await load('<p id="x"></p><div id="ready">$1</div>');
  await page.evaluate(() => {
    window.code = document.createTextNode(' USD');
    x.append('19.99', code, ' and more');
  });
  await until(() => text('#x'), '0.1999 SOL and more');
  await page.evaluate(() => x.append(code));
  await until(() => text('#x'), '19.99 and more USD');
});

test('a range is left whole when a neighbouring element changes one end of it', async () => {
  await load('<p id="a">$10-$20<span> CAD</span></p><p id="b"><span>CA </span>$10-$20</p><p id="c">$10-$19<sup>99</sup></p><div id="ready">$1</div>');
  await until(() => text('#c'), '0.1000 SOL-0.1999 SOL');
  assert.equal(await text('#a'), '$10-$20 CAD');
  assert.equal(await text('#b'), 'CA $10-$20');
});

// The "$" piece of a split price is emptied when converted, so what arrives after it has a blank neighbour.
const grown = {
  'a new element of digits after the "$"': ['n.insertAdjacentHTML("beforebegin", "<span>1,</span>")', '19.990 SOL'],
  'digits added inside the amount': ['n.prepend("1,")', '19.990 SOL'],
  'digits added inside the "$" element': ['dollar.append("1,")', '19.990 SOL'],
  'words between the "$" and the amount': ['n.insertAdjacentHTML("beforebegin", "<span> from </span>")', '$ from 999']
};
test('a thousands separator at the end of an element does not end the price', async () => {
  await load('<p id="x"><span><i>$</i><i>1,</i></span><span>999</span></p>');
  await until(() => text('#x'), '19.990 SOL');
});
for (const [name, [change, want]] of Object.entries(grown)) {
  test(`a split price is read again after ${name}`, async () => {
    await load('<p id="x"><span id="dollar">$</span><span id="n">999</span></p><div id="ready">$1</div>');
    await until(() => text('#x'), '9.990 SOL');
    await page.evaluate(change);
    await until(() => text('#x'), want);
  });
}
test('text written into the "$" element in front of the "$" is read with it', async () => {
  await load('<p id="x"><span id="dollar">$</span><span>49</span></p><div id="ready">$1</div>');
  await until(() => text('#x'), '0.4900 SOL');
  await page.evaluate(() => dollar.prepend('1'));
  await until(() => text('#x'), '1$49');
});
test('a unit in another element or text node is part of the amount', async () => {
  const html = '<p id="a"><span>$2</span> billion</p><p id="b"></p><p id="c"><b>$</b>3 <i>million</i> raised</p>' +
    '<p id="d"><span>$4</span> <span>Million Dollar Baby</span></p><p id="e">$0 today</p><div id="ready">$1</div>';
  await load(html);
  await until(() => text('#ready'), '0.01000 SOL');
  await page.evaluate(() => b.append('$', '2', ' billion'));
  await until(() => text('#b'), '20.00M SOL');
  assert.equal(await text('#a'), '20.00M SOL');
  assert.equal(await text('#c'), '30,000.00 SOL raised');
  assert.equal(await text('#d'), '0.04000 SOL Million Dollar Baby');
  assert.equal(await text('#e'), '0 SOL today');
  await off();
  await until(() => text('#a'), '$2 billion');
  assert.equal(await text('#b'), '$2 billion');
  assert.equal(await text('#c'), '$3 million raised');
});
test('a unit that arrives after the price is read with it', async () => {
  await load('<p id="x"><span id="n">$2</span></p><div id="ready">$1</div>');
  await until(() => text('#x'), '0.02000 SOL');
  await page.evaluate(() => n.insertAdjacentHTML('afterend', '<span> billion</span>'));
  await until(() => text('#x'), '20.00M SOL');
});
test('a split price made of adjacent text nodes is read again when digits arrive between them', async () => {
  await load('<p id="x"></p><div id="ready">$1</div>');
  await page.evaluate(() => { window.amount = document.createTextNode('999'); x.append('$', amount); });
  await until(() => text('#x'), '9.990 SOL');
  await page.evaluate(() => amount.before('1,'));
  await until(() => text('#x'), '19.990 SOL');
});

// Sites often build a price as separate whole, separator and fraction elements.
test('a separator in an element of its own joins the two halves of a price', async () => {
  await load('<p id="a"><span>$5</span><span>.</span><span>99</span></p><p id="b"><b>$5</b>.<sup>99</sup></p>' +
    '<p id="c"><span>$1</span><span>,</span><span>999</span></p><p id="d">Pay <b>$5</b>. <b>99</b> left</p>' +
    '<p id="e"><b>$5</b>.<sup>1</sup></p><div id="ready">$1</div>');
  await until(() => text('#c'), '19.990 SOL');
  assert.equal(await text('#a'), '0.05990 SOL');
  assert.equal(await text('#b'), '0.05990 SOL');
  assert.equal(await text('#d'), 'Pay 0.05000 SOL. 99 left');
  assert.equal(await text('#e'), '0.05000 SOL.1', 'a footnote mark is not cents');
});
const jointed = {
  'a point and cents arrive together': ['x.insertAdjacentHTML("beforeend", "<span>.</span><span>99</span>")', '0.05990 SOL'],
  'the cents arrive after the point': ['x.insertAdjacentHTML("beforeend", "<span>.</span>"); setTimeout(() => x.insertAdjacentHTML("beforeend", "<span>99</span>"), 150)', '0.05990 SOL'],
  'a comma and three digits arrive together': ['x.insertAdjacentHTML("beforeend", "<span>,</span><span>999</span>")', '59.990 SOL']
};
for (const [name, [change, want]] of Object.entries(jointed)) {
  test(`a converted price is read again when ${name}`, async () => {
    await load('<p id="x"><span>$5</span></p><div id="ready">$1</div>');
    await until(() => text('#x'), '0.05000 SOL');
    await page.evaluate(change);
    await until(() => text('#x'), want);
  });
}

// Wikipedia and news sites glue a unit on with a non-breaking space in a span of its own.
const long = 'Household wealth has been rising for most of the past decade. '.repeat(8);
const nbsp = '<span style="white-space:nowrap">&nbsp;</span>';
const unitAcross = {
  'a unit after a wrapped space is part of the amount': [`${long}It was $5.7${nbsp}trillion.`, `${long}It was 57.00B SOL.`],
  'a unit after a wrapped number is part of the amount': [`${long}Worth <span>$5</span> million now.`, `${long}Worth 50,000.00 SOL now.`],
  'both ends of a range take a unit after a wrapped space': [`${long}From $10–$20${nbsp}million.`, `${long}From 100,000.00 SOL–200,000.00 SOL.`],
  'consecutive amounts with wrapped units are all read': [`${long}It hit $20.1${nbsp}trillion, first above $20${nbsp}trillion, after $7.`,
    `${long}It hit 201.00B SOL, first above 200.00B SOL, after 0.07000 SOL.`],
  'a figure that may share a wrapped unit stays in USD': [`${long}Costs were $2 and $3${nbsp}billion.`, `${long}Costs were $2 and 30.00M SOL.`]
};
for (const [name, [html, want]] of Object.entries(unitAcross)) {
  test(name, async () => { await roundTrip(`<p>${html}</p>`, flat(want)); });
}

// CNBC has a script that writes text back into the page unchanged, SOLify's included.
test('a page that re-saves converted text unchanged does not undo it', async () => {
  await load('<p id="x">Only $19.99 today</p><p id="y">Was <b>$5</b>, now $3.</p><script>' +
    'new MutationObserver(() => { for (const span of document.querySelectorAll("[data-solified]"))' +
    ' for (const node of span.parentNode.childNodes) { const own = node === span ? span.lastChild : node;' +
    ' if (own.nodeType === 3 && / SOL$|^ today$|^\\.$/.test(own.data)) own.data = own.data; } })' +
    '.observe(document.getElementById("t"), {childList: true, subtree: true});</script>', {enabled: false});
  await on();
  await page.waitForFunction(() => document.querySelectorAll('#t [data-solified]').length === 3);
  await page.evaluate(() => { window.first = [...document.querySelectorAll('#t [data-solified]')]; });
  await page.waitForTimeout(600);
  assert.equal(await page.evaluate(() => first.every(span => span.isConnected)), true, 'converted once');
  assert.equal(await text('#x'), 'Only 0.1999 SOL today');
  await off();
  await until(() => text('#x'), 'Only $19.99 today');
  assert.equal(await text('#y'), 'Was $5, now $3.');
});
test('the logo is drawn without loading anything, whatever the page forbids', async () => {
  await load('<meta http-equiv="Content-Security-Policy" content="img-src \'none\'; style-src \'none\'"><p id="x" style="font-size:20px">Only $19.99 today</p>', {enabled: false});
  await on({displayStyle: 'logo'});
  await until(() => text('#x'), 'Only 0.1999 SOL today');
  const logo = await page.locator('#x [data-solified] > [aria-hidden]').evaluate(el => {
    const {width, height} = el.getBoundingClientRect(), style = getComputedStyle(el);
    return [Math.round(width), Math.round(height), style.backgroundImage.includes('gradient'), style.clipPath.startsWith('polygon')];
  });
  assert.deepEqual(logo.slice(2), [true, true]);
  assert.ok(logo[0] > 10 && logo[1] > 8);
  assert.equal(await page.locator('#x img').count(), 0);
});

// Temu: a spoken copy, then the drawn price with its "$" marked aria-hidden a second time.
const spoken = '<style>.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}</style>';
const drawn = '<div aria-hidden="true"><span aria-hidden="true">$</span><span>6</span><span>.26</span></div>';
test('a price with a second aria-hidden inside its hidden half is converted', async () => {
  await roundTrip(`${spoken}<div><span class="sr">$6.26</span>${drawn}</div>`, '$6.260.06260 SOL');
});
test('a drawn price is converted even when nothing speaks it', async () => {
  await roundTrip(`${spoken}<div>${drawn}</div>`, '0.06260 SOL');
});

// Airbnb: the drawn price sits a wrapper deeper than its spoken copy, and is marked aria-hidden twice.
const stay = (drawnPrice, spokenText) => `${spoken}<div><span style="display:flex"><div><div aria-hidden="true">` +
  `<span aria-hidden="true">${drawnPrice}</span>&nbsp;</div></div><div aria-hidden="true"><span>for 2 nights</span></div>` +
  `<span class="sr">${spokenText}</span></span></div>`;
test('a drawn price wrapped deeper than its spoken copy is converted, and the spoken copy stays', async () => {
  await roundTrip(stay('$693', '$693 for 2 nights'), '6.930 SOL for 2 nights$693 for 2 nights');
  await roundTrip(stay('<s>$1,800</s> $1,694', '$1,694 for 2 nights, originally $1,800'),
    '18.000 SOL 16.940 SOL for 2 nights$1,694 for 2 nights, originally $1,800');
});
test('the spoken copy still stays in USD when it is read again after its drawn half converted', async () => {
  await load(stay('$693', '$693 for 2 nights'));
  await until(() => text('#t'), '6.930 SOL for 2 nights$693 for 2 nights');
  await page.evaluate(() => { document.querySelector('.sr').textContent = '$693 for 2 nights total'; });
  await page.waitForTimeout(200);
  assert.equal(await text('#t'), '6.930 SOL for 2 nights$693 for 2 nights total');
});
// Markup from the sites themselves (December 2026).
const walmart = (word, dollars, cents) => `<span style="font-size:24px;margin-right:4px">${word}</span>` +
  `<span style="font-size:14px;vertical-align:.65ex">$</span><span style="font-size:24px">${dollars}</span><span style="font-size:14px;vertical-align:.75ex">${cents}</span>`;
test('Walmart: a split price straight after a word in its own element', async () => {
  await roundTrip(`<div aria-hidden="true">${walmart('Now', 199, '00')}</div>`, 'Now1.990 SOL');
  await roundTrip(`<div>${walmart('More options from', 144, 99)}</div> <s aria-hidden="true">$249.00</s>`, 'More options from1.450 SOL 2.490 SOL');
  await untouched(walmart('CA', 199, '00') + walmart('CAD', 199, '00'));
});
test('Booking: an aria-hidden price with no spoken copy', async () => {
  await roundTrip('<div><div>Per night</div><span aria-hidden="true">$98</span></div>', 'Per night0.9800 SOL');
  await roundTrip('<div aria-hidden="true"><div aria-hidden="true"><s>\n$320\n</s></div><div aria-hidden="true"><span>\n$255\n</span></div></div>', '3.200 SOL 2.550 SOL');
});
test('CoinGecko: a price that counts its zeros in a subscript', async () => {
  await roundTrip('<td><span>$0.0<sub title="$0.000003065">5</sub>3065</span></td>', '0.0₇3065 SOL');
  await untouched('<p>CA$0.0<sub>5</sub>4346</p><p>$0.0<sub>5</sub></p>');
});
test('Lowe\'s: cents with their own point, after a blank', async () => {
  const lowes = (dollars, cents) => `<div style="display:flex;font:700 32px Arial"><span>$</span> <span>${dollars}</span> <span style="font-size:14px">${cents}</span></div>`;
  await roundTrip(lowes(63, '.99'), '0.6399 SOL');
  await roundTrip(lowes('1,119', '.00') + '<p><span>$ 53</span> <sup> .44 </sup></p>', '11.190 SOL0.5344 SOL');
  await untouched('<p>CA<span>$</span><span>63</span> <span>.99</span></p>');
  await load('<p id="x"><span>$ 63</span> </p>');
  await until(() => text('#x'), '0.6300 SOL');
  await page.evaluate(() => x.insertAdjacentHTML('beforeend', '<sup> .99</sup>'));
  await until(() => text('#x'), '0.6399 SOL');
});
test('CoinMarketCap: dollars labelled by name as another country\'s', async () => {
  const pill = (name, price) => `<a href="#" style="display:flex"><span></span><div>Shiba Inu to ${name}</div><div style="width:200px"></div>${price}</a>`;
  await untouched(pill('Australian Dollar', '$0.000004695') + pill('Canadian Dollar', '<b>$</b><b>5</b>') + '<p>Canadian dollars: $49</p>');
  await roundTrip(pill('US Dollar', '$5') + '<p>1 Canadian Dollar = $0.72</p>', 'Shiba Inu to US Dollar0.05000 SOL1 Canadian Dollar = 0.007200 SOL');
});
test('live prices never show a frame in USD, even when they repeat', async () => {
  await load('<p id="x">$5</p><p id="y"><b>$7</b></p>');
  await until(() => text('#y'), '0.07000 SOL');
  const flashes = await page.evaluate(() => new Promise(done => {
    const own = x.firstChild;
    let seen = 0, ticks = 0, live = true;
    // Read right after each frame is drawn, which is what a person sees.
    const drawn = new MessageChannel();
    drawn.port1.onmessage = () => { if (/\$\d/.test(x.textContent + y.textContent)) seen++; };
    const look = () => { drawn.port2.postMessage(0); if (live) requestAnimationFrame(look); };
    requestAnimationFrame(look);
    const timer = setInterval(() => {
      own.data = ticks % 2 ? '$5' : '$6';
      y.innerHTML = `<b>$${7 + ticks % 2}</b>`;
      if (++ticks === 14) { clearInterval(timer); setTimeout(() => { live = false; done(seen); }, 100); }
    }, 170);
  }));
  assert.equal(flashes, 0);
  await until(() => text('#x'), '0.05000 SOL');
});
// Home Depot (December 2026), in a browser where something reacts to SOLify's logo.
for (const [what, meddle] of Object.entries({
  'removes the logo': 'img.remove()',
  'wraps the logo': 'if (img.parentNode.localName !== "i") { const i = document.createElement("i"); img.replaceWith(i); i.append(img); }',
  'adds an overlay beside the logo': 'if (!img.nextElementSibling) img.after(document.createElement("i"))',
  'adds a badge with text': 'if (!img.nextElementSibling) img.after(Object.assign(document.createElement("i"), {textContent: "ad"}))'
})) {
  test(`a script that ${what} does not undo the price`, async () => {
    await load(`<p id="x">Save $6.00</p><p id="y"><span>$</span><span>15</span><sup>87</sup></p><script>
      window.met = 0;
      new MutationObserver(() => setTimeout(() => { for (const img of document.querySelectorAll('#t [data-solified] > [aria-hidden]')) { met++; ${meddle}; } }, 5))
        .observe(document.getElementById('t'), {subtree: true, childList: true});</script>`, {enabled: false});
    await on({displayStyle: 'logo'});
    await page.waitForFunction(() => document.querySelectorAll('#t [data-solified]').length === 2);
    await page.evaluate(() => { window.first = [...document.querySelectorAll('#t [data-solified]')]; });
    await page.waitForTimeout(500);
    assert.ok(await page.evaluate(() => met) > 0);
    assert.equal(await page.evaluate(() => first.every(span => span.isConnected)), true, 'converted once');
    assert.match(await text('#x'), /0\.06000 SOL$/);
    await off();
    await until(() => text('#t'), 'Save $6.00$1587');
  });
}
test('Zillow: a popup that is in place but invisible, then revealed by a stylesheet', async () => {
  await load('<style>.wait{visibility:hidden}</style><div id="pop" class="wait"><span>$195,000</span> <b><span>$</span><span>19</span><sup>99</sup></b></div>');
  await page.waitForTimeout(100);
  await page.evaluate(() => { document.querySelector('#pop').className = ''; });
  await until(() => text('#pop'), '1,950.00 SOL 0.1999 SOL');
});
test('a price is made smaller where its box would cut it off, and only there', async () => {
  const size = selector => page.locator(`${selector} [data-solified]`).evaluate(span =>
    [parseFloat(getComputedStyle(span).fontSize) / parseFloat(getComputedStyle(span.parentElement).fontSize), span.getBoundingClientRect().right <= span.closest('.card').getBoundingClientRect().right + 1]);
  const card = (id, width, html, extra = '') => `<div id="${id}" class="card" style="width:${width}px;overflow:hidden;font:40px Arial;${extra}">${html}</div>`;
  await load(card('tight', 190, '<b>$5</b>') + card('wide', 600, '<b>$5</b>') + card('scrolls', 100, '<b>$5</b>', 'overflow:auto') +
    card('slides', 300, '<div style="width:900px;display:flex"><div style="width:200px">A</div><div style="width:500px"><b>$5</b></div></div>'));
  await until(() => page.locator('#t [data-solified]').count(), 4);
  await page.waitForTimeout(100);
  const [ratio, inside] = await size('#tight');
  assert.ok(ratio < 1 && ratio >= 0.6 && inside, `${ratio} ${inside}`);
  for (const id of ['#wide', '#scrolls', '#slides']) assert.equal((await size(id))[0], 1, id);
});

// Airbnb's room cards and its "From $547" are buttons that only show a price.
test('a price shown in a clickable card or a price-details button is converted', async () => {
  await roundTrip(`<button type="button"><div>Double queen</div><div>2 double beds, 4 guests, 420 sq ft</div>${stay('$606', '$606 for 2 nights')}</button>`,
    'Double queen2 double beds, 4 guests, 420 sq ft6.060 SOL for 2 nights$606 for 2 nights');
  await roundTrip('<button type="button">From <u>$547</u></button>', 'From 5.470 SOL');
  await roundTrip('<form><button type="button">From $<b>10</b></button></form>', 'From 0.1000 SOL');
});
test('buttons that spend, commit or pick an amount stay in USD', async () => {
  await untouched('<button>Pay $49.99</button><button><span>$4.99</span><span>Buy</span></button><button aria-label="Place order">$20</button>' +
    '<form><button>Total $30</button></form><button aria-pressed="false">$25</button><button role="radio" aria-checked="true">$50</button>' +
    '<button><b>Add to cart</b> <span>Two pack of large running shoes, now only $80</span></button>');
});
test('a price goes back to USD when its button turns into a pay button', async () => {
  await load('<button type="button"><b id="verb">Total</b> <span>$20</span></button>');
  await until(() => text('#t'), 'Total 0.2000 SOL');
  await page.evaluate(() => { document.querySelector('#verb').firstChild.data = 'Pay'; });
  await until(() => text('#t'), 'Pay $20');
});

test('a price goes back to USD when its form starts asking for a card number', async () => {
  await load('<form id="f"><p>Total $20</p></form>');
  await until(() => text('#t'), 'Total 0.2000 SOL');
  await page.evaluate(() => { document.querySelector('#f').insertAdjacentHTML('beforeend', '<input autocomplete="cc-number">'); });
  await until(() => text('#t'), 'Total $20');
});

// Amazon's truncated labels: the full copy is still in place but transparent, and the cut copy is drawn.
const truncated = '<style>.cut-box{display:inline-block;position:relative}.full{position:absolute;left:0;top:0;opacity:0}</style>';
test('the drawn half of a truncated label is converted, not the transparent copy', async () => {
  await roundTrip(`${truncated}<span class="cut-box"><span class="full">Under $50,000</span>` +
    '<span aria-hidden="true">Under $50,000</span></span>', 'Under $50,000Under 500.00 SOL');
});
test('transparent text with no drawn copy is still converted, ready for when it fades in', async () => {
  await load(`${truncated}<div style="position:relative"><span class="full">Only $5</span></div>`);
  await until(() => text('#t'), 'Only 0.05000 SOL');
});

// These run on their own browser: reloading the extension would break the shared one.
// Chrome leaves the old copy running, cut off from the extension. Firefox ends it and starts the new one in open tabs.
const firefox = process.env.BROWSER === 'firefox';
test('after an extension reload Firefox hands open pages to the new copy', {skip: !firefox}, async () => {
  const own = await launch({extension: process.env.EXTENSION_DIR, rate: 100});
  try {
    const tab = await own.context.newPage();
    const shows = expected => tab.waitForFunction(expected => document.body.textContent === expected, expected, {timeout: 5000});
    await own.settings({enabled: true, displayStyle: 'clean'});
    await own.goto(tab, '<p>Was $5, now <span>$</span><span>19</span><span>.99</span></p>');
    await shows('Was 0.05000 SOL, now 0.1999 SOL');
    await own.worker.evaluate(() => { globalThis.outgoing = true; chrome.runtime.reload(); }).catch(() => {});
    // The old background page can still answer for a moment.
    for (let i = 0; !await own.worker.evaluate(() => !globalThis.outgoing).catch(() => false); i++) {
      assert.ok(i < 100, 'the new copy starts');
      await tab.waitForTimeout(50);
    }
    await own.settings({enabled: true, displayStyle: 'ticker'});
    await shows('Was 0.05000 $SOL, now 0.1999 $SOL');
    await tab.evaluate(() => document.body.insertAdjacentHTML('beforeend', '<p>New $7</p>'));
    await shows('Was 0.05000 $SOL, now 0.1999 $SOLNew 0.07000 $SOL');
    await own.settings({enabled: false});
    await shows('Was $5, now $19.99New $7');
  } finally {
    await own.close();
  }
});
test('after an extension reload Chrome returns the page to USD on its next change', {skip: firefox}, async () => {
  const own = await launch({extension: process.env.EXTENSION_DIR, rate: 100});
  try {
    const tab = await own.context.newPage();
    const errors = [];
    tab.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
    await own.goto(tab, '<p id="t">Was $5, now $3</p>');
    await tab.waitForFunction(() => document.querySelectorAll('[data-solified]').length === 2);
    await own.worker.evaluate(() => chrome.runtime.reload()).catch(() => {});
    await tab.waitForTimeout(500);
    await tab.evaluate(() => document.body.insertAdjacentHTML('beforeend', '<p>New $7</p>'));
    await tab.waitForFunction(() => !document.querySelector('[data-solified]'));
    assert.equal(await tab.locator('#t').textContent(), 'Was $5, now $3');
    assert.deepEqual(errors, []);
  } finally {
    await own.close();
  }
});
