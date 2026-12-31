# SOLify privacy policy

This policy covers the SOLify browser extension for Chrome and Firefox, version 1.5.0 and later.

**SOLify never sends your data anywhere.** It reads pages on your device to convert their prices. It has no account, analytics, telemetry, advertising or server of its own, and it runs no remote code.

## What it reads

On the web pages you visit, SOLify reads the following in your browser, to find prices and decide whether to convert them:

- the page's visible text and the structure around it;
- the page's address, to leave banking, payment and checkout pages alone;
- the page's language and any currency it declares, to tell US dollars from other dollars;
- whether a form has card-number fields, to treat it as a payment form. It does not read what you type.

None of this is sent anywhere, and none is stored except the names of sites you turn SOLify off on.

## What it stores

SOLify saves the following with the browser's local extension storage, on your device only. Nothing is synced.

- Your settings: on or off, display style, precision, and whether to show the original on hover.
- The hostnames of sites you turned SOLify off on.
- The most recent SOL price, where it came from and when, and when the next request is allowed.

Removing the extension deletes all of it.

## What goes over the network

The only requests SOLify makes are for the current SOL price:

- `https://api.coinbase.com/v2/prices/SOL-USD/spot`
- `https://api.kraken.com/0/public/Ticker?pair=SOLUSD`, only if Coinbase fails

They carry no cookies, referrer, page content or addresses of pages you visit. As with any web request, Coinbase or Kraken receives your IP address, the time and standard browser headers, under their own privacy policies. A request is made when a price is needed and the saved one is more than five minutes old, or when you press Refresh.

The popup has a link to the SOLify repository on GitHub. Nothing is sent to GitHub unless you click it.

## How the data is used

The data above is used only to show prices in SOL. It is not sold, shared, used for advertising or lending, or read by any person. SOLify's use of information complies with the [Chrome Web Store User Data Policy](https://developer.chrome.com/docs/webstore/program-policies/policies), including the Limited Use requirements.

## What websites can see

SOLify changes the text on the page, so the website you are on can tell that it is installed. It can also read the converted amounts, and the original dollar amounts SOLify keeps in the page so that it can restore them.

## The demo website

The [demo site](https://solify-extension.vercel.app/) is a separate website, not part of the extension. It is hosted by Vercel, which receives the usual request details when you visit, loads its fonts from Google Fonts, and asks Coinbase or Kraken for the price from your browser.

## Questions

Open an issue at <https://github.com/ztxv/usd-to-sol-converter-extension/issues>.
