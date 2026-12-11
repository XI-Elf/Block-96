// Territory stage 1: gang ledger (behavior/territory.js) and its save field. node tests/territory.test.js
const H = require('./harness'), SV = require('../modules/save.js');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else fail++; console.log((c ? 'ok   ' : 'FAIL ') + m); };
const W = H.load(), T = W.WL_TERR, C = W.WL_CONFIG, E = W.WL_ENEMIES;

// ---------- 1. ledger setup ----------
ok(T && T.GANGS.length === 8, '8 big gangs in the ledger (' + (T && T.GANGS.join(',')) + ')');
ok(T.GANGS.every((g) => T.BASE[g] >= 1 && Number.isInteger(T.BASE[g])), 'every gang has a whole base strength >= 1 (' + T.GANGS.map((g) => g + ' ' + T.BASE[g]).join(', ') + ')');
const s0 = {}; T.init(s0, null);
ok(T.GANGS.every((g) => s0.terr.gangs[g].reserve === T.BASE[g] && s0.terr.gangs[g].lost === 0), 'new game: every gang at full strength, no losses');

// ---------- 2. losses ----------
T.onKill(s0, 'sobor'); T.onKill(s0, 'sobor'); T.onKill(s0, 'civ'); T.onKill(s0, 'admin'); T.onKill(s0, 'street'); T.onKill(s0, undefined);
ok(s0.terr.gangs.sobor.reserve === T.BASE.sobor - 2 && s0.terr.gangs.sobor.lost === 2, 'a dead gang member lowers the reserve and counts as a loss');
ok(T.GANGS.filter((g) => g !== 'sobor').every((g) => s0.terr.gangs[g].reserve === T.BASE[g]), 'civilians, police, street gangs and unknown factions do not touch the ledger');
for (let i = 0; i < T.BASE.vyshka + 5; i++) T.onKill(s0, 'vyshka');
ok(s0.terr.gangs.vyshka.reserve === 0, 'the reserve never goes below 0');

// ---------- 3. carried between raids through the save ----------
const snap = T.snapshot(s0);
const save = SV.fresh(C); save.terr = snap;
const back = SV.parse(JSON.stringify(save), C);
ok(back.ok && JSON.stringify(back.save.terr) === JSON.stringify(snap), 'the ledger survives a save round trip');
const s1 = {}; T.init(s1, back.save.terr);
const rec = (g) => Math.ceil(T.BASE[g] * T.RECOVER_PER_RAID);
ok(s1.terr.gangs.sobor.reserve === Math.min(T.BASE.sobor, T.BASE.sobor - 2 + rec('sobor')), 'next raid: a gang gets back a quarter of its base, capped at full strength');
ok(s1.terr.gangs.vyshka.reserve === rec('vyshka') && s1.terr.gangs.vyshka.lost === T.BASE.vyshka + 5, 'next raid: a wiped-out gang recovers only partly and its losses are kept');
const old = SV.parse(JSON.stringify(Object.assign(SV.fresh(C), { terr: undefined })), C);
ok(old.ok && !old.save.terr, 'an old save without the field loads without a ledger (the game starts gangs at full strength)');
const bad = SV.parse(JSON.stringify(Object.assign(SV.fresh(C), { terr: { gangs: { sobor: { reserve: -5, lost: 'x' }, 'Bad Key': { reserve: 3 }, vyshka: 7 } } })), C);
ok(bad.ok && bad.save.terr.gangs.sobor.reserve === 0 && bad.save.terr.gangs.sobor.lost === 0 && !bad.save.terr.gangs['Bad Key'] && !bad.save.terr.gangs.vyshka, 'broken ledger values are clamped or dropped, the save still loads');
ok(SV.CURRENT === 2 && old.save.v === 2, 'save format version unchanged (optional field, like the v85.3 wall writings)');

// ---------- 4. real deaths in a running world reach the ledger ----------
{ const R = H.boot({ seed: 4242, hour: 22 }); R.step(2);
  const tgt = R.s.enemies.find((e) => { const d = E.TYPES[e.type]; return d && T.GANGS.includes(d.fac); });
  ok(!!tgt, 'a big-gang mob exists at night');
  if (tgt) { const fac = E.TYPES[tgt.type].fac, before = R.s.terr ? R.s.terr.gangs[fac].lost : 0;
    R.S.API.damage(R.s, tgt, 1e6, R.p); R.step(0.1);
    ok(R.s.terr && R.s.terr.gangs[fac].lost === before + 1 && R.s.terr.gangs[fac].lostRaid >= 1, 'killing a ' + fac + ' mob in the world is recorded (lost ' + (R.s.terr && R.s.terr.gangs[fac].lost) + ')'); } }

// ---------- 5. no behaviour change: the same world with and without the ledger ----------
{ const run = (withTerr) => { const R = H.boot({ seed: 777, hour: 22 }); if (!withTerr) R.w.WL_TERR = undefined; R.step(3);
    const v = R.s.enemies.find((e) => { const d = E.TYPES[e.type]; return d && d.fac && d.fac !== 'admin'; }); if (v) R.S.API.damage(R.s, v, 1e6, R.p);
    R.step(12); return JSON.stringify(R.s.enemies.map((e) => [e.id, e.type, Math.round(e.x), Math.round(e.y), Math.round(e.hp)])) + '|' + R.s.rng; };
  ok(run(true) === run(false), 'identical simulation (enemies, positions, rng) with and without the ledger'); }

console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
