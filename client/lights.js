// Lamp and ambient light rendering.
// Part of the game.js split (internal shared registry window.WL_CLIENT_INTERNAL). Load order matters: see index.html.
'use strict';
(function () {
  const PART = (window.WL_CLIENT_INTERNAL = window.WL_CLIENT_INTERNAL || {});
  const CS = (PART.G = PART.G || {});
  const { C, LOCAL, SPR, ctx, hull } = PART;
  const MH = (...a) => PART.MH(...a); // defined in a later module
  const SCR = (...a) => PART.SCR(...a); // defined in a later module

  // світло ліхтарів: малюється в окремий шар під час проходу списку глибин; будинки попереду лампи вирізають її світло (painter), тому за будинком лампа не світить
  let lightCv = null, lctx = null, lightScaleX = 1, lightScaleY = 1;
  function lightBegin() {
    const cv = ctx.canvas;
    const naturalScale = Math.min(1, (cv._cw || (cv._cw = cv.clientWidth) || cv.width) / cv.width); // clientWidth cached: reading it every frame forces a layout
    const scale = Math.max(0.5, Math.min(1, Number.isFinite(window.B96_LIGHT_SCALE) ? window.B96_LIGHT_SCALE : naturalScale));
    const width = Math.max(1, Math.round(cv.width * scale)), height = Math.max(1, Math.round(cv.height * scale));
    if (!lightCv || lightCv.width !== width || lightCv.height !== height) { lightCv = document.createElement('canvas'); lightCv.width = width; lightCv.height = height; lctx = lightCv.getContext('2d'); }
    lightScaleX = lightCv.width / cv.width; lightScaleY = lightCv.height / cv.height;
    lctx.setTransform(1, 0, 0, 1, 0, 0); lctx.globalCompositeOperation = 'source-over'; lctx.globalAlpha = 1; lctx.clearRect(0, 0, lightCv.width, lightCv.height);
  }
  // Canvas Light2D equivalent: independent sprite, 2D collider and photometric light per lamp.
  // The lamp arm is part of the sprite, light position is the luminaire head, not the pole top.
  // v67: the emitter is located at the actual bulb in props.png, not above the pole.
  // Bulb centre in the original 195x425 sprite crop is approx (160,50).
  function lampLight(w) {
    if (!lctx) return;
    const nk = nightK(CS.s.hour == null ? 10 : CS.s.hour);
    if (nk < 0.02) return;
    const spec = w.light2D || {};
    const position = spec.position || {x:w.x+w.w/2,y:w.y+w.h/2};
    const direction = spec.direction || {x:0,y:1};
    const angle = Math.max(28, Math.min(155,spec.spread_angle || 100));
    const profile = spec.intensity_distribution || 'cosine4';
    const power = Math.max(0, Math.min(1.5, spec.intensity == null ? 0.9 : spec.intensity));
    const range = spec.range || 130;
    const base = SCR(position.x, position.y);
    const height = MH(7.5);
    // Coordinates measured from props.png: lamp sprite rect [610,10,195,425].
    // Sprite anchor is bottom-centre, so source maps exactly to the displayed fixture.
    const headX = SPR.props ? (151/195 - 0.5) * height * (195/425) : MH(0.72);
    const headY = SPR.props ? (1 - 49/425) * height : height;
    const hx = base.x + headX;
    const hy = base.y - headY;
    const dl = Math.hypot(direction.x,direction.y)||1;
    const dx = direction.x/dl, dy=direction.y/dl;
    // Point on ground: offset towards the lane, taking the real head overhang into account.
    const aim = SCR(position.x+dx*range*0.34,position.y+dy*range*0.34);
    const gx=aim.x+headX*0.4, gy=aim.y;
    const spread = Math.tan(angle*Math.PI/360);
    const radius=Math.max(25,Math.min(165,range*spread*0.64*CS.Kx));
    if (hx < -210 || hx > CS.W+210 || hy > CS.H+210 || gy < -210 || gy > CS.H+210) return;
    lctx.save();
    lctx.setTransform(CS.DPR * lightScaleX,0,0,CS.DPR * lightScaleY,0,0);
    lctx.globalCompositeOperation='lighter';
    // Photometric footprint: layered radial distribution, elliptical due to ground projection.
    // No quadrilateral/triangle geometry: beam has no visible hard edges in clear winter air.
    const vx=gx-hx,vy=gy-hy;
    lctx.save();
    lctx.translate(gx,gy);
    lctx.rotate(Math.atan2((dx+dy)*0.5,dx-dy));
    lctx.scale(profile==='wide'?1.55:1.32,profile==='narrow'?0.50:0.68);
    const ground=lctx.createRadialGradient(0,0,0,0,0,radius);
    ground.addColorStop(0,`rgba(255,215,145,${Math.min(.68,.63*power*nk)})`);
    ground.addColorStop(0.2,`rgba(255,195,118,${.39*power*nk})`);
    ground.addColorStop(0.53,`rgba(252,171,95,${.16*power*nk})`);
    ground.addColorStop(0.82,`rgba(245,158,83,${.04*power*nk})`);
    ground.addColorStop(1,'rgba(242,152,80,0)');
    lctx.fillStyle=ground;lctx.beginPath();lctx.arc(0,0,radius,0,Math.PI*2);lctx.fill();
    lctx.restore();
    // Extremely faint fog/haze within the light path; broad, radial, and non-geometric.
    const midX=hx+vx*0.38,midY=hy+vy*0.38;
    const hazeR=Math.min(66,Math.max(22,Math.hypot(vx,vy)*0.3));
    const haze=lctx.createRadialGradient(midX,midY,0,midX,midY,hazeR);
    haze.addColorStop(0,`rgba(255,197,121,${.047*power*nk})`);
    haze.addColorStop(1,'rgba(255,180,110,0)');
    lctx.fillStyle=haze;lctx.beginPath();lctx.arc(midX,midY,hazeR,0,Math.PI*2);lctx.fill();
    // Bulb glow is only a tiny halo centered on the physical glass.
    const bloom=lctx.createRadialGradient(hx,hy,0,hx,hy,15);
    bloom.addColorStop(0,`rgba(255,236,194,${.78*nk})`);
    bloom.addColorStop(.23,`rgba(255,218,160,${.31*nk})`);
    bloom.addColorStop(1,'rgba(255,183,115,0)');
    lctx.fillStyle=bloom;lctx.beginPath();lctx.ellipse(hx,hy,10,6,0,0,Math.PI*2);lctx.fill();
    lctx.restore();
  }
  function lightOcclude(b) { // будинок, намальований пізніше за лампу, закриває її світло
    if (!lctx || b._Hm == null) return; const bp = b.poly.map(r => SCR(r.x, r.y)), Hf = MH(b._Hm), hl = hull(bp.concat(bp.map(r => ({ x: r.x, y: r.y - Hf }))));
    lctx.setTransform(CS.DPR * lightScaleX, 0, 0, CS.DPR * lightScaleY, 0, 0); lctx.globalCompositeOperation = 'destination-out'; lctx.globalAlpha = 1; lctx.fillStyle = '#000'; lctx.beginPath(); hl.forEach((q, i) => i ? lctx.lineTo(q.x, q.y) : lctx.moveTo(q.x, q.y)); lctx.closePath(); lctx.fill();
  }
  function flushLampLight() { if (!lightCv) return; ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalCompositeOperation = 'lighter'; ctx.drawImage(lightCv, 0, 0, ctx.canvas.width, ctx.canvas.height); ctx.restore(); }
const nightK = (h) => (h >= 17 || h < 9) ? 1 : h >= 16 ? (h - 16) : h >= 9 && h < 10 ? (10 - h) : 0; // день 10–16, сутінки 16–17, світанок 9–10
  function drawLights() {
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const pool = (x, y, r, col, a) => { const g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, col); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.globalAlpha = a; ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); };
    // вуличні ліхтарі: тепла пляма світла на землі (коло радіусом ~17 м, плаский шар -> еліпс), яскраве ядро під лампою і м’який край
    const lampPool = (x, y) => { const R = 175, g = ctx.createRadialGradient(x, y, 0, x, y, R); g.addColorStop(0, 'rgba(255,200,120,0.9)'); g.addColorStop(0.2, 'rgba(255,170,90,0.5)'); g.addColorStop(0.55, 'rgba(255,140,60,0.18)'); g.addColorStop(1, 'rgba(255,120,40,0)'); ctx.globalAlpha = 0.06 + 0.34 * nightK(CS.s.hour == null ? 10 : CS.s.hour); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, R, 0, 7); ctx.fill(); };
    for (const b of CS.s.map.blds) { const x = b.x + b.w / 2 - CS.cam.x, y = b.y + b.h + 14 - CS.cam.y; if (x > -200 && y > -200 && x < CS.VW + 200 && y < CS.VH + 200) pool(x, y, Math.min(170, b.w * 0.55), b.col, 0.14); }
    { // v80: handheld flashlight: a cone along the facing direction, cut by walls (the same rays as the field of view)
      const p = CS.s.players[LOCAL], FLS = C.FLAGS && C.FLAGS.flashlight && C.FLASH;
      if (FLS && p && p.flash && !p.dead && p.drive == null && CS.mode === 'raid') {
        const face = p.face != null ? p.face : Math.atan2((p.ay || p.y) - p.y, (p.ax || p.x) - p.x), half = FLS.half * Math.PI / 180, R = FLS.range, pts = [{ x: p.x, y: p.y }];
        for (let i = 0; i <= 14; i++) { const a = face - half + 2 * half * i / 14, dx = Math.cos(a), dy = Math.sin(a), t = WL_SIM.API.rayWall(CS.s, p.x, p.y, p.x + dx * R, p.y + dy * R), f = t >= 0 ? Math.min(1, t) : 1; pts.push({ x: p.x + dx * R * f, y: p.y + dy * R * f }); }
        const g = ctx.createRadialGradient(p.x - CS.cam.x, p.y - CS.cam.y, 8, p.x - CS.cam.x, p.y - CS.cam.y, R);
        g.addColorStop(0, 'rgba(255,244,214,0.95)'); g.addColorStop(0.55, 'rgba(255,236,190,0.40)'); g.addColorStop(1, 'rgba(255,230,170,0)');
        ctx.globalAlpha = 0.22 + 0.5 * nightK(CS.s.hour == null ? 10 : CS.s.hour); ctx.fillStyle = g; ctx.beginPath(); pts.forEach((q, i) => i ? ctx.lineTo(q.x - CS.cam.x, q.y - CS.cam.y) : ctx.moveTo(q.x - CS.cam.x, q.y - CS.cam.y)); ctx.closePath(); ctx.fill();
      }
    }
    ctx.restore(); ctx.globalAlpha = 1;
  }
  Object.assign(PART, { drawLights, flushLampLight, lampLight, lightBegin, lightOcclude, nightK });
})();
