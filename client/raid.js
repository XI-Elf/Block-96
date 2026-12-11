// Raid flow: finish raid, base, preparation, gang picker, launch.
// Part of the game.js split (internal shared registry window.WL_CLIENT_INTERNAL). Load order matters: see index.html.
'use strict';
(function () {
  const PART = (window.WL_CLIENT_INTERNAL = window.WL_CLIENT_INTERNAL || {});
  const CS = (PART.G = PART.G || {});
  const { $, C, LOCAL, S, SV, audioInit, boot, clone, el_, hx, persist, refocus, save, setHtml, tAim, tMove, toast } = PART;

  // ---------- конец рейда и подготовка к следующему ----------
  function finishRaid(success) {
    if (CS.ended) return; CS.ended = true; CS.mouse.down = false; tMove.x = tMove.y = tAim.x = tAim.y = 0;
    const p = CS.s.players[LOCAL], brought = SV.applyRaid(save, p, success, C);
    if (window.WL_TERR && CS.s.terr) save.terr = WL_TERR.snapshot(CS.s); // territory stage 1: gang losses survive death and evacuation
    persist();
    $('resTitle').textContent = success ? 'Эвакуация завершена' : 'Ты погиб';
    $('resTitle').className = success ? 'ok' : '';
    $('deadStats').textContent = `Уровень ${p.level} · убито ${p.kills} · обыскано ${p.looted} · время ${Math.floor(CS.s.t / 60)} мин ${Math.floor(CS.s.t % 60)} с`;
    $('resList').replaceChildren(el_('h3', null, success ? 'Унесено в убежище' : 'Потеряно'), el_('p', null, success ? (brought.join(' · ') || 'ничего') : 'Всё, что было при тебе в рейде. Склад убежища цел, уровень и характеристики остались.'));
    $('restart').textContent = 'В убежище';
    $('dead').hidden = false;
  }
  const stashW = (id) => (C.ITEMS[id] || { w: 0 }).w;
  function autoPick() {
    const pk = { w: [0, 1].filter(i => i < save.stash.weapons.length), items: {} }, take = (id, n) => { const have = save.stash.items[id] || 0; if (have > 0) pk.items[id] = Math.min(have, n); };
    for (const i of pk.w) take(C.WEAPONS[save.stash.weapons[i].id].ammo, 48);
    take('bandage', 2); take('medkit', 1); take('water', 1); take('food', 1);
    save.pick = pk;
  }
  function enterBase() {
    CS.ended = false; $('intro').hidden = true; $('dead').hidden = true; $('inv').hidden = true; $('char').hidden = true; $('prep').hidden = true;
    if (!save.stash.weapons.length) { for (const w of C.META.rescueKit.weapons) save.stash.weapons.push(clone(w)); for (const id in C.META.rescueKit.items) save.stash.items[id] = (save.stash.items[id] || 0) + C.META.rescueKit.items[id]; save.pick = null; }
    if (!save.pick) autoPick();
    save.pick.w = save.pick.w.filter(i => i < save.stash.weapons.length);
    for (const id in save.pick.items) save.pick.items[id] = Math.max(0, Math.min(save.pick.items[id], save.stash.items[id] || 0));
    persist(); boot({ char: clone(save.char), inv: [], weapons: [] }, true); CS.started = true; if (!CS.ac) audioInit();
    toast('Убежище: склад — сундук в доме (E), прокачка — терминал (E), в рейд — калитка на севере', true);
  }
  function renderPrep() {
    const pk = save.pick, d = S.derived({ stats: save.char.stats, skills: save.char.skills });
    let wgt = 0; for (const i of pk.w) wgt += stashW(save.stash.weapons[i].id); for (const id in pk.items) wgt += stashW(id) * pk.items[id];
    const wrows = save.stash.weapons.map((w, i) => { const on = pk.w.includes(i), def = C.WEAPONS[w.id], at = Object.keys(w.att || {}).map(k => C.ITEMS[w.att[k]].name).join(', ');
      return hx`<tr><td class="k-weapon">${def.name}<small>${at || 'без навесного'} · ${C.ITEMS[def.ammo].name}</small></td><td class="num">${C.ITEMS[w.id].w}</td><td class="act"><button data-p="w" data-i="${i}" class="${on ? '' : 'ghost'}">${on ? 'Берёшь' : 'Взять'}</button></td></tr>`; });
    const ids = Object.keys(save.stash.items).filter(id => save.stash.items[id] > 0 && C.META.carryKinds.includes(C.ITEMS[id].kind));
    const irows = ids.map(id => hx`<tr><td class="k-${C.ITEMS[id].kind}">${C.ITEMS[id].name}</td><td class="num">${save.stash.items[id]}</td><td class="act"><button class="ghost" data-p="dec" data-id="${id}">−</button> <span class="num">${pk.items[id] || 0}</span> <button class="ghost" data-p="inc" data-id="${id}">+</button> <button class="ghost" data-p="all" data-id="${id}">все</button></td></tr>`);
    const mats = Object.keys(save.stash.items).filter(id => save.stash.items[id] > 0 && !C.META.carryKinds.includes(C.ITEMS[id].kind)).map(id => `${C.ITEMS[id].name} ${save.stash.items[id]}`).join(' · ');
    setHtml($('prepBody'), hx`<p class="lv">Уровень ${save.char.level} · рейдов ${save.raids.n} · вышел ${save.raids.out} · погиб ${save.raids.died}</p>
      <h3>Оружие со склада <span>до 3 стволов</span></h3><table><tbody>${wrows}</tbody></table>
      <h3>Снаряжение <span>склад · в рейд</span></h3><table><tbody>${irows.length ? irows : hx`<tr><td class="muted">Склад пуст.</td></tr>`}</tbody></table>
      <p class="${wgt > d.carry ? 'warn' : 'muted'}">Вес: ${wgt.toFixed(1)} из ${d.carry} кг${wgt > d.carry ? ': перегруз, бег и движение медленнее' : ''}</p>
      ${mats ? hx`<p class="muted">На базе (для стройки): ${mats}</p>` : ''}`);
  }
  document.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-p]'); if (!b) return; const pk = save.pick, id = b.dataset.id, st = save.stash.items[id] || 0;
    if (b.dataset.p === 'w') { const i = +b.dataset.i, at = pk.w.indexOf(i); if (at >= 0) pk.w.splice(at, 1); else if (pk.w.length < 3) pk.w.push(i); }
    else if (b.dataset.p === 'inc') pk.items[id] = Math.min(st, (pk.items[id] || 0) + (C.ITEMS[id].kind === 'ammo' ? 12 : 1));
    else if (b.dataset.p === 'dec') pk.items[id] = Math.max(0, (pk.items[id] || 0) - (C.ITEMS[id].kind === 'ammo' ? 12 : 1));
    else if (b.dataset.p === 'all') pk.items[id] = st;
    persist(); renderPrep();
  });
  // Перед каждым рейдом — экран выбора банды (район, одежда, оружие, кто враждебен); игра на паузе.
  CS.picking = false;
  function startRaid() {
    if (!window.WL_START || !WL_START.mountGang) { launchRaid(); return; }
    if (!save.pick) autoPick();
    CS.picking = true; CS.mouse.down = false; $('gang').hidden = false;
    if (!gangUI) gangUI = WL_START.mountGang($('gangPick')); else gangUI.refresh();
  }
  let gangUI = null;
  function launchRaid() {
    if (!save.pick) autoPick();
    const pk = save.pick, load = { char: clone(save.char), inv: [], weapons: [] }, kit = window.WL_START && WL_START.gangById ? WL_START.gangById(WL_START.gang()).kit : null;
    if (kit) { for (const w of kit.weapons) load.weapons.push(clone(w)); for (const [id, n] of kit.inv) load.inv.push([id, n]); } // снаряжение банды: выдаётся бесплатно
    pk.w = pk.w.slice(0, Math.max(0, 3 - load.weapons.length)); for (const i of pk.w) load.weapons.push(clone(save.stash.weapons[i]));
    for (const id in pk.items) if (pk.items[id] > 0) { load.inv.push([id, pk.items[id]]); save.stash.items[id] -= pk.items[id]; }
    const took = pk.w.slice(); save.stash.weapons = save.stash.weapons.filter((w, i) => !took.includes(i)); save.pick = null; save.raids.n++; persist();
    boot(load, false, save.node); CS.started = true; CS.ended = false; $('prep').hidden = true; $('gang').hidden = true; CS.picking = false; if (!CS.ac) audioInit(); refocus();
  }
  document.addEventListener('click', (e) => { if (e.target && e.target.id === 'gangGo') launchRaid(); if (e.target && e.target.id === 'gangBack') { $('gang').hidden = true; CS.picking = false; const q = CS.s && CS.s.players[LOCAL]; if (q && CS.s.mode === 'base') { q.y += 60; q.extract = 0; } refocus(); } });
  // старт: интро-текст, выбор района, торговец
  if (window.WL_START) { WL_START.applyIntro(); }
  if (window.WL_SHOP) WL_SHOP.mount({ save: () => save, persist, toast, C, onClose: refocus });
  $('restart').addEventListener('click', enterBase);
  $('start').addEventListener('click', enterBase);
  $('go').addEventListener('click', () => { $('prep').hidden = true; refocus(); });
  Object.assign(PART, { autoPick, enterBase, finishRaid, renderPrep, startRaid });
})();
