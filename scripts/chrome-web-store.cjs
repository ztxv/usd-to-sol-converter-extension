// Sends a packaged version to the Chrome Web Store and submits it for review, if the store doesn't have it yet.
//   CHROME_SERVICE_ACCOUNT='<key file contents>' CHROME_PUBLISHER_ID=... node scripts/chrome-web-store.cjs <zip>
// Run by .github/workflows/chrome-web-store.yml. The one-time setup is in RELEASING.md.
// API: https://developer.chrome.com/docs/webstore/using-api
const fs = require('node:fs');
const crypto = require('node:crypto');
const {execFileSync} = require('node:child_process');
const ITEM = 'lklehhjieaodjedbekilecnpmbdnaejn';
const API = 'https://chromewebstore.googleapis.com';
const TOKEN = 'https://oauth2.googleapis.com/token';

const newer = (a, b) => {
  const [x, y] = [a, b].map(version => version.split('.').map(Number));
  for (let i = 0; i < 4; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
  return false;
};
const versionOf = revision => revision?.distributionChannels?.map(channel => channel.crxVersion).filter(Boolean)
  .reduce((a, b) => newer(b, a) ? b : a, '0') || '0';

async function call(what, url, options) {
  const response = await fetch(url, {...options, signal: AbortSignal.timeout(120_000)});
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(`${what} failed (${response.status}): ${body.error_description || body.error?.message || 'no details'}`);
  return body;
}

async function signIn({client_email, private_key}) {
  const now = Math.floor(Date.now() / 1000);
  const claims = {iss: client_email, scope: 'https://www.googleapis.com/auth/chromewebstore', aud: TOKEN, iat: now, exp: now + 3600};
  const unsigned = [{alg: 'RS256', typ: 'JWT'}, claims].map(part => Buffer.from(JSON.stringify(part)).toString('base64url')).join('.');
  const assertion = `${unsigned}.${crypto.sign('RSA-SHA256', Buffer.from(unsigned), private_key).toString('base64url')}`;
  const body = new URLSearchParams({grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion});
  return (await call('Signing in to Google', TOKEN, {method: 'POST', body})).access_token;
}

// Returns what happened, in words.
async function publish({zip, version, account, publisher, pause = 5000}) {
  const item = `v2/publishers/${publisher}/items/${ITEM}`;
  const headers = {Authorization: `Bearer ${await signIn(account)}`};
  const status = () => call('Reading the store status', `${API}/${item}:fetchStatus`, {headers});

  const {publishedItemRevisionStatus: live, submittedItemRevisionStatus: submitted, takenDown, warned} = await status();
  if (takenDown || warned) throw new Error('Google has flagged SOLify for a policy problem. Open the developer dashboard.');
  if (!newer(version, versionOf(live))) return `The store already has ${versionOf(live)}.`;
  if (['PENDING_REVIEW', 'STAGED'].includes(submitted?.state)) {
    return versionOf(submitted) === version ? `${version} is waiting for Google's review.`
      : `${versionOf(submitted)} is still in review. ${version} goes in after that.`;
  }
  // The store refuses a version it has seen before, so a rejected one needs a fix and a higher number.
  if (submitted?.state === 'REJECTED' && !newer(version, versionOf(submitted))) {
    throw new Error(`Google rejected ${versionOf(submitted)}. See the email or the developer dashboard, then release a higher version.`);
  }

  let {uploadState} = await call('Uploading', `${API}/upload/${item}:upload`, {method: 'POST', headers, body: zip});
  for (let tries = 0; uploadState === 'IN_PROGRESS' && tries < 60; tries++) {
    await new Promise(resolve => setTimeout(resolve, pause));
    uploadState = (await status()).lastAsyncUploadState;
  }
  if (uploadState !== 'SUCCEEDED') throw new Error(`The upload of ${version} ended as ${uploadState}.`);
  const {state} = await call(`${version} was uploaded, but submitting it`, `${API}/${item}:publish`, {method: 'POST', headers});
  if (!['PENDING_REVIEW', 'PUBLISHED'].includes(state)) throw new Error(`${version} was uploaded, but its state is ${state}. Open the developer dashboard.`);
  return state === 'PUBLISHED' ? `${version} is live.` : `${version} is submitted. It goes live when Google approves it.`;
}

async function main() {
  const {CHROME_SERVICE_ACCOUNT: key, CHROME_PUBLISHER_ID: publisher} = process.env;
  if (!key || !publisher) return 'Automatic uploads are not set up yet. See RELEASING.md.';
  let account;
  try { account = JSON.parse(key); } catch { /* reported below, without the parser's message: it quotes the key */ }
  if (!account?.client_email || !account.private_key) throw new Error('CHROME_SERVICE_ACCOUNT must be the whole JSON key file.');
  const file = process.argv[2];
  const {version} = JSON.parse(execFileSync('unzip', ['-p', file, 'manifest.json'], {encoding: 'utf8'}));
  return publish({zip: fs.readFileSync(file), version, account, publisher: publisher.trim()});
}

if (require.main === module) {
  main().then(result => console.log(`::notice title=Chrome Web Store::${result}`))
    .catch(error => { console.log(`::error title=Chrome Web Store::${error.message}`); process.exitCode = 1; });
}
module.exports = {publish, newer};
