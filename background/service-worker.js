const TTL = 5 * 60_000;
const MAX_AGE = 15 * 60_000;
const COOLDOWN = 60_000;
let pending;
let pendingForced;
const usable = (rate, age) => rate && Number.isFinite(rate.usd) && rate.usd > 0 &&
  Number.isFinite(rate.updatedAt) && Date.now() >= rate.updatedAt && Date.now() - rate.updatedAt < age;

async function getJSON(url) {
  const response = await fetch(url, {
    signal: AbortSignal.timeout(8000), credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer'
  });
  if (!response.ok) throw new Error('Price provider unavailable');
  return response.json();
}
async function fetchRate() {
  try {
    const json = await getJSON('https://api.coinbase.com/v2/prices/SOL-USD/spot');
    const usd = Number(json.data?.amount);
    if (json.data?.base !== 'SOL' || json.data?.currency !== 'USD' || !Number.isFinite(usd) || usd <= 0) throw new Error('Invalid price');
    return {usd, updatedAt: Date.now(), provider: 'Coinbase'};
  } catch {
    const json = await getJSON('https://api.kraken.com/0/public/Ticker?pair=SOLUSD');
    const usd = Number(Object.values(json.result || {})[0]?.c?.[0]);
    if (json.error?.length || !Number.isFinite(usd) || usd <= 0) throw new Error('Price unavailable');
    return {usd, updatedAt: Date.now(), provider: 'Kraken'};
  }
}
async function resolveRate(force) {
  const {rate, nextAttempt = 0, rateError = null} = await chrome.storage.local.get(['rate', 'nextAttempt', 'rateError']);
  if (!force && usable(rate, TTL)) return {rate, error: rateError};
  // A wait longer than the cooldown means the clock has moved since it was saved.
  if (Date.now() < nextAttempt && nextAttempt - Date.now() <= COOLDOWN) return {rate: usable(rate, MAX_AGE) ? rate : null, error: rateError || 'Please wait a moment before refreshing again.'};
  // Persist cooldown so worker restarts and many tabs cannot hammer the API.
  await chrome.storage.local.set({nextAttempt: Date.now() + COOLDOWN});
  try {
    const fresh = await fetchRate();
    await chrome.storage.local.set({rate: fresh, rateError: null});
    return {rate: fresh, error: null, fetched: true};
  } catch {
    const error = 'Market price unavailable. Try again in a minute.';
    await chrome.storage.local.set({rateError: error});
    return {rate: usable(rate, MAX_AGE) ? rate : null, error, fetched: true};
  }
}
function getRate(force = false) {
  if (!pending) {
    pendingForced = force;
    pending = resolveRate(force).finally(() => { pending = null; });
  } else if (force && !pendingForced) {
    // The request in flight may only be reading the cache. A manual refresh needs a new quote.
    return pending.then(result => result.fetched ? result : getRate(true));
  }
  return pending;
}
// 1.5.0 renamed the "autistic" precision mode to "degen". Rewrite a setting saved under the old name,
// each time the worker starts: onInstalled doesn't fire for every way an extension gets updated.
chrome.storage.local.get('settings').then(({settings}) => settings?.precisionMode === 'autistic' &&
  chrome.storage.local.set({settings: {...settings, precisionMode: 'degen'}})).catch(() => {});
chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (sender.id !== chrome.runtime.id || !['GET_RATE', 'REFRESH_RATE'].includes(message?.type)) return;
  (async () => {
    const result = await getRate(message.type === 'REFRESH_RATE');
    if (message.type === 'REFRESH_RATE' && result.rate && !result.error) {
      await chrome.storage.local.set({manualRate: result.rate});
    }
    return result;
  })().then(reply, () => reply({rate: null, error: 'Could not access the price cache.'}));
  return true;
});
