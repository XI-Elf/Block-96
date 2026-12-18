// World/player/enemy construction, stats, inventory, XP, loot.
// Part of the sim.js split (internal shared registry window.WL_SIM_INTERNAL). Load order matters: see index.html.
'use strict';
(function () {
  const PART = (window.WL_SIM_INTERNAL = window.WL_SIM_INTERNAL || {});
  const { C, WT, freeSpot, genCity, genMap, genWorld, inPoly, ri, rnd, rr, zoneAt } = PART;

  // ---------- світ ----------
  function newWorld(seed, entry, openIds, startId, fac, territory) {
    const s = { seed, rng: seed >>> 0, t: 0, tick: 0, nextId: 1, players: {}, enemies: [], bullets: [], containers: [], events: [], spawnTimer: C.SPAWN.every, map: null };
    if (window.WL_BEH) s.terr = WL_BEH.ledger(territory);
    if (fac) s.playerFac = fac; // v61: gang chosen before the raid ('none' = no gang); enemies.js stanceOf reads it
    if (startId) { s.startId = startId; s.homeZone = startId; s.homeDistrict = startId; } // homeZone: свої для WL_START.friendly()
    if (window.B96_WORLD) genWorld(s); else if (window.B96_LEVEL) genCity(s); else genMap(s);
    for (const n of s.map.nodes) if (openIds && openIds.includes(n.id)) n.open = true;
    const en = !startId && s.map.nodes.find(n => n.id === entry && n.open); if (en) s.map.spawn = { x: en.x, y: en.y };
    if (s.map.zones && s.map.zones.length) {
      for (const z of s.map.zones) { for (let i = 0; i < z.raiders; i++) spawnEnemy(s, 'raider', null, 0, z); for (let i = 0; i < z.ghouls; i++) spawnEnemy(s, 'ghoul', null, 0, z); }
    } else {
      for (let i = 0; i < C.SPAWN.raiders; i++) spawnEnemy(s, 'raider');
      for (let i = 0; i < C.SPAWN.ghouls; i++) spawnEnemy(s, 'ghoul');
    }
    for (let i = 0; i < C.EXTRACTION.guards; i++) spawnEnemy(s, i % 3 === 2 ? 'ghoul' : 'raider', s.map.gate, 360);
    return s;
  }
  // ---------- база «Сховище» (hub/base.json): ділянка 30×50 м, будинок 10×10 м; окрема локація без ворогів ----------
  function newBase(seed) {
    const P = C.PX_PER_M, W = 30 * P, H = 50 * P;
    const s = { seed, rng: seed >>> 0, t: 0, tick: 0, nextId: 1, mode: 'base', players: {}, enemies: [], bullets: [], containers: [], events: [], spawnTimer: 1e9, map: null };
    const walls = [], add = (x, y, w, h, kind, col, extra) => walls.push(Object.assign({ x, y, w, h, kind, col }, extra || {}));
    add(-60, -60, W + 120, 60, 'border'); add(-60, H, W + 120, 60, 'border'); add(-60, 0, 60, H, 'border'); add(W, 0, 60, H, 'border');
    // паркан із плит по периметру; ворота ділянки (12–18 м, y 0–3) лишено відчиненими
    add(0, 0, 12 * P, 12, 'block', '#6e6cff', { low: true }); add(18 * P, 0, 12 * P, 12, 'block', '#6e6cff', { low: true });
    add(0, H - 12, W, 12, 'block', '#6e6cff', { low: true }); add(0, 12, 12, H - 24, 'block', '#6e6cff', { low: true }); add(W - 12, 12, 12, H - 24, 'block', '#6e6cff', { low: true });
    // будинок 10×10 м (x 10–20, y 34–44), двері з півночі
    const hx = 10 * P, hy = 34 * P, hw = 10 * P, hh = 10 * P, col = '#5a8cff', D = 40;
    add(hx, hy, 30, WT, 'wall', col); add(hx + 30 + D, hy, hw - 30 - D, WT, 'wall', col);
    add(hx, hy + hh - WT, hw, WT, 'wall', col); add(hx, hy + WT, WT, hh - 2 * WT, 'wall', col); add(hx + hw - WT, hy + WT, WT, hh - 2 * WT, 'wall', col);
    // ліхтарі, мертві дерева й іржава «копійка» для обжитості
    for (const [x, y] of [[4, 8], [26, 8], [4, 30], [26, 30]]) add(x * P - 5, y * P - 5, 10, 10, 'lamp', '#ffb36b');
    for (const [x, y] of [[6, 20], [24, 22], [5, 46], [25, 47], [20, 14]]) add(x * P - 8, y * P - 8, 16, 16, 'tree', '#3b4a40');
    add(22 * P, 26 * P, 38, 78, 'car', '#7a4a3a');
    s.map = { w: W, h: H, walls, blds: [{ x: hx, y: hy, w: hw, h: hh, col, name: 'СХОВИЩЕ', sign: '' }], spawn: { x: 15 * P, y: 6 * P }, gate: { x: 15 * P, y: 1.5 * P, r: 30 },
      points: [{ id: 'trader', x: 20 * P, y: 19 * P, name: 'Торговець', r: 40 }, { id: 'stash', x: 18 * P, y: 42 * P, name: 'Склад', r: 36 }, { id: 'terminal', x: 15 * P, y: 35.8 * P, name: 'Консоль ОСІ', r: 36 }] };
    return s;
  }
  function spawnEnemy(s, type, near, radius, zone) {
    const def = C.ENEMIES[type];
    let zb = null; if (zone) { const xs = zone.poly.map(p => p.x), ys = zone.poly.map(p => p.y); zb = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]; }
    for (let t = 0; t < 400; t++) {
      const x = near ? near.x + rr(s, -radius, radius) : zb ? rr(s, zb[0], zb[2]) : rr(s, 60, s.map.w - 60), y = near ? near.y + rr(s, -radius, radius) : zb ? rr(s, zb[1], zb[3]) : rr(s, 60, s.map.h - 60);
      if (zone && !inPoly(x, y, zone.poly)) continue;
      if (zone && s.map.zoneGrid && zoneAt(s, x, y) !== zone) continue; // растр районів точніший за полігон: не ставимо мобів за периметр
      if (!freeSpot(s, x, y, def.r + 2)) continue;
      if (near && Math.hypot(x - near.x, y - near.y) < 90) continue; // не в самих воротах
      const far = Object.values(s.players).every(p => Math.hypot(p.x - x, p.y - y) > C.SPAWN.minDistFromPlayer);
      if (!far || Math.hypot(x - s.map.spawn.x, y - s.map.spawn.y) < C.SPAWN.minDistFromPlayer) continue;
      const e = { id: s.nextId++, type, x, y, r: def.r, hp: def.hp, maxHp: def.hp, faction: 'mutants', ang: rr(s, 0, 6.28), wander: rr(s, 0, 6.28), wt: rr(s, 1, 3), alert: 0, lx: x, ly: y, cool: rr(s, 0.5, 1.5), mag: 0, strafe: 1, st: 0, hitFlash: 0, rp: 0, dk: 0, direct: false, path: null, pi: 0, gx: -1e9, gy: -1e9, mode: 'advance', mt: 0, ct: 0, cover: null, peek: null, fled: false, wgoal: null, sk: 0.5, sx: x, sy: y };
      if (type === 'raider') { e.faction = 'raiders'; e.mag = def.gun.mag; }
      s.enemies.push(e); return e;
    }
  }

  // ---------- гравець ----------
  const derived = (p) => {
    const st = p.stats, sk = p.skills;
    return {
      maxHp: 70 + st.end * 10,
      stamMax: C.STAMINA.base + st.end * C.STAMINA.perEnd,
      carry: 20 + st.str * 5,
      speed: 26.4 * (1 + 0.03 * st.agi),
      reloadMul: 1 - 0.04 * st.agi,
      rangeMul: 1 + 0.04 * (st.per - 3),
      spreadMul: Math.max(0.3, (1 - 0.08 * sk.shoot) * (1 - 0.03 * (st.per - 3))),
      needMul: 1 - 0.04 * st.end,
      searchMul: 1 - 0.12 * sk.scav,
      healMul: 1 + 0.2 * sk.med,
      melee: C.MELEE.dmg + st.str * 2,
    };
  };
  // load (необов’язково): { char:{level,xp,stats,skills,statPts,skillPts}, inv:[[id,n]], weapons:[{id,att}] } — зі сховища
  function addPlayer(s, id, name, load) {
    const sp = s.map.spawn;
    const p = { id, name, x: sp.x, y: sp.y, r: 3.5, faction: 'players', hp: 1, hunger: 100, thirst: 100,
      stats: { str: C.STATS.base, agi: C.STATS.base, per: C.STATS.base, end: C.STATS.base }, skills: { shoot: 0, scav: 0, med: 0 },
      statPts: 0, skillPts: 0, level: 1, xp: 0, inv: [], weapons: [], cur: 0, cool: 0, reload: 0, bloom: 0, melee: 0,
      search: null, adren: 0, adrenCd: 0, dead: false, ax: sp.x + 100, ay: sp.y, moving: false, kills: 0, looted: 0, hitFlash: 0,
      stam: 100, tired: false, stamDelay: 0, sprinting: false, extract: 0, extracted: false, nag: 0 };
    const L = load || { inv: C.START.inv, weapons: C.START.weapons.map(id => ({ id })) };
    if (L.char) { p.level = L.char.level; p.xp = L.char.xp; p.stats = Object.assign({}, L.char.stats); p.skills = Object.assign({}, L.char.skills); p.statPts = L.char.statPts; p.skillPts = L.char.skillPts; }
    L.inv.forEach(([i, n]) => invAdd(p, i, n));
    L.weapons.slice(0, 3).forEach(w => p.weapons.push({ id: w.id, mag: 0, att: Object.assign({}, w.att || {}) }));
    for (const w of p.weapons) { const def = C.WEAPONS[w.id]; w.mag = invTake(p, def.ammo, def.mag); }
    const d = derived(p); p.hp = d.maxHp; p.stam = d.stamMax;
    if (s.playerFac) p.style = s.playerFac === 'none' ? 'drifter' : 'g_' + s.playerFac; // outfit (modules/characters.js STYLES)
    s.players[id] = p; return p;
  }
  const invCount = (p, id) => p.inv.reduce((a, it) => a + (it.id === id ? it.n : 0), 0);
  function invAdd(p, id, n) { const it = p.inv.find(i => i.id === id); if (it) it.n += n; else p.inv.push({ id, n }); }
  function invTake(p, id, n) {
    let need = n;
    for (const it of p.inv) if (it.id === id && need > 0) { const k = Math.min(it.n, need); it.n -= k; need -= k; }
    p.inv = p.inv.filter(i => i.n > 0); return n - need;
  }
  const invWeight = (p) => p.inv.reduce((a, it) => a + C.ITEMS[it.id].w * it.n, 0) + p.weapons.reduce((a, w) => a + C.ITEMS[w.id].w, 0);
  const xpNeed = (l) => C.XP.levelBase + l * l * C.XP.levelSq;
  function addXp(s, p, n) {
    p.xp += n;
    while (p.xp >= xpNeed(p.level)) { p.xp -= xpNeed(p.level); p.level++; p.statPts++; p.skillPts++; s.events.push({ t: 'level', pid: p.id, level: p.level }); }
  }
  // Навісне змінює множники: eff, max (дальність), spread, bloom, kick, dmg, noise.
  function attachMods(w) {
    const m = { eff: 1, max: 1, spread: 1, bloom: 1, kick: 1, dmg: 1, noise: 1 };
    for (const slot in (w.att || {})) { const a = C.ATTACH[w.att[slot]]; if (a) for (const k in a.mod) m[k] *= a.mod[k]; }
    return m;
  }
  function weaponStats(p) {
    const w = p.weapons[p.cur]; if (!w) return null;
    const def = C.WEAPONS[w.id], d = derived(p), m = attachMods(w);
    return { w, def, m, eff: def.eff * d.rangeMul * m.eff, max: def.max * d.rangeMul * m.max, d };
  }

  function rollLoot(s, kind, p) {
    const def = C.CONTAINERS[kind], out = [];
    let rolls = ri(s, def.rolls[0], def.rolls[1]);
    if (p && rnd(s) < 0.15 * p.skills.scav) rolls++;
    const total = def.table.reduce((a, r) => a + r[3], 0);
    for (let i = 0; i < rolls; i++) {
      let x = rnd(s) * total;
      for (const r of def.table) { x -= r[3]; if (x <= 0) { out.push([r[0], ri(s, r[1], r[2])]); break; } }
    }
    return out;
  }
  function giveLoot(s, p, list) {
    for (const [id, n] of list) {
      if (C.ITEMS[id].kind === 'weapon') {
        if (p.weapons.some(w => w.id === id)) { invAdd(p, 'scrap', 2); s.events.push({ t: 'toast', pid: p.id, text: `${C.ITEMS[id].name} → розібрано: +2 ${C.ITEMS.scrap.name}` }); continue; }
        if (p.weapons.length < 3) { p.weapons.push({ id, mag: 0 }); s.events.push({ t: 'toast', pid: p.id, text: `Зброя: ${C.ITEMS[id].name} (слот ${p.weapons.length})`, hot: true }); continue; }
      }
      invAdd(p, id, n);
      s.events.push({ t: 'toast', pid: p.id, text: `+${n} ${C.ITEMS[id].name}` });
    }
  }
  Object.assign(PART, { addPlayer, addXp, attachMods, derived, giveLoot, invAdd, invCount, invTake, invWeight, newBase, newWorld, rollLoot, spawnEnemy, weaponStats, xpNeed });
})();
