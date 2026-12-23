(() => {
  const defaults = {
    enabled: true, displayStyle: 'logo', precisionMode: 'normal',
    showOriginalOnHover: true, disabledDomains: []
  };
  function normalize(raw = {}) {
    raw = raw && typeof raw === 'object' ? raw : {};
    const precision = raw.precisionMode === 'autistic' ? 'degen' : raw.precisionMode; // its name before 1.5.0
    return {
      enabled: typeof raw.enabled === 'boolean' ? raw.enabled : defaults.enabled,
      displayStyle: ['logo', 'clean', 'ticker'].includes(raw.displayStyle) ? raw.displayStyle : 'logo',
      precisionMode: ['meme', 'normal', 'degen'].includes(precision) ? precision : 'normal',
      showOriginalOnHover: typeof raw.showOriginalOnHover === 'boolean' ? raw.showOriginalOnHover : true,
      disabledDomains: Array.isArray(raw.disabledDomains) ? raw.disabledDomains.filter(x => typeof x === 'string') : []
    };
  }
  globalThis.SolifySettings = {defaults, normalize};
})();
