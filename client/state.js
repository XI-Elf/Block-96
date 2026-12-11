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

  // ---------- убежище: склад, персонаж и статистика переживают рейды (localStorage; без него просто сбрасывается) ----------
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const { html: hx, setHtml, h: el_ } = window.WL_DOM; // безопасные шаблоны: данные в innerHTML только через них
  // формат, миграции, резервная копия и восстановление — modules/save.js (WL_SAVE); ключ localStorage прежний
  const SV = window.WL_SAVE, freshSave = () => SV.fresh(C);
  const store = (() => { try { return window.localStorage; } catch (e) { return null; } })();
  const loaded = SV.load(store, C, C.META.saveKey), saveState = { writable: loaded.writable };
  let save = loaded.save, lastSaveErr = 0;
  function persist() {
    const r = SV.persist(store, save, C.META.saveKey, saveState);
    if (!r.ok && performance.now() - lastSaveErr > 8000) { lastSaveErr = performance.now();
      const M = { 'write-disabled': 'Сохранение выключено: файл создан более новой версией игры. Прогресс этой сессии не запишется.',
        'newer-format': 'В хранилище лежит сохранение более новой версии игры (из другой вкладки). Запись отключена, чтобы его не испортить.',
        conflict: 'Сохранение изменено в другой вкладке игры. Твоя версия отложена в резерв (.conflict), основное сохранение не тронуто. Закрой лишние вкладки и перезагрузи страницу.' };
      toast(M[r.error] || 'Не удалось сохранить прогресс (' + r.error + '). Проверь место в браузере и приватный режим.', true); }
    return r.ok;
  }
  function saveNotice() {
    const T = { migrated: 'Сохранение обновлено до нового формата. Копия старого — в резерве.', recovered: 'Сохранение было повреждено: восстановлено из резервной копии.', corrupt: 'Сохранение нечитаемо: начата новая игра, старые данные не удалены (резерв в браузере).', newer: 'Сохранение от более новой версии: запись отключена, чтобы не испортить его.', unavailable: 'Хранилище браузера недоступно: прогресс не сохранится.' };
    if (T[loaded.status]) toast(T[loaded.status], true);
    if (loaded.notes.some(n => n.startsWith('preserved:'))) toast('В сохранении есть предметы, которых нет в этой версии игры: они не потеряны, а отложены и вернутся, когда предмет снова появится.', true);
    if (loaded.notes.some(n => n.startsWith('dropped:'))) toast('Часть записей сохранения была повреждена и убрана; исходник — в резервной копии.', true);
  }
  // другая вкладка записала то же сохранение: предупреждаем сразу, не дожидаясь конфликта при записи
  SV.watch(window, C.META.saveKey, () => { saveState.stale = true; toast('Сохранение изменено в другой вкладке игры. Закрой лишнюю вкладку, иначе запись отсюда будет отклонена.', true); });

  setTimeout(saveNotice, 500);

  // ---------- контрольные сцены: ?seed=N (мир), ?at=x,y (метры, старт рейда), ?hour=H; без параметров поведение прежнее ----------
  const QS = (() => { const r = { seed: null, at: null }; try { const q = new URLSearchParams(location.search), sd = q.get('seed'), at = q.get('at');
    if (sd != null && sd !== '' && Number.isFinite(+sd)) r.seed = (Math.abs(Math.trunc(+sd)) % 2147483647) | 0;
    if (at) { const a = at.split(',').map(Number); if (a.length === 2 && a.every(Number.isFinite)) r.at = a; } r.fps = q.get('fps') === '1'; } catch (_) { /* нет location */ } return r; })();
  try { const off = new URLSearchParams(location.search).get('off'); if (off) for (const n of off.split(',')) { const k = { pen: 'penetration', shell: 'shellReload', light: 'flashlight', limp: 'limp' }[n.trim()]; if (k) C.FLAGS[k] = false; } } catch (_) { /* no location */ } // ?off=pen,shell,light: roll back the v80 mechanics
  function rngFor(seed) { let a = (seed ^ 0x9e3779b9) >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  // ---------- мир ----------
  CS.mode = 'base'; // 'base' — отдельная локация-убежище; 'raid' — карта города
  function boot(load, base, entry) {
    CS.mode = base ? 'base' : 'raid';
    const seed = QS.seed != null ? QS.seed : (Date.now() % 2147483647) | 0, sel = !base && window.WL_START && WL_START.resolve ? WL_START.resolve(seed) : null; // выбор банды: район, фракция
    CS.s = base ? S.newBase(seed) : S.newWorld(seed, entry, Object.keys(save.nodes).filter(k => save.nodes[k]), sel && sel.district, sel && sel.fac);
    if (!base && window.WL_TERR) WL_TERR.init(CS.s, save.terr); // territory stage 1: gang reserves carried over from earlier raids
    if (!base) { CS.s.h0 = sel ? sel.hour : 0; CS.s.hour = CS.s.h0; } // рейд стартует в 00:00: все банды в активной фазе
    try { const hq = new URLSearchParams(location.search).get('hour'); if (hq != null && hq !== '' && !isNaN(+hq)) { CS.s.h0 = +hq; CS.s.hour = +hq; } } catch (_) { /* ?hour=22 — старт рейда в заданный час, для проверки ночи */ }
    S.addPlayer(CS.s, LOCAL, 'Странник', load);
    const p = CS.s.players[LOCAL];
    if (!base && QS.at) { const ax = QS.at[0] * C.PX_PER_M, ay = QS.at[1] * C.PX_PER_M; if (ax > 0 && ay > 0 && ax < CS.s.map.w && ay < CS.s.map.h) { p.x = ax; p.y = ay; p.ax = ax + 100; p.ay = ay; } } // точка старта: проверка проходимости — на вызывающем
    CS.cam.x = p.x - CS.VW / 2; CS.cam.y = p.y - CS.VH / 2;
    initBuildingIndex(CS.s);
    CS.ground = buildGround(CS.s); CS.fx = []; CS.floaters = []; if (window.WL_FEEL) WL_FEEL.reset();
    $('dead').hidden = true; CS.lastPanel = ''; PART.prints.length = 0; CS.corpses.length = 0; CS.prevEn = []; PART.decals.length = 0;
  }

  function resize() {
    CS.DPR = Math.min(1.5, window.devicePixelRatio || 1); // потолок 1,5: на 4K/Retina заливка экрана иначе съедает FPS
    CS.W = window.innerWidth; CS.H = window.innerHeight;
    cv.width = CS.W * CS.DPR; cv.height = CS.H * CS.DPR; cv.style.width = CS.W + 'px'; cv.style.height = CS.H + 'px'; cv._cw = 0;
    CS.zoom = 1; CS.SC = Math.max(26, Math.min(64, CS.W / 34)); CS.Kx = 0.0707 * CS.SC; CS.VMh = 0.866 * CS.SC; CS.VW = CS.VH = ((CS.W / 2 + CS.H) / (2 * CS.Kx) + 40) * 2; // изометрия: фигура 1,8 м ≈ 60 px
    if (window.WL_ENEMIES && WL_ENEMIES.setView) WL_ENEMIES.setView(CS.W, CS.H, CS.Kx);
  }
  window.addEventListener('resize', resize); resize();
  Object.assign(PART, { $, C, LOCAL, QS, S, SV, TICK, boot, clone, ctx, cv, el_, hx, persist, rngFor, save, setHtml });
})();
