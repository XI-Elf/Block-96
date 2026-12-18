// Player step and actions (use, pick up, interact).
// Part of the sim.js split (internal shared registry window.WL_SIM_INTERNAL). Load order matters: see index.html.
'use strict';
(function () {
  const PART = (window.WL_SIM_INTERNAL = window.WL_SIM_INTERNAL || {});
  const { C, D2R, addXp, canReachInterior, collide, damage, derived, fire, giveLoot, invAdd, invCount, invTake, invWeight, noise, rollLoot, toggleCar, weaponStats } = PART;

  function stepPlayer(s, p, cmd, dt) {
    if (p.dead || p.extracted) return;
    const d = derived(p), A = C.ABILITIES.adrenaline;
    p.adren = Math.max(0, p.adren - dt); p.adrenCd = Math.max(0, p.adrenCd - dt);
    p.hitFlash = Math.max(0, p.hitFlash - dt); p.evacLock = Math.max(0, (p.evacLock || 0) - dt);
    if (cmd.ability && p.adrenCd <= 0) { p.adren = A.dur; p.adrenCd = A.cd; s.events.push({ t: 'ability', pid: p.id }); }
    // рух
    let mx = cmd.mx || 0, my = cmd.my || 0; const ml = Math.hypot(mx, my);
    if (ml > 1) { mx /= ml; my /= ml; }
    const over = invWeight(p) > d.carry, ST = C.STAMINA;
    // біг: Shift витрачає витривалість; на нулі — втома, поки не відновиться поріг
    const wantSprint = !!cmd.sprint && ml > 0.1 && !p.search && !p.tired && p.stam > 0;
    p.sprinting = wantSprint;
    if (wantSprint) { p.stam = Math.max(0, p.stam - ST.drain * dt); p.stamDelay = ST.regenDelay; if (p.stam <= 0) p.tired = true; }
    else { p.stamDelay = Math.max(0, p.stamDelay - dt); if (p.stamDelay <= 0) p.stam = Math.min(d.stamMax, p.stam + ST.regen * (ml > 0.1 ? 0.6 : 1) * dt); if (p.tired && p.stam >= ST.recover) p.tired = false; }
    const speed = d.speed * (over ? 0.6 : 1) * (p.adren > 0 ? A.speed : 1) * (wantSprint ? ST.sprintMul : 1) * (p.search ? 0.0 : 1);
    // легка інерція: швидкість підтягується до цільової (розгін ~0.1 с, гальмування ~0.07 с), упор у стіну гасить швидкість
    const tvx = mx * speed, tvy = my * speed, k = Math.min(1, (ml > 0.05 ? 11 : 15) * dt);
    p.vx = (p.vx || 0) + (tvx - (p.vx || 0)) * k; p.vy = (p.vy || 0) + (tvy - (p.vy || 0)) * k;
    const px0 = p.x, py0 = p.y; p.x += p.vx * dt; p.y += p.vy * dt; collide(s, p);
    if (dt > 0) { const rx = (p.x - px0) / dt, ry = (p.y - py0) / dt; if (Math.abs(rx) < Math.abs(p.vx) * 0.5) p.vx = rx; if (Math.abs(ry) < Math.abs(p.vy) * 0.5) p.vy = ry; }
    p.moving = ml > 0.1 && !p.search;
    p.ax = cmd.ax ?? p.ax; p.ay = cmd.ay ?? p.ay;
    // зброя
    if (cmd.slot != null && p.weapons[cmd.slot] && cmd.slot !== p.cur) { p.cur = cmd.slot; p.reload = 0; p.shellLoad = false; p.cool = Math.max(p.cool, 0.25); }
    const ws = weaponStats(p);
    p.cool -= dt; p.melee = Math.max(0, p.melee - dt);
    p.bloom = Math.max(0, p.bloom - dt * 6);
    if (ws) {
      const { w, def } = ws;
      const reserve = invCount(p, def.ammo);
      if (cmd.reload && p.reload <= 0 && w.mag < def.mag && reserve > 0) p.reload = def.reload * d.reloadMul * (p.adren > 0 ? A.reload : 1);
      if (p.reload > 0) {
        if (!p.shellLoad) { // v80: a shell-by-shell reload is driven by player.js alone (this branch would fill the whole magazine)
          p.reload -= dt;
          if (p.reload <= 0) { const k = invTake(p, def.ammo, def.mag - w.mag); w.mag += k; p.reload = 0; }
        }
      } else if (cmd.fire && p.cool <= 0 && !p.search) {
        if (w.mag > 0) {
          const ang = Math.atan2(p.ay - p.y, p.ax - p.x);
          const m = ws.m, spread = (def.spread + (p.moving ? def.moveSpread : 0) + (p.sprinting ? C.STAMINA.spreadAdd : 0) + p.bloom) * d.spreadMul * m.spread;
          fire(s, p, m.dmg === 1 ? def : Object.assign({}, def, { dmg: def.dmg * m.dmg }), ang, spread, ws.eff, ws.max, { quiet: m.noise < 0.6, kick: def.kick * m.kick });
          w.mag--; p.cool = def.rof; p.bloom = Math.min(p.bloom + def.bloom * m.bloom, 12);
          noise(s, p.x, p.y, 650 * m.noise * (p.sprinting ? C.STAMINA.noiseMul : 1));
        } else if (reserve > 0) { p.reload = def.reload * d.reloadMul; }
        else { p.cool = 0.4; s.events.push({ t: 'empty', pid: p.id }); }
      }
    }
    // ближній бій (другорядний)
    if (cmd.melee && p.melee <= 0) {
      p.melee = C.MELEE.cooldown;
      const ang = Math.atan2(p.ay - p.y, p.ax - p.x);
      s.events.push({ t: 'melee', x: p.x, y: p.y, a: ang });
      for (const e of [...s.enemies]) {
        const dx = e.x - p.x, dy = e.y - p.y, dist = Math.hypot(dx, dy);
        let da = Math.abs(Math.atan2(dy, dx) - ang); if (da > Math.PI) da = 2 * Math.PI - da;
        if (dist < C.MELEE.range + e.r + p.r && da < C.MELEE.arc * D2R / 2) {
          damage(s, e, d.melee, p);
          if (s.enemies.includes(e)) { e.x += dx / dist * 22; e.y += dy / dist * 22; collide(s, e); }
        }
      }
    }
    // обшук (утримувати E)
    if (cmd.interact) {
      let best = null, bd = 20;
      for (const c of s.containers) if (!c.searched && canReachInterior(s, p, c)) { const dd = Math.hypot(c.x - p.x, c.y - p.y); if (dd < bd) { bd = dd; best = c; } }
      if (best && (!p.search || p.search.id !== best.id)) p.search = { id: best.id, t: 0, need: C.CONTAINERS[best.kind].time * d.searchMul + (best.locked ? 3.5 : 0) };
      if (!best) p.search = null;
      const G = s.map.gate, atGate = Math.hypot(p.x - G.x, p.y - G.y) < G.r;
      if (s.mode === 'base') { if (atGate) { p.extract += dt; if (p.extract >= 1) { p.extract = 0; s.events.push({ t: 'depart', pid: p.id }); } } else p.extract = 0; }
      else if (!best && atGate) { // ворота: потрібен ключ, потім утримувати E
        if (invCount(p, C.EXTRACTION.keyItem) > 0) {
          p.extract += dt;
          if (p.extract >= C.EXTRACTION.holdTime) { p.extracted = true; s.events.push({ t: 'extract', pid: p.id }); }
        } else { p.nag -= dt; if (p.nag <= 0) { p.nag = 3; s.events.push({ t: 'toast', pid: p.id, text: 'Ворота замкнено: знайди ключ евакуації' }); } }
      } else p.extract = 0;
      const nd = s.mode === 'base' ? null : s.map.nodes.find(n => Math.hypot(n.x - p.x, n.y - p.y) < n.r);
      if (!best && nd && !atGate) { // вузол ОСІ: відкрити дотиком (3 с) або аварійно евакуюватися (канал 15 с, переривається шкодою, 60 с заборони після шкоди)
        if (!nd.open) { p.nodeT = (p.nodeT || 0) + dt; if (p.nodeT >= 3) { nd.open = true; p.nodeT = 0; s.events.push({ t: 'node', pid: p.id, id: nd.id, name: nd.name }); } }
        else if (p.evacLock > 0) { p.nodeT = 0; p.nag -= dt; if (p.nag <= 0) { p.nag = 3; s.events.push({ t: 'toast', pid: p.id, text: `Вузол заблоковано після поранення: ще ${Math.ceil(p.evacLock)} с` }); } }
        else { p.nodeT = (p.nodeT || 0) + dt; if (p.nodeT >= 15) { p.extracted = true; s.events.push({ t: 'extract', pid: p.id, node: nd.id }); } }
      } else p.nodeT = 0;
      if (p.search) {
        p.search.t += dt;
        if (p.search.t >= p.search.need) {
          const c = s.containers.find(q => q.id === p.search.id); c.searched = true; p.search = null; p.looted++;
          const loot = c.loot || rollLoot(s, c.kind, p);
          if (!loot.length) s.events.push({ t: 'toast', pid: p.id, text: `${C.CONTAINERS[c.kind].name}: порожньо` });
          if (c.locked) { c.locked = false; const car = s.cars && s.cars.find(q => q.id === c.carId); if (car) car.locked = false; s.events.push({ t: 'msg', pid: p.id, text: 'Замок зламано' }); } giveLoot(s, p, loot); addXp(s, p, C.XP.container); s.events.push({ t: 'found', pid: p.id, name: C.CONTAINERS[c.kind].name, items: loot.map(([id, n]) => [C.ITEMS[id].name, n]) });
          if (c.key) { invAdd(p, C.EXTRACTION.keyItem, 1); s.events.push({ t: 'toast', pid: p.id, text: `Знайдено: ${C.ITEMS[C.EXTRACTION.keyItem].name}. Іди до воріт`, hot: true }); s.events.push({ t: 'key', pid: p.id }); }
          if (c.kind === 'body') s.containers = s.containers.filter(q => q !== c);
        }
      }
    } else { p.search = null; p.extract = 0; p.nodeT = 0; }
    // потреби (на базі не витрачаються)
    if (s.mode === 'base') return;
    const N = C.NEEDS;
    p.hunger = Math.max(0, p.hunger - N.hunger * d.needMul * dt);
    p.thirst = Math.max(0, p.thirst - N.thirst * d.needMul * dt);
    if (p.hunger <= 0 || p.thirst <= 0) damage(s, p, N.starve * dt, null);
    else if (p.hunger > N.regenAbove && p.thirst > N.regenAbove) p.hp = Math.min(d.maxHp, p.hp + N.regen * dt);
  }

  // UI-дії гравця — теж команди (мережею підуть так само)
  function applyAction(s, p, a) {
    if (!p || p.dead) return;
    const d = derived(p);
    if (a.type === 'veh') { // F: car if one is in reach (or already driving), otherwise the flashlight (v80)
      const FL = C.FLAGS, near = p.drive != null || (s.cars || []).some(c => B96_VEH.distTo(c, p.x, p.y) < 26);
      if (near || !FL || !FL.flashlight) { p.flash = false; toggleCar(s, p); return; }
      if (!p.dead) { p.flash = !p.flash; s.events.push({ t: 'msg', pid: p.id, text: p.flash ? 'Ліхтар увімкнено' : 'Ліхтар вимкнено' }); }
      return;
    }
    if (a.type === 'use') {
      const it = p.inv[a.idx]; if (!it) return; const def = C.ITEMS[it.id];
      if (def.kind === 'heal') { p.hp = Math.min(d.maxHp, p.hp + def.heal * d.healMul); invTake(p, it.id, 1); s.events.push({ t: 'toast', pid: p.id, text: `${def.name}: +${Math.round(def.heal * d.healMul)} HP` }); }
      else if (def.kind === 'food') { if (def.food) p.hunger = Math.min(100, p.hunger + def.food); if (def.water) p.thirst = Math.min(100, p.thirst + def.water); invTake(p, it.id, 1); }
    } else if (a.type === 'drop') {
      const it = p.inv[a.idx]; if (it) invTake(p, it.id, it.n);
    } else if (a.type === 'equip') {
      const it = p.inv[a.idx]; if (!it || C.ITEMS[it.id].kind !== 'weapon') return;
      invTake(p, it.id, 1);
      const old = p.weapons[p.cur]; p.weapons[p.cur] = { id: it.id, mag: 0 }; p.reload = 0;
      if (old) { invAdd(p, C.WEAPONS[old.id].ammo, old.mag); invAdd(p, old.id, 1); }
    } else if (a.type === 'attach') { // встановити знайдене навісне на зброю в руках
      const it = p.inv[a.idx], w = p.weapons[p.cur]; if (!it || !w || C.ITEMS[it.id].kind !== 'attach') return;
      const slot = C.ATTACH[it.id].slot; w.att = w.att || {};
      invTake(p, it.id, 1); if (w.att[slot]) invAdd(p, w.att[slot], 1); w.att[slot] = it.id;
    } else if (a.type === 'detach') {
      const w = p.weapons[p.cur]; if (!w || !w.att || !w.att[a.key]) return;
      invAdd(p, w.att[a.key], 1); delete w.att[a.key];
    } else if (a.type === 'stat') {
      if (s.mode === 'base' && p.statPts > 0 && p.stats[a.key] < C.STATS.max) { const before = d.maxHp; p.stats[a.key]++; p.statPts--; p.hp += derived(p).maxHp - before; }
    } else if (a.type === 'skill') {
      if (s.mode === 'base' && p.skillPts > 0 && p.skills[a.key] < C.SKILLS.max) { p.skills[a.key]++; p.skillPts--; }
    }
  }
  Object.assign(PART, { applyAction, stepPlayer });
})();
