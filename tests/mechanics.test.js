// v80 mechanics (feature flags, ON by default): thin-wall penetration, shell-by-shell shotgun reload, handheld flashlight. node tests/mechanics.test.js
const H = require('./harness');
let pass = 0, fail = 0; const log = [];
const ok = (c, m) => { if (c) pass++; else { fail++; log.push('FAIL: ' + m); } console.log((c ? 'ok   ' : 'FAIL ') + m); };
const park = (h) => { for (const o of h.s.enemies) { o.x = -9000 - o.id; o.y = -9000; } };
const spot = (h, x0, y0, clear) => { const A = h.S.API; for (let r = 0; r < 4000; r += 20) for (let k = 0; k < 16; k++) { const a = k * 0.3927, x = x0 + Math.cos(a) * r, y = y0 + Math.sin(a) * r; if (A.freeSpot(h.s, x, y, 14) && !(clear && A.wallsNear(h.s, x - clear, y - clear, x + clear, y + clear).length)) return { x, y }; } return null; };

// ---------- A. penetration ----------
function lab(seed, hour) { const h = H.boot({ hour: hour == null ? 12 : hour, seed: seed || 12345 }); h.p.hp = 1e9; park(h); const a = spot(h, h.p.x, h.p.y, 160); h.a = a; h.s.bullets = []; return h; }
function addWall(h, x, y, w, ht, kind, extra) { h.s.map.walls.push(Object.assign({ x, y, w, h: ht, kind, col: null, low: false }, extra || {})); h.s._grid = null; }
function shoot(h, wid, layers) { // a wall (list of {kind, w, extra}) 60 px in front of the muzzle, shot along +x; returns the bullet after it has passed or stopped
  const C = h.w.WL_CONFIG, def = C.WEAPONS[wid], a = h.a; let x = a.x + 60; for (const L of layers) { addWall(h, x, a.y - 80, L.w, 160, L.kind, L.extra); x += L.w + (L.gap || 0); }
  const sx = a.x, sy = a.y; h.s.bullets.push({ x: sx, y: sy, vx: def.speed, vy: 0, sp: def.speed, dist: 0, eff: def.eff, max: def.max, minDmg: def.minDmg, color: def.color, faction: 'players', owner: 'p1', dmg: def.dmg, pen: def.pen || 0, pierced: 0 });
  const bl = h.s.bullets[0]; let end = 'stopped'; for (let i = 0; i < 90; i++) { h.S.step(h.s, { p1: {} }, [], 1 / 60); h.s.events.length = 0; if (h.s.bullets.indexOf(bl) < 0) { end = 'gone'; break; } if (bl.x > x + 40) { end = 'through'; break; } }
  return { bl, end, past: bl.x > x };
}
{ const h = lab(); const C = h.w.WL_CONFIG; ok(C.FLAGS.penetration && C.FLAGS.shellReload && C.FLAGS.flashlight, 'all three flags are ON by default');
  ok(C.WEAPONS.pistol.pen === 1 && C.WEAPONS.shotgun.pen === 0.8 && C.WEAPONS.rifle.pen === 4 && C.WEAPONS.shotgun.shell === 0.5, 'weapon pen and shotgun shell time are configured'); }
{ const h = lab(); const r = shoot(h, 'pistol', [{ kind: 'wall', w: 4, extra: { part: true } }]); ok(r.end === 'through' && r.bl.pierced === 1 && r.bl.dmg < 20 && r.bl.dmg > 18, 'pistol passes a drywall partition, damage ' + r.bl.dmg.toFixed(1) + ' (< 20, > 18)'); }
{ const h = lab(); const r = shoot(h, 'pistol', [{ kind: 'bldg', w: 4, extra: { bid: -1 } }]); ok(r.end !== 'through', 'pistol does not pass a concrete-like wall of unknown building (fails closed to concrete)'); }
{ const h = lab(); h.s.map.city.buildings.push({ id: 90001, kind: 'house', sub: 'brick', c: { x: 0, y: 0 } }); const r = shoot(h, 'pistol', [{ kind: 'bldg', w: 4, extra: { bid: 90001 } }]); ok(r.end !== 'through', 'pistol stops in 0.4 m of brick (1.6 > 0.9 pen)'); }
{ const h = lab(); h.s.map.city.buildings.push({ id: 90001, kind: 'house', sub: 'brick', c: { x: 0, y: 0 } }); const r = shoot(h, 'rifle', [{ kind: 'bldg', w: 4, extra: { bid: 90001 } }]); ok(r.end === 'through' && Math.abs(r.bl.dmg - 65 * 0.6) < 1, 'rifle passes 0.4 m of brick with damage x0.6 (' + r.bl.dmg.toFixed(1) + ')'); }
{ const h = lab(); h.s.map.city.buildings.push({ id: 90002, kind: 'panel', c: { x: 0, y: 0 } }); const r = shoot(h, 'rifle', [{ kind: 'bldg', w: 3, extra: { bid: 90002 } }]); ok(r.end !== 'through', 'rifle stops in 0.3 m of concrete panel (4.2 > 3.6)'); }
{ const h = lab(); const r = shoot(h, 'shotgun', [{ kind: 'door', w: 4, extra: {} }]); ok(r.end === 'through' && r.bl.dmg < 11 && r.bl.dmg > 9, 'a shotgun pellet passes a wooden door (0.06 m), damage ' + r.bl.dmg.toFixed(1)); }
{ const h = lab(); h.s.map.city.buildings.push({ id: 90003, kind: 'garage_row', c: { x: 0, y: 0 } }); const r = shoot(h, 'pistol', [{ kind: 'bldg', w: 2, extra: { bid: 90003 } }]); ok(r.end === 'through', 'pistol passes a thin sheet-metal garage wall (0.2 m)'); }
{ const h = lab(); const r = shoot(h, 'rifle', [{ kind: 'crate', w: 4, extra: {} }]); ok(r.end !== 'through', 'a crate never lets a bullet through (V1 behaviour kept)'); }
{ const h = lab(); const L = []; for (let i = 0; i < 5; i++) L.push({ kind: 'wall', w: 3, gap: 20, extra: { part: true } }); const r = shoot(h, 'rifle', L); ok(r.bl.pierced === 3 && r.end !== 'through', 'at most 3 walls per bullet (pierced ' + r.bl.pierced + ')'); }
{ const h = lab(); h.w.WL_CONFIG.FLAGS.penetration = false; const r = shoot(h, 'rifle', [{ kind: 'wall', w: 4, extra: { part: true } }]); ok(r.end !== 'through' && r.bl.pierced === 0, 'flag off: rifle is stopped by drywall (V1 behaviour)'); }
{ const h = lab(); const r = shoot(h, 'rifle', [{ kind: 'wall', w: 4, extra: { part: true } }]); h.s.bullets = []; const h2 = lab(); const r2 = shoot(h2, 'rifle', [{ kind: 'wall', w: 4, extra: { part: true } }]); ok(r.bl.dmg === r2.bl.dmg && r.bl.x === r2.bl.x && r.bl.dist === r2.bl.dist, 'penetration is deterministic (same seed, same result)'); }
{ const h = lab(); h.S.step(h.s, { p1: {} }, [], 1 / 60); const A = h.S.API, a = h.a, e = h.s.enemies.find((q) => q.hp > 0); e.x = a.x + 130; e.y = a.y; e.hp = 100; e.m = 'idle'; e.r = 8; addWall(h, a.x + 60, a.y - 80, 4, 160, 'wall', { part: true }); const hp0 = e.hp; const C = h.w.WL_CONFIG;
  h.p.x = a.x; h.p.y = a.y; A.fire(h.s, h.p, C.WEAPONS.rifle, 0, 0, C.WEAPONS.rifle.eff, C.WEAPONS.rifle.max); for (let i = 0; i < 40; i++) { h.s.bullets.forEach((b) => { b.y = a.y; }); e.x = a.x + 130; e.y = a.y; h.S.step(h.s, { p1: {} }, [], 1 / 60); h.s.events.length = 0; }
  ok(hp0 - e.hp > 55 && hp0 - e.hp < 65, 'a mob behind drywall is hit by a rifle shot and takes slightly reduced damage (' + (hp0 - e.hp).toFixed(1) + ' of 65)'); }
{ const h = lab(); h.w.WL_CONFIG.FLAGS.penetration = false; h.S.step(h.s, { p1: {} }, [], 1 / 60); const A = h.S.API, a = h.a, e = h.s.enemies.find((q) => q.hp > 0); e.x = a.x + 130; e.y = a.y; e.hp = 100; e.m = 'idle'; e.r = 8; addWall(h, a.x + 60, a.y - 80, 4, 160, 'wall', { part: true }); const C = h.w.WL_CONFIG;
  h.p.x = a.x; h.p.y = a.y; A.fire(h.s, h.p, C.WEAPONS.rifle, 0, 0, C.WEAPONS.rifle.eff, C.WEAPONS.rifle.max); for (let i = 0; i < 40; i++) { h.s.bullets.forEach((b) => { b.y = a.y; }); e.x = a.x + 130; e.y = a.y; h.S.step(h.s, { p1: {} }, [], 1 / 60); h.s.events.length = 0; }
  ok(e.hp === 100, 'flag off: the same shot does no damage through drywall (V1 behaviour)'); }
{ // cost of the check: many bullets hitting a wall that stops them, flag on vs off (informational, must stay small)
  const time = (flag) => { const h = lab(); h.w.WL_CONFIG.FLAGS.penetration = flag; const C = h.w.WL_CONFIG, def = C.WEAPONS.pistol, a = h.a; addWall(h, a.x + 60, a.y - 80, 4, 160, 'wall', { part: true }); h.s.map.walls[h.s.map.walls.length - 1].kind = 'crate';
    const t0 = process.hrtime.bigint(); for (let n = 0; n < 200; n++) { h.s.bullets.push({ x: a.x, y: a.y, vx: def.speed, vy: 0, sp: def.speed, dist: 0, eff: def.eff, max: def.max, minDmg: def.minDmg, color: def.color, faction: 'players', owner: 'p1', dmg: 20, pen: 1, pierced: 0 }); } for (let i = 0; i < 8; i++) { h.S.step(h.s, { p1: {} }, [], 1 / 60); h.s.events.length = 0; } return Number(process.hrtime.bigint() - t0) / 1e6; };
  const on = time(true), off = time(false); console.log('     info: 200 bullets stopped by a wall, 8 ticks: flag on ' + on.toFixed(1) + ' ms, flag off ' + off.toFixed(1) + ' ms'); ok(on < off * 3 + 50, 'stopping bullets with the flag on costs about the same as off'); }

// ---------- B. shotgun reload, one shell at a time ----------
const RM = (h) => h.S.derived(h.p).reloadMul;
function shotgunLab(flag, shells) { const h = H.boot({ hour: 12 }); h.p.hp = 1e9; park(h); h.w.WL_CONFIG.FLAGS.shellReload = flag; h.p.weapons = [{ id: 'shotgun', mag: 0 }]; h.p.cur = 0; h.p.inv = [{ id: '12g', n: shells }]; h.p.cool = 0; h.step(0.1); return h; }
{ const h = shotgunLab(true, 10); const rm = RM(h); h.step(1 / 60, { reload: true }); const T = h.w.WL_CONFIG.WEAPONS.shotgun.shell * rm; h.step(T - 0.08, {}); const m1 = h.p.weapons[0].mag; h.step(T + 0.1, {}); ok(m1 === 0, 'shell reload: the first shell is not loaded before its time (mag ' + m1 + ')');
  ok(h.p.weapons[0].mag === 2 && h.p.reload === 0 && !h.p.shellLoad, 'shell reload: 2 shells loaded after 2 x shell time and the reload ends (mag ' + h.p.weapons[0].mag + ')'); ok(h.p.inv.find((i) => i.id === '12g').n === 8, 'shell reload: exactly 2 shells taken from the stash'); }
{ const h = shotgunLab(false, 10); const rm = RM(h); h.step(1 / 60, { reload: true }); const t1 = 2.0 * rm / 2; h.step(t1 - 0.15, {}); ok(h.p.weapons[0].mag === 0 && h.p.reload > 0, 'flag off: the old whole-magazine reload is still running just before its (V1, double-speed) time'); h.step(0.3, {}); ok(h.p.weapons[0].mag === 2, 'flag off: the magazine fills all at once when it ends (V1 behaviour)'); }
{ const h = shotgunLab(true, 10); const rm = RM(h); h.step(1 / 60, { reload: true }); h.step(h.w.WL_CONFIG.WEAPONS.shotgun.shell * rm + 0.1, {}); ok(h.p.weapons[0].mag === 1, 'interrupt: one shell loaded after one shell time'); h.p.ax = h.p.x + 100; h.p.ay = h.p.y; h.step(0.2, { fire: true }); ok(h.p.weapons[0].mag === 0 && h.p.reload === 0 && !h.p.shellLoad, 'interrupt: pulling the trigger with a shell loaded stops the reload and fires'); }
{ const h = shotgunLab(true, 10); h.step(1 / 60, { reload: true }); h.step(0.3, { fire: true }); ok(h.p.weapons[0].mag === 0 && h.p.reload > 0, 'with an empty gun the trigger cannot interrupt the reload'); }
{ const h = shotgunLab(true, 1); h.step(1 / 60, { reload: true }); h.step(2.0, {}); ok(h.p.weapons[0].mag === 1 && h.p.reload === 0, 'only one shell in the stash: loads one and stops'); }
{ const h = shotgunLab(true, 10); h.p.weapons.push({ id: 'pistol', mag: 3 }); h.step(1 / 60, { reload: true }); h.step(0.4, {}); h.step(1 / 60, { slot: 1 }); h.step(0.1, {}); ok(h.p.cur === 1 && h.p.reload === 0 && !h.p.shellLoad, 'switching weapon cancels the shell reload'); }
{ const h = H.boot({ hour: 12 }); h.p.hp = 1e9; park(h); h.p.weapons = [{ id: 'pistol', mag: 0 }]; h.p.cur = 0; h.p.inv = [{ id: '9mm', n: 20 }]; const rm = RM(h), t1 = 1.3 * rm / 2; h.step(1 / 60, { reload: true }); h.step(t1 - 0.15, {}); ok(h.p.weapons[0].mag === 0, 'pistol keeps its whole-magazine reload'); h.step(0.3, {}); ok(h.p.weapons[0].mag === 12, 'pistol magazine filled at the end of the reload (V1 timing unchanged)'); }

// ---------- C. flashlight ----------
function flashLab(hour, withFlash, dist) {
  const h = H.boot({ hour, seed: 12345, home: 'pavlov_yar' }); h.p.hp = 1e9; h.step(1);
  const sq = Object.values(h.s.sq).find((q) => q.fac === 'kazanskie' && q.members.length >= 2 && q.members.every((id) => { const e = h.s.enemies.find((z) => z.id === id); return e && h.S.API.freeSpot(h.s, e.x, e.y, 11); })); if (!sq) return null;
  for (const o of h.s.enemies) if (!sq.members.includes(o.id)) { o.x = -9000 - o.id; o.y = -9000; }
  const A = h.S.API; let a = null, pl = null; for (let r = 0; r < 4000 && !pl; r += 30) for (let k = 0; k < 16 && !pl; k++) { const ang = k * 0.3927, x = h.p.x + Math.cos(ang) * r, y = h.p.y + Math.sin(ang) * r; if (!A.freeSpot(h.s, x, y, 14)) continue; for (let q = 0; q < 8 && !pl; q++) { const b = q * 0.785, px = x + Math.cos(b) * (dist || 150), py = y + Math.sin(b) * (dist || 150); if (A.freeSpot(h.s, px, py, 14) && A.rayWall(h.s, x, y, px, py) < 0) { a = { x, y }; pl = { x: px, y: py }; } } }
  sq.members.forEach((id, i) => { const e = h.s.enemies.find((z) => z.id === id); e.x = a.x + i * 6; e.y = a.y; e.m = 'idle'; e.mode = 'idle'; e.ang = Math.atan2(pl.y - a.y, pl.x - a.x); }); sq.home = { x: a.x, y: a.y };
  h.p.x = pl.x; h.p.y = pl.y; h.p.flash = !!withFlash; return { h, sq, a, pl };
}
function noticed(L) { let seen = false; for (let i = 0; i < 40 && !seen; i++) { for (const id of L.sq.members) { const e = L.h.s.enemies.find((z) => z.id === id); if (e && !(e.m === 'combat' || e.m === 'warn' || e.m === 'search')) { e.ang = Math.atan2(L.pl.y - e.y, L.pl.x - e.x); e.x = L.a.x; e.y = L.a.y; } } L.h.step(0.1); if (L.sq.known && Math.hypot(L.sq.known.x - L.h.p.x, L.sq.known.y - L.h.p.y) < 80) seen = true; } return seen; }
{ const dark = flashLab(22, false), lit = flashLab(22, true); if (!dark || !lit) ok(false, 'flashlight lab: a squad and a clear 15 m line exist'); else { const d = noticed(dark), l = noticed(lit); ok(!d, 'night, 15 m, flashlight off (night sight is 12 m): the squad does not notice the player'); ok(l, 'night, 15 m, flashlight on (about 19 m): the squad notices the light'); } }
{ const day = flashLab(12, true, 190); if (!day) ok(false, 'day lab exists'); else ok(!noticed(day), 'day, 19 m, flashlight on: day sight is 16 m, the light adds nothing'); }
{ const h = H.boot({ hour: 22 }); h.p.hp = 1e9; park(h); h.p.drive = null; const C = h.w.WL_CONFIG;
  h.s.cars = []; h.S.step(h.s, { p1: {} }, [{ pid: 'p1', type: 'veh' }], 1 / 60); ok(h.p.flash === true, 'F with no car in reach turns the flashlight on'); h.S.step(h.s, { p1: {} }, [{ pid: 'p1', type: 'veh' }], 1 / 60); ok(h.p.flash === false, 'F again turns it off');
  C.FLAGS.flashlight = false; h.S.step(h.s, { p1: {} }, [{ pid: 'p1', type: 'veh' }], 1 / 60); ok(!h.p.flash, 'flag off: F never toggles a flashlight'); }
{ const h = H.boot({ hour: 22 }); h.p.hp = 1e9; park(h); h.step(0.1); const c = h.s.cars && h.s.cars[0]; if (!c) ok(false, 'a car exists'); else { c.state = 'ok'; c.locked = false; c.fuel = 50; c.driver = null; c.x = h.p.x + 10; c.y = h.p.y; h.p.flash = true; h.S.step(h.s, { p1: {} }, [{ pid: 'p1', type: 'veh' }], 1 / 60); ok(!h.p.flash, 'F next to a car does the car action and clears the flashlight'); } }

// ---------- D. wall classes (v81): load-bearing interior walls stop bullets, private-house partitions do not ----------
{ const h = H.boot({ hour: 12 }); const CT = h.s.map.city, by = new Map(CT.buildings.map(b => [b.id, b])); const st = {};
  for (const q of h.s.map.walls) if (q.kind === 'wall' && q.part) { const b = by.get(q.inb); if (!b) continue; const k = b.kind.split(':')[0], r = st[k] = st[k] || { bear: 0, thin: 0, minBear: 99, maxThin: 0 }; if (q.bear) { r.bear++; r.minBear = Math.min(r.minBear, Math.min(q.w, q.h)); } else { r.thin++; r.maxThin = Math.max(r.maxThin, Math.min(q.w, q.h)); } }
  for (const k of ['panel', 'civic', 'industrial']) ok(st[k] && st[k].bear > 0 && st[k].thin === 0, k + ': every interior wall is load-bearing (' + (st[k] && st[k].bear) + ' bear, ' + (st[k] && st[k].thin) + ' thin)');
  ok(st.house && st.house.thin > 0 && st.house.bear === 0, 'private houses: interior partitions stay thin (' + (st.house && st.house.thin) + ' thin, ' + (st.house && st.house.bear) + ' bear)');
  ok(st.panel.minBear >= 3.4 && st.house.maxThin <= 2.6, 'bearing walls are visibly thicker: panel >= ' + st.panel.minBear.toFixed(1) + ' px vs house partition <= ' + st.house.maxThin.toFixed(1) + ' px');
  const wm = (x) => h.S.API.wallMat ? h.S.API.wallMat(h.s, x) : null;
}
{ for (const [lab_, ex, want] of [['bearing wall', { part: true, bear: true }, false], ['house partition', { part: true }, true]]) { const h = lab(); const r = shoot(h, 'rifle', [{ kind: 'wall', w: 3.5, extra: ex }]); ok((r.end === 'through') === want || (r.bl && r.bl.pierced > 0) === want, 'rifle vs ' + lab_ + (want ? ': passes' : ': stopped')); } }

// ---------- E. limp (v83): wounded mobs are slower (a fleeing mob always runs, so it measures speed) ----------
{ function run(hpK, flag) { const h = H.boot({ hour: 12 }); h.p.hp = 1e9; h.w.WL_CONFIG.FLAGS.limp = flag; h.step(0.5); const e = h.s.enemies.find(q => ['raider', 'bandit', 'marauder', 'gopnik'].includes(q.type)) || h.s.enemies[0]; for (const o of h.s.enemies) if (o !== e) { o.x = -9000 - o.id; o.y = -9000; }
    const A = h.S.API; let a = null; for (let r = 0; r < 3000 && !a; r += 20) for (let k = 0; k < 16; k++) { const x = h.p.x + Math.cos(k * 0.39) * r, y = h.p.y + Math.sin(k * 0.39) * r; if (A.freeSpot(h.s, x, y, 14) && A.freeSpot(h.s, x + 160, y, 14)) { a = { x, y }; break; } }
    e.x = a.x; e.y = a.y; e.maxHp = 100; e.hp = 100 * hpK; h.p.x = a.x + 150; h.p.y = a.y; h.p.ax = h.p.x; h.p.ay = h.p.y; e.alert = 9; e.m = 'combat'; e.lx = h.p.x; e.ly = h.p.y; e.lost = 0; const x0 = e.x, y0 = e.y; h.step(1.5, {}); return { d: Math.hypot(e.x - x0, e.y - y0), m: e.m }; }
  const on20 = run(0.2, true), on2 = run(0.02, true), off20 = run(0.2, false);
  ok(on20.m === 'flee' && off20.m === 'flee' && on2.m === 'flee', 'a mob below its flee threshold runs away');
  ok(on20.d < off20.d * 0.8 && on20.d > off20.d * 0.6, 'at 20% hp the mob moves at ~70% speed: ' + on20.d.toFixed(1) + ' vs ' + off20.d.toFixed(1) + ' px in 1.5 s');
  ok(on2.d < on20.d && on2.d > off20.d * 0.45, 'at 2% hp slower still, not below 55%: ' + on2.d.toFixed(1) + ' px'); }
console.log(`\n${pass} passed, ${fail} failed`); if (fail) { console.log(log.join('\n')); process.exit(1); }
