# Firefox Add-ons listing

What to enter at [addons.mozilla.org](https://addons.mozilla.org/developers/), where a new add-on is submitted with **Submit a New Add-on**.
Build the upload with `sh scripts/package.sh`. It is the one ending in `-firefox.zip`.

| Question | Answer |
| --- | --- |
| Where to distribute | On this site |
| Compatible with | Firefox only. Leave Firefox for Android off, as SOLify hasn't been tested there. |
| Do you use minifiers, bundlers or other tools that generate code? | No |

**Name** comes from the manifest.

**Summary**

```text
SOLify the web. View dollar prices across the web in SOL.
```

**Description, screenshots, homepage and support URL:** the same as in [LISTING.md](LISTING.md). The promo tiles aren't used.

**Experimental:** no. **Requires payment:** no.

**License:** MIT.

**Privacy policy:** yes. Paste the text of [PRIVACY.md](../PRIVACY.md).

**Notes to reviewer**

```text
No build step and no dependencies: the package holds the source files as written, with manifest.firefox.json as its manifest.json. The same code ships for Chrome, and only the manifest differs.

To test, open any page with dollar prices, such as an online store. Prices change to SOL about a second after the page loads. Hover over one to see the original dollars.

SOLify runs on http and https pages because a price can appear on any website. Pages are read on the device and nothing about them is sent anywhere. The only requests are for the SOL price, to api.coinbase.com, or api.kraken.com if that fails. Report a bug in the popup opens a GitHub form in a new tab with the site's hostname and the versions filled in, only when the user clicks it.
```

The manifest declares that SOLify collects no data. Mozilla's setting covers data sent off the device, and SOLify sends none itself. **Report a bug** only opens a page the user asked for.
This differs from the Chrome form, which also asks about data that stays on the device.

## Later versions

Upload the new `-firefox.zip` under the same add-on. The ID in `manifest.firefox.json` must never change: Mozilla would treat a different one as a new add-on.
