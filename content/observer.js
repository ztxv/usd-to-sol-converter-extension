// Keeps a page converted: the first scan, then only what changes afterwards. No polling.
(() => {
  const scanner = globalThis.SolifyScanner;
  const {detect, marker} = globalThis.SolifyDetector;
  const converter = globalThis.SolifyConverter;
  const WATCH = {
    subtree: true, childList: true, characterData: true,
    attributes: true, attributeFilter: ['hidden', 'aria-hidden', 'contenteditable', 'inert']
  };
  const BATCH = 100; // text nodes read together before any is written
  const BUDGET = 12; // milliseconds of work before yielding to the page
  const DANGLING = /(?:\$|usd)\s*$/i;
  const LATE_AFTER = /^(?:[.,]?\d|(?:bn|[KkMBT])(?![A-Za-z]))|^\s*(?:\d{2}\s*$|\(?(?:CAD|AUD|NZD|HKD|SGD|MXN)(?![A-Za-z]))/;
  const LATE_BEFORE = /(?:(?:^|[^A-Za-z])(?:USD|US|CAD|AUD|NZD|HKD|SGD|CA|AU|NZ|HK|MX|C|A|R|NT)|\d[.,]?|\$)\s*$/;

  // root: what to convert. rate(), settings(), options() and allowed() are read when needed.
  function create({root, rate, settings, options = () => ({}), allowed = () => true}) {
    let running = false;
    let timer = null;
    let queue = new Set();
    let history = new WeakMap(); // element -> how often the same text has been converted there
    const roots = new Set();
    const changed = new Set();
    const removed = new Set();
    const edited = new Set(); // where something changed, to re-check the prices on either side
    const freed = new Set(); // converted text the page has moved or rewritten, to read once undone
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
    // The converted price, if any, whose text sits directly before or after node.
    function recordBeside(node, side) {
      // Comments, empty text and undisplayed elements take no room between the two.
      const blank = item => item && !converter.ownerOf(item) && (item.nodeType === 8 ||
        (item.nodeType === 3 ? !item.data.trim() : item.nodeType === 1 && getComputedStyle(item).display === 'none'));
      const skip = item => { while (blank(item)) item = item[side]; return item; };
      for (let current = node, level = 0; current && current !== root && level < 3; level++, current = current.parentElement) {
        let near = skip(current[side]);
        if (!near) continue;
        while (!converter.ownerOf(near) && near.firstChild) {
          near = skip(side === 'previousSibling' ? near.lastChild : near.firstChild);
          if (!near) return undefined;
        }
        return converter.ownerOf(near);
      }
      return undefined;
    }
    // Text that arrives beside a converted price can change what it was: late cents or "M" or "CAD"
    // after it, a currency name or more digits before it. Undo, and let the next scan read it whole.
    function checkBeside(node) {
      const text = node.textContent;
      const before = recordBeside(node, 'previousSibling');
      const after = recordBeside(node, 'nextSibling');
      // Something put inside a converted price changes it, whatever it says.
      if (before && (before === after || LATE_AFTER.test(text.slice(0, 12)))) changed.add(before);
      if (after && LATE_BEFORE.test(text.slice(-12))) changed.add(after);
    }
    // Text already holding a converted price can still have a "$" or a second price left in it,
    // which a change next door may complete. reopen: undo that record so it is read again.
    function reread(node, reopen) {
      if (!node || !marker.test(node.data)) return;
      const record = converter.ownerOf(node);
      if (!record) queue.add(node);
      else if (reopen && (DANGLING.test(node.data) || detect(node.data).length)) changed.add(record);
    }
    // A change can give the text beside it a new meaning: a waiting "$" gets its number, or digits
    // that ran into a price go away.
    function recheckNeighbors(nodes, reopen) {
      for (const node of nodes) {
        if (!node.isConnected) continue;
        if (node.nodeType === 3) reread(node, reopen);
        // The "$" may be a few pieces away: "$" + "1,299" + "M" + the text that changed.
        for (const side of ['previousSibling', 'nextSibling']) {
          let near = node;
          for (let hop = 0; hop < 3; hop++) {
            near = scanner.neighbor(near, side)?.node;
            if (!near || marker.test(near.data)) break;
          }
          reread(near, reopen);
        }
      }
      nodes.clear();
    }
    function ingest(list) {
      for (const {type, target, addedNodes, removedNodes, previousSibling, nextSibling} of list) {
        if (type === 'attributes') { roots.add(target); continue; }
        const owner = converter.ownerOf(target);
        if (owner) changed.add(owner);
        if (owner && type === 'characterData') freed.add(target);
        if (type === 'characterData') {
          if (owner) converter.touch(target);
          else {
            // Text that ticks many times between scans only needs to be widened once.
            if (!roots.has(target.parentNode)) roots.add(widen(target));
            checkBeside(target);
            edited.add(target);
          }
          continue;
        }
        for (const node of addedNodes) {
          if (converter.ownerOf(node)) {
            freed.add(node);
            continue;
          }
          roots.add(widen(node));
          checkBeside(node);
          edited.add(node);
        }
        for (const node of removedNodes) removed.add(node);
        if (removedNodes.length && !owner) {
          edited.add(previousSibling || nextSibling || target);
          // What the removal brought together. Beside a converted price, look at the text across the gap.
          for (const [near, across] of [[previousSibling, 'nextSibling'], [nextSibling, 'previousSibling']]) {
            if (!near || near.nodeType === 8) continue;
            const arrived = converter.ownerOf(near) ? scanner.neighbor(near, across)?.node : near;
            if (arrived) checkBeside(arrived);
          }
        }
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
      for (const record of changed) {
        for (const {node, parent} of record.parts) if (node.parentNode !== parent) freed.add(node);
        for (const parent of converter.release(record)) roots.add(parent);
      }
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
        recheckNeighbors(edited, true);
        settle();
        for (const node of freed) if (node.isConnected) checkBeside(node);
        // Without reopening others, so that records can't keep undoing each other.
        recheckNeighbors(freed, false);
        settle();
        const deadline = performance.now() + BUDGET;
        while (queue.size && performance.now() < deadline) convertBatch();
      } finally {
        // Everything recorded since takeRecords() above is SOLify's own work.
        mutations.takeRecords();
        if (queue.size || roots.size || edited.size || freed.size) schedule(queue.size ? 0 : 32);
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
      edited.clear();
      freed.clear();
      shadows.clear();
    }
    return {start, stop, rerender, get running() { return running; }};
  }
  globalThis.SolifyPage = {create};
})();
