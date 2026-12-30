// Real React and Vue rendering against the real extension. The extension has no dependencies, so
// these libraries are installed somewhere else and pointed to:
//   mkdir /tmp/frameworks && cd /tmp/frameworks && npm install react@18 react-dom@18 vue@3
//   FRAMEWORKS_DIR=/tmp/frameworks node tests/frameworks.cjs
// The quote is fixed at $100 per SOL, so $19.99 reads as 0.1999 SOL.
const fs = require('node:fs');
const path = require('node:path');
const {test, before, after} = require('node:test');
const assert = require('node:assert/strict');
const {createRequire} = require('node:module');
const {launch} = require('./harness.cjs');

if (!process.env.FRAMEWORKS_DIR) {
  console.error('Set FRAMEWORKS_DIR to a folder with react@18, react-dom@18 and vue@3 installed (see the top of this file).');
  process.exit(1);
}
const load = createRequire(path.resolve(process.env.FRAMEWORKS_DIR, 'here.js'));
const build = file => fs.readFileSync(path.join(process.env.FRAMEWORKS_DIR, 'node_modules', file), 'utf8');
const script = code => `<script>${code.replaceAll('</script', '<\\/script')}</script>`;
const libraries = {
  react: () => script(build('react/umd/react.development.js')) + script(build('react-dom/umd/react-dom.development.js')),
  vue: () => script(build('vue/dist/vue.global.prod.js'))
};

let app, page;
const problems = [];
before(async () => {
  app = await launch({extension: process.env.EXTENSION_DIR, rate: 100});
  page = await app.context.newPage();
  page.on('pageerror', error => problems.push(error.message));
  page.on('console', message => { if (message.type() === 'error') problems.push(message.text()); });
});
after(async () => { await app.close(); });

const on = () => app.settings({enabled: true, displayStyle: 'clean'});
const off = () => app.settings({enabled: false});

// The same little shop in each framework: interpolated prices (which frameworks split into several
// text nodes), a price built from styled parts, a removable line and a keyed list.
const START = {price: 49.99, dollars: 19, cents: '99', sale: true, items: [{id: 'a', cost: 1}, {id: 'b', cost: 2}]};
const AMOUNTS = {1: '0.01000', 2: '0.02000', 3: '0.03000', 5: '0.05000', 7: '0.07000', 19.99: '0.1999', 25.5: '0.2550', 49.99: '0.4999', 100: '1.000'};
const shop = (s, money) => `Price: ${money(s.price)} total ${money(Number(`${s.dollars}.${s.cents}`), `$${s.dollars}${s.cents}`)} ` +
  `${s.sale ? `Sale ${money(s.price)}` : ''} ${s.items.map(item => `${item.id}: ${money(item.cost)};`).join('')}`;
const usd = state => shop(state, (value, shown) => shown || `$${value}`);
const sol = state => shop(state, value => `${AMOUNTS[value]} SOL`);

const STEPS = [
  ['first render', START],
  ['new price', {...START, price: 25.5}],
  ['new split price', {...START, price: 25.5, dollars: 100, cents: '00'}],
  ['line removed', {...START, price: 25.5, sale: false}],
  ['line added back', {...START, price: 100, sale: true}],
  ['list reordered', {...START, items: [{id: 'b', cost: 2}, {id: 'a', cost: 1}]}],
  ['list grown in the middle', {...START, items: [{id: 'b', cost: 2}, {id: 'c', cost: 7}, {id: 'a', cost: 1}]}],
  ['list shrunk', {...START, items: [{id: 'c', cost: 7}]}],
  ['quick succession', {...START, price: 5, items: [{id: 'd', cost: 3}]}]
];

const apps = {
  react: `
    const h = React.createElement;
    function Shop() {
      const [s, set] = React.useState(${JSON.stringify(START)});
      window.update = next => ReactDOM.flushSync(() => set(next));
      return h(React.Fragment, null,
        h('p', null, 'Price: $', s.price, ' '),
        h('div', null, 'total ', h('span', null, '$'), h('span', null, s.dollars), h('sup', null, s.cents), ' '),
        s.sale ? h('p', null, 'Sale $', s.price, ' ') : null,
        h('ul', null, s.items.map(i => h('li', {key: i.id}, i.id, ': $', i.cost, ';'))));
    }
    ReactDOM.createRoot(document.getElementById('app')).render(h(Shop));`,
  vue: `
    const state = Vue.reactive(${JSON.stringify(START)});
    window.update = next => Object.assign(state, next);
    Vue.createApp({
      setup: () => ({s: state}),
      template: '<p>Price: \${{ s.price }} </p><div>total <span>$</span><span>{{ s.dollars }}</span><sup>{{ s.cents }}</sup> </div>' +
        '<p v-if="s.sale">Sale \${{ s.price }} </p><ul><li v-for="i in s.items" :key="i.id">{{ i.id }}: \${{ i.cost }};</li></ul>'
    }).mount('#app');`
};

// Spacing between list items is the framework's business, so compare without it.
const squash = text => text.replace(/\s+/g, '');
async function shows(expected) {
  let actual;
  for (let i = 0; i < 120; i++) {
    actual = squash(await page.locator('#app').textContent());
    if (actual === squash(expected)) return;
    await page.waitForTimeout(25);
  }
  assert.equal(actual, squash(expected));
}

for (const [name, source] of Object.entries(apps)) {
  test(`${name}: updates, removals and reordering while converted`, async () => {
    problems.length = 0;
    await off();
    await app.goto(page, `<div id="app"></div>${libraries[name]()}${script(source)}`);
    await on();
    for (const [step, state] of STEPS) {
      await page.evaluate(state => window.update(state), state);
      await shows(sol(state)).catch(error => { error.message = `${step}: ${error.message}`; throw error; });
    }
    // Switching off shows exactly what the framework last rendered; it can carry on from there.
    await off();
    await shows(usd(STEPS.at(-1)[1]));
    await page.evaluate(state => window.update(state), START);
    await shows(usd(START));
    await on();
    await shows(sol(START));
    // Updates made while switched on and off in quick succession must not leave stale prices.
    for (let i = 0; i < 10; i++) {
      await (i % 2 ? on() : off());
      await page.evaluate(state => window.update(state), STEPS[i % STEPS.length][1]);
    }
    await on();
    await page.evaluate(state => window.update(state), START);
    await shows(sol(START));
    assert.deepEqual(problems, []);
  });
}

// Server-rendered pages: the framework later takes over markup that is already on screen.
const serverRendered = {
  async react() {
    const React = load('react');
    const {renderToString} = load('react-dom/server');
    const html = renderToString(React.createElement('p', null, 'Price: $', 49.99));
    const client = `ReactDOM.hydrateRoot(document.getElementById('app'), React.createElement('p', null, 'Price: $', 49.99),
      {onRecoverableError: error => console.error('hydration: ' + error.message)});`;
    return {html, client};
  },
  async vue() {
    const Vue = load('vue');
    const {renderToString} = load('vue/server-renderer');
    const html = await renderToString(Vue.createSSRApp({data: () => ({price: 49.99}), template: '<p>Price: ${{ price }}</p>'}));
    const client = `Vue.createSSRApp({data: () => ({price: 49.99}), template: '<p>Price: \${{ price }}</p>'}).mount('#app');`;
    return {html, client};
  }
};
for (const [name, render] of Object.entries(serverRendered)) {
  test(`${name}: hydrating server markup before the page finishes loading`, async () => {
    problems.length = 0;
    const {html, client} = await render();
    await on();
    await app.goto(page, `<div id="app">${html}</div>${libraries[name]()}${script(client)}`);
    await shows('Price: 0.4999 SOL');
    await page.waitForTimeout(200);
    assert.deepEqual(problems, []);
  });
}

// Large apps hydrate in time slices that are still running after the load event.
test('react: time-sliced hydration that starts at load', async () => {
  problems.length = 0;
  const React = load('react');
  const {renderToString} = load('react-dom/server');
  // Each row costs a little work, so hydration takes many slices. Counted, not timed: Firefox rounds
  // performance.now() to a millisecond, which would make every row 20 times slower there.
  const row = `function Row() { let x = 1; for (let i = 0; i < 20000; i++) x = Math.sqrt(x + i); return x && React.createElement('p', null, 'Price: $', 5); }`;
  const tree = `React.createElement('div', null, Array.from({length: 4000}, (_, i) => React.createElement(Row, {key: i})))`;
  const html = renderToString(new Function('React', `${row} return ${tree};`)(React));
  const client = `${row}
    addEventListener('load', () => React.startTransition(() => ReactDOM.hydrateRoot(document.getElementById('app'), ${tree},
      {onRecoverableError: error => console.error('hydration: ' + error.message)})));`;
  await on();
  await app.goto(page, `<div id="app">${html}</div>${libraries.react()}${script(client)}`);
  await page.waitForFunction(() => document.querySelectorAll('#app [data-solified]').length === 4000, null, {timeout: 20000});
  assert.deepEqual(problems, []);
});
