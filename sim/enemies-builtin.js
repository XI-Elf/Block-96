// Built-in enemy step: navigation, cover, simple AI (replaced by enemies.js when loaded).
// Part of the sim.js split (internal shared registry window.WL_SIM_INTERNAL). Load order matters: see index.html.
'use strict';
(function () {
  const PART = (window.WL_SIM_INTERNAL = window.WL_SIM_INTERNAL || {});
  const { C, collide, damage, fire, freeSpot, los, rayWallAll, rnd, rr } = PART;

  // ---------- враги ----------
  // ---------- ИИ врагов: путь по навигационной сетке (nav.js), укрытия, дистанция ----------
  const NAVR = 11;
  function nfree(s) {
    if (!s._free) Object.defineProperty(s, '_free', { value: (x, y) => freeSpot(s, x, y, NAVR), enumerable: false, writable: true });
    return s._free;
  }
  const hyp = Math.hypot;

  // Вектор к цели по пути. Прямая видимость с клиренсом — идём напрямую; иначе A* (перепланирование
  // раз в ~1 с или если цель сместилась). Возвращает {x,y,done} либо null (пути нет).
  function navDir(s, e, gx, gy, dt, bud) {
    const NAV = window.WL_NAV, free = nfree(s);
    e.rp -= dt; e.dk -= dt;
    if (e.dk <= 0) { e.dk = 0.2; e.direct = hyp(gx - e.x, gy - e.y) < 700 && NAV.lineFree(e.x, e.y, gx, gy, free); }
    const dx0 = gx - e.x, dy0 = gy - e.y, d0 = hyp(dx0, dy0);
    if (e.direct) { e.path = null; return d0 < 6 ? { x: 0, y: 0, done: true } : { x: dx0 / d0, y: dy0 / d0, done: false }; }
    const shifted = hyp(gx - e.gx, gy - e.gy) > 60;
    if ((!e.path || e.rp <= 0 || shifted) && bud.n > 0) {
      bud.n--; e.path = NAV.find(s, e.x, e.y, gx, gy, free, 6000); e.pi = 0; e.gx = gx; e.gy = gy;
      e.rp = 0.8 + ((e.id * 7) % 10) / 20;
    }
    if (!e.path) return null;
    while (e.pi < e.path.length && hyp(e.path[e.pi].x - e.x, e.path[e.pi].y - e.y) < 14) e.pi++;
    if (e.pi >= e.path.length) return { x: 0, y: 0, done: true };
    const w = e.path[e.pi], dx = w.x - e.x, dy = w.y - e.y, d = hyp(dx, dy) || 1;
    return { x: dx / d, y: dy / d, done: false };
  }

  // Точка, из которой цель (tx,ty) не видна: за стеной, машиной или блоком.
  function findCover(s, e, tx, ty, far) {
    const free = nfree(s), NAV = window.WL_NAV, td = hyp(e.x - tx, e.y - ty);
    let best = null, bs = 1e9;
    for (let k = 0; k < 24; k++) {
      const a = rr(s, 0, 6.2832), r = rr(s, 50, 230), x = e.x + Math.cos(a) * r, y = e.y + Math.sin(a) * r;
      if (!free(x, y) || rayWallAll(s, x, y, tx, ty) < 0) continue;
      const dT = hyp(x - tx, y - ty);
      let sc = r + (far ? -dT * 0.5 : Math.max(0, td - dT) * 0.8);
      if (!NAV.lineFree(e.x, e.y, x, y, free)) sc += 150; // нужен обход — менее выгодно
      if (sc < bs) { bs = sc; best = { x, y }; }
    }
    return best;
  }

  function stepEnemies(s, dt) {
    const players = Object.values(s.players).filter(p => !p.dead && !p.extracted), bud = { n: 4 }, free = nfree(s);
    for (const e of s.enemies) {
      const def = C.ENEMIES[e.type], ai = def.ai || {};
      e.hitFlash = Math.max(0, e.hitFlash - dt); e.alert = Math.max(0, e.alert - dt); e.cool -= dt; e.st -= dt;
      let tgt = null, td = 1e9;
      for (const p of players) { const dd = hyp(p.x - e.x, p.y - e.y); if (dd < td) { td = dd; tgt = p; } }
      const sees = tgt && td < def.sight && los(s, e, tgt);
      if (sees) { e.alert = 4; e.lx = tgt.x; e.ly = tgt.y; }
      let mx = 0, my = 0, sp = def.speed, want = false;
      const go = (gx, gy) => { const v = navDir(s, e, gx, gy, dt, bud); if (v) { mx += v.x; my += v.y; want = !v.done; return v; } return null; };

      if (e.alert > 0) {
        e.wgoal = null;
        e.ang = Math.atan2((sees ? tgt.y : e.ly) - e.y, (sees ? tgt.x : e.lx) - e.x);
        if (e.type === 'raider') {
          const g = def.gun, hpPct = e.hp / e.maxHp;
          if (ai.cover && !e.fled && hpPct < ai.fleeHp && e.mode !== 'flee') { e.mode = 'flee'; e.mt = 5; e.cover = null; e.ct = 0; }
          e.ct -= dt; e.mt -= dt;
          if (e.mode === 'flee' || e.mode === 'cover') {
            const far = e.mode === 'flee';
            if (!e.cover || e.ct <= 0) { e.cover = findCover(s, e, e.lx, e.ly, far); e.ct = 2.5; }
            let inCover = !sees;
            if (e.cover) { const v = go(e.cover.x, e.cover.y); if (v && v.done) inCover = true; }
            if (e.mode === 'flee') { sp *= 1.1; if (e.mt <= 0 && !sees) { e.mode = 'advance'; e.fled = true; } }
            else if (inCover && e.mag > 0 && e.cool <= 0) {
              if (e.peek == null) e.peek = rr(s, ai.peek[0], ai.peek[1]);
              e.peek -= dt; if (e.peek <= 0) { e.peek = null; e.mode = 'advance'; e.cover = null; }
            }
            if (sees && e.mode === 'cover' && !e.cover && td < 140) e.mode = 'shoot'; // прижали и укрыться некуда
          } else if (e.mode === 'shoot') {
            if (!sees || td > ai.keep + 120) e.mode = 'advance';
            else {
              if (e.st <= 0) { e.strafe = rnd(s) < 0.5 ? -1 : 1; e.st = rr(s, 0.8, 2); }
              const dx = tgt.x - e.x, dy = tgt.y - e.y;
              if (td < ai.keep - 70) { mx -= dx / td; my -= dy / td; want = true; }
              mx += -dy / td * e.strafe * 0.6; my += dx / td * e.strafe * 0.6; sp *= 0.7;
              if (e.mt <= 0 && ai.cover && rnd(s) < 0.4) { e.mode = 'cover'; e.cover = null; e.ct = 0; }
            }
          } else { // advance: идём по пути, пока не появится огневая позиция
            if (sees && td <= ai.keep + 50) { e.mode = 'shoot'; e.mt = rr(s, 2.5, 5); }
            else go(e.lx, e.ly);
          }
          if (e.mag <= 0 && e.cool <= 0) e.mag = g.mag;
          if (sees && e.cool <= 0 && e.mag > 0 && td < g.max * 0.95 && (e.mode === 'shoot' || e.mode === 'advance')) {
            fire(s, e, g, e.ang, g.spread, g.eff, g.max); e.mag--;
            e.cool = e.mag <= 0 ? g.reload : g.rof * rr(s, 0.8, 1.4);
            if (e.mag <= 0 && ai.cover && e.mode !== 'flee') { e.mode = 'cover'; e.cover = null; e.ct = 0; e.peek = null; }
          }
        } else { // гуль: преследует по пути, к последнему известному положению цели
          sp *= 1;
          const tx = sees ? tgt.x : e.lx, ty = sees ? tgt.y : e.ly;
          if (!(sees && td < e.r + tgt.r + def.bite.range + 6)) go(tx, ty);
          if (tgt && td < e.r + tgt.r + def.bite.range && e.cool <= 0) { damage(s, tgt, def.bite.dmg, e); e.cool = def.bite.cd; s.events.push({ t: 'bite', x: tgt.x, y: tgt.y }); }
        }
      } else {
        // блуждание по пути к случайной точке неподалёку
        e.mode = 'advance'; e.peek = null; e.cover = null;
        e.wt -= dt;
        if (!e.wgoal || e.wt <= 0) {
          e.wgoal = null; e.wt = rr(s, 3, 7);
          for (let k = 0; k < 8 && !e.wgoal; k++) { const a = rr(s, 0, 6.2832), r = rr(s, 100, 260), x = e.x + Math.cos(a) * r, y = e.y + Math.sin(a) * r; if (free(x, y)) e.wgoal = { x, y }; }
        }
        if (e.wgoal) { const v = go(e.wgoal.x, e.wgoal.y); if (!v || v.done) { e.wgoal = null; e.wt = Math.min(e.wt, 1); } }
        sp *= 0.35; if (want) e.ang = Math.atan2(my, mx);
      }

      // движение + проверка застревания
      const ml = hyp(mx, my); if (ml > 1) { mx /= ml; my /= ml; }
      e.x += mx * sp * dt; e.y += my * sp * dt; collide(s, e);
      e.sk -= dt;
      if (e.sk <= 0) {
        e.sk = 0.5;
        if (want && hyp(e.x - e.sx, e.y - e.sy) < sp * 0.5 * 0.25) { e.rp = 0; e.dk = 0; e.direct = false; e.path = null; e.wgoal = null; }
        e.sx = e.x; e.sy = e.y;
      }
    }
    // раздвинуть врагов друг от друга
    for (let i = 0; i < s.enemies.length; i++) for (let j = i + 1; j < s.enemies.length; j++) {
      const a = s.enemies[i], b = s.enemies[j], dx = b.x - a.x, dy = b.y - a.y, d = hyp(dx, dy), m = a.r + b.r;
      if (d > 0 && d < m) { const k = (m - d) / 2 / d; a.x -= dx * k; a.y -= dy * k; b.x += dx * k; b.y += dy * k; }
    }
  }
  Object.assign(PART, { stepEnemies });
})();
