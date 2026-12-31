// Randomised test. The same "website" mutations are applied to a region SOLify converts and to an
// identical region it ignores (editable). Every seed is run with two vocabularies:
//   spaced:  whole prices are set apart, while bare fragments ("$", "19", "99") can join into split prices.
//            After SOLify is switched off both regions must have the same markup, and what it showed
//            after all the changes must match a fresh scan of the same page.
//   tangled: everything can run into everything ("$2049.99 USD"). Only the markup must match: what such
//            text means depends on which part arrived first, so there is no single right conversion.
//   node tests/fuzz.cjs            FUZZ_SEEDS=200 FUZZ_STEPS=60 to search harder; FUZZ_SEED=n to replay one
const assert = require('node:assert/strict');
const {launch} = require('./harness.cjs');

const SEEDS = Number(process.env.FUZZ_SEEDS || 40);
const STEPS = Number(process.env.FUZZ_STEPS || 40);

// Runs in the page. Deterministic for a given seed.
const driver = `
  let state;
  const rand = n => { state = (state * 1103515245 + 12345) % 2147483648; return Math.floor(state / 65536) % n; };
  const pick = list => list[rand(list.length)];
  const WORDS = ['$5', '$19.99', 'Now $3 each', '$', '19', '99', '.99', 'USD', '49.99 USD', 'Was $8, now $', '7', ' left',
    'plain text', '', '$10-$20', 'CAD', '1,299', 'US$', ' ', '$2.5', 'M'];
  const TAGS = ['span', 'span', 'span', 'b', 'sup', 'div', 'p', 'a', 'li', 's'];
  let pairs; // [converted node, control node] for every node the "website" owns
  function build(depth) {
    if (depth > 2 || rand(3) === 0) {
      const text = word();
      const pair = [document.createTextNode(text), document.createTextNode(text)];
      pairs.push(pair);
      return pair;
    }
    const tag = pick(TAGS);
    const pair = [document.createElement(tag), document.createElement(tag)];
    pairs.push(pair);
    for (let i = rand(4) + 1; i > 0; i--) {
      const [a, b] = build(depth + 1);
      pair[0].append(a); pair[1].append(b);
    }
    return pair;
  }
  let spaced;
  // Set whole prices and prose apart from their neighbours; leave fragments bare.
  const word = () => {
    const text = pick(WORDS);
    return spaced && /[ ]|^\\$\\d|USD$/.test(text) && text !== 'USD' && text !== 'US$' && text.trim() ? ' ' + text + ' ' : text;
  };
  window.setup = (seed, apart) => {
    spaced = apart;
    state = seed * 2654435761 % 2147483648;
    live.textContent = ''; control.textContent = '';
    pairs = [[live, control]];
    for (let i = 0; i < 5; i++) { const [a, b] = build(0); live.append(a); control.append(b); }
  };
  window.step = () => {
    const inside = pairs.filter(([a]) => a !== live && live.contains(a));
    const elements = pairs.filter(([a]) => a.nodeType === 1 && (a === live || live.contains(a)));
    const texts = inside.filter(([a]) => a.nodeType === 3);
    const kind = rand(9);
    const both = (pair, change) => { change(pair[0]); change(pair[1]); };
    if (kind <= 2 && texts.length) {
      const text = word();
      both(pick(texts), node => { node.data = text; });
      return 'write ' + JSON.stringify(text);
    }
    if (kind === 3 && inside.length) {
      both(pick(inside), node => node.remove());
      return 'remove';
    }
    if (kind === 4) {
      const parent = pick(elements);
      const [a, b] = build(1);
      parent[0].append(a); parent[1].append(b);
      return 'append';
    }
    if (kind === 5 && inside.length) {
      const ref = pick(inside);
      const [a, b] = build(2);
      ref[0].parentNode.insertBefore(a, ref[0]); ref[1].parentNode.insertBefore(b, ref[1]);
      return 'insertBefore';
    }
    if (kind === 6 && inside.length) {
      const moved = pick(inside);
      const targets = elements.filter(([a]) => !moved[0].contains(a));
      const target = pick(targets);
      target[0].append(moved[0]); target[1].append(moved[1]);
      return 'move';
    }
    if (kind === 7 && elements.length > 1) {
      const target = pick(elements.slice(1));
      const hidden = rand(2) === 0;
      both(target, node => { node.style.display = hidden ? 'none' : ''; });
      return 'display ' + hidden;
    }
    if (kind === 8 && elements.length > 1) {
      const target = pick(elements.slice(1));
      const text = word();
      both(target, node => { node.textContent = text; });
      return 'textContent ' + JSON.stringify(text);
    }
    return 'nothing';
  };
`;

(async () => {
  const app = await launch({extension: process.env.EXTENSION_DIR});
  const failures = [];
  const stale = [];
  let conversions = 0;
  const seeds = process.env.FUZZ_SEED ? [Number(process.env.FUZZ_SEED)] : Array.from({length: SEEDS}, (_, i) => i + 1);
  try {
    const page = await app.context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const set = enabled => app.settings({enabled, displayStyle: 'clean'});
    const read = () => page.evaluate(() => [live.innerHTML, control.innerHTML, live.querySelectorAll('[data-solified]').length]);
    await set(false);
    await app.goto(page, `<p id="ready">$1</p><div id="live"></div><div id="control" contenteditable="true"></div><script>${driver}</script>`);
    for (const spaced of [true, false]) for (const seed of seeds) {
      // SOLify goes by what is on one line: "1,299 49.99 USD" is unclear, but not with a line break in it.
      // Changes elsewhere move line breaks, so only a page too wide to wrap can match its fresh scan.
      await page.setViewportSize({width: spaced ? 8000 : 1280, height: 720});
      await set(false);
      await page.waitForFunction(() => !ready.querySelector('[data-solified]'));
      await page.evaluate(([seed, spaced]) => window.setup(seed, spaced), [seed, spaced]);
      await set(true);
      await page.waitForFunction(() => ready.querySelector('[data-solified]'));
      const log = [];
      for (let i = 0; i < STEPS; i++) {
        log.push(await page.evaluate(() => window.step()));
        // Vary the timing so changes land before, during and after SOLify's own work.
        if (i % 3 === 0) await page.waitForTimeout(i % 9 === 0 ? 70 : 10);
        if (i % 17 === 16) { await set(false); await set(true); }
      }
      // Scroll through the page as a reader would: revealed content converts when it comes into view.
      await page.evaluate(async () => {
        for (let y = 0; y <= document.body.scrollHeight; y += 500) {
          scrollTo(0, y);
          await new Promise(resolve => setTimeout(resolve, 20));
        }
        scrollTo(0, 0);
      });
      await page.waitForTimeout(250);
      conversions += (await read())[2];
      // With FUZZ_SEED set, compare markup (minus styling) so the difference can be located.
      // Hidden content is left out: a price converted while visible stays converted after it is hidden,
      // while a fresh scan waits until it is shown again.
      const shown = () => page.evaluate(detail => {
        const copy = live.cloneNode(true);
        for (const element of copy.querySelectorAll('[style*="display: none"]')) element.remove();
        if (!detail) return copy.textContent;
        // Text nodes in |bars|, SOLify's spans in «guillemets».
        const show = node => node.nodeType === 3 ? `|${node.data}|`
          : node.dataset.solified ? `«${node.textContent}»`
          : `<${node.localName}>${[...node.childNodes].map(show).join('')}</${node.localName}>`;
        return show(copy);
      }, Boolean(process.env.FUZZ_SEED));
      const incremental = await shown();
      await set(false);
      await page.waitForFunction(() => !ready.querySelector('[data-solified]'));
      await page.waitForTimeout(20);
      const [live, control, left] = await read();
      // Splitting a text node into pieces doesn't change the markup, so compare the serialised form.
      if (live !== control || left) failures.push({seed: spaced ? seed : `${seed} tangled`, left, live, control, log});
      if (!spaced) continue;
      await set(true);
      await page.waitForFunction(() => ready.querySelector('[data-solified]'));
      await page.waitForTimeout(250);
      const fresh = await shown();
      if (incremental !== fresh) stale.push({seed, incremental, fresh, control, log});
    }
    assert.deepEqual(errors, []);
  } finally {
    await app.close();
  }
  for (const failure of failures.slice(0, 3)) {
    console.log(`seed ${failure.seed} (${failure.left} spans left)\n  live:    ${failure.live}\n  control: ${failure.control}\n  steps:   ${failure.log.join('; ')}`);
  }
  for (const item of stale.slice(0, 3)) {
    let from = 0;
    while (item.incremental[from] === item.fresh[from]) from++;
    const around = text => text.slice(Math.max(0, from - 140), from + 120);
    console.log(`seed ${item.seed} differs from a fresh scan\n  shown: …${around(item.incremental)}…\n  fresh: …${around(item.fresh)}…`);
    if (process.env.FUZZ_SEED) console.log(`  steps: ${item.log.join('; ')}`);
  }
  const list = items => items.length ? ' (seeds ' + items.map(item => item.seed).join(', ') + ')' : '';
  console.log(`${failures.length || stale.length ? 'FAIL' : 'PASS'}: ${seeds.length} seeds x ${STEPS} mutations x 2 vocabularies, ${conversions} converted prices seen at the end of runs, ` +
    `${failures.length} restored differently${list(failures)}, ${stale.length} differed from a fresh scan${list(stale)}.`);
  process.exitCode = failures.length || stale.length ? 1 : 0;
})().catch(error => { console.error(error); process.exitCode = 1; });
