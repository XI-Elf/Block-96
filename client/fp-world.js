// First-person view, part 1: the 3D world (three.js, WebGL). Static city geometry in chunks, ground tiles, doors, containers,
// actors, cars, bullets and effects. Reads the simulation state only; never writes it.
// Units: world px (10 px = 1 m) in the simulation; metres in the 3D scene. Scene axes: X = world x, Z = world y, Y = up.
// Part of the client split (internal shared registry window.WL_CLIENT_INTERNAL). Load order: after client/render.js.
'use strict';
(function () {
  const PART = (window.WL_CLIENT_INTERNAL = window.WL_CLIENT_INTERNAL || {});
  const CS = (PART.G = PART.G || {});
  const T = window.THREE;
  if (!T) return; // no three.js: the isometric renderer stays in charge (see client/fp.js)
  const { C, TEX, hsh } = PART;
  const bakeTile = (...a) => PART.bakeTile(...a);
  const P = 10, m = (v) => v / P;
  const CHUNK = 480;            // world px per geometry chunk (48 m)
  const TILE = 400;             // world px per ground tile (same tiles as the isometric ground, client/ground.js)
  const FLH = 2.8;              // storey height of the playable first floor, m

  // ---------------------------------------------------------------- materials and textures
  const texCache = {};
  // v87: painted versions of the building textures, 3D view only (assets/painted/, see its README). The iso view keeps assets/*.png.
  // ?paint=0 turns off the painted look (frame filter and these textures) and falls back to the old tiles.
  const PAINTED = ['wall', 'wall_panel_grey', 'wall_brick', 'wall_stucco', 'concrete', 'rust', 'roof', 'floor', 'floor_linoleum', 'floor_parquet', 'floor_tile'];
  const PTEX = {}, PFAIL = {};
  const usePainted = () => !!(PART.FPPAINT && PART.FPPAINT.enabled);
  function loadPainted() {
    if (!usePainted() || loadPainted.done || typeof Image === 'undefined') return; loadPainted.done = true;
    for (const n of PAINTED) { const im = new Image(); im.onload = () => { PTEX[n] = im; bindTextures(); }; im.onerror = () => { PFAIL[n] = true; bindTextures(); }; im.src = (window.B96_ASSET_BASE || 'assets/') + 'painted/' + n + '.png'; }
  }
  function tex(name, repeatM) { // repeating texture: painted image when on and loaded, else client/ground.js TEX; null until an image has loaded
    if (texCache[name]) return texCache[name];
    const wantP = usePainted() && PAINTED.includes(name) && !PFAIL[name];
    const im = wantP ? PTEX[name] : TEX[name]; if (!im) return null; // wait for the painted image rather than flash the old one
    const t = new T.Texture(im); t.wrapS = t.wrapT = T.RepeatWrapping; t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; t.needsUpdate = true; t.userData.rep = repeatM || 3;
    if (wantP) t.generateMipmaps = true;
    return (texCache[name] = t);
  }
  const MAT = {};
  const lam = (o) => new T.MeshLambertMaterial(Object.assign({ side: T.DoubleSide }, o));
  function materials() {
    if (MAT.plain) return MAT;
    MAT.plain = lam({ vertexColors: true });
    for (const n of ['wall', 'wall_panel_grey', 'wall_panel_ochre', 'wall_brick', 'wall_stucco', 'concrete', 'rust', 'roof', 'floor', 'floor_linoleum', 'floor_parquet', 'floor_tile', 'asphalt']) MAT['t_' + n] = lam({ vertexColors: true, userData: { tex: n } });
    MAT.glass = new T.MeshLambertMaterial({ color: 0x1c2a36, transparent: true, opacity: 0.38, depthWrite: false, side: T.DoubleSide });
    MAT.glassLit = new T.MeshBasicMaterial({ color: 0xffc27a, transparent: true, opacity: 0.9, side: T.DoubleSide, fog: true });
    MAT.lampHead = new T.MeshBasicMaterial({ color: 0xffd9a0 });
    MAT.door = lam({ color: 0x6b5a46 });
    MAT.cont = lam({ vertexColors: false });
    return MAT;
  }
  function bindTextures() { // textures arrive asynchronously: attach them to the materials once loaded
    loadPainted();
    for (const k in MAT) { const M = MAT[k], n = M.userData && M.userData.tex; if (!n || M.map) continue; const t = tex(n); if (t) { M.map = t; M.needsUpdate = true; } }
  }

  // ---------------------------------------------------------------- geometry builder (one merged mesh per material per chunk)
  class GB {
    constructor() { this.p = []; this.n = []; this.u = []; this.c = []; }
    quad(a, b, c, d, nx, ny, nz, uv, col) { // a b c d: [x,y,z] counter-clockwise; uv: 8 numbers
      const P = this.p, N = this.n, U = this.u, Cc = this.c;
      for (const v of [a, b, c, a, c, d]) P.push(v[0], v[1], v[2]);
      if (col.length) { for (const i of [0, 1, 2, 0, 2, 3]) { const q = col[i]; N.push(nx, ny, nz); Cc.push(q.r, q.g, q.b); } } // per-corner colours
      else for (let i = 0; i < 6; i++) { N.push(nx, ny, nz); Cc.push(col.r, col.g, col.b); }
      U.push(uv[0], uv[1], uv[2], uv[3], uv[4], uv[5], uv[0], uv[1], uv[4], uv[5], uv[6], uv[7]);
    }
    // vertical wall face between ground points (x0,z0)->(x1,z1), from y0 to y1; texture in metres / rep
    wall(x0, z0, x1, z1, y0, y1, col, rep, cx, cz) {
      const L = Math.hypot(x1 - x0, z1 - z0); if (L < 1e-4 || y1 - y0 < 1e-4) return;
      let nx = (z1 - z0) / L, nz = -(x1 - x0) / L; if (cx != null && (nx * ((x0 + x1) / 2 - cx) + nz * ((z0 + z1) / 2 - cz)) < 0) { nx = -nx; nz = -nz; }
      const r = rep || 3, u0 = (x0 * 0.37 + z0 * 0.61) / r % 1, u1 = u0 + L / r, v0 = y0 / r, v1 = y1 / r;
      // cheap contact shadow: a wall that stands on the floor is darker at its foot (reads depth without real shadows)
      let cc = col; if (y0 < 0.05) { const lo = col.clone().multiplyScalar(0.45), mid = y1 > 1.2 ? col : col.clone().multiplyScalar(0.45 + 0.55 * Math.min(1, y1 / 1.2)); cc = [lo, lo, mid, mid]; }
      this.quad([x0, y0, z0], [x1, y0, z1], [x1, y1, z1], [x0, y1, z0], nx, 0, nz, [u0, v0, u1, v0, u1, v1, u0, v1], cc);
    }
    // horizontal polygon at height y (ear-clipped); pts: [{x,z}]
    flat(pts, y, col, rep, down) {
      if (pts.length < 3) return; const v2 = pts.map(q => new T.Vector2(q.x, q.z)); let tri;
      try { tri = T.ShapeUtils.triangulateShape(v2, []); } catch (e) { return; }
      const r = rep || 3;
      for (const t of tri) { const a = pts[t[0]], b = pts[t[1]], c = pts[t[2]];
        for (const v of [a, b, c]) { this.p.push(v.x, y, v.z); this.n.push(0, down ? -1 : 1, 0); this.u.push(v.x / r, v.z / r); this.c.push(col.r, col.g, col.b); } }
    }
    // oriented box: ground corners (4 points, metres), y0..y1, with top (and optional bottom)
    box(cs, y0, y1, col, rep, top) {
      const cx = (cs[0].x + cs[1].x + cs[2].x + cs[3].x) / 4, cz = (cs[0].z + cs[1].z + cs[2].z + cs[3].z) / 4;
      for (let i = 0; i < 4; i++) { const a = cs[i], b = cs[(i + 1) % 4]; this.wall(a.x, a.z, b.x, b.z, y0, y1, col, rep, cx, cz); }
      if (top !== false) this.flat(cs, y1, top && top.r != null ? top : col, rep);
    }
    mesh(mat) {
      if (!this.p.length) return null; const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(this.n, 3));
      g.setAttribute('uv', new T.Float32BufferAttribute(this.u, 2)); g.setAttribute('color', new T.Float32BufferAttribute(this.c, 3));
      g.computeBoundingSphere(); const me = new T.Mesh(g, mat); me.matrixAutoUpdate = false; return me;
    }
  }
  const colCache = new Map();
  const col = (hex, k) => { const key = hex + '|' + (k || 1); let c = colCache.get(key); if (!c) { c = new T.Color(hex); if (k && k !== 1) c.multiplyScalar(k); colCache.set(key, c); } return c; };

  // ground corners of a wall cell, in metres
  function corners(w) {
    if (w.or && w.or.length === 4) return w.or.map(q => ({ x: m(q.x), z: m(q.y) }));
    const x = w._ox != null ? w._ox : w.x, y = w._oy != null ? w._oy : w.y;
    return [{ x: m(x), z: m(y) }, { x: m(x + w.w), z: m(y) }, { x: m(x + w.w), z: m(y + w.h) }, { x: m(x), z: m(y + w.h) }];
  }
  const centre = (w) => { if (w.or) { let x = 0, y = 0; for (const q of w.or) { x += q.x; y += q.y; } return { x: x / 4, y: y / 4 }; } const x = w._ox != null ? w._ox : w.x, y = w._oy != null ? w._oy : w.y; return { x: x + w.w / 2, y: y + w.h / 2 }; };

  // ---------------------------------------------------------------- world index (rebuilt when a new world object appears)
  const W3 = { s: null, chunks: new Map(), bld: new Map(), lamps: [], doorsBy: new Map(), contBy: new Map(), group: null, tiles: new Map(), base: null };
  const BCOL = { panel: '#e2e4e2', house: '#e8d4c4', shed: '#c4c4bc', garage_row: '#cfd3d4', booth: '#d8c8ae', civic: '#f0e8d8', warehouse: '#c8ccc8', industrial: '#c0c6c2', barrier: '#c4c8d0' }; // tints over the facade textures
  const BTEX = { panel: 't_wall_panel_grey', house: 't_wall_brick', civic: 't_wall_stucco', garage_row: 't_concrete', warehouse: 't_concrete', industrial: 't_rust', shed: 't_wall', booth: 't_wall_stucco' };
  const FTEX = { panel: 't_floor_linoleum', house: 't_floor_parquet', civic: 't_floor_tile', garage_row: 't_concrete', warehouse: 't_concrete', industrial: 't_concrete' };
  const floorsOf = (b) => Math.max(1, Math.round((b.h || 3) / 2.9));
  function bucket(map, x, y, v) { const k = Math.floor(x / CHUNK) + ',' + Math.floor(y / CHUNK); let l = map.get(k); if (!l) map.set(k, l = []); l.push(v); }

  function index(s) {
    reset();
    W3.s = s; const walls = s.map.walls, CT = s.map.city;
    W3.wallsBy = new Map(); W3.doorsBy = new Map(); W3.contBy = new Map(); W3.bldBy = new Map(); W3.lamps = [];
    if (CT) for (const b of CT.buildings) { W3.bld.set(b.id, b); bucket(W3.bldBy, b.c.x, b.c.y, b); }
    const bg = new GB();
    for (const w of walls) {
      if (w.kind === 'water') continue;
      if (w.kind === 'car' && CT) continue; // parked cars are drawn from s.cars
      const c = centre(w);
      if (w.kind === 'border') { bg.box(corners(w), 0, 2.2, col('#7d858a'), 3, col('#a0a7ab')); continue; } // perimeter: one long concrete fence mesh
      bucket(W3.wallsBy, c.x, c.y, w);
      if (w.kind === 'door') bucket(W3.doorsBy, c.x, c.y, w);
      if (w.kind === 'lamp') W3.lamps.push({ w, x: (w.light2D && w.light2D.position ? w.light2D.position.x : c.x), y: (w.light2D && w.light2D.position ? w.light2D.position.y : c.y), dx: w.light2D && w.light2D.direction ? w.light2D.direction.x : 0, dy: w.light2D && w.light2D.direction ? w.light2D.direction.y : 1, px: c.x, py: c.y });
    }
    for (const c of s.containers) if (c.kind !== 'car') bucket(W3.contBy, c.x, c.y, c);
    W3.base = CT ? null : s.map;
    materials(); W3.borders = bg.mesh(MAT.t_concrete); if (W3.borders) W3.group.add(W3.borders);
  }
  function reset() {
    for (const ch of W3.chunks.values()) dropChunk(ch); W3.chunks.clear(); W3.bld.clear();
    for (const t of W3.tiles.values()) dropTile(t); W3.tiles.clear();
    if (W3.baseGround) { W3.group.remove(W3.baseGround); W3.baseGround.geometry.dispose(); W3.baseGround.material.map && W3.baseGround.material.map.dispose(); W3.baseGround = null; }
    if (W3.borders) { W3.group.remove(W3.borders); W3.borders.geometry.dispose(); W3.borders = null; }
  }
  function dropChunk(ch) { for (const me of ch.meshes) { W3.group.remove(me); me.geometry.dispose(); } }
  function dropTile(t) { W3.group.remove(t.mesh); t.mesh.geometry.dispose(); t.mesh.material.map && t.mesh.material.map.dispose(); t.mesh.material.dispose(); }

  // ---------------------------------------------------------------- chunk geometry
  function buildChunk(key) {
    materials();
    const g = {}, gb = (k) => g[k] || (g[k] = new GB());
    const s = W3.s, CT = s.map.city;
    for (const w of W3.wallsBy.get(key) || []) addWall(w, gb, CT);
    for (const b of (W3.bldBy && W3.bldBy.get(key)) || []) addBuilding(b, gb);
    if (!CT && key === '0,0') for (const b of s.map.blds || []) { // shelter house: flat roof and ceiling at 3 m
      const pts = [{ x: m(b.x), z: m(b.y) }, { x: m(b.x + b.w), z: m(b.y) }, { x: m(b.x + b.w), z: m(b.y + b.h) }, { x: m(b.x), z: m(b.y + b.h) }];
      gb('plain').flat(pts, 3.0, col('#d9e2e8'), 3); gb('plain').flat(pts, 2.98, col('#4a5058'), 3, true); gb('t_floor').flat(pts, 0.02, col('#6a6056'), 2);
    }
    const meshes = [];
    for (const k in g) { const me = g[k].mesh(MAT[k]); if (me) { if (k === 'glass') me.renderOrder = 2; W3.group.add(me); meshes.push(me); } }
    return { key, meshes };
  }
  function addBuilding(b, gb) {
    const H = b.h || 3, poly = b.poly.map(q => ({ x: m(q.x), z: m(q.y) }));
    gb('t_roof').flat(poly, H, col('#cfd8de'), 4); // flat roof under snow
    gb('plain').flat(poly, H - 0.02, col('#3c4248'), 4, true);
    if (b.inner) {
      const inner = b.inner.map(q => ({ x: m(q.x), z: m(q.y) })), fl = floorsOf(b), ch = Math.min(H, fl > 1 ? H / fl : H);
      gb(FTEX[b.kind] || 't_floor').flat(inner, 0.03, col(b.kind === 'house' ? '#8a7360' : '#7d7a72'), 2);
      gb('plain').flat(inner, ch - 0.02, col('#cfccc4'), 3, true); // ceiling of the playable first floor (whitewash)
    }
  }
  function addWall(w, gb, CT) {
    const k = w.kind, cs = corners(w), b = w.bid != null ? W3.bld.get(w.bid) : (w.inb != null ? W3.bld.get(w.inb) : null);
    const H = b ? (b.h || 3) : 3, fl = b ? floorsOf(b) : 1, fh = H / fl, tint = b ? (BCOL[b.kind] || '#a8a8a0') : '#8a949a';
    const bt = b ? (BTEX[b.kind] || 't_wall') : 't_wall';
    if (k === 'bldg') { gb(bt).box(cs, 0, H, col(tint, 0.95 + 0.1 * hsh(w.bid | 0, 3)), 3, false); return; }
    if (k === 'win') {
      for (let f = 0; f < fl; f++) {
        const y0 = f * fh, sill = y0 + 0.9, top = y0 + Math.min(2.1, fh - 0.35);
        gb(bt).box(cs, y0, sill, col(tint), 3, false); gb(bt).box(cs, top, y0 + fh, col(tint), 3, false);
        gb('plain').box(cs, sill - 0.04, sill, col('#d7dde0'), 3); // snowy sill
        const lit = f > 0 && hsh((w.bid | 0) * 7 + f, Math.round(w.x)) < 0.22;
        thinPane(gb(lit ? 'glassLit' : 'glass'), cs, sill, top);
      }
      return;
    }
    if (k === 'door') { // lintel only: the door leaf is dynamic (drawDoors)
      const top = b ? Math.min(2.2, fh - 0.2) : 2.2, hh = w.inb != null && w.bid == null ? Math.min(H, FLH) : H;
      if (hh > top) gb(w.bid != null ? bt : 'plain').box(cs, top, w.bid != null ? H : Math.min(H, fl > 1 ? fh : H), col(w.bid != null ? tint : '#b9b4a8'), 3, false);
      return;
    }
    if (k === 'wall') {
      if (w.inb != null || w.part) { const hh = fl > 1 ? fh : H, WP = ['#d8cdb4', '#c4d0c6', '#d6c2b2', '#c9cdd6', '#e0d8c6']; gb('t_wall_stucco').box(cs, 0, hh, col(WP[Math.floor(hsh(w.inb | 0, 9) * WP.length)]), 2.2, false); return; } // interior partitions: plaster / old wallpaper tints
      const hh = w.low ? 1.2 : 3.0; gb('t_concrete').box(cs, 0, hh, col(w.col || '#7d8a90'), 3, col('#d0d8dc')); return;
    }
    if (k === 'furn') { const hh = Math.max(0.15, w.fh || 0.8); gb('plain').box(cs, 0, hh, col(w.col || '#6a5a48', 0.85)); return; }
    if (k === 'tree') return tree(gb('plain'), centre(w), w);
    if (k === 'lamp') return lamp(gb, centre(w), w);
    if (k === 'pole') { const c = centre(w); post(gb('plain'), m(c.x), m(c.y), 0.12, 8.5, col('#4a3c2e')); return; }
    if (k === 'car') { gb('plain').box(cs, 0.2, 1.2, col(w.col || '#7a4a3a')); return; } // shelter: a parked wreck
    const HK = { rack: 2.2, crate: 1.1, block: 1.0, stop: 2.8 }, hh = HK[k] != null ? HK[k] : (w.low ? 1.2 : 3.0);
    gb(k === 'block' ? 't_concrete' : 'plain').box(cs, 0, hh, col(w.col && w.col[0] === '#' && k !== 'block' ? w.col : '#7d858a'), 3, col('#d0d8dc'));
  }
  function thinPane(g, cs, y0, y1) { // glass in the middle of the wall cell
    const mid = (a, b) => ({ x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 });
    const L0 = Math.hypot(cs[1].x - cs[0].x, cs[1].z - cs[0].z), L1 = Math.hypot(cs[2].x - cs[1].x, cs[2].z - cs[1].z);
    const [a, b] = L0 >= L1 ? [mid(cs[0], cs[3]), mid(cs[1], cs[2])] : [mid(cs[0], cs[1]), mid(cs[3], cs[2])];
    g.wall(a.x, a.z, b.x, b.z, y0, y1, col('#ffffff'), 3);
  }
  function post(g, x, z, r, h, c) { g.box([{ x: x - r, z: z - r }, { x: x + r, z: z - r }, { x: x + r, z: z + r }, { x: x - r, z: z + r }], 0, h, c); }
  function tree(g, c, w) {
    const x = m(c.x), z = m(c.y), hs = hsh(Math.round(c.x), Math.round(c.y)), H = 5 + hs * 4;
    post(g, x, z, 0.16, H * 0.55, col('#3b3128'));
    const N = 7;
    for (let l = 0; l < 3; l++) { // bare winter crown: three stacked cones, dark with snow
      const y0 = H * (0.35 + l * 0.18), y1 = y0 + H * 0.35, R = (1.6 - l * 0.4) * (0.8 + hs * 0.4), cc = l === 2 ? col('#c9d3d8') : col('#2e3a33');
      for (let i = 0; i < N; i++) { const a0 = i / N * 6.283, a1 = (i + 1) / N * 6.283, p0 = [x + Math.cos(a0) * R, y0, z + Math.sin(a0) * R], p1 = [x + Math.cos(a1) * R, y0, z + Math.sin(a1) * R], tp = [x, y1, z];
        const nx = Math.cos((a0 + a1) / 2), nz = Math.sin((a0 + a1) / 2); g.quad(p0, p1, tp, tp, nx, 0.5, nz, [0, 0, 1, 0, 0.5, 1, 0.5, 1], cc); }
    }
  }
  function lamp(gb, c, w) {
    const x = m(c.x), z = m(c.y), L = w.light2D || {}, d = L.direction || { x: 0, y: 1 }, dl = Math.hypot(d.x, d.y) || 1, dx = d.x / dl, dz = d.y / dl;
    post(gb('plain'), x, z, 0.09, 7.6, col('#3c444a'));
    const hx = x + dx * 1.3, hz = z + dz * 1.3, g = gb('plain');
    g.box([{ x: x - 0.05, z: z - 0.05 }, { x: hx + 0.05, z: z - 0.05 }, { x: hx + 0.05, z: hz + 0.05 }, { x: x - 0.05, z: hz + 0.05 }].map((q, i) => i % 3 === 0 ? q : q), 7.45, 7.55, col('#3c444a'));
    gb('lampHead').box([{ x: hx - 0.25, z: hz - 0.12 }, { x: hx + 0.25, z: hz - 0.12 }, { x: hx + 0.25, z: hz + 0.12 }, { x: hx - 0.25, z: hz + 0.12 }], 7.3, 7.45, col('#ffffff'));
  }

  // ---------------------------------------------------------------- ground
  function groundTile(tx, ty) {
    const cv = bakeTile(tx, ty); if (!cv || cv._plain) return null;
    const t = new T.CanvasTexture(cv); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; t.generateMipmaps = true;
    const me = new T.Mesh(new T.PlaneGeometry(m(TILE), m(TILE)), new T.MeshLambertMaterial({ map: t }));
    me.rotation.x = -Math.PI / 2; me.position.set(m(tx * TILE + TILE / 2), 0, m(ty * TILE + TILE / 2)); me.updateMatrix(); me.matrixAutoUpdate = false;
    W3.group.add(me); return { mesh: me, used: 0 };
  }
  function baseGround() {
    const g = CS.ground; if (!g || !g.getContext) return;
    const t = new T.CanvasTexture(g); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8;
    const s = W3.s, me = new T.Mesh(new T.PlaneGeometry(m(s.map.w), m(s.map.h)), new T.MeshLambertMaterial({ map: t }));
    me.rotation.x = -Math.PI / 2; me.position.set(m(s.map.w / 2), 0, m(s.map.h / 2)); W3.group.add(me); W3.baseGround = me;
  }

  // ---------------------------------------------------------------- per-frame streaming of chunks and tiles around the eye
  function stream(px, py, budgetMs) {
    const s = W3.s, t0 = performance.now();
    bindTextures();
    if (!s.map.city) { if (!W3.baseGround) baseGround(); }
    // chunks: nearest first, a small time budget per frame
    const R = 1900, cx0 = Math.floor((px - R) / CHUNK), cx1 = Math.floor((px + R) / CHUNK), cy0 = Math.floor((py - R) / CHUNK), cy1 = Math.floor((py + R) / CHUNK), want = [];
    for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) { const d = Math.hypot((cx + 0.5) * CHUNK - px, (cy + 0.5) * CHUNK - py); if (d < R + CHUNK * 0.7) want.push([d, cx + ',' + cy]); }
    want.sort((a, b) => a[0] - b[0]); const keep = new Set(want.map(w => w[1]));
    for (const [k, ch] of W3.chunks) if (!keep.has(k) && Math.hypot((+k.split(',')[0] + 0.5) * CHUNK - px, (+k.split(',')[1] + 0.5) * CHUNK - py) > R + CHUNK * 2) { dropChunk(ch); W3.chunks.delete(k); }
    for (const [, k] of want) { if (W3.chunks.has(k)) continue; if (performance.now() - t0 > budgetMs && W3.chunks.size > 4) break; W3.chunks.set(k, buildChunk(k)); }
    // ground tiles (city): radius 160 m, one bake per frame (bakes are 10-40 ms)
    if (s.map.city) {
      const RT = 1600, tx0 = Math.max(0, Math.floor((px - RT) / TILE)), tx1 = Math.min(Math.floor((s.map.w - 1) / TILE), Math.floor((px + RT) / TILE)), ty0 = Math.max(0, Math.floor((py - RT) / TILE)), ty1 = Math.min(Math.floor((s.map.h - 1) / TILE), Math.floor((py + RT) / TILE));
      let best = null, bd = 1e9; const keepT = new Set();
      for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) { const d = Math.hypot((tx + 0.5) * TILE - px, (ty + 0.5) * TILE - py); if (d > RT + TILE) continue; const k = tx + ',' + ty; keepT.add(k); if (!W3.tiles.has(k) && d < bd) { bd = d; best = [tx, ty, k]; } }
      for (const [k, t] of W3.tiles) if (!keepT.has(k)) { dropTile(t); W3.tiles.delete(k); }
      if (best && (performance.now() - t0 < budgetMs + 6 || bd < TILE)) { const t = groundTile(best[0], best[1]); if (t) W3.tiles.set(best[2], t); }
    }
  }

  // ---------------------------------------------------------------- dynamic: doors, containers
  const box1 = new T.BoxGeometry(1, 1, 1); box1.translate(0, 0.5, 0);
  const dummy = new T.Object3D();
  function rectXf(cs) { // oriented rectangle -> centre, long side, short side, angle
    const L0 = Math.hypot(cs[1].x - cs[0].x, cs[1].z - cs[0].z), L1 = Math.hypot(cs[2].x - cs[1].x, cs[2].z - cs[1].z);
    const cx = (cs[0].x + cs[2].x) / 2, cz = (cs[0].z + cs[2].z) / 2;
    return L0 >= L1 ? { cx, cz, L: L0, t: L1, a: Math.atan2(cs[1].z - cs[0].z, cs[1].x - cs[0].x) } : { cx, cz, L: L1, t: L0, a: Math.atan2(cs[2].z - cs[1].z, cs[2].x - cs[1].x) };
  }
  let doorMesh = null, contMesh = null;
  function dynamicInit() {
    materials();
    doorMesh = new T.InstancedMesh(box1, MAT.door, 1500); doorMesh.frustumCulled = false; W3.group.add(doorMesh);
    contMesh = new T.InstancedMesh(box1, new T.MeshLambertMaterial({ color: 0xffffff }), 1500); contMesh.frustumCulled = false; W3.group.add(contMesh);
  }
  const CONT = { crate: [4.6, 4, 0.9, '#7a5632'], locker: [3.4, 3, 1.8, '#4a6272'], bin: [3.8, 3.4, 1.1, '#2f5a43'], garage: [5.2, 3.2, 0.9, '#5a3a30'], entrance: [6.5, 1.3, 1.6, '#5f7686'], body: [9, 3, 0.22, '#2a1420'] };
  const tmpC = new T.Color();
  function nearKeys(px, py, R) { const out = []; for (let cy = Math.floor((py - R) / CHUNK); cy <= Math.floor((py + R) / CHUNK); cy++) for (let cx = Math.floor((px - R) / CHUNK); cx <= Math.floor((px + R) / CHUNK); cx++) out.push(cx + ',' + cy); return out; }
  function drawDoors(px, py) {
    let n = 0;
    for (const k of nearKeys(px, py, 600)) for (const w of W3.doorsBy.get(k) || []) {
      if (w._ox != null || n >= 1500) continue; // moved away = open
      const b = w.bid != null ? W3.bld.get(w.bid) : null, x = rectXf(corners(w)), h = b ? Math.min(2.2, (b.h / floorsOf(b)) - 0.2) : 2.2;
      dummy.position.set(x.cx, 0, x.cz); dummy.rotation.set(0, -x.a, 0); dummy.scale.set(x.L, h, Math.max(0.06, x.t * 0.6)); dummy.updateMatrix(); doorMesh.setMatrixAt(n++, dummy.matrix);
    }
    doorMesh.count = n; doorMesh.instanceMatrix.needsUpdate = true;
  }
  // v87: crates, lockers and bins use their 3D model (client/fp-models.js) when it has loaded: one instanced mesh per kind,
  // the model fitted into the same footprint and height as the box it replaces. Other kinds stay boxes.
  const MODEL_CONT = ['crate', 'locker', 'bin'], contModel = {};
  function contModelMesh(kind) {
    if (kind in contModel) return contModel[kind];
    const G = PART.FPM && PART.FPM.geometry(kind); if (!G) return null;
    const g = G.geo.clone(); g.computeBoundingBox(); const bb = g.boundingBox, sz = bb.getSize(new T.Vector3());
    g.translate(-(bb.min.x + bb.max.x) / 2, -bb.min.y, -(bb.min.z + bb.max.z) / 2); g.scale(1 / Math.max(1e-6, sz.x), 1 / Math.max(1e-6, sz.y), 1 / Math.max(1e-6, sz.z)); // unit box, like box1
    const mat = G.mat.clone(); const me = new T.InstancedMesh(g, mat, 1500); me.frustumCulled = false; me.count = 0; W3.group.add(me);
    return (contModel[kind] = me);
  }
  function drawContainers(px, py, p) {
    let n = 0; const cnt = {};
    for (const k of nearKeys(px, py, 700)) for (const c of W3.contBy.get(k) || []) {
      if (n >= 1500) break; const S = CONT[c.kind] || [4.5, 4, 0.9, '#6a5a48'], a = c.ang || 0;
      const mm = MODEL_CONT.includes(c.kind) ? contModelMesh(c.kind) : null, i = mm ? (cnt[c.kind] = (cnt[c.kind] || 0)) : n;
      if (mm && i >= 1500) continue;
      dummy.position.set(m(c.x), 0, m(c.y)); dummy.rotation.set(0, -a, 0); dummy.scale.set(m(S[0] * 2), S[2], m(S[1] * 2)); dummy.updateMatrix(); (mm || contMesh).setMatrixAt(i, dummy.matrix);
      const near = !c.searched && Math.hypot(c.x - p.x, c.y - p.y) < 60;
      if (mm) tmpC.set('#ffffff'); else tmpC.set(S[3]);
      if (c.searched) tmpC.multiplyScalar(0.55); else if (near) tmpC.lerp(new T.Color('#ffb23d'), 0.35 + 0.15 * Math.sin(performance.now() / 250));
      (mm || contMesh).setColorAt(i, tmpC); if (mm) cnt[c.kind]++; else n++;
    }
    contMesh.count = n; contMesh.instanceMatrix.needsUpdate = true; if (contMesh.instanceColor) contMesh.instanceColor.needsUpdate = true;
    for (const kind of MODEL_CONT) { const mm = contModel[kind]; if (!mm) continue; mm.count = cnt[kind] || 0; mm.instanceMatrix.needsUpdate = true; if (mm.instanceColor) mm.instanceColor.needsUpdate = true; }
  }

  // ---------------------------------------------------------------- actors: low-poly people and dogs built from boxes
  const actors = new Map();
  const partGeo = new T.BoxGeometry(1, 1, 1);
  function limb(mat, w, h, d, px, py, pz, pivotY) { // box hanging from a pivot (hip, shoulder)
    const piv = new T.Group(); piv.position.set(px, py, pz); const me = new T.Mesh(partGeo, mat); me.scale.set(w, h, d); me.position.y = pivotY != null ? pivotY : -h / 2; piv.add(me); return piv;
  }
  function look(a, isPlayer) { const L = window.WL_CHARS && WL_CHARS.look3d ? WL_CHARS.look3d(a, isPlayer) : null; return L || { style: a.faction === 'beasts' ? 'dog' : 'bandit', pal: { jacket: '#3a3440', pants: '#1c2026', skin: '#c9a98c', hatCol: '#222', boots: '#111', hat: 'bare', tall: 1 }, weapon: 'pistol' }; }
  // v87: a loaded model (client/fp-models.js) replaces the box figure; key 'ghoul' for ghouls (else 'human'), 'dog' for dogs
  function modelActor(key, L) {
    const FPM = PART.FPM; if (!FPM || !FPM.has(key)) return null;
    const I = FPM.instance(key, key === 'dog' ? null : L.pal && L.pal.jacket); if (!I) return null;
    const body = new T.Group(); body.add(I.g); const g = new T.Group(); g.add(body); if (L.pal && L.pal.tall && key !== 'dog') body.scale.setScalar(L.pal.tall);
    return { g, body, mats: I.mats, model: I, dog: key === 'dog', legs: [] };
  }
  function makeHuman(L) {
    { const R = modelActor(L.style === 'ghoul' && PART.FPM && PART.FPM.has('ghoul') ? 'ghoul' : 'human', L); if (R) return R; }
    const pal = L.pal, M = (c) => new T.MeshLambertMaterial({ color: c, emissive: 0x000000 });
    const mJ = M(pal.jacket || '#3a3440'), mP = M(pal.pants || '#1c2026'), mS = M(pal.skin || '#c9a98c'), mH = M(pal.hatCol || pal.hair || '#222'), mB = M(pal.boots || '#111'), mG = M('#16191d');
    const g = new T.Group(), k = pal.tall || 1, body = new T.Group(); g.add(body); body.scale.setScalar(k);
    const legL = limb(mP, 0.17, 0.86, 0.2, 0, 0.9, -0.11), legR = limb(mP, 0.17, 0.86, 0.2, 0, 0.9, 0.11);
    const torso = new T.Mesh(partGeo, mJ); torso.scale.set(0.28, 0.6, 0.46); torso.position.y = 1.2;
    const armL = limb(mJ, 0.13, 0.62, 0.13, 0, 1.46, -0.3), armR = limb(mJ, 0.13, 0.62, 0.13, 0, 1.46, 0.3);
    const head = new T.Mesh(partGeo, mS); head.scale.set(0.24, 0.26, 0.22); head.position.y = 1.66;
    const hat = new T.Mesh(partGeo, mH); hat.scale.set(0.27, pal.hat === 'bare' ? 0.06 : 0.12, 0.25); hat.position.y = pal.hat === 'bare' ? 1.79 : 1.82;
    const gun = new T.Mesh(partGeo, mG); gun.scale.set(L.weapon === 'pistol' ? 0.28 : 0.85, 0.08, 0.06); gun.position.set(0.42, 1.28, 0.12); gun.visible = !!L.weapon;
    for (const b of [legL.children[0], legR.children[0]]) { const boot = new T.Mesh(partGeo, mB); boot.scale.set(1.25, 0.12, 1.1); boot.position.y = -0.44; b.add(boot); }
    body.add(legL, legR, torso, armL, armR, head, hat, gun);
    return { g, body, legL, legR, armL, armR, gun, mats: [mJ, mP, mS, mH, mB], dog: false };
  }
  function makeDog(L) {
    { const R = modelActor('dog', L); if (R) return R; }
    const mat = new T.MeshLambertMaterial({ color: (L.pal && L.pal.jacket) || '#4a3f36', emissive: 0x000000 }), g = new T.Group(), body = new T.Group(); g.add(body);
    const torso = new T.Mesh(partGeo, mat); torso.scale.set(0.8, 0.32, 0.28); torso.position.y = 0.55;
    const head = new T.Mesh(partGeo, mat); head.scale.set(0.3, 0.24, 0.2); head.position.set(0.5, 0.75, 0);
    const legs = []; for (const [x, z] of [[0.3, -0.1], [0.3, 0.1], [-0.3, -0.1], [-0.3, 0.1]]) { const l = limb(mat, 0.08, 0.42, 0.08, x, 0.44, z); legs.push(l); body.add(l); }
    body.add(torso, head);
    return { g, body, legs, mats: [mat], dog: true };
  }
  function actorRig(a, isPlayer) {
    const key = a.id != null ? a.id : a; let R = actors.get(key);
    if (R && R.obj !== a) { W3.group.remove(R.g); actors.delete(key); R = null; }
    if (!R) { const L = look(a, isPlayer); R = L.style === 'dog' ? makeDog(L) : makeHuman(L); R.obj = a; R.ph = hsh(typeof key === 'number' ? key : 7, 3) * 6; R.x = a.x; R.y = a.y; R.sp = 0; R.yaw = a.ang || 0; R.dead = 0; W3.group.add(R.g); actors.set(key, R); }
    R.seen = true; return R;
  }
  function poseActor(R, a, dt, isPlayer) {
    const mv = Math.hypot(a.x - R.x, a.y - R.y); R.ph += mv * 0.11; R.sp += ((mv > 0.15 ? 1 : 0) - R.sp) * Math.min(1, dt * 12); R.x = a.x; R.y = a.y;
    const want = isPlayer ? Math.atan2(a.ay - a.y, a.ax - a.x) : (typeof a.ang === 'number' ? a.ang : R.yaw);
    let d = want - R.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); R.yaw += d * Math.min(1, dt * 14);
    R.g.position.set(m(a.x), 0, m(a.y)); R.g.rotation.set(0, -R.yaw, 0);
    const sw = Math.sin(R.ph) * 0.55 * (0.15 + 0.85 * R.sp);
    if (R.model) return poseModel(R, a, dt, mv);
    if (R.dog) R.legs.forEach((l, i) => { l.rotation.z = (i % 2 ? sw : -sw); });
    else { R.legL.rotation.z = sw; R.legR.rotation.z = -sw; const armed = R.gun.visible; R.armL.rotation.z = armed ? 1.25 : -sw * 0.8; R.armR.rotation.z = armed ? 1.4 : sw * 0.8; R.armL.rotation.x = armed ? -0.35 : 0; R.armR.rotation.x = armed ? 0.1 : 0; }
    if (a.dead || a.hp <= 0) { R.dead = Math.min(1, R.dead + dt * 3); R.body.rotation.set(R.dead * Math.PI / 2, 0, 0); R.body.position.y = R.dead * 0.15; }
    const hf = a.hitFlash > 0 ? 1 : 0; for (const mt of R.mats) mt.emissive.setScalar(hf * 0.8);
  }
  function poseModel(R, a, dt, mv) { // model figure: animation by speed (walk / run), death clip, or a fall when there is none
    const I = R.model, dead = a.dead || a.hp <= 0, spd = mv / Math.max(1e-3, dt); // world px per second
    if (I.mixer) {
      if (dead) { if (!I.play('death')) { R.dead = Math.min(1, R.dead + dt * 3); R.body.rotation.set(R.dead * Math.PI / 2, 0, 0); } }
      else { const act = I.play(R.sp < 0.3 ? 'idle' : spd > 45 ? 'run' : 'walk'); if (act && act !== I.acts.idle) act.timeScale = Math.max(0.6, Math.min(1.6, spd / (spd > 45 ? 60 : 25))); if (!act) I.mixer.stopAllAction(); }
      I.mixer.update(dt);
    } else {
      if (dead) { R.dead = Math.min(1, R.dead + dt * 3); R.body.rotation.set(R.dead * Math.PI / 2, 0, 0); R.body.position.y = R.dead * 0.15; }
      else { R.body.position.y = Math.abs(Math.sin(R.ph)) * 0.04 * R.sp; R.body.rotation.z = Math.sin(R.ph) * 0.03 * R.sp; } // no clips: a small walking bob
    }
    const hf = a.hitFlash > 0 ? 0.8 : 0; for (const mt of R.mats) if (mt.emissive) mt.emissive.setScalar(hf);
  }
  function dropModels() { // a model finished loading: rebuild the figures that are on screen so they pick it up
    for (const R of actors.values()) W3.group.remove(R.g); actors.clear();
    for (const R of cars.values()) W3.group.remove(R.g); cars.clear();
  }
  function drawActors(list, dt) {
    for (const R of actors.values()) R.seen = false;
    for (const it of list) { const R = actorRig(it.a, it.pl); poseActor(R, it.a, dt, it.pl); }
    for (const [k, R] of actors) if (!R.seen) { W3.group.remove(R.g); actors.delete(k); }
  }

  // ---------------------------------------------------------------- cars
  const cars = new Map();
  const CAR_COL = ['#5a3a2c', '#3a4c5e', '#555e68', '#6a3030', '#3f5148', '#6b6a5a'];
  function makeCar(c) {
    if (PART.FPM && PART.FPM.has('car_' + (c.vt || 'sedan'))) { // v87: car model; paint colour multiplied in by the model's tint
      const I = PART.FPM.instance('car_' + (c.vt || 'sedan'), CAR_COL[(c.paint | 0) % CAR_COL.length]); const g = new T.Group(); g.add(I.g);
      return { g, model: I, mats: I.mats, base: I.mats.map(mt => mt.color.clone()) };
    }
    const Ty = window.B96_VEH ? B96_VEH.typeOf(c) : { L: 4.2, W: 1.7, H: 1.45 }, g = new T.Group();
    const paint = new T.MeshLambertMaterial({ color: CAR_COL[(c.paint | 0) % CAR_COL.length] }), dark = new T.MeshLambertMaterial({ color: 0x14181c }), glass = new T.MeshLambertMaterial({ color: 0x223040, transparent: true, opacity: 0.55 });
    const body = new T.Mesh(partGeo, paint); body.scale.set(Ty.L, Ty.H * 0.42, Ty.W); body.position.y = 0.3 + Ty.H * 0.21;
    const truck = c.vt === 'truck', van = c.vt === 'van';
    const cab = new T.Mesh(partGeo, glass); cab.scale.set(truck ? Ty.L * 0.28 : van ? Ty.L * 0.8 : Ty.L * 0.5, Ty.H * 0.42, Ty.W * 0.92); cab.position.set(truck ? Ty.L * 0.32 : van ? 0 : -Ty.L * 0.05, 0.3 + Ty.H * 0.63, 0);
    const roof = new T.Mesh(partGeo, paint); roof.scale.set(cab.scale.x * 0.96, 0.06, cab.scale.z * 0.98); roof.position.set(cab.position.x, cab.position.y + cab.scale.y / 2, 0);
    const snow = new T.Mesh(partGeo, new T.MeshLambertMaterial({ color: 0xdfe8ee })); snow.scale.set(roof.scale.x * 0.95, 0.05, roof.scale.z * 0.95); snow.position.set(roof.position.x, roof.position.y + 0.05, 0);
    g.add(body, cab, roof, snow);
    for (const [u, v] of [[0.33, -0.5], [0.33, 0.5], [-0.33, -0.5], [-0.33, 0.5]]) { const wh = new T.Mesh(partGeo, dark); wh.scale.set(0.62, 0.62, 0.2); wh.position.set(u * Ty.L, 0.31, v * Ty.W); g.add(wh); }
    const hl = new T.MeshBasicMaterial({ color: 0xfff2cc }); for (const v of [-0.33, 0.33]) { const h = new T.Mesh(partGeo, hl); h.scale.set(0.05, 0.12, 0.22); h.position.set(Ty.L / 2, 0.3 + Ty.H * 0.3, v * Ty.W); g.add(h); }
    return { g, paint, cab, roof, snow, body, hl };
  }
  function drawCars(s, px, py, driving, dt) {
    for (const R of cars.values()) R.seen = false;
    for (const c of s.cars || []) {
      if (Math.abs(c.x - px) > 1800 || Math.abs(c.y - py) > 1800) continue;
      let R = cars.get(c.id); if (!R || R.obj !== c) { if (R) W3.group.remove(R.g); R = makeCar(c); R.obj = c; cars.set(c.id, R); W3.group.add(R.g); }
      R.seen = true; R.g.position.set(m(c.x), 0, m(c.y)); R.g.rotation.set(0, -c.ang, 0);
      if (R.model) { const wr = c.state === 'wreck'; R.g.visible = driving !== c.id; R.mats.forEach((mt, i) => mt.color.copy(R.base[i]).multiplyScalar(wr ? 0.25 : 1)); continue; } // own car: the eye sits inside, the shell is hidden
      const wreck = c.state === 'wreck', inside = driving === c.id; R.paint.color.set(wreck ? '#1d1b1a' : CAR_COL[(c.paint | 0) % CAR_COL.length]);
      R.cab.visible = R.roof.visible = R.snow.visible = !inside; R.hl.color.set(c.driver != null && !wreck ? 0xfff2cc : 0x50504a);
    }
    for (const [k, R] of cars) if (!R.seen) { W3.group.remove(R.g); cars.delete(k); }
  }

  // ---------------------------------------------------------------- bullets, effects, fires, smoke, tripwires, snow
  let tracer = null, fxPool = [], fxTex = null, snow = null, wires = null;
  function glowTex() {
    if (fxTex) return fxTex; const cv = document.createElement('canvas'); cv.width = cv.height = 64; const g = cv.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,0.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    fxTex = new T.CanvasTexture(cv); return fxTex;
  }
  function fxInit() {
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(600 * 6), 3)); g.setAttribute('color', new T.BufferAttribute(new Float32Array(600 * 6), 3));
    tracer = new T.LineSegments(g, new T.LineBasicMaterial({ vertexColors: true, transparent: true, blending: T.AdditiveBlending, depthWrite: false })); tracer.frustumCulled = false; W3.group.add(tracer);
    const wg = new T.BufferGeometry(); wg.setAttribute('position', new T.BufferAttribute(new Float32Array(64 * 6), 3)); wires = new T.LineSegments(wg, new T.LineBasicMaterial({ color: 0xd2c8a0 })); wires.frustumCulled = false; W3.group.add(wires);
    const N = 1400, sp = new Float32Array(N * 3); for (let i = 0; i < N; i++) { sp[i * 3] = Math.random() * 40 - 20; sp[i * 3 + 1] = Math.random() * 14; sp[i * 3 + 2] = Math.random() * 40 - 20; }
    const sg = new T.BufferGeometry(); sg.setAttribute('position', new T.BufferAttribute(sp, 3));
    snow = new T.Points(sg, new T.PointsMaterial({ color: 0xe6f2ff, size: 0.04, map: glowTex(), transparent: true, opacity: 0.8, depthWrite: false })); snow.frustumCulled = false; W3.group.add(snow);
  }
  function sprite() { const sm = new T.SpriteMaterial({ map: glowTex(), transparent: true, depthWrite: false }), sp = new T.Sprite(sm); W3.group.add(sp); return sp; }
  const FXC = { smoke: '#96a4b4', casing: '#8a8fa0', chip: '#7b8a96', puff: '#8a84a8', boom: '#ffaa40', spark: null, flash: null, light: null, ring: null, arc: '#f4f2ff' };
  function drawFx(s, dt, cam) {
    // bullets
    const pa = tracer.geometry.attributes.position.array, ca = tracer.geometry.attributes.color.array; let n = 0;
    for (const b of s.bullets) { if (n >= 600) break; const x = m(b.x), z = m(b.y), k = 0.03, c = b.faction === 'players' ? [0.4, 1, 1.2] : [1.3, 0.35, 0.9];
      pa.set([x - m(b.vx) * k, 1.3, z - m(b.vy) * k, x, 1.3, z], n * 6); ca.set([0, 0, 0, c[0], c[1], c[2]], n * 6); n++; }
    tracer.geometry.setDrawRange(0, n * 2); tracer.geometry.attributes.position.needsUpdate = true; tracer.geometry.attributes.color.needsUpdate = true;
    // client effects (CS.fx, world px): same motion rules as the isometric renderer
    CS.fx = CS.fx.filter(f => (f.life -= dt) > 0);
    let i = 0; const X = s._x;
    const use = () => { const sp = fxPool[i] || (fxPool[i] = sprite()); i++; sp.visible = true; return sp; };
    for (const f of CS.fx) {
      const t = f.life / f.max, sp = use(), sm = sp.material; let y = 1.2, sc = 0.3, op = t, add = true, c = FXC[f.k] || f.color || '#ffffff';
      if (f.k === 'smoke') { f.x += f.vx * dt; f.y += f.vy * dt; f.vx *= 0.96; f.vy *= 0.96; sc = m(f.r + f.grow * (1 - t)) * 2.2; op = f.a0 * t * 2; add = false; y = 1.3 + (1 - t) * 0.6; }
      else if (f.k === 'casing') { f.vy += 260 * dt; f.x += f.vx * dt; f.y += f.vy * dt; f.vx *= 0.97; sc = 0.05; op = Math.min(1, t * 3); add = false; y = 0.2 + t * 1.0; }
      else if (f.k === 'chip') { f.x += f.vx * dt; f.y += f.vy * dt; f.vx *= 0.92; f.vy *= 0.92; sc = 0.06; add = false; y = 1.0; }
      else if (f.k === 'light') { sc = 6; op = 0.25 * t; y = 1.3; }
      else if (f.k === 'boom') { sc = m(f.r) * (0.6 + (1 - t)) * 2; op = 0.9 * t; y = 1; }
      else if (f.k === 'flash') { sc = 0.5 + (1 - t) * 0.4; y = 1.35; }
      else if (f.k === 'spark') { f.x += f.vx * dt; f.y += f.vy * dt; sc = 0.12; y = 1.1; }
      else if (f.k === 'ring') { sc = 1 + (1 - t) * 3; op = t * 0.5; y = 0.1; }
      else if (f.k === 'puff') { sc = 0.4 + (1 - t) * 0.6; op = t * 0.4; add = false; y = 0.2; }
      else if (f.k === 'arc') { sc = 1.2; op = t * 0.5; y = 1.2; }
      sp.position.set(m(f.x), y, m(f.y)); sp.scale.setScalar(sc); sm.color.set(c); sm.opacity = Math.max(0, Math.min(1, op)); sm.blending = add ? T.AdditiveBlending : T.NormalBlending;
    }
    const now = performance.now() / 1000;
    if (X) { // behavior/extras.js: fires, smoke screens, tripwires
      for (const fi of X.fires || []) for (let j = 0; j < 3; j++) { const sp = use(), ph = (now * 1.8 + j * 0.33) % 1; sp.position.set(m(fi.x) + Math.sin(now * 5 + j) * 0.2, 0.3 + ph * 1.5, m(fi.y)); sp.scale.setScalar(m(fi.r) * (1.6 - ph)); sp.material.color.set(j ? '#ff7a2a' : '#ffd27a'); sp.material.opacity = Math.min(1, fi.life / 2) * (1 - ph); sp.material.blending = T.AdditiveBlending; }
      for (const sm of X.smokes || []) for (let j = 0; j < 5; j++) { const sp = use(); sp.position.set(m(sm.x) + Math.sin(now * 0.7 + j * 2.1) * m(sm.r) * 0.4, 1 + j * 0.4, m(sm.y) + Math.cos(now * 0.6 + j * 1.7) * m(sm.r) * 0.4); sp.scale.setScalar(m(sm.r) * 2.2); sp.material.color.set('#a6abb0'); sp.material.opacity = Math.min(0.85, sm.life / 3); sp.material.blending = T.NormalBlending; }
    }
    for (const c of s.cars || []) { // burning cars and smoking wrecks
      const burn = c.state === 'burn', smoke = c.state === 'wreck' && c.smokeT > 0; if (!burn && !smoke) continue; if (Math.abs(c.x - cam.x) > 1500 || Math.abs(c.y - cam.y) > 1500) continue;
      for (let j = 0; j < 4; j++) { const sp = use(), ph = (now * (burn ? 2.2 : 0.7) + j * 0.37) % 1; sp.position.set(m(c.x) + Math.sin(now * 7 + j * 2.1) * 0.4, 1.2 + ph * (burn ? 2 : 4), m(c.y)); sp.scale.setScalar(burn ? 1.4 * (1.2 - ph) : 1 + ph * 2); sp.material.color.set(burn ? (j % 2 ? '#ff7a2a' : '#ffd27a') : '#2c2c30'); sp.material.opacity = burn ? 0.8 * (1 - ph) : 0.35 * (1 - ph); sp.material.blending = burn ? T.AdditiveBlending : T.NormalBlending; }
    }
    for (let j = i; j < fxPool.length; j++) fxPool[j].visible = false;
    // tripwires: visible from 7 m like the isometric hook
    const wa = wires.geometry.attributes.position.array; let nw = 0;
    if (X) for (const t of X.traps || []) { if (nw >= 64 || Math.hypot(t.x - cam.x, t.y - cam.y) > 70) continue; wa.set([m(t.x), 0.15, m(t.y), m(t.x + Math.cos(t.a) * 22), 0.15, m(t.y + Math.sin(t.a) * 22)], nw * 6); nw++; }
    wires.geometry.setDrawRange(0, nw * 2); wires.geometry.attributes.position.needsUpdate = true;
    // snowfall around the eye
    const sa = snow.geometry.attributes.position.array;
    for (let j = 0; j < sa.length; j += 3) { sa[j + 1] -= dt * (0.8 + (j % 7) * 0.12); sa[j] += dt * 0.25; if (sa[j + 1] < 0) { sa[j + 1] += 14; } if (sa[j] > 20) sa[j] -= 40; }
    snow.geometry.attributes.position.needsUpdate = true; snow.position.set(m(cam.x), 0, m(cam.y));
  }

  // ---------------------------------------------------------------- world markers: metro entrances, evacuation gate, shelter points
  const markers = new Map();
  function marker(key, colHex, kind) {
    let g = markers.get(key); if (g) { g.seen = true; return g; }
    g = new T.Group(); const mat = new T.MeshBasicMaterial({ color: colHex, transparent: true, opacity: 0.9, fog: false }), ring = new T.Mesh(new T.RingGeometry(0.9, 1, 40), mat);
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.04; g.add(ring);
    if (kind === 'arch') { const am = mat.clone(); am.opacity = 0.55; const arch = new T.Group(); for (const x of [-1, 1]) { const p = new T.Mesh(partGeo, am); p.scale.set(0.08, 3.4, 0.08); p.position.set(x, 1.7, 0); arch.add(p); } const top = new T.Mesh(partGeo, am); top.scale.set(2.08, 0.08, 0.08); top.position.y = 3.4; arch.add(top); g.add(arch); g.userData.arch = arch; g.userData.amat = am; }
    if (kind === 'box') { const b = new T.Mesh(partGeo, new T.MeshLambertMaterial({ color: 0x10161d, emissive: colHex, emissiveIntensity: 0.25 })); b.scale.set(1.2, 1.1, 0.8); b.position.y = 0.55; g.add(b); }
    g.userData.mat = mat; g.userData.ring = ring; g.seen = true; W3.group.add(g); markers.set(key, g); return g;
  }
  function drawMarkers(s, p) {
    const face = -(CS.fpYaw || 0) - Math.PI / 2; // arches turn to face the eye, so a post never blocks the view from the centre
    for (const g of markers.values()) g.seen = false;
    const t = performance.now() / 1000, base = s.mode === 'base', has = base || PART.S.invCount(p, C.EXTRACTION.keyItem) > 0, G = s.map.gate;
    if (G) { const g = marker('gate', 0x22f2ff, 'arch'); g.position.set(m(G.x), 0, m(G.y)); g.userData.ring.scale.setScalar(m(G.r)); g.userData.arch.scale.set(m(G.r), 1, 1); g.userData.amat.color.set(has ? '#22f2ff' : '#4a566c'); g.userData.mat.color.set(has ? '#22f2ff' : '#4a566c'); g.userData.mat.opacity = has ? 0.65 + 0.25 * Math.sin(t * 4) : 0.5; }
    if (!base) for (const n of s.map.nodes || []) { if (Math.hypot(n.x - p.x, n.y - p.y) > 2000) continue; const g = marker('n' + n.id, 0xb6ff3d, 'arch'); g.position.set(m(n.x), 0, m(n.y)); const rr = Math.max(2.6, m(n.r) * 0.55); g.userData.ring.scale.setScalar(rr); g.userData.arch.scale.set(rr, 1, 1); g.userData.mat.color.set(n.open ? '#b6ff3d' : '#6b7893'); g.userData.amat.color.set(n.open ? '#b6ff3d' : '#6b7893'); }
    for (const pt of s.map.points || []) { const g = marker('p' + pt.id, pt.id === 'stash' || pt.id === 'trader' ? 0xffb23d : 0x3df2ff, 'box'); g.position.set(m(pt.x), 0, m(pt.y)); g.userData.ring.scale.setScalar(m(pt.r) * 0.5); }
    for (const [k, g] of markers) { if (!g.seen) { W3.group.remove(g); markers.delete(k); } else if (g.userData.arch) g.userData.arch.rotation.y = face; }
  }

  // ---------------------------------------------------------------- wall writing (modules/graffiti.js) as decals on house walls
  const signs = new Map();
  function drawSigns(s, px, py) {
    const G = window.B96_WALLSIGN, CT = s.map.city; if (!G || !G.bitmap || !CT || !window.WL_HOUSES || !WL_HOUSES.writingSpot) return;
    for (const v of signs.values()) v.seen = false;
    for (const k of nearKeys(px, py, 700)) for (const b of (W3.bldBy && W3.bldBy.get(k)) || []) {
      if (!G.eligible(b)) continue; const sign = G.signFor(b, CT.buildings); if (!sign) continue;
      let face, uc, base, maxW, maxH; const H = b.h || 3;
      if (sign.tag) { face = sign.tag.f; const L = Math.hypot(b.poly[(face + 1) % 4].x - b.poly[face].x, b.poly[(face + 1) % 4].y - b.poly[face].y); uc = Math.max(0, Math.min(L, sign.tag.u)); base = 1.1; maxW = L * 0.8; maxH = Math.min(H - 0.3, 2.6) - 1.1; }
      else { const w = WL_HOUSES.writingSpot(b, { hsh }); if (!w) continue; face = w.face; uc = (w.u0 + w.u1) / 2; base = 1.0; maxW = w.u1 - w.u0 - 4; maxH = Math.min(H - 0.25, 3.2) - 1.0; if (maxH < 0.6) continue; }
      const key = b.id + '|' + sign.sty + '|' + sign.lines.join('/') + '|' + face + '|' + Math.round(uc); let v = signs.get(b.id);
      if (v && v.key !== key) { W3.group.remove(v.mesh); v.mesh.geometry.dispose(); v.mesh.material.map.dispose(); v.mesh.material.dispose(); signs.delete(b.id); v = null; }
      if (!v) {
        const r = G.bitmap(sign.sty, sign.lines, b.id); if (!r) continue; // font still loading: try again next frame
        let h = Math.max(0.8, Math.min(2.2, 0.4 * sign.lines.length + 0.3)), wd = h * r.w / r.h; h = Math.min(h, maxH); wd = h * r.w / r.h; if (wd > m(maxW)) { const kk = m(maxW) / wd; wd *= kk; h *= kk; }
        const a = b.poly[face], c = b.poly[(face + 1) % 4], L = Math.hypot(c.x - a.x, c.y - a.y) || 1, ux = (c.x - a.x) / L, uy = (c.y - a.y) / L; let nx = uy, ny = -ux;
        const mx = a.x + ux * uc, my = a.y + uy * uc; if (nx * (mx - b.c.x) + ny * (my - b.c.y) < 0) { nx = -nx; ny = -ny; }
        const t = new T.CanvasTexture(r.cv); t.colorSpace = T.SRGBColorSpace;
        const me = new T.Mesh(new T.PlaneGeometry(wd, h), new T.MeshLambertMaterial({ map: t, transparent: true, opacity: 0.88, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
        me.position.set(m(mx) + nx * 0.06, base + h / 2, m(my) + ny * 0.06); me.rotation.y = Math.atan2(nx, ny); me.renderOrder = 1; W3.group.add(me);
        v = { key, mesh: me }; signs.set(b.id, v);
      }
      v.seen = true;
    }
    for (const [k, v] of signs) if (!v.seen) { W3.group.remove(v.mesh); v.mesh.geometry.dispose(); v.mesh.material.map.dispose(); v.mesh.material.dispose(); signs.delete(k); }
  }

  // ---------------------------------------------------------------- lamps near the eye
  function nearLamps(px, py, n) { const out = []; for (const L of W3.lamps) { const d = Math.hypot(L.x - px, L.y - py); if (d < 900) out.push([d, L]); } out.sort((a, b) => a[0] - b[0]); return out.slice(0, n).map(q => q[1]); }

  function setup(scene) { const g = new T.Group(); g.name = 'world'; scene.add(g); W3.group = g; materials(); dynamicInit(); fxInit(); if (PART.FPM) { PART.FPM.onChange(dropModels); PART.FPM.start(); } }
  function ensure(s) { if (W3.s !== s) index(s); }
  Object.assign(PART, { FP3: { W3, setup, ensure, stream, drawDoors, drawContainers, drawActors, drawCars, drawFx, drawMarkers, drawSigns, nearLamps, m, floorsOf } });
})();
