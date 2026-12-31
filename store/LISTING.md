# Chrome Web Store listing

Copy each block into the [developer dashboard](https://chrome.google.com/webstore/devconsole). Images are in `store/images/`.
Build the upload with `sh scripts/package.sh` (it is the one ending in `-chrome.zip`) and re-render the images with `node scripts/render-store-images.cjs`.

## Store listing tab

**Name and summary** come from `manifest.json`.

**Description**

```text
SOLify shows the US dollar prices on the sites you visit in SOL, at the current market price.

A $129.99 keyboard, a $1.2 billion headline, a $9.99 monthly plan: the number changes, and the rest of the page stays as it was. Hover over a price to see the original dollars.

WHAT YOU CAN CHANGE
• Look: with the logo, plain, or as a ticker
• Precision: Meme (2 decimals), Normal, or Degen (every digit)
• Sites: turn it off anywhere you like
• Restore: bring back the dollars on the current page

LEFT IN DOLLARS ON PURPOSE
Known banks, brokers, exchanges and payment services, along with checkout pages and card forms. No list is complete, so you can switch off any other site yourself.

PRIVATE
No account, no wallet, no ads and no tracking. Pages are read on your device and never sent anywhere. Only if you click Report a bug is the site's name passed to a GitHub form. The only thing SOLify downloads is the market price, from Coinbase, or Kraken as a backup.

GOOD TO KNOW
• Amounts are for display only. You still pay in the store's own currency.
• Only US dollars are converted. Other currencies stay as they are.
• Some prices can't be converted, such as those inside images and maps.

SOLify is free and open source. It is an independent project, not affiliated with or endorsed by the Solana Foundation, Coinbase, Kraken or any website you use it on.
```

**Category:** Just for Fun. **Language:** English.

| Image | File |
| --- | --- |
| Store icon | `assets/icons/128.png` |
| Screenshots, in this order | `screenshot-1-shop.png`, `screenshot-2-before-after.png`, `screenshot-3-popup.png`, `screenshot-4-news.png` |
| Small promo tile | `promo-small.png` |
| Marquee promo tile | `promo-marquee.png` |

**Homepage URL:** `https://solify-extension.vercel.app/`

**Support URL:** `https://github.com/ztxv/usd-to-sol-converter-extension/issues`

**Mature content:** no.

## Privacy practices tab

**Single purpose**

```text
Show US dollar prices on web pages in SOL, at the current market price.
```

**storage**

```text
Saves the user's settings, the sites they turned SOLify off on, and the latest SOL price. Everything stays on the device.
```

**activeTab**

```text
When the user opens the popup, SOLify reads the current tab's address so it can show the site's name and its on/off switch. If the user clicks Report a bug, it fills that name into the form.
```

**Host permissions**

```text
Prices can appear on any website, so the content script runs on http and https pages. It finds US dollar amounts in the page's text and shows them in SOL. All of this happens on the device, and no page content or address is sent anywhere. The one exception is the user's choice: Report a bug opens a GitHub form with the site's name filled in. It leaves known financial sites, checkout pages and card forms alone, and the user can turn it off for any site.

api.coinbase.com and api.kraken.com are used only to download the current SOL price. Kraken is the backup.
```

**Remote code:** No, I am not using remote code.

**Data usage:** tick **Website content** and **Web history**, nothing else. Nothing is sent to anyone, but Google's
[FAQ](https://developer.chrome.com/docs/webstore/program-policies/user-data-faq) says data handled only on the device must be disclosed too.
SOLify reads page text and addresses, and saves the names of sites it was turned off on.

Then tick all three certifications. They are true: SOLify doesn't sell or transfer data, use it for anything else, or use it for lending.

**Privacy policy URL:** `https://github.com/ztxv/usd-to-sol-converter-extension/blob/main/PRIVACY.md`

## Distribution tab

Free, public, all regions.
