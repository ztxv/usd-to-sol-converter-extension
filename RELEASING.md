# Shipping an update

## When

- **Right away:** SOLify shows a wrong amount, breaks or freezes a site, or can't get the SOL price.
- **Once a month, together:** everything else, such as a site whose prices stay in dollars. No reports, no release.

## How

1. **Collect.** Go through the [open issues](https://github.com/ztxv/usd-to-sol-converter-extension/issues). For each one, save the HTML around the price and a screenshot.
2. **Fix.** Give them all to Claude Code in one session. Every fix gets a test, and the version goes up once for the whole batch.
3. **Try it.** Load the branch unpacked and check the sites from the reports.
4. **Merge to `main`.** When the tests pass, the version appears under [Releases](https://github.com/ztxv/usd-to-sol-converter-extension/releases) with both zips, and Chrome gets the same zip for review. The demo site updates itself.
5. **Upload to Firefox.** Chrome needs nothing, once [automatic uploads](#automatic-chrome-uploads) are set up.
   - Firefox: [developer hub](https://addons.mozilla.org/developers/addons) → SOLify → **Upload New Version** → the `-firefox.zip`.
   - If `PRIVACY.md` or `store/` changed, those fields have to be updated by hand in both dashboards. For Chrome, do it and press **Save draft** *before* merging.
6. **Close the issues** once the stores have the new version. Users get it automatically.

If a release turns out broken, fix it and ship a higher version: the stores don't accept the same number twice.

## Automatic Chrome uploads

[`chrome-web-store.yml`](.github/workflows/chrome-web-store.yml) compares the latest GitHub release with the store after every tested push to `main`, and once a day.

- **Only a new version is sent.** A push that doesn't raise the version changes nothing in the store.
- **Google still reviews it.** Users get it when it's approved.
- **One at a time.** While a version is in review, the next one waits and goes in at the first check after the decision.
- **In a hurry?** Cancel the review in the dashboard, then open [the workflow](https://github.com/ztxv/usd-to-sol-converter-extension/actions/workflows/chrome-web-store.yml) and press **Run workflow**.
- **If it fails,** GitHub emails you and the run says why. A rejected version needs a fix and a higher number.
- GitHub pauses the daily check after 60 days without a commit. Pushes still work, and it can be turned back on from the same page.

### Setup, once

1. In [Google Cloud](https://console.cloud.google.com/projectcreate), create a project, then enable the [Chrome Web Store API](https://console.cloud.google.com/apis/library/chromewebstore.googleapis.com) in it.
2. Under [Service Accounts](https://console.cloud.google.com/iam-admin/serviceaccounts), create one. It needs no roles. Copy its email.
3. In the [developer dashboard](https://chrome.google.com/webstore/devconsole), add that email as the service account in the **Account** section, and copy the **Publisher ID**.
4. Back in Google Cloud, open the service account → **Keys** → **Add key** → **Create new key** → **JSON**. A file downloads.
5. In the repository's [Actions secrets](https://github.com/ztxv/usd-to-sol-converter-extension/settings/secrets/actions), add `CHROME_SERVICE_ACCOUNT` with the whole contents of that file, and `CHROME_PUBLISHER_ID`.
6. Delete the file, then press **Run workflow** on [the workflow](https://github.com/ztxv/usd-to-sol-converter-extension/actions/workflows/chrome-web-store.yml) to try it.

Whoever has that key can send updates to every SOLify user. Never commit it or paste it into a chat. If it leaks, delete it on the same **Keys** page.

## Where it is

Live in the [Chrome Web Store](https://chromewebstore.google.com/detail/solify/lklehhjieaodjedbekilecnpmbdnaejn). Firefox is waiting for its first review. Once it's approved, add its link next to the Chrome one in `README.md` and `demo-site/index.html`.
