// The soundtrack, made from scratch: a light beat at 120 BPM and a sound for each thing that happens.
// Returns a stereo 48 kHz WAV.
const RATE = 48000;
module.exports = function sound(cue, seconds) {
  const n = RATE * seconds, left = new Float32Array(n), right = new Float32Array(n);
  let seed = 7;
  const noise = () => (seed = (seed * 16807) % 2147483647) / 1073741823.5 - 1;
  const add = (at, length, volume, pan, wave) => {
    const start = Math.round(at * RATE), l = volume * Math.cos((pan + 1) * Math.PI / 4), r = volume * Math.sin((pan + 1) * Math.PI / 4);
    for (let i = Math.max(0, -start); i < length * RATE && start + i < n; i++) { const v = wave(i / RATE, i); left[start + i] += v * l; right[start + i] += v * r; }
  };
  const hz = note => 440 * 2 ** ((note - 69) / 12);
  const sine = (f, t) => Math.sin(2 * Math.PI * f * t);
  // ---- instruments
  const kick = (at, v = .7) => add(at, .32, v, 0, t => Math.sin(2 * Math.PI * (48 * t + 6.5 * (1 - Math.exp(-t * 34)))) * Math.exp(-t * 11) * Math.min(1, t * 900));
  const clap = (at, v = .16) => { let low = 0; add(at, .2, v, .1, t => { const x = noise(); low += (x - low) * .32; return (x - low) * (Math.exp(-t * 28) + (t < .03 ? .5 * Math.exp(-(t % .011) * 300) : 0)); }); };
  const hat = (at, v = .05, pan = .3) => { let last = 0; add(at, .06, v, pan, t => { const x = noise(), y = x - last; last = x; return y * Math.exp(-t * 85); }); };
  const pluck = (at, note, v = .12, pan = 0, decay = 7) => { const f = hz(note); for (const [delay, gain, side] of [[0, 1, pan], [.25, .32, -.6], [.5, .14, .6]])
    add(at + delay, .9, v * gain, side, t => (sine(f, t) + .45 * sine(2 * f, t) * Math.exp(-t * 9) + .2 * sine(3.01 * f, t) * Math.exp(-t * 16)) * Math.exp(-t * decay) * Math.min(1, t * 400)); };
  const bass = (at, note, length, v = .26) => add(at, length, v, 0, t => Math.tanh(1.6 * (sine(hz(note), t) + .3 * sine(2 * hz(note), t))) * Math.min(1, t * 200) * Math.min(1, (length - t) * 40));
  const pad = (at, notes, length, v = .035) => notes.forEach((note, i) => { for (const [detune, side] of [[.997, -.7], [1.003, .7]]) { const f = hz(note) * detune;
    add(at, length, v, side, t => (sine(f, t) + .4 * sine(2 * f, t) + .15 * sine(3 * f, t)) * Math.min(1, t * 6) * Math.min(1, (length - t) * 3) * (1 - .1 * i)); } });
  const whoosh = (at, length, v = .16, up = true) => { let a = 0, b = 0; add(at, length, v, 0, t => { const p = t / length, cut = .02 + .3 * (up ? p * p : (1 - p) ** 2); a += (noise() - a) * cut; b += (a - b) * cut; return b * 3 * Math.sin(Math.PI * Math.min(1, up ? p * .56 : .44 + p * .56)); }); };
  const flap = (at, v = .3, pan = 0) => { // a split-flap board: two quick wooden ticks
    for (const [delay, gain, f] of [[0, 1, 1900], [.045, .7, 1450]]) add(at + delay, .05, v * gain, pan, t => (.6 * sine(f, t) + .5 * noise()) * Math.exp(-t * 130)); };
  const hit = (at, v = 1) => { add(at, 1.6, .6 * v, 0, t => Math.sin(2 * Math.PI * (38 * t + 9 * (1 - Math.exp(-t * 18)))) * Math.exp(-t * 3.2)); let low = 0;
    add(at, 1.4, .2 * v, 0, t => { low += (noise() - low) * .5; return low * Math.exp(-t * 4.5); }); };

  // ---- 0 to 7: grey and a little sparse
  [57, 64, 60, 64].forEach((note, i) => { for (let bar = 0; bar < 7; bar++) if (bar + i / 4 < 6.9) pluck(bar + i / 4, note - (bar % 4 >= 2 ? 4 : 0), .06, i % 2 ? .25 : -.25, 12); });
  for (let beat = 0; beat < 14; beat += 2) kick(beat / 2, .42);
  for (const at of [4, 5, 6]) { flap(at, .2); whoosh(at - .16, .2, .09); }
  // ---- 7: the switch
  add(cue.click, .06, .5, .2, t => (sine(1200, t) + .6 * noise()) * Math.exp(-t * 110));
  add(cue.click + .06, .5, .16, .2, t => sine(660 + 660 * Math.min(1, t * 9), t) * Math.exp(-t * 8));
  whoosh(cue.click, .75, .22, false);
  hit(cue.click, .35);
  // ---- the three prices, each a step higher, then the build
  cue.one.forEach((at, i) => { flap(at, .38); pluck(at + .12, [69, 72, 76][i], .2, 0, 5); kick(at, .5); whoosh(at - .22, .24, .1); });
  whoosh(9.8, .7, .34);
  for (let i = 0; i < 6; i++) clap(10 + i / 12, .05 + i * .018);
  // ---- all at once
  hit(cue.all);
  [57, 64, 69, 72, 76, 81].forEach((note, i) => pluck(cue.all + i * .02, note, .13, (i % 3 - 1) * .5, 2.2));
  cue.wave.forEach((at, i) => { flap(at, .11, (i % 5 - 2) / 2.5); pluck(at + .15, [81, 84, 88, 91, 93][i % 5], .022, (i % 5 - 2) / 2.5, 9); });
  // ---- the beat, from here to the logo: Am F C G, half a bar each
  const chords = [[57, 60, 64, 69], [53, 57, 60, 69], [48, 55, 64, 67], [55, 59, 62, 67]];
  for (let beat = 21; beat < 51; beat++) { // half seconds
    const at = beat / 2, chord = chords[Math.floor((beat - 21) / 4) % 4], step = (beat - 21) % 4;
    const calm = at >= 13 && at < 14.5; // a breath before the headline flips
    if (!calm) { kick(at, .55); if (step % 2) clap(at); }
    hat(at + .25, calm ? .03 : .06); hat(at + .125, .02, -.3); hat(at + .375, .025, -.3);
    if (!calm) { bass(at, chord[0] - 24 + (chord[0] < 52 ? 12 : 0), .2); bass(at + .25, chord[0] - 12, .18, .16); }
    if (step === 0) pad(at, chord, Math.min(2, 26 - at));
    pluck(at, chord[1 + step % 3] + 12, .055, -.3, 8); pluck(at + .25, chord[3 - step % 3] + 12, .045, .3, 8);
  }
  // ---- things that happen on top of it
  whoosh(12.8, .3, .16); whoosh(17.8, .3, .16); whoosh(22.8, .25, .16); whoosh(25.6, .45, .28);
  flap(cue.news, .5); hit(cue.news, .5); [69, 76, 81].forEach((note, i) => pluck(cue.news + .12 + i * .03, note, .15, 0, 4));
  cue.newsAll.slice(1).forEach((at, i) => { flap(at, .16, .3); pluck(at + .1, 81 + [0, 3, 7, 10, 12, 15][i % 6], .035, .3, 9); });
  cue.modes.forEach((at, i) => { flap(at, .34, .4); pluck(at + .06, [72, 76, 79][i], .15, -.3, 5); });
  for (let i = 0; i < 16; i++) flap(cue.modes[2] + .1 + i * .035, .07, -.6 + i * .06); // every last digit
  cue.tags.forEach((at, i) => { hit(at, .32); pluck(at, [69, 72, 76][i], .17, (i - 1) * .4, 5); });
  // ---- the logo
  hit(cue.logo, .8);
  pad(cue.logo, [48, 55, 60, 64, 67], 3.8, .04);
  bass(cue.logo, 36, 1.6, .2);
  [60, 67, 72, 76, 79].forEach((note, i) => pluck(cue.logo + i * .1, note, .14, (i - 2) * .3, 2.6));
  pluck(27, 84, .08, -.3, 4); pluck(27.5, 88, .08, .3, 3);

  const fade = i => Math.min(1, i / (.01 * RATE), (n - i) / (.6 * RATE));
  const wav = Buffer.alloc(44 + n * 4);
  wav.write('RIFF', 0); wav.writeUInt32LE(36 + n * 4, 4); wav.write('WAVEfmt ', 8); wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(2, 22);
  wav.writeUInt32LE(RATE, 24); wav.writeUInt32LE(RATE * 4, 28); wav.writeUInt16LE(4, 32); wav.writeUInt16LE(16, 34); wav.write('data', 36); wav.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) { wav.writeInt16LE(Math.round(Math.tanh(left[i] * .9) * fade(i) * 32000), 44 + i * 4); wav.writeInt16LE(Math.round(Math.tanh(right[i] * .9) * fade(i) * 32000), 46 + i * 4); }
  return wav;
};
