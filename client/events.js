// Sound effects hookup, building hits, use action, sim event consumption.
// Part of the game.js split (internal shared registry window.WL_CLIENT_INTERNAL). Load order matters: see index.html.
'use strict';
(function () {
  const PART = (window.WL_CLIENT_INTERNAL = window.WL_CLIENT_INTERNAL || {});
  const CS = (PART.G = PART.G || {});
  const { LOCAL, persist, save } = PART;
  const finishRaid = (...a) => PART.finishRaid(...a); // defined in a later module
  const hookEnv = (...a) => PART.hookEnv(...a); // defined in a later module
  const ptIn = (...a) => PART.ptIn(...a); // defined in a later module
  const showFound = (...a) => PART.showFound(...a); // defined in a later module
  const startRaid = (...a) => PART.startRaid(...a); // defined in a later module
  const toast = (...a) => PART.toast(...a); // defined in a later module
  const winGeo = (...a) => PART.winGeo(...a); // defined in a later module

  // ---------- звук ----------
  CS.ac = null, CS.muted = false, CS.noiseBuf = null;
  function audioInit() {
    try { CS.ac = new (window.AudioContext || window.webkitAudioContext)(); const n = CS.ac.sampleRate * 0.4; CS.noiseBuf = CS.ac.createBuffer(1, n, CS.ac.sampleRate); const d = CS.noiseBuf.getChannelData(0); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 2); if (window.WL_AUDIO) WL_AUDIO.init(CS.ac); } catch (e) { CS.ac = null; }
  }
  function sfx(freq, vol, dur) {
    if (!CS.ac || CS.muted || vol < 0.01) return;
    const src = CS.ac.createBufferSource(); src.buffer = CS.noiseBuf;
    const f = CS.ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 0.8;
    const g = CS.ac.createGain(); g.gain.setValueAtTime(vol, CS.ac.currentTime); g.gain.exponentialRampToValueAtTime(0.001, CS.ac.currentTime + dur);
    src.connect(f); f.connect(g); if (window.WL_AUDIO) WL_AUDIO.out(g); else g.connect(CS.ac.destination); src.start(); src.stop(CS.ac.currentTime + dur);
  }

  // ---------- події сима → ефекти ----------
  // влучання кулі в будівлю: слід на стіні, можливо розбите вікно
  function markBuildingHit(x, y) {
    const CT = CS.s.map.city; if (!CT) return;
    if (window.WL_HOUSES && WL_HOUSES.onHit && WL_HOUSES.onHit(x, y, Object.assign(hookEnv(), { fx: CS.fx, sfx }))) return;
    let best = null, bd = 14;
    for (const b of CT.buildings) {
      if (x < b.minX - 14 || x > b.maxX + 14 || y < b.minY - 14 || y > b.maxY + 14) continue;
      for (let i = 0; i < 4; i++) { const a = b.poly[i], c = b.poly[(i + 1) % 4], ex = c.x - a.x, ey = c.y - a.y, L2 = ex * ex + ey * ey, t = Math.max(0, Math.min(1, ((x - a.x) * ex + (y - a.y) * ey) / L2)), d = Math.hypot(x - (a.x + ex * t), y - (a.y + ey * t)); if (d < bd) { bd = d; best = { b, i, u: t * Math.sqrt(L2), wl: Math.sqrt(L2) }; } }
    }
    if (!best) return; const { b, i, u, wl } = best, h = 0.9 + Math.random() * 1.9; b.decals = b.decals || []; b.brk = b.brk || {};
    if ((b.kind === 'house' || b.kind === 'panel') && wl > 20) {
      const gm = winGeo(b, wl), fi = Math.floor(h / PART.FLH), k = Math.floor((u - gm.off) / gm.bay), y0 = fi * PART.FLH + 0.84;
      if (k >= 0 && k < gm.nb && u - gm.off - k * gm.bay < gm.ww && h > y0 && h < y0 + 1.26 && !(fi === 0 && i === b.door && Math.abs(gm.off + k * gm.bay + gm.ww / 2 - wl / 2) < 14)) { const key = i + ':' + fi + ':' + k; if (!b.brk[key]) { b.brk[key] = 1; sfx(3200, 0.22, 0.12); for (let j = 0; j < 4; j++) CS.fx.push({ k: 'chip', x, y, vx: (Math.random() - 0.5) * 120, vy: (Math.random() - 0.5) * 120, life: 0.5, max: 0.5 }); return; } }
    }
    b.decals.push({ i, u, h }); if (b.decals.length > 30) b.decals.shift();
  }
  // E (натискання): двері / вікно; утримання E, як і раніше, обшукує контейнери
  function tryUse() {
    const p = CS.s.players[LOCAL], CT = CS.s.map.city; if (!p || p.dead || !CT || !CS.ents || p.drive != null) return false;
    if (window.WL_HOUSES && WL_HOUSES.use && WL_HOUSES.use(p, Object.assign(hookEnv(), { toast, sfx, ptIn, insideId: CS.insideId }))) return true;
    for (const c of CS.s.containers) if (!c.searched && (c.inb == null || c.inb === CS.insideId) && Math.hypot(c.x - p.x, c.y - p.y) < 20) return false;
    let best = null, bd = 34;
    for (const b of CT.buildings) {
      if (!b.doorCells || Math.abs(b.c.x - p.x) > 600 || Math.abs(b.c.y - p.y) > 600) continue;
      const a = b.poly[b.door], c2 = b.poly[(b.door + 1) % 4], mx = (a.x + c2.x) / 2, my = (a.y + c2.y) / 2, d = Math.hypot(mx - p.x, my - p.y);
      if (d < bd) { bd = d; best = b; }
    }
    if (best) { if (best.locked) { toast('Замкнено. Через вікно: розбий скло пострілом і залізь (E)'); sfx(300, 0.2, 0.1); return true; } WL_SIM.API.setDoorCells(best, !best.doorOpen); sfx(best.doorOpen ? 520 : 380, 0.2, 0.12); toast(best.doorOpen ? 'Двері відчинено' : 'Двері зачинено'); return true; }
    // вікно: тільки розбите, на першому поверсі житлового будинку
    let win = null, wd = 26;
    for (const b of CT.buildings) {
      if (!b.brk || !b.inner || Math.abs(b.c.x - p.x) > 400 || Math.abs(b.c.y - p.y) > 400) continue;
      for (const key in b.brk) { const [i, fi, k] = key.split(':').map(Number); if (fi !== 0) continue; const a = b.poly[i], c2 = b.poly[(i + 1) % 4], wl = Math.hypot(c2.x - a.x, c2.y - a.y), gm = winGeo(b, wl), u = gm.off + k * gm.bay + gm.ww / 2, t = u / wl, wx = a.x + (c2.x - a.x) * t, wy = a.y + (c2.y - a.y) * t, d = Math.hypot(wx - p.x, wy - p.y); if (d < wd) { wd = d; win = { b, wx, wy }; } }
    }
    if (win) { const inside = ptIn(p.x, p.y, win.b.inner), nx = win.b.c.x - win.wx, ny = win.b.c.y - win.wy, nl = Math.hypot(nx, ny) || 1, sg = inside ? -1 : 1; p.x = win.wx + sg * nx / nl * 16; p.y = win.wy + sg * ny / nl * 16; p.vx = p.vy = 0; sfx(260, 0.2, 0.15); toast(inside ? 'Виліз через вікно' : 'Заліз через вікно'); return true; }
    return false;
  }
  function consumeEvents() {
    const p = CS.s.players[LOCAL];
    const feelApi = { p, sfx, shake: (n) => { CS.shake = Math.max(CS.shake, n); }, local: LOCAL };
    for (const ev of CS.s.events) {
      if (window.WL_FEEL) WL_FEEL.onEvent(ev, feelApi);
      const vol = (x, y) => Math.max(0, 1 - Math.hypot(x - p.x, y - p.y) / 1400);
      if (ev.t === 'noise' && ev.kind === 'door' && window.WL_AUDIO && CS.ac) WL_AUDIO.door('kick', Math.max(0, 1 - Math.hypot(ev.x - p.x, ev.y - p.y) / 900));
      if (ev.t === 'shot') {
        const role = ev.by === 'players' ? '#22f2ff' : '#ff2bd6', mx = ev.x + Math.cos(ev.a) * 20, my = ev.y + Math.sin(ev.a) * 20;
        CS.fx.push({ k: 'flash', x: mx, y: my, a: ev.a, color: role, life: 0.07, max: 0.07 });
        CS.fx.push({ k: 'light', x: mx, y: my, color: role, life: 0.09, max: 0.09 });
        for (let i = 0; i < 3; i++) CS.fx.push({ k: 'smoke', x: mx, y: my, vx: Math.cos(ev.a) * 30 + (Math.random() - 0.5) * 30, vy: Math.sin(ev.a) * 30 + (Math.random() - 0.5) * 30, r: 3, grow: 14, a0: 0.22, life: 0.7, max: 0.7 });
        const sa = ev.a + Math.PI / 2 + (Math.random() - 0.5) * 0.6;
        CS.fx.push({ k: 'casing', x: ev.x, y: ev.y, vx: Math.cos(sa) * (60 + Math.random() * 50), vy: Math.sin(sa) * (60 + Math.random() * 50), life: 0.5, max: 0.5 });
        if (ev.owner === LOCAL) { const kk = (ev.kick || 2) * 1.6; PART.kick.x -= Math.cos(ev.a) * kk; PART.kick.y -= Math.sin(ev.a) * kk; }
        if (ev.by !== 'players' && !p.dead) { const vis = window.WL_VISION ? WL_VISION.playerSees(CS.s, p, { x: ev.x, y: ev.y, r: 0 }) : true; if (!vis && Math.hypot(ev.x - p.x, ev.y - p.y) < 1100) PART.dirMarks.push({ x: ev.x, y: ev.y, t: 0.8, max: 0.8, hit: false }); } // постріл з-поза конуса огляду: показуємо напрямок
        if (window.WL_AUDIO && CS.ac) {
          const local = ev.owner === LOCAL;
          const dx = ev.x - p.x, dy = ev.y - p.y;
          const stereo = local ? 0 : WL_AUDIO.direction(dx,dy,CS.fpOn ? CS.fpYaw : 0);
          WL_AUDIO.shot(ev.sound,(local ? 0.4 : 0.27)*vol(ev.x,ev.y),stereo,ev.quiet);
        } else sfx(ev.sound, (ev.owner === LOCAL ? 0.35 : 0.25) * vol(ev.x, ev.y) * (ev.quiet ? 0.3 : 1), ev.quiet ? 0.1 : 0.18);
        if (ev.owner === LOCAL) CS.shake = Math.max(CS.shake, ev.kick || 2);
      } else if (ev.t === 'spark') {
        markBuildingHit(ev.x, ev.y);
        for (let i = 0; i < 2; i++) CS.fx.push({ k: 'smoke', x: ev.x, y: ev.y, vx: (Math.random() - 0.5) * 40, vy: (Math.random() - 0.5) * 40 - 10, r: 4, grow: 16, a0: 0.28, life: 0.8, max: 0.8 });
        for (let i = 0; i < 3; i++) CS.fx.push({ k: 'chip', x: ev.x, y: ev.y, vx: (Math.random() - 0.5) * 200, vy: (Math.random() - 0.5) * 200, life: 0.4, max: 0.4 });
        for (let i = 0; i < 5; i++) CS.fx.push({ k: 'spark', x: ev.x, y: ev.y, vx: (Math.random() - 0.5) * 220, vy: (Math.random() - 0.5) * 220, color: ev.color, life: 0.25, max: 0.25 }); }
      else if (ev.t === 'hit') {
        for (let k = 0; k < 4; k++) PART.decals.push({ x: ev.x + (Math.random() - 0.5) * 22, y: ev.y + (Math.random() - 0.5) * 22, r: 1.5 + Math.random() * (k ? 3 : 6), rot: Math.random() * 3, col: ev.player ? '#7a1a22' : '#6d1217', a: 0.55 + Math.random() * 0.25 }); while (PART.decals.length > 320) PART.decals.shift(); // кров: червоні бризки
        CS.floaters.push({ x: ev.x, y: ev.y - 20, text: '-' + ev.amount, color: ev.player ? '#ff4d4d' : '#ffffff', life: 0.8 });
        for (let i = 0; i < 6; i++) CS.fx.push({ k: 'spark', x: ev.x, y: ev.y, vx: (Math.random() - 0.5) * 160, vy: (Math.random() - 0.5) * 160, color: ev.player ? '#ff3b3b' : '#ff2bd6', life: 0.3, max: 0.3 });
        if (ev.player) { CS.hurt = 0.35; sfx(200, 0.3, 0.15); if (ev.sx != null) PART.dirMarks.push({ x: ev.sx, y: ev.sy, t: 1.3, max: 1.3, hit: true }); else if (ev.why === 'env') CS.floaters.push({ x: ev.x, y: ev.y - 36, text: 'вибух/вогонь', color: '#ffb23d', life: 1.0 }); }
      } else if (ev.t === 'kill') {
        for (let k = 0; k < 9; k++) { const a = Math.random() * 6.3, d = Math.random() * 18; PART.decals.push({ x: ev.x + Math.cos(a) * d, y: ev.y + Math.sin(a) * d, r: 2 + Math.random() * (k < 2 ? 9 : 4), rot: Math.random() * 3, col: '#5e0f14', a: 0.6 }); } while (PART.decals.length > 320) PART.decals.shift(); // калюжа й бризки під убитим
        CS.fx.push({ k: 'ring', x: ev.x, y: ev.y, life: 0.4, max: 0.4, color: '#ff2bd6' });
        for (let i = 0; i < 6; i++) CS.fx.push({ k: 'smoke', x: ev.x, y: ev.y, vx: (Math.random() - 0.5) * 70, vy: (Math.random() - 0.5) * 70, r: 6, grow: 22, a0: 0.3, life: 1.0, max: 1.0 });
      }
      else if (ev.t === 'drop') { CS.fx.push({ k: 'smoke', x: ev.x, y: ev.y, vx: 0, vy: -8, r: 3, grow: 8, a0: 0.18, life: 0.5, max: 0.5 }); }
      else if (ev.t === 'boom') { CS.shake = Math.max(CS.shake, 14); sfx(70, 0.5, 0.6); CS.fx.push({ k: 'boom', x: ev.x, y: ev.y, r: ev.r, life: 0.7, max: 0.7 }); CS.fx.push({ k: 'light', x: ev.x, y: ev.y, color: 'rgba(255,170,70,0.9)', life: 0.5, max: 0.5 }); for (let i = 0; i < 16; i++) CS.fx.push({ k: 'spark', x: ev.x, y: ev.y, vx: (Math.random() - 0.5) * 420, vy: (Math.random() - 0.5) * 420, color: i % 2 ? '#ffb23d' : '#ff6b2b', life: 0.6, max: 0.6 }); for (let i = 0; i < 10; i++) CS.fx.push({ k: 'smoke', x: ev.x, y: ev.y, vx: (Math.random() - 0.5) * 70, vy: (Math.random() - 0.5) * 70 - 20, r: 8, grow: 30, a0: 0.5, life: 2.2, max: 2.2 }); for (let k = 0; k < 6; k++) PART.decals.push({ x: ev.x + (Math.random() - 0.5) * 60, y: ev.y + (Math.random() - 0.5) * 40, r: 8 + Math.random() * 14, rot: Math.random() * 3, col: '#0c0c0c', a: 0.5 }); }
      else if (ev.t === 'crash') { CS.shake = Math.max(CS.shake, Math.min(10, ev.v / 12)); sfx(110, 0.3, 0.2); }
      else if (ev.t === 'unlock') { sfx(900, 0.15, 0.15); }
      else if (ev.t === 'carhit') { sfx(520, 0.12, 0.05); }
      else if (ev.t === 'melee') { CS.fx.push({ k: 'arc', x: ev.x, y: ev.y, a: ev.a, life: 0.15, max: 0.15 }); sfx(160, 0.25, 0.1); }
      else if (ev.t === 'bite') { sfx(140, 0.3, 0.12); }
      else if (ev.pid === LOCAL) {
        if (ev.t === 'toast') toast(ev.text, ev.hot);
        if (ev.t === 'msg') toast(ev.text);
        if (ev.t === 'found') showFound(ev);
        if (ev.t === 'level') { toast(`Рівень ${ev.level}! +1 очко характеристик, +1 очко навичок (C)`, true); sfx(1400, 0.2, 0.4); }
        if (ev.t === 'ability') { toast('Адреналін: швидший біг і перезаряджання', true); sfx(1800, 0.15, 0.3); }
        if (ev.t === 'empty') { toast('Немає набоїв до цієї зброї'); }
        if (ev.t === 'death') finishRaid(false);
        if (ev.t === 'extract') finishRaid(true);
        if (ev.t === 'key') sfx(1500, 0.18, 0.35);
        if (ev.t === 'depart') startRaid();
        if (ev.t === 'node') { save.nodes[ev.id] = true; persist(); toast(`Вхід у метро відкрито: ${ev.name}. Тепер звідси можна виходити в рейд і аварійно евакуюватися`, true); sfx(1500, 0.18, 0.35); }
      }
    }
    CS.s.events.length = 0;
  }
  Object.assign(PART, { audioInit, consumeEvents, sfx, tryUse });
})();
