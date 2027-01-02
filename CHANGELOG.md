# Changelog

## 1.6.1

### Changed

- Crypto sites stay in dollars, the same way banks do: trading terminals (Axiom, GMGN, Photon), launchpads (Pump.fun), charts (DEX Screener, CoinGecko, TradingView), wallet trackers, block explorers, DEXs, perps, prediction markets, lending and NFT marketplaces. About 290 more sites, on top of the exchanges and wallets that were already covered.

## 1.6.0

### Added

- **Report a bug** in the popup. It opens a short GitHub form with the site's name and your SOLify and browser versions filled in. Nothing is posted until you submit it.

### Fixed

- In Firefox, a setting changed just as a page opened could be ignored on that page until it was reloaded.

## 1.5.9

### Fixed

- The popup never shows a scrollbar, even with enlarged text.
- The popup's text is the same size in Firefox as in Chrome. It was larger in Firefox.

## 1.5.8

### Fixed

- The popup no longer gets scrollbars when it shows a message, such as on pages SOLify can't change or after restoring USD. Seen in Firefox on Windows.

## 1.5.7

### Changed

- SOLify has its own logo: a price tag. The small Solana mark still appears next to converted prices.

### Added

- A Firefox build, for Firefox 140 and later. It is the same extension with a manifest Firefox accepts.

## 1.5.6

### Fixed

- The logo shows again where a site, blocker or other extension removes images it doesn't know, such as Home Depot in some browsers. It is now drawn with CSS instead of loaded as an image.

### Changed

- SOLify no longer exposes any of its files to websites.

## 1.5.5

### Fixed

- A script or another extension that touches the logo inside a converted price no longer makes SOLify undo that price. This caused the endless flicker at Home Depot, which ended in USD.

## 1.5.4

### Fixed

- Live prices, as on CoinMarketCap, no longer flash in USD each time they change.
- A live price that keeps returning to the same value is no longer mistaken for a site fighting back.
- Cents in an element of their own, such as `$ 63` + ` .99` at Lowe's, are part of the price instead of being left behind it.
- Prices labelled "Australian Dollar", "Canadian Dollar" and so on are left alone.

## 1.5.3

### Fixed

- A site that keeps putting its own prices back while it loads no longer ends up in USD for good. SOLify waits for it to go quiet and tries again. Seen on Home Depot.
- With two copies of SOLify installed, only one works on a page. They used to garble each other's prices.

## 1.5.2

### Fixed

- A page no longer waits in USD while a new SOL price is fetched. It uses the recent quote and the next page gets the new one.
- Sale prices written straight after a word, such as Walmart's "Now $199", are converted.
- Visible prices marked `aria-hidden` are converted even without a screen-reader copy, as on Booking.com and in StockX carousels.
- Prices that count their zeros, such as `$0.0₅3065` on CoinGecko, are read in full.
- Popups that are loaded invisibly and then revealed are converted.
- `10 pcs,$0.23/pc`, with no space after the comma, is converted.
- A SOL amount that its box would cut off is shown in smaller text.

### Changed

- In Normal precision, amounts below 0.00001 SOL count their zeros (`0.0₇5157 SOL`) instead of showing `<0.000001 SOL`.

## 1.5.1

### Fixed

- Sites with a script that re-saves text unchanged, such as cnbc.com, no longer undo every converted price until nothing converts.
- A unit after a wrapped non-breaking space, as in Wikipedia's `$5.7 trillion`, is part of the amount even in a long paragraph.
- `USD 45 284` and `$25 000`, written with a space between thousands, are no longer converted as `$45` and `$25`.
- Temu's current prices, drawn in pieces with the `$` hidden from screen readers a second time, are converted.
- Airbnb's prices, whose screen-reader copy sits further out in the markup, are converted.
- Prices shown in clickable cards and price-details buttons are converted. Buttons that pay, buy or pick an amount stay in USD.
- Amazon's truncated labels, such as "Under $30,000" on the home page, are converted where they are drawn.
- A logo image that fails to load no longer undoes the price next to it.

## 1.5.0

### Fixed

- Prices split across elements, such as `$19` with superscript `99`, no longer convert as `$19` with the cents left behind.
- Converting no longer removes or replaces the page's own text nodes. This fixes framework errors, stale prices after a re-render, and cloned content that couldn't be restored.
- `$49.99 CAD` and `CA $49.99` are no longer read as US dollars.
- `$1 299` written with a no-break space is no longer converted as `$1`.
- `$10-$20` converts both ends, not just one.
- A range such as `CA$10-$20`, `$10-$20 CAD` or `$10-$20m` no longer has one end read as US dollars.
- Prices behind an open dialog, on pages that mark themselves `aria-hidden` or `inert`, are converted.
- A cached quote that had expired could stay in use. It is now replaced, or the page returns to USD.
- A manual refresh during a routine price request is no longer lost, and a wrong system clock can no longer block retries for hours.
- A trailing dot in an address (`chase.com.`) no longer bypasses protection.
- After the extension is reloaded, open tabs return to USD instead of throwing errors.
- The popup fits within Chrome's height limit.

### Added

- Ranges, `K`/`M`/`B`/`bn`/`T` suffixes, `$.99` and `US $` prices.
- Split prices on any site, not only Amazon's markup.
- Open shadow DOM.
- Checkout and payment pages and card forms are left in USD, and the list of protected financial sites grew from 30 domains to about 110.
- A bare `$` is left alone on pages that price in another dollar currency.
- The popup says why a page isn't being converted.
- Written-out units are part of the amount: `$2 billion` is converted as two billion dollars, not as `$2` with "billion" left after it. A figure that may share a later unit, as in `$2 and $3 billion`, is left in USD.

### Changed

- The every-digit precision mode is now called **Degen**. A saved choice carries over.
- Added an MIT license and a privacy policy, a script that builds the store package, and browser tests in CI.
- `$0` shows as `0 SOL`.
- Amounts from a million SOL up are shortened, as in `34.45M SOL` (Degen precision still shows every digit).
- Large pages convert much faster: text is measured in batches before anything is written.
- The first conversion waits for the page to finish loading and go idle, so React and Vue apps can take over their markup first.
