// Frame render, search bar, aim line.
// Part of the game.js split (internal shared registry window.WL_CLIENT_INTERNAL). Load order matters: see index.html.
'use strict';
(function () {
  const PART = (window.WL_CLIENT_INTERNAL = window.WL_CLIENT_INTERNAL || {});
  const CS = (PART.G = PART.G || {});
  const { C, LOCAL, MH, S, SCR, aimWorld, carHint, ctx, ctxFlat, ctxScr, drawActor, drawBuilding, drawCarFx, drawCompass, drawContainer3D, drawDirMarks, drawFog, drawGate, drawGroundMarks, drawGroundWorld, drawInteriors, drawKioskSigns, drawLabels, drawLights, drawNodes, drawPoints, drawPoleWires, drawShadows, drawWall, drawWires, flurries, flushLampLight, getVisibleBuildings, hookEnv, hull, innerShown, kick, lightBegin, lightOcclude, nightK, prints, ptIn, sfx, updateInside } = PART;

  function render(dt) {
    if (CS.fp && PART.renderFP) return PART.renderFP(dt); // first-person view (client/fp.js); this isometric path stays as the ?view=iso fallback
    const p = CS.s.players[LOCAL];
    // камера: гравець + винесення до прицілу
    const am = aimWorld(p), lx = Math.max(-170, Math.min(170, (am.x - p.x) * 0.22)), ly = Math.max(-170, Math.min(170, (am.y - p.y) * 0.22));
    kick.x *= Math.exp(-dt * 12); kick.y *= Math.exp(-dt * 12);
    const fo = window.WL_FEEL ? WL_FEEL.camera(p, dt) : { x: 0, y: 0 };
    if (window.WL_FEEL && !p.dead) WL_FEEL.update(p, dt, { sfx });
    // ПКМ (утримувати): камера плавно зміщується до курсора ще на 10 м; після відпускання повертається
    CS.lookK += ((CS.mouse.look && !p.dead ? 1 : 0) - CS.lookK) * Math.min(1, dt * 5);
    const adx = am.x - p.x, ady = am.y - p.y, adl = Math.hypot(adx, ady) || 1, lkx = adx / adl * 100 * CS.lookK, lky = ady / adl * 100 * CS.lookK;
    const tx = p.x + lx + lkx - CS.VW / 2 + kick.x + fo.x, ty = p.y + ly + lky - CS.VH / 2 + kick.y + fo.y;
    CS.cam.x += (tx - CS.cam.x) * Math.min(1, dt * 8); CS.cam.y += (ty - CS.cam.y) * Math.min(1, dt * 8);
    if (window.WL_ENEMIES && WL_ENEMIES.setCamera) WL_ENEMIES.setCamera(CS.cam.x + CS.VW / 2 - p.x, CS.cam.y + CS.VH / 2 - p.y); // зсув центру камери від гравця, світ. px
    CS.shake = Math.max(0, CS.shake - dt * 30); CS.hurt = Math.max(0, CS.hurt - dt);
    if (p.moving && !p.dead && Math.hypot(p.x - CS.lastPrint.x, p.y - CS.lastPrint.y) > 12) { CS.lastPrint = { x: p.x, y: p.y }; prints.push({ x: p.x, y: p.y + 6, a: Math.atan2(p.ay - p.y, p.ax - p.x), side: prints.length % 2 ? 5 : -5, age: 0 }); if (prints.length > 170) prints.shift(); }
    CS.shx = (Math.random() - 0.5) * CS.shake; CS.shy = (Math.random() - 0.5) * CS.shake;
    ctxScr(); ctx.fillStyle = '#0a121a'; ctx.fillRect(0, 0, CS.W, CS.H);
    CS.visibleBuildings = getVisibleBuildings();
    CS.visWalls = WL_SIM.API.wallsNear(CS.s, CS.cam.x - 300, CS.cam.y - 300, CS.cam.x + CS.VW + 300, CS.cam.y + CS.VH + 300);
    // --- плаский шар: земля, сліди, тіні, підлога приміщень, контейнери
    ctxFlat(); ctx.imageSmoothingEnabled = true;
    const gx = Math.max(0, CS.cam.x), gy = Math.max(0, CS.cam.y);
    if (CS.ground.world) drawGroundWorld(); else { const gw = Math.min(CS.ground.width / CS.GS - gx, CS.VW - (gx - CS.cam.x)), gh = Math.min(CS.ground.height / CS.GS - gy, CS.VH - (gy - CS.cam.y)); if (gw > 0 && gh > 0) ctx.drawImage(CS.ground, gx * CS.GS, gy * CS.GS, gw * CS.GS, gh * CS.GS, gx - CS.cam.x, gy - CS.cam.y, gw, gh); }
    drawGroundMarks(dt); drawShadows(); updateInside(p); drawInteriors();
    const vx0 = CS.cam.x - 80, vx1 = CS.cam.x + CS.VW + 80, vy0 = CS.cam.y - 80, vy1 = CS.cam.y + CS.VH + 80;
    // --- ізометричний шар: будівлі, стіни, реквізит, люди, за глибиною (x+y)
    ctxScr();
    drawGate(p); drawPoints(p); drawNodes(p);
    const list = [], pS = SCR(p.x, p.y), pk = p.x + p.y;
    for (const w of CS.visWalls) { if (w.kind === 'bldg' || w.kind === 'water' || w.kind === 'door' || w.kind === 'win' || w.kind === 'car' || w._ox != null) continue; if (w.inb != null && !innerShown(w.inb)) continue; list.push({ k: w.x + w.w / 2 + w.y + w.h / 2, w }); }
    { const hh = CS.s.hour == null ? 10 : CS.s.hour, nkc = (hh >= 17 || hh < 9) ? 1 : hh >= 16 ? hh - 16 : hh >= 9 && hh < 10 ? 10 - hh : 0, cenv = { ctx, SCR, MH, night: nkc, t: performance.now() / 1000, zoom: CS.zoom };
      for (const c of CS.s.cars || []) if (c.x > vx0 - 80 && c.x < vx1 + 80 && c.y > vy0 - 80 && c.y < vy1 + 140) list.push({ k: c.x + c.y, fn: () => B96_VEH.draw(cenv, c) }); }
    for (const c of CS.s.containers) if (c.kind !== 'car' && c.x > vx0 && c.x < vx1 && c.y > vy0 && c.y < vy1 + 60 && (c.inb == null || innerShown(c.inb))) list.push({ k: c.x + c.y, fn: () => drawContainer3D(c, p) });
    if (window.WL_HOUSES && WL_HOUSES.items) for (const b of CS.ents || []) if (b.int && innerShown(b.id)) for (const it of WL_HOUSES.items(b, hookEnv())) list.push(it);
    const ib0 = CS.insideId >= 0 && CS.ents ? CS.ents.find(x => x.id === CS.insideId) : null, insB = ib0 ? (() => { const c0 = SCR(ib0.c.x, ib0.c.y); return { sx: c0.x, sy: c0.y - MH(0.8) }; })() : null;
    const bldItems = [];
    if (CS.s.map.city) for (const b of CS.visibleBuildings) {
      const q = SCR(b.c.x, b.c.y), rad = Math.hypot(b.w, b.d) / 2 * CS.Kx * 1.1 + 20;
      if (q.x < -rad || q.x > CS.W + rad || q.y + rad < -20 || q.y - MH(b.h) - rad > CS.H + 20) continue;
      // зріз ближньої стіни: будівля перед гравцем, що його закриває, опускається до пояса (непрозорість не змінюється)
      let tg = 0; const k = b.c.x + b.c.y;
      let bx0 = 1e9, by0 = 1e9, bx1 = -1e9, by1 = -1e9; for (const r of b.poly) { if (r.x < bx0) bx0 = r.x; if (r.x > bx1) bx1 = r.x; if (r.y < by0) by0 = r.y; if (r.y > by1) by1 = r.y; }
      const bbx = [bx0, by0, bx1, by1], bps = b.poly.map(r => SCR(r.x, r.y)), Hf = MH(b.h), hl = hull(bps.concat(bps.map(r => ({ x: r.x, y: r.y - Hf }))));
      // порядок «будівля попереду точки» за габаритом, а не за центром: довгий будинок інакше малюється позаду гравця, що стоїть біля його дальнього торця
      const inFront = (px, py, kk) => (px > bx1 || py > by1) ? false : (px < bx0 || py < by0) ? true : k >= kk;
      bldItems.push({ k, bb: bbx, hl, b });
      if (!p.dead && !(b.inner && ptIn(p.x, p.y, b.inner))) {
        // ззовні: лише будівля попереду гравця; усередині будівлі: будь-яка інша будівля, чия маса перекриває гравця або його приміщення
        if (inFront(p.x, p.y, pk) && Math.abs(q.x - pS.x) < rad && pS.y - MH(0.9) > q.y - MH(b.h) - rad && pS.y - MH(0.9) < q.y + rad && ptIn(pS.x, pS.y - MH(0.9), hl)) tg = 1;
        else if (CS.insideId >= 0) { if (ptIn(pS.x, pS.y - MH(0.9), hl) || (insB && ptIn(insB.sx, insB.sy, hl))) tg = 1; else { const R = 190; for (let j = -2; j <= 2 && !tg; j++) for (let i = -2; i <= 2; i++) if (ptIn(pS.x + i * R / 2, pS.y - MH(0.9) + j * R / 2, hl)) { tg = 1; break; } } }
      }
      b.cut = (b.cut || 0) + (tg - (b.cut || 0)) * 0.22; if (b.cut < 0.01) b.cut = 0;
      list.push({ k, bd: b });
    }
    for (const e of CS.s.enemies) { if (e.x < vx0 || e.x > vx1 || e.y < vy0 || e.y > vy1 + 120) continue; const q = SCR(e.x, e.y); if (q.x < -60 || q.x > CS.W + 60 || q.y < -40 || q.y > CS.H + 160) continue; let hid = false; for (const b of CS.ents || []) if (!innerShown(b.id) && ptIn(e.x, e.y, b.inner)) { hid = true; break; } if (!hid && (!window.WL_VISION || WL_VISION.entAlpha(CS.s, CS.s.players[LOCAL], e, dt) > 0.04)) list.push({ k: e.x + e.y, a: e }); }
    { // трупи: ворог зник із s.enemies -> тримаємо його в списку малювання 8 с з dead:true (падіння)
      const cur = new Set(CS.s.enemies);
      for (const e of CS.prevEn) if (!cur.has(e)) { e.dead = true; e.hp = 0; e._cT = 0; CS.corpses.push(e); }
      CS.prevEn = CS.s.enemies.slice();
      for (let i = CS.corpses.length - 1; i >= 0; i--) { const c = CS.corpses[i]; c._cT += dt; if (c._cT > 8) { CS.corpses.splice(i, 1); continue; } if (c.x < vx0 || c.x > vx1 || c.y < vy0 || c.y > vy1 + 120) continue; list.push({ k: c.x + c.y, a: c, pl: false }); }
    }
    for (const id in CS.s.players) if (!CS.s.players[id].dead && !CS.s.players[id].extracted && CS.s.players[id].drive == null) list.push({ k: CS.s.players[id].x + CS.s.players[id].y + 0.5, a: CS.s.players[id], pl: true });
    for (const it of list) if (it.a && bldItems.length) { // актор і будівля: порядок за габаритом будинку
      const a = it.a, q = SCR(a.x, a.y), yy = q.y - MH(0.9);
      for (const bi of bldItems) { const bb = bi.bb; if (a.x > bb[2] || a.y > bb[3]) { if (it.k <= bi.k && ptIn(q.x, yy, bi.hl)) it.k = bi.k + 0.01; } else if ((a.x < bb[0] || a.y < bb[1]) && ptIn(q.x, yy, bi.hl)) { if (it.k >= bi.k) it.k = bi.k - 0.01; } }
    }
    list.sort((a, b) => a.k - b.k);
    lightBegin();
    for (const it of list) { if (it.bd) { drawBuilding(it.bd); lightOcclude(it.bd); } else if (it.w) drawWall(it.w); else if (it.fn) it.fn(); else drawActor(it.a, it.pl); }
    ctx.globalAlpha = 1; drawCarFx(dt, p); drawWires(); drawPoleWires(); drawLabels(); drawKioskSigns();
    // кулі
    ctx.save(); ctx.lineCap = 'round';
    for (const b of CS.s.bullets) {
      const q = SCR(b.x, b.y), x = q.x, y = q.y - MH(1.3), k = 0.018, dxs = (b.vx - b.vy) * CS.Kx * k, dys = (b.vx + b.vy) * CS.Kx / 2 * k;
      const bc = b.faction === 'players' ? '#22f2ff' : '#ff2bd6'; ctx.strokeStyle = bc; ctx.shadowColor = bc; ctx.shadowBlur = 8; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(x - dxs, y - dys); ctx.lineTo(x, y); ctx.stroke();
    }
    ctx.restore();
    // ніч і світло (плаский шар для плям світла)
    ctx.fillStyle = 'rgba(6,12,28,0.40)'; ctx.fillRect(0, 0, CS.W, CS.H);
    ctxFlat(); drawLights(); ctxScr();
    flushLampLight();
    if (window.WL_BEH_X) WL_BEH_X.draw(ctx, { SCR, Kx: CS.Kx, s: CS.s }); // дим, вогонь, розтяжки (behavior/extras.js)
    // ефекти
    ctx.save();
    CS.fx = CS.fx.filter(f => (f.life -= dt) > 0);
    for (const f of CS.fx) {
      const qq = SCR(f.x, f.y), t = f.life / f.max; ctx.save(); ctx.translate(qq.x, qq.y - MH(0.9)); ctx.scale(CS.Kx * 1.2, CS.Kx * 1.2); const x = 0, y = 0;
      const solid = f.k === 'smoke' || f.k === 'casing' || f.k === 'chip';
      ctx.globalCompositeOperation = solid ? 'source-over' : 'lighter';
      if (f.k === 'smoke') {
        f.x += f.vx * dt; f.y += f.vy * dt; f.vx *= 0.96; f.vy *= 0.96; const r = f.r + f.grow * (1 - t);
        const sg = ctx.createRadialGradient(x, y, 0, x, y, r); sg.addColorStop(0, 'rgba(150,164,180,' + (f.a0 * t) + ')'); sg.addColorStop(1, 'rgba(100,112,126,0)');
        ctx.globalAlpha = 1; ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
      }
      else if (f.k === 'casing') { f.vy += 260 * dt; f.x += f.vx * dt; f.y += f.vy * dt; f.vx *= 0.97; ctx.globalAlpha = Math.min(1, t * 3); ctx.fillStyle = '#8a8fa0'; ctx.fillRect(x - 1, y - 1, 3, 2); }
      else if (f.k === 'chip') { f.x += f.vx * dt; f.y += f.vy * dt; f.vx *= 0.92; f.vy *= 0.92; ctx.globalAlpha = t; ctx.fillStyle = '#7b8a96'; ctx.fillRect(x - 1, y - 1, 2, 2); }
      else if (f.k === 'light') { const lg = ctx.createRadialGradient(x, y, 0, x, y, 110); lg.addColorStop(0, f.color); lg.addColorStop(1, 'rgba(0,0,0,0)'); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.34 * t; ctx.fillStyle = lg; ctx.beginPath(); ctx.arc(x, y, 110, 0, 7); ctx.fill(); ctx.globalCompositeOperation = 'source-over'; }
      else if (f.k === 'boom') { const k = 1 - t, rr = f.r * CS.Kx * 0.8 * (0.3 + k), g2 = ctx.createRadialGradient(x, y, 0, x, y, rr); g2.addColorStop(0, `rgba(255,240,180,${0.9 * t})`); g2.addColorStop(0.4, `rgba(255,150,50,${0.6 * t})`); g2.addColorStop(1, 'rgba(255,80,20,0)'); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = g2; ctx.beginPath(); ctx.ellipse(x, y, rr, rr * 0.55, 0, 0, 7); ctx.fill(); }
      else if (f.k === 'flash') { ctx.fillStyle = f.color; ctx.globalAlpha = t; ctx.beginPath(); ctx.arc(x, y, 10 + 8 * (1 - t), 0, 7); ctx.fill(); }
      else if (f.k === 'spark') { f.x += f.vx * dt; f.y += f.vy * dt; ctx.fillStyle = f.color; ctx.globalAlpha = t; ctx.fillRect(x - 1.5, y - 1.5, 3, 3); }
      else if (f.k === 'ring') { ctx.strokeStyle = f.color; ctx.globalAlpha = t; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, 30 * (1 - t) + 8, 0, 7); ctx.stroke(); }
      else if (f.k === 'puff') { ctx.fillStyle = '#8a84a8'; ctx.globalAlpha = t * 0.4; ctx.beginPath(); ctx.arc(x, y + 8, 4 + 6 * (1 - t), 0, 7); ctx.fill(); }
      else if (f.k === 'arc') { ctx.strokeStyle = '#f4f2ff'; ctx.globalAlpha = t; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x, y, 34, f.a - 0.6, f.a + 0.6); ctx.stroke(); }
      ctx.restore();
    }
    ctx.restore(); ctx.globalAlpha = 1;
    ctx.textAlign = 'center'; ctx.font = '700 13px "JetBrains Mono", monospace';
    CS.floaters = CS.floaters.filter(f => (f.life -= dt) > 0);
    for (const f of CS.floaters) { const fq = SCR(f.x, f.y); ctx.globalAlpha = Math.min(1, f.life * 2); ctx.fillStyle = f.color; ctx.fillText(f.text, fq.x, fq.y - MH(1.9) - (0.8 - f.life) * 30); }
    ctx.globalAlpha = 1;
    if (!p.dead) drawSearch(p);
    ctxFlat(); drawFog(p); if (window.WL_VISION && CS.insideId < 0) WL_VISION.drawFog(ctx, CS.s, p, { cam: CS.cam }); if (window.WL_FEEL) WL_FEEL.drawWorld(ctx, p, { cam: CS.cam, zoom: CS.zoom, W: CS.W, H: CS.H, mouse: CS.mouse, t: CS.s.t }); ctxScr();
    // екранні шари: ніч, снігопад, віньєтка, приціл
    { const nk2 = nightK(CS.s.hour == null ? 10 : CS.s.hour); if (nk2 > 0 && CS.s.mode !== 'base') { ctx.fillStyle = `rgba(4,9,30,${0.36 * nk2})`; ctx.fillRect(0, 0, CS.W, CS.H); } }
    ctx.fillStyle = 'rgba(224,243,255,0.5)';
    for (const [u, v, n] of flurries) { const x = (u * CS.W + CS.s.t * (10 + 22 * n)) % CS.W, y = (v * CS.H + CS.s.t * (18 + 37 * n)) % CS.H; ctx.globalAlpha = n > 0.6 ? 0.5 : 0.25; ctx.beginPath(); ctx.arc(x, y, 0.7 + n * 1.2, 0, 7); ctx.fill(); }
    ctx.globalAlpha = 1;
    const px = pS.x, py = pS.y - MH(0.9);
    const vg = ctx.createRadialGradient(px, py, Math.min(CS.W, CS.H) * 0.35, px, py, Math.max(CS.W, CS.H) * 0.8);
    vg.addColorStop(0, 'rgba(5,10,18,0)'); vg.addColorStop(0.55, 'rgba(5,10,18,0.25)'); vg.addColorStop(1, 'rgba(3,6,12,0.88)'); // сильне затемнення до країв екрана, як у референсі
    ctx.fillStyle = vg; ctx.fillRect(0, 0, CS.W, CS.H);
    if (!p.dead && !p.extracted && CS.started) { drawAim(p); drawCompass(p); if (window.WL_FEEL) WL_FEEL.drawScreen(ctx, p, { cam: CS.cam, zoom: CS.zoom, W: CS.W, H: CS.H, mouse: scr(p), t: CS.s.t }); }
    { const lowHp = p.maxHp ? Math.max(0, 1 - p.hp / p.maxHp - 0.55) * 1.6 : 0, ha = Math.min(1, CS.hurt * 2.2 + lowHp * (0.6 + 0.4 * Math.sin(CS.s.t * 4)));
      if (ha > 0.01 && !p.dead) { const rg = ctx.createRadialGradient(CS.W / 2, CS.H / 2, Math.min(CS.W, CS.H) * 0.25, CS.W / 2, CS.H / 2, Math.max(CS.W, CS.H) * 0.75); rg.addColorStop(0, 'rgba(150,10,20,0)'); rg.addColorStop(1, `rgba(150,10,20,${0.75 * ha})`); ctx.fillStyle = rg; ctx.fillRect(0, 0, CS.W, CS.H); } } // червона віньєтка при пораненні й низькому здоров’ї
    if (CS.mode === 'raid' && !p.dead && CS.started) { carHint(p); drawDirMarks(p, dt); }
    if (CS.mode === 'raid' && !p.dead && CS.started) { const hr = CS.s.hour == null ? 10 : CS.s.hour, hh = Math.floor(hr), mm = Math.floor((hr - hh) * 60); ctx.fillStyle = 'rgba(190,200,210,0.55)'; ctx.font = '600 13px "IBM Plex Mono", monospace'; ctx.textAlign = 'right'; ctx.fillText(String(hh).padStart(2, '0') + ':' + String(mm).padStart(2, '0'), CS.W - 16, 24); ctx.textAlign = 'left'; } // годинник, як у референсі
  }
  function drawSearch(p) {
    if (p.pry && !p.search) { const D = (window.WL_HOUSES_SIM && WL_HOUSES_SIM.near(CS.s, p, 22) || {}).o; if (D) { const dq = SCR(D.x, D.y), x = dq.x, y = dq.y - MH(1.1), t = Math.min(1, p.pry.t / p.pry.need);
      ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,255,255,0.15)'; ctx.beginPath(); ctx.arc(x, y, 18, 0, 7); ctx.stroke(); ctx.strokeStyle = '#ff4d5e'; ctx.beginPath(); ctx.arc(x, y, 18, -Math.PI / 2, -Math.PI / 2 + t * Math.PI * 2); ctx.stroke();
      ctx.font = '600 11px "Chakra Petch", sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#ff4d5e'; ctx.fillText('ЗЛАМ · шум', x, y - 26); } return; }
    if (!p.search) {
      // підказка біля найближчого контейнера
      let best = null, bd = 20; for (const c of CS.s.containers) if (!c.searched && Math.abs(c.x - p.x) < bd && Math.abs(c.y - p.y) < bd && (c.inb == null || c.inb === CS.insideId)) { const d = Math.hypot(c.x - p.x, c.y - p.y); if (d < bd) { bd = d; best = c; } }
      if (best) { ctx.font = '600 12px "Chakra Petch", sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#f4f2ff'; { const bq = SCR(best.x, best.y); ctx.fillText(`[E] ${C.CONTAINERS[best.kind].name}`, bq.x, bq.y - 26); } }
      return;
    }
    const c = CS.s.containers.find(q => q.id === p.search.id); if (!c) return;
    const cq = SCR(c.x, c.y), x = cq.x, y = cq.y - MH(0.9), t = Math.min(1, p.search.t / p.search.need);
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,255,255,0.15)'; ctx.beginPath(); ctx.arc(x, y, 18, 0, 7); ctx.stroke();
    ctx.strokeStyle = '#ffb23d'; ctx.beginPath(); ctx.arc(x, y, 18, -Math.PI / 2, -Math.PI / 2 + t * Math.PI * 2); ctx.stroke();
  }
  // Приціл: пряма лінія від гравця до хрестика, один вигляд. Темна обводка + світла лінія читаються на будь-якому тлі.
  const scr = (p) => { if (!CS.touchMode) return CS.mouse; const A = aimWorld(p); return SCR(A.x, A.y); };
  function drawAim(p) {
    if (!S.weaponStats(p)) return;
    const po = SCR(p.x, p.y), ox = po.x, oy = po.y - MH(1.25), mx = scr(p).x, my = scr(p).y, ang = Math.atan2(my - oy, mx - ox);
    const sx = ox + Math.cos(ang) * 16, sy = oy + Math.sin(ang) * 16;
    ctx.save(); ctx.lineCap = 'round';
    const stroke = (w, col) => { ctx.lineWidth = w; ctx.strokeStyle = col; ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(mx, my); ctx.stroke(); };
    stroke(4, 'rgba(7,6,11,0.75)'); stroke(1.5, '#f4f7ff');
    const cross = (w, col) => { ctx.lineWidth = w; ctx.strokeStyle = col; ctx.beginPath(); ctx.moveTo(mx - 7, my - 7); ctx.lineTo(mx + 7, my + 7); ctx.moveTo(mx + 7, my - 7); ctx.lineTo(mx - 7, my + 7); ctx.stroke(); };
    cross(4.5, 'rgba(7,6,11,0.75)'); cross(2, '#f4f7ff');
    if (p.reload > 0) { ctx.font = '600 11px "JetBrains Mono", monospace'; ctx.textAlign = 'left'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(7,6,11,0.8)'; ctx.strokeText('перезаряджання…', mx + 12, my + 16); ctx.fillStyle = '#f4f7ff'; ctx.fillText('перезаряджання…', mx + 12, my + 16); }
    ctx.restore();
  }
  Object.assign(PART, { render });
})();
