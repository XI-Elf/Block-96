// Input: keyboard, mouse, touch, command reading, aiming.
// Part of the game.js split (internal shared registry window.WL_CLIENT_INTERNAL). Load order matters: see index.html.
'use strict';
(function () {
  const PART = (window.WL_CLIENT_INTERNAL = window.WL_CLIENT_INTERNAL || {});
  const CS = (PART.G = PART.G || {});
  const { $, C, LOCAL, S, cv } = PART;
  const audioInit = (...a) => PART.audioInit(...a); // defined in a later module
  const baseInteract = (...a) => PART.baseInteract(...a); // defined in a later module
  const cycleNode = (...a) => PART.cycleNode(...a); // defined in a later module
  const refocus = (...a) => PART.refocus(...a); // defined in a later module
  const screenToWorld = (...a) => PART.screenToWorld(...a); // defined in a later module
  const toast = (...a) => PART.toast(...a); // defined in a later module
  const togglePanel = (...a) => PART.togglePanel(...a); // defined in a later module
  const tryUse = (...a) => PART.tryUse(...a); // defined in a later module

  // ---------- введення ----------
  const keys = new Set(); const edge = { reload: false, ability: false, slot: null, melee: false };
  CS.mouse = { x: CS.W / 2, y: CS.H / 2, down: false, look: false }, CS.actions = [], CS.lookK = 0;
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Tab') e.preventDefault();
    if (e.repeat) { keys.add(e.code); return; }
    keys.add(e.code);
    if (!CS.started) return;
    if (e.code === 'KeyR') edge.reload = true;
    if (e.code === 'KeyQ') edge.ability = true;
    if (e.code === 'KeyV') edge.melee = true;
    if (e.code === 'Digit4') quickUse();
    if (e.code === 'Digit1') edge.slot = 0; if (e.code === 'Digit2') edge.slot = 1; if (e.code === 'Digit3') edge.slot = 2;
    if (e.code === 'Tab' || e.code === 'KeyI') togglePanel('inv');
    if (e.code === 'KeyC') togglePanel('char');
    if (e.code === 'KeyH') $('help').hidden = !$('help').hidden;
    if (e.code === 'KeyE') { baseInteract(); tryUse(); }
    if (e.code === 'KeyF' && CS.mode === 'raid') CS.actions.push({ pid: LOCAL, type: 'veh' });
    if (e.code === 'KeyN' && CS.mode === 'base') cycleNode();
    if (e.code === 'Escape') { $('prep').hidden = true; refocus(); }
    if (e.code === 'KeyP') CS.debugNav = !CS.debugNav;
    if (e.code === 'KeyM' && e.shiftKey) { CS.muted = !CS.muted; if (window.WL_AUDIO) WL_AUDIO.setMuted(CS.muted); toast(CS.muted ? 'Звук вимкнено' : 'Звук увімкнено'); }
    if (e.code === 'Escape') { $('inv').hidden = true; $('char').hidden = true; refocus(); }
  });
  // хотбар: перемикання за натисканням (pointerdown, поки елемент не перемальовано), коліщатко миші гортає слоти
  function quickUse() { if (!CS.started) return; const p = CS.s.players[LOCAL], i = p.inv.findIndex(it => C.ITEMS[it.id].kind === 'heal'); if (i >= 0) CS.actions.push({ pid: LOCAL, type: 'use', idx: i }); else toast('Немає аптечок і бинтів'); }
  $('slots').addEventListener('pointerdown', (e) => { const sl = e.target.closest('.slot[data-slot]'); if (sl && CS.started && CS.mode === 'raid') { e.preventDefault(); +sl.dataset.slot === 3 ? quickUse() : (edge.slot = +sl.dataset.slot); } });
  window.addEventListener('wheel', (e) => { if (!CS.started || CS.mode !== 'raid' || !$('inv').hidden || !$('char').hidden) return; const p = CS.s.players[LOCAL], n = p.weapons.length; if (n < 2) return; edge.slot = (p.cur + (e.deltaY > 0 ? 1 : n - 1)) % n; }, { passive: true });
  window.addEventListener('keyup', (e) => keys.delete(e.code));
  window.addEventListener('blur', () => { keys.clear(); CS.mouse.down = false; });
  window.addEventListener('mousemove', (e) => { CS.mouse.x = e.clientX; CS.mouse.y = e.clientY; });
  cv.addEventListener('mousedown', () => refocus());
  cv.addEventListener('mousedown', (e) => { if (e.button === 0 && !(CS.fpOn && CS.started && document.pointerLockElement !== cv)) CS.mouse.down = true; // first-person: the first click only captures the mouse
    if (e.button === 2) CS.mouse.look = true; });
  cv.addEventListener('contextmenu', (e) => e.preventDefault());
  window.addEventListener('mouseup', (e) => { if (e.button === 0) CS.mouse.down = false; if (e.button === 2) CS.mouse.look = false; });
  window.addEventListener('blur', () => { CS.mouse.look = false; });

  // сенсорне керування: лівий стік — рух (до упору — біг), правий — приціл і вогонь, кнопка обшуку
  const tMove = { x: 0, y: 0, id: null }, tAim = { x: 0, y: 0, id: null, ang: 0 }; let searchTouch = false;
  function enableTouch() { if (CS.touchMode) return; CS.touchMode = true; document.documentElement.classList.add('touch'); $('touch').hidden = false; }
  if (window.matchMedia && matchMedia('(pointer: coarse)').matches) enableTouch();
  window.addEventListener('touchstart', enableTouch, { passive: true, once: true });
  function setupStick(id, st) {
    const el = $(id), knob = el.querySelector('i');
    const pos = (e) => { const r = el.getBoundingClientRect(), lim = r.width * 0.32, x = e.clientX - r.x - r.width / 2, y = e.clientY - r.y - r.height / 2, d = Math.max(lim, Math.hypot(x, y)); st.x = x / d; st.y = y / d; knob.style.transform = `translate(${st.x * lim}px,${st.y * lim}px)`; };
    el.addEventListener('pointerdown', (e) => { if (st.id !== null) return; e.preventDefault(); st.id = e.pointerId; try { el.setPointerCapture(e.pointerId); } catch (_) {} pos(e); if (!CS.ac) audioInit(); });
    el.addEventListener('pointermove', (e) => { if (st.id === e.pointerId) pos(e); });
    const end = (e) => { if (st.id !== e.pointerId) return; st.id = null; st.x = 0; st.y = 0; knob.style.transform = ''; };
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(t, end);
  }
  setupStick('stickL', tMove); setupStick('stickR', tAim);
  $('tReload').onclick = () => { edge.reload = true; }; $('tMelee').onclick = () => { edge.melee = true; }; $('tBoost').onclick = () => { edge.ability = true; };
  $('tSearch').addEventListener('pointerdown', (e) => { e.preventDefault(); if (!CS.ac) audioInit(); baseInteract(); tryUse(); try { $("tSearch").setPointerCapture(e.pointerId); } catch (_) {} searchTouch = true; });
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) $('tSearch').addEventListener(t, () => { searchTouch = false; });
  document.querySelectorAll('[data-panel]').forEach(b => { b.onclick = () => togglePanel(b.dataset.panel); });
  // точка прицілу у світових координатах і на екрані; один вигляд, без кольорів дальності
  function aimWorld(p) {
    if (CS.fpOn) { const ws = S.weaponStats(p), D = Math.max(200, (ws ? ws.eff : 300)); return { x: p.x + Math.cos(CS.fpYaw) * D, y: p.y + Math.sin(CS.fpYaw) * D }; } // first person: aim where the eyes look
    if (CS.touchMode) { const ws = S.weaponStats(p), D = (ws ? ws.eff : 300) * 0.72; return { x: p.x + Math.cos(tAim.ang) * D, y: p.y + Math.sin(tAim.ang) * D }; }
    return screenToWorld(CS.mouse.x, CS.mouse.y);
  }
  function readCmd() {
    const k = (a, b) => keys.has(a) || keys.has(b), p = CS.s.players[LOCAL];
    const tm = Math.hypot(tMove.x, tMove.y), ta = Math.hypot(tAim.x, tAim.y);
    if (ta > 0.13) tAim.ang = Math.atan2(tAim.y, tAim.x);
    const A = aimWorld(p);
    const sxk = (k('KeyD', 'ArrowRight') ? 1 : 0) - (k('KeyA', 'ArrowLeft') ? 1 : 0) + tMove.x, syk = (k('KeyS', 'ArrowDown') ? 1 : 0) - (k('KeyW', 'ArrowUp') ? 1 : 0) + tMove.y;
    const cmd = {
      // екранні осі (праворуч / вниз по екрану) -> світові через обернену ізометрію: праворуч = (+x,-y), вниз = (+x,+y)
      mx: (sxk + syk) * Math.SQRT1_2, my: (syk - sxk) * Math.SQRT1_2,
      thr: Math.max(-1, Math.min(1, -syk)), str: Math.max(-1, Math.min(1, sxk)), // у машині: W/S газ-гальмо, A/D кермо відносно носа
      ax: A.x, ay: A.y,
      fire: CS.mouse.down || ta > (CS.fpOn ? 0.85 : 0.23), /* first person: the right stick turns the head, pushed to the edge it fires */ interact: keys.has('KeyE') || searchTouch,
      sprint: k('ShiftLeft', 'ShiftRight') || tm > 0.95,
      reload: edge.reload, ability: edge.ability, slot: edge.slot, melee: edge.melee,
    };
    if (CS.fpOn) { const a = CS.fpYaw, fx = Math.cos(a), fy = Math.sin(a), f = -syk, r = sxk; cmd.mx = fx * f - fy * r; cmd.my = fy * f + fx * r; } // first person: W forward, A/D strafe relative to the view
    edge.reload = edge.ability = edge.melee = false; edge.slot = null;
    return cmd;
  }
  Object.assign(PART, { aimWorld, keys, readCmd, tAim, tMove });
})();
