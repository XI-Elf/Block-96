// Checks the sim/ and client/ module layout: every part is loaded exactly once, in dependency order, and parses.
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.resolve(process.env.B96_ROOT || path.join(__dirname, '..'));
let pass = 0, fail = 0; const ok = (c, m) => { if (c) { pass++; console.log('ok   ' + m); } else { fail++; console.log('FAIL ' + m); } };
const loader = fs.readFileSync(path.join(ROOT, 'modules/loader.js'), 'utf8');
const scripts = [...loader.match(/const SCRIPTS = \[([\s\S]*?)\];/)[1].matchAll(/'([^']+)'/g)].map(m => m[1]);
for (const [dir, entry] of [['sim', 'sim.js'], ['client', 'game.js']]) {
  const files = fs.readdirSync(path.join(ROOT, dir)).filter(f => f.endsWith('.js')).map(f => dir + '/' + f);
  const loaded = scripts.filter(s => s.startsWith(dir + '/'));
  ok(files.length > 0 && files.every(f => loaded.filter(l => l === f).length === 1), dir + '/: every file is in loader SCRIPTS exactly once');
  ok(loaded.every(l => files.includes(l)), dir + '/: loader SCRIPTS lists no missing file');
  const last = Math.max(...loaded.map(l => scripts.indexOf(l)));
  ok(scripts.indexOf(entry) > last, entry + ' loads after all ' + dir + '/ parts');
  for (const f of files) { let good = true; try { new vm.Script(fs.readFileSync(path.join(ROOT, f), 'utf8'), { filename: f }); } catch (e) { good = false; console.log(f, e.message); } ok(good, f + ' parses'); }
}
const H = fs.readFileSync(path.join(ROOT, 'tests/harness.js'), 'utf8');
for (const f of fs.readdirSync(path.join(ROOT, 'sim')).filter(f => f.endsWith('.js'))) ok(H.includes("'" + f.replace(/\.js$/, '') + "'"), 'harness SIM_PARTS has ' + f);
console.log('\n' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
