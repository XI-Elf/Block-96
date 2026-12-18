// Fog of war, inside-building tracking, car effects, ground marks.
// Part of the game.js split (internal shared registry window.WL_CLIENT_INTERNAL). Load order matters: see index.html.
'use strict';
(function () {
  const PART = (window.WL_CLIENT_INTERNAL = window.WL_CLIENT_INTERNAL || {});
  const CS = (PART.G = PART.G || {});
  const { QS, ctx, rngFor } = PART;
  const MH = (...a) => PART.MH(...a); // defined in a later module
  const SCR = (...a) => PART.SCR(...a); // defined in a later module

  // ---------- рендер ----------
  CS.shake = 0, CS.hurt = 0, CS.debugNav = false; const kick = { x: 0, y: 0 };
  const WALL_H = { wall: 18, border: 30, car: 9, block: 8, lamp: 34, tree: 40, pylon: 110, pole: 60, stop: 15, rack: 14, crate: 6 };
  // Світло згори зліва: тіні падають праворуч униз. Довжина тіні залежить від висоти об’єкта.
  const LIGHT = { x: 0.7, y: 0.42 };
  function hull(pts) { // опукла оболонка (ланцюжок Ендрю)
    const p = pts.slice().sort((a, b) => a.x - b.x || a.y - b.y), cr = (o, a, b) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x), lo = [], up = [];
    for (const q of p) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
    for (let i = p.length - 1; i >= 0; i--) { const q = p[i]; while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); }
    lo.pop(); up.pop(); return lo.concat(up);
  }
  // ---------- інтер’єри: стіни й дахи непрозорі ззовні; всередині видно лише конус огляду (промені до стін) ----------
  const ptIn = (x, y, poly) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], b = poly[j]; if ((a.y > y) !== (b.y > y) && x < (b.x - a.x) * (y - a.y) / (b.y - a.y) + a.x) c = !c; } return c; };
  CS.ents = null, CS.fadeOf = {}, CS.insideId = -1;
  function updateInside(p) {
    const CT = CS.s.map.city; if (!CT) return;
    if (!CS.ents || CS.ents.src !== CS.s) { CS.ents = CT.buildings.filter(b => b.inner); CS.ents.src = CS.s; CS.fadeOf = {}; }
    CS.insideId = -1;
    for (const b of CS.ents) { let bb = b._ib; if (!bb) { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const r of b.inner) { if (r.x < x0) x0 = r.x; if (r.x > x1) x1 = r.x; if (r.y < y0) y0 = r.y; if (r.y > y1) y1 = r.y; } bb = b._ib = [x0, y0, x1, y1]; } const inn = !p.dead && p.x >= bb[0] && p.x <= bb[2] && p.y >= bb[1] && p.y <= bb[3] && ptIn(p.x, p.y, b.inner); if (inn) CS.insideId = b.id; b.fade = (b.fade || 0) + ((inn ? 1 : 0) - (b.fade || 0)) * 0.18; if (b.fade < 0.01) b.fade = 0; CS.fadeOf[b.id] = b.fade; }
  }
  const innerShown = (id) => (CS.fadeOf[id] || 0) > 0.3;
  function drawFog(p) { // усе, чого персонаж не бачить із приміщення, закрито темрявою
    if (CS.insideId < 0) return;
    const R = 760, N = 260, pts = [], near = WL_SIM.API.wallsNear(CS.s, p.x - R, p.y - R, p.x + R, p.y + R).filter(w => !w.low && !w.fly && w.kind !== 'rack' && w.kind !== 'crate');
    for (let i = 0; i < N; i++) {
      const a = i / N * Math.PI * 2, dx = Math.cos(a), dy = Math.sin(a); let best = 1;
      for (const w of near) { const t = WL_SIM.segAABB(p.x, p.y, p.x + dx * R, p.y + dy * R, w, 0); if (t >= 0 && t < best) best = t; }
      pts.push({ x: p.x + dx * R * best, y: p.y + dy * R * best });
    }
    const f = CS.fadeOf[CS.insideId] || 0; ctx.save(); ctx.beginPath(); ctx.rect(CS.cam.x - 40 - CS.cam.x, CS.cam.y - 40 - CS.cam.y, CS.VW + 80, CS.VH + 80);
    pts.forEach((q, i) => i ? ctx.lineTo(q.x - CS.cam.x, q.y - CS.cam.y) : ctx.moveTo(q.x - CS.cam.x, q.y - CS.cam.y)); ctx.closePath();
    ctx.fillStyle = `rgba(3,6,9,${0.52 * f})`; ctx.fill('evenodd'); ctx.restore(); // невидима частина приміщення трохи затемнена: планування читається, як у референсі
    { const ibb = CS.ents.find(b => b.id === CS.insideId); if (ibb) { // поза будівлею — темрява: прямокутник мінус контур нутрощів
      ctx.save(); ctx.beginPath(); ctx.rect(-40, -40, CS.VW + 80, CS.VH + 80); ibb.inner.forEach((q, i) => i ? ctx.lineTo(q.x - CS.cam.x, q.y - CS.cam.y) : ctx.moveTo(q.x - CS.cam.x, q.y - CS.cam.y)); ctx.closePath(); ctx.globalCompositeOperation = 'saturation'; ctx.fillStyle = `rgba(128,128,128,${f})`; ctx.fill('evenodd'); // поза будівлею — сіра мапа без кольору
      ctx.globalCompositeOperation = 'source-over'; ctx.fillStyle = `rgba(14,16,20,${0.22 * f})`; ctx.fill('evenodd'); // легке затемнення, але не темрява
      ctx.beginPath(); ibb.inner.forEach((q, i) => i ? ctx.lineTo(q.x - CS.cam.x, q.y - CS.cam.y) : ctx.moveTo(q.x - CS.cam.x, q.y - CS.cam.y)); ctx.closePath(); ctx.clip();
      ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = `rgba(150,92,46,${0.30 * f})`; ctx.fillRect(-40, -40, CS.VW + 80, CS.VH + 80); // тепле підсвічування всього приміщення: планування читається й поза прямою видимістю
      ctx.restore(); } }
    // освітлене приміщення: видима з позиції гравця область помітно світліша (тепле світло, «lighter»)
    const ps = { x: p.x - CS.cam.x, y: p.y - CS.cam.y }; ctx.save(); ctx.beginPath();
    pts.forEach((q, i) => i ? ctx.lineTo(q.x - CS.cam.x, q.y - CS.cam.y) : ctx.moveTo(q.x - CS.cam.x, q.y - CS.cam.y)); ctx.closePath(); ctx.clip();
    const ib = CS.ents.find(b => b.id === CS.insideId); if (ib) { ctx.beginPath(); ib.inner.forEach((q, i) => i ? ctx.lineTo(q.x - CS.cam.x, q.y - CS.cam.y) : ctx.moveTo(q.x - CS.cam.x, q.y - CS.cam.y)); ctx.closePath(); ctx.clip(); } // світло лише всередині самого приміщення
    ctx.globalCompositeOperation = 'lighter'; const lg = ctx.createRadialGradient(ps.x, ps.y, 20, ps.x, ps.y, R); lg.addColorStop(0, `rgba(255,190,120,${0.40 * f})`); lg.addColorStop(0.6, `rgba(250,170,100,${0.30 * f})`); lg.addColorStop(1, `rgba(230,150,90,${0.20 * f})`);
    ctx.fillStyle = lg; ctx.fillRect(ps.x - R, ps.y - R, R * 2, R * 2); ctx.restore();
  }
  // ---------- далеке тло за межею мапи: панельні будинки, ТЕЦ із димом ----------
  const prints = [], decals = []; CS.lastPrint = { x: 0, y: 0, n: 0 };
  const flurries = (() => { const R = QS.seed != null ? rngFor(QS.seed) : Math.random; return Array.from({ length: 150 }, () => [R(), R(), R()]); })(); // із ?seed= хуртовина однакова
  function drawCarFx(dt, p) { // вогонь і дим палаючих і згорілих машин, підказки зблизька
    const t = performance.now() / 1000;
    for (const c of CS.s.cars || []) {
      if (c.x < CS.cam.x - 120 || c.x > CS.cam.x + CS.VW + 120 || c.y < CS.cam.y - 160 || c.y > CS.cam.y + CS.VH + 160) continue;
      const burn = c.state === 'burn', smoke = c.state === 'wreck' && c.smokeT > 0; if (!burn && !smoke) continue;
      const q = SCR(c.x, c.y); ctx.save(); ctx.globalCompositeOperation = burn ? 'lighter' : 'source-over';
      for (let i = 0; i < (burn ? 5 : 3); i++) { const ph = (t * (burn ? 2.2 : 0.7) + i * 0.37) % 1, ox = Math.sin(t * 7 + i * 2.1) * 8, rr = burn ? 12 + 8 * (1 - ph) : 10 + 16 * ph, yy = q.y - MH(1.1) - ph * MH(burn ? 2.2 : 4.5);
        if (burn) { const g2 = ctx.createRadialGradient(q.x + ox, yy, 0, q.x + ox, yy, rr); g2.addColorStop(0, `rgba(255,220,120,${0.8 * (1 - ph)})`); g2.addColorStop(0.5, `rgba(255,110,30,${0.5 * (1 - ph)})`); g2.addColorStop(1, 'rgba(255,60,10,0)'); ctx.fillStyle = g2; }
        else ctx.fillStyle = `rgba(40,40,44,${0.28 * (1 - ph) * Math.min(1, c.smokeT / 6)})`;
        ctx.beginPath(); ctx.arc(q.x + ox, yy, rr, 0, 7); ctx.fill(); }
      ctx.restore();
    }
  }
  const dirMarks = [];
  function drawDirMarks(p, dt) { // червоні дуги навколо персонажа: звідки стріляли або влучили
    if (!dirMarks.length) return; const c0 = SCR(p.x, p.y), cy = c0.y - MH(0.9);
    ctx.save(); ctx.setTransform(CS.DPR, 0, 0, CS.DPR, 0, 0);
    for (let i = dirMarks.length - 1; i >= 0; i--) {
      const m = dirMarks[i]; m.t -= dt; if (m.t <= 0) { dirMarks.splice(i, 1); continue; }
      const q = SCR(m.x, m.y), a0 = Math.atan2(q.y - c0.y + MH(0.9), q.x - c0.x), a = Math.atan2(Math.sin(a0) / 0.8, Math.cos(a0) / 1.5), k = m.t / m.max, R = m.hit ? 78 : 96;
      ctx.strokeStyle = m.hit ? `rgba(255,50,60,${0.9 * k})` : `rgba(255,140,60,${0.55 * k})`; ctx.lineWidth = m.hit ? 7 : 4; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.ellipse(c0.x, cy, R * 1.5, R * 0.8, 0, a - 0.28, a + 0.28); ctx.stroke();
    }
    ctx.restore();
  }
  function carHint(p) { // текст біля машини / за кермом
    ctx.save(); ctx.setTransform(CS.DPR, 0, 0, CS.DPR, 0, 0); ctx.textAlign = 'center'; ctx.font = '600 13px "IBM Plex Mono", monospace';
    if (p.drive != null) { const c = (CS.s.cars || []).find(q => q.id === p.drive); if (c) { const kmh = Math.round(Math.abs(c.v) / 10 * 3.6); ctx.fillStyle = 'rgba(8,10,14,0.7)'; ctx.fillRect(CS.W / 2 - 230, CS.H - 190, 460, 26); ctx.fillStyle = c.state === "burn" ? "#ff7a3d" : "#e6ecf2"; ctx.fillText(`${kmh} км/год · пальне ${Math.round(c.fuel)}% · міцність ${Math.max(0, Math.round(c.hp / c.maxHp * 100))}% · R — каністра · F — вийти`, CS.W / 2, CS.H - 172); } }
    else for (const c of CS.s.cars || []) { if (c.state === 'wreck' || B96_VEH.distTo(c, p.x, p.y) > 26) continue; const q = SCR(c.x, c.y); ctx.fillStyle = 'rgba(8,10,14,0.7)'; const tx = c.locked ? '[E] розкрити й обшукати · постріл розбиває скло' : '[F] сісти · [E] обшукати'; const w = ctx.measureText(tx).width + 16; ctx.fillRect(q.x - w / 2, q.y - MH(3.2) - 16, w, 22); ctx.fillStyle = c.locked ? '#ffb23d' : '#3df2ff'; ctx.fillText(tx, q.x, q.y - MH(3.2)); break; }
    ctx.restore();
  }
  function drawGroundMarks(dt) {
    for (const d of decals) { // плями від влучань
      const x = d.x - CS.cam.x, y = d.y - CS.cam.y; if (x < -40 || y < -40 || x > CS.VW + 40 || y > CS.VH + 40) continue;
      ctx.fillStyle = d.col; ctx.globalAlpha = d.a; ctx.beginPath(); ctx.ellipse(x, y, d.r, d.r * 0.6, d.rot, 0, 7); ctx.fill();
    }
    ctx.globalAlpha = 1;
    for (let i = prints.length - 1; i >= 0; i--) {
      const f = prints[i]; f.age += dt; if (f.age > 16) { prints.splice(i, 1); continue; }
      const x = f.x - CS.cam.x, y = f.y - CS.cam.y; if (x < -10 || y < -10 || x > CS.VW + 10 || y > CS.VH + 10) continue;
      ctx.save(); ctx.translate(x, y); ctx.rotate(f.a); ctx.fillStyle = 'rgba(8,18,28,' + (0.38 * (1 - f.age / 16)) + ')'; ctx.beginPath(); ctx.ellipse(0, f.side, 4, 2, 0, 0, 7); ctx.fill(); ctx.restore();
    }
  }
  Object.assign(PART, { LIGHT, carHint, decals, dirMarks, drawCarFx, drawDirMarks, drawFog, drawGroundMarks, flurries, hull, innerShown, kick, prints, ptIn, updateInside });
})();
