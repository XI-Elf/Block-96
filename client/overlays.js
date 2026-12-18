// World overlays: nodes, gates, points, compass, labels, kiosk signs.
// Part of the game.js split (internal shared registry window.WL_CLIENT_INTERNAL). Load order matters: see index.html.
'use strict';
(function () {
  const PART = (window.WL_CLIENT_INTERNAL = window.WL_CLIENT_INTERNAL || {});
  const CS = (PART.G = PART.G || {});
  const { C, S, ctx } = PART;
  const MH = (...a) => PART.MH(...a); // defined in a later module
  const SCR = (...a) => PART.SCR(...a); // defined in a later module

  // Ворота евакуації: тьмяні без ключа, бірюзові з ключем; кільце — прогрес утримання E. Колір — роль «союзник/ціль», не дальність.
  // Точки бази: склад (скриня) і консоль ОСІ. Підсвічуються, коли гравець поруч.
  // Стрілка-компас на край екрана, коли ціль поза полем зору.

  const ringE = (R) => [R * CS.Kx * 1.414, R * CS.Kx * 0.707];
  function drawNodes(p) { // вхід у метро: кільце на землі + арка + підпис
    if (CS.s.mode === 'base') return; const t = performance.now() / 1000;
    for (const n of CS.s.map.nodes) {
      const q = SCR(n.x, n.y); if (q.x < -160 || q.x > CS.W + 160 || q.y < -120 || q.y > CS.H + 260) continue;
      const near = Math.hypot(n.x - p.x, n.y - p.y) < n.r, R = Math.max(26, n.r * 0.55), [rx, ry] = ringE(R); ctx.save(); ctx.translate(q.x, q.y);
      ctx.strokeStyle = n.open ? '#b6ff3d' : '#6b7893'; ctx.shadowColor = '#b6ff3d'; ctx.shadowBlur = n.open ? 12 + Math.sin(t * 3) * 4 : 0; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, 0, 7); ctx.stroke(); ctx.beginPath(); ctx.ellipse(0, 0, rx * 0.55, ry * 0.55, 0, 0, 7); ctx.stroke(); ctx.shadowBlur = 0;
      const ah = MH(3.2); ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(-CS.SC * 0.9, 0); ctx.lineTo(-CS.SC * 0.9, -ah); ctx.lineTo(CS.SC * 0.9, -ah); ctx.lineTo(CS.SC * 0.9, 0); ctx.stroke();
      if (p.nodeT > 0 && near) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0, -ah / 2, 14, -1.57, -1.57 + 6.283 * Math.min(1, p.nodeT / (n.open ? 15 : 3))); ctx.stroke(); }
      ctx.font = '700 11px sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = n.open ? '#b6ff3d' : '#6b7893'; ctx.fillText('ВХІД У МЕТРО · ' + n.name + (n.open ? '' : ' (зачинено)'), 0, -ah - 8); ctx.restore();
    }
  }
  function drawGate(p) {
    const G = CS.s.map.gate, q = SCR(G.x, G.y), base = CS.s.mode === 'base', has = base || S.invCount(p, C.EXTRACTION.keyItem) > 0, t = performance.now() / 1000;
    if (q.x < -200 || q.x > CS.W + 200 || q.y < -120 || q.y > CS.H + 300) return;
    const [rx, ry] = ringE(G.r); ctx.save(); ctx.translate(q.x, q.y);
    ctx.fillStyle = 'rgba(4,8,14,0.45)'; ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, 0, 7); ctx.fill();
    ctx.strokeStyle = has ? '#22f2ff' : '#4a566c'; ctx.shadowColor = '#22f2ff'; ctx.shadowBlur = has ? 14 + Math.sin(t * 4) * 5 : 0; ctx.lineWidth = 2;
    ctx.setLineDash([10, 7]); ctx.lineDashOffset = -t * 14; ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, 0, 7); ctx.stroke(); ctx.setLineDash([]);
    const gh = MH(3.4); ctx.shadowBlur = has ? 10 : 0; ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(-CS.SC * 1.4, 0); ctx.lineTo(-CS.SC * 1.4, -gh); ctx.moveTo(CS.SC * 1.4, 0); ctx.lineTo(CS.SC * 1.4, -gh); ctx.moveTo(-CS.SC * 1.4, -gh); ctx.lineTo(CS.SC * 1.4, -gh); ctx.stroke();
    ctx.shadowBlur = 0; ctx.font = '700 11px sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = has ? '#22f2ff' : '#6b7893'; ctx.fillText(base ? 'У РЕЙД' : 'БЛОКПОСТ', 0, -gh - 8);
    if (p.extract > 0) { ctx.strokeStyle = '#b6ff3d'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(0, -gh / 2, 22, -1.57, -1.57 + 6.283 * Math.min(1, p.extract / (base ? 1 : C.EXTRACTION.holdTime))); ctx.stroke(); }
    ctx.restore();
  }
  function drawPoints(p) {
    if (!CS.s.map.points) return; const t = performance.now() / 1000;
    for (const pt of CS.s.map.points) {
      const q = SCR(pt.x, pt.y), near = Math.hypot(pt.x - p.x, pt.y - p.y) < pt.r, col = pt.id === 'stash' || pt.id === 'trader' ? '#ffb23d' : '#3df2ff';
      ctx.save(); ctx.translate(q.x, q.y); ctx.fillStyle = '#10161d'; ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.shadowColor = col; ctx.shadowBlur = near ? 14 : 4;
      if (pt.id === 'stash') { ctx.fillRect(-18, -MH(1), 36, MH(1)); ctx.strokeRect(-18, -MH(1), 36, MH(1)); }
      else if (pt.id === 'trader') { ctx.fillRect(-26, -MH(1.1), 52, MH(1.1)); ctx.strokeRect(-26, -MH(1.1), 52, MH(1.1)); ctx.fillStyle = col; ctx.globalAlpha = 0.45 + 0.2 * Math.sin(t * 3); ctx.fillRect(-26, -MH(2.2), 52, MH(0.35)); } // прилавок із неоновим навісом
      else { ctx.fillRect(-14, -MH(1.8), 28, MH(1.8)); ctx.strokeRect(-14, -MH(1.8), 28, MH(1.8)); ctx.fillStyle = col; ctx.globalAlpha = 0.5 + 0.2 * Math.sin(t * 3); ctx.fillRect(-10, -MH(1.6), 20, MH(0.9)); }
      ctx.restore(); ctx.save(); ctx.font = '700 11px sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = near ? '#fff' : '#8f98ad'; ctx.fillText(pt.name + (near ? ' · E' : ''), q.x, q.y + 22); ctx.restore();
    }
  }

  function drawCompass(p) {
    if (CS.s.mode === 'base') return; const has = S.invCount(p, C.EXTRACTION.keyItem) > 0; if (!has) return;
    const G = CS.s.map.gate, gq = SCR(G.x, G.y), sx = gq.x, sy = gq.y;
    if (sx > 40 && sx < CS.W - 40 && sy > 40 && sy < CS.H - 40) return;
    const a = Math.atan2(sy - CS.H / 2, sx - CS.W / 2), cx = CS.W / 2, cy = CS.H / 2, k = Math.min((CS.W / 2 - 40) / Math.abs(Math.cos(a) || 1e-6), (CS.H / 2 - 60) / Math.abs(Math.sin(a) || 1e-6));
    ctx.save(); ctx.setTransform(CS.DPR, 0, 0, CS.DPR, 0, 0); ctx.translate(cx + Math.cos(a) * k, cy + Math.sin(a) * k); ctx.rotate(a);
    ctx.fillStyle = '#22f2ff'; ctx.strokeStyle = '#06141a'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(14, 0); ctx.lineTo(-8, -9); ctx.lineTo(-4, 0); ctx.lineTo(-8, 9); ctx.closePath(); ctx.stroke(); ctx.fill(); ctx.restore();
  }
  // Назви будівель (трафарет на даху) і рідкісні неонові вивіски над входом. Не інтерактив: колір вивіски не несе ігрової ролі.
  function drawLabels() {
    const t = performance.now() / 1000; ctx.save(); ctx.textAlign = 'center';
    CS.s.map.blds.forEach((b, i) => {
      const lq = SCR(b.x + b.w / 2, b.y), x = lq.x, y = lq.y; if (x < -200 || y < -120 || x > CS.W + 200 || y > CS.H + 120) return;
      ctx.font = `700 ${11/CS.zoom}px "Chakra Petch", sans-serif`; ctx.fillStyle = 'rgba(200,212,230,0.55)'; ctx.fillText(b.name, x, y - 12);
      if (b.sign) {
        const fl = Math.sin(t * 7 + i * 3.1) > 0.93 ? 0.35 : 1, col = i % 2 ? '#ff4a6e' : '#3df2ff';
        ctx.font = `700 ${12/CS.zoom}px "Chakra Petch", sans-serif`; const tw = ctx.measureText(b.sign).width + 10;
        ctx.globalAlpha = fl; ctx.fillStyle = 'rgba(6,5,12,0.8)'; ctx.fillRect(x - tw / 2, y + 6, tw, 17);
        ctx.shadowColor = col; ctx.shadowBlur = 10; ctx.fillStyle = col; ctx.fillText(b.sign, x, y + 19); ctx.shadowBlur = 0; ctx.globalAlpha = 1;
      }
    });
    ctx.restore();
  }
  function drawKioskSigns() { // неонові вивіски кіосків: рідкісний точковий неон, мерехтять
    if (!CS.s.map.city) return; const t = performance.now() / 1000; ctx.save(); ctx.textAlign = 'center'; ctx.font = `700 ${10/CS.zoom}px "Chakra Petch", sans-serif`;
    for (const b of CS.visibleBuildings) {
      if (!b.sign) continue; const kq = SCR(b.c.x, b.c.y), x = kq.x, y = kq.y - MH(b.h) - 8; if (x < -80 || y < -40 || x > CS.W + 80 || y > CS.H + 40) continue;
      const col = b.id % 2 ? '#ff4a6e' : '#3df2ff', fl = Math.sin(t * 6 + b.id * 2.3) > 0.92 ? 0.35 : 1; ctx.globalAlpha = fl; ctx.shadowColor = col; ctx.shadowBlur = 9; ctx.fillStyle = col; ctx.fillText(b.sign, x, y); ctx.shadowBlur = 0;
    }
    ctx.restore();
  }
  Object.assign(PART, { drawCompass, drawGate, drawKioskSigns, drawLabels, drawNodes, drawPoints });
})();
