// Drawing of actors, containers, shadows and interiors.
// Part of the game.js split (internal shared registry window.WL_CLIENT_INTERNAL). Load order matters: see index.html.
'use strict';
(function () {
  const PART = (window.WL_CLIENT_INTERNAL = window.WL_CLIENT_INTERNAL || {});
  const CS = (PART.G = PART.G || {});
  const { C, FLH, LIGHT, MH, SCR, TEX, ctx, ctxScr, hsh, hull, innerShown, prism, rectPts, shade, texFill } = PART;

  // ---------- чоловічок: ноги, руки, голова, зброя ----------
  const anim = {};
  const hookEnv = () => ({ SCR, SC: CS.SC, Kx: CS.Kx, VMh: CS.VMh, MH, C, s: CS.s, hsh, ctxScr, shade, FLH, cam: CS.cam, ctx, prism, rectPts, innerShown, insideId: CS.insideId, TEX, texFill });
  const WEAPON_M = { pistol: 0.22, shotgun: 0.75, rifle: 0.95 };
  CS.prevEn = [], CS.corpses = [];
  function drawActor(a, isPlayer) { try { drawActor0(a, isPlayer); } catch (e) { if (!window.__daErr) { window.__daErr = 1; console.warn('drawActor', e && e.message); } } }
  function drawActor0(a, isPlayer) {
    if (window.WL_CHARS && WL_CHARS.draw && WL_CHARS.draw(ctx, a, isPlayer, hookEnv())) { // модуль characters.js (якщо підключений) малює чоловічка сам
      if (!isPlayer && !a.dead && a.maxHp && a.hp > 0 && a.hp < a.maxHp) { const q = SCR(a.x, a.y), w = 30, h = 3.5, x0 = q.x - w / 2, y0 = q.y - MH(2.15); ctx.fillStyle = 'rgba(0,0,0,0.65)'; ctx.fillRect(x0 - 1, y0 - 1, w + 2, h + 2); ctx.fillStyle = '#f08a24'; ctx.fillRect(x0, y0, w * Math.max(0, a.hp / a.maxHp), h); } // помаранчева смуга здоров’я над пораненою ціллю, як у референсі
      return;
    }
    const q = SCR(a.x, a.y); if (q.x < -80 || q.x > CS.W + 80 || q.y < -40 || q.y > CS.H + 160) return;
    let st = anim[a.id]; if (!st || st.o !== a) st = anim[a.id] = { o: a, ph: Math.random() * 6, x: a.x, y: a.y, sp: 0 };
    const mv = Math.hypot(a.x - st.x, a.y - st.y); st.ph += mv * 0.11; st.sp += ((mv > 0.15 ? 1 : 0) - st.sp) * 0.25; st.x = a.x; st.y = a.y;
    const ang = isPlayer ? Math.atan2(a.ay - a.y, a.ax - a.x) : (a.ang || 0), ca = Math.cos(ang), sa = Math.sin(ang);
    const col = isPlayer ? '#3df2ff' : ((C.ENEMIES[a.type] || (window.WL_ENEMIES && WL_ENEMIES.TYPES[a.type]) || {}).color || '#ff2bd6');
    const LK = !isPlayer && window.WL_ENEMIES && WL_ENEMIES.look ? WL_ENEMIES.look(a) : { armed: !isPlayer && a.type === 'raider', gunLen: 16, shape: 'shoulders', mark: '' };
    const armed = isPlayer || LK.armed, wid = isPlayer ? (a.weapons[a.cur] && a.weapons[a.cur].id) : null, glm = isPlayer ? (WEAPON_M[wid] || 0.3) : Math.max(0.2, (LK.gunLen || 16) / 22);
    const off = (mx, my) => ({ x: (mx - my) * 10 * CS.Kx, y: (mx + my) * 10 * CS.Kx / 2 }); // зсув світу в метрах -> екран
    const fx = (d, l) => off(ca * d - sa * l, sa * d + ca * l); // уперед d, ліворуч l (у метрах)
    const hurtF = a.hitFlash > 0, skin = '#c9a98c', cloth = hurtF ? '#ffffff' : isPlayer ? '#27414d' : '#2a2433', pants = hurtF ? '#ffffff' : '#171d24';
    const sw = Math.sin(st.ph) * 0.3 * (0.15 + 0.85 * st.sp), face = fx(1, 0).y > 0; // обличчям до камери
    ctx.save(); ctx.translate(q.x, q.y);
    ctx.fillStyle = 'rgba(0,0,0,0.38)'; ctx.beginPath(); ctx.ellipse(0, 1, CS.SC * 0.34, CS.SC * 0.17, 0, 0, 7); ctx.fill();
    const hip = -MH(0.92), sh = -MH(1.45), hd = -MH(1.68), lw = Math.max(3, CS.SC * 0.09);
    // ноги
    ctx.lineCap = 'round'; ctx.lineWidth = lw + 1; ctx.strokeStyle = pants;
    for (const sd of [-1, 1]) { const ft = fx(sw * sd, 0.1 * sd); ctx.beginPath(); ctx.moveTo(fx(0, 0.1 * sd).x, hip); ctx.lineTo(ft.x, ft.y - (sw * sd > 0.12 ? MH(0.08) : 0)); ctx.stroke(); }
    // руки/зброя: загалом позаду тіла, якщо стоїмо до камери спиною
    const hand = fx(0.34, 0.06), hand2 = fx(0.2, -0.18), tip = fx(0.34 + glm, 0.06);
    const gun = () => { if (!armed) return; ctx.strokeStyle = '#14181d'; ctx.lineWidth = lw + 1; ctx.beginPath(); ctx.moveTo(hand.x, sh + MH(0.2) + hand.y); ctx.lineTo(tip.x, sh + MH(0.2) + tip.y); ctx.stroke(); ctx.strokeStyle = '#8f98a8'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(hand.x, sh + MH(0.2) + hand.y); ctx.lineTo(tip.x, sh + MH(0.2) + tip.y); ctx.stroke(); };
    const arms = () => {
      ctx.strokeStyle = cloth; ctx.lineWidth = lw;
      const sL = fx(0, 0.2), sR = fx(0, -0.2);
      if (armed) { ctx.beginPath(); ctx.moveTo(sL.x, sh + sL.y); ctx.lineTo(hand.x, sh + MH(0.2) + hand.y); ctx.moveTo(sR.x, sh + sR.y); ctx.lineTo(hand2.x, sh + MH(0.2) + hand2.y); ctx.stroke(); }
      else { const aw = sw * 1.2; const h1 = fx(-aw, 0.22), h2 = fx(aw, -0.22); ctx.beginPath(); ctx.moveTo(sL.x, sh + sL.y); ctx.lineTo(h1.x, sh + MH(0.5) + h1.y); ctx.moveTo(sR.x, sh + sR.y); ctx.lineTo(h2.x, sh + MH(0.5) + h2.y); ctx.stroke(); }
    };
    if (!face) { gun(); arms(); }
    // торс
    const tw = CS.SC * 0.2; ctx.fillStyle = cloth; ctx.strokeStyle = col; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(-tw, sh); ctx.lineTo(tw, sh); ctx.lineTo(tw * 0.8, hip); ctx.lineTo(-tw * 0.8, hip); ctx.closePath(); ctx.fill(); ctx.stroke();
    if (!isPlayer && LK.shape === 'shoulders') { ctx.fillStyle = col; ctx.fillRect(-tw - 3, sh - 2, 5, 5); ctx.fillRect(tw - 2, sh - 2, 5, 5); }
    // голова
    const hr = CS.SC * 0.15, hx = fx(0.05, 0).x; ctx.fillStyle = hurtF ? '#fff' : skin; ctx.beginPath(); ctx.arc(hx, hd, hr, 0, 7); ctx.fill(); ctx.fillStyle = isPlayer ? '#1b2a33' : '#1a1520'; ctx.beginPath(); ctx.arc(hx, hd - hr * 0.2, hr * 1.02, Math.PI, 0); ctx.fill(); ctx.strokeStyle = col; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(hx, hd, hr + 0.8, 0, 7); ctx.stroke();
    if (face) { gun(); arms(); }
    if (!isPlayer) {
      if (a.hp < a.maxHp) { ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(-14, hd - hr - 9, 28, 4); ctx.fillStyle = col; ctx.fillRect(-14, hd - hr - 9, 28 * a.hp / a.maxHp, 4); }
      if (LK.mark) { ctx.fillStyle = LK.mark === '!' ? '#ff3ea5' : '#ffd24a'; ctx.font = '700 13px "Chakra Petch", sans-serif'; ctx.textAlign = 'center'; ctx.fillText(LK.mark, 0, hd - hr - 14); }
    } else if (a.adren > 0) { ctx.strokeStyle = 'rgba(255,178,61,0.7)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(0, 0, CS.SC * 0.5, CS.SC * 0.25, 0, 0, 7); ctx.stroke(); }
    ctx.restore();
  }

  // ---------- контейнери й мітки на землі (плаский шар) ----------
  function drawContainer3D(c, p) { // ящик, шафка, бак, гараж, поштові скриньки на фасаді: об’ємні предмети
    const live = !c.searched, near = live && Math.hypot(c.x - p.x, c.y - p.y) < 60, t = performance.now() / 1000, K = c.kind, a = c.ang || 0, ca = Math.cos(a), sa = Math.sin(a);
    const S = { crate: [4.6, 4, 0.9], locker: [3.4, 3, 1.8], bin: [3.8, 3.4, 1.1], garage: [5.2, 3.2, 0.9], entrance: [6.5, 1.3, 1.6], body: [9, 3, 0.22] }[K] || [4.5, 4, 0.9];
    const wp = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => ({ x: c.x + ca * i * S[0] - sa * j * S[1], y: c.y + sa * i * S[0] + ca * j * S[1] }));
    const dim = live ? 1 : 0.55;
    if (near) { const q = SCR(c.x, c.y), g = ctx.createRadialGradient(q.x, q.y, 0, q.x, q.y, 34); g.addColorStop(0, `rgba(255,178,61,${0.28 + 0.1 * Math.sin(t * 4)})`); g.addColorStop(1, 'rgba(255,178,61,0)'); ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(q.x, q.y, 34, 17, 0, 0, 7); ctx.fill(); ctx.restore(); }
    ctx.save(); if (!live) ctx.globalAlpha = 0.8;
    if (K === 'crate') prism(wp, S[2], { face: live ? '#7a5632' : '#4f4030', roof: live ? '#9a7442' : '#5e4d38', snow: 0.12, deco: (f) => { ctx.strokeStyle = 'rgba(30,18,8,0.6)'; ctx.lineWidth = 1; for (let i = 1; i < 4; i++) { ctx.beginPath(); ctx.moveTo(0, f.Hp * i / 4); ctx.lineTo(f.wl, f.Hp * i / 4); ctx.stroke(); } ctx.strokeRect(1, 1, f.wl - 2, f.Hp - 2); ctx.fillStyle = 'rgba(20,12,6,0.55)'; ctx.fillRect(f.wl * 0.08, 0, f.wl * 0.08, f.Hp); ctx.fillRect(f.wl * 0.84, 0, f.wl * 0.08, f.Hp); } });
    else if (K === 'locker') prism(wp, S[2], { face: live ? '#4a6272' : '#34424c', roof: '#6e8696', snow: 0.1, deco: (f) => { ctx.strokeStyle = 'rgba(10,20,28,0.7)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(f.wl / 2, 0); ctx.lineTo(f.wl / 2, f.Hp); ctx.stroke(); ctx.fillStyle = 'rgba(200,215,225,0.5)'; ctx.fillRect(f.wl * 0.42, f.Hp * 0.45, 2, 5); ctx.fillRect(f.wl * 0.54, f.Hp * 0.45, 2, 5); for (let i = 0; i < 4; i++) ctx.fillRect(f.wl * 0.12, f.Hp * (0.08 + i * 0.03), f.wl * 0.22, 1); } });
    else if (K === 'bin') prism(wp, S[2], { face: live ? '#2f5a43' : '#25382f', roof: '#1d3a2c', snow: 0.2, deco: (f) => { ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fillRect(0, 0, f.wl, f.Hp * 0.18); ctx.fillStyle = 'rgba(255,255,255,0.08)'; for (let x = f.wl * 0.1; x < f.wl; x += f.wl * 0.2) ctx.fillRect(x, f.Hp * 0.25, 1, f.Hp * 0.7); } });
    else if (K === 'garage') prism(wp, S[2], { face: live ? '#5a3a30' : '#3a2e2a', roof: '#7a5a4a', snow: 0.1, deco: (f) => { ctx.fillStyle = 'rgba(20,10,8,0.6)'; ctx.fillRect(f.wl * 0.1, f.Hp * 0.4, f.wl * 0.8, 2); ctx.fillStyle = 'rgba(210,190,120,0.5)'; ctx.fillRect(f.wl * 0.45, f.Hp * 0.3, f.wl * 0.1, 4); } });
    else if (K === 'entrance') prism(wp, S[2], { face: live ? '#5f7686' : '#3d4953', roof: '#8497a4', snow: 0.1, deco: (f) => { const n = 6, cw = f.wl / n; for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) { ctx.fillStyle = 'rgba(14,22,28,0.75)'; ctx.fillRect(i * cw + 1.2, f.Hp * (0.08 + j * 0.3), cw - 2.4, f.Hp * 0.24); ctx.fillStyle = 'rgba(210,220,226,0.55)'; ctx.fillRect(i * cw + cw * 0.3, f.Hp * (0.17 + j * 0.3), cw * 0.4, 1.2); } } });
    else prism(wp, S[2], { face: '#2a1420', roof: '#3a1c2a', snow: 0 });
    ctx.restore();
  }
  function drawContainer(c) {
    const live = !c.searched; ctx.save(); ctx.translate(c.x - CS.cam.x, c.y - CS.cam.y);
    if (c.kind === 'car') { ctx.strokeStyle = live ? 'rgba(255,178,61,0.9)' : 'rgba(120,110,140,0.35)'; ctx.lineWidth = 1; ctx.setLineDash([2, 2]); ctx.beginPath(); ctx.arc(0, 0, 4.5, 0, 7); ctx.stroke(); ctx.restore(); return; }
    const sz = c.kind === 'locker' ? [7, 12] : c.kind === 'body' ? [18, 6] : [11, 8];
    ctx.fillStyle = c.kind === 'body' ? '#2a1420' : c.kind === 'locker' ? '#22303a' : '#3a2a1a'; ctx.fillRect(-sz[0] / 2, -sz[1] / 2, sz[0], sz[1]);
    ctx.strokeStyle = live ? '#ffb23d' : 'rgba(120,110,140,0.35)'; if (live) { ctx.shadowColor = ctx.strokeStyle; ctx.shadowBlur = 8; } ctx.lineWidth = 1; ctx.strokeRect(-sz[0] / 2, -sz[1] / 2, sz[0], sz[1]); ctx.restore();
  }
  // тіні на землі (плаский шар): зсув основи в напрямку світла
  function flatShadow(wp, Hm) {
    const k = Hm * 10 * 0.55, dx = k * LIGHT.x * 0.9, dy = k * LIGHT.y * 0.9, pts = wp.map(q => ({ x: q.x - CS.cam.x, y: q.y - CS.cam.y })), all = pts.concat(pts.map(q => ({ x: q.x + dx, y: q.y + dy })));
    const hh = hull(all); ctx.beginPath(); hh.forEach((q, i) => i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y)); ctx.closePath(); ctx.fill();
  }
  function drawShadows() {
    ctx.save(); ctx.fillStyle = 'rgba(4,10,18,0.42)';
    if (CS.s.map.city) for (const b of CS.visibleBuildings) { if (b.maxX < CS.cam.x - 60 || b.minX > CS.cam.x + CS.VW + 60 || b.maxY < CS.cam.y - 60 || b.minY > CS.cam.y + CS.VH + 60) continue; flatShadow(b.poly, Math.min(b.h, 30)); }
    for (const w of CS.visWalls) {
      if (w.kind === 'border' || w.kind === 'bldg' || w.kind === 'water' || w.kind === 'door' || w.kind === 'win' || w.kind === 'car' || w._ox != null) continue; if (w.inb != null && !innerShown(w.inb)) continue;
      const x = w.x - CS.cam.x, y = w.y - CS.cam.y; if (x > CS.VW + 60 || y > CS.VH + 60 || x + w.w < -60 || y + w.h < -60) continue;
      if (w.kind === 'lamp' || w.kind === 'pole' || w.kind === 'pylon' || w.kind === 'tree') { const L = w.kind === 'pylon' ? 160 : w.kind === 'tree' ? 50 : 60; ctx.beginPath(); ctx.ellipse(x + w.w / 2 + L * 0.35, y + w.h / 2 + L * 0.2, L * 0.4, w.kind === 'tree' ? 14 : 2.5, 0.5, 0, 7); ctx.fill(); continue; }
      flatShadow(rectPts(w), w.kind === 'furn' ? Math.min(1.2, (w.fh || 1) * 0.5) : w.kind === 'wall' && w.part ? 0.8 : { car: 1.4, rack: 2.2, crate: 1.1, block: 1, stop: 2.8 }[w.kind] || 3);
    }
    for (const c of CS.s.cars || []) { if (c.x < CS.cam.x - 80 || c.x > CS.cam.x + CS.VW + 80 || c.y < CS.cam.y - 80 || c.y > CS.cam.y + CS.VH + 80) continue; flatShadow(B96_VEH.corners(c), B96_VEH.height(c) * 0.9); }
    ctx.restore();
  }
  function drawInteriors() { // підлога будівель, у які можна зайти (плаский шар)
    for (const b of CS.ents || []) {
      if (!b.fade || b.maxX < CS.cam.x - 60 || b.minX > CS.cam.x + CS.VW + 60 || b.maxY < CS.cam.y - 60 || b.minY > CS.cam.y + CS.VH + 60) continue;
      ctx.save(); ctx.globalAlpha = Math.min(1, b.fade * 1.4); ctx.beginPath(); b.inner.forEach((q, i) => i ? ctx.lineTo(q.x - CS.cam.x, q.y - CS.cam.y) : ctx.moveTo(q.x - CS.cam.x, q.y - CS.cam.y)); ctx.closePath();
      ctx.fillStyle = '#3b3e3a'; ctx.fill(); ctx.clip();
      if (window.WL_HOUSES && WL_HOUSES.floor && WL_HOUSES.floor(ctx, b, hookEnv())) { ctx.restore(); continue; }
      for (let k = 0; k < 40; k++) { ctx.fillStyle = hsh(b.id, k) > 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.14)'; ctx.fillRect(b.minX - CS.cam.x + hsh(b.id, k + 50) * (b.maxX - b.minX), b.minY - CS.cam.y + hsh(b.id, k + 90) * (b.maxY - b.minY), 20 + hsh(b.id, k + 7) * 70, 3); }
      ctx.restore();
    }
  }
  Object.assign(PART, { drawActor, drawContainer3D, drawInteriors, drawShadows, hookEnv });
})();
