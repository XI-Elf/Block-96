// City generation from the owner's map: genCity, bridge carving.
// Part of the sim.js split (internal shared registry window.WL_SIM_INTERNAL). Load order matters: see index.html.
'use strict';
(function () {
  const PART = (window.WL_SIM_INTERNAL = window.WL_SIM_INTERNAL || {});
  const { C, distSeg, freeSpot, hsh01, inPoly, mergeLevel, mkCont, pick, polyRows, ri, rnd, rr } = PART;

  function genCity(s) {
    const P = C.PX_PER_M, OFF = C.CITY.marginM, STEP = 10, E = window.B96_EXT, L = mergeLevel(window.B96_LEVEL, E), SH = L.shift;
    const T = (p) => ({ x: (p[0] + OFF) * P, y: (p[1] + OFF) * P }), TP = (arr) => arr.map(T);
    const W = Math.round((L.size[0] + 2 * OFF) * P), H = Math.round((L.size[1] + 2 * OFF) * P);
    const walls = [], cont = [], add = (x, y, w, h, kind, col, extra) => walls.push(Object.assign({ x, y, w, h, kind, col }, extra || {}));
    add(-60, -60, W + 120, 60, 'border'); add(-60, H, W + 120, 60, 'border'); add(-60, 0, 60, H, 'border'); add(W, 0, 60, H, 'border');
    let spawn = T(L.spawn);
    s.map = { w: W, h: H, walls, blds: [], spawn, city: { P, OFF, buildings: [], roads: [], water: L.water.map(TP), parks: L.parks.map(TP), bridges: [], rails: [], district: L.district.map(TP), cars: [] }, zones: [] };
    const M = s.map, CT = M.city;
    // дороги (для розмітки, паркування й ліхтарів)
    for (const r of L.roads) CT.roads.push({ w: r.w * P, pts: TP(r.pts), type: r.type });
    for (const r of L.streets) CT.roads.push({ w: r.w * P, pts: TP(r.pts), type: 'lane' });
    for (const b of L.bridges) CT.bridges.push({ w: b.w * P, pts: TP(b.pts) });
    for (const r of L.railways) CT.rails.push(TP(r));
    const nearRoad = (x, y, m) => { let best = 1e9; for (const r of CT.roads) for (let i = 0; i + 1 < r.pts.length; i++) best = Math.min(best, distSeg(x, y, r.pts[i], r.pts[i + 1]) - r.w / 2); return best < m; };
    // вода (непрохідна, куля летить над нею), мости вирізаються з води
    const bridgeRows = {};
    for (const b of CT.bridges) {
      const a = b.pts[0], c = b.pts[1], dx = c.x - a.x, dy = c.y - a.y, l = Math.hypot(dx, dy), nx = -dy / l * b.w / 2, ny = dx / l * b.w / 2;
      polyRows([{ x: a.x + nx, y: a.y + ny }, { x: c.x + nx, y: c.y + ny }, { x: c.x - nx, y: c.y - ny }, { x: a.x - nx, y: a.y - ny }], STEP, (y, xa, xb) => { (bridgeRows[y] = bridgeRows[y] || []).push([xa, xb]); });
    }
    polyRows(CT.water, STEP, (y, xa, xb) => {
      let segs = [[xa, xb]];
      for (const [ba, bb] of bridgeRows[y] || []) { const nxt = []; for (const [a, b] of segs) { if (bb <= a || ba >= b) nxt.push([a, b]); else { if (ba > a) nxt.push([a, ba]); if (bb < b) nxt.push([bb, b]); } } segs = nxt; }
      for (const [a, b] of segs) if (b - a > 2) add(a, y, b - a, STEP, 'water', '#1f3550', { low: true, fly: true });
    });
    // будівлі: орієнтовані прямокутники → полігон для рендера + рядки-прямокутники для зіткнень
    // масштаб об’єктів відносно гравця (радіус 12 px): будівлі більші, ті, що перетинаються або стали на дорогу, відкидаються; мапа не росте
    const BS = C.CITY.objScale || 1, roadNear = (x, y, m) => { for (const r of CT.roads) for (let i = 0; i + 1 < r.pts.length; i++) if (distSeg(x, y, r.pts[i], r.pts[i + 1]) - r.w / 2 < m) return true; return false; };
    const enterables = [];
    const sc = L.buildings.map((b, i) => ({ i, b: [b[0], b[1], b[2] * BS, b[3] * BS, b[4], b[5], b[6]] })), keep = new Set(), placed = [];
    const satHit = (A, B, gap) => { for (const poly of [A, B]) for (let i = 0; i < 4; i++) { const ex = poly[(i + 1) % 4][0] - poly[i][0], ey = poly[(i + 1) % 4][1] - poly[i][1], l = Math.hypot(ex, ey), nx = -ey / l, ny = ex / l; let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9; for (const p of A) { const d = p[0] * nx + p[1] * ny; a0 = Math.min(a0, d); a1 = Math.max(a1, d); } for (const p of B) { const d = p[0] * nx + p[1] * ny; b0 = Math.min(b0, d); b1 = Math.max(b1, d); } if (a1 + gap < b0 || b1 + gap < a0) return false; } return true; };
    sc.slice().sort((p, q) => (q.b[2] * q.b[3]) - (p.b[2] * p.b[3])).forEach(o => {
      const [cx, cy, bw, bd, , kind, ang] = o.b, a = ang * Math.PI / 180, ux = Math.cos(a), uy = Math.sin(a), vx = -uy, vy = ux, c = T([cx, cy]);
      const pts = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([k, m]) => [c.x + ux * bw * P / 2 * k + vx * bd * P / 2 * m, c.y + uy * bw * P / 2 * k + vy * bd * P / 2 * m]);
      if (pts.some(p => p[0] < 20 || p[1] < 20 || p[0] > W - 20 || p[1] > H - 20)) return;
      if (kind !== 'barrier' && kind !== 'booth') { if (pts.some(p => roadNear(p[0], p[1], 0)) || placed.some(q => satHit(q, pts, 5))) return; }
      keep.add(o.i); placed.push(pts);
    });
    sc.filter(o => keep.has(o.i)).forEach(({ b, i }) => {
      const [cx, cy, bw, bd, bh, kind, ang, bsub] = b, a = ang * Math.PI / 180, ux = Math.cos(a), uy = Math.sin(a), vx = -uy, vy = ux;
      const isHome=(kind==='panel'||kind==='house')&&!Wd.finalFootprints;
      if(isHome){
        CT.placementAudit.expanded++;
        const center=T([cx,cy]),hw0=bw*P/2,hd0=bd*P/2;
        const dirs=[[0,0],[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]];
        let found=null;
        // Preserve the full 1.5x area. Search nearby ground instead of cropping
        // into the road; no arbitrary city-wide road rerouting at initialization.
        for(const distance of [0,35,70,110,155]){
          for(const [dx,dy] of dirs){if(distance===0&&(dx||dy))continue;
            const tx=center.x+dx*distance,ty=center.y+dy*distance;
            const poly0=homePoly(tx,ty,hw0,hd0,ux,uy,vx,vy);
            if(homeClear(poly0,13)){found={tx,ty,poly0};break;}
          }if(found)break;
        }
        if(found){if(found.tx!==center.x||found.ty!==center.y)CT.placementAudit.moved++;
          b[0]=found.tx/P;b[1]=found.ty/P;reserveHome(found.poly0);
        } else {CT.placementAudit.unresolved++;reserveHome(homePoly(center.x,center.y,hw0,hd0,ux,uy,vx,vy));}
      }
      const c = T([b[0], b[1]]), hw = bw * P / 2, hd = bd * P / 2;
      const poly = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([k, m]) => ({ x: c.x + ux * hw * k + vx * hd * m, y: c.y + uy * hw * k + vy * hd * m }));
      const low = bh < 1.6;
      let inner = null, doorFace = -1;
      if (kind === 'industrial' || kind === 'warehouse') { // будівля, у яку можна зайти: стіни завтовшки ~1,2 м, дверний проріз у бік дороги, всередині порожньо до входу
        const T0 = 12, iw = hw - T0, id_ = hd - T0, mk = (kw, kd, ox, oy) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([k, m]) => ({ x: c.x + ox + ux * kw * k + vx * kd * m, y: c.y + oy + uy * kw * k + vy * kd * m }));
        inner = mk(iw, id_, 0, 0);
        let bp = null, bd0 = 1e9; for (const r of CT.roads) for (let q = 0; q + 1 < r.pts.length; q++) { const d = distSeg(c.x, c.y, r.pts[q], r.pts[q + 1]); if (d < bd0) { bd0 = d; bp = r.pts[q]; } }
        const sides = [[-vx * hd, -vy * hd], [ux * hw, uy * hw], [vx * hd, vy * hd], [-ux * hw, -uy * hw]].map((o, k) => ({ k, o, d: bp ? Math.hypot(c.x + o[0] - bp.x, c.y + o[1] - bp.y) : 0 })).sort((p, q) => p.d - q.d);
        doorFace = sides[0].k; const so = sides[0].o, alongU = doorFace % 2 === 0, dcx = c.x + so[0], dcy = c.y + so[1];
        const dw = 18, dd = 14, au = alongU ? [ux, uy] : [vx, vy], an = alongU ? [vx, vy] : [ux, uy];
        const door = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([k, m]) => ({ x: dcx + au[0] * dw * k + an[0] * dd * m, y: dcy + au[1] * dw * k + an[1] * dd * m }));
        const holes = {}; for (const pg of [inner, door]) polyRows(pg, STEP, (y, xa, xb) => { (holes[y] = holes[y] || []).push([xa, xb]); });
        polyRows(poly, STEP, (y, xa, xb) => {
          let segs = [[xa, xb]];
          for (const [ha, hb] of holes[y] || []) { const nx = []; for (const [a0, b0] of segs) { if (hb <= a0 || ha >= b0) nx.push([a0, b0]); else { if (ha > a0) nx.push([a0, ha]); if (hb < b0) nx.push([hb, b0]); } } segs = nx; }
          for (const [a0, b0] of segs) if (b0 - a0 > 1) add(a0, y, b0 - a0, STEP, 'bldg', null, { low, bid: i });
        });
        enterables.push({ id: i, c, ux, uy, vx, vy, iw, id_, dcx, dcy, inner });
      } else polyRows(poly, STEP, (y, xa, xb) => { if (xb - xa > 1) add(xa, y, xb - xa, STEP, 'bldg', null, { low, bid: i }); });
      CT.buildings.push({ id: i, inner, door: doorFace, poly, c, w: bw * P, d: bd * P, h: bh, kind, ang, sub: bsub || null, maxY: Math.max(...poly.map(p => p.y)), minY: Math.min(...poly.map(p => p.y)), minX: Math.min(...poly.map(p => p.x)), maxX: Math.max(...poly.map(p => p.x)) });
    });
    // зони/райони
    for (const z of C.CITY.zones) {
      let poly;
      if (z.park != null) poly = CT.parks[z.park]; else { const [x0, y0, x1, y1] = z.rect.map((v, i) => v + SH[i % 2]); poly = TP([[x0, y0], [x1, y0], [x1, y1], [x0, y1]]); }
      M.zones.push({ id: z.id, name: z.name, poly, raiders: z.raiders, ghouls: z.ghouls });
    }
    for (const z of L.zones || []) M.zones.push({ id: z.id, name: z.name, poly: TP(z.poly), raiders: z.raiders, ghouls: z.ghouls });
    // блокпост (евакуація), входи в метро (вузли)
    M.gate = Object.assign(T([C.CITY.gate.at[0] + SH[0], C.CITY.gate.at[1] + SH[1]]), { r: 48, name: C.CITY.gate.name });
    const freeNear = (x, y, rad, r) => { for (let t = 0; t < 400; t++) { const xx = x + rr(s, -rad, rad), yy = y + rr(s, -rad, rad); if (freeSpot(s, xx, yy, r) && !nearRoad(xx, yy, -8)) return { x: xx, y: yy }; } return { x, y }; };
    delete s._grid;
    const tp = freeNear(spawn.x, spawn.y, 40, 14); M.spawn = spawn = { x: tp.x, y: tp.y }; M.spawn = spawn;
    const n1 = freeNear(...Object.values(T([95 + SH[0], 150 + SH[1]])), 300, 60), n2 = freeNear(...Object.values(T([320 + SH[0], 230 + SH[1]])), 300, 60);
    M.nodes = [{ id: 'n0', name: C.CITY.nodes[0][1], x: spawn.x, y: spawn.y, r: 40, open: true }, { id: 'n1', name: C.CITY.nodes[1][1], x: n1.x, y: n1.y, r: 40, open: false }, { id: 'n2', name: C.CITY.nodes[2][1], x: n2.x, y: n2.y, r: 40, open: false }];
    // дерева: парки густо, двори рідко
    const sampleIn = (poly, n, r, kind, extra, tries) => {
      let xs = poly.map(p => p.x), ys = poly.map(p => p.y), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), k = 0;
      for (let t = 0; t < tries && k < n; t++) { const x = rr(s, x0, x1), y = rr(s, y0, y1); if (!inPoly(x, y, poly) || !freeSpot(s, x, y, r) || nearRoad(x, y, 30)) continue; add(x - 8, y - 8, 16, 16, kind, null, extra); delete s._grid; k++; }
    };
    delete s._grid;
    sampleIn(CT.parks[0], 70, 26, 'tree', { low: true }, 3000); sampleIn(CT.parks[1], 150, 26, 'tree', { low: true }, 6000); if (CT.parks[2]) sampleIn(CT.parks[2], 160, 26, 'tree', { low: true }, 6000);
    delete s._grid;
    for (let k = 0, t = 0; k < (E ? 260 : 90) && t < 9000; t++) { const x = rr(s, 40, W - 40), y = rr(s, 40, H - 40); if (!CT.district.some(d => inPoly(x, y, d)) || !freeSpot(s, x, y, 40) || nearRoad(x, y, 40)) continue; add(x - 8, y - 8, 16, 16, 'tree', null, { low: true }); k++; delete s._grid; }
    // ліхтарі вздовж доріг, припарковані машини
    const place = (x, y, w, h, kind, extra) => { delete s._grid; if (!freeSpot(s, x + w / 2, y + h / 2, Math.max(w, h) / 2 + 6)) return false; add(x, y, w, h, kind, null, extra); return true; };
    for (const r of CT.roads) {
      if (r.type === 'lane') continue;
      let acc = 0;
      for (let i = 0; i + 1 < r.pts.length; i++) {
        const a = r.pts[i], b = r.pts[i + 1], l = Math.hypot(b.x - a.x, b.y - a.y), ux = (b.x - a.x) / l, uy = (b.y - a.y) / l;
        for (let d = 60 - acc; d < l; d += 380) {
          const side = (Math.floor((d+acc) / 380) % 2 ? 1 : -1);
          const off = r.w/2 + 25; // safely outside carriageway and curb
          const x = a.x+ux*d-uy*off*side, y = a.y+uy*d+ux*off*side;
          if (nearRoad(x,y,7)) continue;
          const vx=uy*side, vy=-ux*side;
          place(x-5,y-5,10,10,'lamp',{
            low:true, renderLayer:'street-objects', collider2D:{shape:'circle',radius:5},
            light2D:{position:{x,y},direction:{x:vx,y:vy},spread_angle:95,
              intensity_distribution:'cosine4',intensity:0.76,range:135}
          });
        }
        acc = (acc + l) % 380;
      }
    }
    for (const r of CT.roads) {
      if (r.type !== 'lane' && r.type !== 'street') continue;
      for (let i = 0; i + 1 < r.pts.length; i++) {
        const a = r.pts[i], b = r.pts[i + 1], l = Math.hypot(b.x - a.x, b.y - a.y); if (l < 120) continue;
        const ux = (b.x - a.x) / l, uy = (b.y - a.y) / l;
        for (let d = 70 + rnd(s) * 60; d < l - 60; d += 250 + rnd(s) * 220) {
          if (rnd(s) < 0.4) continue;
          const side = rnd(s) < 0.5 ? 1 : -1, off = r.w / 2 - 24, x = a.x + ux * d - uy * off * side, y = a.y + uy * d + ux * off * side, horiz = Math.abs(ux) > Math.abs(uy), cw = horiz ? 100 : 46, ch = horiz ? 46 : 100;
          if (walls.some(l => l.kind === 'lamp' && l.x > x - cw / 2 - 26 && l.x < x + cw / 2 + 26 && l.y > y - ch / 2 - 26 && l.y < y + ch / 2 + 26)) continue; // ліхтар не стоїть впритул до машини
          if (place(x - cw / 2, y - ch / 2, cw, ch, 'car', { low: true })) CT.cars.push(walls.length - 1);
        }
      }
    }
    // дерев’яні опори з дротами вздовж вулиць; зупинки на головній дорозі; вивіски кіосків
    CT.lines = [];
    for (const r of CT.roads) {
      if (r.type === 'main') continue;
      const line = []; let acc = 0;
      for (let i = 0; i + 1 < r.pts.length; i++) {
        const a = r.pts[i], b = r.pts[i + 1], l = Math.hypot(b.x - a.x, b.y - a.y), ux = (b.x - a.x) / l, uy = (b.y - a.y) / l;
        for (let d = 40 - acc; d < l; d += 380) { const off = r.w / 2 + 28, x = a.x + ux * d + uy * off, y = a.y + uy * d - ux * off; delete s._grid; if (freeSpot(s, x, y, 14)) { add(x - 3, y - 3, 6, 6, 'pole', null, { low: true }); line.push(walls.length - 1); } }
        acc = (acc + l) % 380;
      }
      if (line.length > 1) CT.lines.push(line);
    }
    const mainR = CT.roads.find(r => r.type === 'main');
    if (mainR) for (let i = 0; i + 1 < mainR.pts.length; i++) {
      const a = mainR.pts[i], b = mainR.pts[i + 1], l = Math.hypot(b.x - a.x, b.y - a.y), ux = (b.x - a.x) / l, uy = (b.y - a.y) / l;
      if (l < 600) continue;
      for (const f of [0.35, 0.8]) { const side = f > 0.5 ? -1 : 1, off = mainR.w / 2 + 30, x = a.x + ux * l * f - uy * off * side, y = a.y + uy * l * f + ux * off * side, horiz = Math.abs(ux) > Math.abs(uy); delete s._grid; if (freeSpot(s, x, y, 30)) add(x - (horiz ? 28 : 8), y - (horiz ? 8 : 28), horiz ? 56 : 16, horiz ? 16 : 56, 'stop', null, { low: true, horiz }); }
    }
    for (const b of CT.buildings) if (b.kind === 'booth') b.sign = ['ПРОДУКТИ', 'ПИВО', 'ЧАЙ 24', 'ТЮТЮН'][Math.floor(hsh01(b.id) * 4)];
    // ЛЕП уздовж головної дороги
    const main = CT.roads.find(r => r.type === 'main');
    if (main) { let acc = 0; for (let i = 0; i + 1 < main.pts.length; i++) { const a = main.pts[i], b = main.pts[i + 1], l = Math.hypot(b.x - a.x, b.y - a.y), ux = (b.x - a.x) / l, uy = (b.y - a.y) / l; for (let d = 100 - acc; d < l; d += 640) { const off = main.w / 2 + 50, x = a.x + ux * d + uy * off, y = a.y + uy * d - ux * off; place(x - 9, y - 9, 18, 18, 'pylon', { low: true }); } acc = (acc + l) % 640; } }
    // контейнери: під’їзди, гаражі, баки, багажники
    const nearest = (x, y) => { let best = 1e9, bp = null; for (const r of CT.roads) for (let i = 0; i + 1 < r.pts.length; i++) { const d = distSeg(x, y, r.pts[i], r.pts[i + 1]); if (d < best) { best = d; bp = r.pts[i]; } } return bp; };
    delete s._grid;
    for (const b of CT.buildings) {
      if (b.kind === 'barrier') continue;
      const a = b.ang * Math.PI / 180, ux = Math.cos(a), uy = Math.sin(a), vx = -uy, vy = ux, rp = nearest(b.c.x, b.c.y);
      // бік, найближчий до дороги
      const sides = [[0, -1], [0, 1], [1, 0], [-1, 0]].map(([k, m]) => ({ x: b.c.x + (k * ux * (b.w / 2 + 22)) + m * vx * (b.d / 2 + 22), y: b.c.y + k * uy * (b.w / 2 + 22) + m * vy * (b.d / 2 + 22), k, m }));
      sides.sort((p, q) => Math.hypot(p.x - rp.x, p.y - rp.y) - Math.hypot(q.x - rp.x, q.y - rp.y));
      const sd = sides[0], count = b.kind === 'panel' ? 2 : 1;
      for (let n = 0; n < count; n++) {
        const off = count === 1 ? 0 : (n ? 1 : -1) * (sd.m ? b.w / 4 : b.d / 4), x = sd.x + (sd.m ? ux * off : vx * off), y = sd.y + (sd.m ? uy * off : vy * off);
        const kindC = b.kind === 'garage_row' ? 'garage' : b.kind === 'panel' ? 'entrance' : 'crate'; // «під’їзд» (поштові скриньки) лише в багатоквартирних будинках
        if (b.kind === 'shed' && rnd(s) < 0.5) continue;
        if (kindC === 'entrance') continue; // нова мапа: без скриньок на фасадах
        if (Wd.finalFootprints && kindC === 'crate') continue; // баки й ящики розставляє генератор мапи за логікою
        if (kindC === 'entrance' && b.poly && b.door != null) { // скриньки висять на фасаді біля дверей під’їзду, а не на землі
          const A = b.poly[b.door], B2 = b.poly[(b.door + 1) % 4], mx = (A.x + B2.x) / 2, my = (A.y + B2.y) / 2, tl = Math.hypot(B2.x - A.x, B2.y - A.y) || 1, tx = (B2.x - A.x) / tl, ty = (B2.y - A.y) / tl;
          let nx = mx - b.c.x, ny = my - b.c.y; const nl = Math.hypot(nx, ny) || 1; nx /= nl; ny /= nl;
          const side = n ? -1 : 1, px = mx + nx * 9 + tx * 17 * side, py = my + ny * 9 + ty * 17 * side;
          if (freeSpot(s, px, py, 4)) { const k = mkCont(s, 'entrance', px, py); k.ang = Math.atan2(ty, tx); cont.push(k); }
          continue;
        }
        if (freeSpot(s, x, y, 7)) cont.push(mkCont(s, kindC, x, y));
      }
    }
    for (const i of CT.cars) { const w = walls[i], x = w.w > w.h ? w.x + w.w / 2 : w.x - 10, y = w.w > w.h ? w.y - 10 : w.y + w.h / 2; if (freeSpot(s, x, y, 6)) cont.push(mkCont(s, 'car', x, y)); }
    for (let k = 0, t = 0; !Wd.finalFootprints && CT.buildings.length && k < 40 && t < 1500; t++) { const b = CT.buildings[ri(s, 0, CT.buildings.length - 1)]; if (b.kind === 'barrier') continue; const x = b.c.x + rr(s, -b.w / 2 - 40, b.w / 2 + 40), y = b.c.y + rr(s, -b.d / 2 - 40, b.d / 2 + 40); if (freeSpot(s, x, y, 26)) { cont.push(mkCont(s, rnd(s) < 0.65 ? 'bin' : 'crate', x, y)); k++; } }
    for (const E_ of enterables) { // нутрощі: стелажі рядами, ящики, лут; малюються лише коли гравець усередині
      const { c, ux, uy, vx, vy, iw, id_ } = E_; let nr = 0;
      for (let a = -iw + 30; a < iw - 30; a += 42) for (let b2 = -id_ + 26; b2 < id_ - 26; b2 += 52) {
        const x = c.x + ux * a + vx * b2, y = c.y + uy * a + vy * b2; if (Math.hypot(x - E_.dcx, y - E_.dcy) < 45) continue;
        delete s._grid; const r0 = rnd(s);
        if (r0 < 0.5 && freeSpot(s, x, y, 26)) { add(x - 22, y - 7, 44, 14, 'rack', null, { low: false, inb: E_.id }); }
        else if (r0 < 0.75 && freeSpot(s, x, y, 18)) { add(x - 10, y - 10, 20, 20, 'crate', null, { low: true, inb: E_.id }); }
        else if (nr < 3 && freeSpot(s, x, y, 8)) { const k = mkCont(s, 'crate', x, y); k.inb = E_.id; cont.push(k); nr++; }
      }
      delete s._grid;
    }
    cont.push(mkCont(s, 'crate', spawn.x + 70, spawn.y - 40));
    const far = cont.filter(c => Math.hypot(c.x - spawn.x, c.y - spawn.y) > 900 && Math.hypot(c.x - spawn.x, c.y - spawn.y) < 3200 && Math.hypot(c.x - M.gate.x, c.y - M.gate.y) > 160);
    if (far.length) pick(s, far).key = true; else cont[cont.length - 1].key = true;
    s.containers = cont; delete s._grid;
  }
  // Маска клітинок мапи (Uint8Array Wd.w*Wd.h), де вода вирізається під настилом кожного мосту: смуга завширшки з настил + 1 клітинка з боків,
  // кінці подовжено на 24 м (підходи: перевірка прохідності v77 стартує за 22 м до настилу). Повертає null, якщо мостів немає.
  function bridgeCarve(Wd, P, MP) {
    const br = Wd.bridges || []; if (!br.length) return null;
    const m = new Uint8Array(Wd.w * Wd.h), cell = MP / P; // клітинка в метрах
    for (const b of br) {
      const half = b.w / 2 + cell, pts = b.pts;
      for (let i = 0; i + 1 < pts.length; i++) {
        let [x0, y0] = pts[i], [x1, y1] = pts[i + 1]; const L = Math.hypot(x1 - x0, y1 - y0) || 1, ux = (x1 - x0) / L, uy = (y1 - y0) / L, ext = 24;
        if (i === 0) { x0 -= ux * ext; y0 -= uy * ext; } if (i + 2 === pts.length) { x1 += ux * ext; y1 += uy * ext; }
        const xa = Math.max(0, Math.floor((Math.min(x0, x1) - half) / cell)), xb = Math.min(Wd.w - 1, Math.ceil((Math.max(x0, x1) + half) / cell));
        const ya = Math.max(0, Math.floor((Math.min(y0, y1) - half) / cell)), yb = Math.min(Wd.h - 1, Math.ceil((Math.max(y0, y1) + half) / cell));
        const dx = x1 - x0, dy = y1 - y0, l2 = dx * dx + dy * dy || 1;
        for (let y = ya; y <= yb; y++) for (let x = xa; x <= xb; x++) {
          const cx = (x + 0.5) * cell, cy = (y + 0.5) * cell; let t = ((cx - x0) * dx + (cy - y0) * dy) / l2; t = t < 0 ? 0 : t > 1 ? 1 : t;
          if (Math.hypot(cx - (x0 + dx * t), cy - (y0 + dy * t)) <= half) m[y * Wd.w + x] = 1;
        }
      }
    }
    return m;
  }
  Object.assign(PART, { bridgeCarve, genCity });
})();
