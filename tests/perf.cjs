// Repeatable performance fixtures. Loads the real extension and drives it through storage.
//   node tests/perf.cjs                       (this checkout)
//   EXTENSION_DIR=/path/to/other node tests/perf.cjs   (compare against another build)
// Timings vary by machine. Compare runs made on the same machine only.
const os = require('node:os');
const {launch} = require('./harness.cjs');
const RUNS = Number(process.env.PERF_RUNS || 5);

const card = i => `<article><h3>Item ${i}</h3><p><s>$${i + 40}.00</s> <b>$${i + 20}.99</b></p><p>Ships for $4.50. In stock.</p></article>`;
const fixtures = {
  'article, 5,000 paragraphs, no prices': {html: Array.from({length: 5000}, (_, i) => `<p>Paragraph ${i} of ordinary prose with <em>emphasis</em> and a <a href="#x">link</a>.</p>`).join(''), expected: 0},
  '1,000 product cards, 3,000 prices': {html: Array.from({length: 1000}, (_, i) => card(i)).join(''), expected: 3000},
  '5,000 single prices': {html: Array.from({length: 5000}, (_, i) => `<p>$${i}.25</p>`).join(''), expected: 5000}
};
// Only meaningful for builds that read split prices (1.5.0 onwards), so skipped for other builds.
if (!process.env.EXTENSION_DIR) {
  fixtures['1,000 split prices'] = {html: Array.from({length: 1000}, (_, i) => `<div><span>$</span><span>${i}</span><sup>99</sup></div>`).join(''), expected: 1000};
  // Worst case for the split-price search: many currency words with no price anywhere near them.
  fixtures['3,000 bare currency words'] = {html: Array.from({length: 3000}, () => '<div><span>Prices in USD</span> <span>or $</span> <span>whatever</span></div>').join(''), expected: 0};
}

async function metrics(cdp) {
  const {metrics: list} = await cdp.send('Performance.getMetrics');
  return Object.fromEntries(list.map(m => [m.name, m.value]));
}
async function heap(cdp) {
  await cdp.send('HeapProfiler.collectGarbage');
  return (await metrics(cdp)).JSHeapUsedSize / 1048576;
}
const median = values => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];

(async () => {
  const app = await launch({extension: process.env.EXTENSION_DIR, rate: 100});
  const results = {};
  const record = (name, sample) => {
    results[name] ||= {};
    for (const [key, value] of Object.entries(sample)) (results[name][key] ||= []).push(value);
  };
  try {
    const page = await app.context.newPage();
    const cdp = await app.context.newCDPSession(page);
    await cdp.send('Performance.enable');
    await cdp.send('HeapProfiler.enable');
    await page.addInitScript(() => {
      window.longTasks = [];
      new PerformanceObserver(list => { for (const e of list.getEntries()) window.longTasks.push(e.duration); })
        .observe({type: 'longtask', buffered: true});
    });
    const set = enabled => app.settings({enabled, displayStyle: 'clean'});
    const converged = expected => page.waitForFunction(
      n => document.querySelectorAll('[data-solified]').length === n, expected, {timeout: 120_000, polling: 'raf'});

    async function timedEnable(expected) {
      await page.evaluate(() => { window.longTasks.length = 0; });
      const before = await metrics(cdp);
      const start = Date.now();
      await set(true);
      if (expected) await converged(expected);
      else await page.waitForTimeout(600);
      const elapsed = Date.now() - start;
      const after = await metrics(cdp);
      const tasks = await page.evaluate(() => window.longTasks);
      return {
        ...(expected ? {'convert all (ms)': elapsed} : {}),
        'main-thread busy (ms)': (after.TaskDuration - before.TaskDuration) * 1000,
        'layouts': after.LayoutCount - before.LayoutCount,
        'longest task (ms)': Math.max(0, ...tasks)
      };
    }

    for (let run = 0; run < RUNS; run++) {
      for (const [name, fixture] of Object.entries(fixtures)) {
        await set(false);
        await app.goto(page, fixture.html);
        await page.waitForTimeout(200);
        record(name, await timedEnable(fixture.expected));
        record(name, {'JS heap after (MB)': await heap(cdp)});
      }

      // Rapidly changing listings: 50 rounds of replacing 100 cards (15,000 prices inserted and removed).
      await set(true);
      await app.goto(page, '<main id="list"></main>');
      await page.waitForTimeout(200);
      const heapBefore = await heap(cdp);
      const before = await metrics(cdp);
      const start = Date.now();
      for (let round = 0; round < 50; round++) {
        await page.evaluate(html => { document.getElementById('list').innerHTML = html; },
          Array.from({length: 100}, (_, i) => card(i + round)).join(''));
        await converged(300);
      }
      const elapsed = Date.now() - start;
      const after = await metrics(cdp);
      await page.evaluate(() => { document.getElementById('list').textContent = ''; });
      await page.waitForTimeout(200);
      record('churn: 50 x replace 100 cards', {
        'total (ms)': elapsed,
        'main-thread busy (ms)': (after.TaskDuration - before.TaskDuration) * 1000,
        'JS heap growth after removal (MB)': await heap(cdp) - heapBefore
      });

      // Repeated enable/disable.
      await set(false);
      await app.goto(page, Array.from({length: 300}, (_, i) => card(i)).join(''));
      await page.waitForTimeout(200);
      const toggleHeap = await heap(cdp);
      const toggleStart = Date.now();
      for (let cycle = 0; cycle < 10; cycle++) {
        await set(true); await converged(900);
        await set(false); await converged(0);
      }
      record('10 x enable/disable, 900 prices', {
        'total (ms)': Date.now() - toggleStart,
        'JS heap growth (MB)': await heap(cdp) - toggleHeap
      });

      // A ticking page: 2,000 price-free text updates while converted.
      await set(true);
      await app.goto(page, '<p>$10</p><p id="clock">0</p>');
      await converged(1);
      const tickBefore = await metrics(cdp);
      await page.evaluate(() => new Promise(resolve => {
        let n = 0;
        const text = document.getElementById('clock').firstChild;
        const tick = () => {
          for (let i = 0; i < 20; i++) text.data = String(++n);
          if (n < 2000) setTimeout(tick, 4); else setTimeout(resolve, 100);
        };
        tick();
      }));
      record('2,000 price-free text updates', {
        'main-thread busy (ms)': ((await metrics(cdp)).TaskDuration - tickBefore.TaskDuration) * 1000
      });
    }
    console.log(`Extension: ${app.extension}`);
    console.log(`Chromium ${app.context.browser()?.version() || ''} headless, Node ${process.version}, ${os.cpus().length} x ${os.cpus()[0].model}; median of ${RUNS} runs\n`);
    for (const [name, sample] of Object.entries(results)) {
      console.log(name);
      for (const [key, values] of Object.entries(sample)) {
        console.log(`  ${key.padEnd(34)} ${median(values).toFixed(1).padStart(9)}   (min ${Math.min(...values).toFixed(1)}, max ${Math.max(...values).toFixed(1)})`);
      }
    }
  } finally {
    await app.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
