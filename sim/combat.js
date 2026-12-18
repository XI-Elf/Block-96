// Combat: shots, noise, damage, bullet stepping, wall materials and penetration.
// Part of the sim.js split (internal shared registry window.WL_SIM_INTERNAL). Load order matters: see index.html.
'use strict';
(function () {
  const PART = (window.WL_SIM_INTERNAL = window.WL_SIM_INTERNAL || {});
  const { C, D2R, addXp, mkCont, rayWallAll, rnd, rr, segCircle, wallsNear } = PART;
  const damageCar = (...a) => PART.damageCar(...a); // defined in a later module

  // ---------- стрільба ----------
  function fire(s, sh, gun, aimAng, spreadDeg, eff, max, extra) {
    const b0 = { faction: sh.faction, owner: sh.id, dmg: gun.dmg, eff, max, minDmg: gun.minDmg, color: gun.color, pen: gun.pen || 0, pierced: 0 };
    for (let i = 0; i < gun.pellets; i++) {
      const a = aimAng + (rnd(s) + rnd(s) - 1) * spreadDeg * 0.5 * D2R;
      const sp = gun.speed * (gun.pellets > 1 ? rr(s, 0.9, 1.1) : 1);
      s.bullets.push(Object.assign({ x: sh.x + Math.cos(aimAng) * (sh.r + 6), y: sh.y + Math.sin(aimAng) * (sh.r + 6), vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, sp, dist: 0 }, b0));
    }
    s.events.push({ t: 'shot', x: sh.x, y: sh.y, a: aimAng, color: gun.color, sound: gun.sound || 700, by: sh.faction, owner: sh.id, quiet: !!(extra && extra.quiet), kick: extra ? extra.kick : undefined });
  }
  function noise(s, x, y, r) {
    for (const e of s.enemies) if (Math.hypot(e.x - x, e.y - y) < r) { e.alert = Math.max(e.alert, 5); e.lx = x; e.ly = y; }
  }
  function damage(s, target, amount, src) {
    if (target.dead) return;
    target.hp -= amount; target.hitFlash = 0.12; if (target.faction === 'players') { target.evacLock = 60; target.nodeT = 0; }
    s.events.push({ t: 'hit', x: target.x, y: target.y, amount: Math.round(amount), player: target.faction === 'players', sx: src ? src.x : undefined, sy: src ? src.y : undefined, why: src ? (src.type || 'player') : 'env', tt: target.type, tid: target.id });
    if (target.faction !== 'players') { target.alert = 6; if (src) { target.lx = src.x; target.ly = src.y; } }
    if (target.hp > 0) return;
    if (target.faction === 'players') { target.dead = true; target.hp = 0; s.events.push({ t: 'death', pid: target.id }); return; }
    if (!s.enemies.includes(target)) return;
    const gang = s.terr?.gangs[s.sq?.[target.sq]?.fac];
    if (gang) gang.strength = Math.max(0, gang.strength - 1);
    s.enemies = s.enemies.filter(e => e !== target);
    s.events.push({ t: 'kill', x: target.x, y: target.y, type: target.type });
    if (src && s.players[src.id]) { const p = s.players[src.id]; p.kills++; addXp(s, p, C.ENEMIES[target.type].xp); }
    if (rnd(s) < (target.type === 'raider' ? 0.85 : 0.4)) s.containers.push(mkCont(s, 'body', target.x, target.y));
  }


  // ---------- v80: penetration of thin walls (C.FLAGS.penetration). Deterministic, no random. ----------
  function bldgMat(b) {
    if (b.kind === 'panel') return 'concrete';
    if (b.kind === 'house') return b.sub === 'wood' ? 'wood' : b.sub === 'block' ? 'concrete' : 'brick';
    if (b.kind === 'garage_row' || b.kind === 'shed' || b.kind === 'booth' || b.kind === 'barrier' || b.kind === 'warehouse') return 'metal';
    return 'brick';
  }
  // material of a wall segment, cached on the segment: null = bullets never pass (cars, crates, blocks, trees, borders, windows keep V1 behaviour)
  function wallMat(s, w) {
    if (w._m !== undefined) return w._m;
    let m = null;
    if (w.kind === 'door') m = 'door';
    else if (w.kind === 'wall') m = w.part ? (w.bear ? 'concrete' : 'drywall') : 'wood';
    else if (w.kind === 'bldg') { const CT = s.map.city, b = CT && w.bid != null ? (CT.buildings[w.bid] && CT.buildings[w.bid].id === w.bid ? CT.buildings[w.bid] : CT.buildings.find(q => q.id === w.bid)) : null; m = b ? bldgMat(b) : 'concrete'; }
    return (w._m = m);
  }
  // bullet b hit a wall at fraction t of its step to (nx, ny). Returns { x, y, k, d } (exit point, damage multiplier, thickness in px) or null when it stops.
  function tryPierce(s, b, nx, ny, t) {
    const FL = C.FLAGS, PC = C.PEN; if (!FL || !FL.penetration || !PC || !(b.pen > 0) || (b.pierced | 0) >= PC.max) return null;
    const dx = nx - b.x, dy = ny - b.y, L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L, hx = b.x + dx * t, hy = b.y + dy * t, st = PC.stepPx || 2;
    let cost = 0, d = 0; const th = {}, cost0 = (m) => Math.min(th[m], PC.cap && PC.cap[m] != null ? PC.cap[m] : 1e9) * PC.res[m];
    for (; d < PC.maxPx; d += st) {
      const px = hx + ux * (d + st * 0.5), py = hy + uy * (d + st * 0.5); let hit = null;
      for (const q of wallsNear(s, px - 0.5, py - 0.5, px + 0.5, py + 0.5)) if (!q.fly && px >= q.x && px <= q.x + q.w && py >= q.y && py <= q.y + q.h) { hit = q; break; }
      if (!hit) { if (d === 0) return { x: hx + ux * 1.5, y: hy + uy * 1.5, k: 1, d: 1.5 }; break; } // first sample already free: the segment only grazed the wall edge
      const m = wallMat(s, hit), r = m && PC.res[m]; if (!r) return null; // something that never lets a bullet through
      th[m] = (th[m] || 0) + st / C.PX_PER_M; cost = 0; for (const k in th) cost += cost0(k);
      if (cost > b.pen * 0.9) return null;
    }
    if (d >= PC.maxPx) return null;
    return { x: hx + ux * (d + 1.5), y: hy + uy * (d + 1.5), k: Math.max(PC.minK, 1 - cost / b.pen), d: d + 1.5 }; // exit point + 1.5 px so the next step does not re-hit the same wall
  }
  function stepBullets(s, dt) {
    const keep = [];
    const actors = () => [...Object.values(s.players).filter(p => !p.dead && !p.extracted), ...s.enemies];
    for (const b of s.bullets) {
      const step = b.sp * dt, nx = b.x + b.vx * dt, ny = b.y + b.vy * dt;
      let best = 1.01, hitA = null;
      const tw = rayWallAll(s, b.x, b.y, nx, ny);
      if (tw >= 0) best = tw; // стіни й низькі укриття (машини, блоки) тримають кулю
      let hitCar = null;
      if (s.cars) for (const c of s.cars) {
        if (Math.abs(c.x - b.x) > 90 && Math.abs(c.x - nx) > 90 || Math.abs(c.y - b.y) > 90 && Math.abs(c.y - ny) > 90) continue;
        if (c.driver != null && c.driver === b.owner) continue;
        const t = B96_VEH.segHit(c, b.x, b.y, nx, ny); if (t >= 0 && t <= best) { best = t; hitCar = c; }
      }
      for (const a of actors()) {
        if (a.faction === b.faction || (a.faction !== 'players' && b.faction !== 'players')) continue; // мутанти й рейдери одне в одного не стріляють
        const t = segCircle(b.x, b.y, nx, ny, a.x, a.y, a.r);
        if (t >= 0 && t < best) { best = t; hitA = a; }
      }
      if (best <= 1 && !hitA && !hitCar && tw >= 0 && best === tw) { // wall: maybe pass through (v80)
        const pr = tryPierce(s, b, nx, ny, tw);
        if (pr) { s.events.push({ t: 'spark', x: b.x + (nx - b.x) * tw, y: b.y + (ny - b.y) * tw, color: b.color }); b.dist += step * tw + pr.d; b.dmg *= pr.k; b.pierced = (b.pierced | 0) + 1; b.x = pr.x; b.y = pr.y; if (b.dist >= b.max) { s.events.push({ t: 'drop', x: b.x, y: b.y }); continue; } keep.push(b); continue; }
      }
      if (best <= 1) {
        const dist = b.dist + step * best, hx = b.x + (nx - b.x) * best, hy = b.y + (ny - b.y) * best;
        if (hitA) {
          const k = dist <= b.eff ? 1 : 1 - (1 - b.minDmg) * Math.min(1, (dist - b.eff) / (b.max - b.eff));
          const src = s.players[b.owner] || s.enemies.find(e => e.id === b.owner) || null;
          damage(s, hitA, b.dmg * k, src);
        } else { s.events.push({ t: 'spark', x: hx, y: hy, color: b.color });
          if (hitCar) { const src = s.players[b.owner] || s.enemies.find(e => e.id === b.owner) || null; if (hitCar.locked && rnd(s) < 0.3) { hitCar.locked = false; const k = s.containers.find(q => q.id === hitCar.cont); if (k) k.locked = false; s.events.push({ t: 'unlock', x: hitCar.x, y: hitCar.y }); } damageCar(s, hitCar, b.dmg * (b.dist <= b.eff ? 1 : 0.6), src); } }
        continue;
      }
      b.x = nx; b.y = ny; b.dist += step;
      if (b.dist >= b.max) { s.events.push({ t: 'drop', x: b.x, y: b.y }); continue; }
      keep.push(b);
    }
    s.bullets = keep;
  }
  Object.assign(PART, { damage, fire, noise, stepBullets });
})();
