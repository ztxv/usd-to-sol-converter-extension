#!/bin/sh
# Builds the uploads for the Chrome Web Store and Firefox Add-ons: a manifest and the files the
# extension uses, nothing else. Only the manifest differs between the two.
set -eu
cd "$(dirname "$0")/.."
version=$(node -p "require('./manifest.json').version")
chrome="$PWD/dist/solify-$version-chrome.zip"
firefox="$PWD/dist/solify-$version-firefox.zip"
mkdir -p dist
rm -f "$chrome" "$firefox"
zip -X -q "$chrome" manifest.json assets/logo.svg assets/solana.svg assets/icons/*.png background/*.js content/*.js popup/popup.* utils/*.js
cp "$chrome" "$firefox"
stage=$(mktemp -d)
trap 'rm -rf "$stage"' EXIT
node scripts/firefox-manifest.cjs > "$stage/manifest.json"
(cd "$stage" && zip -X -q "$firefox" manifest.json)
echo "$chrome"
echo "$firefox"
