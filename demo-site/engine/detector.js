// Pure USD recognition: text in, matches out. No DOM access.
(() => {
  // Separate the numeric grammar from currency markers. Never match a partial malformed number.
  const amount = String.raw`(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?`;
  // Attached abbreviations only. Lowercase "m" and "b" are left out: they also mean minutes, meters and bytes.
  const scale = String.raw`(?:bn|[KkMBT])(?![A-Za-z0-9_])`;
  const usd = '[Uu][Ss][Dd]';
  // "US$" stays uppercase so that "give us $5" keeps the word "us".
  const prefix = String.raw`(?:${usd}\s*\$\s*|${usd}\s+|US\s*\$\s*|\$\s*)`;
  // ".99" counts only when it touches the dollar sign.
  const number = String.raw`(?:${amount}|(?<=\$)\.\d{2}(?!\d))`;
  const code = String.raw`${usd}(?![A-Za-z0-9_])`;
  const pattern = new RegExp(
    String.raw`${prefix}(?<low>${number})(?<lowScale>${scale})?(?:[-–—](?<high>${amount})(?<highScale>${scale})?)?(?:\s+${code})?` +
    String.raw`|(?<plain>${amount})(?<plainScale>${scale})?\s+${code}`, 'g');
  const marker = /\$|usd/i;
  const scales = {k: 1e3, K: 1e3, M: 1e6, B: 1e9, bn: 1e9, T: 1e12};

  const otherCodes = 'CAD|AUD|NZD|HKD|SGD|MXN|ARS|CLP|COP|TWD|BRL|UYU|DOP|JMD|BSD|BBD|TTD|FJD|BMD|BND|NAD|XCD|KYD|BZD';
  const codeBefore = /(?:^|[^A-Za-z])(?:CAD|AUD|NZD|HKD|SGD|MXN)\s*:?\s*$/;
  // Country shorthand such as "CA $49". Only applied to a bare "$".
  const countryBefore = new RegExp(String.raw`(?:^|[^A-Za-z])(?:${otherCodes}|CA|AU|NZ|HK|MX)\s*:?\s*$`);
  // "$49 CAD" and "$49 (CAD)", but not "$49 (CAD 68)", where CAD starts a second amount.
  const codeAfter = new RegExp(String.raw`^\+?\s*\(?(?:${otherCodes})(?![A-Za-z])(?!\s*\$?\s*\d)`);
  const wordsAfter = /^\+?\s*(?:(?:Canadian|Australian|New Zealand|Hong Kong|Singapore)\s+dollars?|(?:(?:Mexican|Argentine|Chilean|Colombian)\s+)?pesos?)\b/i;
  const tickerAfter = /^\s*\$?(?:SOL|BTC|ETH|USDC|USDT)(?![A-Za-z])/;
  // "million" stays in the page as written, but a currency named after it still counts.
  const scaleWord = /^\s*(?:thousand|million|billion|trillion)(?![A-Za-z])/i;

  // "$10-$20", "$5 to $10": the far end must be readable too, or "CAD" or "m" after it is being ignored.
  const toFarEnd = /^(?:\s*(?:thousand|million|billion|trillion))?\s*(?:[-–—]|to(?=\s))\s*(?=\$\.?\d)/i;
  // "CA$10-$20": a dash straight after an amount that wasn't accepted.
  const fromNearEnd = /\$\s?[\d.,]*\d(?:bn|[KkMBTmb])?\s*[-–—]\s*$/;

  const toNumber = (text, suffix) => Number(text.replaceAll(',', '')) * (scales[suffix] || 1);
  const valid = value => Number.isFinite(value) && value >= 0 && value <= Number.MAX_SAFE_INTEGER;

  // bareDollar: false skips a plain "$", for pages that price in another dollar currency.
  function detect(text, {bareDollar = true} = {}) {
    if (!marker.test(text)) return [];
    const matches = [];
    for (const match of text.matchAll(pattern)) {
      const raw = match[0];
      const {low, lowScale, high, highScale, plain, plainScale} = match.groups;
      const start = match.index;
      const end = start + raw.length;
      const head = text.slice(Math.max(0, start - 16), start);
      const rest = text.slice(end, end + 32);
      const before = head.slice(-1);

      // Identifiers, other currency prefixes (CA$), and the tail of a longer number.
      if (/[\w$.,]/.test(before)) continue;
      // "+$5 shipping" is a price. "x+$5" is not.
      if (before === '+' && (plain !== undefined || !/(?:^|[\s(])\+$/.test(head))) continue;
      // Negative amounts stay in USD. A hyphen after another amount is a range: "$10-$20".
      if (/[-−‐‑‒]/.test(before) && !/\d(?:bn|[KkMBT])?[-‐‑‒]$/.test(head)) continue;
      // Currency pairs: "BTC/USD 97,000".
      if (before === '/' && /^usd/i.test(raw)) continue;

      if (/^[\w$]/.test(rest)) continue;
      // "$1.2.3", "$1,23", "$1'299" and "$1.toFixed".
      if (/^[.,'’]\d/.test(rest) || /^\.[a-z_(]/.test(rest)) continue;
      // Thousands separated by a no-break or thin space: "$1 299" must not become "$1".
      if (low !== undefined && !low.includes('.') && /^[\u00a0\u2009\u202f]\d{3}(?!\d)/.test(rest)) continue;
      if (plain !== undefined && /^\d{3}(?:\.|$)/.test(plain) && /\d[ \u00a0\u2009\u202f]$/.test(head)) continue;

      const bare = raw.startsWith('$') && !/usd$/i.test(raw);
      if (codeBefore.test(head)) continue;
      const named = rest.replace(scaleWord, '');
      if (bare && (!bareDollar || countryBefore.test(head) || codeAfter.test(named) || wordsAfter.test(named) || tickerAfter.test(rest))) continue;

      let value;
      let top;
      if (plain !== undefined) value = toNumber(plain, plainScale);
      else if (high === undefined) value = toNumber(low, lowScale);
      else {
        // "$10–20" and "$1-2M". Anything that isn't an ascending range is too ambiguous to touch.
        value = toNumber(low, lowScale || highScale);
        top = toNumber(high, highScale);
        if (!valid(top) || top <= value || /^(?:%|[-–—/]\d)/.test(rest)) continue;
      }
      if (!valid(value)) continue;
      matches.push(top === undefined ? {start, end, usd: value, original: raw} : {start, end, usd: value, high: top, original: raw});
    }
    return matches.filter((match, i) => {
      const far = toFarEnd.exec(text.slice(match.end, match.end + 32));
      if (far && matches[i + 1]?.start !== match.end + far[0].length) return false;
      const near = fromNearEnd.exec(text.slice(Math.max(0, match.start - 32), match.start));
      if (!near) return true;
      const previous = matches[i - 1];
      return Boolean(previous) && /^\s*[-–—]\s*$/.test(text.slice(previous.end, match.start));
    });
  }
  globalThis.SolifyDetector = {detect, marker};
})();
