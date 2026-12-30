// Every change SOLify makes to a page, and the records needed to undo it.
//
// The page's own text nodes are never removed or replaced. Price characters are taken out of them and
// SOLify's span is added alongside. Frameworks keep their references, so they can still update or
// remove those nodes, and restoring is just writing the characters back.
(() => {
  const records = new Set();
  const owners = new Map(); // part, span or extra text node -> record
  const rendered = new WeakMap(); // span -> {match, text, label, logo}
  // Page stylesheets that restyle every span or image must not reshape the price.
  const important = rules => rules.map(rule => rule + '!important').join(';');
  const BOX = ['margin:0', 'padding:0', 'border:0', 'background:none', 'box-shadow:none', 'float:none', 'position:static'];
  const SPAN_STYLE = important(['display:inline', 'white-space:nowrap', 'font:inherit', 'color:inherit', ...BOX]);
  // assets/solana.svg drawn as one clipped gradient. An <img> would be a file that sites and blockers can
  // recognise and remove (Home Depot, in some browsers), and that any site could look for.
  const BAR = [[64.6, 3.8], [68.8, 1], [73.7, 0], [391.3, 0], [394.8, 1], [397, 3.7], [397.4, 7.5], [395.8, 11], [333.1, 73.9],
    [328.9, 76.6], [324, 77.6], [6.4, 77.6], [2.9, 76.6], [.7, 73.8], [.3, 70.1], [1.9, 66.6], [64.6, 3.8]];
  const bar = (top, mirrored) => BAR.map(([x, y]) => [mirrored ? 397.7 - x : x, top + y]);
  const [first, middle, last] = [bar(0), bar(116.3, true), bar(234.1)];
  const OUTLINE = [...first, ...middle, ...last, middle[0], first[0]] // back the way it came, so the bars stay apart
    .map(([x, y]) => `${(x / 3.977).toFixed(1)}% ${(y / 3.117).toFixed(1)}%`).join(',');
  const LOGO_STYLE = important([...BOX, 'display:inline-block', 'font-size:inherit', 'width:1em', 'height:.784em', 'min-width:0', 'max-width:none',
    'min-height:0', 'margin:0 .28em 0 0', 'vertical-align:baseline', 'opacity:1', 'visibility:inherit',
    'background:linear-gradient(212deg,#00ffa3 5%,#9945ff 95%)', `clip-path:polygon(${OUTLINE})`,
    'forced-color-adjust:none', 'print-color-adjust:exact']);

  function render(span, rate, settings) {
    const data = rendered.get(span);
    const label = SolifyFormatting.label(data.match, rate, settings);
    if (label === null) return false;
    span.replaceChildren();
    if (settings.displayStyle === 'logo') {
      data.logo = document.createElement('span');
      data.logo.setAttribute('aria-hidden', 'true');
      data.logo.style.cssText = LOGO_STYLE;
      span.append(data.logo);
    }
    data.label = document.createTextNode(label);
    span.append(data.label);
    const {original} = data.match;
    if (settings.showOriginalOnHover) span.title = `Original: ${original}${/usd/i.test(original) ? '' : ' USD'}`;
    else span.removeAttribute('title');
    data.text = span.textContent;
    return true;
  }
  function createSpan(match, rate, settings) {
    const span = document.createElement('span');
    span.dataset.solified = 'true';
    span.dataset.originalUsd = match.original;
    span.style.cssText = SPAN_STYLE;
    rendered.set(span, {match});
    return render(span, rate, settings) ? span : null;
  }

  // SOL amounts are often longer than the "$" ones they replace. Where a box would cut one off, make the
  // text smaller. Reads every span before resizing any.
  const SMALLEST = 0.6;
  function room(span) {
    const {left, right, width} = span.getBoundingClientRect();
    if (!width) return 1;
    const boxes = [];
    for (let box = span.parentElement; box && boxes.length < 6; box = box.parentElement) boxes.push([box, box.getBoundingClientRect()]);
    if (boxes.every(([, rect]) => rect.right >= right - 1)) return 1;
    for (const [box, rect] of boxes) {
      const {display, overflowX} = getComputedStyle(box);
      if (display !== 'inline' && display !== 'contents' && overflowX !== 'visible') {
        // Boxes that scroll show the rest anyway, and one that starts further right is another slide.
        return /auto|scroll/.test(overflowX) || rect.right >= right - 1 || rect.right <= left ? 1 : (rect.right - left) / width;
      }
      // A wider box that is itself cut off, such as a carousel slide half out of view.
      if (rect.right > right + 1) return 1;
    }
    return 1;
  }
  function fit(spans) {
    for (const span of spans) span.style.setProperty('font-size', 'inherit', 'important');
    const ratios = spans.map(room);
    spans.forEach((span, i) => {
      if (ratios[i] < 1) span.style.setProperty('font-size', `${Math.max(SMALLEST, Math.floor(ratios[i] * 100) / 100)}em`, 'important');
    });
  }
  const spansOf = nodes => [...new Set(nodes.map(node => owners.get(node)).filter(Boolean))].flatMap(record => record.spans.map(({node}) => node));

  // Does the span still say what SOLify wrote? Other scripts may take the logo out, wrap it, or put
  // something of their own beside it. None of that changes the price.
  function speaks(span) {
    const {text, label} = rendered.get(span);
    return span.textContent === text || (span.contains(label) && label.data === text);
  }

  // For a price spread over several nodes: each element between a part and their common ancestor,
  // with where it sat. A page that moves one of these has taken the price apart.
  function wrappers(nodes) {
    const links = [];
    if (nodes.length < 2) return links;
    for (const node of nodes) {
      for (let element = node.parentNode; element && !nodes.every(other => element.contains(other)); element = element.parentNode) {
        links.push([element, element.parentNode]);
      }
    }
    return links;
  }

  // plan.parts: [{node, ranges: [{start, end, match?}]}], ranges in order and not overlapping.
  function apply(plan, rate, settings) {
    if (plan.parts.some(({node}) => !node.parentNode || owners.has(node))) return false;
    // Build everything before touching the page.
    const changes = [];
    for (const {node, ranges} of plan.parts) {
      const original = node.data;
      const added = [];
      for (let i = 0; i < ranges.length; i++) {
        if (ranges[i].match) {
          const span = createSpan(ranges[i].match, rate, settings);
          if (!span) return false;
          added.push(span);
        }
        const between = original.slice(ranges[i].end, ranges[i + 1]?.start ?? original.length);
        if (between) added.push(document.createTextNode(between));
      }
      changes.push({node, original, kept: original.slice(0, ranges[0].start), added});
    }
    const record = {parts: [], spans: [], extras: [], links: wrappers(changes.map(({node}) => node))};
    for (const {node, original, kept, added} of changes) {
      const parent = node.parentNode;
      node.data = kept;
      node.after(...added);
      record.parts.push({node, parent, original, kept, added, rewritten: false});
      owners.set(node, record);
      for (const child of added) {
        if (child.nodeType === 1) record.spans.push({node: child, parent});
        else record.extras.push({node: child, parent, data: child.data});
        owners.set(child, record);
      }
    }
    // The later pieces of a price must also stay where they are next to the earlier ones.
    for (const part of record.parts.slice(1)) part.follows = part.node.previousSibling;
    records.add(record);
    return true;
  }

  // The record that a node belongs to: one of its own text nodes, or anything inside one of its spans.
  const ownerOf = node => owners.get(node) ||
    (node.parentNode && records.size ? owners.get(node.parentNode) : undefined);
  // The page wrote to a text node SOLify had trimmed. Its new value wins.
  function touch(node) {
    const part = owners.get(node)?.parts.find(item => item.node === node);
    if (part) part.rewritten = true;
  }
  // Some scripts save text back exactly as they found it, SOLify's included. That changes nothing.
  // Only for text SOLify added: the same value in one of the page's own nodes is the page's new text.
  function unchanged(node) {
    const record = ownerOf(node);
    if (!record) return false;
    const added = record.extras.find(extra => extra.node === node);
    if (added) return node.data === added.data;
    const span = node.parentNode;
    return record.spans.some(item => item.node === span) && speaks(span);
  }
  // A change inside one of our spans that leaves its price as it was.
  function harmless(target) {
    const span = target.nodeType === 1 && target.closest(SolifyScanner.MARKER);
    return Boolean(span) && owners.has(span) && speaks(span);
  }
  // Every record that has a node inside this subtree.
  function within(root) {
    const found = new Set();
    if (!records.size) return found;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
    for (let node = root; node; node = walker.nextNode()) {
      const record = owners.get(node);
      if (record) found.add(record);
    }
    return found;
  }
  const inPlace = ({node, parent}) => node.parentNode === parent && node.isConnected;
  // Also still in one run: a page that reorders its own text nodes would leave our span behind.
  const together = ({node, added}) => added.every((child, i) => child.previousSibling === (i ? added[i - 1] : node));
  const intact = record => record.parts.every((part, i) => inPlace(part) && together(part) &&
      (!i || part.node.previousSibling === part.follows)) &&
    record.spans.every(inPlace) && record.extras.every(inPlace) &&
    record.links.every(([element, parent]) => element.parentNode === parent);

  // Puts one record's original text back and returns the parents worth scanning again.
  // Anything the page has since rewritten is left as the page wrote it.
  function release(record) {
    if (!records.delete(record)) return [];
    // A site that wrote into our span has supplied its own replacement for that price.
    const replaced = record.spans.some(({node}) => !speaks(node));
    for (const {node: span} of record.spans) {
      owners.delete(span);
      const data = rendered.get(span);
      if (!speaks(span)) {
        data.logo?.remove();
        span.replaceWith(...span.childNodes);
      } else if (replaced) span.replaceWith(data.match.original);
      else span.remove();
    }
    for (const {node, data} of record.extras) {
      owners.delete(node);
      if (!replaced && node.data === data) node.remove();
    }
    for (const part of record.parts) {
      owners.delete(part.node);
      if (!replaced && !part.rewritten && part.node.data === part.kept) part.node.data = part.original;
    }
    // Where the text was, and where the page has moved it to.
    return record.parts.flatMap(({node, parent}) => node.parentNode && node.parentNode !== parent ? [parent, node.parentNode] : [parent]);
  }
  function restore() {
    for (const record of records) release(record);
  }
  function rerender(rate, settings) {
    const shown = [];
    for (const record of records) {
      for (const {node} of record.spans) {
        if (speaks(node) && render(node, rate, settings)) shown.push(node);
      }
    }
    fit(shown);
  }
  // Undo conversions that have since become off limits, for example because a region turned editable.
  function restoreUnsafe(root) {
    if (root.nodeType === 3) root = root.parentElement; // a button's label may have changed
    if (!records.size || root?.nodeType !== 1) return;
    for (const span of (root.closest('form') || root.closest('button') || root).querySelectorAll(SolifyScanner.MARKER)) {
      const record = owners.get(span);
      if (record && record.parts.some(part => SolifyScanner.blocked(part.node))) release(record);
    }
  }
  // Scripts that clone or re-serialize markup (carousels do) copy our spans without their records.
  // The copy remembers its original text, so put that back and let it be scanned like any other.
  function adopt(span) {
    if (owners.has(span)) return null;
    const original = span.dataset.originalUsd || '';
    const [match] = SolifyDetector.detect(original);
    const parent = span.parentNode;
    if (!parent || match?.original !== original) return null;
    span.replaceWith(original);
    return parent;
  }

  const fitAll = nodes => fit(spansOf(nodes));
  globalThis.SolifyConverter = {apply, fitAll, ownerOf, touch, unchanged, harmless, within, intact, release, restore, rerender, restoreUnsafe, adopt};
})();
