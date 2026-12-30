// The whole video as one function of time: render(t) draws the frame at t seconds.
// window.DATA is what the real extension showed (capture.cjs). Nothing here computes a price.
const $ = id => document.getElementById(id);
const clamp = x => Math.min(1, Math.max(0, x));
const seg = (t, from, to) => clamp((t - from) / (to - from));
const mix = (a, b, p) => a + (b - a) * p;
const out = p => 1 - (1 - p) ** 3;
const outX = p => p >= 1 ? 1 : 1 - 2 ** (-10 * p);
const io = p => p < .5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2;
const back = p => 1 + 2.4 * (p - 1) ** 3 + 1.4 * (p - 1) ** 2;
const swing = (t, start, size, speed = 6, damp = 2.6) => t < start ? size : size * Math.exp(-damp * (t - start)) * Math.cos(speed * (t - start));

// ------------------------------------------------------------------ prices that flip
const FLIP = .5;
class Price {
  constructor(usd, sol, struck) {
    this.at = Infinity;
    this.el = document.createElement('span');
    this.el.className = 'flip';
    this.el.innerHTML = `<i class="hl"></i><i class="face">${usd}</i><i class="face">${sol}</i>&#8288;`;
    if (struck) this.el.classList.add('struck');
    [this.hl, this.usd, this.sol] = this.el.children;
  }
  measure() {
    this.big = Boolean(this.el.closest('.price, h1'));
    if (!this.big) this.hl.style.inset = '-.04em -.08em';
    // Prices at the right edge of a page grow to the left, so they aren't cut off while flipping.
    if (this.el.closest('header, .day ~ .price')) this.el.classList.add('right');
    const scale = this.el.getBoundingClientRect().height / this.el.offsetHeight || 1;
    this.w = [this.usd, this.sol].map(face => face.getBoundingClientRect().width / scale);
  }
  draw(t, nudge = 0) {
    const p = seg(t, this.at, this.at + FLIP), a = clamp(p / .5), b = clamp((p - .22) / .78);
    this.el.style.width = mix(this.w[0], this.w[1], io(seg(p, 0, .5))) + 'px';
    this.usd.style.transform = p ? `perspective(6em) translateY(${-.75 * a * a}em) rotateX(${88 * a * a}deg)` : `scale(${1 + nudge})`;
    this.usd.style.opacity = 1 - seg(a, .6, 1);
    this.usd.style.visibility = a < 1 ? 'visible' : 'hidden';
    const pop = 1 + (this.big ? .14 : .03) * Math.sin(Math.PI * seg(p, .35, 1));
    this.sol.style.transform = p >= 1 ? 'none' : `perspective(6em) translateY(${.75 * (1 - back(b))}em) rotateX(${-88 * (1 - out(b))}deg) scale(${pop})`;
    this.sol.style.opacity = seg(b, .08, .35); // not while it is edge-on, a thin broken line
    this.sol.style.visibility = b > 0 ? 'visible' : 'hidden';
    const glow = seg(t, this.at, this.at + .16) * (1 - out(seg(t, this.at + .3, this.at + 1.1)));
    this.hl.style.opacity = glow * .85;
    this.hl.style.transform = `scaleX(${out(seg(t, this.at, this.at + .28))})`;
  }
}
const FLIP_CSS = `:host{all:initial;font-family:Inter,sans-serif}*{box-sizing:border-box;margin:0}
  .flip{display:inline-block;position:relative;white-space:nowrap}
  .flip .face{position:absolute;left:0;top:0;font-style:normal;white-space:nowrap;transform-origin:0 55%}
  .flip .hl{position:absolute;inset:-.06em -.22em;border-radius:.28em;transform-origin:0 50%;background:linear-gradient(100deg,#00ffa3,#6fd6ff 50%,#b18cff);opacity:0}
  .right .face{left:auto;right:0;transform-origin:100% 55%}
  .struck .face{text-decoration:line-through}`;

// One site, with each price the extension converted made flippable.
function makePage({css, usd, sol}) {
  const host = document.createElement('div');
  host.className = 'page';
  const shadow = host.attachShadow({mode: 'open'});
  shadow.innerHTML = `<style>${FLIP_CSS}${css.replace(/(^|[}\s])body\{/g, '$1.body{')}.body{font-family:Inter,sans-serif;min-height:100%;-webkit-font-smoothing:antialiased}</style><div class="body">${sol}</div>`;
  const before = document.createElement('div');
  before.innerHTML = usd;
  const splits = [...before.querySelectorAll('.split')];
  [...shadow.querySelectorAll('.split')].forEach((split, i) => { split.usdHTML = splits[i].outerHTML; });
  host.prices = [...shadow.querySelectorAll('[data-solified]')].map(span => {
    const whole = span.closest('.split') || span;
    const price = new Price(whole.usdHTML || span.dataset.originalUsd, whole.outerHTML, Boolean(span.closest('s')));
    whole.replaceWith(price.el);
    return price;
  });
  return host;
}
function makeWindow(host, x, y) {
  const el = document.createElement('div');
  el.className = 'window';
  el.style.left = x + 'px'; el.style.top = y + 'px';
  el.innerHTML = `<div class="bar"><div><i></i><i></i><i></i></div><span>${host}</span></div>`;
  const page = makePage(DATA.pages[host]);
  el.append(page);
  return Object.assign(el, {page, prices: page.prices});
}
// The popup's own markup and stylesheet.
function makePopup(state) {
  const el = document.createElement('div');
  el.className = 'popup';
  const shadow = el.attachShadow({mode: 'open'});
  const css = DATA.popup.css.replace(':root {', '.root {').replace('body {', '.root {').replace(/transition:[^;]*;/g, '');
  shadow.innerHTML = `<style>:host{all:initial}${css}.root{max-height:none;border-radius:0 0 16px 16px;overflow:hidden}.switch:after{transform:translateX(var(--on,0px))!important;background:var(--knob,#bcbac6)!important}</style><div class="root">${DATA.popup[state]
    .replaceAll('../assets/solana.svg', DATA.mark).replaceAll('../assets/logo.svg', DATA.logo)}</div>`;
  for (const input of shadow.querySelectorAll('input')) if (input.checked) knob(input, 1);
  return Object.assign(el, {shadow});
}
function knob(input, p) {
  const track = input.nextElementSibling;
  track.style.setProperty('--on', 14 * p + 'px');
  track.style.setProperty('--knob', p > .5 ? '#17121f' : '#bcbac6');
}

// ------------------------------------------------------------------ the set
const W = 1000, H = 662, GAP = 70;
const wall = {};
let news, off, on, pops, rows, tags;
const spot = {}; // where things sit inside a window, in its own pixels
function inside(el, frame) {
  const a = el.getBoundingClientRect(), b = frame.getBoundingClientRect();
  return {x: a.left - b.left + a.width / 2, y: a.top - b.top + a.height / 2, w: a.width, h: a.height, left: a.left - b.left, top: a.top - b.top};
}
async function setup() {
  await document.fonts.ready;
  await Promise.all([400, 550, 650, 750, 800].map(weight => document.fonts.load(`${weight} 40px Inter`)));
  const places = {'shop.example': [0, 0], 'plants.example': [-1, 0], 'bikes.example': [1, 0], 'cabins.example': [0, -1], 'tickets.example': [0, 1],
    'mugs.example': [-1, -1], 'plans.example': [1, -1], 'lamps.example': [-1, 1], 'socks.example': [1, 1]};
  for (const [host, [cx, cy]] of Object.entries(places)) {
    wall[host] = makeWindow(host, cx * (W + GAP), cy * (H + GAP));
    $('world').append(wall[host]);
  }
  news = makeWindow('news.example', 0, 0);
  $('news').append(news);

  off = makePopup('off'); on = makePopup('meme');
  $('switchpop').append(off, on);
  pops = Object.fromEntries(['meme', 'normal', 'degen'].map(mode => [mode, makePopup(mode)]));
  $('pop').append(...Object.values(pops));
  rows = ['meme', 'normal', 'degen'].map((mode, i) => {
    const row = document.createElement('div');
    row.className = 'row'; row.style.top = 690 + i * 104 + 'px';
    row.innerHTML = `<b>${mode[0].toUpperCase() + mode.slice(1)}</b><span class="num">${DATA.precision[mode]}</span>`;
    $('rows').append(row);
    return row;
  });
  const shape = width => 'M96 0H1194A36 36 0 0 1 1230 36V200A36 36 0 0 1 1194 236H96A40 40 0 0 1 68 224L12 146A40 40 0 0 1 12 90L68 12A40 40 0 0 1 96 0ZM92 118a26 26 0 1 0 52 0a26 26 0 1 0 -52 0Z'.replaceAll('1194', width - 36).replaceAll('1230', width);
  tags = ['No wallet.', 'No account.', 'No tracking.'].map((text, i) => {
    const width = [1000, 1080, 1120][i], tag = document.createElement('div');
    tag.className = 'tag'; tag.style.left = 340 + i * 90 + 'px'; tag.style.top = 118 + i * 304 + 'px';
    tag.innerHTML = `<svg viewBox="0 0 1230 236" width="1230" height="236"><defs><linearGradient id="t${i}" x1="0" y1="0" x2="1" y2=".25"><stop stop-color="#00ffa3"/><stop offset=".5" stop-color="#6fd6ff"/><stop offset="1" stop-color="#b18cff"/></linearGradient></defs><path fill="url(#t${i})" fill-rule="evenodd" d="${shape(width)}"/></svg><b>${text}</b>`;
    $('s6').append(tag);
    return tag;
  });
  $('icon').innerHTML = DATA.icon;
  $('icon').firstChild.style.cssText = 'display:block;width:100%;height:100%';

  for (const price of [...Object.values(wall), news].flatMap(win => win.prices)) price.measure();
  // Settle every price first, so positions are read from the finished layout.
  for (const price of [...Object.values(wall), news].flatMap(win => win.prices)) price.draw(0);
  const shop = wall['shop.example'];
  spot.cards = [...shop.page.shadowRoot.querySelectorAll('article')].map(card => inside(card, shop));
  spot.prices = [...shop.page.shadowRoot.querySelectorAll('article .price .flip')].map(price => inside(price, shop));
  spot.headline = inside(news.page.shadowRoot.querySelector('h1'), news);
  const find = (popup, id) => inside(popup.shadow.getElementById(id), popup);
  spot.toggle = inside(off.shadow.querySelector('.controls .toggle-row'), off);
  spot.switch = inside(off.shadow.querySelector('.controls .switch'), off);
  spot.select = find(pops.meme, 'precision');
  spot.controls = inside(pops.meme.shadow.querySelector('.controls'), pops.meme);
  spot.popH = pops.meme.getBoundingClientRect().height;

  // When each price flips: the three big ones in turn, then everything else as one wave from the middle.
  const main = shop.prices.filter(price => price.el.closest('.price'));
  main.forEach((price, i) => { price.at = CUE.one[i]; });
  for (const win of Object.values(wall)) for (const price of win.prices) {
    if (main.includes(price)) continue;
    const r = price.el.getBoundingClientRect(), dx = r.left - 500, dy = r.top - 331;
    price.at = CUE.all + Math.hypot(dx, dy) / 1500 * .42;
  }
  news.prices.forEach((price, i) => { price.at = i ? CUE.newsRest + i * .07 : CUE.news; });
  $('stage').dataset.ready = 'yes';
}

// ------------------------------------------------------------------ the timeline (seconds)
const CUE = {click: 7.5, one: [8.1, 8.8, 9.5], all: 10.5, now: 11.5, news: 14.5, newsRest: 15.75, modes: [18.75, 20, 21.25], tags: [23, 23.5, 24], logo: 26};
const show = (id, on) => { $(id).style.display = on ? 'block' : 'none'; };
// Puts the point (x, y) of a set at (sx, sy) on screen.
const camera = (el, {x, y, sx = 960, sy = 540, s, ry = 0, rx = 0, rz = 0}) => {
  el.style.transform = `translate(${sx}px,${sy}px) perspective(2600px) rotateY(${ry}deg) rotateX(${rx}deg) rotateZ(${rz}deg) scale(${s}) translate(${-x}px,${-y}px)`;
};
const blend = (a, b, p) => Object.fromEntries(Object.keys({...a, ...b}).map(key => [key, mix(a[key] ?? DEF[key], b[key] ?? DEF[key], p)]));
const DEF = {sx: 960, sy: 540, ry: 0, rx: 0, rz: 0};
const words = (id, t, starts) => [...$(id).querySelectorAll('.word')].forEach((word, i) => {
  const p = seg(t, starts[i], starts[i] + .42);
  word.style.opacity = seg(p, 0, .35);
  word.style.transform = `translateY(${.5 * (1 - back(p))}em) rotate(${4 * (1 - out(p))}deg) scale(${mix(.86, 1, back(p))})`;
});

function render(t) {
  const shop = wall['shop.example'];
  // Colour floods in when the switch flips.
  $('glow').style.opacity = t < CUE.click ? 0 : out(seg(t, CUE.click, CUE.click + .6));
  $('grey').style.opacity = 1 - seg(t, CUE.click, CUE.click + .5);

  // 1 to 3: the web
  show('web', t < 13); show('s1', t < 4); show('s2', t >= 4 && t < 7);
  show('s3a', t >= 7 && t < 8); show('s3b', t >= CUE.now - .1 && t < 13);
  if (t < 13) {
    const crop = $('crop'), world = $('world');
    crop.style.clipPath = 'none'; crop.style.transform = 'none'; crop.style.opacity = 1; $('scrim').style.background = 'none';
    for (const win of Object.values(wall)) win.style.display = win === shop || t > 9.9 ? 'block' : 'none';
    const card = (i, s, extra) => ({x: spot.cards[i].x, y: spot.cards[i].y, s, ...extra});
    let nudge = 0;
    if (t < 4) {
      const p = t / 4, enter = outX(seg(t, 0, .9));
      camera(world, {x: 0, y: H / 2, sx: mix(1160, mix(920, 890, p), enter), sy: 548, s: mix(1.34, 1.46, p), ry: mix(-19, -11, p), rx: 2, rz: mix(2.2, 1.2, p)});
      words('s1', t, [.05, .45]);
    } else if (t < 7) {
      const i = Math.min(2, Math.floor(t - 4)), u = t - 4 - i;
      crop.style.clipPath = 'inset(54px 104px 54px 1030px round 40px)';
      crop.style.transformOrigin = '1420px 540px';
      crop.style.transform = `rotate(${[2, -1.6, 1.4][i] * (1 - .35 * u)}deg) scale(${mix(.94, 1, back(seg(u, 0, .3)))})`;
      camera(world, card(i, mix(2.72, 2.86, u), {sx: 1423, sy: 540}));
      nudge = [.12 * Math.exp(-3 * u) * Math.abs(Math.sin(u * 13)), i];
      words('s2', t, [4, 5]);
    } else if (t < 7.7) {
      camera(world, {x: W / 2, y: H / 2, s: mix(1.5, 1.56, t - 7)});
      $('scrim').style.background = 'rgba(16,17,21,.84)';
    } else {
      // Close, but wide enough that the last price is still on screen when the next one flips.
      const [a, b, c] = [0, 1, 2].map(i => ({x: spot.cards[i].x + [140, -140, -140][i], y: spot.prices[i].y - 30, s: 2.85}));
      const whole = {x: W / 2, y: H / 2, s: .64, rz: -5}, far = {x: W / 2, y: H / 2, s: .585, rz: -3.4};
      let view = blend({x: W / 2, y: H / 2, s: 1.542}, a, io(seg(t, 7.7, 8.1)));
      view = blend(view, b, io(seg(t, 8.5, 8.85)));
      view = blend(view, c, io(seg(t, 9.2, 9.55)));
      view.s *= 1 + .02 * seg(t, 8.1, 9.9);
      view = blend(view, whole, io(seg(t, 9.95, 10.5)));
      view = blend(view, far, out(seg(t, 10.5, 13)));
      camera(world, view);
      const dim = out(seg(t, CUE.now - .15, CUE.now + .35));
      if (t < 8.1) $('scrim').style.background = `rgba(16,17,21,${.84 * (1 - seg(t, 7.7, 8))})`;
      if (dim) $('scrim').style.background = `radial-gradient(75% 60% at 50% 50%,rgba(10,10,16,${.93 * dim}) 30%,rgba(10,10,16,${.45 * dim}))`;
      words('s3b', t, [CUE.now]);
    }
    for (const win of Object.values(wall)) for (const price of win.prices) price.draw(t);
    if (nudge) shop.prices.filter(price => price.el.closest('.price'))[nudge[1]].draw(t, nudge[0]);
  }

  // 3: the switch, straight out of the popup
  if (t >= 7 && t < 8.2) {
    const s = 3.7, pad = 20, padY = 11, box = spot.toggle, w = (box.w + pad * 2) * s, h = (box.h + padY * 2) * s;
    const enter = back(seg(t, 7, 7.32)), leave = io(seg(t, 7.7, 7.95)), flick = io(seg(t, CUE.click, CUE.click + .15));
    const card = $('switchcard');
    Object.assign(card.style, {width: w + 'px', height: h + 'px', left: 960 - w / 2 + 'px', top: 540 - h / 2 + 'px', opacity: seg(t, 7, 7.1) * (1 - leave),
      transform: `scale(${mix(.8, 1, enter) * (1 + .05 * Math.sin(Math.PI * seg(t, CUE.click, CUE.click + .3))) * mix(1, 1.5, leave)})`});
    $('switchpop').style.transform = `scale(${s}) translate(${-(box.left - pad)}px,${-(box.top - padY)}px)`;
    off.style.visibility = flick < .5 ? 'visible' : 'hidden'; on.style.visibility = flick < .5 ? 'hidden' : 'visible';
    for (const popup of [off, on]) knob(popup.shadow.getElementById('enabled'), flick);
    const sx = 960 - w / 2 + (spot.switch.x - box.left + pad) * s, sy = 540 - h / 2 + (spot.switch.y - box.top + padY) * s;
    const go = io(seg(t, 7.05, 7.44)), press = 1 - .18 * Math.sin(Math.PI * seg(t, CUE.click - .06, CUE.click + .14));
    $('cursor').style.transform = `translate(${mix(1560, sx - 8, go)}px,${mix(1010, sy + 2, go)}px) scale(${1.45 * press})`;
    $('cursor').style.transformOrigin = '0 0';
    $('cursor').style.opacity = 1 - leave;
    const r = seg(t, CUE.click, CUE.click + .7), size = mix(60, 2600, out(r));
    Object.assign($('ring').style, {width: size + 'px', height: size + 'px', left: sx - size / 2 + 'px', top: sy - size / 2 + 'px', opacity: r > 0 ? .75 * (1 - r) : 0});
  }

  // 4: the headline
  show('s4', t >= 13 && t < 18);
  if (t >= 13 && t < 18) {
    const near = {x: spot.headline.left + 325, y: spot.headline.y - 8, s: mix(2.44, 2.6, seg(t, 13, 15.3)), ry: 0, rz: mix(-1.6, -.6, out(seg(t, 13, 15)))};
    const wide = {x: W / 2, y: 0, sy: 262, s: 1.5};
    const enter = outX(seg(t, 13, 13.6));
    const view = blend(near, wide, io(seg(t, 15.1, 15.75)));
    view.sy += 700 * (1 - enter);
    view.s *= 1 + .012 * seg(t, 15.75, 18);
    camera($('news'), view);
    words('s4', t, [15.5]);
    news.prices.forEach(price => price.draw(t));
  }

  // 5: precision. The popup hangs from the top edge, as it does from the browser's toolbar.
  show('s5', t >= 18 && t < 23);
  if (t >= 18 && t < 23) {
    words('s5', t, [18.05, 18.2, 18.5]);
    const s = 2.14, mode = CUE.modes.filter(at => t >= at).length - 1;
    const px = 1096, py = -4 - spot.controls.top * s - 1000 * (1 - outX(seg(t, 18.1, 18.75)));
    Object.entries(pops).forEach(([, popup], i) => {
      popup.style.visibility = i === Math.max(0, mode) ? 'visible' : 'hidden';
      popup.style.transformOrigin = '0 0';
      popup.style.transform = `translate(${px}px,${py}px) scale(${s})`;
    });
    rows.forEach((row, i) => {
      const p = seg(t, CUE.modes[i], CUE.modes[i] + .45), live = i === mode ? 1 : .6;
      row.style.opacity = seg(p, .06, .3) * (i < mode ? mix(1, live, seg(t, CUE.modes[i + 1], CUE.modes[i + 1] + .2)) : 1);
      row.lastChild.style.transformOrigin = '0 50%';
      row.lastChild.style.transform = `perspective(500px) translateY(${50 * (1 - back(p))}px) rotateX(${-80 * (1 - out(p))}deg)`;
      row.firstChild.style.color = i === mode ? '#5ff5bf' : '#a19dad';
    });
    const near = mode < 0 ? io(seg(t, 18.4, 18.7)) : 1, last = CUE.modes[Math.max(0, mode)];
    const press = 1 - .18 * Math.sin(Math.PI * seg(t, last - .06, last + .14));
    $('cursor2').style.transformOrigin = '0 0';
    $('cursor2').style.transform = `translate(${mix(1960, px + (spot.select.x + 12) * s, near)}px,${mix(1120, py + (spot.select.y - 1) * s, near)}px) scale(${1.05 * press})`;
  }

  // 6: three price tags
  show('s6', t >= 23 && t < 26.05);
  if (t >= 23 && t < 26.05) tags.forEach((tag, i) => {
    const at = CUE.tags[i], p = seg(t, at, at + .35), leave = seg(t, 25.62 + i * .06, 25.95 + i * .06) ** 2;
    tag.style.opacity = seg(p, 0, .3);
    tag.style.transform = `translate(${-500 * (1 - outX(p))}px,${1200 * leave}px) rotate(${swing(t, at, [-7, 4, -2.2][i], 9, 2.4) + [-1.5, 1.2, -1][i] + 24 * leave}deg)`;
  });

  // 7: the logo
  show('s7', t >= 25.95);
  if (t >= 25.95) {
    const p = seg(t, CUE.logo, CUE.logo + .5);
    $('icon').style.transformOrigin = '50% 0';
    $('icon').style.opacity = seg(p, 0, .2);
    $('icon').style.transform = `translateY(${-420 * (1 - back(p))}px) rotate(${swing(t, CUE.logo, 16, 7.5, 2.2)}deg)`;
    const glow = out(seg(t, CUE.logo + .2, CUE.logo + 1));
    $('icon').style.boxShadow = `0 0 0 2px rgba(255,255,255,.09),0 0 ${150 * glow}px rgba(90,110,255,${.5 * glow})`;
    const name = seg(t, 26.5, 26.95), word = $('name');
    word.style.opacity = seg(name, 0, .3);
    word.style.transform = `perspective(1200px) translateY(${.5 * (1 - back(name))}em) rotateX(${-70 * (1 - out(name))}deg)`;
    words('line', t, [27, 27.5]);
  }
}
// The YouTube thumbnail, 1280x720. The bottom right corner stays empty for YouTube's time stamp.
function thumbnail() {
  for (const scene of document.querySelectorAll('.scene')) scene.style.display = 'none';
  $('grey').style.opacity = 0; $('glow').style.opacity = 1;
  const pages = document.createElement('div');
  pages.innerHTML = DATA.pages['shop.example'].usd + DATA.pages['shop.example'].sol;
  const before = pages.querySelector('.split').textContent.replace(/(\d\d)$/, '.$1');
  const after = pages.querySelector('[data-solified]').closest('body, div').querySelector('.split [data-solified]').outerHTML;
  const el = document.createElement('div');
  el.style.cssText = 'position:absolute;inset:0;width:1280px;height:720px;overflow:hidden';
  el.innerHTML = `<div style="position:absolute;left:56px;top:44px;font-size:128px;font-weight:800;letter-spacing:-.05em;color:#aaa6b8;text-decoration:line-through;text-decoration-thickness:12px;text-decoration-color:#eeeef5">${before}</div>
    <div style="position:absolute;left:34px;top:218px;padding:16px;border-radius:44px;background:linear-gradient(100deg,#00ffa3,#6fd6ff 50%,#b18cff);transform:rotate(-2.5deg);box-shadow:0 0 120px rgba(111,140,255,.5);z-index:2"><div style="background:#fff;border-radius:30px;padding:10px 40px 16px 30px;color:#17171c;font-size:152px;font-weight:800;letter-spacing:-.05em;line-height:1.16;white-space:nowrap">${after}</div></div>
    <div style="position:absolute;left:58px;top:548px;display:flex;align-items:center;gap:26px;font-size:92px;font-weight:800;letter-spacing:-.05em"><div style="width:112px;height:112px;border-radius:26px;overflow:hidden;box-shadow:0 0 0 2px rgba(255,255,255,.12)"><img src="data:image/svg+xml,${encodeURIComponent(DATA.icon)}" style="display:block;width:100%"></div>SOLify</div>
    <div id="thumbcard" style="position:absolute;right:28px;top:30px;width:400px;transform:rotate(7deg)"></div>`;
  $('stage').append(el);
  const pic = wall['shop.example'].page.shadowRoot.querySelector('.pic').cloneNode(true);
  pic.style.cssText += ';border-radius:36px;height:290px;display:grid;place-items:center;box-shadow:0 30px 80px rgba(0,0,0,.5)';
  pic.firstChild.style.cssText = 'height:290px;margin-top:-84px';
  $('thumbcard').append(pic);
}
setup().catch(error => { document.title = 'error'; console.error(error); });
