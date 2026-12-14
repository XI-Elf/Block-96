// v86.1: no outdoor container (crate, bin, mailbox, garage box) stands on the asphalt or the pavement band of the drawn roads.
// Run: node tests/offroad.test.js
const H = require('./harness');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) { pass++; console.log('ok   ' + m); } else { fail++; console.log('FAIL ' + m); } };
for (const seed of [12345, 31337, 777]) {
  const R = H.boot({ seed, hour: 0 }), s = R.s, CT = s.map.city, Wd = CT.world, MP = CT.MP, sc = MP / 4, cs = Wd.chunk * MP;
  const onRoad = (x, y) => { let inside = false, dmin = 1e9; for (let ky = Math.floor(y / cs) - 1; ky <= Math.floor(y / cs) + 1; ky++) for (let kx = Math.floor(x / cs) - 1; kx <= Math.floor(x / cs) + 1; kx++) { const pl = Wd.road[kx + ',' + ky]; if (!pl) continue; for (const p of pl) { let ins = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) { const xi = p[i] * sc, yi = p[i + 1] * sc, xj = p[j] * sc, yj = p[j + 1] * sc; if (((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / (yj - yi) + xi)) ins = !ins; const dx = xj - xi, dy = yj - yi, l = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((x - xi) * dx + (y - yi) * dy) / l)); dmin = Math.min(dmin, Math.hypot(xi + dx * t - x, yi + dy * t - y)); } if (ins) inside = !inside; } } return inside || dmin < 42.5; };
  const out = s.containers.filter(c => c.inb == null && c.kind !== 'car' && c.kind !== 'body');
  const bad = out.filter(c => onRoad(c.x, c.y));
  ok(bad.length === 0, `seed ${seed}: ${out.length} outdoor containers, ${bad.length} on the road or pavement` + (bad.length ? ' ' + JSON.stringify(bad.slice(0, 3).map(c => [c.kind, Math.round(c.x), Math.round(c.y)])) : ''));
  ok(s.containers.filter(c => c.key).length === 1, `seed ${seed}: exactly one evacuation key container`);
}
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
