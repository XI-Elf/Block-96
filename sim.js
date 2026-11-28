// Block-96 — симуляция. Без DOM и без Math.random: всё состояние в объекте `s`,
// случайность — из сида в s.rng. Сервер в будущем гоняет тот же step(), клиенты шлют команды.
'use strict';
(function () {
  const PART = (window.WL_SIM_INTERNAL = window.WL_SIM_INTERNAL || {});
  const { C, WT, addPlayer, applyAction, attachMods, carById, clamp, collide, damage, damageCar, derived, fire, freeSpot, initCars, invAdd, invCount, invTake, invWeight, los, newBase, newWorld, rayWall, rayWallAll, ri, rnd, rr, segAABB, setDoorCells, spawnEnemy, stepBullets, stepCars, stepDriving, stepEnemies, stepPlayer, toggleCar, wallsNear, weaponStats, xpNeed, zoneAt } = PART;

  // ---------- главный шаг ----------
  // inputs: { [playerId]: cmd }, actions: [{pid, type, ...}]
  function step(s, inputs, actions, dt) {
    s.tick++; s.t += dt;
    s.hour = ((s.t / 2.5 + (s.h0 == null ? 600 : s.h0 * 60)) / 60) % 24; // игровые сутки: 1 игровая минута = 2,5 с (24:1 по TDD, день 15 мин, сутки 60 мин); старт 15:00
    for (const a of actions) applyAction(s, s.players[a.pid], a);
    // Точки подключения модулей (см. README): если модуль задал свою функцию, она заменяет встроенную; встроенная доступна как WL_SIM.builtin.*
    const MP = window.WL_PLAYER, ME = window.WL_ENEMIES;
    if (s.cars === undefined && s.map && s.map.city) initCars(s);
    for (const id in s.players) { const p = s.players[id], cmd = inputs[id] || {}; p.aiming = !!(cmd.aim || cmd.fire); /* weapon raised (trigger held): ППС / Coalition warn first, see enemies.js weaponOut */ if (p.drive != null && !p.dead) { const dc = carById(s, p.drive); if (dc && dc.state !== 'wreck') { stepDriving(s, p, dc, cmd, dt); continue; } p.drive = null; } if (MP && MP.step) MP.step(s, p, cmd, dt, API); else stepPlayer(s, p, cmd, dt); }
    if (ME && ME.step) ME.step(s, dt, API); else stepEnemies(s, dt);
    stepBullets(s, dt); stepCars(s, dt);
    s.spawnTimer -= dt;
    if (s.spawnTimer <= 0) {
      s.spawnTimer = C.SPAWN.every;
      for (let i = 0; i < C.SPAWN.batch && s.enemies.length < C.SPAWN.cap; i++) spawnEnemy(s, rnd(s) < 0.45 ? 'raider' : 'ghoul');
    }
  }

  // API для модулей enemies.js / player.js: только эти функции, без доступа к внутренностям файла
  const API = { initCars, carById, toggleCar, damageCar, setDoorCells, damage, collide, freeSpot, los: (s, a, b) => los(s, a, b), rayWall, rayWallAll, wallsNear, fire, spawnEnemy, derived, weaponStats, attachMods, invCount, invAdd, invTake, rnd, rr, ri, clamp, zoneAt, builtin: null };
  window.WL_SIM = { API, zoneAt, newWorld, newBase, addPlayer, step, derived, weaponStats, attachMods, invWeight, invCount, xpNeed, segAABB, rayWallAll, WT };
  API.builtin = WL_SIM.builtin = { stepPlayer, stepEnemies };
})();
