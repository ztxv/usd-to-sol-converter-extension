// Keeps a page converted: the first scan, then only what changes afterwards. No polling.
(() => {
  const scanner = globalThis.SolifyScanner;
  const {detect, marker} = globalThis.SolifyDetector;
  const converter = globalThis.SolifyConverter;
  const WATCH = {
    subtree: true, childList: true, characterData: true,
    attributes: true, attributeFilter: ['hidden', 'aria-hidden', 'contenteditable']
  };
  const BATCH = 100; // text nodes read together before any is written
  const BUDGET = 12; // milliseconds of work before yielding to the page
  const ROUNDS = 5; // times the same price may be undone in quick succession before SOLify backs off
  const QUICK = 300; // milliseconds. Slower than this is a live price that happens to repeat.
  const QUIET = 500; // milliseconds
  const TRIES = 6;
  const DANGLING = /(?:\$|usd)\s*$/i;
  const JOINT = /^\s*[.,]\s*$/; // a decimal point or thousands comma in a node of its own
  const LATE_AMOUNT = /^(?:[.,]?\d|(?:bn|[KkMBT])(?![A-Za-z]))/;
  const {unitAfter, endsInUnit} = globalThis.SolifyDetector;
  const LATE_CODE = /^\s*\(?(?:CAD|AUD|NZD|HKD|SGD|MXN)(?![A-Za-z])/;
  const LATE_CURRENCY = /(?:(?:^|[^A-Za-z])(?:USD|US|CAD|AUD|NZD|HKD|SGD|CA|AU|NZ|HK|MX|C|A|R|NT)|\$)\s*$/;

  // root: what to convert. rate(), settings(), options() and allowed() are read when needed.
  function create({root, rate, settings, options = () => ({}), allowed = () => true}) {
    let running = false;
    let timer = null;
    let queue = new Set();
    let history = new WeakMap(); // element -> how often each price has been converted there
    let marked = false; // until a "$" or "USD" turns up, no change can matter to a price
    const roots = new Set();
    const changed = new Set();
    const removed = new Set();
    const edited = new Set(); // where something changed, to re-check the prices on either side
    const freed = new Set(); // converted text the page has moved or rewritten, to read once undone
    const shadows = new Set();
    let rested = 0;
    // A page that rewrites a converted price is answered before the browser draws the change, so live
    // prices don't flash in USD. At once if it can be, but not twice in a row: a script that answers back
    // would never let go. Then it is just before the next frame.
    const mutations = new MutationObserver(list => {
      const rewritten = replaces(list);
      ingest(list);
      schedule();
      if (!rewritten && !changed.size) return;
      if (performance.now() >= rested) early();
      else requestAnimationFrame(early);
    });
    function early() {
      if (timer === null) return;
      clearTimeout(timer);
      flush();
    }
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
    // The converted price right before or after node, with the two pieces of text that meet there.
    // Like the scanner, this stops at anything that isn't an inline wrapper.
    function beside(node, side) {
      let near = scanner.neighbor(node, side, true)?.node;
      let joint;
      // Cents that arrive after "." belong to the price before the point.
      if (side === 'previousSibling' && near && JOINT.test(near.data) && !converter.ownerOf(near)) {
        joint = near;
        near = scanner.neighbor(joint, side, true)?.node;
      }
      const record = near && converter.ownerOf(near);
      if (!record) return null;
      const ours = joint || scanner.edge(node, side === 'previousSibling' ? 'nextSibling' : 'previousSibling', true);
      return {record, theirs: near, ours, price: near.parentElement?.closest(scanner.MARKER)};
    }
    // Late cents, "M" or "CAD" after a price change what it was.
    function changedByNext({theirs, ours, price}) {
      if (!price || !ours) return false;
      let text = ours.data.slice(0, 12);
      if (JOINT.test(text)) text = text.trim() + (scanner.neighbor(ours, 'nextSibling')?.node.data.slice(0, 12) || '');
      const where = () => scanner.placement(theirs, ours);
      const twoDigits = /^\s*\d{2}\s*$/.test(text);
      if (LATE_CODE.test(text) || (twoDigits && scanner.raised(ours, theirs))) return where() !== 'apart';
      if (unitAfter.test(text) && !endsInUnit.test(price.dataset.originalUsd)) return where() !== 'apart';
      if (/^\s*\.\d{2}\s*$/.test(ours.data)) return !/[.A-Za-z]/.test(price.dataset.originalUsd) && where() !== 'apart';
      // A one- or three-digit superscript is a footnote marker, not more of the number.
      const footnote = !twoDigits && /^\d/.test(text) && ours.parentElement.closest('sup');
      return LATE_AMOUNT.test(text) && !footnote && where() === 'touching';
    }
    // So does a currency name before it, or more digits before "299 USD".
    function changedByPrevious({record, theirs, ours, price}) {
      if (!ours) return false;
      // Written into a split price's own element, touching the front of its emptied "$".
      const first = record.parts[0].node;
      if (first.data === '' && first.parentNode === ours.parentNode && /\S$/.test(ours.data) &&
          ours.compareDocumentPosition(first) & Node.DOCUMENT_POSITION_FOLLOWING) return true;
      if (!price) return false;
      const text = ours.data.slice(-12);
      const digits = /^\d/.test(price.dataset.originalUsd) && /\d[.,]?\s*$/.test(text);
      return (digits || LATE_CURRENCY.test(text)) && scanner.placement(ours, theirs) !== 'apart';
    }
    // Anything between the first and last piece of a price is part of it, even next to an emptied piece.
    function encloses({parts}, node) {
      const first = parts[0].node;
      const last = parts[parts.length - 1].node;
      return Boolean(node.textContent.trim()) && !node.contains(first) && !node.contains(last) &&
        Boolean(first.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING) &&
        Boolean(last.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_PRECEDING);
    }
    // Text that arrives beside a converted price: undo it, and let the next scan read it whole.
    function checkBeside(node) {
      if (!marked) return;
      const before = beside(node, 'previousSibling');
      const after = beside(node, 'nextSibling');
      // Something put inside a converted price changes it, whatever it says.
      const around = [before, after].find(found => found && encloses(found.record, node));
      if (around) changed.add(around.record);
      else if (before && after && before.record === after.record) changed.add(before.record);
      else {
        if (before && changedByNext(before)) changed.add(before.record);
        if (after && changedByPrevious(after)) changed.add(after.record);
      }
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
      for (const node of marked ? nodes : []) {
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
        if (type === 'characterData' ? converter.unchanged(target) : converter.harmless(target)) continue;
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
          // A moved element can bring converted prices with it, next to text that changes what they were.
          if (marked && node.nodeType === 1 && converter.within(node).size) {
            for (const side of ['previousSibling', 'nextSibling']) {
              const outside = scanner.neighbor(node, side)?.node;
              if (outside && !converter.ownerOf(outside)) checkBeside(outside);
            }
          }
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
    // Converted prices taken out and something put in their place.
    function replaces(list) {
      return list.length <= 50 && list.some(({removedNodes, addedNodes}) => addedNodes.length && [...removedNodes].some(node =>
        converter.ownerOf(node) || (node.nodeType === 1 && node.querySelector(scanner.MARKER))));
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
        // If the page moved or rewrote part of a price, the rest gets its text back and needs reading
        // again, and taking out the span brings its neighbours together.
        const broken = record.parts.some(part => part.rewritten) || !converter.intact(record);
        for (const {node} of broken ? record.parts : []) freed.add(node);
        for (const {node: span} of broken ? record.spans : []) {
          for (const side of ['previousSibling', 'nextSibling']) {
            const near = scanner.neighbor(span, side)?.node;
            if (near && !converter.ownerOf(near)) freed.add(near);
          }
        }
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
      marked ||= found.length > 0 || copies.length > 0;
      for (const span of copies) {
        const parent = converter.adopt(span);
        if (parent) roots.add(parent);
      }
    }
    // A site that keeps putting the same price back is fighting us. Many only do so while they load, so
    // leave that price in USD until the site has been quiet for a while, then try again. Each further
    // fight doubles the wait, and after TRIES of them the site has won.
    function contested(plan) {
      const element = plan.parts[0].node.parentElement;
      if (!element) return false;
      const key = plan.parts.map(part => part.node.data).join('');
      const now = performance.now();
      const seen = history.get(element) || new Map();
      history.set(element, seen);
      let entry = seen.get(key);
      if (!entry) seen.set(key, entry = {last: now, count: 0, tries: 0, timer: null});
      if (entry.timer === null && entry.tries <= TRIES) {
        if (now - entry.last > QUICK) entry.count = 0;
        entry.last = now;
        if (++entry.count <= ROUNDS) return false;
        entry.tries++;
      }
      if (entry.tries > TRIES) return true;
      // Still being rewritten: start the wait over.
      clearTimeout(entry.timer);
      const current = history;
      entry.timer = setTimeout(() => {
        Object.assign(entry, {last: performance.now(), count: 0, timer: null});
        if (!running || current !== history || !element.isConnected) return;
        roots.add(element);
        schedule();
      }, QUIET * 2 ** (entry.tries - 1));
      return true;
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
      const converted = [];
      for (const plan of plans) {
        if (!contested(plan) && converter.apply(plan, rate(), settings())) {
          converted.push(plan.parts[0].node);
          for (const {node} of plan.parts) if (node.parentElement) appearances.unobserve(node.parentElement);
        }
      }
      if (converted.length) converter.fitAll(converted);
    }
    function flush() {
      timer = null;
      if (!running || !allowed()) return;
      const began = performance.now();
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
        const ended = performance.now();
        rested = ended + Math.max(12, 2 * (ended - began));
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
      marked = false;
      roots.clear();
      edited.clear();
      freed.clear();
      shadows.clear();
    }
    return {start, stop, rerender, get running() { return running; }};
  }
  globalThis.SolifyPage = {create};
})();
