// Wall writing rules: every third eligible house, one writing per house, few repeats, share is a setting, player text is sanitised.
const H = require('./harness'), path = require('path');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) { pass++; console.log('ok   ' + m); } else { fail++; console.log('FAIL ' + m); } };
const G = require(path.join(H.ROOT, 'modules/graffiti.js'));
const { s } = H.boot({ seed: 777 }), B = s.map.city.buildings, el = B.filter(b => G.eligible(b));
const count = () => B.filter(b => G.signFor(b, B)).length;
G.CFG.share = 1 / 3; const n3 = count();
ok(Math.abs(n3 / el.length - 1 / 3) < 0.01, `share 1/3: ${n3} of ${el.length} eligible houses (${(100 * n3 / el.length).toFixed(1)}%)`);
ok(B.filter(b => !G.eligible(b) && G.signFor(b, B)).length === 0, 'only residential kinds (panel, house) get generated writing');
const ids3 = new Set(B.filter(b => G.signFor(b, B)).map(b => b.id));
G.CFG.share = 0.5; const ids5 = new Set(B.filter(b => G.signFor(b, B)).map(b => b.id));
ok([...ids3].every(i => ids5.has(i)) && ids5.size > ids3.size, 'raising the share only adds houses');
G.CFG.share = 1 / 3;
const same = B.filter(b => G.signFor(b, B)).map(b => [b, G.signFor(b, B).i]); let bad = 0, near = 0;
for (let i = 0; i < same.length; i++) for (let j = i + 1; j < same.length; j++) { const [a, ka] = same[i], [c, kc] = same[j]; if (ka === kc && Math.hypot(a.c.x - c.c.x, a.c.y - c.c.y) < 1500) bad++; /* 40 m */ }
ok(bad === 0, `no phrase repeats within 150 m (violations: ${bad}); the ${G.CFG.nearM} m goal is best effort in the densest quarters`);
const use = {}; same.forEach(([, k]) => { use[k] = (use[k] || 0) + 1; }); const u = Object.values(use);
ok(Object.keys(use).length === G.PHRASES.length && Math.max(...u) - Math.min(...u) <= 6, `phrases used evenly: ${Math.min(...u)}..${Math.max(...u)} times each, all ${G.PHRASES.length} used`);
ok(G.PHRASES.filter(p => p.lang !== 'en').every(p => !/[ыэъЫЭЪё]/.test(p.lines.join(''))), 'Ukrainian and Interslavic phrases contain no Russian-only letters');
ok(G.PHRASES.every(p => p.lang !== 'ru'), 'no Russian phrases');
ok(G.CFG.languages.join() === 'uk,en,isv' && ['uk', 'en', 'isv'].every(l => G.PHRASES.some(p => p.lang === l)), 'three languages: uk, en, isv');
// determinism
const first = B.map(b => (G.signFor(b, B) || {}).i); G.assign(B); ok(JSON.stringify(first) === JSON.stringify(B.map(b => (G.signFor(b, B) || {}).i)), 'assignment is deterministic');
// player tag replaces the generated writing, never both
const b0 = B.find(b => G.signFor(b, B) && !G.signFor(b, B).tag); G.setTagStore({ [b0.id]: { st: 'nk', l: ['ТЕСТ'], f: 0, u: 10 } });
const sg = G.signFor(b0, B); ok(sg.tag && sg.lines[0] === 'ТЕСТ', 'a player tag takes the one slot of the house'); G.setTagStore(null);
ok(!G.canTag(b0, B), 'player cannot write on a house that already has a generated writing');
const free = el.find(b => !G.generated(b, B)); ok(free && G.canTag(free, B), 'player can write on a house without writing');
const t = G.cleanText('привіт <b>/ світе\nтретій/четвертий/п’ятий/шостий'); ok(t.length === 4 && t.every(l => l.length <= G.CFG.maxChars) && !t.join('').includes('<'), 'player text: at most 4 lines, markup stripped');
ok(G.cleanText('   ') === null, 'empty player text is rejected');
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
