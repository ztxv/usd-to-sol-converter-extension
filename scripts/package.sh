#!/bin/sh
# Builds the Chrome Web Store upload: the manifest and the files the extension uses, nothing else.
set -eu
cd "$(dirname "$0")/.."
version=$(node -p "require('./manifest.json').version")
out="dist/solify-$version.zip"
mkdir -p dist
rm -f "$out"
zip -X -q "$out" manifest.json assets/logo.svg assets/solana.svg assets/icons/*.png background/*.js content/*.js popup/popup.* utils/*.js
echo "$out"
