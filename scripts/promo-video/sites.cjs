// More made-up sites, for the moment in the video when every price flips at once.
// They only exist as text for the real extension to convert. No real brands.
const {SITES, FONT} = require('../render-store-images.cjs');

const svg = body => `<svg viewBox="0 0 200 150">${body}</svg>`;
const leaf = (x, y, r, fill) => `<path transform="translate(${x} ${y}) rotate(${r})" d="M0 0C-20-18-20-50 0-70C20-50 20-18 0 0Z" fill="${fill}"/>`;
const pot = fill => `<path d="M72 98h56l-7 40a6 6 0 0 1-6 5H85a6 6 0 0 1-6-5z" fill="${fill}"/>`;
const sock = (a, b) => svg(`<path d="M82 22h42v62c0 8-3 14-9 19l-25 24a20 20 0 0 1-29-27l21-24z" fill="${a}"/><path d="M82 22h42v15H82z" fill="${b}"/><path d="M82 52h42v9H82zM82 70h42v5H82z" fill="${b}" opacity=".7"/>`);
const cabin = (wall, roof) => svg(`<path d="M0 118h200v32H0z" fill="#fff" opacity=".28"/><path d="M56 72h88v56H56z" fill="${wall}"/><path d="M44 78 100 30l56 48z" fill="${roof}"/><path d="M90 92h20v36H90z" fill="${roof}"/><path d="M118 88h16v14h-16zM66 88h16v14H66z" fill="#ffe9a8"/><path d="M22 118 36 70l14 48zM154 118l12-40 12 40z" fill="#1f5a47"/>`);
const ART = {
  fern: svg([-60, -35, -12, 12, 35, 60].map((r, i) => leaf(100, 100, r, i % 2 ? '#2f8a57' : '#46a96f')).join('') + pot('#c9643f')),
  cactus: svg('<rect x="82" y="26" width="36" height="80" rx="18" fill="#3b9a63"/><path d="M82 78H70a10 10 0 0 1-10-10V56M118 66h12a10 10 0 0 0 10-10V46" fill="none" stroke="#3b9a63" stroke-width="13" stroke-linecap="round"/><circle cx="100" cy="24" r="8" fill="#ff7fa8"/>' + pot('#5b5bd6')),
  sprout: svg(leaf(100, 100, -48, '#57b87b') + leaf(100, 100, 48, '#2f8a57') + '<path d="M97 60h6v42h-6z" fill="#2f8a57"/>' + pot('#e0a13a')),
  mug: svg('<path d="M126 58h14a20 20 0 0 1 0 40h-14" fill="none" stroke="#fff4e6" stroke-width="10"/><path d="M54 46h76v56a22 22 0 0 1-22 22H76a22 22 0 0 1-22-22z" fill="#fff4e6"/><ellipse cx="92" cy="47" rx="38" ry="8" fill="#5a2f1b"/><path d="M80 30c-6-8 6-12 0-20M102 30c-6-8 6-12 0-20" fill="none" stroke="#fff4e6" stroke-width="5" stroke-linecap="round" opacity=".7"/>'),
  bike: svg('<g fill="none" stroke="#1d2440" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"><circle cx="52" cy="100" r="29"/><circle cx="148" cy="100" r="29"/><path stroke="#ff5a3c" d="M52 100 78 56h52l18 44M78 56l22 44h-48M130 56l-30 44"/><path d="M70 46h18M130 56l-5-18h16"/></g>'),
  lamp: svg('<path d="M66 70 82 24h36l16 46z" fill="#ffd36b"/><path d="M97 70h6v58h-6z" fill="#5b4a7a"/><rect x="74" y="126" width="52" height="8" rx="4" fill="#5b4a7a"/><path d="M58 126 66 74h68l8 52z" fill="#ffd36b" opacity=".18"/>')
};
const top = (name, note) => `<header><b>${name}</b><span>${note}</span></header>`;
const base = (bg, ink, extra) => `<style>${FONT}
  body{background:${bg};color:${ink};padding:0 40px}
  header{display:flex;justify-content:space-between;align-items:center;height:78px;font-size:18px}header b{font-size:29px;font-weight:800;letter-spacing:-.04em}header span{opacity:.75}
  h2{font-size:24px;letter-spacing:-.02em;line-height:1.2}.price{font-weight:800;font-size:46px;letter-spacing:-.04em;white-space:nowrap;line-height:1.2}
  .pic{border-radius:18px;display:grid;place-items:center;overflow:hidden}${extra}</style>`;
const grid = 'main{display:grid;grid-template-columns:repeat(3,1fr);gap:22px}.pic{height:300px;margin-bottom:18px}.pic svg{height:230px}h2{margin-bottom:6px}.price{font-size:42px}.note{font-size:19px;margin-top:8px;opacity:.8}';
const tile = (art, from, to, name, price, note) => `<article><div class="pic" style="background:linear-gradient(140deg,${from},${to})">${art}</div><h2>${name}</h2><p class="price">${price}</p><p class="note">${note}</p></article>`;

module.exports = {
  ...SITES,
  'plants.example': base('#f3fbf3', '#12291c', grid) + top('Potted Nonsense', 'Free pot over $60')
    + `<main>${tile(ART.fern, '#d8f3dc', '#95d5a8', 'Dramatic fern', '$24.00', 'Pot sold for $12')}${tile(ART.cactus, '#ffe5ec', '#ffb3c6', 'Hug-proof cactus', '$18.50', 'Two for $32')}${tile(ART.sprout, '#fff1cf', '#ffd97d', 'Tiny optimist', '$9.99', 'Was $14.99')}</main>`,
  'cabins.example': base('#fff', '#17171c', grid) + top('Naptime Cabins', 'Weekend stays from $142')
    + `<main>${tile(cabin('#b5754a', '#5a3524'), '#ffd9b8', '#f79d65', 'Sleepy Pines', '$184', 'per night')}${tile(cabin('#e8e3f5', '#5949a8'), '#cfd9ff', '#8c9eff', 'Snore Lodge', '$239', 'per night')}${tile(cabin('#d64545', '#7a1f2b'), '#c5f0f5', '#6cc5d6', 'The Long Nap', '$142', 'per night')}</main>`,
  'plans.example': base('#12132a', '#f1f1ff', `header{margin-bottom:26px}main{display:grid;grid-template-columns:repeat(3,1fr);gap:22px}article{background:#1f2145;border-radius:22px;padding:30px 26px;height:460px}article:nth-child(2){background:#4a46d8}
    .price{font-size:44px;margin:16px 0 4px}p{font-size:20px;line-height:1.7;opacity:.9}.price{opacity:1;line-height:1.2}`) + top('Cloudish', 'Storage for your storage')
    + `<main>${[['Small cloud', '$9', '1 cloud'], ['Medium cloud', '$29', '12 clouds'], ['Weather', '$99', 'All the clouds']].map(([n, p, c]) => `<article><h2>${n}</h2><p class="price">${p}</p><p>a month</p><p style="margin-top:24px">${c}<br>Gentle rain<br>Silver lining</p></article>`).join('')}</main>`,
  'mugs.example': base('#c4552d', '#fff4e6', `main{display:grid;grid-template-columns:1fr 1fr;gap:30px;align-items:center;height:520px}.pic svg{height:430px}.pic{height:480px;background:#a63f1b}h2{font-size:50px;line-height:1.05;letter-spacing:-.045em}.price{font-size:70px;margin-top:20px}p{font-size:22px;margin-top:12px}`) + top('Extremely Mug', 'Shipping is $4.95')
    + `<main><div class="pic">${ART.mug}</div><div><h2>A mug with only one job</h2><p class="price">$16.75</p><p>Set of four, $58</p></div></main>`,
  'bikes.example': base('#e6ecff', '#1d2440', `main{display:grid;grid-template-columns:1.15fr 1fr;gap:34px;align-items:center;height:520px}.pic svg{height:360px}.pic{height:480px;background:#fff}h2{font-size:48px;line-height:1.05;letter-spacing:-.045em}.price{font-size:68px;margin-top:20px}p{font-size:22px;margin-top:12px}`) + top('Wobble Bicycles', 'Tune-ups from $45')
    + `<main><div class="pic">${ART.bike}</div><div><h2>The Slightly Faster</h2><p class="price">$1,299.99</p><p>Bell included. Spare bell, $15</p></div></main>`,
  'socks.example': base('#fff7d6', '#2a2208', grid) + top('Only Left Socks', 'Join for $6 a month')
    + `<main>${tile(sock('#ff6f61', '#fff'), '#ffe3df', '#ffc2ba', 'Loud socks', '$12.00', 'Three pairs, $30')}${tile(sock('#3d5af1', '#ffd23f'), '#dfe5ff', '#b4c1ff', 'Louder socks', '$14.00', 'Three pairs, $36')}${tile(sock('#1fab89', '#0b3d31'), '#d7f7ea', '#9de6c8', 'Quiet socks', '$11.50', 'Three pairs, $28')}</main>`,
  'tickets.example': base('#1b0f2e', '#fbeeff', `article{display:flex;align-items:center;gap:26px;border-top:2px solid #3d2a5c;height:128px}article .day{font-size:34px;font-weight:800;color:#ff9ce9;width:120px}article h2{flex:1;font-size:29px}article h2 small{display:block;font-size:19px;opacity:.7;font-weight:500;margin-top:4px}`) + top('Front Row-ish', 'Fees from $3.50')
    + `<main>${[['Fri 8', 'The Polite Drummers', 'Teapot Hall', '$48.00'], ['Sat 9', 'Accordion Night', 'The Shed', '$22.50'], ['Sun 10', 'Silent Karaoke', 'Library, floor 2', '$15.00'], ['Tue 12', 'Loud Ballet', 'Teapot Hall', '$75.00']].map(([d, n, v, p]) => `<article><span class="day">${d}</span><h2>${n}<small>${v}</small></h2><p class="price">${p}</p></article>`).join('')}</main>`,
  'lamps.example': base('#efe9fb', '#2b2140', `main{display:grid;grid-template-columns:1fr 1fr;gap:30px;align-items:center;height:520px}.pic svg{height:430px}.pic{height:480px;background:#2b2140}h2{font-size:50px;line-height:1.05;letter-spacing:-.045em}.price{font-size:70px;margin-top:20px}p{font-size:22px;margin-top:12px}`) + top('Dim & Sons', 'Bulbs from $3.99')
    + `<main><div><h2>Lamp, but cozy</h2><p class="price">$64.00</p><p>Was $89.00</p></div><div class="pic">${ART.lamp}</div></main>`,
  // Only read for its one price, in each precision mode.
  'hundred.example': `<style>${FONT}</style><p>$100</p>`
};
// Another name, because Ledger is a real wallet brand. Line breaks so that nothing rewraps while a price is changing.
module.exports['news.example'] = SITES['ledger.example'].replace('THE LEDGER', 'THE MORNING CRUMB')
  .replace(' to build', '<br>to build')
  .replace(', with a companion', ',<br>with a companion').replace(' A spare crumb', '<br>A spare crumb');
delete module.exports['ledger.example'];
