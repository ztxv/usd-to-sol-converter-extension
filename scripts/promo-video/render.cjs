// Renders the promo video. From the repository root:
//   node scripts/promo-video/render.cjs stills   one frame per scene, into dist/promo/
//   node scripts/promo-video/render.cjs video    the MP4 and the thumbnail, into store/video/ (needs ffmpeg)
//   node scripts/promo-video/render.cjs frame 10.6 12   single frames at those seconds
const fs = require('node:fs');
const os = require('node:os');
const {spawn, execFileSync} = require('node:child_process');
const path = require('node:path');
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const {FONT} = require('../render-store-images.cjs');
const root = path.resolve(__dirname, '..', '..');
const out = path.join(root, 'dist', 'promo');
const uri = file => 'data:image/svg+xml;base64,' + fs.readFileSync(path.join(root, file)).toString('base64');
const STILLS = {'1-you-think-in-sol': 2.6, '2-the-internet-doesnt': 6.3, '3-switch': 7.62, '3-prices-flip': 9.23, '3-all-at-once': 10.92, '3-now-it-does': 12.4,
  '4-not-just-shopping': 17, '5-precision': 22.4, '6-no-wallet': 25.2, '7-logo': 29};

async function open(browser, data) {
  const page = await browser.newPage({viewport: {width: 1920, height: 1080}});
  page.on('pageerror', error => console.error('page error:', error));
  page.on('console', message => message.type() === 'error' && console.error('page:', message.text()));
  await page.addInitScript(value => { window.DATA = value; }, data);
  await page.goto('file://' + path.join(__dirname, 'stage.html'));
  await page.addStyleTag({content: FONT.split('\n')[0]});
  await page.waitForFunction(() => document.querySelector('#stage[data-ready]'));
  return page;
}
const FPS = 30, SECONDS = 30, SAMPLES = 8; // each frame averages 8 moments over half its time: motion blur
const FAST = [7, 8, 9, 10, 13, 15, 25]; // seconds where the camera moves quickly, which take 16
const INTERMEDIATE = path.join(out, 'work');

// Frames from..to, piped straight into a lossless piece of the video.
async function piece(data, name, from, to) {
  const samples = FAST.includes(from / FPS) ? 16 : SAMPLES;
  const browser = await launch();
  const page = await open(browser, data);
  const session = await page.context().newCDPSession(page);
  const file = path.join(INTERMEDIATE, name + '.mkv');
  const ffmpeg = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', '-c:v', 'png', '-framerate', String(FPS * samples), '-i', '-',
    '-vf', `format=gbrp,tmix=frames=${samples},select='eq(mod(n\\,${samples})\\,${samples - 1})',setpts=N/${FPS}/TB`, '-r', String(FPS), '-c:v', 'ffv1', file], {stdio: ['pipe', 'inherit', 'inherit']});
  const done = new Promise((resolve, reject) => ffmpeg.on('close', code => code ? reject(new Error('ffmpeg ' + code)) : resolve(file)));
  for (let frame = from; frame < to; frame++) for (let i = 0; i < samples; i++) {
    await page.evaluate(t => render(t), (frame + i / samples / 2) / FPS);
    const {data: png} = await session.send('Page.captureScreenshot', {format: 'png', optimizeForSpeed: true});
    if (!ffmpeg.stdin.write(Buffer.from(png, 'base64'))) await new Promise(resolve => ffmpeg.stdin.once('drain', resolve));
  }
  ffmpeg.stdin.end();
  await browser.close();
  return done;
}
async function video(data) {
  const store = path.join(root, 'store', 'video');
  fs.mkdirSync(store, {recursive: true}); fs.mkdirSync(INTERMEDIATE, {recursive: true});
  const total = FPS * SECONDS, workers = os.cpus().length, step = FPS; // one-second pieces
  const files = Array(total / step);
  // ONLY=13,14 renders just those seconds again and keeps the rest; ONLY=none is for sound and thumbnail.
  const todo = process.env.ONLY === undefined ? [...files.keys()] : process.env.ONLY.split(',').filter(x => /^\d+$/.test(x)).map(Number);
  await Promise.all(Array.from({length: workers}, async () => {
    for (let i; (i = todo.shift()) !== undefined;) await piece(data, String(i).padStart(3, '0'), i * step, (i + 1) * step);
  }));
  const browser = await launch();
  const page = await open(browser, data);
  const cues = await page.evaluate(() => ({...CUE, wave: Object.values(wall).flatMap(win => win.prices).map(price => price.at).filter(at => at >= CUE.all), newsAll: news.prices.map(price => price.at)}));
  await page.evaluate(() => thumbnail());
  await page.screenshot({path: path.join(store, 'youtube-thumbnail.png'), clip: {x: 0, y: 0, width: 1280, height: 720}});
  await browser.close();
  fs.writeFileSync(path.join(INTERMEDIATE, 'sound.wav'), require('./sound.cjs')(cues, SECONDS));
  fs.writeFileSync(path.join(INTERMEDIATE, 'list.txt'), Array.from(files, (_, i) => `file '${String(i).padStart(3, '0')}.mkv'`).join('\n'));
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'concat', '-i', path.join(INTERMEDIATE, 'list.txt'), '-i', path.join(INTERMEDIATE, 'sound.wav'),
    '-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p', '-c:v', 'libx264', '-preset', 'slow', '-crf', '16', '-profile:v', 'high', '-r', String(FPS),
    '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-af', 'loudnorm=I=-15:TP=-1.5:LRA=11', '-ar', '48000', '-c:a', 'aac', '-b:a', '256k',
    '-t', String(SECONDS), '-movflags', '+faststart', path.join(store, 'solify-promo.mp4')], {stdio: 'inherit'});
  console.log('Rendered into store/video/:', fs.readdirSync(store).join(', '));
}
const launch = () => chromium.launch({executablePath: process.env.CHROMIUM_PATH, args: ['--font-render-hinting=none']});
async function main() {
  fs.mkdirSync(out, {recursive: true});
  const cache = path.join(out, 'captured.json');
  let data;
  if (process.env.REUSE && fs.existsSync(cache)) data = JSON.parse(fs.readFileSync(cache, 'utf8'));
  else fs.writeFileSync(cache, JSON.stringify(data = await require('./capture.cjs')()));
  Object.assign(data, {mark: uri('assets/solana.svg'), logo: uri('assets/logo.svg'), icon: fs.readFileSync(path.join(root, 'scripts/app-icon.svg'), 'utf8')});
  const [mode, ...times] = process.argv.slice(2);
  if (mode === 'video') return video(data);
  const browser = await launch();
  try {
    const page = await open(browser, data);
    if (mode === 'thumbnail') { await page.evaluate(() => thumbnail()); return void await page.screenshot({path: path.join(out, 'thumbnail.png'), clip: {x: 0, y: 0, width: 1280, height: 720}}); }
    const list = mode === 'frame' ? Object.fromEntries(times.map(t => [`frame-${t}`, Number(t)])) : STILLS;
    for (const [name, t] of Object.entries(list)) {
      await page.evaluate(time => render(time), t);
      await page.screenshot({path: path.join(out, name + '.png')});
    }
  } finally { await browser.close(); }
}
main().catch(error => { console.error(error); process.exit(1); });
