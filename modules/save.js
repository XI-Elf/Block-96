/* Block-96 save layer: versioned format, step-by-step migrations, normalisation, backup and recovery.
 * Pure logic (storage and config are injected), so it runs both in the browser and in Node tests.
 * Rules: (1) the stash is never dropped on a read problem; (2) an unreadable or newer-format save is never overwritten
 * without first being copied aside; (3) every storage failure is reported to the caller instead of being swallowed. */
(function (root) {
  'use strict';
  const CURRENT = 2; // v1: original format; v2: adds meta {rev, savedAt, migratedFrom}
  const SUFFIX = { bak: '.bak', bad: '.corrupt', pre: '.premigrate', conflict: '.conflict' };
  const UNK_MAX = 256; // cap for parked unknown entries (keeps a hostile or runaway save from bloating storage)

  const isObj = (o) => o && typeof o === 'object' && !Array.isArray(o);
  const num = (n, d, lo, hi) => { n = Number(n); if (!Number.isFinite(n)) n = d; if (lo != null && n < lo) n = lo; if (hi != null && n > hi) n = hi; return n; };
  const int = (n, d, lo, hi) => Math.floor(num(n, d, lo, hi));
  const clone = (o) => JSON.parse(JSON.stringify(o));

  function fresh(C) {
    return { v: CURRENT, nodes: { n0: true }, node: 'n0', stash: clone(C.META.startStash), pick: null, raids: { n: 0, out: 0, died: 0 },
      char: { level: 1, xp: 0, stats: { str: C.STATS.base, agi: C.STATS.base, per: C.STATS.base, end: C.STATS.base }, skills: { shoot: 0, scav: 0, med: 0 }, statPts: 0, skillPts: 0 },
      tags: {}, meta: { rev: 0, savedAt: 0 } };
  }

  // ---- миграции: ключ N переводит формат vN в v(N+1); каждая работает на копии и не теряет данные ----
  const MIGRATIONS = {
    1: (j) => { j.meta = { rev: 0, savedAt: 0, migratedFrom: 1 }; return j; },
  };

  // Приводит объект к рабочему виду. Неизвестные предметы и оружие НЕ удаляются: они уходят в save._unknown (UI их не видит, поэтому не падает на C.ITEMS[id].name)
  // и возвращаются в склад, когда id снова появится в конфиге. В report.dropped попадает только битое (не объект, не строка, сверх лимита).
  function normalize(j, C, report) {
    report = report || { dropped: [], fixed: [], preserved: [] }; if (!report.preserved) report.preserved = [];
    const f = fresh(C), out = { v: CURRENT };
    out.nodes = isObj(j.nodes) ? Object.fromEntries(Object.keys(j.nodes).filter((k) => j.nodes[k]).map((k) => [k, true])) : { n0: true };
    if (!out.nodes.n0) out.nodes.n0 = true;
    out.node = typeof j.node === 'string' && out.nodes[j.node] ? j.node : 'n0';
    const st = isObj(j.stash) ? j.stash : {}, items = {}, weapons = [];
    // Unknown ids are never deleted: they are parked in _unknown and move back into the stash as soon as the id exists in config again.
    const unk = { items: {}, weapons: [] }, pu = isObj(j._unknown) ? j._unknown : {};
    const park = (kind, label) => { if (kind === 'items' ? Object.keys(unk.items).length < UNK_MAX : unk.weapons.length < UNK_MAX) { report.preserved.push(label); return true; } report.dropped.push(label + ':over-limit'); return false; };
    const takeItems = (src) => { for (const id of Object.keys(src)) {
      const n = int(src[id], 0, 0, 1e9); if (n <= 0) continue;
      if (C.ITEMS[id]) items[id] = Math.min(1e9, (items[id] || 0) + n);
      else if (id.length <= 64 && (id in unk.items || park('items', 'item:' + id))) unk.items[id] = Math.min(1e9, (unk.items[id] || 0) + n);
      else if (id.length > 64) report.dropped.push('item:bad-id'); } };
    const takeWeapons = (arr) => { for (const w of Array.isArray(arr) ? arr : []) {
      if (!isObj(w) || typeof w.id !== 'string' || w.id.length > 64) { report.dropped.push('weapon:' + (isObj(w) && typeof w.id === 'string' ? 'bad-id' : 'malformed')); continue; }
      const att = {}, rawAtt = isObj(w.att) ? w.att : {};
      for (const k of Object.keys(rawAtt)) {
        if (typeof rawAtt[k] !== 'string') { report.dropped.push('att:' + k); continue; }
        if (C.ITEMS[rawAtt[k]]) att[k] = rawAtt[k];
        else if (rawAtt[k].length <= 64 && (rawAtt[k] in unk.items || park('items', 'att:' + rawAtt[k]))) unk.items[rawAtt[k]] = (unk.items[rawAtt[k]] || 0) + 1; // unknown attachment is kept as a loose item
        else report.dropped.push('att:' + k); }
      if (C.WEAPONS[w.id]) weapons.push({ id: w.id, att });
      else if (park('weapons', 'weapon:' + w.id)) unk.weapons.push({ id: w.id, att: rawAtt && Object.fromEntries(Object.keys(rawAtt).filter((k) => typeof rawAtt[k] === 'string').map((k) => [k, rawAtt[k]])) }); } };
    takeItems(isObj(st.items) ? st.items : {}); takeItems(isObj(pu.items) ? pu.items : {});
    takeWeapons(st.weapons); takeWeapons(pu.weapons);
    out.stash = { items, weapons };
    if (Object.keys(unk.items).length || unk.weapons.length) out._unknown = unk;
    const r = isObj(j.raids) ? j.raids : {};
    out.raids = { n: int(r.n, 0, 0), out: int(r.out, 0, 0), died: int(r.died, 0, 0) };
    const c = isObj(j.char) ? j.char : {}, sk = isObj(c.skills) ? c.skills : {}, ss = isObj(c.stats) ? c.stats : {};
    out.char = { level: int(c.level, 1, 1), xp: int(c.xp, 0, 0), stats: {}, skills: {}, statPts: int(c.statPts, 0, 0), skillPts: int(c.skillPts, 0, 0) };
    for (const k of Object.keys(f.char.stats)) out.char.stats[k] = int(ss[k], C.STATS.base, 1, C.STATS.max);
    for (const k of Object.keys(f.char.skills)) out.char.skills[k] = int(sk[k], 0, 0, C.SKILLS.max);
    // выбор снаряжения: индексы оружия в пределах склада, предметы не больше запаса
    const pk = isObj(j.pick) ? j.pick : null;
    if (pk) {
      const pw = (Array.isArray(pk.w) ? pk.w : []).map(Number).filter((i, ix, a) => Number.isInteger(i) && i >= 0 && i < weapons.length && a.indexOf(i) === ix).slice(0, 3), pi = {};
      if (isObj(pk.items)) for (const id of Object.keys(pk.items)) if (items[id]) { const n = int(pk.items[id], 0, 0, items[id]); if (n > 0) pi[id] = n; }
      out.pick = { w: pw, items: pi };
    } else out.pick = null;
    // player wall writings (optional, added in v85.3): id -> { st: style, l: lines, f: wall 0..3, u: position along the wall }. Old saves simply have none.
    out.tags = {}; const tg = isObj(j.tags) ? j.tags : {};
    for (const k of Object.keys(tg).slice(0, 300)) { const t = tg[k]; if (!/^\d{1,6}$/.test(k) || !isObj(t) || !Array.isArray(t.l)) continue;
      const l = t.l.filter((x) => typeof x === 'string' && x.trim()).slice(0, 4).map((x) => x.slice(0, 22)); if (!l.length) continue;
      out.tags[k] = { st: typeof t.st === 'string' ? t.st.slice(0, 8) : 'nk', l, f: int(t.f, 0, 0, 3), u: num(t.u, 0, 0, 1e5) }; }
    // territory ledger (optional, added with territory stage 1): gang -> { reserve, lost }. Old saves have none: the game starts every gang at full strength.
    const tr = isObj(j.terr) && isObj(j.terr.gangs) ? j.terr.gangs : null;
    if (tr) { out.terr = { v: 1, gangs: {} };
      for (const k of Object.keys(tr).slice(0, 32)) { const g = tr[k]; if (!/^[a-z_]{1,24}$/.test(k) || !isObj(g)) continue; out.terr.gangs[k] = { reserve: int(g.reserve, 0, 0, 1e4), lost: int(g.lost, 0, 0, 1e9) }; } }
    const m = isObj(j.meta) ? j.meta : {};
    out.meta = { rev: int(m.rev, 0, 0), savedAt: num(m.savedAt, 0, 0) };
    if (m.migratedFrom != null) out.meta.migratedFrom = int(m.migratedFrom, 1, 0);
    return out;
  }

  // Разбор сырой строки → { ok, save, report } либо { ok:false, reason }
  function parse(raw, C) {
    let j; try { j = JSON.parse(raw); } catch (e) { return { ok: false, reason: 'parse' }; }
    if (!isObj(j)) return { ok: false, reason: 'shape' };
    let v = j.v; if (!Number.isInteger(v) || v < 1) return { ok: false, reason: 'version' };
    if (v > CURRENT) return { ok: false, reason: 'newer', version: v };
    const report = { dropped: [], fixed: [], preserved: [], from: v }; j = clone(j);
    while (v < CURRENT) { if (!MIGRATIONS[v]) return { ok: false, reason: 'no-migration', version: v }; j = MIGRATIONS[v](j); v++; j.v = v; }
    return { ok: true, save: normalize(j, C, report), report };
  }

  function safeGet(st, k) { try { return st.getItem(k); } catch (e) { return undefined; } } // undefined = хранилище недоступно
  function safeSet(st, k, v) { try { st.setItem(k, v); return true; } catch (e) { return false; } }
  // Keeps the original text aside without ever losing the previous copy: an older, different copy rotates to <key>.premigrate.1 first.
  function keepOriginal(st, key, raw) {
    const k = key + SUFFIX.pre, cur = safeGet(st, k);
    if (cur === raw) return true;
    if (cur) safeSet(st, k + '.1', cur);
    return safeSet(st, k, raw);
  }

  /* load(storage, C, key) → { save, status, notes[], writable }
   * status: fresh | ok | migrated | recovered (из резервной копии) | corrupt (нечитаемо, исходник сохранён) | newer (формат новее — запись отключена) | unavailable */
  function load(st, C, key) {
    const notes = [];
    if (!st) return { save: fresh(C), status: 'unavailable', notes: ['storage-unavailable'], writable: false };
    const raw = safeGet(st, key);
    if (raw === undefined) return { save: fresh(C), status: 'unavailable', notes: ['storage-unavailable'], writable: false };
    if (raw == null) return { save: fresh(C), status: 'fresh', notes, writable: true };
    const r = parse(raw, C);
    if (r.ok) {
      const migrated = r.report.from < CURRENT;
      if (migrated && !keepOriginal(st, key, raw)) notes.push('premigrate-copy-failed');
      if (r.report.preserved.length) notes.push('preserved:' + r.report.preserved.join(','));
      if (r.report.dropped.length) { notes.push('dropped:' + r.report.dropped.join(',')); if (!keepOriginal(st, key, raw)) notes.push('premigrate-copy-failed'); }
      return { save: r.save, status: migrated ? 'migrated' : 'ok', notes, writable: true, report: r.report };
    }
    if (r.reason === 'newer') return { save: fresh(C), status: 'newer', notes: ['newer-version:' + r.version], writable: false }; // не трогаем: старый клиент не должен портить новый формат
    // нечитаемо: сохранить исходник отдельно, пробуем резервную копию
    const copied = safeSet(st, key + SUFFIX.bad, raw); notes.push('unreadable:' + r.reason + (copied ? '' : ':copy-failed'));
    const bak = safeGet(st, key + SUFFIX.bak);
    if (bak) { const b = parse(bak, C); if (b.ok) { notes.push('restored-from-backup'); return { save: b.save, status: 'recovered', notes, writable: true }; } }
    return { save: fresh(C), status: 'corrupt', notes, writable: true };
  }

  /* persist(storage, save, key, state) → { ok, error }. Перед записью предыдущая валидная версия уходит в .bak;
   * после записи читаем обратно и сравниваем. state.writable === false — запись отключена (формат новее).
   * Две вкладки: save.meta.rev — ревизия, с которой эта вкладка загрузилась/которую записала. Если в хранилище лежит другая ревизия,
   * значит другая вкладка писала позже: НЕ затираем, кладём нашу версию в <key>.conflict и возвращаем error:'conflict'.
   * state.force === true — пользователь выбрал «перезаписать» (прежняя версия всё равно уходит в .bak). */
  function persist(st, save, key, state) {
    if (!st) return { ok: false, error: 'storage-unavailable' };
    if (state && state.writable === false) return { ok: false, error: 'write-disabled' };
    let prev; try { prev = st.getItem(key); } catch (e) { return { ok: false, error: 'read-failed' }; }
    let prevOk = false, prevRev = 0, prevV = 0;
    if (prev) { try { const pj = JSON.parse(prev); if (isObj(pj) && Number.isInteger(pj.v)) { prevOk = true; prevV = pj.v; prevRev = int(isObj(pj.meta) ? pj.meta.rev : 0, 0, 0); } } catch (e) { /* битое: проверка ревизии неприменима */ } }
    if (prevOk && prevV > CURRENT) return { ok: false, error: 'newer-format' };
    const base = ((save.meta && save.meta.rev) | 0), force = !!(state && state.force);
    if (prevOk && prevRev !== base && !force) {
      const kept = safeSet(st, key + SUFFIX.conflict, JSON.stringify(save));
      if (state) state.conflict = true;
      return { ok: false, error: 'conflict', storedRev: prevRev, baseRev: base, conflictCopy: kept };
    }
    save.v = CURRENT; save.meta = Object.assign({}, save.meta, { rev: Math.max(base, prevRev) + 1, savedAt: Date.now() });
    const body = JSON.stringify(save);
    if (prevOk && prev !== body) safeSet(st, key + SUFFIX.bak, prev); // битое не затирает резерв
    if (!safeSet(st, key, body)) return { ok: false, error: 'write-failed' };
    if (safeGet(st, key) !== body) return { ok: false, error: 'verify-failed' };
    if (state) { state.conflict = false; state.force = false; state.stale = false; }
    return { ok: true };
  }

  // Подписка на запись того же ключа из другой вкладки (событие storage не приходит во вкладку-автор). Возвращает функцию отписки.
  function watch(win, key, onChange) {
    if (!win || typeof win.addEventListener !== 'function') return () => {};
    const h = (e) => { if (e && (e.key === key || e.key === null)) onChange(e); };
    win.addEventListener('storage', h);
    return () => win.removeEventListener('storage', h);
  }

  // Перенос добычи после рейда (вынесено из game.js без изменения правил). Склад не уменьшается ни при смерти, ни при эвакуации.
  function applyRaid(save, p, success, C) {
    const brought = [];
    save.char = { level: p.level, xp: p.xp, stats: clone(p.stats), skills: clone(p.skills), statPts: p.statPts, skillPts: p.skillPts };
    if (success) {
      save.raids.out++;
      const add = (id, n) => { if (id === C.EXTRACTION.keyItem || n <= 0) return; save.stash.items[id] = (save.stash.items[id] || 0) + n; brought.push(`${C.ITEMS[id].name} × ${n}`); };
      for (const it of p.inv) add(it.id, it.n);
      for (const w of p.weapons) { save.stash.weapons.push({ id: w.id, att: clone(w.att || {}) }); brought.push(C.WEAPONS[w.id].name + (Object.keys(w.att || {}).length ? ' (с навесным)' : '')); add(C.WEAPONS[w.id].ammo, w.mag); }
    } else { save.raids.died++; save.pick = null; }
    return brought;
  }

  const API = { CURRENT, SUFFIX, fresh, normalize, parse, load, persist, watch, applyRaid, MIGRATIONS };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.WL_SAVE = API;
})(typeof window !== 'undefined' ? window : globalThis);
