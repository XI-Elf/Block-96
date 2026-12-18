// Map generation helpers: town names, polygon helpers, zone lookup, genMap.
// Part of the sim.js split (internal shared registry window.WL_SIM_INTERNAL). Load order matters: see index.html.
'use strict';
(function () {
  const PART = (window.WL_SIM_INTERNAL = window.WL_SIM_INTERNAL || {});
  const { C, WT, clamp, freeSpot, mkCont, pick, ri, rnd, rr } = PART;

  // ---------- мапа ----------
  // Назви будівель і рідкісні неонові вивіски (кирилиця, побут нульових): лише мітки, на геймплей не впливають.
  const NAMES = ['БУДИНОК 08', 'ТЕЦ-2', 'ГАРАЖІ', 'ДЕПО', 'БУДИНОК 14', 'СКЛАД 3', 'ШКОЛА 41', 'КОТЕЛЬНЯ', 'БУДИНОК 22', 'ПОШТА', 'ПРОХІДНА', 'БУДИНОК 31', 'МАЙСТЕРНЯ', 'БУДИНОК 05', 'ОВОЧЕВА БАЗА', 'АТС'];
  const SIGNS = ['', 'ЧАЙ 24', '', '', 'АПТЕКА', '', '', '', 'ПИВО', '', 'РЕМОНТ', '', '', 'ВОДА', '', ''];
  function genMap(s) {
    const M = C.MAP, walls = [], blds = [], cont = [];
    const add = (x, y, w, h, kind, col, extra) => walls.push(Object.assign({ x, y, w, h, kind, col }, extra || {}));
    add(-60, -60, M.w + 120, 60, 'border'); add(-60, M.h, M.w + 120, 60, 'border');
    add(-60, 0, 60, M.h, 'border'); add(M.w, 0, 60, M.h, 'border');
    s.map = { w: M.w, h: M.h, walls, blds, spawn: { x: 240, y: M.h / 2 } };
    const sp = s.map.spawn, cols = ['#6e6cff', '#5a8cff', '#ffb36b'];
    const side = (x, y, len, horiz, door, col) => {
      const D = 66;
      if (!door) return horiz ? add(x, y, len, WT, 'wall', col) : add(x, y, WT, len, 'wall', col);
      const p = rr(s, 30, len - 30 - D);
      if (horiz) { add(x, y, p, WT, 'wall', col); add(x + p + D, y, len - p - D, WT, 'wall', col); }
      else { add(x, y, WT, p, 'wall', col); add(x, y + p + D, WT, len - p - D, 'wall', col); }
    };
    let tries = 0;
    while (blds.length < M.buildings && tries++ < 800) {
      const w = ri(s, 220, 440), h = ri(s, 170, 320), x = ri(s, 140, M.w - 140 - w), y = ri(s, 140, M.h - 140 - h);
      if (x < sp.x + 260 && x + w > sp.x - 260 && y < sp.y + 260 && y + h > sp.y - 260) continue;
      if (blds.some(b => x < b.x + b.w + 120 && x + w + 120 > b.x && y < b.y + b.h + 120 && y + h + 120 > b.y)) continue;
      const col = pick(s, cols); blds.push({ x, y, w, h, col, name: NAMES[blds.length % NAMES.length], sign: SIGNS[blds.length % SIGNS.length] });
      const doors = new Set([ri(s, 0, 3)]); if (rnd(s) < 0.6) doors.add(ri(s, 0, 3));
      side(x, y, w, true, doors.has(0), col);
      side(x, y + h - WT, w, true, doors.has(2), col);
      side(x, y + WT, h - 2 * WT, false, doors.has(3), col);
      side(x + w - WT, y + WT, h - 2 * WT, false, doors.has(1), col);
      if (w > 330 && rnd(s) < 0.7) side(x + Math.round(w / 2), y + WT, h - 2 * WT, false, true, col);
    }
    // ворота евакуації: біля східного краю, далеко від старту
    let gate = null;
    for (let t = 0; t < 500 && !gate; t++) {
      const x = ri(s, M.w - 520, M.w - 150), y = ri(s, 200, M.h - 200);
      if (freeSpot(s, x, y, 80) && !blds.some(b => x > b.x - 110 && x < b.x + b.w + 110 && y > b.y - 110 && y < b.y + b.h + 110)) gate = { x, y, r: 48 };
    }
    if (!gate) gate = { x: M.w - 200, y: 200, r: 48 };
    s.map.gate = gate;
    // вузли ОСІ (links.json): точки входу/виходу. n0 відкритий від початку, решта відкриваються першим дотиком (утримувати E).
    const nodes = [{ id: 'n0', name: 'Підвал клініки', x: sp.x, y: sp.y, r: 40, open: true }];
    [['n1', 'Передмістя', 0.45, 0.12, 0.2], ['n2', 'Підстанція', 0.6, 0.62, 0.38]].forEach(([id, name, fx, fy]) => {
      let q = null;
      for (let t = 0; t < 400 && !q; t++) { const x = ri(s, M.w * fx - 300, M.w * fx + 300), y = ri(s, M.h * fy + 60, M.h * fy + 500); if (freeSpot(s, x, y, 60) && Math.hypot(x - gate.x, y - gate.y) > 400) q = { x, y }; }
      nodes.push({ id, name, x: (q || { x: M.w * fx }).x, y: (q || { y: M.h * (fy + 0.1) }).y, r: 40, open: false });
    });
    s.map.nodes = nodes;
    const place = (n, fw, fh, kind, extra) => {
      let k = 0, t = 0;
      while (k < n && t++ < n * 60) {
        const vert = rnd(s) < 0.5, w = vert ? fh : fw, h = vert ? fw : fh;
        const x = ri(s, 80, M.w - 80 - w), y = ri(s, 80, M.h - 80 - h);
        if (Math.hypot(x - sp.x, y - sp.y) < 200 || Math.hypot(x + fw / 2 - gate.x, y + fh / 2 - gate.y) < 110) continue;
        if (blds.some(b => x < b.x + b.w + 30 && x + w + 30 > b.x && y < b.y + b.h + 30 && y + h + 30 > b.y)) continue;
        if (walls.some(q => x < q.x + q.w + 40 && x + w + 40 > q.x && y < q.y + q.h + 40 && y + h + 40 > q.y)) continue;
        add(x, y, w, h, kind, null, extra); k++;
      }
    };
    place(M.cars, 76, 36, 'car', { low: true });
    place(M.blocks, 44, 20, 'block', { low: true });
    place(34, 10, 10, 'lamp', { low: true });
    place(46, 16, 16, 'tree', { low: true });
    for (let i = 0; i < 6; i++) { // опори ЛЕП ланцюжком із заходу на схід
      for (let t = 0; t < 6; t++) {
        const x = 220 + i * 540 + ri(s, -30, 30), y = 440 + ri(s, -60, 60) + (t ? ri(s, -180, 180) : 0);
        if (x < 60 || x > M.w - 80 || y < 80 || y > M.h - 80) continue;
        if (walls.some(q => x < q.x + q.w + 24 && x + 18 > q.x - 24 && y < q.y + q.h + 24 && y + 18 > q.y - 24)) continue;
        if (blds.some(b => x < b.x + b.w + 30 && x + 18 > b.x - 30 && y < b.y + b.h + 30 && y + 18 > b.y - 30)) continue;
        add(x, y, 18, 18, 'pylon', null, { low: true }); break;
      }
    }
    delete s._grid;
    // контейнери
    for (const b of blds) {
      const n = ri(s, 1, 3);
      for (let i = 0; i < n; i++) for (let t = 0; t < 30; t++) {
        const x = rr(s, b.x + 40, b.x + b.w - 40), y = rr(s, b.y + 40, b.y + b.h - 40);
        if (freeSpot(s, x, y, 16)) { cont.push(mkCont(s, rnd(s) < 0.5 ? 'locker' : 'crate', x, y)); break; }
      }
    }
    for (const w of walls) if (w.kind === 'car') {
      const x = w.w > w.h ? w.x + w.w / 2 : w.x - 18, y = w.w > w.h ? w.y - 18 : w.y + w.h / 2;
      if (freeSpot(s, x, y, 10)) cont.push(mkCont(s, 'car', x, y, w));
    }
    for (let k = 0, t = 0; k < M.crates && t < 600; t++) {
      const x = rr(s, 80, M.w - 80), y = rr(s, 80, M.h - 80);
      if (Math.hypot(x - sp.x, y - sp.y) < 160 || !freeSpot(s, x, y, 18)) continue;
      cont.push(mkCont(s, 'crate', x, y)); k++;
    }
    // стартовий ящик поруч зі спавном
    cont.push(mkCont(s, 'crate', sp.x + 70, sp.y - 40));
    // ключ евакуації лежить в одному випадковому контейнері далеко від старту
    const far = cont.filter(c => Math.hypot(c.x - sp.x, c.y - sp.y) > 700 && Math.hypot(c.x - gate.x, c.y - gate.y) > 160);
    if (far.length) pick(s, far).key = true; else cont[cont.length - 1].key = true;
    s.containers = cont;
  }

  // ---------- місто Pavlov Yar (дані рівня window.B96_LEVEL, метри → пікселі) ----------
  function polyRows(poly, step, fn) { // растеризація полігона рядками висотою step: fn(yTop, xa, xb)
    let y0 = Infinity, y1 = -Infinity; for (const p of poly) { if (p.y < y0) y0 = p.y; if (p.y > y1) y1 = p.y; }
    for (let y = Math.floor(y0 / step) * step; y < y1; y += step) {
      const yc = y + step / 2, xs = [];
      for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length]; if ((a.y <= yc && b.y > yc) || (b.y <= yc && a.y > yc)) xs.push(a.x + (yc - a.y) / (b.y - a.y) * (b.x - a.x)); }
      xs.sort((p, q) => p - q);
      for (let k = 0; k + 1 < xs.length; k += 2) fn(y, xs[k], xs[k + 1]);
    }
  }
  function inPoly(x, y, poly) {
    let c = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], b = poly[j]; if ((a.y > y) !== (b.y > y) && x < (b.x - a.x) * (y - a.y) / (b.y - a.y) + a.x) c = !c; }
    return c;
  }
  function distSeg(px, py, a, b) {
    const dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy, t = l2 ? clamp(((px - a.x) * dx + (py - a.y) * dy) / l2, 0, 1) : 0;
    return Math.hypot(px - (a.x + t * dx), py - (a.y + t * dy));
  }
  function canReachInterior(s, p, c) { // контейнер усередині будівлі не обшукати ззовні, навіть крізь стіну (ідея з архіву «приховані інтер’єри»)
    if (c.inb == null) return true; const CT = s.map.city, b = CT && (CT.buildings[c.inb] && CT.buildings[c.inb].id === c.inb ? CT.buildings[c.inb] : CT.buildings.find(q => q.id === c.inb)); return !!(b && b.inner && inPoly(p.x, p.y, b.inner));
  }
  function zoneAt(s, x, y) { // назва району/зони для HUD
    const zg = s.map.zoneGrid; if (zg) { const i = zg.data[Math.min(zg.h - 1, Math.max(0, Math.floor(y / (zg.MP)))) * zg.w + Math.min(zg.w - 1, Math.max(0, Math.floor(x / zg.MP)))]; return (s.map.zones || []).find(z => z.n === i) || null; }
    for (const z of s.map.zones || []) if (inPoly(x, y, z.poly)) return z;
    return null;
  }
  const hsh01 = (n) => { let h = Math.imul(n | 0, 374761393); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  function mergeLevel(L0, E) { // Pavlov Yar + сусідні райони в одній рамці; зсув SH робить усі координати додатними
    const SH = E ? [450, 250] : [0, 0], sh = (p) => [p[0] + SH[0], p[1] + SH[1]], shp = (a) => a.map(sh), shr = (r) => ({ w: r.w, type: r.type, pts: shp(r.pts) });
    const X = E || { water: [], districts: [], parks: [], roads: [], streets: [], bridges: [], railways: [], zones: [], buildings: [] };
    return {
      shift: SH, size: E ? [1000, 880] : L0.size, spawn: sh(L0.spawn),
      water: L0.water.concat(X.water).map(shp), district: [L0.district].concat(X.districts).map(shp), parks: L0.parks.concat(X.parks).map(shp),
      roads: L0.roads.concat(X.roads).map(shr), streets: L0.streets.concat(X.streets).map(shr), bridges: L0.bridges.concat(X.bridges).map(shr), railways: L0.railways.concat(X.railways).map(shp),
      buildings: L0.buildings.concat(X.buildings).map(b => [b[0] + SH[0], b[1] + SH[1], b[2], b[3], b[4], b[5], b[6]]),
      zones: (X.zones || []).map(z => ({ id: z.id, name: z.name, poly: shp(z.poly), raiders: z.raiders, ghouls: z.ghouls })),
    };
  }
  Object.assign(PART, { canReachInterior, distSeg, genMap, hsh01, inPoly, mergeLevel, polyRows, zoneAt });
})();
