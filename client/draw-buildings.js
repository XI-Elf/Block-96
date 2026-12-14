// Projection helpers and building drawing (prisms, facades, decor, porches).
// Part of the game.js split (internal shared registry window.WL_CLIENT_INTERNAL). Load order matters: see index.html.
'use strict';
(function () {
  const PART = (window.WL_CLIENT_INTERNAL = window.WL_CLIENT_INTERNAL || {});
  const CS = (PART.G = PART.G || {});
  const { C, LIGHT, TEX, TEXMEAN, ctx, hsh, texFill, wallPat, worldM } = PART;
  const hookEnv = (...a) => PART.hookEnv(...a); // defined in a later module

  // ===================== ІЗОМЕТРІЯ (чистий 2D canvas, без 3D-рушія) =====================
  // Світ (x,y) у пікселях світу (10 px = 1 м). Земля: поворот на 45° і стиснення 1:2 (ромби). Висота — вертикально вгору по екрану.
  // SC — px екрана на метр уздовж осі; Kx — px екрана на px світу; VMh — px екрана на метр висоти.
  const MH = (m) => m * CS.VMh;
  function SCR(x, y) { const dx = x - CS.cam.x - CS.VW / 2, dy = y - CS.cam.y - CS.VH / 2; return { x: CS.W / 2 + (dx - dy) * CS.Kx + CS.shx, y: CS.H / 2 + (dx + dy) * CS.Kx / 2 + CS.shy }; }
  function screenToWorld(X, Y) { const u = (X - CS.W / 2 - CS.shx) / CS.Kx, v = (Y - CS.H / 2 - CS.shy) / CS.Kx; return { x: CS.cam.x + CS.VW / 2 + (u + 2 * v) / 2, y: CS.cam.y + CS.VH / 2 + (2 * v - u) / 2 }; }
  const ctxScr = () => ctx.setTransform(CS.DPR, 0, 0, CS.DPR, 0, 0);
  const ctxFlat = () => ctx.setTransform(CS.DPR * CS.Kx, CS.DPR * CS.Kx / 2, -CS.DPR * CS.Kx, CS.DPR * CS.Kx / 2, CS.DPR * (CS.W / 2 + (CS.VH - CS.VW) * CS.Kx / 2 + CS.shx), CS.DPR * (CS.H / 2 - (CS.VW + CS.VH) * CS.Kx / 4 + CS.shy));
  const shade = (hex, k) => { const n = parseInt(hex.slice(1), 16); return `rgb(${Math.min(255, (n >> 16 & 255) * k) | 0},${Math.min(255, (n >> 8 & 255) * k) | 0},${Math.min(255, (n & 255) * k) | 0})`; };
  const rectPts = (w) => [{ x: w.x, y: w.y }, { x: w.x + w.w, y: w.y }, { x: w.x + w.w, y: w.y + w.h }, { x: w.x, y: w.y + w.h }];
  const BCOL = { panel: ['#8e98a4', '#9aa0a6', '#8a94a0'], house: ['#9a7c68', '#8c8f86', '#a08a70', '#7e8a92'], shed: ['#6a6a62', '#5e625c'], garage_row: ['#70777c', '#666e74'], booth: ['#7a6a52', '#4f6a64'], barrier: ['#6d727c'] };
  const CAR_COL = ['#5a3a2c', '#3a4c5e', '#555e68', '#6a3030', '#3f5148'];

  // опукла призма з 4 основами: бічні грані видимих сторін + дах. o: {face, roof, snow, deco(f), roofDeco(pts, Hp)}
  function prism(wp, Hm, o) {
    const Hp = MH(Hm), pts = wp.map(q => SCR(q.x, q.y));
    let area = 0; for (let i = 0; i < 4; i++) { const a = pts[i], c = pts[(i + 1) % 4]; area += a.x * c.y - c.x * a.y; }
    const sg = area > 0 ? 1 : -1;
    for (let i = 0; i < 4; i++) {
      const a = pts[i], c = pts[(i + 1) % 4], ex = c.x - a.x, ey = c.y - a.y, nx = sg * ey, ny = -sg * ex, nl = Math.hypot(nx, ny) || 1;
      if (ny / nl <= 0.02) continue;
      const w0 = wp[i], w1 = wp[(i + 1) % 4], wl = Math.hypot(w1.x - w0.x, w1.y - w0.y) || 1, len = Math.hypot(ex, ey) || 1;
      const k = 0.55 + 0.45 * Math.max(0, -(nx / nl) * LIGHT.x * 0.7 + (ny / nl) * 0.5);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(c.x, c.y); ctx.lineTo(c.x, c.y - Hp); ctx.lineTo(a.x, a.y - Hp); ctx.closePath();
      if (o.tex !== false && (TEX[o.wallTexture] || TEX.wall) && Hp > 3) { // матеріал стіни з фасаду v03 (без вікон): патерн заливає грань напряму (без clip), потім множення на колір будівлі
        const wn = (o.wallTexture && TEX[o.wallTexture]) ? o.wallTexture : 'wall'; const pt = wallPat(wn); if (pt) { const sx = (len / wl) * (36 / 292), ux = ex / len, uy = ey / len;
          pt.setTransform(new DOMMatrix([ux * sx, uy * sx, 0, MH(3.1) / 240, a.x, a.y])); ctx.fillStyle = pt; ctx.fill(); // вісь y грані спрямована вгору екрана: переворот нижче
          const m = TEXMEAN[wn] || TEXMEAN.wall, fc = shade(o.face, k * 0.8 * 1.15).match(/\d+/g); ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = `rgb(${Math.min(255, fc[0] / m[0] * 255) | 0},${Math.min(255, fc[1] / m[1] * 255) | 0},${Math.min(255, fc[2] / m[2] * 255) | 0})`; ctx.fill(); ctx.globalCompositeOperation = 'source-over'; }
        else { ctx.fillStyle = shade(o.face, k * 0.8); ctx.fill(); }
      } else { ctx.fillStyle = shade(o.face, k * 0.8); ctx.fill(); }
      if (o.deco && Hp > 3) {
        ctx.save(); ctx.clip(); ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(c.x, c.y); ctx.lineTo(c.x, c.y - Hp); ctx.lineTo(a.x, a.y - Hp); ctx.closePath(); ctx.clip();
        ctx.transform(ex / len, ey / len, 0, -1, a.x, a.y); ctx.scale(len / wl, 1);
        o.deco({ i, wl, Hp, k, a, c, w0, w1 }); ctx.restore();
      }
      ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(c.x, c.y); ctx.lineTo(c.x, c.y - Hp); ctx.stroke();
    }
    if (o.noRoof) return pts;
    ctx.beginPath(); pts.forEach((p, i) => i ? ctx.lineTo(p.x, p.y - Hp) : ctx.moveTo(p.x, p.y - Hp)); ctx.closePath();
    ctx.fillStyle = o.roof || shade(o.face, 1.1); ctx.fill();
    if (o.tex !== false && TEX.roof) texFill(ctx, 'roof', 0.95, 0.16, worldM(Hp), 'nonzero', 0, 0, o.roof || shade(o.face, 1.1), 1.15);
    if (o.snow !== 0) { ctx.fillStyle = `rgba(226,238,246,${o.snow == null ? 0.55 : o.snow})`; ctx.fill(); }
    ctx.lineWidth = 1.5; ctx.strokeStyle = 'rgba(14,20,26,0.55)'; ctx.stroke();
    if (o.roofDeco) o.roofDeco(pts, Hp);
    return pts;
  }

  // геометрія вікон житлових будівель: прорізи по фасаду (збігається з малюванням)
  function winGeo(b, wl) { const bay = (b.kind === 'panel' ? 3.0 : 3.4) * C.PX_PER_M, nb = Math.max(1, Math.floor(wl / bay)); return { bay, nb, off: (wl - nb * bay) / 2 + bay * 0.2, ww: bay * 0.55 }; }
  const FLH = 2.8;
  function decalsDeco(b, f) {
    if (!b.decals) return; for (const d of b.decals) { if (d.i !== f.i || d.h * CS.VMh > f.Hp) continue; ctx.fillStyle = 'rgba(8,10,12,0.85)'; ctx.beginPath(); ctx.arc(d.u, d.h * CS.VMh, 1.8, 0, 7); ctx.fill(); ctx.strokeStyle = 'rgba(220,225,230,0.55)'; ctx.lineWidth = 0.8; ctx.beginPath(); ctx.arc(d.u, d.h * CS.VMh, 3.4, 0, 7); ctx.stroke(); }
  }
  const CIVIC_NAME = { school: 'ШКОЛА №', admin: 'АДМІНІСТРАЦІЯ', clinic: 'ПОЛІКЛІНІКА', kinder: 'ДИТЯЧИЙ САДОК', police: 'ПОЛІЦІЯ', library: 'БІБЛІОТЕКА', post: 'ПОШТА', council: 'РАЙОННА РАДА' };
  function civicSign(b, f) { // вивіска над входом муніципальної будівлі
    if (f.i !== b.door) return; const sub = b.sub || 'admin', txt = (CIVIC_NAME[sub] || 'АДМІНІСТРАЦІЯ') + (sub === 'school' ? (1 + Math.floor(hsh(b.id, 61) * 40)) : '');
    ctx.save(); const T = ctx.getTransform(), sx = T.a < 0 ? -1 : 1, sy = T.d < 0 ? -1 : 1; ctx.font = '700 7px "Chakra Petch", sans-serif'; ctx.textAlign = 'center'; const tw = ctx.measureText(txt).width + 8, cx = f.wl / 2, y = Math.min(f.Hp - 10, MH(2.5));
    ctx.translate(cx, y + 4.5); ctx.scale(sx, sy); // знак масштабу грані різний на різних сторонах: текст завжди читається зліва направо
    ctx.fillStyle = '#1c3a5e'; ctx.fillRect(-tw / 2, -4.5, tw, 9); ctx.strokeStyle = '#d8dde0'; ctx.lineWidth = 0.8; ctx.strokeRect(-tw / 2, -4.5, tw, 9); ctx.fillStyle = '#f2f4f5'; ctx.textBaseline = 'middle'; ctx.fillText(txt, 0, 0.5); ctx.restore();
  }
  function doorDeco(b, f) { // двері житлового будинку / під’їзду по центру грані, інтерактивні
    if (f.i !== b.door || !b.doorCells) return; const dw = 12, dh = Math.min(f.Hp, MH(2.1)), x = f.wl / 2 - dw / 2;
    ctx.fillStyle = '#0a0f13'; ctx.fillRect(x - 1, 0, dw + 2, dh + 1);
    if (!b.doorOpen) { ctx.fillStyle = b.locked ? '#4a2e2a' : '#5a3d2a'; ctx.fillRect(x, 0, dw, dh); ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fillRect(x + dw / 2, 0, 1, dh); ctx.fillStyle = b.locked ? '#d0504a' : '#c9b07a'; ctx.fillRect(x + dw - 3, dh * 0.45, 2, 3); }
    else { ctx.fillStyle = '#5a3d2a'; ctx.fillRect(x, 0, 3, dh); }
  }
  // ---------- будівлі міста ----------
  function buildingDeco(b) {
    const P = C.PX_PER_M;
    return (f) => {
      if (window.WL_HOUSES && WL_HOUSES.facade && WL_HOUSES.facade(ctx, b, f, hookEnv())) { if (b.kind === 'civic') civicSign(b, f); return; } // interiors.js: вікна, двері, сліди
      const { wl, Hp } = f, fl = MH(2.8), floors = Math.max(1, Math.round(b.h / 2.8));
      ctx.fillStyle = 'rgba(0,0,0,0.28)'; ctx.fillRect(0, 0, wl, Math.min(Hp, MH(0.9))); // цоколь
      doorDeco(b, f);
      if (b.kind === 'panel' || b.kind === 'house') {
        const bay = (b.kind === 'panel' ? 3.0 : 3.4) * P, nb = Math.max(1, Math.floor(wl / bay)), off = (wl - nb * bay) / 2 + bay * 0.2, ww = bay * 0.55;
        for (let fi = 0; fi < floors; fi++) {
          const y0 = fi * fl + fl * 0.3, hh = fl * 0.45; if (fi * fl >= Hp) break;
          if (b.kind === 'panel') { ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.fillRect(0, fi * fl, wl, 1); }
          for (let k = 0; k < nb; k++) {
            if (fi === 0 && f.i === b.door && b.doorCells && Math.abs(off + k * bay + ww / 2 - wl / 2) < 14) continue; // місце дверей
            const key = f.i + ':' + fi + ':' + k, br = b.brk && b.brk[key], lit = !br && hsh(b.id * 131 + fi * 17 + f.i, k * 7 + 1) < 0.12;
            ctx.fillStyle = '#0c151c'; ctx.fillRect(off + k * bay - 1, y0 - 1, ww + 2, hh + 2);
            ctx.fillStyle = br ? '#05080b' : lit ? '#e6b070' : ((b.kind === 'panel' && (k + fi) % 5 === 0) ? '#2c3f4b' : '#1a2833'); ctx.fillRect(off + k * bay, y0, ww, hh);
            if (br) { ctx.strokeStyle = 'rgba(200,220,235,0.6)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(off + k * bay, y0 + hh); ctx.lineTo(off + k * bay + ww * 0.5, y0 + hh * 0.3); ctx.lineTo(off + k * bay + ww, y0 + hh); ctx.stroke(); }
            else { ctx.fillStyle = 'rgba(160,200,220,0.12)'; ctx.fillRect(off + k * bay, y0, ww * 0.4, hh); }
          }
        }
      } else if (b.kind === 'garage_row') {
        const nb = Math.max(2, Math.floor(wl / (3.2 * P))), bw = wl / nb; for (let k = 0; k < nb; k++) { ctx.fillStyle = hsh(b.id, k) > 0.5 ? '#3b4a52' : '#4a3f38'; ctx.fillRect(k * bw + 2, 1, bw - 4, Hp - 2); ctx.fillStyle = 'rgba(0,0,0,0.3)'; for (let r = 4; r < Hp - 2; r += 4) ctx.fillRect(k * bw + 2, r, bw - 4, 1); }
      } else if (b.kind === 'industrial' || b.kind === 'warehouse') {
        ctx.fillStyle = b.kind === 'industrial' ? '#4a4f55' : '#55504a'; ctx.fillRect(0, 0, wl, Hp);
        ctx.fillStyle = 'rgba(0,0,0,0.22)'; for (let r = 4; r < Hp; r += 6) ctx.fillRect(0, r, wl, 1);
        if (f.i === b.door) { const gw = 36, gh = Math.min(Hp, MH(3.2)), op = (b.doorOpen || 0); ctx.fillStyle = '#0a0f13'; ctx.fillRect(wl / 2 - gw / 2, 0, gw, gh); ctx.fillStyle = '#5a4a2a'; ctx.fillRect(wl / 2 - gw / 2 - 2, gh, gw + 4, 3); if (op < 0.5) { ctx.fillStyle = '#6b5a38'; ctx.fillRect(wl / 2 - gw / 2, 0, gw, gh * (1 - op * 2)); ctx.fillStyle = 'rgba(0,0,0,0.3)'; for (let r = 3; r < gh; r += 5) ctx.fillRect(wl / 2 - gw / 2, r, gw, 1); } }
        const nw = Math.floor(wl / (6 * P)); for (let k = 0; k < nw; k++) { const key = f.i + ':w:' + k, br = b.brk && b.brk[key]; ctx.fillStyle = br ? '#05080b' : hsh(b.id, 20 + k) > 0.85 ? '#e6b070' : '#16222b'; ctx.fillRect(k * 6 * P + 10, Math.min(Hp - 6, MH(4.5)), 2.4 * P, Math.min(MH(1.2), Hp * 0.3)); }
      } else if (b.kind === 'booth') { ctx.fillStyle = '#1b2a30'; ctx.fillRect(wl * 0.15, Hp * 0.35, wl * 0.7, Hp * 0.35); ctx.fillStyle = 'rgba(255,190,110,0.55)'; ctx.fillRect(wl * 0.2, Hp * 0.4, wl * 0.6, Hp * 0.25); }
      decalsDeco(b, f);
    };
  }
  // стилі будівель: у кожного виду свій колір стін, текстура і дах (b.sub задає генератор мапи)
  const SUBSTY = {
    grey: ['#8e98a4', 'wall_panel_grey', '#6f7a85'], ochre: ['#a89c80', 'wall_panel_ochre', '#7a6f62'], brick: ['#8a5a4a', 'wall_brick', '#4f4a48'], stucco: ['#b3a98c', 'wall_stucco', '#6a5148'],
    hbrick: ['#9a6a58', 'wall_brick', '#6c4a42'], hstucco: ['#b8ad92', 'wall_stucco', '#5a5e66'], wood: ['#8a6a46', 'wall', '#4e5a4a'], block: ['#8f9498', 'wall', '#6a4f48'],
    school: ['#c4b78a', 'wall_stucco', '#7a4a42'], admin: ['#a9a89c', 'wall_stucco', '#505a63'], clinic: ['#c6d0d2', 'wall_stucco', '#4c6670'], kinder: ['#d0a066', 'wall_stucco', '#8a4a3a'],
    police: ['#8c97a2', 'wall', '#3f4a54'], library: ['#b59a82', 'wall_brick', '#5a4640'], post: ['#9c8a72', 'wall_stucco', '#4a5a52'], council: ['#bdb6a0', 'wall_stucco', '#47505a']
  };
  function buildingStyle(b) {
    if (b._sty) return b._sty;
    let sub = b.sub, st;
    if (b.kind === 'house') { sub = sub === 'brick' ? 'hbrick' : sub === 'stucco' ? 'hstucco' : sub; if (!SUBSTY[sub]) sub = ['hbrick', 'hstucco', 'wood', 'block'][Math.floor(hsh(b.id, 552) * 4)]; }
    else if (b.kind === 'panel') { if (!SUBSTY[sub]) sub = hsh(b.id, 551) < 0.23 ? 'ochre' : 'grey'; }
    else if (b.kind === 'civic') { if (!SUBSTY[sub]) sub = 'admin'; }
    if (SUBSTY[sub] && (b.kind === 'house' || b.kind === 'panel' || b.kind === 'civic')) { const v = SUBSTY[sub], j = Math.floor(hsh(b.id * 7, 3) * 3) - 1; st = { face: v[0], tex: v[1], roof: v[2] }; void j; }
    else { const arr = BCOL[b.kind] || BCOL.house; st = { face: arr[Math.floor(hsh(b.id * 7, 3) * arr.length)], tex: 'wall', roof: b.kind === 'industrial' ? '#59626a' : b.kind === 'warehouse' ? '#6a6258' : '#6f7a85' }; }
    return (b._sty = st);
  }
  function drawBuilding(b) {
    const sty = buildingStyle(b), base = sty.face;
    const e = Math.max(b.cut || 0, b.inner ? (b.fade || 0) : 0), Hm = b.h + (Math.min(b.h, 1.4) - b.h) * Math.min(1, e); b._Hm = Hm;
    const roofC = sty.roof;
    if (e > 0.3 && window.WL_HOUSES && WL_HOUSES.back) WL_HOUSES.back(b, Hm, hookEnv()); // контур з усіх чотирьох боків при зрізі
    prism(b.poly, Hm, { face: base, roof: roofC, wallTexture: sty.tex, deco: buildingDeco(b), noRoof: e > 0.5 && !!b.inner,
      roofDeco: (pts, Hp) => {
        if (b.kind === 'house') { const m1 = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 - Hp }, m2 = { x: (pts[2].x + pts[3].x) / 2, y: (pts[2].y + pts[3].y) / 2 - Hp }; ctx.strokeStyle = 'rgba(40,30,28,0.5)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(m1.x, m1.y); ctx.lineTo(m2.x, m2.y); ctx.stroke(); }
        if (b.kind === 'panel' && e < 0.5) { const q = SCR(b.c.x, b.c.y), cx = q.x, cy = q.y - Hp; for (let k = 0; k < 3; k++) { ctx.fillStyle = 'rgba(58,66,74,0.9)'; ctx.fillRect(cx + (hsh(b.id, k + 20) - 0.5) * 40 - 5, cy + (hsh(b.id, k + 30) - 0.5) * 16 - 3, 10, 6); } ctx.strokeStyle = '#161c22'; ctx.lineWidth = 1.2; const x = cx + (hsh(b.id, 40) - 0.5) * 30; ctx.beginPath(); ctx.moveTo(x, cy); ctx.lineTo(x, cy - 18); ctx.moveTo(x - 5, cy - 13); ctx.lineTo(x + 5, cy - 13); ctx.stroke(); if (b.h > 20) { const bl = 0.4 + 0.6 * Math.abs(Math.sin(CS.s.t * 1.7 + b.id)); ctx.fillStyle = `rgba(255,60,50,${bl})`; ctx.fillRect(cx + 10, cy - 20, 3, 3); } }
      } });
    if (b.kind === 'panel' && b.int && e < 0.3) drawPorches(b);
  }
  // під’їзди багатоквартирного будинку: козирок на стовпах, номер і лампа над кожними вхідними дверима (лише на видимому фасаді)
  function drawPorches(b) {
    let num = 0; const doors = b.int.doors.filter(D => D.ext && D.entry && D.kind === 'door').slice().sort((p, q) => (p.x + p.y) - (q.x + q.y));
    for (const D of doors) {
      num++; if (D.nx + D.ny <= 0.05) continue;
      const ax = -D.ny, ay = D.nx, at = (a, o, h) => { const q = SCR(D.x + ax * a + D.nx * o, D.y + ay * a + D.ny * o); return { x: q.x, y: q.y - MH(h) }; };
      const quad = (pts, col) => { ctx.beginPath(); pts.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)); ctx.closePath(); ctx.fillStyle = col; ctx.fill(); ctx.strokeStyle = 'rgba(0,0,0,0.55)'; ctx.lineWidth = 1; ctx.stroke(); };
      quad([at(-13, 3, 0.18), at(13, 3, 0.18), at(13, 17, 0.18), at(-13, 17, 0.18)], '#6f6e68'); // ґанок
      ctx.strokeStyle = '#2b3035'; ctx.lineWidth = 3; for (const a of [-13, 13]) { const p0 = at(a, 17, 0.18), p1 = at(a, 17, 2.45); ctx.beginPath(); ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y); ctx.stroke(); }
      quad([at(-15, 0, 2.7), at(15, 0, 2.7), at(15, 20, 2.45), at(-15, 20, 2.45)], '#9a968a'); // козирок
      quad([at(-15, 20, 2.45), at(15, 20, 2.45), at(15, 20, 2.2), at(-15, 20, 2.2)], '#5e5a52');
      const l = at(0, 20, 2.33); ctx.fillStyle = '#e9e4d0'; ctx.fillRect(l.x - 7, l.y - 6, 14, 12); ctx.fillStyle = '#1b2126'; ctx.font = '700 10px "JetBrains Mono", monospace'; ctx.textAlign = 'center'; ctx.fillText(String(num), l.x, l.y + 4);
    }
  }
  Object.assign(PART, { FLH, MH, SCR, ctxFlat, ctxScr, drawBuilding, prism, rectPts, screenToWorld, shade, winGeo });
})();
