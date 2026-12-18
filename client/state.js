// Client state: canvas, DOM helpers, save wiring, URL parameters, boot, resize.
// Part of the game.js split (internal shared registry window.WL_CLIENT_INTERNAL). Load order matters: see index.html.
'use strict';
(function () {
  const PART = (window.WL_CLIENT_INTERNAL = window.WL_CLIENT_INTERNAL || {});
  const CS = (PART.G = PART.G || {});
  const buildGround = (...a) => PART.buildGround(...a); // defined in a later module
  const initBuildingIndex = (...a) => PART.initBuildingIndex(...a); // defined in a later module
  const toast = (...a) => PART.toast(...a); // defined in a later module

  const C = window.WL_CONFIG, S = window.WL_SIM;
  const TICK = 1 / 60, LOCAL = 'p1';
  const cv = document.getElementById('game'), ctx = cv.getContext('2d');
  const $ = (id) => document.getElementById(id);
  CS.W = 0, CS.H = 0, CS.DPR = 1, CS.zoom = 1, CS.VW = 0, CS.VH = 0, CS.SC = 38, CS.Kx = 2.7, CS.VMh = 33, CS.shx = 0, CS.shy = 0;
  CS.s = undefined, CS.ground = undefined, CS.cam = { x: 0, y: 0 }, CS.started = false, CS.ended = false, CS.fx = [], CS.floaters = [];
  CS.touchMode = false;

  // ---------- сховище: склад, персонаж і статистика переживають рейди (localStorage; без нього просто скидається) ----------
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const { html: hx, setHtml, h: el_ } = window.WL_DOM; // безпечні шаблони: дані в innerHTML лише через них
  // формат, міграції, резервна копія й відновлення — modules/save.js (WL_SAVE); ключ localStorage колишній
  const SV = window.WL_SAVE, freshSave = () => SV.fresh(C);
  const store = (() => { try { return window.localStorage; } catch (e) { return null; } })();
  const loaded = SV.load(store, C, C.META.saveKey), saveState = { writable: loaded.writable };
  let save = loaded.save, lastSaveErr = 0;
  function persist() {
    const r = SV.persist(store, save, C.META.saveKey, saveState);
    if (!r.ok && performance.now() - lastSaveErr > 8000) { lastSaveErr = performance.now();
      const M = { 'write-disabled': 'Збереження вимкнено: файл створено новішою версією гри. Прогрес цієї сесії не запишеться.',
        'newer-format': 'У сховищі лежить збереження новішої версії гри (з іншої вкладки). Запис вимкнено, щоб його не зіпсувати.',
        conflict: 'Збереження змінено в іншій вкладці гри. Твою версію відкладено в резерв (.conflict), основне збереження не зачеплено. Закрий зайві вкладки й перезавантаж сторінку.' };
      toast(M[r.error] || 'Не вдалося зберегти прогрес (' + r.error + '). Перевір місце в браузері та приватний режим.', true); }
    return r.ok;
  }
  function saveNotice() {
    const T = { migrated: 'Збереження оновлено до нового формату. Копія старого — у резерві.', recovered: 'Збереження було пошкоджено: відновлено з резервної копії.', corrupt: 'Збереження нечитабельне: почато нову гру, старі дані не видалено (резерв у браузері).', newer: 'Збереження від новішої версії: запис вимкнено, щоб не зіпсувати його.', unavailable: 'Сховище браузера недоступне: прогрес не збережеться.' };
    if (T[loaded.status]) toast(T[loaded.status], true);
    if (loaded.notes.some(n => n.startsWith('preserved:'))) toast('У збереженні є предмети, яких немає в цій версії гри: їх не втрачено, а відкладено, і вони повернуться, коли предмет знову з’явиться.', true);
    if (loaded.notes.some(n => n.startsWith('dropped:'))) toast('Частину записів збереження було пошкоджено й прибрано; оригінал — у резервній копії.', true);
  }
  // інша вкладка записала те саме збереження: попереджаємо одразу, не чекаючи конфлікту під час запису
  SV.watch(window, C.META.saveKey, () => { saveState.stale = true; toast('Збереження змінено в іншій вкладці гри. Закрий зайву вкладку, інакше запис звідси буде відхилено.', true); });

  setTimeout(saveNotice, 500);

  // ---------- контрольні сцени: ?seed=N (світ), ?at=x,y (метри, старт рейду), ?hour=H; без параметрів поведінка колишня ----------
  const QS = (() => { const r = { seed: null, at: null }; try { const q = new URLSearchParams(location.search), sd = q.get('seed'), at = q.get('at');
    if (sd != null && sd !== '' && Number.isFinite(+sd)) r.seed = (Math.abs(Math.trunc(+sd)) % 2147483647) | 0;
    if (at) { const a = at.split(',').map(Number); if (a.length === 2 && a.every(Number.isFinite)) r.at = a; } r.fps = q.get('fps') === '1'; } catch (_) { /* немає location */ } return r; })();
  try { const off = new URLSearchParams(location.search).get('off'); if (off) for (const n of off.split(',')) { const k = { pen: 'penetration', shell: 'shellReload', light: 'flashlight', limp: 'limp' }[n.trim()]; if (k) C.FLAGS[k] = false; } } catch (_) { /* no location */ } // ?off=pen,shell,light: roll back the v80 mechanics
  function rngFor(seed) { let a = (seed ^ 0x9e3779b9) >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  // ---------- світ ----------
  CS.mode = 'base'; // 'base' — окрема локація-сховище; 'raid' — мапа міста
  function boot(load, base, entry) {
    CS.mode = base ? 'base' : 'raid';
    const seed = QS.seed != null ? QS.seed : (Date.now() % 2147483647) | 0, sel = !base && window.WL_START && WL_START.resolve ? WL_START.resolve(seed) : null; // вибір банди: район, фракція
    CS.s = base ? S.newBase(seed) : S.newWorld(seed, entry, Object.keys(save.nodes).filter(k => save.nodes[k]), sel && sel.district, sel && sel.fac, save.terr);
    if (!base) { CS.s.h0 = sel ? sel.hour : 0; CS.s.hour = CS.s.h0; } // рейд стартує о 00:00: усі банди в активній фазі
    try { const hq = new URLSearchParams(location.search).get('hour'); if (hq != null && hq !== '' && !isNaN(+hq)) { CS.s.h0 = +hq; CS.s.hour = +hq; } } catch (_) { /* ?hour=22 — старт рейду в заданий час, для перевірки ночі */ }
    S.addPlayer(CS.s, LOCAL, 'Мандрівник', load);
    const p = CS.s.players[LOCAL];
    if (!base && QS.at) { const ax = QS.at[0] * C.PX_PER_M, ay = QS.at[1] * C.PX_PER_M; if (ax > 0 && ay > 0 && ax < CS.s.map.w && ay < CS.s.map.h) { p.x = ax; p.y = ay; p.ax = ax + 100; p.ay = ay; } } // точка старту: перевірка прохідності — на тому, хто викликає
    CS.cam.x = p.x - CS.VW / 2; CS.cam.y = p.y - CS.VH / 2;
    initBuildingIndex(CS.s);
    CS.ground = buildGround(CS.s); CS.fx = []; CS.floaters = []; if (window.WL_FEEL) WL_FEEL.reset();
    $('dead').hidden = true; CS.lastPanel = ''; PART.prints.length = 0; CS.corpses.length = 0; CS.prevEn = []; PART.decals.length = 0;
  }

  function resize() {
    CS.DPR = Math.min(1.5, window.devicePixelRatio || 1); // стеля 1,5: на 4K/Retina заливка екрана інакше з’їдає FPS
    CS.W = window.innerWidth; CS.H = window.innerHeight;
    cv.width = CS.W * CS.DPR; cv.height = CS.H * CS.DPR; cv.style.width = CS.W + 'px'; cv.style.height = CS.H + 'px'; cv._cw = 0;
    CS.zoom = 1; CS.SC = Math.max(26, Math.min(64, CS.W / 34)); CS.Kx = 0.0707 * CS.SC; CS.VMh = 0.866 * CS.SC; CS.VW = CS.VH = ((CS.W / 2 + CS.H) / (2 * CS.Kx) + 40) * 2; // ізометрія: фігура 1,8 м ≈ 60 px
    if (window.WL_ENEMIES && WL_ENEMIES.setView) WL_ENEMIES.setView(CS.W, CS.H, CS.Kx);
  }
  window.addEventListener('resize', resize); resize();
  Object.assign(PART, { $, C, LOCAL, QS, S, SV, TICK, boot, clone, ctx, cv, el_, hx, persist, rngFor, save, setHtml });
})();
