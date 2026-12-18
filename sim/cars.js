// Vehicles in the simulation: init, damage, explosions, driving, enter/exit.
// Part of the sim.js split (internal shared registry window.WL_SIM_INTERNAL). Load order matters: see index.html.
'use strict';
(function () {
  const PART = (window.WL_SIM_INTERNAL = window.WL_SIM_INTERNAL || {});
  const { collide, damage, freeSpot, grid, gridAdd, invCount, invTake, noise, rnd } = PART;

  // ---------- машини: фізичні об’єкти ----------
  const CAR = { hw: 22.5, hh: 9, vmax: 125, acc: 95, brake: 170, turn: 2.8, hp: 140, boomR: 78 };
  const angDiff = (a, b) => { let d = (a - b) % (2 * Math.PI); if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; return d; };
  function carRect(c) { const hz = Math.abs(Math.cos(c.ang)) >= Math.abs(Math.sin(c.ang)), hw = hz ? CAR.hw : CAR.hh, hh = hz ? CAR.hh : CAR.hw; return { x: c.x - hw, y: c.y - hh, w: hw * 2, h: hh * 2 }; }
  function syncWall(s, c, parked) {
    const walls = s.map.walls, ids = c.wis || (c.wis = [c.wi]);
    if (!parked) { for (const i of ids) { const w = walls[i]; if (w) { w.x = -1e5; w.y = -1e5; } } return; }
    const bx = B96_VEH.wallBoxes(c);
    while (ids.length < bx.length) { walls.push({ x: -1e5, y: -1e5, w: 1, h: 1, kind: 'car', col: null, low: true, carId: c.id }); ids.push(walls.length - 1); }
    grid(s);
    ids.forEach((i, k) => { const w = walls[i], b = bx[k]; if (!w) return; if (b) { w.x = b.x; w.y = b.y; w.w = b.w; w.h = b.h; w.wreck = c.state === 'wreck'; w.carId = c.id; gridAdd(s, i); } else { w.x = -1e5; w.y = -1e5; w.w = 1; w.h = 1; } });
  }
  function initCars(s) {
    s.cars = []; const CT = s.map.city; if (!CT || !CT.cars) return;
    for (const i of CT.cars) {
      const w = s.map.walls[i]; if (!w || w.kind !== 'car') continue;
      const hz = w.w >= w.h, c = { id: s.nextId++, wi: i, x: w.x + w.w / 2, y: w.y + w.h / 2, ang: (hz ? 0 : Math.PI / 2) + (rnd(s) < 0.5 ? Math.PI : 0), v: 0, hp: CAR.hp, maxHp: CAR.hp, fuel: 25 + rnd(s) * 75, locked: rnd(s) < 0.55, state: 'ok', driver: null, cont: null, burnT: 0, fl: rnd(s) < 0.5, moving: false };
      let bk = null, bd = 34; for (const k of s.containers) if (k.kind === 'car') { const d = Math.hypot(k.x - c.x, k.y - c.y); if (d < bd) { bd = d; bk = k; } }
      if (bk) { c.cont = bk.id; bk.locked = c.locked; bk.carId = c.id; }
      w.carId = c.id; B96_VEH.init(c, () => rnd(s), Math.max(w.w, w.h)); c.hp = c.maxHp; c.wis = [i]; s.cars.push(c); syncWall(s, c, true);
    }
  }
  const carById = (s, id) => (s.cars || []).find(c => c.id === id);
  function explode(s, c, src) {
    c.state = 'wreck'; c.moving = false; c.v = 0; c.hp = 0; c.burnT = 0; c.smokeT = 25;
    const R = CAR.boomR; s.events.push({ t: 'boom', x: c.x, y: c.y, r: R }); noise(s, c.x, c.y, 1100);
    if (c.driver != null) { const dp = s.players[c.driver]; if (dp) { dp.drive = null; dp.x += 0; damage(s, dp, 70, null); } c.driver = null; }
    syncWall(s, c, true);
    if (c.cont != null) { const k = s.containers.find(q => q.id === c.cont); if (k) k.searched = true; } // вантаж згорів
    for (const p of Object.values(s.players)) { if (p.dead || p.extracted) continue; const d = Math.hypot(p.x - c.x, p.y - c.y); if (d < R) damage(s, p, 10 + 55 * (1 - d / R), null); }
    for (const e of s.enemies.slice()) { const d = Math.hypot(e.x - c.x, e.y - c.y); if (d < R) damage(s, e, 20 + 110 * (1 - d / R), src && s.players[src.id] ? src : null); }
    for (const o of s.cars) { if (o === c || o.state === 'wreck') continue; const d = Math.hypot(o.x - c.x, o.y - c.y); if (d < R * 1.1) damageCar(s, o, 75 * (1 - d / (R * 1.1)), src); }
  }
  function damageCar(s, c, amt, src) {
    if (c.state === 'wreck') return;
    c.hp -= amt; s.events.push({ t: 'carhit', x: c.x, y: c.y });
    if (c.driver != null) { const dp = s.players[c.driver]; if (dp && src !== dp) damage(s, dp, amt * 0.18, src); }
    if (c.hp <= 0) { if (c.state !== 'burn') { c.state = 'burn'; c.burnT = 0.9; } else c.burnT = Math.min(c.burnT, 0.9); }
    else if (c.hp < c.maxHp * 0.35 && c.state === 'ok') { c.state = 'burn'; c.burnT = 5 + rnd(s) * 3; if (c.driver != null) { s.events.push({ t: 'msg', pid: c.driver, text: 'Машина горить — виходь (F)!' }); } }
    c._src = src;
  }
  function stepCars(s, dt) {
    if (!s.cars) return;
    for (const c of s.cars) {
      if (c.state === 'burn') { c.burnT -= dt; if (c.burnT <= 0) explode(s, c, c._src); }
      else if (c.state === 'wreck' && c.smokeT > 0) c.smokeT -= dt;
    }
  }
  function stepDriving(s, p, c, cmd, dt) {
    p.hitFlash = Math.max(0, (p.hitFlash || 0) - dt); p.evacLock = Math.max(0, (p.evacLock || 0) - dt);
    const mx = cmd.mx || 0, my = cmd.my || 0, ml = Math.min(1, Math.hypot(mx, my));
    if (cmd.reload && !p._rl && c.fuel < 100 && invCount(p, 'fuel') > 0) { invTake(p, 'fuel', 1); c.fuel = Math.min(100, c.fuel + 50); s.events.push({ t: 'msg', pid: p.id, text: 'Залито каністру: пальне ' + Math.round(c.fuel) + '%' }); } else if (cmd.reload && !p._rl && c.fuel < 100) s.events.push({ t: 'msg', pid: p.id, text: 'Немає каністри' });
    p._rl = !!cmd.reload;
    const fuelOk = c.fuel > 0 && c.state !== 'wreck';
    c.vPrev = c.v; c.brake = false;
    const T = B96_VEH.typeOf(c), r0 = B96_VEH.drive(c, cmd.thr !== undefined || cmd.str !== undefined ? { thr: cmd.thr, str: cmd.str } : { mx, my }, dt, { noFuel: !fuelOk, slow: c.state === 'burn' ? 0.8 : 1 });
    c.brake = Math.abs(c.v) < Math.abs(c.vPrev) - 0.3;
    if (fuelOk) c.fuel = Math.max(0, c.fuel - (0.03 + 0.22 * Math.abs(c.v) / T.vmax) * dt);
    const ux = Math.cos(c.ang), uy = Math.sin(c.ang); let nx = r0.x, ny = r0.y, push = 0;
    for (let it = 0; it < 2; it++) for (const cc of B96_VEH.circles(c, nx, ny, c.ang)) { const e = { x: cc.x, y: cc.y, r: cc.r }, ex = e.x, ey = e.y; collide(s, e); const dx = e.x - ex, dy = e.y - ey; nx += dx; ny += dy; push += Math.hypot(dx, dy); }
    c.x = nx; c.y = ny;
    if (push > 0.8 && Math.abs(c.v) > 12) { const imp = Math.abs(c.v); if (imp > 35) { damageCar(s, c, (imp - 35) * 0.4, null); s.events.push({ t: 'crash', x: c.x, y: c.y, v: imp }); noise(s, c.x, c.y, 500); } c.v *= -0.15; }
    else if (push > 0.3) c.v *= 0.9;
    if (Math.abs(c.v) > 35) for (const e of s.enemies.slice()) { // наїзд
      if ((e._runT || 0) > s.t) continue; if (B96_VEH.distTo(c, e.x, e.y) < 3 + e.r) { e._runT = s.t + 0.5; damage(s, e, Math.abs(c.v) * 0.7, p); e.x += ux * 14; e.y += uy * 14; collide(s, e); damageCar(s, c, 2, null); }
    }
    c.moving = true; p.x = c.x; p.y = c.y; p.vx = p.vy = 0; p.moving = false; p.search = null; p.carAng = c.ang;
    p.nodeT = 0; p.extract = 0;
  }
  function toggleCar(s, p) {
    if (p.dead) return;
    if (p.drive != null) { // вийти
      const c = carById(s, p.drive); p.drive = null; if (!c) return; c.driver = null; c.v = 0; c.moving = false;
      let placed = false;
      for (const q of B96_VEH.exitPoints(c)) if (!placed && freeSpot(s, q.x, q.y, p.r + 1)) { p.x = q.x; p.y = q.y; placed = true; }
      syncWall(s, c, true); return;
    }
    let best = null, bd = 44;
    for (const c of s.cars || []) { const d = B96_VEH.distTo(c, p.x, p.y); if (d < 26 && d < bd) { bd = d; best = c; } }
    if (!best) return;
    if (best.state === 'wreck') { s.events.push({ t: 'msg', pid: p.id, text: 'Згорілий остов' }); return; }
    if (best.locked) { s.events.push({ t: 'msg', pid: p.id, text: 'Замкнено: зламай замок (тримай E) або розбий скло пострілом' }); return; }
    if (best.fuel <= 0) { s.events.push({ t: 'msg', pid: p.id, text: 'Бак порожній' }); return; }
    if (best.driver != null) return;
    p.drive = best.id; best.driver = p.id; best.moving = true; p.search = null; syncWall(s, best, false);
    s.events.push({ t: 'msg', pid: p.id, text: 'За кермом. W газ, S гальмо й назад, A/D кермо, F — вийти' });
  }
  Object.assign(PART, { carById, damageCar, initCars, stepCars, stepDriving, toggleCar });
})();
