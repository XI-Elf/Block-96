// Block-96 — клиент: ввод → команды, рендер состояния, HUD. Сим не трогает напрямую,
// кроме чтения s и передачи команд в WL_SIM.step (в сети тут будет отправка на сервер).
'use strict';
(function () {
  const PART = (window.WL_CLIENT_INTERNAL = window.WL_CLIENT_INTERNAL || {});
  const CS = (PART.G = PART.G || {});
  const { C, LOCAL, QS, S, SCR, TICK, boot, clone, consumeEvents, enterBase, hud, keys, persist, readCmd, render, save, sfx, startRaid, toast, tryUse } = PART;

  // v84: footsteps by surface and reverb by room size (client only). Surface: wood in houses, concrete in panel and civic buildings, metal in industrial halls and garages, snow outside.
  let stepAcc = 0, stepX = null, stepY = null;
  function roomVolume(b) { if (b._vol == null) { let a = 0; for (let i = 0, j = b.inner.length - 1; i < b.inner.length; j = i++) a += (b.inner[j].x + b.inner[i].x) * (b.inner[j].y - b.inner[i].y); b._vol = Math.abs(a / 2) / (C.PX_PER_M * C.PX_PER_M) * Math.min(b.h || 2.8, b.kind === 'industrial' || b.kind === 'warehouse' ? 6 : 2.8); } return b._vol; }
  function stepSounds(dt) {
    if (!window.WL_AUDIO || !CS.ac || CS.mode !== 'raid' || !CS.started) return;
    const p = CS.s.players[LOCAL]; if (!p || p.dead) return;
    const ib = CS.insideId >= 0 && CS.ents ? CS.ents.find(x => x.id === CS.insideId) : null;
    WL_AUDIO.setRoom(ib ? roomVolume(ib) : 0);
    if (stepX == null) { stepX = p.x; stepY = p.y; }
    const d = Math.hypot(p.x - stepX, p.y - stepY); stepX = p.x; stepY = p.y;
    if (p.drive != null || d > 40) { stepAcc = 0; return; }
    stepAcc += d; const stride = p.sprinting ? 62 : 44;
    if (stepAcc >= stride) { stepAcc -= stride; const k = ib ? ib.kind : null; WL_AUDIO.step(k === 'house' ? 'wood' : (k === 'panel' || k === 'civic') ? 'concrete' : (k === 'industrial' || k === 'warehouse' || k === 'garage_row') ? 'metal' : 'snow', p.sprinting ? 0.9 : 0.55); }
  }
  // ---------- цикл ----------
  let last = performance.now(), acc = 0;
  // ?fps=1: frame statistics on screen (textContent only), for measuring on a real device. frameMs = time between frames, jsMs = our own work per frame.
  const FPSM = QS.fps ? { el: null, fr: [], js: [], at: 0 } : null;
  function fpsTick(frameMs, jsMs, now) {
    const m = FPSM; m.fr.push(frameMs); m.js.push(jsMs); if (m.fr.length > 300) { m.fr.shift(); m.js.shift(); }
    if (now - m.at < 500) return; m.at = now;
    if (!m.el) { m.el = document.createElement('div'); m.el.style.cssText = 'position:fixed;left:6px;bottom:6px;z-index:99;font:11px monospace;color:#9f9;background:rgba(0,0,0,.6);padding:3px 6px;white-space:pre;pointer-events:none'; document.body.appendChild(m.el); }
    const q = (a, f) => { const t = [...a].sort((x, y) => x - y); return t[Math.min(t.length - 1, Math.ceil(f * t.length) - 1)]; }, f1 = (x) => x.toFixed(1);
    m.el.textContent = 'FPS ' + f1(1000 / q(m.fr, 0.5)) + '  frame P50/P95/P99 ' + f1(q(m.fr, 0.5)) + '/' + f1(q(m.fr, 0.95)) + '/' + f1(q(m.fr, 0.99)) + ' ms\nJS P50/P95 ' + f1(q(m.js, 0.5)) + '/' + f1(q(m.js, 0.95)) + ' ms  (target 70 FPS = 14.3 ms)';
  }
  function frame(now) {
    const t0 = FPSM ? performance.now() : 0, frameMs = now - last;
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    if (CS.started && !CS.ended && !CS.picking) {
      acc += dt;
      if (CS.mode === 'raid' && window.WL_HOUSES_SIM && WL_HOUSES_SIM.pryTick) { const pp = CS.s.players[LOCAL], pr = WL_HOUSES_SIM.pryTick(CS.s, pp, dt, keys.has('KeyE') && !pp.search); if (pr && pr.done) { toast(pr.text, true); sfx(520, 0.25, 0.14); } }
      let cmd = readCmd(), n = 0;
      while (acc >= TICK && n < 6) {
        const had = CS.actions.length; S.step(CS.s, { [LOCAL]: cmd }, CS.actions.splice(0), TICK);
        if (had && CS.mode === 'base') { const q = CS.s.players[LOCAL]; save.char = { level: q.level, xp: q.xp, stats: clone(q.stats), skills: clone(q.skills), statPts: q.statPts, skillPts: q.skillPts }; persist(); }
        cmd = Object.assign({}, cmd, { reload: false, ability: false, slot: null, melee: false });
        acc -= TICK; n++;
      }
      if (n === 6) acc = 0;
      consumeEvents();
      hud(dt);
    }
    if (window.WL_MAP) WL_MAP.tick(CS.s, CS.s.players[LOCAL], CS.started && !CS.ended && !CS.picking);
    stepSounds(dt);
    render(dt);
    if (FPSM) fpsTick(frameMs, performance.now() - t0, now);
    requestAnimationFrame(frame);
  }
  boot(null, true); // фон заставки
  window.WL_DEBUG = { startRaid, enterBase, get s() { return CS.s; }, SCR, tryUse, get cam() { return CS.cam; } };
  requestAnimationFrame(frame);
})();
