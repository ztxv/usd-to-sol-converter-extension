// Runs the real extension in stock Firefox, with the same interface the Chromium tests use.
//
// Playwright can drive Firefox's pages but has no way to load an extension or reach its background page
// and popup. Firefox's own remote debugging protocol, the one behind about:debugging, does both.
const fs = require('node:fs');
const net = require('node:net');
const path = require('node:path');
const {firefox} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const manifest = require('../scripts/firefox-manifest.cjs');

const ID = manifest.browser_specific_settings.gecko.id;
const UUID = '11111111-2222-4333-8444-555555555555'; // fixed, so the popup has a known address
const FILES = ['assets', 'background', 'content', 'popup', 'utils'];
const PATIENCE = 10_000;
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));

const freePort = () => new Promise((resolve, reject) => {
  const server = net.createServer().once('error', reject).listen(0, '127.0.0.1', () => {
    const {port} = server.address();
    server.close(() => resolve(port));
  });
});

// Messages are JSON, each preceded by its length in bytes and a colon.
async function connect(port) {
  let socket;
  for (const deadline = Date.now() + PATIENCE; !socket;) {
    socket = await new Promise(resolve => {
      const attempt = net.connect(port, '127.0.0.1', () => resolve(attempt)).once('error', () => resolve(null));
    });
    if (!socket && Date.now() > deadline) throw new Error('Firefox did not open its debugging port');
    if (!socket) await pause(50);
  }
  const listeners = new Set();
  let buffer = Buffer.alloc(0);
  socket.on('error', () => {}); // Firefox closing
  socket.on('data', data => {
    buffer = Buffer.concat([buffer, data]);
    for (;;) {
      const colon = buffer.indexOf(':');
      const end = colon + 1 + Number(buffer.subarray(0, Math.max(colon, 0)));
      if (colon < 0 || buffer.length < end) return;
      const message = JSON.parse(buffer.subarray(colon + 1, end));
      buffer = buffer.subarray(end);
      for (const listener of [...listeners]) listener(message);
    }
  });
  const next = (matches, what) => new Promise((resolve, reject) => {
    const done = (settle, value) => { clearTimeout(timer); listeners.delete(listener); settle(value); };
    const listener = message => { if (matches(message)) done(resolve, message); };
    const timer = setTimeout(() => done(reject, new Error(`Firefox did not answer: ${what}`)), PATIENCE);
    listeners.add(listener);
  });
  // An actor answers its requests in order. Messages with a type are events, not answers.
  const ask = async (to, type, extra = {}) => {
    const answer = next(message => message.from === to && !message.type, type);
    const text = JSON.stringify({to, type, ...extra});
    socket.write(`${Buffer.byteLength(text)}:${text}`);
    const reply = await answer;
    if (reply.error) throw new Error(`${type}: ${reply.message || reply.error}`);
    return reply;
  };
  await next(message => message.applicationType, 'greeting');
  return {ask, next, listen: listener => listeners.add(listener), close: () => socket.destroy()};
}

// One of the extension's own documents: its background page, or the popup.
function documentAt(debug, targets, matches, name) {
  let turn = Promise.resolve();
  async function run(fn, arg) {
    let target;
    for (const deadline = Date.now() + PATIENCE; !(target = [...targets.values()].find(matches));) {
      if (Date.now() > deadline) throw new Error(`Firefox did not open the ${name}`);
      await pause(25);
    }
    const text = `(async () => JSON.stringify([await (${fn})(${JSON.stringify(arg) ?? ''})]))()`;
    const gone = message => message.type === 'target-destroyed-form' && message.target.actor === target.actor;
    const answer = debug.next(message => message.type === 'evaluationResult' || gone(message), `running code in the ${name}`);
    answer.catch(() => {});
    try {
      await debug.ask(target.consoleActor, 'evaluateJSAsync', {text, mapped: {await: true}});
    } catch (error) {
      if (!/No such actor/.test(error.message)) throw error;
      targets.delete(target.actor); // closed a moment ago, as after an extension reload
      return run(fn, arg);
    }
    const outcome = await answer;
    if (gone(outcome)) throw new Error(`The ${name} closed`);
    if (outcome.exceptionMessage) throw new Error(outcome.exceptionMessage);
    let {result} = outcome;
    if (result?.type === 'longString') result = (await debug.ask(result.actor, 'substring', {start: 0, end: result.length})).substring;
    return JSON.parse(result)[0];
  }
  // One at a time, so that each result goes to the call that asked for it.
  const evaluate = (fn, arg) => {
    const result = turn.then(() => run(String(fn), arg));
    turn = result.catch(() => {});
    return result;
  };
  return {evaluate};
}

async function open(extension, profile) {
  const build = path.join(profile, 'solify');
  fs.mkdirSync(build);
  for (const name of FILES) fs.cpSync(path.join(extension, name), path.join(build, name), {recursive: true});
  fs.writeFileSync(path.join(build, 'manifest.json'), JSON.stringify(manifest));
  const port = await freePort();
  const context = await firefox.launchPersistentContext(path.join(profile, 'firefox'), {
    channel: 'moz-firefox', headless: true, executablePath: process.env.FIREFOX_PATH,
    args: [`--start-debugger-server=${port}`],
    firefoxUserPrefs: {
      'devtools.debugger.remote-enabled': true,
      'devtools.debugger.prompt-connection': false,
      'devtools.chrome.enabled': true,
      'extensions.webextensions.uuids': JSON.stringify({[ID]: UUID}),
      'extensions.background.idle.timeout': 600_000, // the tests keep state in the background page
      'extensions.openPopupWithoutUserGesture.enabled': true,
      'ui.popup.disable_autohide': true
    }
  });
  const debug = await connect(port);
  const {addonsActor} = await debug.ask('root', 'getRoot');
  await debug.ask(addonsActor, 'installTemporaryAddon', {addonPath: build, openDevTools: false});
  const addon = (await debug.ask('root', 'listAddons')).addons.find(({id}) => id === ID);
  if (addon.warnings.length) throw new Error(`Firefox warns about the manifest: ${addon.warnings.join('; ')}`);
  const targets = new Map();
  debug.listen(({type, target}) => {
    if (type === 'target-available-form') targets.set(target.actor, target);
    if (type === 'target-destroyed-form') targets.delete(target.actor);
  });
  const watcher = await debug.ask(addon.actor, 'getWatcher', {isServerTargetSwitchingEnabled: true});
  await debug.ask(watcher.actor, 'watchTargets', {targetType: 'frame'});
  const worker = documentAt(debug, targets, ({url}) => url.endsWith('/_generated_background_page.html'), 'background page');
  return {
    context, worker, id: UUID,
    // The real popup, opened from the toolbar button over the page being shown.
    async popup() {
      await worker.evaluate(() => chrome.action.openPopup());
      const {evaluate} = documentAt(debug, targets, ({url}) => url.endsWith('/popup/popup.html'), 'popup');
      const change = (selector, patch, event) => evaluate(({selector, patch, event}) => {
        const element = document.querySelector(selector);
        if (element.disabled) throw new Error(`${selector} is disabled`);
        Object.assign(element, patch);
        element.dispatchEvent(new Event(event, {bubbles: true}));
      }, {selector, patch, event});
      return {
        evaluate,
        selectOption: (selector, value) => change(selector, {value}, 'change'),
        locator: selector => ({
          click: async () => {
            for (const deadline = Date.now() + PATIENCE; await evaluate(selector => document.querySelector(selector).disabled, selector);) {
              if (Date.now() > deadline) throw new Error(`${selector} stayed disabled`);
              await pause(25);
            }
            return evaluate(selector => document.querySelector(selector).click(), selector);
          },
          check: () => change(selector, {checked: true}, 'change'),
          uncheck: () => change(selector, {checked: false}, 'change')
        }),
        async waitForFunction(fn) {
          for (const deadline = Date.now() + PATIENCE; !await evaluate(fn);) {
            if (Date.now() > deadline) throw new Error(`The popup never satisfied ${fn}`);
            await pause(25);
          }
        }
      };
    },
    async close() {
      debug.close();
      await context.close();
    }
  };
}
module.exports = {open};
