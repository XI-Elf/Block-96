// v82: closed stairwell. Panel blocks have a stairs flight; E next to it reports that upper floors are not reachable. node tests/stairs.test.js
const H = require('./harness');
let pass = 0, fail = 0; const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? 'ok   ' : 'FAIL ') + m); };
const h = H.boot({ hour: 12 }), HS = h.w.WL_HOUSES_SIM, CT = h.s.map.city;
const withStairs = CT.buildings.filter(b => b.int && b.int.furn.some(f => f.kind === 'stairs'));
ok(withStairs.length > 20, 'buildings with a stairs flight: ' + withStairs.length + ' (all panels expected)');
ok(withStairs.every(b => b.kind === 'panel' || b.kind === 'civic'), 'stairs exist only in panel and civic buildings');
let tested = 0, said = 0, nulls = 0;
for (const b of withStairs.slice(0, 40)) {
  const I = b.int, f = I.furn.find(q => q.kind === 'stairs'), F = I.fr, P = HS.P, lx = (f.x0 + f.x1) / 2, ly = (f.y0 + f.y1) / 2;
  const x = F.c.x + (F.ux * lx + F.vx * ly) * P, y = F.c.y + (F.uy * lx + F.vy * ly) * P;
  h.p.x = x; h.p.y = y; tested++;
  ok(!!HS.stairsNear(h.s, h.p), 'stairsNear finds the flight at its centre (' + b.id + ')') ; if (tested >= 3) break;
}
h.p.x = -5000; h.p.y = -5000; ok(!HS.stairsNear(h.s, h.p), 'no stairs far from any building');
// E next to a flight with no door or window within reach: the message, nothing else
let got = null;
for (const b of withStairs) { const I = b.int, f = I.furn.find(q => q.kind === 'stairs'), F = I.fr, P = HS.P, lx = (f.x0 + f.x1) / 2, ly = (f.y0 + f.y1) / 2; h.p.x = F.c.x + (F.ux * lx + F.vx * ly) * P; h.p.y = F.c.y + (F.uy * lx + F.vy * ly) * P; { const r = HS.use(h.s, h.p); if (r) { got = r; break; } } }
ok(got && got.ok === false && /Лестница/.test(got.text), 'E at a stairs flight away from doors: "' + (got && got.text) + '"');
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
