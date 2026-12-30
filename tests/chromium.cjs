// Runs the real unpacked extension in Chromium.
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

async function open(extension, profile) {
  const context = await chromium.launchPersistentContext(profile, {
    channel: 'chromium', headless: true, executablePath: process.env.CHROMIUM_PATH,
    args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`]
  });
  const worker = context.serviceWorkers()[0] || await context.waitForEvent('serviceworker');
  const id = new URL(worker.url()).host;
  return {
    context, worker, id,
    // The popup in a tab of its own. Only the browser's active-tab selection is emulated.
    async popup(tab) {
      const popup = await context.newPage();
      await popup.addInitScript(tab => { chrome.tabs.query = async () => [tab]; }, tab);
      await popup.goto(`chrome-extension://${id}/popup/popup.html`);
      return popup;
    },
    close: () => context.close()
  };
}
module.exports = {open};
