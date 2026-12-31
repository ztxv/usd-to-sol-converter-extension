// The Firefox manifest: Chrome's, plus what only Firefox needs. manifest.json stays the single source,
// because Chrome reports an error in chrome://extensions for a manifest that also lists background scripts.
//   node scripts/firefox-manifest.cjs   prints it
const chrome = require('../manifest.json');

const firefox = {
  ...chrome,
  // Firefox has no extension service workers. It runs the same file as an event page.
  background: {scripts: [chrome.background.service_worker]},
  browser_specific_settings: {
    gecko: {
      // Identifies SOLify on addons.mozilla.org for good. A different ID would be a different add-on.
      id: 'solify@ztxv.github.io',
      // The first version that shows data_collection_permissions, which Mozilla requires.
      strict_min_version: '140.0',
      data_collection_permissions: {required: ['none']}
    }
  }
};
module.exports = firefox;
if (require.main === module) console.log(JSON.stringify(firefox, null, 2));
