// Page lifecycle: settings, the pinned quote, eligibility and popup messages.
(() => {
  const MAX_AGE = 15 * 60_000; // the service worker's limit for a usable quote
  const sites = SolifySites;
  const host = sites.cleanHost(location.hostname);
  let settings = SolifySettings.normalize();
  let rate = null;
  let paused = false;
  let failures = 0;
  let retryTimer;
  let expiryTimer;
  let request;
  let bareDollar = true;

  const alive = () => Boolean(chrome.runtime?.id); // false once the extension is reloaded or removed
  const eligible = () => settings.enabled && !paused && !sites.protection(location) &&
    !settings.disabledDomains.some(domain => sites.cleanHost(domain) === host);
  const fresh = quote => Number.isFinite(quote?.usd) && quote.usd > 0 && Date.now() - quote.updatedAt < MAX_AGE;

  // Two installed copies (say, the store's and an unpacked one) would undo each other's work without
  // end. The first to start marks the page, and the other leaves it alone.
  const CLAIM = 'data-solify-active';
  function claim() {
    const holder = document.documentElement.getAttribute(CLAIM);
    if (holder && holder !== chrome.runtime.id) return false;
    document.documentElement.setAttribute(CLAIM, chrome.runtime.id);
    return true;
  }

  const page = SolifyPage.create({
    root: document.documentElement,
    rate: () => rate.usd,
    settings: () => settings,
    options: () => ({bareDollar}),
    // Rechecked before every batch: a single-page app may have moved to a checkout.
    allowed: () => {
      const ok = alive() && eligible();
      if (!ok) page.stop();
      return ok;
    }
  });

  function readContext() {
    const declared = document.querySelectorAll(
      'meta[property="og:price:currency"],meta[property="product:price:currency"],[itemprop="priceCurrency"]');
    const currencies = [...declared].slice(0, 30).map(el => el.getAttribute('content') || el.textContent);
    bareDollar = !sites.isForeignDollar({host, lang: document.documentElement.lang, currencies});
  }
  function requestRate() {
    request ||= (async () => {
      try {
        const result = await chrome.runtime.sendMessage({type: 'GET_RATE'});
        return fresh(result?.rate) ? result.rate : null;
      } catch {
        return null; // Extension reload or worker unavailable: keep USD.
      } finally {
        request = null;
      }
    })();
    return request;
  }
  // Let server-rendered apps finish taking over their markup before the first change to it: wait for
  // load (or 1.5 s), then for the page to go idle, which outlasts time-sliced hydration.
  const settled = new Promise(resolve => {
    const whenIdle = () => requestIdleCallback(() => resolve(), {timeout: 1000});
    if (document.readyState === 'complete') whenIdle();
    else {
      addEventListener('load', whenIdle, {once: true});
      setTimeout(whenIdle, 1500);
    }
  });
  function armExpiry() {
    clearTimeout(expiryTimer);
    expiryTimer = setTimeout(() => { if (!document.hidden) sync(); }, rate.updatedAt + MAX_AGE - Date.now() + 250);
  }
  // Bring the page in line with the current settings, address and quote.
  async function sync() {
    clearTimeout(retryTimer);
    if (!alive() || !eligible()) return page.stop();
    // Ask for the quote while the page is still loading.
    const early = fresh(rate) ? null : requestRate();
    await settled;
    if (!fresh(rate)) {
      const next = await (early || requestRate());
      if (next) rate = next;
    }
    if (!eligible()) return page.stop();
    if (!fresh(rate)) {
      // Never show an expired quote as current.
      page.stop();
      const delay = Math.min(60_000 * 2 ** failures++, 10 * 60_000);
      retryTimer = setTimeout(() => { if (!document.hidden) sync(); }, delay);
      return;
    }
    failures = 0;
    armExpiry();
    if (page.running) page.rerender();
    else if (claim()) {
      readContext();
      page.start();
    }
  }

  chrome.runtime.onMessage.addListener((message, sender, reply) => {
    if (sender.id !== chrome.runtime.id) return;
    if (message?.type === 'PAGE_STATUS') {
      const reason = sites.protection(location);
      reply({paused, protected: Boolean(reason), reason, foreignDollar: !bareDollar, rate});
    }
    if (message?.type === 'RESTORE_PAGE') {
      paused = true; page.stop(); reply({ok: true, paused});
    }
    if (message?.type === 'RESUME_PAGE') {
      paused = false; sync(); reply({ok: true, paused});
    }
  });
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local') return;
    if (changes.settings) {
      settings = SolifySettings.normalize(changes.settings.newValue);
      sync();
    }
    if (fresh(changes.manualRate?.newValue)) {
      rate = changes.manualRate.newValue;
      sync();
    }
  });

  const loadSettings = () => chrome.storage.local.get('settings').then(result => {
    settings = SolifySettings.normalize(result.settings);
    return sync();
  }).catch(() => {});
  // Single-page navigation. A page that stays eligible is followed by the MutationObserver.
  const navigated = () => { if (alive() && eligible() !== page.running) sync(); };
  addEventListener('popstate', navigated);
  addEventListener('hashchange', navigated);
  globalThis.navigation?.addEventListener('currententrychange', navigated);
  // Back/forward cache restores a page without rerunning this script or replaying storage changes.
  addEventListener('pageshow', event => { if (event.persisted && alive()) loadSettings(); });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && eligible() && !fresh(rate)) sync();
    else if (!document.hidden && !alive()) page.stop();
  });
  addEventListener('online', () => { failures = 0; if (!fresh(rate)) sync(); });
  loadSettings();
  // Firefox can drop a change made just as the page opens: too late for the read above, too early for
  // the listener. Look once more when the page has settled.
  settled.then(() => setTimeout(async () => {
    if (!alive()) return;
    const stored = await chrome.storage.local.get('settings').catch(() => null);
    const latest = stored && SolifySettings.normalize(stored.settings);
    if (!latest || JSON.stringify(latest) === JSON.stringify(settings)) return;
    settings = latest;
    sync();
  }, 1000));
})();
