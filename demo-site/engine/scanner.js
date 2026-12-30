// Decides what on the page is a price. This file reads the DOM and never writes it.
(() => {
  const {detect, marker, unitAfter, endsInUnit, nameBefore} = globalThis.SolifyDetector;
  const MARKER = '[data-solified="true"]';
  const XHTML = 'http://www.w3.org/1999/xhtml';
  // Never converted: form controls, anything editable, code, math, and hidden content.
  const UNSAFE = 'script,style,noscript,template,textarea,input,select,option,code,pre,kbd,samp,' +
    'svg,math,canvas,iframe,object,embed,title,head,[role="textbox"],[role="spinbutton"],' +
    // Not [inert]: that only switches off interaction, and the text behind a dialog stays on screen.
    '[contenteditable]:not([contenteditable="false"]),[hidden],.a-price > .a-offscreen,' +
    // A price widget that contains controls is left alone as a whole.
    '.a-price > [aria-hidden]:has(input,select,textarea,button),' +
    // Code viewers and math renderers that don't use <code>, <pre> or <math>.
    '[role="code"],.blob-code,.react-code-text,.react-code-lines,.CodeMirror,.cm-editor,.monaco-editor,' +
    '.ace_editor,.xterm,.katex,.MathJax,mjx-container';
  const CARD_FIELDS = '[autocomplete*="cc-"]';
  const SKIPPED = new Set(['head', 'script', 'style', 'noscript', 'template', 'textarea', 'svg', 'math', 'iframe']);
  // Inline wrappers that sites use to style the parts of a single price.
  const PASSIVE = new Set(['span', 'sup', 'sub', 'b', 'strong', 'i', 'em', 'small', 'bdi', 'bdo', 'font', 'data',
    'mark', 'ins', 'u', 'abbr', 's', 'del', 'strike', 'div']);
  const LIMIT = {levels: 4, texts: 24, elements: 16, length: 200};
  const CENTS_CLASS = /(?<![a-z])cents?(?![a-z])|Cents?(?![a-z])|[Ff]raction|[Dd]ecimal|[Mm]antissa/;
  const range = document.createRange();

  const elementOf = node => node.nodeType === 1 ? node : node.parentElement || node.parentNode?.host || null;

  // A button that spends, commits or picks an amount keeps the site's own wording. One that only shows
  // a price, such as a clickable room card or a price that opens its breakdown, is read like other text.
  const ACTION = '(?:pay|buy|purchase|order|check ?out|donate|give|tip|subscribe|upgrade|bid|offer|send|transfer|' +
    'deposit|withdraw|sell|trade|swap|invest|bet|add|confirm|submit|place|book|reserve|rent|continue|redeem|unlock|get)(?![a-z])';
  const ACTION_FIRST = new RegExp(String.raw`^\W*${ACTION}`, 'i');
  const ACTION_ANYWHERE = new RegExp(`(?<![a-z])${ACTION}`, 'i');
  const CHOICE = '[aria-pressed],[aria-checked],[aria-selected],[role="radio"],[role="option"],[role="switch"],[role^="menuitem"]';
  const SHORT_LABEL = 40; // past this it is a card, where such a word may just be part of a description
  function acts(button) {
    if ((button.form && button.type === 'submit') || button.matches(CHOICE)) return true;
    const walker = document.createTreeWalker(button, NodeFilter.SHOW_TEXT);
    let label = '';
    while (walker.nextNode()) label += walker.currentNode.data + ' ';
    return [label, button.getAttribute('aria-label') || ''].some(words => {
      words = words.replace(/\s+/g, ' ').trim();
      return (words.length > SHORT_LABEL ? ACTION_FIRST : ACTION_ANYWHERE).test(words);
    });
  }

  // Structural reasons to stay out, checked through any open shadow roots.
  // seen: a Map that remembers the answer for each form and button while a batch is read.
  function blocked(node, seen) {
    const check = (element, test) => {
      let answer = seen?.get(element);
      if (answer === undefined) {
        answer = test(element);
        seen?.set(element, answer);
      }
      return answer;
    };
    let element = elementOf(node);
    if (!element || element.namespaceURI !== XHTML) return true;
    for (; element; element = element.getRootNode().host) {
      if (element.isContentEditable || element.closest(UNSAFE) || element.closest(MARKER)) return true;
      // A form that asks for a card number is a payment form.
      const form = element.closest('form');
      if (form && check(form, () => Boolean(form.querySelector(CARD_FIELDS)))) return true;
      const button = element.closest('button');
      if (button && check(button, acts)) return true;
    }
    return false;
  }

  // Visually hidden, but still read aloud (the usual "sr-only" techniques).
  function clipped(element) {
    const style = getComputedStyle(element);
    if (style.position !== 'absolute' && style.position !== 'fixed') return false;
    if (style.clipPath === 'inset(50%)' || /^rect\((0px|1px), \1, \1, \1\)$/.test(style.clip)) return true;
    const rect = element.getBoundingClientRect();
    return (rect.width > 0 && rect.width <= 1.5 && rect.height <= 1.5) || rect.right <= -500;
  }
  // Transparent but still read aloud: how Amazon hides the full copy of a truncated label.
  // Only text that has a drawn copy counts, since other transparent text may be about to fade in.
  function seeThrough(element) {
    if (element.getAttribute('aria-hidden') === 'true') return false;
    const style = getComputedStyle(element);
    return (style.position === 'absolute' || style.position === 'fixed') && style.opacity === '0';
  }
  const silentCopy = element => clipped(element) || (seeThrough(element) && hasStyledTwin(element));
  const siblings = element => {
    const parent = element.parentElement;
    return parent && parent.childElementCount <= 12 ? [...parent.children].filter(other => other !== element) : [];
  };
  // The numbers a person would read in element, with converted prices counted as their original USD.
  // Points and commas are dropped, so "$14" + superscript "97" equals "$14.97".
  function amounts(element) {
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, node =>
      node.parentElement?.closest(MARKER) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT);
    let text = '';
    while (walker.nextNode()) {
      const node = walker.currentNode;
      if (node.nodeType === 3) text += node.data;
      else if (node.matches(MARKER)) text += node.dataset.originalUsd;
    }
    return text.replace(/(?<=\d)[.,](?=\d)/g, '').match(/\d+/g) || [];
  }
  // Does the spoken text say every number the drawn text shows?
  function covers(spoken, drawn) {
    const shown = amounts(drawn);
    if (!shown.length) return false;
    const said = new Set(amounts(spoken));
    return shown.every(number => said.has(number));
  }
  // Stores often pair a styled copy of a price (aria-hidden) with a spoken copy (visually hidden).
  // The two are usually siblings. Airbnb wraps the drawn half a few levels deeper, and there the
  // numbers must agree too, since a neighbour further out may belong to something else.
  // aria-hidden by itself says nothing about what is on screen, so it never keeps a price in USD.
  const WRAPPERS = 3;
  function hasStyledTwin(element) {
    const nearby = siblings(element);
    if (nearby.some(other => other.getAttribute('aria-hidden') === 'true' && /\d/.test(other.textContent))) return true;
    return nearby.some(other => [...other.querySelectorAll('[aria-hidden="true"]')].some(drawn => {
      let wrapper = drawn.parentElement;
      for (let level = 1; level < WRAPPERS && wrapper !== other; level++) wrapper = wrapper.parentElement;
      return wrapper === other && covers(element, drawn);
    }));
  }
  // 'visible', 'hidden' (not on screen), or 'spoken' (the screen-reader half of a pair, left in USD).
  function presentation(node) {
    let element = elementOf(node);
    while (element.parentElement && getComputedStyle(element).display === 'contents') element = element.parentElement;
    // Invisible text that already has its place on the page is converted, ready for when it is revealed:
    // nothing reports a change of visibility made by a stylesheet.
    if (element.getClientRects().length === 0) return 'hidden';
    for (let level = 0; element && level < 3; level++, element = element.parentElement) {
      if (clipped(element)) return hasStyledTwin(element) ? 'spoken' : 'visible';
      if (seeThrough(element) && hasStyledTwin(element)) return 'spoken';
    }
    return 'visible';
  }

  // The first non-blank text inside node, coming from one side. false means "stop looking", null means
  // "nothing here". into: also look inside SOLify's own spans. gap.spaced: blank text was passed over.
  function edge(node, side, into, gap) {
    if (node.nodeType === 3) {
      if (node.data.trim()) return node;
      if (node.data && gap) gap.spaced = true;
      return null;
    }
    if (node.nodeType !== 1) return null;
    if (!PASSIVE.has(node.localName) || (!into && node.matches(MARKER))) return false;
    const {display} = getComputedStyle(node);
    if (display === 'none' || silentCopy(node)) return null;
    for (let child = side === 'nextSibling' ? node.firstChild : node.lastChild; child; child = child[side]) {
      const found = edge(child, side, into, gap);
      if (found !== null) return found;
    }
    return null;
  }
  // The nearest non-blank text before or after node, looking through inline wrappers.
  function neighbor(node, side, into) {
    const gap = {spaced: false};
    let current = node;
    for (let level = 0; level < 3; level++) {
      for (let sibling = current[side]; sibling; sibling = sibling[side]) {
        const found = edge(sibling, side, into, gap);
        if (found === false) return null;
        if (!found) continue;
        return {node: found, spaced: gap.spaced || (side === 'nextSibling' ? /^\s/ : /\s$/).test(found.data)};
      }
      current = current.parentElement;
      if (!current || !PASSIVE.has(current.localName)) return null;
    }
    return null;
  }

  function inkRects(node) {
    const start = node.data.search(/\S/);
    if (start < 0) return [];
    range.setStart(node, start);
    range.setEnd(node, node.data.trimEnd().length);
    return range.getClientRects();
  }
  // How two pieces of text sit on screen: 'touching', 'spaced' or 'apart'.
  function placement(first, second) {
    const before = inkRects(first);
    const after = inkRects(second);
    if (!before.length || !after.length) return 'apart';
    const a = before[before.length - 1];
    const b = after[0];
    const size = Math.max(a.height, b.height);
    // They must share a line. Text stacked in neighbouring lines barely touches.
    if (Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) < Math.min(a.height, b.height) * 0.25) return 'apart';
    // The larger of the two directions, so right-to-left pages work too.
    const gap = Math.max(b.left - a.right, a.left - b.right);
    return gap > size * 0.9 ? 'apart' : gap > size * 0.2 ? 'spaced' : 'touching';
  }
  // Is this text styled as the cents of the whole number next to it?
  function raised(node, whole) {
    for (let element = node.parentElement; element && !element.contains(whole); element = element.parentElement) {
      if (element.localName === 'sup' || CENTS_CLASS.test(element.getAttribute('class') || '') ||
        /^(?:super|top|text-top)$/.test(getComputedStyle(element).verticalAlign)) return true;
    }
    // Raised with flexbox or positioning instead: clearly smaller, and lifted off the baseline.
    const small = parseFloat(getComputedStyle(elementOf(node)).fontSize) < parseFloat(getComputedStyle(elementOf(whole)).fontSize) * 0.8;
    const [a] = inkRects(whole);
    const [b] = inkRects(node);
    return Boolean(small && a && b && a.bottom - b.bottom > a.height * 0.15);
  }

  const lowered = node => Boolean(node.parentElement.closest('sub')) ||
    getComputedStyle(node.parentElement).verticalAlign === 'sub';

  const JOINT = /^\s*[.,]\s*$/;
  // ".99" in a node of its own can only be the cents of the number before it, even after a blank.
  const CENTS = /^\s*\.\d{2}\s*$/;
  // Is the amount at offset in this node labelled as another country's dollars by the text before it?
  // Wherever that sits on screen: a label is often at the far end of its row.
  const labelled = (node, offset, original) => original.startsWith('$') && !/usd$/i.test(original) &&
    !node.data.slice(0, offset).trim() && nameBefore.test(neighbor(node, 'previousSibling')?.node.data || '');
  // Does the text next door change what this match says? ".99" or "M" after it, "CA" before it.
  function continues(node, side, match) {
    const next = neighbor(node, side);
    if (!next) return false;
    const text = next.node.data;
    const dollar = match.original.startsWith('$');
    if (side === 'previousSibling') {
      // Digits before "299 USD" may be the rest of the number. Before "US$299" they can't be.
      const pattern = dollar ? /(?:^|[^A-Za-z])(?:CAD|AUD|NZD|HKD|SGD|CA|AU|NZ|HK|MX|C|A|R|NT)\s*$/
        : /^\d/.test(match.original) ? /\d[.,]?\s*$/ : null;
      if (dollar && !/usd$/i.test(match.original) && nameBefore.test(text)) return true;
      if (!pattern?.test(text) || placement(next.node, node) === 'apart') return false;
      // Digits that already end a price of their own are spoken for, except before a thousands group.
      return dollar || /^\d{3}(?!\d)/.test(match.original) || detect(text).at(-1)?.end !== text.trimEnd().length;
    }
    if (dollar && /^\s*\(?(?:CAD|AUD|NZD|HKD|SGD|MXN)(?![A-Za-z])/.test(text)) return placement(node, next.node) !== 'apart';
    // "." or "," in a node of its own counts only with cents or a full thousands group behind it.
    if (JOINT.test(text)) {
      const after = !next.spaced && neighbor(next.node, 'nextSibling');
      const group = text.trim() === '.' ? /^\d{2}(?!\d)/ : /^\d{3}(?!\d)/;
      return Boolean(after) && !after.spaced && group.test(after.node.data) &&
        placement(node, next.node) === 'touching' && placement(next.node, after.node) === 'touching';
    }
    // "$2" followed by " billion" from another element or text node.
    if (unitAfter.test(text) && !endsInUnit.test(match.original)) return placement(node, next.node) !== 'apart';
    const twoDigits = /^\s*\d{2}\s*$/.test(text);
    if (twoDigits && raised(next.node, node)) return placement(node, next.node) !== 'apart';
    if (CENTS.test(text) && !/[.A-Za-z]/.test(match.original)) return placement(node, next.node) !== 'apart';
    if (next.spaced || !/^(?:[.,]?\d|[-–]\d|(?:bn|[KkMBT])(?![A-Za-z]))/.test(text)) return false;
    // A one- or three-digit superscript is a footnote marker.
    if (/^\d/.test(text) && !twoDigits && next.node.parentElement?.closest('sup')) return false;
    return placement(node, next.node) === 'touching';
  }

  // Text nodes of a small inline group, in order. null when it's too big to be one price.
  // visibility: that of the price itself. Text that differs from it isn't shown together with it.
  function flatten(container, visibility) {
    const pieces = [];
    let texts = 0, elements = 0, length = 0;
    const visit = (parent, struck) => {
      for (const child of parent.childNodes) {
        if (child.nodeType === 3) {
          if (!child.data) continue;
          if (++texts > LIMIT.texts || (length += child.data.length) > LIMIT.length) return false;
          let ghost = false;
          if (child.parentElement && getComputedStyle(child.parentElement).visibility !== visibility) {
            // Amazon keeps a real but invisible decimal point between dollars and cents.
            if (!/^\s*[.,]\s*$/.test(child.data)) continue;
            ghost = true;
          }
          pieces.push({node: child, struck, ghost});
        } else if (child.nodeType === 1) {
          const style = getComputedStyle(child);
          if (style.display === 'none' || silentCopy(child)) continue;
          // Links, images, line breaks and controls end a price.
          if (!PASSIVE.has(child.localName) || child.matches(`${UNSAFE},${MARKER}`)) {
            // Remember a converted price that didn't include its currency code.
            pieces.push({wall: true, priced: child.matches(MARKER) && !/usd/i.test(child.dataset.originalUsd)});
            continue;
          }
          if (++elements > LIMIT.elements) return false;
          if (!visit(child, struck || style.textDecorationLine.includes('line-through'))) return false;
        }
      }
      return true;
    };
    return visit(container, false) ? pieces : null;
  }

  // "USD" straight after a converted price is that price's currency, not the start of the next one.
  function claimed(pieces, {piece, offset}) {
    if (piece.node.data.slice(0, offset).trim()) return false;
    let index = piece.index - 1;
    while (index >= 0 && pieces[index].node && !pieces[index].node.data.trim()) index--;
    return Boolean(pieces[index]?.priced);
  }

  // Joins the pieces into the string a person would read, remembering where each character came from.
  function compose(pieces) {
    let text = '';
    const map = [];
    const add = (chars, piece = null, from = 0) => {
      for (let i = 0; i < chars.length; i++) map.push(piece ? {piece, offset: from + i} : null);
      text += chars;
    };
    let previous = null;
    pieces.forEach((piece, index) => {
      if (piece.wall) { add('\u0001'); previous = null; return; }
      piece.index = index;
      const {data} = piece.node;
      if (!data.trim() || piece.ghost) { add(data, piece); return; }
      if (previous) {
        const before = text.trimEnd();
        const spaced = before.length < text.length || /^\s/.test(data);
        const where = placement(previous.node, piece.node);
        const digits = /\d$/.test(before) && /^\s*\d/.test(data);
        // "$0.0" + subscript 5 + "3065" is how crypto sites write $0.000003065. Say so to the detector.
        if (where !== 'apart' && /\$\s*0\.0$/.test(before) && /^\s*\d{1,2}\s*$/.test(data) && lowered(piece.node)) {
          const from = data.search(/\S/);
          add(data.trim().replace(/\d/g, digit => String.fromCharCode(0x2080 + Number(digit))), piece, from);
          previous = piece;
          return;
        }
        if (where === 'apart' || previous.struck !== piece.struck) add('\u0001');
        else if (digits && /^\s*\d{2}\s*$/.test(data) && !/\.\d*$/.test(before) && raised(piece.node, previous.node)) {
          // Superscript cents: "$19" + "99" reads as $19.99.
          while (/\s$/.test(text)) { text = text.slice(0, -1); map.pop(); }
          add('.');
          const from = data.search(/\S/);
          add(data.slice(from), piece, from);
          previous = piece;
          return;
        } else if (CENTS.test(data) && /\$\s*[\d,]*\d$/.test(before)) {
          while (/\s$/.test(text)) { text = text.slice(0, -1); map.pop(); }
          const from = data.search(/\S/);
          add(data.slice(from), piece, from);
          previous = piece;
          return;
        } else if (!spaced && where === 'spaced') add(' ');
        // A word in an element of its own before the "$", as in "Now" + "$" + "199". Shorter ones may be "CA$".
        else if (!spaced && /[A-Za-z]{3}$/.test(before) && /^\$/.test(data)) add(' ');
        // Two runs of digits with no visible reason to join them: "_" makes the detector refuse.
        else if (!spaced && digits) add('_');
        else if (!spaced && ((/[A-Za-z]$/.test(before) && /^\d/.test(data)) || (/\d$/.test(before) && /^usd/i.test(data)))) add(' ');
      }
      add(data, piece);
      previous = piece;
    });
    return {text, map};
  }

  // A cheap look before any styles are read: 'big' (stop climbing), 'digits' or 'none'.
  function peek(container) {
    const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
    let digits = false;
    for (let texts = 0, length = 0; walker.nextNode();) {
      const {data} = walker.currentNode;
      length += data.length;
      // Looser than flatten()'s limits, which don't count undisplayed text.
      if (++texts > LIMIT.texts * 2 || length > LIMIT.length * 2) return 'big';
      digits ||= /\d/.test(data);
    }
    return digits ? 'digits' : 'none';
  }

  // A price spread over several text nodes, found by looking outward from the node with the currency marker.
  function composite(node, options, forms) {
    let container = node.parentNode;
    for (let level = 0; container && level < LIMIT.levels && container !== document.documentElement; level++) {
      const current = container;
      // Climb out of inline wrappers only: a paragraph or list item is as far as one price reaches.
      container = PASSIVE.has(current.localName) ? current.parentNode : null;
      const seen = peek(current);
      if (seen === 'big') break;
      if (seen === 'none') continue;
      const pieces = flatten(current, getComputedStyle(elementOf(node)).visibility);
      if (!pieces) break;
      const origin = pieces.findIndex(piece => piece.node === node);
      if (origin < 0) continue;
      const {text, map} = compose(pieces);
      for (const match of detect(text, options)) {
        let first = match.start, last = match.end - 1;
        while (!map[first]) first++;
        while (!map[last]) last--;
        const from = map[first], to = map[last];
        if (from.piece === to.piece || origin < from.piece.index || origin > to.piece.index) continue;
        if (/^usd/i.test(match.original) && claimed(pieces, from)) continue;
        if (labelled(from.piece.node, from.offset, match.original)) return null;
        const span = pieces.slice(from.piece.index, to.piece.index + 1);
        if (span.some(piece => blocked(piece.node, forms))) continue;
        // The number may carry on past this container.
        if (/^[.,]?\s*$/.test(text.slice(match.end)) && continues(to.piece.node, 'nextSibling', match)) continue;
        // The converted label takes the styling of the first digit, which is usually the large part.
        const anchor = span.find(piece => /\d/.test(piece.node.data));
        const shown = presentation(anchor.node);
        // Watch the marker's element: it is what the next scan has to find.
        if (shown === 'hidden') return {hidden: elementOf(node)};
        if (shown === 'spoken') return null;
        const found = {...match, original: match.original.replace(/\s+/g, ' ')};
        return {
          parts: span.map(piece => ({
            node: piece.node,
            ranges: [{
              start: piece === from.piece ? from.offset : 0,
              end: piece === to.piece ? to.offset + 1 : piece.node.data.length,
              match: piece === anchor ? found : null
            }]
          }))
        };
      }
    }
    return null;
  }

  const asRange = match => ({start: match.start, end: match.end, match});

  // The blank text between two nodes, such as a non-breaking space in a span of its own.
  // null when there is anything else there.
  function blanksBetween(first, second) {
    let common = first.parentNode;
    while (common && !common.contains(second)) common = common.parentNode;
    if (!common) return null;
    const walker = document.createTreeWalker(common, NodeFilter.SHOW_TEXT);
    walker.currentNode = first;
    const blanks = [];
    for (let node = walker.nextNode(); node !== second; node = walker.nextNode()) {
      if (!node || node.data.trim()) return null;
      if (node.data) blanks.push(node);
    }
    return blanks;
  }
  // "$5.7" + a wrapped space + "trillion": the unit is in another node, often of a paragraph too long
  // to be read as one price. Read the amounts together with the text that names their unit, and on
  // through any further ones the same way. null when no unit follows.
  function unitAcross(start, options, forms) {
    const parts = [];
    let node = start, from = 0, ranges = [];
    for (;;) {
      const {data} = node;
      const tail = detect(data, options).filter(match => match.start >= from).at(-1);
      const next = tail && !endsInUnit.test(tail.original) && /^\s*$/.test(data.slice(tail.end)) &&
        neighbor(node, 'nextSibling');
      if (!next || !unitAfter.test(next.node.data) || placement(node, next.node) === 'apart') break;
      const blanks = blanksBetween(node, next.node);
      if (!blanks || [...blanks, next.node].some(other => blocked(other, forms)) ||
        presentation(next.node) !== 'visible') break;
      const gap = blanks.map(blank => blank.data).join('');
      const offset = data.length + gap.length;
      const matches = detect(data + gap + next.node.data, options).filter(match => match.start >= from);
      const whole = matches.find(match => match.start === tail.start);
      if (!whole || whole.end <= offset) break;
      ranges.push(...matches.filter(match => match.start < tail.start).map(asRange),
        {start: tail.start, end: data.length, match: {...whole, original: whole.original.replace(/\s+/g, ' ')}});
      parts.push({node, ranges}, ...blanks.map(blank => ({node: blank, ranges: [{start: 0, end: blank.data.length, match: null}]})));
      node = next.node;
      from = whole.end - offset;
      ranges = [{start: 0, end: from, match: null}];
    }
    if (!parts.length) return null;
    ranges.push(...detect(node.data, options).filter(match => match.start >= from).map(asRange));
    parts.push({node, ranges});
    return {parts};
  }

  // What to do with a text node that mentions dollars: null, {hidden: element} or {parts}.
  function plan(node, options, forms) {
    if (!node.isConnected || blocked(node, forms)) return null;
    const {data} = node;
    let matches = detect(data, options);
    // A match at the edge of its node may be only part of the price the page shows.
    let partial = false;
    // The other end of a range whose first or last amount turns out to be part of something else.
    const spare = [];
    const joined = (low, high) => low && high && /^\s*[-–—]\s*$/.test(data.slice(low.end, high.start));
    const tail = matches[matches.length - 1];
    if (tail && !/usd$/i.test(tail.original) && /^[.,]?\s*$/.test(data.slice(tail.end)) && continues(node, 'nextSibling', tail)) {
      matches = matches.slice(0, -1);
      partial = true;
      const low = matches[matches.length - 1];
      if (joined(low, tail)) spare.push(low);
    }
    const head = matches[0];
    if (head && !data.slice(0, head.start).trim() && continues(node, 'previousSibling', head)) {
      matches = matches.slice(1);
      partial = true;
      if (joined(head, matches[0])) spare.push(matches[0]);
    }
    // "$" or "USD" with the number somewhere else.
    const dangling = /(?:\$|usd)\s*$/i.test(data) || /^\s*usd(?![a-z])/i.test(data);
    if (!matches.length && !partial && !dangling) return null;
    // Nothing can be measured until it is on screen.
    const shown = presentation(node);
    if (shown === 'hidden') return {hidden: elementOf(node)};
    const united = partial && shown === 'visible' && unitAcross(node, options, forms);
    if (united) return united;
    if (partial || dangling) {
      const split = composite(node, options, forms);
      if (split?.hidden) return split;
      if (split) {
        // Keep any other whole prices that share the two end nodes.
        const first = split.parts[0], last = split.parts[split.parts.length - 1];
        const from = first.ranges[0].start, to = last.ranges[0].end;
        if (first.node === node) first.ranges.unshift(...matches.filter(m => m.end <= from).map(asRange));
        last.ranges.push(...detect(last.node.data, options).filter(m => m.start >= to).map(asRange));
        return split;
      }
    }
    matches = matches.filter(match => !spare.includes(match));
    if (!matches.length || shown === 'spoken') return null;
    return {parts: [{node, ranges: matches.map(asRange)}]};
  }

  // Text nodes under root that mention dollars. Open shadow roots and copied SOLify spans are reported.
  function collect(root, {onShadow, onCopy}) {
    const found = [];
    if (root.nodeType === 3) return marker.test(root.data) ? [root] : [];
    if (![1, 9, 11].includes(root.nodeType) || SKIPPED.has(root.localName)) return found;
    const visit = node => {
      if (node.nodeType === 3) {
        if (marker.test(node.data)) found.push(node);
        return NodeFilter.FILTER_SKIP;
      }
      if (node.matches(MARKER)) { onCopy(node); return NodeFilter.FILTER_REJECT; }
      if (SKIPPED.has(node.localName)) return NodeFilter.FILTER_REJECT;
      if (node.shadowRoot) onShadow(node.shadowRoot);
      return NodeFilter.FILTER_SKIP;
    };
    if (root.nodeType === 1 && visit(root) === NodeFilter.FILTER_REJECT) return found;
    // Every node is handled inside the filter, so a single call walks the whole subtree.
    document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {acceptNode: visit}).nextNode();
    return found;
  }

  globalThis.SolifyScanner = {MARKER, collect, plan, blocked, neighbor, edge, placement, raised};
})();
