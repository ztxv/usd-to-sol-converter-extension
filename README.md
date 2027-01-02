<div align="center">

<img src="assets/icons/128.png" width="72" height="72" alt="SOLify logo">

# SOLify

**Same internet. Different denomination.**

A Chrome and Firefox extension that shows every dollar price on the web in SOL. At $99.82 per SOL, `$100 million` becomes `1.00M SOL`, and the rest of the sentence stays exactly as it was.

[![Chrome Web Store](https://img.shields.io/chrome-web-store/v/lklehhjieaodjedbekilecnpmbdnaejn?label=Chrome%20Web%20Store&logo=googlechrome&logoColor=white&color=8A63D2)](https://chromewebstore.google.com/detail/solify/lklehhjieaodjedbekilecnpmbdnaejn)
[![Check extension](https://github.com/ztxv/usd-to-sol-converter-extension/actions/workflows/check.yml/badge.svg)](https://github.com/ztxv/usd-to-sol-converter-extension/actions/workflows/check.yml)
![Manifest V3](https://img.shields.io/badge/manifest-v3-4285F4?logo=googlechrome&logoColor=white)
![Dependencies: 0](https://img.shields.io/badge/dependencies-0-brightgreen)
![Vanilla JS](https://img.shields.io/badge/vanilla-JS-F7DF1E?logo=javascript&logoColor=black)
![No tracking](https://img.shields.io/badge/tracking-none-8A63D2)

<a href="https://chromewebstore.google.com/detail/solify/lklehhjieaodjedbekilecnpmbdnaejn"><img src="docs/buttons/add-to-chrome.png" height="48" alt="Add to Chrome"></a>
&nbsp;
<a href="https://solify-extension.vercel.app/"><img src="docs/buttons/live-demo.png" height="48" alt="Try the live demo"></a>

[Install](#install) &nbsp;·&nbsp; [What gets converted](#what-gets-converted) &nbsp;·&nbsp; [How it works](#how-it-works) &nbsp;·&nbsp; [Privacy](#privacy-and-permissions) &nbsp;·&nbsp; [Demo site](#demo-site)

</div>

<p align="center">
  <img src="docs/screenshots/hero.png" width="820" alt="The SOLify demo site hero: Same internet. Different denomination.">
</p>

<p align="center">
  <img src="docs/screenshots/demo-shop.png" width="820" alt="A store page with every price shown in SOL, next to the SOLify popup">
</p>

<p align="center"><sub>Screenshots use a fixed test quote of $99.82 per SOL. They are not live market prices.</sub></p>

---

## About

SOLify runs on every normal website you visit. It finds the US dollar amounts and shows them in SOL at the current market price. Product pages, news articles and pricing tables all work. It only swaps the number, so the page reads exactly the same, just in a different currency.

It's for fun and display only. There's no wallet, no account and no trading. Your bank, your broker and the sites you trade crypto on are left alone.

## Features

- **Reads real-world prices.** `$5`, `$1,299.99`, `US$49`, `49 USD`, `$10–$20`, `$2.5M`, `$19.99/mo` and more. See [what gets converted](#what-gets-converted).
- **Reads prices built from pieces.** Stores often draw `$19⁹⁹` as three or four elements. SOLify reads them as one price when they sit together on screen.
- **Three display styles.** **Logo** (inline Solana mark, the default), **Clean** (`1.002 SOL`) and **Ticker** (`1.002 $SOL`).
- **Three precision modes.** **Meme** (2 decimals), **Normal** (adapts to the size of the amount) and **Degen** (every digit JavaScript gives you). From a million SOL up, Meme and Normal shorten the number (`34.45M SOL`). Below 0.00001 SOL, Normal counts the zeros (`0.0₇5157 SOL` is 0.00000005157), and Meme shows `<0.01 SOL` instead of a misleading zero, and `$0` shows as `0 SOL`.
- **Hover for the original.** Every converted amount keeps its original USD text in a tooltip.
- **Restores exactly.** *Restore USD on this page* puts back the original text, character for character. The page's own text nodes are never replaced, so frameworks keep working with them.
- **Keeps up with live pages.** Prices a site adds, changes or re-renders later are picked up in small batches, without polling.
- **Stays off sensitive pages.** Banks, brokers, crypto sites, payment services, tax portals, checkout pages and card forms are left in USD.
- **Zero dependencies.** Plain HTML, CSS and JavaScript. No build step, no API key, no account.

## What gets converted

| Written on the page | Result |
| --- | --- |
| `$5` `$5.00` `$.99` `$1,299.99` `$ 49.99` | Converted |
| `US$49.99` `US $49.99` `USD 49.99` `USD $49.99` `49.99 USD` `$49.99 USD` | Converted |
| `$0.0₅3065` | Read as `$0.000003065`: the small digit counts the zeros |
| `$10–$20` `$10 - $20` `$10-20` `$1-2M` | Both ends converted |
| `$150K` `$2.5M` `$1.2B` `$3bn` `$1T` | The suffix is part of the amount |
| `$100 million`, `$1.2 billion`, `$5 thousand`, `$2 bn` | The word is part of the amount: `$2 billion` is converted as 2,000,000,000 |
| `$10-$20 million`, `$5 to $10M` | Both ends are millions |
| The `$2` in `$2 and $3 billion` or `$2 to 3 billion` | Left alone (may be billions too) |
| `$19.99/month` `$49.99+` `From $9.99` | The amount is converted, the rest stays |
| Split across elements: `$` + `19` + superscript `99` | Read as `$19.99` |
| `CA$5` `A$5` `HK$5` `CAD 5` `$49 CAD` `$100 pesos` `$100 million CAD` `CA$10-$20` `Canadian Dollar: $5` | Left alone (not US dollars) |
| `$SOL` `$BTC` `$5 USDC` `BTC/USD 97,000` | Left alone (tickers) |
| `-$5` `$5m` `$10-$20m` `$5GB` `USD49` | Left alone (negative or ambiguous) |
| `$1,23` `$1.299,99` `$1 299` (no-break space) | Left alone (not a US number format) |
| `$25 000` `USD 45 284` | Left alone (may be thousands) |
| `$HOME` `${price}` `$1abc` and anything in code blocks | Left alone (code) |

A bare `$` means US dollars unless the page says otherwise. If the address ends in a dollar country such as `.ca` or `.au`, the page language is something like `en-CA`, or the page declares another dollar currency, only amounts marked `US$` or `USD` are converted. The popup says so when that happens.

## Install

### Chrome, Brave, Edge and other Chromium browsers

**[Add SOLify from the Chrome Web Store](https://chromewebstore.google.com/detail/solify/lklehhjieaodjedbekilecnpmbdnaejn)**, then reload any tabs that were already open. It updates by itself.

Visit any site with dollar prices. Click the SOLify icon to change settings.

### Firefox

SOLify is waiting for review at Firefox Add-ons. Until it's listed there, Firefox can only load it [temporarily](#load-it-from-source).

### Load it from source

For developers, or to try a version before the store has it. Turn off the store version first, so only one copy runs.

**Chrome**

1. [Download this repository as a ZIP](https://github.com/ztxv/usd-to-sol-converter-extension/archive/refs/heads/main.zip) and unzip it, or clone it.
2. Open `chrome://extensions` and turn on **Developer mode** in the top-right corner.
3. Click **Load unpacked** and select the folder that contains `manifest.json`. Keep the folder on disk while Chrome uses it.
4. Reload any tabs that were already open.

**Firefox** (140 or later, on a computer)

1. Download the `-firefox.zip` from the [latest release](https://github.com/ztxv/usd-to-sol-converter-extension/releases/latest).
2. Open `about:debugging#/runtime/this-firefox`, click **Load Temporary Add-on** and select the zip. Firefox removes it when it closes.

## Settings

<img src="docs/screenshots/extension-popup.png" width="300" align="right" alt="The SOLify extension popup">

| Control | What it does |
| --- | --- |
| **Conversion** | Global on/off switch. |
| **Display** | Logo, Clean or Ticker. |
| **Precision** | Meme, Normal or Degen. |
| **Original on hover** | Show the original USD text in a tooltip. |
| **This site** | Turn conversion off for the current hostname. The setting persists. |
| **Restore USD** | Pause the current page until you resume or reload. |
| **Refresh** | Fetch a new SOL price and apply it to every active page. |
| **Report a bug** | Open a GitHub form with the site and version filled in. |

<br clear="right">

## How it works

```text
manifest.json                  Manifest V3 registration and permissions
manifest.firefox.json          The same for Firefox
background/service-worker.js   Price requests, cache, request deduplication, cooldown
content/
  detector.js                  USD recognition in a string (pure, no DOM)
  scanner.js                   Decides what on the page is a price (reads the DOM, never writes)
  converter.js                 Shows SOL, remembers the original, restores it
  observer.js                  Batches work and follows page changes and open shadow roots
  content.js                   Settings, the pinned quote, eligibility and popup messages
utils/
  formatting.js                USD → SOL math and precision modes
  settings.js                  Defaults and validation
  sites.js                     Protected sites, checkout pages, other-dollar pages
popup/                         Plain HTML, CSS and JavaScript controls
demo-site/                     Static demo page (see below)
tests/                         Unit, provider, browser, framework, fuzz and performance tests
```

1. **Detect.** A strict pattern matches USD notation and rejects anything it can't be sure about. For prices split across elements, the pieces must also touch or nearly touch on screen.
2. **Price.** The service worker fetches SOL/USD and pins one quote per page, so every amount on a page uses the same rate.
3. **Replace.** The price's characters are trimmed out of the page's text node and an inline `<span>` is placed beside it. SOLify never rewrites `innerHTML`, never removes the page's nodes, and never changes form values or the page's data attributes. It marks `<html>` with `data-solify-active` so that a second installed copy stays out of the way.
4. **Watch.** A `MutationObserver` queues what changed. Text is read in batches of up to 100 nodes before anything is written, then yields to the page.
5. **Restore.** Every change is recorded. If the site edits or moves something SOLify converted, the site's version wins and is read again as new content.

## Market price

| | Provider | Endpoint |
| --- | --- | --- |
| Primary | [Coinbase spot price](https://docs.cdp.coinbase.com/coinbase-business/track-apis/prices) | `api.coinbase.com/v2/prices/SOL-USD/spot` |
| Fallback | [Kraken ticker](https://docs.kraken.com/api-reference/market-data/get-ticker-information) | `api.kraken.com/0/public/Ticker?pair=SOLUSD` |

Both are public endpoints that need no key. Requests come only from the service worker, omit credentials and referrers, and time out after four seconds (Coinbase) or eight (Kraken). Quotes are used for five minutes; after that a page still starts with the recent quote while a new one is fetched. Simultaneous requests are merged into one, and refreshes are limited to one a minute.

If both providers fail, SOLify keeps using a quote less than 15 minutes old and shows a warning in the popup. With no usable quote, pages stay in USD and SOLify retries after a minute. **It never invents a rate.** The result is a visual conversion, not a quote you can trade on.

## Privacy and permissions

**No tracking, analytics, telemetry, accounts, browsing-history collection or remote code.** The only requests the extension makes on its own are for the SOL price. Page content and URLs are never sent anywhere (**Report a bug** passes the site's name to GitHub, only when you click it), though the price providers do see standard request details like your IP address.

| Permission | Why |
| --- | --- |
| `storage` | Settings, disabled sites and the price cache. Local only, nothing synced. |
| `activeTab` | Reads the current hostname while the popup is open. No broad `tabs` permission. |
| Site access (`http://*/*`, `https://*/*`) | Needed to change price text on normal websites. The browser shows a broad-access warning for this. |
| `api.coinbase.com`, `api.kraken.com` | Price requests from the service worker. |

The full policy is in [PRIVACY.md](PRIVACY.md).

### Pages SOLify leaves alone

- **Financial sites.** A built-in list of about 90 banks, credit unions, brokers, payment, tax, payroll and credit services, including their subdomains, plus hosts that are plainly banks (`*.bank`, `onlinebanking.*`).
- **Crypto sites.** About 310 exchanges, wallets, trading terminals, launchpads, chart and price sites, wallet trackers, block explorers, DEXs, perps, prediction markets, lending and NFT marketplaces. People trade on these, so the dollars stay as they are.
- **Checkout and payment pages.** Hosts such as `checkout.` or `pay.`, paths such as `/checkout` or `/billing`, and any form that asks for a card number.
- **Anything you type into or act on.** Form fields, editable text, menus, and buttons that pay, buy, add to cart or pick an amount keep their USD text. A button that only shows a price, such as a clickable room card, is converted.

These can't be overridden from the popup. No list is complete, so use **This site** to switch off anywhere else you'd rather not convert.

## Performance

SOLify doesn't poll. It reads text in batches before writing, and afterwards looks only at what changed. Medians of five runs from `tests/perf.cjs` on large generated pages, compared with 1.4.4 on the same machine (4 vCPUs, headless Chromium 159):

| Page | 1.4.4 | 1.5.0 |
| --- | --- | --- |
| Convert 3,000 prices | 4.0 s | 0.47 s |
| Convert 5,000 prices | 24.4 s | 0.92 s |
| Layouts for 3,000 prices | 3,000 | 30 |
| Longest main-thread task, 5,000 prices | 1.7 s | under 50 ms |
| Turn off and on 10 times, 900 prices | 17.1 s | 1.6 s |
| JS heap, 5,000 prices | 3.1 MB | 5.8 MB |

The extra memory is the record kept for each price so it can be restored exactly. Synthetic pages show how the code scales, not how fast any particular site will be.

## Demo site

[`demo-site/`](demo-site) is a static page that runs SOLify's real detector, formatter and converter against a simulated browser with three sites, next to a working copy of the popup. It also has a "paste anything" playground. Nothing to install. **[Open the live demo →](https://solify-extension.vercel.app/)**

<p align="center">
  <img src="docs/screenshots/demo-news.png" width="820" alt="A news article converted to SOL in the demo site, with code blocks and non-USD prices left alone">
</p>

To deploy your own copy, drag the `demo-site` folder onto [vercel.com/drop](https://vercel.com/drop), or use the button:

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fztxv%2Fusd-to-sol-converter-extension&root-directory=demo-site&project-name=solify&repository-name=solify)

| Setting | Value |
| --- | --- |
| Root directory | `demo-site` |
| Framework preset | Other |
| Build command | None |
| Environment variables | None |

The demo uses copies of the engine files in `demo-site/engine/`. The unit tests fail if those copies fall out of date. Details are in [`demo-site/README.md`](demo-site/README.md).

### Link previews

Sharing the demo link in iMessage, Slack, Discord, X or LinkedIn shows a branded card ([`demo-site/og-image.png`](demo-site/og-image.png), 1200×630), driven by the Open Graph and Twitter tags in the `<head>` of [`demo-site/index.html`](demo-site/index.html). The same files hold the favicons, `apple-touch-icon.png`, `icon-192.png`/`icon-512.png` and [`manifest.webmanifest`](demo-site/manifest.webmanifest).

- **Absolute URLs.** Crawlers don't run JavaScript and some apps (iMessage included) ignore relative image URLs, so `og:url`, `og:image`, `twitter:image` and the canonical link all use `https://solify-extension.vercel.app`. If the domain changes, update those four in `index.html`.
- **Re-rendering.** The card's source is [`scripts/og-image.html`](scripts/og-image.html), and the icons come from [`scripts/app-icon.svg`](scripts/app-icon.svg). Run `node scripts/render-brand-assets.cjs` from the repository root. It uses the preinstalled Playwright and the bundled Inter font in `scripts/fonts/`, so it needs no network and adds no dependencies.
- **Caching.** Apps cache previews per URL. After a redeploy, share the link with a throwaway query string such as `?v=2` to see the new card right away, or use the platform's link-preview debugger.

## Development

The production code has no dependencies. After you edit it, click **Reload** on SOLify in `chrome://extensions`, then reload the test page. To debug, inspect the service worker from the extension card for price errors, or right-click the popup and choose **Inspect** for its UI.

CI runs every suite below except the timings in `perf.cjs`, in both browsers.

**One codebase, two browsers.** Every file is shared. Only the manifest differs: `manifest.json` is Chrome's and `manifest.firefox.json` is Firefox's. The unit tests fail if anything but the Firefox-only parts differs.

**Fast tests** (Node.js 18+):

```sh
node --test tests/unit.cjs tests/rates.cjs tests/chrome-web-store.cjs
```

**Browser tests** load the real MV3 extension into a temporary Chromium profile:

```sh
npm install --no-save --package-lock=false playwright
npx playwright install chromium
node tests/browser.cjs    # end-to-end: settings, popup, providers, restoration, protected sites
node tests/compat.cjs     # price layouts, page changes and safety rules as small fixtures
node tests/fuzz.cjs       # random page changes; checks restoration and compares with a fresh scan
node tests/perf.cjs       # timings on large pages
```

**Framework tests** run real React and Vue rendering. Install the libraries somewhere outside the repository and point to them:

```sh
mkdir /tmp/frameworks && (cd /tmp/frameworks && npm install react@18 react-dom@18 vue@3)
FRAMEWORKS_DIR=/tmp/frameworks node tests/frameworks.cjs
```

**In Firefox**, the same tests run with `BROWSER=firefox`, against a regular Firefox. Set `FIREFOX_PATH` if it isn't installed in the usual place. `perf.cjs` is Chromium only.

```sh
BROWSER=firefox node tests/browser.cjs
```

Set `PLAYWRIGHT_MODULE` and `CHROMIUM_PATH` to reuse existing tooling, and `SOLIFY_SCREENSHOTS` to save screenshots from `browser.cjs`. `compat.cjs` and `perf.cjs` accept `EXTENSION_DIR` to run against another build, and `fuzz.cjs` takes `FUZZ_SEEDS`, `FUZZ_STEPS` and `FUZZ_SEED`.

**Store packages.** `scripts/package.sh` writes `dist/solify-<version>-chrome.zip` and `dist/solify-<version>-firefox.zip` with only the files the extension needs. What to enter in each store is in [`store/`](store), and how to ship an update is in [RELEASING.md](RELEASING.md).

**Local playground.** Run this from the repository root, then open [127.0.0.1:8080/tests/demo.html](http://127.0.0.1:8080/tests/demo.html) with the extension loaded:

```sh
python3 -m http.server 8080 --bind 127.0.0.1
```

The extension's permissions don't include `file://` URLs, so the playground has to be served over HTTP.

<p align="center">
  <img src="docs/screenshots/extension-playground.png" width="620" alt="The local test playground with the real extension converting it">
</p>

## Compatibility and limits

Not every price on every site is converted. When SOLify can't be sure, it leaves the text in USD.

**Not read at all:**

- Frames, closed shadow roots, canvas, images, SVG text, PDFs, text drawn by CSS, and the browser's own pages and add-on store.
- A shadow root that a page attaches to an element *after* SOLify has scanned it (some lazily loaded web components) until that element is scanned again.
- Menus, form fields, editable text, code, and buttons that act on an amount ("Pay $49").

**Deliberately skipped:**

- Hidden content. Screen-reader copies of a styled price stay in USD, so assistive technology reads the site's own wording.
- Amounts that are negative, ambiguous or not in US number format (see [the table](#what-gets-converted)).
- Split prices whose pieces aren't visibly together, or are more than a few inline elements deep.
- An element the page keeps rewriting back to the same price. SOLify retries once the page has been quiet, with longer waits each time, and stops after six rounds.

**Things to know:**

- A bare `$` is assumed to be USD unless the page points elsewhere. That guess can be wrong.
- Only visible DOM text changes. A site that reads back its own text, and anything you copy, will contain SOL.
- On React and Vue sites, SOLify waits for the page to load and go idle before the first change. If part of a page hydrates later than that, the framework may log a mismatch warning and re-render that part.
- Changes made only through CSS to what is visible aren't noticed. If a page hides just part of a converted price that way, the SOL figure stays until a reload.
- When a page rearranges pieces of text that run into each other (digits against digits, a stray `$` or `USD`), an amount or currency word can be left as written, or read differently than after a reload.
- After the extension is reloaded or updated, Chrome returns open tabs to USD on their next change. Reload a tab to convert it again. Firefox hands open tabs to the new version, and a price built from pieces loses its styling if you then restore it.
- After SOLify is turned off in the browser's add-on settings or removed, tabs that Firefox already had open stay in SOL until they are reloaded.
- Turning a site off applies to that exact hostname. Restore USD applies to the current page only and resets on navigation or reload.

## Found a bug?

Click **Report a bug** in the popup (1.6.0 and later), or [open one here](https://github.com/ztxv/usd-to-sol-converter-extension/issues/new?template=bug.yml). A screenshot and a link to the page help the most.

## Roadmap

BTC and ETH, and more display modes. None of these are built yet.

## License

The code is under the [MIT License](LICENSE). The Inter font in `scripts/fonts/` is under the SIL Open Font License, and the Solana and Chrome Web Store logos are their owners' trademarks, so none of these are covered.

## Disclaimer

SOLify is an independent project. It is not affiliated with, endorsed by or connected to the Solana Foundation, Coinbase or Kraken. Converted amounts are for display only and are not financial advice or a tradable quote.

<div align="center">
<sub>Built by <a href="https://github.com/ztxv">@ztxv</a>.</sub>
</div>
