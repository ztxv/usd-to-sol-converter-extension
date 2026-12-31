# SOLify

## Version number

Every update that changes the extension itself (`manifest.json`, `background/`, `content/`, `popup/`, `utils/`, `assets/`)
raises `version` in `manifest.json` and `manifest.firefox.json` by 0.0.1, in the same commit. The owner uses it to see in `chrome://extensions`
that the new build is loaded. Go from 1.5.9 to 1.5.10, not 1.6.0, unless asked.

Give each version its own heading at the top of `CHANGELOG.md`.
Changes to only docs, tests or the demo site don't need a new version.
