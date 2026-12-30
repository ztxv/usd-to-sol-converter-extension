// Pure USD recognition: text in, matches out. No DOM access.
(() => {
  // Separate the numeric grammar from currency markers. Never match a partial malformed number.
  // "0.0₅3065" counts the zeros after the point: 0.000003065.
  const amount = String.raw`(?:0\.0[₀-₉]{1,2}\d+|(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?)`;
  // Attached abbreviations only. Lowercase "m" and "b" are left out: they also mean minutes, meters and bytes.
  const scale = String.raw`(?:bn|[KkMBT])(?![A-Za-z0-9_])`;
  // Written-out units, part of the amount: "$2 billion" is two billion dollars.
  const word = String.raw`(?:\s*|-)(?:[Tt]housand|[Mm]illion|[Bb]illion|[Tt]rillion|THOUSAND|MILLION|BILLION|TRILLION|bn|tn|mn)(?![A-Za-z0-9_])`;
  const unit = `(?:${scale}|${word})`;
  const usd = '[Uu][Ss][Dd]';
  // "US$" stays uppercase so that "give us $5" keeps the word "us".
  const prefix = String.raw`(?:${usd}\s*\$\s*|${usd}\s+|US\s*\$\s*|\$\s*)`;
  // ".99" counts only when it touches the dollar sign.
  const number = String.raw`(?:${amount}|(?<=\$)\.\d{2}(?!\d))`;
  const code = String.raw`${usd}(?![A-Za-z0-9_])`;
  const pattern = new RegExp(
    String.raw`${prefix}(?<low>${number})(?<lowScale>${unit})?(?:[-–—](?<high>${amount})(?<highScale>${unit})?)?(?:\s+${code})?` +
    String.raw`|(?<plain>${amount})(?<plainScale>${unit})?\s+${code}`, 'g');
  const marker = /\$|usd/i;
  const scales = {k: 1e3, K: 1e3, M: 1e6, B: 1e9, T: 1e12, bn: 1e9, tn: 1e12, mn: 1e6,
    thousand: 1e3, million: 1e6, billion: 1e9, trillion: 1e12};
  const scaleOf = suffix => {
    const name = suffix?.replace(/^[\s-]+/, '');
    return scales[name] || scales[name?.toLowerCase()] || 1;
  };
  // A unit in the text that follows an amount, for prices split between elements. Lowercase only:
  // a capitalised "Million" next to a price is more likely the start of a title.
  const unitAfter = /^\s*-?(?:thousand|million|billion|trillion|bn|tn)(?![A-Za-z0-9_])/;
  const endsInUnit = /(?:\d[KkMBT]|thousand|million|billion|trillion|bn|tn|mn)(?:\s+usd)?$/i;

  const otherCodes = 'CAD|AUD|NZD|HKD|SGD|MXN|ARS|CLP|COP|TWD|BRL|UYU|DOP|JMD|BSD|BBD|TTD|FJD|BMD|BND|NAD|XCD|KYD|BZD';
  const codeBefore = /(?:^|[^A-Za-z])(?:CAD|AUD|NZD|HKD|SGD|MXN)\s*:?\s*$/;
  // Country shorthand such as "CA $49". Only applied to a bare "$".
  const countryBefore = new RegExp(String.raw`(?:^|[^A-Za-z])(?:${otherCodes}|CA|AU|NZ|HK|MX)\s*:?\s*$`);
  // "$49 CAD" and "$49 (CAD)", but not "$49 (CAD 68)", where CAD starts a second amount.
  const codeAfter = new RegExp(String.raw`^\+?\s*\(?(?:${otherCodes})(?![A-Za-z])(?!\s*\$?\s*\d)`);
  const wordsAfter = /^\+?\s*(?:(?:Canadian|Australian|New Zealand|Hong Kong|Singapore)\s+dollars?|(?:(?:Mexican|Argentine|Chilean|Colombian)\s+)?pesos?)\b/i;
  // "Canadian Dollar: $49". Not "1 Canadian Dollar = $0.72", which gives its price in USD.
  const nameBefore = /(?:Canadian|Australian|New Zealand|Hong Kong|Singapore|Taiwan) dollars?\s*[:(|]?\s*$/i;
  const tickerAfter = /^\s*\$?(?:SOL|BTC|ETH|USDC|USDT)(?![A-Za-z])/;
  // "$10-$20", "$5 to $10": the far end must be readable too, or "CAD" or "m" after it is being ignored.
  const toFarEnd = /^\s*(?:[-–—]|to(?=\s))\s*(?=\$\.?\d)/i;
  // "CA$10-$20": a dash straight after an amount that wasn't accepted.
  const fromNearEnd = /\$\s?[\d.,]*\d(?:(?:bn|[KkMBTmb])|\s*(?:thousand|million|billion|trillion))?\s*[-–—]\s*$/;

  // "$2 to 3 billion", "$2 and $3 billion": a unit further along may cover this figure too.
  const unitLater = /^(?:\s*(?:[-–—]|,(?:\s*(?:and|or)(?=\s))?|(?:to|and|or)(?=\s))\s*\$?(\d[\d,]*(?:\.\d+)?))+\s*(?:thousand|million|billion|trillion|bn|tn)(?![A-Za-z])/i;

  const spellOut = text => text.replace(/^0\.0([₀-₉]+)/, (_, zeros) =>
    '0.' + '0'.repeat(Number([...zeros].map(digit => digit.charCodeAt(0) - 0x2080).join(''))));
  const toNumber = (text, suffix) => Number(spellOut(text).replaceAll(',', '')) * scaleOf(suffix);
  const valid = value => Number.isFinite(value) && value >= 0 && value <= Number.MAX_SAFE_INTEGER;

  // bareDollar: false skips a plain "$", for pages that price in another dollar currency.
  function detect(text, {bareDollar = true} = {}) {
    if (!marker.test(text)) return [];
    const matches = [];
    // The unit written on each match, 1 when there is none.
    const units = new Map();
    for (const match of text.matchAll(pattern)) {
      const raw = match[0];
      const {low, lowScale, high, highScale, plain, plainScale} = match.groups;
      const start = match.index;
      const end = start + raw.length;
      const head = text.slice(Math.max(0, start - 16), start);
      const rest = text.slice(end, end + 32);
      const before = head.slice(-1);

      // Identifiers, other currency prefixes (CA$), and the tail of a longer number.
      // A comma straight after a word is only punctuation: "10 pcs,$0.23/pc".
      if (/[\w$.,]/.test(before) && !(raw.startsWith('$') && /[A-Za-z]{2},$/.test(head))) continue;
      // "+$5 shipping" is a price. "x+$5" is not.
      if (before === '+' && (plain !== undefined || !/(?:^|[\s(])\+$/.test(head))) continue;
      // Negative amounts stay in USD. A hyphen after another amount is a range: "$10-$20".
      if (/[-−‐‑‒]/.test(before) && !/\d(?:bn|[KkMBT])?[-‐‑‒]$/.test(head)) continue;
      // Currency pairs: "BTC/USD 97,000".
      if (before === '/' && /^usd/i.test(raw)) continue;

      if (/^[\w$₀-₉]/.test(rest)) continue;
      // "$1.2.3", "$1,23", "$1'299" and "$1.toFixed".
      if (/^[.,'’]\d/.test(rest) || /^\.[a-z_(]/.test(rest)) continue;
      // Thousands separated by a no-break or thin space: "$1 299" must not become "$1".
      if (low !== undefined && !low.includes('.') && /^[\u00a0\u2009\u202f]\d{3}(?!\d)/.test(rest)) continue;
      // An ordinary space too: "USD 45 284" in OECD and European writing. "$5 100%" is still $5.
      if (low !== undefined && !lowScale && high === undefined && /^\d{1,3}$/.test(low) &&
        /^ \d{3}(?![\dA-Za-z%-]|[.,]\d)/.test(rest)) continue;
      if (plain !== undefined && /^\d{3}(?:\.|$)/.test(plain) && /\d[ \u00a0\u2009\u202f]$/.test(head)) continue;

      const bare = raw.startsWith('$') && !/usd$/i.test(raw);
      if (codeBefore.test(head)) continue;
      if (bare && (!bareDollar || countryBefore.test(head) || nameBefore.test(text.slice(Math.max(0, start - 32), start)) || codeAfter.test(rest) || wordsAfter.test(rest) || tickerAfter.test(rest))) continue;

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
      const found = top === undefined ? {start, end, usd: value, original: raw} : {start, end, usd: value, high: top, original: raw};
      units.set(found, scaleOf(top === undefined ? plainScale || lowScale : highScale));
      matches.push(found);
    }
    const complete = matches.filter((match, i) => {
      const far = toFarEnd.exec(text.slice(match.end, match.end + 32));
      if (far && matches[i + 1]?.start !== match.end + far[0].length) return false;
      const near = fromNearEnd.exec(text.slice(Math.max(0, match.start - 32), match.start));
      if (!near) return true;
      const previous = matches[i - 1];
      return Boolean(previous) && /^\s*[-–—]\s*$/.test(text.slice(previous.end, match.start));
    });
    // "$10-$20 million", "$5 to $10M": the unit after the far end covers the near end too.
    // Not "$100 to $1 million", where the near figure is the larger one and means what it says.
    for (let i = 0; i + 1 < complete.length; i++) {
      const near = complete[i], far = complete[i + 1];
      const scale = units.get(far);
      if (scale === 1 || units.get(near) !== 1 || near.high !== undefined || far.high !== undefined) continue;
      const gap = text.slice(near.end, far.start);
      const linked = /^\s*(?:[-–—]|to(?=\s))\s*$/i.test(gap) ||
        (/^\s*and\s+$/i.test(gap) && /between\s*$/i.test(text.slice(Math.max(0, near.start - 10), near.start)));
      if (linked && near.usd * scale < far.usd) {
        near.usd *= scale;
        units.set(near, scale);
      }
    }
    // Where it isn't certain, the figure stays as written.
    return complete.filter(match => {
      if (units.get(match) !== 1 || match.high !== undefined) return true;
      const later = unitLater.exec(text.slice(match.end, match.end + 64));
      return !later || match.usd >= Number(later[1].replaceAll(',', ''));
    });
  }
  globalThis.SolifyDetector = {detect, marker, unitAfter, endsInUnit, nameBefore};
})();
