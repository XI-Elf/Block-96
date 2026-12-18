// HUD, panels, interaction prompts, toast and found-item messages.
// Part of the game.js split (internal shared registry window.WL_CLIENT_INTERNAL). Load order matters: see index.html.
'use strict';
(function () {
  const PART = (window.WL_CLIENT_INTERNAL = window.WL_CLIENT_INTERNAL || {});
  const CS = (PART.G = PART.G || {});
  const { $, C, LOCAL, S, cv, el_, hx, persist, save, setHtml } = PART;
  const autoPick = (...a) => PART.autoPick(...a); // defined in a later module
  const renderPrep = (...a) => PART.renderPrep(...a); // defined in a later module

  // ---------- HUD ----------
  const bar = (id, v, max) => { const el = $(id); el.style.width = Math.max(0, Math.min(100, v / max * 100)) + '%'; };
  CS.wHud = 0, CS.hudOwned = false, CS.hudT = 0, CS.lastPanel = '', CS.lastSlots = '';
  function hud(dt) {
    if (window.WL_HUD && WL_HUD.update) { CS.wHud -= dt; if (CS.wHud <= 0) { CS.wHud = 0.08; CS.hudOwned = WL_HUD.update(CS.s, CS.s.players[LOCAL], { $, S, C, mode: CS.mode, save }) !== false; } if (CS.hudOwned) return; } // hud.js replaces the built-in HUD only if it returns something other than false
    CS.hudT -= dt; if (CS.hudT > 0) return; CS.hudT = 0.08;
    const p = CS.s.players[LOCAL], d = S.derived(p), ws = S.weaponStats(p);
    bar('hpF', p.hp, d.maxHp); $('hpT').textContent = `${Math.ceil(p.hp)} / ${d.maxHp}`;
    bar('stF', p.stam, d.stamMax); $('stT').textContent = Math.round(p.stam) + (p.tired ? ' !' : '');
    const hasKey = S.invCount(p, C.EXTRACTION.keyItem) > 0, G = CS.s.map.gate, gd = Math.round(Math.hypot(G.x - p.x, G.y - p.y) / C.PX_PER_M);
    $('goal').textContent = CS.s.mode === 'base' ? (Math.hypot(G.x - p.x, G.y - p.y) < G.r ? 'ВИХІД У РЕЙД: ТРИМАЙ E' : 'ДО ХВІРТКИ · ' + gd + ' м · ТРИМАЙ E ДЛЯ ВИХОДУ В РЕЙД') : nearNode(p) ? nodeText(p, nearNode(p)) : hasKey ? (gd < G.r / C.PX_PER_M ? 'НА БЛОКПОСТУ: ТРИМАЙ E' : `ДО БЛОКПОСТА · ${gd} м`) : 'ЗНАЙДИ ПЕРЕПУСТКУ НА БЛОКПОСТ';
    const zone = CS.s.map.zones && S.zoneAt(CS.s,p.x,p.y);
    const district = zone && CS.s.terr?.districts[zone.id];
    let status = zone?.name || C.CITY.base;
    if (district && !district.fixed && window.WL_START) {
      const side = district.owner || district.contestedBy;
      status += ' · ' + (side ? WL_START.gangById(side).name : 'Спірний район') + ' ' + district.control + '%';
      if (district.owner && district.contestedBy) status += ' ⚔ ' + WL_START.gangById(district.contestedBy).name;
    }
    $('zone').textContent = CS.s.map.city ? status : '';
    bar('fdF', p.hunger, 100); $('fdT').textContent = Math.round(p.hunger);
    bar('wtF', p.thirst, 100); $('wtT').textContent = Math.round(p.thirst);
    bar('xpF', p.xp, S.xpNeed(p.level)); $('lvl').textContent = p.level; $('xpT').textContent = `${p.xp} / ${S.xpNeed(p.level)} XP`;
    $('pts').hidden = !(p.statPts + p.skillPts); $('pts').textContent = `+${p.statPts + p.skillPts} оч. · C`;
    if (ws) {
      $('wName').textContent = ws.def.name;
      $('wAmmo').textContent = `${ws.w.mag}`; $('wRes').textContent = `/ ${S.invCount(p, ws.def.ammo)} ${C.ITEMS[ws.def.ammo].name.replace('Набої ', '')}`;
      $('wRange').textContent = `ефф. ${Math.round(ws.eff / C.PX_PER_M)} м · межа ${Math.round(ws.max / C.PX_PER_M)} м`;
    }
    const heal = p.inv.find(it => C.ITEMS[it.id].kind === 'heal'), slotsParts = [0, 1, 2].map(i => { const w = p.weapons[i]; return hx`<span class="slot${i === p.cur ? ' on' : ''}${w ? '' : ' empty'}" data-slot="${i}"><b>${i + 1}</b>${w ? C.WEAPONS[w.id].name : '—'}</span>`; }), slotsTail = hx`<span class="slot${heal ? '' : ' empty'}" data-slot="3"><b>4</b>${heal ? C.ITEMS[heal.id].name + ' ×' + heal.n : '—'}</span>`, slotsHtml = hx`${slotsParts}${slotsTail}`, slotsKey = String(slotsHtml);
    if (slotsKey !== CS.lastSlots) { CS.lastSlots = slotsKey; setHtml($('slots'), slotsHtml); }
    const A = C.ABILITIES.adrenaline;
    $('abil').textContent = p.adren > 0 ? `${A.name} · ${p.adren.toFixed(1)} с` : p.adrenCd > 0 ? `${A.name} · ${Math.ceil(p.adrenCd)} с` : `[Q] ${A.name} готовий`;
    $('abil').className = 'abil' + (p.adren > 0 ? ' act' : p.adrenCd > 0 ? '' : ' ready');
    const wgt = S.invWeight(p); $('wgt').textContent = `${wgt.toFixed(1)} / ${d.carry} кг`; $('wgt').className = wgt > d.carry ? 'warn' : '';
    $('enemies').textContent = `Вороги: ${CS.s.enemies.length} · Убито: ${p.kills}`;
    renderPanels(p, d);
  }
  const NODE_NAMES = { n0: 'Метро «Павлів Яр»', n1: 'Метро «Приватний сектор»', n2: 'Метро «Набережна»' };
  function cycleNode() { const ids = Object.keys(NODE_NAMES).filter(k => save.nodes[k]), i = ids.indexOf(save.node); save.node = ids[(i + 1) % ids.length]; persist(); toast(`Вхід у метро: ${NODE_NAMES[save.node]} (N — змінити; відкрито ${ids.length} з 3)`, true); }
  function baseInteract() {
    if (!CS.started || CS.mode !== 'base' || !$('prep').hidden) return; const q = nearPoint(CS.s.players[LOCAL]); if (!q) return;
    if (q.id === 'trader') { $('char').hidden = true; $('inv').hidden = true; WL_SHOP.open(); return; }
    if (q.id === 'stash') { $('char').hidden = true; $('inv').hidden = true; if (!save.pick) autoPick(); renderPrep(); $('prep').hidden = false; } else togglePanel('char');
  }
  const nearNode = (p) => CS.s.mode === 'base' ? null : CS.s.map.nodes.find(n => Math.hypot(n.x - p.x, n.y - p.y) < n.r);
  const nodeText = (p, n) => n.open ? (p.evacLock > 0 ? `ВХІД ЗАБЛОКОВАНО ${Math.ceil(p.evacLock)} с` : 'ВХІД У МЕТРО: ТРИМАЙ E 15 с — АВАРІЙНИЙ ВИХІД') : 'ВХІД ЗАЧИНЕНО: ТРИМАЙ E 3 с, ЩОБ ВІДКРИТИ';
  function nearPoint(p) { return (CS.s.map.points || []).find(q => Math.hypot(q.x - p.x, q.y - p.y) < q.r); }
  $('tCar').addEventListener('pointerdown', (e) => { e.preventDefault(); if (CS.mode === 'raid') CS.actions.push({ pid: LOCAL, type: 'veh' }); });
  function updTouchBtn() { const b2 = $('tCar'); if (b2) b2.hidden = !(CS.touchMode && CS.started && CS.mode === 'raid' && $('inv').hidden && $('char').hidden); const b = $('tSearch'); if (b) b.hidden = !(CS.touchMode && CS.started && (CS.mode === 'raid' || CS.mode === 'base') && $('inv').hidden && $('char').hidden && $('prep').hidden); }
  setInterval(updTouchBtn, 200);
  function nearInteract(p) { if (p.dead) return false; const G = CS.s.map.gate; if (CS.s.mode === 'base') return !!nearPoint(p); return !!nearNode(p) || Math.hypot(G.x - p.x, G.y - p.y) < G.r || CS.s.containers.some(c => !c.searched && Math.hypot(c.x - p.x, c.y - p.y) < 48); }
  // Фокус: кнопки панелей не повинні забирати клавіатуру, а після закриття меню фокус повертається на гру — рух працює одразу, без кліку.
  function refocus() { try { if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur(); window.focus(); cv.focus({ preventScroll: true }); } catch (_) { /* немає фокуса */ } }
  document.addEventListener('mousedown', (e) => { if (e.target.closest('button')) e.preventDefault(); });
  document.addEventListener('pointerdown', (e) => { if (e.target.closest('button')) e.preventDefault(); });
  function togglePanel(id) { const el = $(id), other = $(id === 'inv' ? 'char' : 'inv'); el.hidden = !el.hidden; if (!el.hidden) other.hidden = true; CS.lastPanel = ''; CS.mouse.down = false; if (el.hidden) refocus(); }
  function renderPanels(p, d) {
    let html = null, target = null;
    if (!$('inv').hidden) {
      target = 'invBody';
      const rows = p.inv.map((it, i) => {
        const def = C.ITEMS[it.id];
        const btn = def.kind === 'heal' || def.kind === 'food' ? hx`<button data-a="use" data-i="${i}">Використати</button>` : def.kind === 'weapon' ? hx`<button data-a="equip" data-i="${i}">У руки (слот ${p.cur + 1})</button>` : def.kind === 'attach' ? hx`<button data-a="attach" data-i="${i}">Встановити</button>` : '';
        return hx`<tr><td class="k-${def.kind}">${def.name}</td><td class="num">${it.n}</td><td class="num">${(def.w * it.n).toFixed(1)}</td><td class="act">${btn}<button class="ghost" data-a="drop" data-i="${i}">Викинути</button></td></tr>`;
      });
      const wpns = p.weapons.map((w, i) => {
        const def = C.WEAPONS[w.id], m = S.attachMods(w);
        const atts = Object.keys(w.att || {}).map(sl => hx`<button class="ghost" data-a="detach" data-k="${sl}"${i === p.cur ? '' : ' disabled'}>зняти: ${C.ITEMS[w.att[sl]].name}</button>`);
        return hx`<li><b>${i + 1}</b> ${def.name} <span>${w.mag}/${def.mag} · ${C.ITEMS[def.ammo].name} · ефф. ${Math.round(def.eff * d.rangeMul * m.eff / C.PX_PER_M)} м</span> ${atts}</li>`;
      });
      html = hx`<ul class="wl">${wpns}</ul><table><thead><tr><th>Предмет</th><th class="num">Шт.</th><th class="num">Кг</th><th></th></tr></thead><tbody>${rows.length ? rows : hx`<tr><td colspan="4" class="muted">Порожньо. Обшукуй ящики, шафки й багажники клавішею E.</td></tr>`}</tbody></table>
        <p class="muted">Вага: ${S.invWeight(p).toFixed(1)} з ${d.carry} кг. Перевантаження знижує швидкість на 40%. Металобрухт, дроти й неон-комірки підуть на будівництво бази.</p>`;
    } else if (!$('char').hidden) {
      target = 'charBody';
      const st = Object.keys(C.STATS.names).map(k => hx`<tr><td>${C.STATS.names[k]}<small>${C.STATS.hint[k]}</small></td><td class="num">${p.stats[k]}</td><td>${p.statPts > 0 && CS.mode === 'base' && p.stats[k] < C.STATS.max ? hx`<button data-a="stat" data-k="${k}">+</button>` : ''}</td></tr>`);
      const sk = Object.keys(C.SKILLS.names).map(k => hx`<tr><td>${C.SKILLS.names[k]}<small>${C.SKILLS.hint[k]}</small></td><td class="num">${p.skills[k]}</td><td>${p.skillPts > 0 && CS.mode === 'base' && p.skills[k] < C.SKILLS.max ? hx`<button data-a="skill" data-k="${k}">+</button>` : ''}</td></tr>`);
      html = hx`<p class="lv">Рівень ${p.level} · ${p.xp}/${S.xpNeed(p.level)} XP</p>
        <h3>Характеристики <span>${p.statPts ? hx`вільно: ${p.statPts}` : ''}</span></h3><table>${st}</table>
        <h3>Навички <span>${p.skillPts ? hx`вільно: ${p.skillPts}` : ''}</span></h3><table>${sk}</table>
        <h3>Здібність</h3><p class="muted">[Q] ${C.ABILITIES.adrenaline.name}: ${C.ABILITIES.adrenaline.dur} с ×${C.ABILITIES.adrenaline.speed} швидкість, швидше перезаряджання. Перезарядка ${C.ABILITIES.adrenaline.cd} с.</p>
        <h3>Підсумок</h3><dl><dt>Здоров’я</dt><dd>${d.maxHp}</dd><dt>Вага, яку можна нести</dt><dd>${d.carry} кг</dd><dt>Швидкість</dt><dd>${(d.speed / C.PX_PER_M).toFixed(1)} м/с</dd><dt>Дальність</dt><dd>×${d.rangeMul.toFixed(2)}</dd><dt>Розкид</dt><dd>×${d.spreadMul.toFixed(2)}</dd><dt>Удар прикладом</dt><dd>${d.melee}</dd></dl>`;
    }
    { const key = html == null ? '' : String(html); if (target && key !== CS.lastPanel) { setHtml($(target), html); CS.lastPanel = key; } }
  }
  document.addEventListener('click', (e) => {

    const b = e.target.closest('button[data-a]'); if (!b) return;
    CS.actions.push({ pid: LOCAL, type: b.dataset.a, idx: b.dataset.i != null ? +b.dataset.i : undefined, key: b.dataset.k });
    CS.lastPanel = '';
  });
  // панель «КОНТЕЙНЕР» після обшуку (як вкладка контейнера в референсі): назва, знайдені предмети, зникає через 5 с або від будь-якої клавіші
  let foundEl = null, foundT = 0;
  function showFound(ev) {
    if (!foundEl) {
      const st = document.createElement('style'); st.textContent = '#found{position:fixed;right:18px;top:50%;transform:translateY(-50%);min-width:210px;max-width:260px;background:rgba(10,14,12,.93);border:1px solid #2b3a33;border-top:3px solid #c9b07a;padding:10px 12px;z-index:30;font:13px "IBM Plex Mono",monospace;color:#cdd6d0;pointer-events:none;transition:opacity .3s}#found h4{margin:0 0 8px;font-size:11px;letter-spacing:.14em;text-transform:uppercase;color:#c9b07a}#found div{display:flex;justify-content:space-between;gap:10px;padding:3px 0;border-bottom:1px solid rgba(255,255,255,.06)}#found div b{color:#e9eee8;font-weight:600}#found .e{color:#7f8a83}';
      document.head.appendChild(st); foundEl = document.createElement('div'); foundEl.id = 'found'; document.body.appendChild(foundEl);
    }
    foundEl.replaceChildren(el_('h4', null, ev.name || 'Контейнер'), ...(ev.items.length ? ev.items.map(([n, k]) => el_('div', null, el_('span', null, n), el_('b', null, '×' + k))) : [el_('div', { class: 'e' }, 'Порожньо')]));
    foundEl.style.opacity = '1'; foundEl.hidden = false; foundT = performance.now() + 5000;
    setTimeout(() => { if (foundEl && performance.now() >= foundT - 50) foundEl.style.opacity = '0'; }, 5100);
  }
  function toast(text, hot) {
    const el = document.createElement('div'); el.className = 'toast' + (hot ? ' hot' : ''); el.textContent = text;
    $('toasts').prepend(el); setTimeout(() => el.remove(), 2800);
    while ($('toasts').children.length > 6) $('toasts').lastChild.remove();
  }
  Object.assign(PART, { baseInteract, cycleNode, hud, refocus, showFound, toast, togglePanel });
})();
