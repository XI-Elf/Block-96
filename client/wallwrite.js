// Player wall writing: press G next to the wall of a house to write on it (one writing per house; only where the house has none yet).
// Part of the client split (internal registry window.WL_CLIENT_INTERNAL). Data lives in save.tags and is drawn by modules/graffiti.js
// (window.B96_WALLSIGN); the simulation is not involved.
'use strict';
(function () {
  const PART = (window.WL_CLIENT_INTERNAL = window.WL_CLIENT_INTERNAL || {});
  const CS = (PART.G = PART.G || {});
  const G = () => window.B96_WALLSIGN, { h } = window.WL_DOM;
  const REACH = 40, MAX_TAGS = 300; // 4 m to the wall (world px)
  let box = null, input = null, rowEl = null, note = null, sty = 0, target = null, btns = [];

  const toast = (t, hot) => PART.toast && PART.toast(t, hot);
  // the nearest wall of an eligible house that the camera can see, within reach of the player
  function pickWall(p) {
    const CT = CS.s.map.city, W = G(); let best = null;
    for (const b of CT.buildings) {
      if (!W.eligible(b) || Math.abs(b.c.x - p.x) > 400 || Math.abs(b.c.y - p.y) > 400) continue;
      for (let i = 0; i < 4; i++) {
        const a = b.poly[i], c = b.poly[(i + 1) % 4], dx = c.x - a.x, dy = c.y - a.y, l2 = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2));
        const d = Math.hypot(a.x + dx * t - p.x, a.y + dy * t - p.y);
        if (d < REACH && (!best || d < best.d)) best = { b, i, d, u: t * Math.sqrt(l2), vis: W.faceInfo(b, i).visible };
      }
    }
    return best;
  }
  function build() {
    input = h('input', { type: 'text', maxlength: String(G().CFG.maxChars * G().CFG.maxLines + 6), placeholder: 'Текст (рядки через /)', autocomplete: 'off', spellcheck: 'false' });
    input.style.cssText = 'width:100%;box-sizing:border-box;padding:8px 10px;margin:8px 0;background:#0b1015;color:#e6eef2;border:1px solid #3a4a55;border-radius:4px;font:600 16px system-ui,sans-serif';
    btns = G().PLAYER_STYLES.map((id, k) => {
      const st = G().STY[id], b = h('button', { type: 'button', text: 'Аб' }); b.style.cssText = `padding:2px 10px;font:${st.w} 22px "${st.f}",sans-serif;color:${st.c === '#1a1a1a' || st.c === '#141414' || st.c === '#3a3a3a' ? '#e6eef2' : st.c};background:#4a5560;border:2px solid transparent;border-radius:4px;cursor:pointer`;
      b.onclick = () => { sty = k; paintSel(); input.focus(); }; return b;
    });
    rowEl = h('div', null, ...btns); rowEl.style.cssText = 'display:flex;gap:6px;flex-wrap:wrap';
    note = h('div', { text: '' }); note.style.cssText = 'font-size:12px;color:#8fa1ab;margin-top:6px';
    const ok = h('button', { type: 'button', text: 'Написати (Enter)' }), erase = h('button', { type: 'button', text: 'Стерти' }), no = h('button', { type: 'button', text: 'Скасувати (Esc)' });
    for (const b of [ok, erase, no]) b.style.cssText = 'padding:7px 12px;background:#1b2630;color:#cfd8dc;border:1px solid #3a4a55;border-radius:4px;cursor:pointer;font:600 13px system-ui,sans-serif';
    ok.onclick = apply; no.onclick = close; erase.onclick = () => apply(true);
    const bar = h('div', null, ok, erase, no); bar.style.cssText = 'display:flex;gap:8px;margin-top:10px;flex-wrap:wrap';
    box = h('div', { role: 'dialog', 'aria-label': 'Напис на стіні' }, h('div', { text: 'Напис на стіні' }), input, rowEl, note, bar);
    box.firstChild.style.cssText = 'font:700 15px system-ui,sans-serif;letter-spacing:.06em;text-transform:uppercase;color:#7df9ff';
    box.style.cssText = 'position:fixed;left:50%;bottom:90px;transform:translateX(-50%);z-index:60;width:min(420px,92vw);padding:14px 16px;background:rgba(7,9,12,.94);border:1px solid #3a4a55;border-radius:8px;color:#cfd8dc;box-shadow:0 8px 30px rgba(0,0,0,.6)';
    box.hidden = true;
    box.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); apply(); } else if (e.key === 'Escape') { e.preventDefault(); close(); } });
    box.addEventListener('keypress', (e) => e.stopPropagation()); // keyup is left alone on purpose: it clears a movement key released while typing
    document.body.appendChild(box);
  }
  const paintSel = () => btns.forEach((b, k) => { b.style.borderColor = k === sty ? '#7df9ff' : 'transparent'; });
  function open() {
    const p = CS.s && CS.s.players && CS.s.players[PART.LOCAL], CT = CS.s && CS.s.map && CS.s.map.city;
    if (CS.mode !== 'raid' || !p || p.dead || !CT || p.drive != null) return;
    if (CS.insideId != null && CS.insideId >= 0) { toast('Напис можна нанести лише ззовні будинку'); return; }
    const w = pickWall(p); if (!w) { toast('Підійди впритул до стіни житлового будинку (G)'); return; }
    if (!w.vis && !CS.fpOn) { /* first person: every wall can be seen, so every wall can be written on */ toast('Цю стіну не видно з камери: підійди до південної або східної стіни'); return; }
    if (!G().canTag(w.b, CT.buildings)) { toast('На цьому будинку вже є напис: на будинку лише один'); return; }
    if (!box) build();
    target = { id: w.b.id, face: w.i, u: w.u }; const old = G().tagOf(w.b);
    input.value = old ? old.l.join(' / ') : ''; sty = Math.max(0, G().PLAYER_STYLES.indexOf(old && old.st)); paintSel();
    note.textContent = old ? 'Тут уже є твій напис: новий замінить його.' : 'До 4 рядків, рядки розділяй знаком «/».';
    box.hidden = false; input.focus();
  }
  function close() { if (box) box.hidden = true; target = null; if (PART.refocus) PART.refocus(); }
  function apply(erase) {
    if (!target) return; const save = PART.save, store = (save.tags = save.tags || {}), W = G();
    if (erase === true) { delete store[target.id]; PART.persist(); toast('Напис стерто'); return close(); }
    const lines = W.cleanText(input.value); if (!lines) { note.textContent = 'Напиши хоч кілька літер.'; return; }
    delete store[target.id]; store[target.id] = { st: W.PLAYER_STYLES[sty], l: lines, f: target.face, u: Math.round(target.u) };
    for (const k of Object.keys(store)) { if (Object.keys(store).length <= MAX_TAGS) break; delete store[k]; } // oldest first
    W.setTagStore(store); PART.persist(); toast('Напис нанесено'); close();
  }
  window.addEventListener('keydown', (e) => { if (e.code === 'KeyG' && !e.repeat && !e.ctrlKey && !e.metaKey && !(box && !box.hidden)) { e.preventDefault(); open(); } });
  if (window.B96_WALLSIGN && PART.save) window.B96_WALLSIGN.setTagStore(PART.save.tags = PART.save.tags || {});
  Object.assign(PART, { openWallWrite: open });
})();
