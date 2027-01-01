// The Chrome Web Store uploader, against a stand-in for Google's servers.
const {test} = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const {publish, newer} = require('../scripts/chrome-web-store.cjs');
const {privateKey, publicKey} = crypto.generateKeyPairSync('rsa', {modulusLength: 2048});
const account = {client_email: 'robot@example.com', private_key: privateKey.export({type: 'pkcs8', format: 'pem'})};
const revision = (state, crxVersion) => ({state, distributionChannels: [{deployPercentage: 100, crxVersion}]});

async function run(t, {version = '1.6.1', live = '1.6.0', submitted, upload = {uploadState: 'SUCCEEDED'}, publishes = {state: 'PENDING_REVIEW'}, refuse, ...status} = {}) {
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (url, {method = 'GET', headers, body}) => {
    const {origin, pathname} = new URL(url);
    if (origin === 'https://oauth2.googleapis.com') {
      const [head, claims, signature] = body.get('assertion').split('.');
      assert.ok(crypto.verify('RSA-SHA256', Buffer.from(`${head}.${claims}`), publicKey, Buffer.from(signature, 'base64url')));
      return Response.json({access_token: 'token'});
    }
    assert.equal(origin, 'https://chromewebstore.googleapis.com');
    assert.equal(headers.Authorization, 'Bearer token');
    const action = pathname.split(':')[1];
    calls.push(action);
    if (action === refuse) return Response.json({error: {message: 'Not allowed'}}, {status: 403});
    if (action === 'fetchStatus') {
      assert.equal(method, 'GET');
      return Response.json({publishedItemRevisionStatus: revision('PUBLISHED', live), submittedItemRevisionStatus: submitted,
        lastAsyncUploadState: calls.includes('upload') ? 'SUCCEEDED' : undefined, ...status});
    }
    assert.equal(method, 'POST');
    const item = 'v2/publishers/me/items/lklehhjieaodjedbekilecnpmbdnaejn';
    assert.equal(pathname, action === 'upload' ? `/upload/${item}:upload` : `/${item}:publish`);
    if (action === 'upload') assert.equal(String(body), 'zip');
    return Response.json(action === 'upload' ? upload : publishes);
  });
  const result = await publish({zip: Buffer.from('zip'), version, account, publisher: 'me', pause: 1}).catch(error => error);
  return {calls: calls.join(' '), result: result.message || result, failed: result instanceof Error};
}

test('versions compare as numbers', () => {
  assert.ok(newer('1.5.10', '1.5.9') && newer('1.6', '1.5.10') && newer('1.6.1', '1.6'));
  assert.ok(!newer('1.6.0', '1.6.0') && !newer('1.6', '1.6.0') && !newer('1.5.9', '1.5.10'));
});
test('a new version is uploaded and submitted', async t => {
  const {calls, result} = await run(t);
  assert.equal(calls, 'fetchStatus upload publish');
  assert.match(result, /1\.6\.1 is submitted/);
});
test('a slow upload is waited for', async t => {
  assert.equal((await run(t, {upload: {uploadState: 'IN_PROGRESS'}})).calls, 'fetchStatus upload fetchStatus publish');
});
test('nothing is sent when the store is up to date, or ahead', async t => {
  for (const live of ['1.6.1', '1.7.0']) assert.equal((await run(t, {live})).calls, 'fetchStatus');
});
test('a review in progress is left alone', async t => {
  const same = await run(t, {submitted: revision('PENDING_REVIEW', '1.6.1')});
  assert.equal(same.calls, 'fetchStatus');
  assert.match(same.result, /1\.6\.1 is waiting/);
  const older = await run(t, {live: '1.5.7', submitted: revision('PENDING_REVIEW', '1.6.0')});
  assert.equal(older.calls, 'fetchStatus');
  assert.match(older.result, /1\.6\.0 is still in review\. 1\.6\.1 goes in after/);
});
test('a rejected version is not sent again, but the next one is', async t => {
  const same = await run(t, {submitted: revision('REJECTED', '1.6.1')});
  assert.ok(same.failed);
  assert.equal(same.calls, 'fetchStatus');
  assert.equal((await run(t, {version: '1.6.2', submitted: revision('REJECTED', '1.6.1')})).calls, 'fetchStatus upload publish');
});
test('problems are reported, and a failed upload is never submitted', async t => {
  for (const [options, calls, message] of [
    [{takenDown: true}, 'fetchStatus', /flagged/],
    [{refuse: 'fetchStatus'}, 'fetchStatus', /403.*Not allowed/],
    [{upload: {uploadState: 'FAILED'}}, 'fetchStatus upload', /FAILED/],
    [{refuse: 'publish'}, 'fetchStatus upload publish', /was uploaded, but submitting it failed/]
  ]) {
    const outcome = await run(t, options);
    assert.ok(outcome.failed);
    assert.equal(outcome.calls, calls);
    assert.match(outcome.result, message);
  }
});
