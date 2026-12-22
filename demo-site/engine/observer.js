// Keeps a page converted: the first scan, then only what changes afterwards. No polling.
(() => {
  const scanner = globalThis.SolifyScanner;
  const converter = globalThis.SolifyConverter;
  const WATCH = {
    subtree: true, childList: true, characterData: true,
    attributes: true, attributeFilter: ['hidden', 'aria-hidden', 'contenteditable', 'inert']
  };
  const BATCH = 100; // text nodes read together before any is written
  const BUDGET = 12; // milliseconds of work before yielding to the page

  // root: what to convert. rate(), settings(), options() and allowed() are read when needed.
  function create({root, rate, settings, options = () => ({}), allowed = () => true}) {
    let running = false;
    let timer = null;
    let queue = new Set();
    let history = new WeakMap(); // element -> how often the same text has been converted there
    const roots = new Set();
    const changed = new Set();
    const removed = new Set();
    const shadows = new Set();
    const mutations = new MutationObserver(list => { ingest(list); schedule(); });
    // Prices inside closed menus, tabs and dialogs are converted when they come on screen.
    const appearances = new IntersectionObserver(entries => {
      for (const entry of entries) if (entry.isIntersecting) roots.add(entry.target);
      if (roots.size) schedule();
    });

    function isSmall(element) {
      const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
      for (let texts = 0, length = 0; walker.nextNode();) {
        length += walker.currentNode.data.length;
        if (++texts > 12 || length > 60) return false;
      }
      return true;
    }
    // A change may complete a price whose other half is next to it, so look a little wider.
    function widen(node) {
      let scope = node;
      for (let level = 0; level < 2; level++) {
        const parent = scope.parentElement;
        if (!parent || parent === root || parent === document.body || !isSmall(parent)) break;
        scope = parent;
      }
      return scope;
    }
    // Digits added right after a converted price (late cents) mean that conversion was premature.
    function checkBeside(node) {
      if (!/^\s*(?:[.,]?\d|[KkMBT](?![A-Za-z]))/.test(node.textContent)) return;
      let previous = node.previousSibling;
      while (previous?.nodeType === 3 && !previous.data) previous = previous.previousSibling;
      if (previous) for (const record of converter.within(previous)) changed.add(record);
    }
    function ingest(list) {
      for (const {type, target, addedNodes, removedNodes} of list) {
        if (type === 'attributes') { roots.add(target); continue; }
        const owner = converter.ownerOf(target);
        if (owner) changed.add(owner);
        if (type === 'characterData') {
          if (owner) converter.touch(target);
          // Text that ticks many times between scans only needs to be widened once.
          else if (!roots.has(target.parentNode)) roots.add(widen(target));
          continue;
        }
        for (const node of addedNodes) {
          if (converter.ownerOf(node)) continue;
          roots.add(widen(node));
          checkBeside(node);
        }
        for (const node of removedNodes) removed.add(node);
      }
    }
    function schedule(delay = 32) {
      if (running && timer === null) timer = setTimeout(flush, delay);
    }
    // Sort out everything the page changed since last time.
    function settle() {
      for (const node of removed) {
        for (const record of converter.within(node)) if (!converter.intact(record)) changed.add(record);
        if (node.nodeType === 1 && !node.isConnected) appearances.unobserve(node);
      }
      removed.clear();
      for (const record of changed) for (const parent of converter.release(record)) roots.add(parent);
      changed.clear();
    }
    function watchShadow(shadow) {
      if (!shadows.has(shadow)) {
        shadows.add(shadow);
        mutations.observe(shadow, WATCH);
      }
      scan(shadow);
    }
    function scan(node) {
      const copies = [];
      const found = scanner.collect(node, {onShadow: watchShadow, onCopy: span => copies.push(span)});
      for (const text of found) queue.add(text);
      for (const span of copies) {
        const parent = converter.adopt(span);
        if (parent) roots.add(parent);
      }
    }
    // A site that keeps putting the same price back is fighting us. Leave that element alone.
    function contested(plan) {
      const element = plan.parts[0].node.parentElement;
      if (!element) return false;
      const key = plan.parts.map(part => part.node.data).join('');
      const now = performance.now();
      const seen = history.get(element) || new Map();
      history.set(element, seen);
      let entry = seen.get(key);
      if (!entry || now - entry.since > 10_000) seen.set(key, entry = {since: now, count: 0});
      return ++entry.count > 8;
    }
    function convertBatch() {
      const nodes = [];
      for (const node of queue) {
        queue.delete(node);
        nodes.push(node);
        if (nodes.length === BATCH) break;
      }
      // Read the whole batch before writing any of it, so the browser lays the page out once.
      const forms = new Map();
      const current = options();
      const plans = [];
      for (const node of nodes) {
        if (converter.ownerOf(node)) continue;
        const plan = scanner.plan(node, current, forms);
        if (plan?.hidden) appearances.observe(plan.hidden);
        else if (plan) plans.push(plan);
      }
      for (const plan of plans) {
        if (!contested(plan) && converter.apply(plan, rate(), settings())) {
          for (const {node} of plan.parts) if (node.parentElement) appearances.unobserve(node.parentElement);
        }
      }
    }
    function flush() {
      timer = null;
      if (!running || !allowed()) return;
      try {
        ingest(mutations.takeRecords());
        settle();
        const candidates = [...roots].filter(node => node.isConnected);
        roots.clear();
        const pending = new Set(candidates);
        for (const node of candidates) {
          let ancestor = node.parentNode;
          while (ancestor && !pending.has(ancestor)) ancestor = ancestor.parentNode;
          converter.restoreUnsafe(node);
          if (!ancestor) scan(node);
        }
        const deadline = performance.now() + BUDGET;
        while (queue.size && performance.now() < deadline) convertBatch();
      } finally {
        // Everything recorded since takeRecords() above is SOLify's own work.
        mutations.takeRecords();
        if (queue.size || roots.size) schedule(queue.size ? 0 : 32);
      }
    }
    function start() {
      if (running) return;
      running = true;
      mutations.observe(root, WATCH);
      roots.add(root);
      schedule();
    }
    // Run a change to existing conversions without mistaking it for the page's own.
    function quietly(work) {
      ingest(mutations.takeRecords());
      settle();
      work();
      mutations.takeRecords();
      schedule();
    }
    function rerender() {
      if (running) quietly(() => converter.rerender(rate(), settings()));
    }
    function stop() {
      if (!running) return;
      quietly(() => {
        converter.restore();
        // Copies the page made that haven't been scanned yet.
        for (const scope of [root, ...shadows]) for (const span of scope.querySelectorAll(scanner.MARKER)) converter.adopt(span);
      });
      running = false;
      clearTimeout(timer);
      timer = null;
      mutations.disconnect();
      appearances.disconnect();
      queue = new Set();
      history = new WeakMap();
      roots.clear();
      shadows.clear();
    }
    return {start, stop, rerender, get running() { return running; }};
  }
  globalThis.SolifyPage = {create};
})();
