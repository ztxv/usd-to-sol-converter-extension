const {test} = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const code = fs.readFileSync(require('node:path').join(__dirname, '../background/service-worker.js'), 'utf8');
function setup(initial = {}, responses = []) {
  const data = {...initial};
  let listener, calls = 0;
  const urls = [], options = [];
  const context = {
    Date, Number, Object, AbortSignal,
    fetch: async (url, init) => {
      calls++;
      urls.push(url); options.push(init);
      const response = await responses.shift();
      if (response instanceof Error || !response) throw new Error('Offline');
      return {ok:response.ok !== false, json:async () => {
        if (response.invalidJSON) throw new SyntaxError('Unexpected token <');
        return response;
      }};
    },
    chrome: {
      storage: {local: {get:async () => ({...data}), set:async patch => Object.assign(data,patch)}},
      runtime: {id:'test', onMessage:{addListener:fn => {listener=fn;}}}
    }
  };
  vm.runInNewContext(code,context);
  return {data, calls:() => calls, urls:() => urls, options:() => options, request:(type='GET_RATE') => new Promise(resolve => listener({type},{id:'test'},resolve))};
}
const settle = () => new Promise(resolve => setTimeout(resolve,20));
const coinbase = usd => ({data:{amount:String(usd),base:'SOL',currency:'USD'}});
test('deduplicates concurrent requests, persists and reuses cache', async () => {
  const app = setup({}, [coinbase(99.82)]);
  const results = await Promise.all(Array.from({length:20}, () => app.request()));
  assert.equal(app.calls(),1);
  assert.ok(results.every(r => r.rate.usd===99.82));
  await app.request(); assert.equal(app.calls(),1);
  assert.equal(app.data.rate.provider,'Coinbase');
});
test('stale cache fetches again and manual refresh broadcasts', async () => {
  const app = setup({rate:{usd:90,updatedAt:Date.now()-360_000}}, [coinbase(100)]);
  const result = await app.request('REFRESH_RATE');
  assert.equal(result.rate.usd,100);
  assert.equal(app.data.manualRate.usd,100);
  await app.request('REFRESH_RATE'); assert.equal(app.calls(),1,'manual cooldown');
});
test('one fallback provider after invalid primary data', async () => {
  const app = setup({}, [coinbase('NaN'), {error:[],result:{SOLUSD:{c:['101.25','2']}}}]);
  const result = await app.request();
  assert.equal(result.rate.usd,101.25);
  assert.equal(result.rate.provider,'Kraken');
  assert.equal(app.calls(),2);
});
test('both APIs failing keeps recent cache, expires old cache, retries later', async () => {
  for (const [age, expected] of [[6*60_000,true],[16*60_000,false]]) {
    const app = setup({rate:{usd:100,updatedAt:Date.now()-age}}, []);
    assert.equal(Boolean((await app.request()).rate),expected);
    await settle();
    const result = await app.request();
    assert.equal(Boolean(result.rate),expected);
    assert.ok(result.error);
    await settle(); assert.equal(app.calls(),2,'cooldown prevents fetch storm');
    app.data.nextAttempt = 0;
    await app.request(); await settle(); assert.equal(app.calls(),4,'later request retries');
  }
});
test('a page gets a recent quote at once while a slow provider is asked for a new one', async () => {
  let answer;
  const slow = new Promise(resolve => { answer = () => resolve(coinbase(100)); });
  const app = setup({rate:{usd:90,updatedAt:Date.now()-6*60_000}}, [slow]);
  assert.equal((await app.request()).rate.usd,90);
  assert.equal((await app.request()).rate.usd,90,'also while it is still waiting');
  const manual = app.request('REFRESH_RATE');
  answer();
  assert.equal((await manual).rate.usd,100,'a manual refresh waits for the new one');
  assert.equal((await app.request()).rate.usd,100);
  assert.equal(app.calls(),1);
});
test('failure without cache never fabricates a price', async () => {
  const app = setup();
  const result = await app.request();
  assert.equal(result.rate,null);
  assert.ok(result.error);
  assert.equal(app.data.rate,undefined);
});
test('every kind of bad response falls back, and two bad providers give no price', async () => {
  const bad = [
    new Error('timeout'), {ok: false}, {}, {data: null}, coinbase(0), coinbase(-4), coinbase(Infinity), coinbase('abc'),
    {data: {amount: '100', base: 'BTC', currency: 'USD'}}, {data: {amount: '100', base: 'SOL', currency: 'EUR'}},
    {invalidJSON: true}
  ];
  for (const primary of bad) {
    const app = setup({}, [primary, {error: [], result: {SOLUSD: {c: ['101']}}}]);
    assert.equal((await app.request()).rate?.usd, 101, JSON.stringify(primary));
  }
  for (const fallback of [{error: ['EGeneral:Rate limit']}, {error: [], result: {}}, {error: [], result: {SOLUSD: {c: ['0']}}}, {ok: false}]) {
    const app = setup({}, [{ok: false}, fallback]);
    const result = await app.request();
    assert.equal(result.rate, null, JSON.stringify(fallback));
    assert.ok(result.error);
  }
});
test('corrupted or future-dated cache is never served', async () => {
  for (const rate of [{usd: '100', updatedAt: Date.now()}, {usd: -1, updatedAt: Date.now()}, {usd: NaN, updatedAt: Date.now()},
    {usd: 100, updatedAt: 'now'}, {usd: 100, updatedAt: Date.now() + 3_600_000}, {usd: 100}, 'garbage', null]) {
    const app = setup({rate, nextAttempt: 'soon'}, [coinbase(99)]);
    assert.equal((await app.request()).rate.usd, 99, JSON.stringify(rate));
    assert.equal(app.calls(), 1);
  }
});
test('a cooldown left over from a clock that was ahead does not block for hours', async () => {
  const app = setup({nextAttempt: Date.now() + 24 * 3_600_000}, [coinbase(100)]);
  assert.equal((await app.request()).rate?.usd, 100);
  assert.equal(app.calls(), 1);
});
test('a manual refresh that arrives during a normal request still refreshes', async () => {
  const app = setup({rate: {usd: 90, updatedAt: Date.now(), provider: 'Coinbase'}}, [coinbase(100)]);
  const [cached, refreshed] = await Promise.all([app.request(), app.request('REFRESH_RATE')]);
  assert.equal(cached.rate.usd, 90);
  assert.equal(refreshed.rate.usd, 100);
  assert.equal(app.data.manualRate.usd, 100);
  assert.equal(app.calls(), 1);
});
test('the worker only contacts the two price providers, without identifying data', async () => {
  const app = setup({}, [new Error('down'), new Error('down')]);
  await app.request();
  assert.deepEqual(app.urls(), [
    'https://api.coinbase.com/v2/prices/SOL-USD/spot', 'https://api.kraken.com/0/public/Ticker?pair=SOLUSD'
  ]);
  for (const options of app.options()) {
    assert.equal(options.credentials, 'omit');
    assert.equal(options.referrerPolicy, 'no-referrer');
    assert.ok(options.signal, 'requests time out');
  }
});
test('a saved "autistic" precision setting is moved to "degen" and the rest is kept', async () => {
  const saved = {enabled: false, displayStyle: 'ticker', precisionMode: 'autistic', disabledDomains: ['example.com']};
  const app = setup({settings: saved});
  await new Promise(setImmediate);
  assert.deepEqual({...app.data.settings}, {...saved, precisionMode: 'degen'});
  for (const settings of [undefined, {precisionMode: 'meme'}]) {
    const other = setup(settings ? {settings} : {});
    await new Promise(setImmediate);
    assert.equal(other.data.settings, settings, 'nothing else is rewritten');
  }
  assert.equal(app.calls(), 0);
});
