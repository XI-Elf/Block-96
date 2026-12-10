// Pixel golden test: renders fixed scenes with virtual time and a seeded Math.random, and compares a hash of the canvas
// with tests/golden.json. Use it before and after refactors that must not change the picture.
//   GOLDEN_SERVE=dist node tests/golden.js   check the built bundle (npm run build first)
//   node tests/golden.js            compare with tests/golden.json
//   node tests/golden.js --write    (re)write tests/golden.json
const { chromium } = require('playwright'); const { spawn } = require('child_process'); const fs = require('fs'), path = require('path'), crypto = require('crypto');
const ROOT = path.resolve(process.env.B96_ROOT || path.join(__dirname, '..')), SERVE = path.resolve(ROOT, process.env.GOLDEN_SERVE || '.'), PORT = process.env.GOLDEN_PORT || '8771', FILE = path.join(ROOT, 'tests', 'golden.json');
const SCENES = [ // [name, query, keys held, frames]
  ['night-start', 'seed=31337', [], 150], ['night-run', 'seed=31337', ['KeyD', 'ShiftLeft'], 240], ['day-street', 'seed=777&hour=13', [], 150], ['dusk-walk', 'seed=4242&hour=17.5', ['KeyS'], 200], ['dawn-flashlight', 'seed=99&hour=9.5', ['KeyW'], 200] ];
(async () => {
  const srv = spawn('python3', ['-m', 'http.server', PORT, '-d', SERVE], { stdio: 'ignore' }); await new Promise(r => setTimeout(r, 800));
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] }); const out = {}, errors = [];
  try {
    for (const [name, q, keys, frames] of SCENES) {
      const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
      if (process.env.GOLDEN_DIAG) { page.on('console', m => console.log('CONS ' + name + ' ' + m.type() + ' ' + m.text().slice(0, 200))); page.on('requestfailed', r => console.log('REQFAIL ' + name + ' ' + r.url())); page.on('response', r => { if (r.status() >= 400) console.log('HTTP' + r.status() + ' ' + name + ' ' + r.url()); }); }
      page.on('pageerror', e => errors.push(name + ': ' + e.message));
      if (process.env.GOLDEN_NOTEXT) await page.addInitScript(() => { const P = CanvasRenderingContext2D.prototype; P.fillText = P.strokeText = function () {}; });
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
      out[name] = crypto.createHash('sha1').update(png).digest('hex').slice(0, 16);
      if (process.env.GOLDEN_DIAG) { const th = await page.evaluate(() => { const c = document.querySelector('canvas'), t = document.createElement('canvas'); t.width = 48; t.height = 27; const x = t.getContext('2d'); x.drawImage(c, 0, 0, 48, 27); const d = x.getImageData(0, 0, 48, 27).data; let s = ''; for (let i = 0; i < d.length; i += 4) s += ((d[i] + d[i+1] + d[i+2]) / 3 | 0).toString(16).padStart(2, '0'); return s; }); console.log('DIAG ' + name + ' ' + out[name] + ' ' + th); const jp = await page.evaluate(() => { const c = document.querySelector('canvas'), t = document.createElement('canvas'); t.width = 320; t.height = 180; t.getContext('2d').drawImage(c, 0, 0, 320, 180); return t.toDataURL('image/jpeg', 0.6).split(',')[1]; }); console.log('JPG ' + name + ' ' + jp); }
      if (process.env.GOLDEN_SHOTS) fs.writeFileSync(path.join(process.env.GOLDEN_SHOTS, name + '.png'), Buffer.from(png.split(',')[1], 'base64'));
      await page.close();
    }
  } finally { await browser.close(); srv.kill(); }
  if (process.argv.includes('--write')) { fs.writeFileSync(FILE, JSON.stringify(out, null, 1) + '\n'); console.log('written', out); process.exit(errors.length ? 1 : 0); }
  const gold = JSON.parse(fs.readFileSync(FILE, 'utf8')); let bad = 0;
  for (const k of Object.keys(out)) { const ok = gold[k] === out[k]; if (!ok) bad++; console.log((ok ? 'ok   ' : 'FAIL ') + 'golden ' + k + ' ' + out[k] + (ok ? '' : ' (expected ' + gold[k] + ')')); }
  if (errors.length) { bad++; console.log('FAIL page errors', errors.slice(0, 3)); }
  console.log(`\n${Object.keys(out).length - bad} passed, ${bad} failed`); process.exit(bad ? 1 : 0);
})();
