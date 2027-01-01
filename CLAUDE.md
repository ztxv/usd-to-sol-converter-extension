# SOLify

## Version number

Every update that changes the extension itself (`manifest.json`, `background/`, `content/`, `popup/`, `utils/`, `assets/`)
raises `version` in `manifest.json` and `manifest.firefox.json` by 0.0.1, in the same commit. The owner uses it to see in `chrome://extensions`
that the new build is loaded. Go from 1.5.9 to 1.5.10, not 1.6.0, unless asked.

Give each version its own heading at the top of `CHANGELOG.md`.
Changes to only docs, tests or the demo site don't need a new version.

## Releasing

Follow [RELEASING.md](RELEASING.md). Pushing a new version to `main` publishes a GitHub release with both store zips once CI passes.
The Chrome zip is then submitted to the Chrome Web Store automatically, so a new version on `main` ships to users. The owner uploads the Firefox one.
When a release also changes `PRIVACY.md`, permissions or anything in `store/`, tell the owner which store fields to update *before* pushing to `main`.
