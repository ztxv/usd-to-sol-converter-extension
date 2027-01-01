# Shipping an update

## When

- **Right away:** SOLify shows a wrong amount, breaks or freezes a site, or can't get the SOL price.
- **Once a month, together:** everything else, such as a site whose prices stay in dollars. No reports, no release.

## How

1. **Collect.** Go through the [open issues](https://github.com/ztxv/usd-to-sol-converter-extension/issues). For each one, save the HTML around the price and a screenshot.
2. **Fix.** Give them all to Claude Code in one session. Every fix gets a test, and the version goes up once for the whole batch.
3. **Try it.** Load the branch unpacked and check the sites from the reports.
4. **Merge to `main`.** When the tests pass, the version appears under [Releases](https://github.com/ztxv/usd-to-sol-converter-extension/releases) with both zips. The demo site updates itself.
5. **Upload.**
   - Chrome: [dashboard](https://chrome.google.com/webstore/devconsole) → SOLify → **Package** → **Upload new package** → the `-chrome.zip` → **Submit for review**.
   - Firefox: [developer hub](https://addons.mozilla.org/developers/addons) → SOLify → **Upload New Version** → the `-firefox.zip`.
   - If `PRIVACY.md` or `store/` changed, update those fields too.
6. **Close the issues** once the stores have the new version. Users get it automatically.

Wait for a version to be approved before uploading the next one. If a release turns out broken, fix it and ship a higher version: the stores don't accept the same number twice.

Live in the [Chrome Web Store](https://chromewebstore.google.com/detail/solify/lklehhjieaodjedbekilecnpmbdnaejn). Firefox is waiting for its first review. Once it's approved, add its link next to the Chrome one in `README.md` and `demo-site/index.html`.
