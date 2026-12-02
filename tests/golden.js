// Pixel golden test: renders fixed scenes with virtual time and a seeded Math.random, and compares a hash of the canvas
// with tests/golden.json. Use it before and after refactors that must not change the picture.
//   GOLDEN_SERVE=dist node tests/golden.js   check the built bundle (npm run build first)
//   node tests/golden.js            compare with tests/golden.json
//   node tests/golden.js --write    (re)write tests/golden.json
const { chromium } = require('playwright'); const { spawn } = require('child_process'); const fs = require('fs'), path = require('path'), crypto = require('crypto');
const ROOT = path.resolve(process.env.B96_ROOT || path.join(__dirname, '..')), SERVE = path.resolve(ROOT, process.env.GOLDEN_SERVE || '.'), PORT = process.env.GOLDEN_PORT || '8771', FILE = path.join(ROOT, 'tests', 'golden.json');
// Pixel hashes differ between machines (GPU/software raster, fonts, Chromium build), so the check compares a 40x22 block-averaged thumbnail with a tolerance.
// A block counts as changed when any channel moves by more than BLOCK_TOL (0-255); a scene fails when more than MAX_BAD_BLOCKS blocks changed or when the mean absolute difference exceeds MEAN_TOL.
// Moving a door, a prop or a mob changes many blocks by a lot; antialiasing noise changes few blocks by a little.
const GRID = [40, 22], BLOCK_TOL = +(process.env.GOLDEN_BLOCK_TOL || 24), MAX_BAD_BLOCKS = +(process.env.GOLDEN_MAX_BAD_BLOCKS || 6), MEAN_TOL = +(process.env.GOLDEN_MEAN_TOL || 2.0);
const SCENES = [ // [name, query, keys held, frames]
  ['night-start', 'seed=31337', [], 150], ['night-run', 'seed=31337', ['KeyD', 'ShiftLeft'], 240], ['day-street', 'seed=777&hour=13', [], 150], ['dusk-walk', 'seed=4242&hour=17.5', ['KeyS'], 200], ['dawn-flashlight', 'seed=99&hour=9.5', ['KeyW'], 200] ];
(async () => {
  const srv = spawn('python3', ['-m', 'http.server', PORT, '-d', SERVE], { stdio: 'ignore' }); await new Promise(r => setTimeout(r, 800));
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] }); const out = {}, errors = [];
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
      const sig = await page.evaluate(([G]) => { // block-averaged RGB thumbnail: immune to per-pixel antialiasing and font differences between machines
        const c = document.querySelector('canvas'), w = c.width, h = c.height, t = document.createElement('canvas'); t.width = w; t.height = h; const x = t.getContext('2d'); x.drawImage(c, 0, 0);
        const d = x.getImageData(0, 0, w, h).data, bw = Math.floor(w / G[0]), bh = Math.floor(h / G[1]), o = [];
        for (let by = 0; by < G[1]; by++) for (let bx = 0; bx < G[0]; bx++) { let r = 0, g = 0, b = 0, n = 0; for (let y = by * bh; y < (by + 1) * bh; y++) for (let xx = bx * bw; xx < (bx + 1) * bw; xx++) { const i = (y * w + xx) * 4; r += d[i]; g += d[i + 1]; b += d[i + 2]; n++; } o.push(Math.round(r / n), Math.round(g / n), Math.round(b / n)); }
        return o; }, [GRID]);
      out[name] = { hash: crypto.createHash('sha1').update(png).digest('hex').slice(0, 16), sig: Buffer.from(sig).toString('base64') };
      if (process.env.GOLDEN_SHOTS) fs.writeFileSync(path.join(process.env.GOLDEN_SHOTS, name + '.png'), Buffer.from(png.split(',')[1], 'base64'));
      await page.close();
    }
  } finally { await browser.close(); srv.kill(); }
  if (process.env.GOLDEN_OUT) fs.writeFileSync(process.env.GOLDEN_OUT, JSON.stringify(out, null, 1) + '\n');
  if (process.argv.includes('--write')) { fs.writeFileSync(FILE, JSON.stringify(out, null, 1) + '\n'); console.log('written', Object.keys(out).join(', ')); process.exit(errors.length ? 1 : 0); }
  const gold = JSON.parse(fs.readFileSync(FILE, 'utf8')); let bad = 0;
  for (const k of Object.keys(out)) {
    const g = gold[k], o = out[k]; let ok = false, info = '';
    if (g && g.hash === o.hash) { ok = true; info = 'exact'; }
    else if (g && g.sig) { const a = Buffer.from(g.sig, 'base64'), b = Buffer.from(o.sig, 'base64'); let bb = 0, sum = 0; for (let i = 0; i < a.length; i += 3) { let m = 0; for (let c = 0; c < 3; c++) { const df = Math.abs(a[i + c] - b[i + c]); sum += df; if (df > m) m = df; } if (m > BLOCK_TOL) bb++; } const mean = sum / a.length; ok = bb <= MAX_BAD_BLOCKS && mean <= MEAN_TOL; info = `${ok ? 'within tolerance' : 'DIFFERS'}: ${bb} blocks over ${BLOCK_TOL}, mean diff ${mean.toFixed(2)} (limits ${MAX_BAD_BLOCKS} / ${MEAN_TOL})`; }
    else info = 'no baseline';
    if (!ok) bad++; console.log((ok ? 'ok   ' : 'FAIL ') + 'golden ' + k + ' ' + o.hash + ' ' + info);
  }
  if (errors.length) { bad++; console.log('FAIL page errors', errors.slice(0, 3)); }
  console.log(`\n${Object.keys(out).length - bad} passed, ${bad} failed`); process.exit(bad ? 1 : 0);
})();
