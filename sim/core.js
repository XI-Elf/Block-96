// Simulation core: RNG, geometry, spatial grid, wall rays, collision, container helpers.
// Part of the sim.js split (internal shared registry window.WL_SIM_INTERNAL). Load order matters: see index.html.
'use strict';
(function () {
  const PART = (window.WL_SIM_INTERNAL = window.WL_SIM_INTERNAL || {});

  const C = window.WL_CONFIG;
  const D2R = Math.PI / 180;
  const WT = 18; // толщина стен

  // ---------- RNG ----------
  function rnd(s) {
    s.rng = (s.rng + 0x6D2B79F5) | 0;
    let t = s.rng;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  const rr = (s, a, b) => a + (b - a) * rnd(s);
  const ri = (s, a, b) => Math.floor(rr(s, a, b + 1));
  const pick = (s, a) => a[Math.floor(rnd(s) * a.length)];
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

  // ---------- геометрия ----------
  function segAABB(x0, y0, x1, y1, r, pad) {
    const rx = r.x - pad, ry = r.y - pad, rw = r.w + pad * 2, rh = r.h + pad * 2;
    const dx = x1 - x0, dy = y1 - y0;
    let tmin = 0, tmax = 1;
    if (Math.abs(dx) < 1e-9) { if (x0 < rx || x0 > rx + rw) return -1; }
    else { let t1 = (rx - x0) / dx, t2 = (rx + rw - x0) / dx; if (t1 > t2) { const q = t1; t1 = t2; t2 = q; } tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2); if (tmin > tmax) return -1; }
    if (Math.abs(dy) < 1e-9) { if (y0 < ry || y0 > ry + rh) return -1; }
    else { let t1 = (ry - y0) / dy, t2 = (ry + rh - y0) / dy; if (t1 > t2) { const q = t1; t1 = t2; t2 = q; } tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2); if (tmin > tmax) return -1; }
    return tmin;
  }
  function segCircle(x0, y0, x1, y1, cx, cy, r) {
    const dx = x1 - x0, dy = y1 - y0, fx = x0 - cx, fy = y0 - cy;
    const a = dx * dx + dy * dy, b = 2 * (fx * dx + fy * dy), c = fx * fx + fy * fy - r * r;
    if (c <= 0) return 0;
    const disc = b * b - 4 * a * c; if (disc < 0 || a === 0) return -1;
    const t = (-b - Math.sqrt(disc)) / (2 * a);
    return t >= 0 && t <= 1 ? t : -1;
  }

  // ---------- сетка стен (производное, не сериализуется) ----------
  const CELL = 160;
  function grid(s) {
    if (s._grid) return s._grid;
    const g = new Map();
    s.map.walls.forEach((w, i) => {
      for (let cx = Math.floor(w.x / CELL); cx <= Math.floor((w.x + w.w) / CELL); cx++)
        for (let cy = Math.floor(w.y / CELL); cy <= Math.floor((w.y + w.h) / CELL); cy++) {
          const k = cx + ',' + cy; if (!g.has(k)) g.set(k, []); g.get(k).push(i);
        }
    });
    Object.defineProperty(s, '_grid', { value: g, enumerable: false, writable: true, configurable: true });
    return g;
  }
  function wallsNear(s, x0, y0, x1, y1) {
    const g = grid(s), out = [], seen = grid.seen && grid.seen.length >= s.map.walls.length ? grid.seen : (grid.seen = new Uint32Array(s.map.walls.length + 64)); grid.stamp = ((grid.stamp || 0) + 1) >>> 0; if (!grid.stamp) { seen.fill(0); grid.stamp = 1; }
    const st = grid.stamp;
    for (let cx = Math.floor(Math.min(x0, x1) / CELL); cx <= Math.floor(Math.max(x0, x1) / CELL); cx++)
      for (let cy = Math.floor(Math.min(y0, y1) / CELL); cy <= Math.floor(Math.max(y0, y1) / CELL); cy++) {
        const l = g.get(cx + ',' + cy); if (l) for (const i of l) if (seen[i] !== st) { seen[i] = st; out.push(s.map.walls[i]); }
      }
    return out;
  }
  function rayWallHit(s, x0, y0, x1, y1, skipLow) {
    const g = grid(s), walls = s.map.walls;
    const seen = grid.seen && grid.seen.length >= walls.length ? grid.seen : (grid.seen = new Uint32Array(walls.length + 64));
    grid.stamp = ((grid.stamp || 0) + 1) >>> 0;
    if (!grid.stamp) { seen.fill(0); grid.stamp = 1; }
    const stamp = grid.stamp;
    let best = -1;
    for (let cx = Math.floor(Math.min(x0, x1) / CELL); cx <= Math.floor(Math.max(x0, x1) / CELL); cx++)
      for (let cy = Math.floor(Math.min(y0, y1) / CELL); cy <= Math.floor(Math.max(y0, y1) / CELL); cy++) {
        const indices = g.get(cx + ',' + cy);
        if (!indices) continue;
        for (const index of indices) {
          if (seen[index] === stamp) continue;
          seen[index] = stamp;
          const wall = walls[index];
          if (skipLow ? wall.low : wall.fly) continue;
          const hit = segAABB(x0, y0, x1, y1, wall, 0);
          if (hit >= 0 && (best < 0 || hit < best)) best = hit;
        }
      }
    return best;
  }
  function rayWall(s, x0, y0, x1, y1) { return rayWallHit(s, x0, y0, x1, y1, true); }
  function rayWallAll(s, x0, y0, x1, y1) {
    return rayWallHit(s, x0, y0, x1, y1, false);
  }
  const los = (s, a, b) => rayWall(s, a.x, a.y, b.x, b.y) < 0;

  function collide(s, e) {
    for (let it = 0; it < 2; it++)
      for (const w of wallsNear(s, e.x - e.r, e.y - e.r, e.x + e.r, e.y + e.r)) {
        const cx = clamp(e.x, w.x, w.x + w.w), cy = clamp(e.y, w.y, w.y + w.h);
        const dx = e.x - cx, dy = e.y - cy, d2 = dx * dx + dy * dy;
        if (d2 >= e.r * e.r) continue;
        if (d2 > 1e-6) { const d = Math.sqrt(d2), p = e.r - d; e.x += dx / d * p; e.y += dy / d * p; }
        else {
          const l = e.x - w.x, r = w.x + w.w - e.x, t = e.y - w.y, b = w.y + w.h - e.y, m = Math.min(l, r, t, b);
          if (m === l) e.x = w.x - e.r; else if (m === r) e.x = w.x + w.w + e.r; else if (m === t) e.y = w.y - e.r; else e.y = w.y + w.h + e.r;
        }
      }
  }
  function freeSpot(s, x, y, r) {
    for (const w of wallsNear(s, x - r, y - r, x + r, y + r))
      if (x + r > w.x && x - r < w.x + w.w && y + r > w.y && y - r < w.y + w.h) return false;
    return x > r && y > r && x < s.map.w - r && y < s.map.h - r;
  }
  function gridAdd(s, i) {
    const w = s.map.walls[i], g = s._grid;
    for (let cx = Math.floor(w.x / CELL); cx <= Math.floor((w.x + w.w) / CELL); cx++)
      for (let cy = Math.floor(w.y / CELL); cy <= Math.floor((w.y + w.h) / CELL); cy++) { const k = cx + ',' + cy; let l = g.get(k); if (!l) g.set(k, l = []); l.push(i); }
  }
  function mkCont(s, kind, x, y) { return { id: s.nextId++, kind, x, y, searched: false }; }
  Object.assign(PART, { C, D2R, WT, clamp, collide, freeSpot, grid, gridAdd, los, mkCont, pick, rayWall, rayWallAll, ri, rnd, rr, segAABB, segCircle, wallsNear });
})();
