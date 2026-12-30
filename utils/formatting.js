(() => {
  // JavaScript switches to "1.0018e-8" for tiny numbers, which is easy to misread as 1.0018.
  function plain(value) {
    const text = String(value);
    const parts = /^(\d)(?:\.(\d+))?e-(\d+)$/.exec(text);
    return parts ? '0.' + '0'.repeat(parts[3] - 1) + parts[1] + (parts[2] || '') : text;
  }
  function format(value, mode = 'normal') {
    if (!Number.isFinite(value) || value < 0) return null;
    if (value === 0) return '0';
    if (mode === 'degen') return plain(value);
    // "34.45M" rather than a long row of digits. 999,999.999 rounds up into the next unit.
    for (const [size, suffix] of [[1e12, 'T'], [1e9, 'B'], [1e6, 'M']]) {
      if (value >= size * 0.999995) {
        return (value / size).toLocaleString('en-US', {minimumFractionDigits: 2, maximumFractionDigits: 2}) + suffix;
      }
    }
    const digits = mode === 'meme' ? 2 : value >= 100 ? 2 : value >= 1 ? 3
      : value >= 0.1 ? 4 : value >= 0.01 ? 5 : 6;
    // Below 0.00001, count the zeros the way crypto sites do: 0.0₇5157 is 0.00000005157.
    if (mode === 'normal' && value < 0.00001) {
      const [, first, rest, power] = /^(\d)\.(\d{3})e-(\d+)$/.exec(value.toExponential(3));
      return `0.0${String(power - 1).replace(/\d/g, digit => String.fromCharCode(0x2080 + Number(digit)))}${first}${rest}`;
    }
    const floor = 10 ** -digits;
    if (value > 0 && value < floor / 2) return '<' + floor.toFixed(digits);
    return value.toLocaleString('en-US', {minimumFractionDigits: digits, maximumFractionDigits: digits});
  }
  function convert(usd, rate, mode) {
    return Number.isFinite(rate) && rate > 0 ? format(usd / rate, mode) : null;
  }
  // The full text shown in place of a detected price, including ranges.
  function label({usd, high}, rate, {precisionMode, displayStyle}) {
    const low = convert(usd, rate, precisionMode);
    const top = high === undefined ? undefined : convert(high, rate, precisionMode);
    if (low === null || top === null) return null;
    return (top === undefined ? low : `${low}–${top}`) + (displayStyle === 'ticker' ? ' $SOL' : ' SOL');
  }
  globalThis.SolifyFormatting = {format, convert, label};
})();
