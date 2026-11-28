// Drawing of cars, walls, props and wires.
// Part of the game.js split (internal shared registry window.WL_CLIENT_INTERNAL). Load order matters: see index.html.
'use strict';
(function () {
  const PART = (window.WL_CLIENT_INTERNAL = window.WL_CLIENT_INTERNAL || {});
  const CS = (PART.G = PART.G || {});
  const { C, MH, SCR, SPR, ctx, hsh, lampLight, nightK, prism, rectPts, spr } = PART;
  const hookEnv = (...a) => PART.hookEnv(...a); // defined in a later module

  // машина в нашей проекции: колёса стоят на земле, кузов на клиренсе, салон со стёклами, плотная тень; габариты ВАЗ-2106 4,2 x 1,6 x 1,45 м
  const CAR_PAINT = ['#6b7160', '#5d6a73', '#7a6f58', '#6a3a34', '#4a5a4c', '#8a8d86'];
  function drawCar(w) {
    const px = C.PX_PER_M, alongX = w.w >= w.h, cx = w.x + w.w / 2, cy = w.y + w.h / 2, rear = hsh(w.x | 0, w.y | 0) > 0.5 ? -1 : 1;
    const paint = CAR_PAINT[Math.floor(hsh((w.x | 0) + 3, (w.y | 0) + 7) * CAR_PAINT.length)];
    const Q = (u0, u1, v0, v1) => { const X = (u, v) => alongX ? { x: cx + u * px, y: cy + v * px } : { x: cx + v * px, y: cy + u * px }; return [X(u0, v0), X(u1, v0), X(u1, v1), X(u0, v1)]; };
    const lift = (m, f) => { ctx.save(); ctx.translate(0, -MH(m)); f(); ctx.restore(); };
    // контактная тень на земле
    ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.beginPath(); Q(-2.25, 2.25, -0.95, 0.95).forEach((p, i) => { const s = SCR(p.x, p.y); i ? ctx.lineTo(s.x, s.y) : ctx.moveTo(s.x, s.y); }); ctx.closePath(); ctx.fill();
    // колёса
    for (const u of [-1.3, 1.3]) for (const v of [-0.72, 0.72]) prism(Q(u - 0.33, u + 0.33, v - 0.11, v + 0.11), 0.66, { face: '#0b0e11', roof: '#15191d', snow: 0, tex: false });
    // кузов на клиренсе 0,2 м
    lift(0.2, () => prism(Q(-2.1, 2.1, -0.8, 0.8), 0.6, { face: paint, roof: paint, snow: 0.35, tex: false, deco: (f) => {
      ctx.fillStyle = 'rgba(0,0,0,0.38)'; ctx.fillRect(0, 0, f.wl, f.Hp * 0.22); ctx.fillStyle = 'rgba(255,255,255,0.10)'; ctx.fillRect(0, f.Hp * 0.62, f.wl, f.Hp * 0.06);
      ctx.fillStyle = 'rgba(112,64,34,0.30)'; for (let i = 0; i < 4; i++) ctx.fillRect(f.wl * hsh(i + (w.x | 0), (w.y | 0) + 2), 0, f.wl * 0.05, f.Hp * (0.3 + 0.3 * hsh(i, (w.y | 0)))); } }));
    // салон: стёкла + стойки, смещён назад
    lift(0.8, () => prism(Q(-1.35 + 0.1 * rear, 0.75 + 0.1 * rear, -0.68, 0.68), 0.65, { face: '#18222c', roof: paint, snow: 0.45, tex: false, deco: (f) => {
      ctx.fillStyle = paint; ctx.fillRect(0, 0, f.wl * 0.07, f.Hp); ctx.fillRect(f.wl * 0.93, 0, f.wl * 0.07, f.Hp); ctx.fillRect(f.wl * 0.46, 0, f.wl * 0.05, f.Hp); ctx.fillRect(0, f.Hp * 0.9, f.wl, f.Hp * 0.1); ctx.fillStyle = 'rgba(180,200,215,0.12)'; ctx.fillRect(f.wl * 0.1, f.Hp * 0.15, f.wl * 0.3, f.Hp * 0.12); } }));
  }
  function drawWall(w) {
    const k = w.kind;
    if (window.WL_HOUSES && WL_HOUSES.drawWall && WL_HOUSES.drawWall(w, hookEnv())) return; // interiors.js: мебель, перегородки
    if (k === 'door') return;
    if (k === 'lamp') lampLight(w);
    if (k === 'lamp' || k === 'tree' || k === 'pylon' || k === 'pole') return drawProp(w);
    const wp = rectPts(w);
    if (k === 'rack' && SPR.props && window.B96_CARSPRITE) {
      const q = SCR(w.x + w.w / 2, w.y + w.h / 2); spr('props', 4, q.x, q.y + (w.w + w.h) * CS.Kx * 0.22, Math.max(CS.SC * 1.4, (w.w + w.h) * CS.Kx * 1.05), null);
    } else if (k === 'crate' && SPR.props && window.B96_CARSPRITE) {
      const q = SCR(w.x + w.w / 2, w.y + w.h / 2); spr('props', 3, q.x, q.y + (w.w + w.h) * CS.Kx * 0.22, Math.max(CS.SC * 0.9, (w.w + w.h) * CS.Kx * 1.05), null);
    } else if (k === 'car') { drawCar(w);
    } else if (k === 'rack') {
      prism(wp, 2.2, { face: '#1b2420', roof: '#566348', snow: 0.15, deco: (f) => { for (let r = 0; r < 4; r++) { ctx.fillStyle = '#4c5a3f'; ctx.fillRect(0, r * f.Hp / 4 + 1, f.wl, 2); ctx.fillStyle = hsh((w.x | 0) + r, r) > 0.4 ? '#6b6648' : '#3d4a56'; ctx.fillRect(2 + r * 5, r * f.Hp / 4 + 3, Math.min(f.wl * 0.3, 10), f.Hp / 4 - 5); } } });
    } else if (k === 'crate') {
      prism(wp, 1.1, { face: '#4a432d', roof: '#7d7650', snow: 0.1, deco: (f) => { ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 1; ctx.strokeRect(1, 1, f.wl - 2, f.Hp - 2); ctx.beginPath(); ctx.moveTo(1, 1); ctx.lineTo(f.wl - 1, f.Hp - 1); ctx.stroke(); } });
    } else if (k === 'block') {
      prism(wp, 1.0, { face: '#2d3a45', roof: '#5b6e79', snow: 0.65 });
    } else if (k === 'stop') {
      prism(wp, 2.8, { face: '#1b242c', roof: '#3f4b55', snow: 0.5, deco: (f) => { ctx.fillStyle = 'rgba(120,170,190,0.3)'; ctx.fillRect(3, f.Hp * 0.15, f.wl - 6, f.Hp * 0.6); } });
    } else if (k === 'border') {
      // периметр 16 районов: бетонный забор (светлые плиты, столбы, колючка поверху), а не чёрный блок
      prism(wp, 2.2, { face: '#7d858a', roof: '#a0a7ab', snow: 0, tex: false, deco: (f) => { ctx.fillStyle = 'rgba(0,0,0,0.16)'; ctx.fillRect(0, 0, f.wl, f.Hp * 0.12); ctx.strokeStyle = 'rgba(30,36,40,0.55)'; ctx.lineWidth = 1; for (let x = 0; x < f.wl; x += 20) { ctx.beginPath(); ctx.moveTo(x + 0.5, 0); ctx.lineTo(x + 0.5, f.Hp); ctx.stroke(); } ctx.strokeStyle = 'rgba(25,30,34,0.7)'; ctx.beginPath(); ctx.moveTo(0, f.Hp * 0.16); ctx.lineTo(f.wl, f.Hp * 0.16); ctx.stroke(); ctx.fillStyle = '#3a4046'; ctx.fillRect(0, f.Hp * 0.04, f.wl, 2); } });
    } else { // забор / стена двора
      const lowm = w.low ? 1.2 : 3.0;
      prism(wp, lowm, { face: '#46585f', roof: '#7d919c', deco: (f) => { ctx.fillStyle = 'rgba(0,0,0,0.25)'; for (let x = 0; x < f.wl; x += 12) ctx.fillRect(x, 0, 1, f.Hp); } });
    }
  }

  // ---------- реквизит: фонари, деревья, опоры (спрайты, стоят вертикально) ----------
  function drawProp(w) {
    const q = SCR(w.x + w.w / 2, w.y + w.h / 2); if (q.x < -120 || q.x > CS.W + 120 || q.y < -60 || q.y > CS.H + 700) return;
    ctx.save(); ctx.translate(q.x, q.y); ctx.lineCap = 'round';
    if (w.kind === 'lamp' || w.kind === 'tree') { ctx.fillStyle = 'rgba(0,0,0,0.38)'; ctx.beginPath(); ctx.ellipse(0, 0, w.kind === 'tree' ? CS.SC * 0.55 : 7, w.kind === 'tree' ? CS.SC * 0.25 : 3.5, 0, 0, 7); ctx.fill(); }
    if (w.kind === 'lamp' && spr('props', 1, 0, 0, null, MH(7.5))) {
      const nk=nightK(CS.s.hour == null ? 10 : CS.s.hour);
      if(nk>0.02){
        const h=MH(7.5), u=h/425;
        // Glass diffuser is part of the sprite, rather than a point light hovering above it.
        const x=(151-97.5)*u, y=-(425-49)*u;
        ctx.save();ctx.globalCompositeOperation='screen';
        ctx.translate(x,y);ctx.rotate(-0.16);
        const g=ctx.createRadialGradient(0,0,0,0,0,23*u);
        g.addColorStop(0,`rgba(255,236,186,${0.88*nk})`);
        g.addColorStop(.50,`rgba(255,198,121,${0.60*nk})`);
        g.addColorStop(1,'rgba(255,179,100,0)');
        ctx.scale(1.18,.57);ctx.fillStyle=g;ctx.beginPath();ctx.arc(0,0,23*u,0,Math.PI*2);ctx.fill();ctx.restore();
      }
    } else if (w.kind === 'lamp') {
      const h = MH(7.5); ctx.strokeStyle = '#0f151b'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -h); ctx.lineTo(MH(0.9) * 0.8, -h - 3); ctx.stroke();
      ctx.fillStyle = '#ffd7a0'; ctx.fillRect(MH(0.9) * 0.8 - 5, -h - 4, 11, 4);
    } else if (w.kind === 'tree' && spr('props', hsh((w.x | 0) + 5, (w.y | 0)) > 0.35 ? 0 : 7, 0, 0, null, MH(7 + hsh((w.x | 0) + 1, (w.y | 0) - 1) * 4))) {
    } else if (w.kind === 'tree') {
      const r = (k) => hsh((w.x | 0) + k, (w.y | 0) - k), th = MH(6 + r(1) * 3), tw = CS.SC * 0.42;
      ctx.strokeStyle = '#161c21'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -MH(2)); ctx.stroke();
      for (let i = 0; i < 4; i++) { const y0 = -MH(1.6) - i * (th - MH(1.6)) / 4.4, wid = tw * (1.9 - i * 0.38); ctx.fillStyle = i % 2 ? '#22362b' : '#1d3026'; ctx.beginPath(); ctx.moveTo(-wid, y0); ctx.lineTo(wid, y0); ctx.lineTo(0, y0 - th / 2.6); ctx.closePath(); ctx.fill(); ctx.fillStyle = 'rgba(214,230,240,0.5)'; ctx.beginPath(); ctx.moveTo(-wid * 0.9, y0 - 3); ctx.lineTo(wid * 0.9, y0 - 3); ctx.lineTo(0, y0 - th / 2.6); ctx.closePath(); ctx.fill(); }
    } else if (w.kind === 'pole') {
      const h = MH(9); ctx.strokeStyle = '#2a211b'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -h); ctx.stroke();
      ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(-CS.SC * 0.5, -h + 8); ctx.lineTo(CS.SC * 0.5, -h + 8); ctx.moveTo(-CS.SC * 0.35, -h + 22); ctx.lineTo(CS.SC * 0.35, -h + 22); ctx.stroke();
    } else { // pylon
      const h = MH(24), b0 = CS.SC * 1.1; ctx.strokeStyle = '#141a20'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(-b0, 0); ctx.lineTo(-b0 * 0.25, -h); ctx.moveTo(b0, 0); ctx.lineTo(b0 * 0.25, -h); ctx.stroke(); ctx.lineWidth = 1.5;
      for (let i = 0; i < 7; i++) { const t0 = i / 7, t1 = (i + 1) / 7, w0 = b0 * (1 - 0.75 * t0), w1 = b0 * (1 - 0.75 * t1); ctx.beginPath(); ctx.moveTo(-w0, -h * t0); ctx.lineTo(w1, -h * t1); ctx.moveTo(w0, -h * t0); ctx.lineTo(-w1, -h * t1); ctx.moveTo(-w1, -h * t1); ctx.lineTo(w1, -h * t1); ctx.stroke(); }
      ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(-CS.SC * 1.6, -h * 0.9); ctx.lineTo(CS.SC * 1.6, -h * 0.9); ctx.moveTo(-CS.SC * 1.2, -h * 0.72); ctx.lineTo(CS.SC * 1.2, -h * 0.72); ctx.stroke();
    }
    ctx.restore();
  }
  function drawWires() {
    const ps = CS.visWalls.filter(w => w.kind === 'pylon').sort((a, b) => a.x - b.x);
    ctx.save(); ctx.strokeStyle = 'rgba(10,16,22,0.85)'; ctx.lineWidth = 1.2;
    for (let i = 0; i + 1 < ps.length; i++) {
      const a = SCR(ps[i].x + ps[i].w / 2, ps[i].y + ps[i].h / 2), b = SCR(ps[i + 1].x + ps[i + 1].w / 2, ps[i + 1].y + ps[i + 1].h / 2); if (Math.max(a.x, b.x) < -40 || Math.min(a.x, b.x) > CS.W + 40) continue;
      for (const [off, hh] of [[-CS.SC * 1.6, 21.6], [CS.SC * 1.6, 21.6], [-CS.SC * 1.2, 17.3], [CS.SC * 1.2, 17.3]]) { const ay = a.y - MH(hh), by = b.y - MH(hh); ctx.beginPath(); ctx.moveTo(a.x + off, ay); ctx.quadraticCurveTo((a.x + b.x) / 2 + off, (ay + by) / 2 + 24, b.x + off, by); ctx.stroke(); }
    }
    ctx.restore();
  }
  function drawPoleWires() {
    if (!CS.s.map.city || !CS.s.map.city.lines) return; ctx.save(); ctx.strokeStyle = 'rgba(10,16,22,0.8)'; ctx.lineWidth = 1;
    for (const ln of CS.s.map.city.lines) for (let i = 0; i + 1 < ln.length; i++) {
      const A = CS.s.map.walls[ln[i]], B = CS.s.map.walls[ln[i + 1]], a = SCR(A.x + A.w / 2, A.y + A.h / 2), b = SCR(B.x + B.w / 2, B.y + B.h / 2);
      if (Math.max(a.x, b.x) < -20 || Math.min(a.x, b.x) > CS.W + 20 || Math.max(a.y, b.y) < -40 || Math.min(a.y, b.y) > CS.H + 400) continue;
      for (const o of [-CS.SC * 0.5, CS.SC * 0.5]) { const ay = a.y - MH(8.8), by = b.y - MH(8.8); ctx.beginPath(); ctx.moveTo(a.x + o, ay); ctx.quadraticCurveTo((a.x + b.x) / 2 + o, (ay + by) / 2 + 10, b.x + o, by); ctx.stroke(); }
    }
    ctx.restore();
  }
  Object.assign(PART, { drawPoleWires, drawWall, drawWires });
})();
