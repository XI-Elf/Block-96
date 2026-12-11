// Pixel golden test: renders fixed scenes with virtual time and a seeded Math.random, and compares a hash of the canvas
// with tests/golden.json. Use it before and after refactors that must not change the picture.
//   GOLDEN_SERVE=dist node tests/golden.js   check the built bundle (npm run build first)
//   node tests/golden.js            compare with tests/golden.json
//   node tests/golden.js --write    (re)write tests/golden.json
// A scene passes if its exact hash matches, or (other machines: CPU/Skia rasteriser differences move anti-aliased edges, e.g. the 1.5 px aim line)
// if the 32x18 block-averaged picture is within tolerance (max block diff <= BLOCK_TOL, mean diff <= MEAN_TOL). GOLDEN_STRICT=1 requires the exact hash.
const { chromium } = require('playwright'); const { spawn } = require('child_process'); const fs = require('fs'), path = require('path'), crypto = require('crypto');
const ROOT = path.resolve(process.env.B96_ROOT || path.join(__dirname, '..')), SERVE = path.resolve(ROOT, process.env.GOLDEN_SERVE || '.'), PORT = process.env.GOLDEN_PORT || '8771', FILE = path.join(ROOT, 'tests', 'golden.json');
const BW = 32, BH = 18, BLOCK_TOL = 4, MEAN_TOL = 0.5; // block grid and tolerance of the fallback comparison (channel values 0..255)
const SCENES = [ // [name, query, keys held, frames]
  ['night-start', 'seed=31337', [], 150], ['night-run', 'seed=31337', ['KeyD', 'ShiftLeft'], 240], ['day-street', 'seed=777&hour=13', [], 150], ['dusk-walk', 'seed=4242&hour=17.5', ['KeyS'], 200], ['dawn-flashlight', 'seed=99&hour=9.5', ['KeyW'], 200] ];
(async () => {
  const srv = spawn('python3', ['-m', 'http.server', PORT, '-d', SERVE], { stdio: 'ignore' }); await new Promise(r => setTimeout(r, 800));
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] }); const out = {}, thumbs = {}, errors = [];
  try {
    for (const [name, q, keys, frames] of SCENES) {
      const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
      page.on('pageerror', e => errors.push(name + ': ' + e.message));
      await page.addInitScript(() => { // virtual time and seeded random: the same inputs give the same frames
        let seed = 123456789; Math.random = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
        let T = 1000; const cbs = []; performance.now = () => T; Date.now = () => 1700000000000 + T;
        window.requestAnimationFrame = (cb) => { cbs.push(cb); return cbs.length; }; window.__adv = (n) => { for (let i = 0; i < n; i++) { T += 1000 / 60; const run = cbs.splice(0); for (const cb of run) cb(T); } };
      });
      await page.goto(`http://127.0.0.1:${PORT}/?${q}`, { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => window.B96_READY === true, null, { timeout: 60000, polling: 100 }); // modules/loader.js finished (rAF is mocked here, so poll by timer)
      await page.evaluate(() => window.__adv(5)); await page.locator('#start').click(); await page.evaluate(() => window.__adv(5));
      await page.evaluate(() => document.querySelector('#gangGo').click()); await page.evaluate(() => window.__adv(60));
      for (const k of keys) await page.keyboard.down(k);
      for (let i = 0; i < frames; i += 30) await page.evaluate(() => window.__adv(30));
      for (const k of keys) await page.keyboard.up(k);
      await page.evaluate(() => window.__adv(2));
      const png = await page.evaluate(() => document.querySelector('canvas').toDataURL('image/png'));
      thumbs[name] = await page.evaluate(([bw, bh]) => { const c = document.querySelector('canvas'), x = document.createElement('canvas'); x.width = c.width; x.height = c.height; const g = x.getContext('2d'); g.drawImage(c, 0, 0); const w = c.width / bw, h = c.height / bh, d = g.getImageData(0, 0, c.width, c.height).data; let s = ''; for (let by = 0; by < bh; by++) for (let bx = 0; bx < bw; bx++) { const sum = [0, 0, 0]; for (let y = by * h; y < (by + 1) * h; y++) for (let xx = bx * w; xx < (bx + 1) * w; xx++) { const i = (y * c.width + xx) * 4; sum[0] += d[i]; sum[1] += d[i + 1]; sum[2] += d[i + 2]; } for (const v of sum) s += Math.round(v / (w * h)).toString(16).padStart(2, '0'); } return s; }, [BW, BH]);
      out[name] = crypto.createHash('sha1').update(png).digest('hex').slice(0, 16);
      if (process.env.GOLDEN_SHOTS) fs.writeFileSync(path.join(process.env.GOLDEN_SHOTS, name + '.png'), Buffer.from(png.split(',')[1], 'base64'));
      await page.close();
    }
  } finally { await browser.close(); srv.kill(); }
  if (process.argv.includes('--write')) { fs.writeFileSync(FILE, JSON.stringify(Object.fromEntries(Object.keys(out).map(k => [k, { hash: out[k], blocks: thumbs[k] }])), null, 1) + '\n'); console.log('written', out); process.exit(errors.length ? 1 : 0); }
  const gold = JSON.parse(fs.readFileSync(FILE, 'utf8')); let bad = 0;
  for (const k of Object.keys(out)) { const g = gold[k] && typeof gold[k] === 'object' ? gold[k] : { hash: gold[k] }; let ok = g.hash === out[k], note = '';
    if (!ok && g.blocks && !process.env.GOLDEN_STRICT) { const A = Buffer.from(g.blocks, 'hex'), B = Buffer.from(thumbs[k], 'hex'); let mx = 0, sum = 0; for (let i = 0; i < A.length; i++) { const d = Math.abs(A[i] - B[i]); mx = Math.max(mx, d); sum += d; } const mean = sum / A.length; ok = mx <= BLOCK_TOL && mean <= MEAN_TOL; note = ` (hash differs, blocks: max ${mx}, mean ${mean.toFixed(3)}; tolerance ${BLOCK_TOL}/${MEAN_TOL})`; }
    if (!ok) bad++; console.log((ok ? 'ok   ' : 'FAIL ') + 'golden ' + k + ' ' + out[k] + note + (ok || !note ? (ok ? '' : ' (expected ' + g.hash + ')') : '')); }
  if (errors.length) { bad++; console.log('FAIL page errors', errors.slice(0, 3)); }
  console.log(`\n${Object.keys(out).length - bad} passed, ${bad} failed`); process.exit(bad ? 1 : 0);
})();
