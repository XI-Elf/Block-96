// World generation: genWorld (buildings, props, containers, doors), perimeter sealing.
// Part of the sim.js split (internal shared registry window.WL_SIM_INTERNAL). Load order matters: see index.html.
'use strict';
(function () {
  const PART = (window.WL_SIM_INTERNAL = window.WL_SIM_INTERNAL || {});
  const { C, bridgeCarve, freeSpot, grid, gridAdd, hsh01, inPoly, mkCont, pick, polyRows, ri, rnd, rr } = PART;

  // ---------- місто 15 районів (window.B96_WORLD з tools/build_world.py, метри → пікселі) ----------
  function setDoorCells(b, open) { b.doorOpen = open ? 1 : 0; for (const w of b.doorCells || []) { if (open) { if (w.w) { w._w = w.w; w._h = w.h; w.w = 0; w.h = 0; } } else if (!w.w && w._w) { w.w = w._w; w.h = w._h; } } }
  // v86.1 (owner, 14 Dec 2026: "remove all boxes from the road"): an outdoor container that stands on the drawn asphalt or on the
  // pavement band beside it is moved to the nearest free spot off the road (loot and count unchanged). Deterministic, no rnd():
  // the random sequence of world generation stays the same. The road test matches the ground drawing (client/ground.js bakeTile:
  // road polygons of world15.json plus the 85 px pavement stroke, i.e. 42.5 px each side).
  const PAVE = 44;
  function onRoad(Wd, CT, x, y) {
    const MP = CT.MP, sc = MP / 4, cs = Wd.chunk * MP; let inside = false, dmin = 1e9;
    for (let ky = Math.floor(y / cs) - 1; ky <= Math.floor(y / cs) + 1; ky++) for (let kx = Math.floor(x / cs) - 1; kx <= Math.floor(x / cs) + 1; kx++) {
      const pl = Wd.road && Wd.road[kx + ',' + ky]; if (!pl) continue;
      for (const p of pl) { let ins = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) { const xi = p[i] * sc, yi = p[i + 1] * sc, xj = p[j] * sc, yj = p[j + 1] * sc;
        if (((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / (yj - yi) + xi)) ins = !ins;
        const dx = xj - xi, dy = yj - yi, l = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((x - xi) * dx + (y - yi) * dy) / l)); dmin = Math.min(dmin, Math.hypot(xi + dx * t - x, yi + dy * t - y)); }
        if (ins) inside = !inside; }
    }
    return inside || dmin < PAVE;
  }
  function offRoad(s, cont, Wd, CT) {
    if (!Wd || !Wd.road) return;
    for (const c of cont) {
      if (c.inb != null || c.kind === 'car' || c.kind === 'body' || !onRoad(Wd, CT, c.x, c.y)) continue;
      const near = CT.buildings.filter(b => b.minX - 200 < c.x && b.maxX + 200 > c.x && b.minY - 200 < c.y && b.maxY + 200 > c.y);
      let done = false;
      for (let r = 10; r <= 240 && !done; r += 10) for (let k = 0; k < 24 && !done; k++) {
        const a = k / 24 * Math.PI * 2, x = c.x + Math.cos(a) * r, y = c.y + Math.sin(a) * r;
        if (!freeSpot(s, x, y, 7) || onRoad(Wd, CT, x, y) || near.some(b => inPoly(x, y, b.poly))) continue;
        c.x = x; c.y = y; done = true;
      }
      if (!done) c.offRoadFail = true; // left in place; counted by tests/offroad.test.js
    }
  }
  function genWorld(s) {
    if(window.B96_ROAD_NETWORK)window.B96_ROAD_NETWORK.reset();
    const Wd = window.B96_WORLD, P = C.PX_PER_M, K = Wd.mPerPx, MP = P * K, STEP = 10; // MP — пікселів світу на піксель мапи
    const W = Math.round(Wd.w * MP), H = Math.round(Wd.h * MP), T = (m) => ({ x: m[0] * P, y: m[1] * P });
    const walls = [], cont = [];
    const M = s.map = { w: W, h: H, walls, blds: [], spawn: { x: 0, y: 0 }, city: null, zones: [] };
    const CT = M.city = { P, OFF: 0, world: Wd, MP, buildings: [], roads: [], water: [], parks: [], bridges: [], rails: [], district: [], cars: [], lines: [] };
    const add = (x, y, w, h, kind, col, extra) => { const o = Object.assign({ x, y, w, h, kind, col }, extra || {}); walls.push(o); if (s._grid) gridAdd(s, walls.length - 1); return o; };
    add(-60, -60, W + 120, 60, 'border'); add(-60, H, W + 120, 60, 'border'); add(-60, 0, 60, H, 'border'); add(W, 0, 60, H, 'border');
    // маски мапи
    const runs = (rows, f) => rows.forEach((r, y) => { for (let i = 0; i + 1 < r.length; i += 2) f(y, r[i], r[i + 1]); });
    const roadW = Wd.roadRle.length ? Wd.roadRle[0] && 0 : 0; void roadW;
    const rw = Math.ceil(Wd.w / 2), rh = Math.ceil(Wd.h / 2), roadG = new Uint8Array(rw * rh), parkG = new Uint8Array(rw * rh);
    runs(Wd.roadRle, (y, a, b) => { for (let x = a; x < b; x++) roadG[y * rw + x] = 1; });
    runs(Wd.parkRle, (y, a, b) => { for (let x = a; x < b; x++) parkG[y * rw + x] = 1; });
    const cellPx = MP * 2;
    CT.nearRoad = M.nearRoad = (x, y, m) => { const r = Math.ceil(m / cellPx), cx = Math.floor(x / cellPx), cy = Math.floor(y / cellPx); for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const xx = cx + i, yy = cy + j; if (xx >= 0 && yy >= 0 && xx < rw && yy < rh && roadG[yy * rw + xx]) return true; } return false; };
    const zg = new Uint8Array(Wd.w * Wd.h); { let o = 0; for (const [v, l] of Wd.districtRle) { zg.fill(v, o, o + l); o += l; } }
    M.zoneGrid = { data: zg, w: Wd.w, h: Wd.h, MP };
    // вода (непрохідна, кулі летять над нею); мости вже вирізано з маски
    { let prev = null; const emit = (y, a, b, hRows) => add(a * MP, y * MP, (b - a) * MP, hRows * MP, 'water', '#1f3550', { low: true, fly: true });
      const open = new Map(); // ключ "a,b" → початок (y)
      const carve = bridgeCarve(Wd, P, MP); // v77: вода під настилом мостів вирізається завжди (M5/M7 у даних частково залиті)
      for (let y = 0; y <= Wd.h; y++) {
        const cur = new Map(); if (y < Wd.h) { const r = Wd.waterRle[y]; for (let i = 0; i + 1 < r.length; i += 2) { if (!carve) { cur.set(r[i] + ',' + r[i + 1], 1); continue; } let a = r[i]; const b = r[i + 1]; for (let x = a; x <= b; x++) { if (x === b || carve[y * Wd.w + x]) { if (x > a) cur.set(a + ',' + x, 1); a = x + 1; } } } }
        for (const [k, y0] of open) if (!cur.has(k)) { const [a, b] = k.split(',').map(Number); emit(y0, a, b, y - y0); open.delete(k); }
        for (const k of cur.keys()) if (!open.has(k)) open.set(k, y);
      } void prev; }
    for (const b of Wd.bridges) CT.bridges.push({ w: b.w * P, pts: b.pts.map(T) });
    if (window.WL_BRIDGES && WL_BRIDGES.railWalls) for (const r of WL_BRIDGES.railWalls()) add(r[0], r[1], r[2], r[3], 'water', '#1f3550', { low: true, fly: true });
    // найближча точка доріг (хеш за осьовими точками)
    const RS = Wd.roadSamples.map(q => ({ x: q[0] * P, y: q[1] * P, a: q[2], w: q[3] * P })), RG = new Map(), RC = 400;
    RS.forEach((q, i) => { const k = Math.floor(q.x / RC) + ',' + Math.floor(q.y / RC); if (!RG.has(k)) RG.set(k, []); RG.get(k).push(i); });
    const nearestRoad = (x, y) => { let best = null, bd = 1e18; const cx = Math.floor(x / RC), cy = Math.floor(y / RC); for (let r = 0; r < 6 && !best; r++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue; const l = RG.get((cx + i) + ',' + (cy + j)); if (l) for (const n of l) { const q = RS[n], d = (q.x - x) ** 2 + (q.y - y) ** 2; if (d < bd) { bd = d; best = q; } } } return best; };
    // v77: is the strip in front of a would-be door (centre c + offset o) free of earlier buildings? Tests points 11, 19 and 27 px out, 0 and +-5 px sideways.
    const frontClear = (c, o, selfId) => { const l = Math.hypot(o[0], o[1]) || 1, nx = o[0] / l, ny = o[1] / l, tx = -ny, ty = nx, bx = c.x + o[0], by = c.y + o[1];
      for (const dist of [11, 19, 27]) for (const lat of [0, 5, -5]) { const x = bx + nx * dist + tx * lat, y = by + ny * dist + ty * lat;
        for (const b of CT.buildings) if (b.id !== selfId && x > b.minX && x < b.maxX && y > b.minY && y < b.maxY && inPoly(x, y, b.poly)) return false;
        // v85: buildings placed LATER also count (their source rectangle with the same 1.5x growth the placement loop applies)
        if (laterHit(x, y, selfId)) return false; }
      return true; };
    // v85: grid of the source rectangles of all buildings (same 1.5x growth as the placement loop), used to look in front of doors
    const SRC = Wd.buildings.map((q) => { let w = q[2], d = q[3]; if (!Wd.finalFootprints && (q[5] === 'panel' || q[5] === 'house')) { const g = Math.sqrt(1.5); w *= g; d *= g; } const c2 = T([q[0], q[1]]), a = q[6] * Math.PI / 180; return { x: c2.x, y: c2.y, hw: w * P / 2, hd: d * P / 2, ux: Math.cos(a), uy: Math.sin(a), r: Math.hypot(w, d) * P / 2 }; });
    const SG = new Map(), SC = 300; SRC.forEach((q, j) => { for (let gy = Math.floor((q.y - q.r) / SC); gy <= Math.floor((q.y + q.r) / SC); gy++) for (let gx = Math.floor((q.x - q.r) / SC); gx <= Math.floor((q.x + q.r) / SC); gx++) { const k = gx + ',' + gy; (SG.get(k) || SG.set(k, []).get(k)).push(j); } });
    // is point (x, y) inside the source rectangle of a building other than selfId (onlyLater: only buildings after selfId)?
    const srcHit = (x, y, selfId, onlyLater) => { const l = SG.get(Math.floor(x / SC) + ',' + Math.floor(y / SC)); if (!l) return false;
      for (const j of l) { if (j === selfId || (onlyLater && j < selfId)) continue; const q = SRC[j], X = x - q.x, Y = y - q.y; if (X * X + Y * Y > q.r * q.r) continue; const u = X * q.ux + Y * q.uy, v = -X * q.uy + Y * q.ux; if (Math.abs(u) < q.hw && Math.abs(v) < q.hd) return true; } return false; };
    const laterHit = (x, y, selfId) => srcHit(x, y, selfId, true);
    // free distance (px, steps of 4, capped at 60) in front of a would-be door; all other buildings count
    const frontFree = (c, o, selfId) => { const l = Math.hypot(o[0], o[1]) || 1, nx = o[0] / l, ny = o[1] / l, tx = -ny, ty = nx, bx = c.x + o[0], by = c.y + o[1];
      for (let dist = 8; dist <= 60; dist += 4) for (const lat of [0, 6, -6]) if (srcHit(bx + nx * dist + tx * lat, by + ny * dist + ty * lat, selfId, false)) return dist - 4;
      return 60; };
    // Land-use clearance for expanded residential footprints. All geometry downstream
    // (outer walls, interiors, collisions) shares the adjusted centre and dimensions.
    // Road raster is authoritative: do not merely hide overlapping road pixels.
    const placedHome = new Map(), HOME_CELL = 250;
    function homePoly(cx, cy, hw, hd, ux, uy, vx, vy) {
      return [[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b])=>({x:cx+ux*hw*a+vx*hd*b,y:cy+uy*hw*a+vy*hd*b}));
    }
    function homeClear(poly, pad) {
      const minX=Math.min(...poly.map(q=>q.x))-pad,maxX=Math.max(...poly.map(q=>q.x))+pad;
      const minY=Math.min(...poly.map(q=>q.y))-pad,maxY=Math.max(...poly.map(q=>q.y))+pad;
      if(minX<30||minY<30||maxX>W-30||maxY>H-30)return false;
      // Raster samples, slightly inflated clearance. Road covers traffic lanes;
      // extra pad preserves a shoulder/sidewalk next to the building.
      const inside=(x,y)=>{let v=false;for(let i=0,j=poly.length-1;i<poly.length;j=i++){
        const a=poly[i],b=poly[j];if((a.y>y)!==(b.y>y)&&x<(b.x-a.x)*(y-a.y)/(b.y-a.y)+a.x)v=!v;
      }return v;};
      const stride=Math.max(12,cellPx*1.5);
      for(let y=minY;y<=maxY;y+=stride)for(let x=minX;x<=maxX;x+=stride){
        if(!inside(x,y)&&!poly.some(q=>Math.hypot(q.x-x,q.y-y)<pad))continue;
        const ix=Math.floor(x/cellPx),iy=Math.floor(y/cellPx);
        for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++){
          const xx=ix+i,yy=iy+j;if(xx>=0&&yy>=0&&xx<rw&&yy<rh&&roadG[yy*rw+xx])return false;
        }
      }
      const ix0=Math.floor(minX/HOME_CELL),iy0=Math.floor(minY/HOME_CELL);
      const ix1=Math.floor(maxX/HOME_CELL),iy1=Math.floor(maxY/HOME_CELL);
      const seen=new Set();for(let iy=iy0;iy<=iy1;iy++)for(let ix=ix0;ix<=ix1;ix++){
        for(const other of placedHome.get(ix+','+iy)||[]){
          if(seen.has(other))continue;seen.add(other);
          if(maxX>other.minX&&minX<other.maxX&&maxY>other.minY&&minY<other.maxY)return false;
        }
      }
      return true;
    }
    function reserveHome(poly) {
      const o={minX:Math.min(...poly.map(q=>q.x))-12,maxX:Math.max(...poly.map(q=>q.x))+12,
        minY:Math.min(...poly.map(q=>q.y))-12,maxY:Math.max(...poly.map(q=>q.y))+12};
      for(let y=Math.floor(o.minY/HOME_CELL);y<=Math.floor(o.maxY/HOME_CELL);y++)
      for(let x=Math.floor(o.minX/HOME_CELL);x<=Math.floor(o.maxX/HOME_CELL);x++){
        const k=x+','+y;if(!placedHome.has(k))placedHome.set(k,[]);placedHome.get(k).push(o);
      }
    }
    CT.placementAudit={moved:0,unresolved:0,expanded:0};
    // будівлі
    const enterables = [];
    Wd.buildings.forEach((sourceBuilding, i) => {
      // Residential area = 1.5x; all collision, facade, and interior geometry use same dimensions.
      const b = sourceBuilding.slice();
      if (!Wd.finalFootprints && (b[5] === 'panel' || b[5] === 'house')) { const growth = Math.sqrt(1.5); b[2] *= growth; b[3] *= growth; }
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
      const low = bh < 1.6; let inner = null, doorFace = -1;
      const HS = window.WL_HOUSES_SIM, ind = kind === 'industrial' || kind === 'warehouse', ent = HS ? HS.isEnterable(kind, bw, bd) : (ind || ((kind === 'house' || kind === 'panel') && bw >= 7 && bd >= 6)); let doorCells = null, hsInt = null;
      if (ent && HS) { // modules/houses: exact AABB shell with door/window openings, rooms, furniture
        const T0 = HS.wallT(kind) * P, mk = (kw, kd) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([k, m]) => ({ x: c.x + ux * kw * k + vx * kd * m, y: c.y + uy * kw * k + vy * kd * m }));
        inner = mk(hw - T0, hd - T0);
        const bp = nearestRoad(c.x, c.y), sides = [[-vx * hd, -vy * hd], [ux * hw, uy * hw], [vx * hd, vy * hd], [-ux * hw, -uy * hw]].map((o, k) => ({ k, o, d: bp ? Math.hypot(c.x + o[0] - bp.x, c.y + o[1] - bp.y) : 0 })).sort((p, q) => p.d - q.d);
        // v85: prefer a side with >= 4 m free in front (nearest to the road first); else the old 2.7 m rule; else the side with the most free space
        { const fr = sides.map(q => frontFree(c, q.o, i)); let pick = sides.findIndex((q, k) => k < 2 && fr[k] >= 40 && q.d <= sides[0].d + 30); if (pick < 0) pick = sides.findIndex(q => frontClear(c, q.o, i)); if (pick < 0) { pick = 0; for (let k = 1; k < 4; k++) if (fr[k] > fr[pick]) pick = k; } doorFace = sides[pick].k; }
        void 0;
        hsInt = HS.build(s, { id: i, c, ux, uy, vx, vy, kind, ang, w: bw * P, d: bd * P, h: bh, doorFace }, { add, mkCont: (k, x, y) => { const o = mkCont(s, k, x, y); cont.push(o); return o; } });
      } else if (ent) {
        const T0 = ind ? 12 : 5, iw = hw - T0, id_ = hd - T0, mk = (kw, kd) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([k, m]) => ({ x: c.x + ux * kw * k + vx * kd * m, y: c.y + uy * kw * k + vy * kd * m }));
        inner = mk(iw, id_);
        const bp = nearestRoad(c.x, c.y);
        const sides = [[-vx * hd, -vy * hd], [ux * hw, uy * hw], [vx * hd, vy * hd], [-ux * hw, -uy * hw]].map((o, k) => ({ k, o, d: bp ? Math.hypot(c.x + o[0] - bp.x, c.y + o[1] - bp.y) : 0 })).sort((p, q) => p.d - q.d);
        doorFace = sides[0].k; const so = sides[0].o, alongU = doorFace % 2 === 0, dcx = c.x + so[0], dcy = c.y + so[1];
        const dw = ind ? 18 : 10, dd = T0 + 2, au = alongU ? [ux, uy] : [vx, vy], an = alongU ? [vx, vy] : [ux, uy];
        const door = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([k, m]) => ({ x: dcx + au[0] * dw * k + an[0] * dd * m, y: dcy + au[1] * dw * k + an[1] * dd * m }));
        const holes = {}; for (const pg of [inner, door]) polyRows(pg, STEP, (y, xa, xb) => { (holes[y] = holes[y] || []).push([xa, xb]); });
        { const sl = Math.hypot(so[0], so[1]) || 1, ix = -so[0] / sl, iy = -so[1] / sl, ccx = dcx + ix * T0 / 2, ccy = dcy + iy * T0 / 2, hdp = T0 / 2 + 0.5;
          const dpoly = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([k, m]) => ({ x: ccx + au[0] * dw * k + an[0] * hdp * m, y: ccy + au[1] * dw * k + an[1] * hdp * m }));
          doorCells = []; polyRows(dpoly, 4, (y, xa, xb) => { if (xb - xa > 1) doorCells.push(add(xa, y, xb - xa, 4, 'door', null, { bid: i, low: false })); }); }
        polyRows(poly, STEP, (y, xa, xb) => {
          let segs = [[xa, xb]];
          for (const [ha, hb] of holes[y] || []) { const nx = []; for (const [a0, b0] of segs) { if (hb <= a0 || ha >= b0) nx.push([a0, b0]); else { if (ha > a0) nx.push([a0, ha]); if (hb < b0) nx.push([hb, b0]); } } segs = nx; }
          for (const [a0, b0] of segs) if (b0 - a0 > 1) add(a0, y, b0 - a0, STEP, 'bldg', null, { low, bid: i });
        });
        enterables.push({ id: i, c, ux, uy, vx, vy, iw, id_, dcx, dcy, inner, kind, ang });
      } else polyRows(poly, STEP, (y, xa, xb) => { if (xb - xa > 1) add(xa, y, xb - xa, STEP, 'bldg', null, { low, bid: i }); });
      CT.buildings.push({ id: i, int: hsInt, inner, door: doorFace, doorCells, doorOpen: 1, locked: false, poly, c, w: bw * P, d: bd * P, h: bh, kind, ang, sub: bsub || null, maxY: Math.max(...poly.map(p => p.y)), minY: Math.min(...poly.map(p => p.y)), minX: Math.min(...poly.map(p => p.x)), maxX: Math.max(...poly.map(p => p.x)) });
      if (hsInt) window.WL_HOUSES_SIM.init(s, hsInt, CT.buildings[CT.buildings.length - 1]);
    });
    // v72: road network is authoritative and shared by every district.
    // Re-route ONLY road cells blocked by the finalized footprints. Build a
    // navigable detour around the obstacle while preserving road-raster topology.
    // This is a local raster edit; all other roads retain original coordinates.
    {const occupied=new Uint8Array(rw*rh), overlaps=[];
      for(const b of CT.buildings){
        const px=b.poly, aabb={x0:Math.max(0,Math.floor(b.minX/cellPx)-1),x1:Math.min(rw-1,Math.ceil(b.maxX/cellPx)+1),
          y0:Math.max(0,Math.floor(b.minY/cellPx)-1),y1:Math.min(rh-1,Math.ceil(b.maxY/cellPx)+1)};
        // Fast exact polygon test for footprint, plus one-cell building margin.
        for(let y=aabb.y0;y<=aabb.y1;y++)for(let x=aabb.x0;x<=aabb.x1;x++){
          const cx=(x+.5)*cellPx,cy=(y+.5)*cellPx;
          if(inPoly(cx,cy,px)) occupied[y*rw+x]=1;
        }
      }
      // Groups of conflicting road cells, grouped per building AABB;
      // sidewalk gap is retained by routing at least two cells from building.
      for(const b of CT.buildings){
        const x0=Math.max(0,Math.floor(b.minX/cellPx)),x1=Math.min(rw-1,Math.ceil(b.maxX/cellPx));
        const y0=Math.max(0,Math.floor(b.minY/cellPx)),y1=Math.min(rh-1,Math.ceil(b.maxY/cellPx));
        let conflict=false;
        for(let y=y0;y<=y1&&!conflict;y++)for(let x=x0;x<=x1;x++)
          if(roadG[y*rw+x]&&occupied[y*rw+x]){conflict=true;break;}
        if(conflict)overlaps.push({b,x0,x1,y0,y1});
      }
      let removed=0,added=0;
      for(let i=0;i<roadG.length;i++)if(roadG[i]&&occupied[i]){roadG[i]=0;removed++;}
      // Make a U-shaped diversion on the nearest free side of each conflicting
      // footprint. Existing road endpoints are joined to the detour ring.
      for(const {b,x0,x1,y0,y1} of overlaps){
        const sides=[];const PAD=3;
        for(let side=0;side<4;side++){
          let cells=[];
          for(let t=-PAD;t<=(side<2?x1-x0:y1-y0)+PAD;t++){
            const x=side===0?x0+t:side===1?x0+t:side===2?x0-PAD:x1+PAD;
            const y=side===0?y0-PAD:side===1?y1+PAD:y0+t;
            if(x<2||y<2||x>=rw-2||y>=rh-2)continue;
            if(!occupied[y*rw+x])cells.push([x,y]);
          }
          sides.push(cells);
        }
        // Connect a rectangular bypass around the former crossing. Do not
        // overwrite another building; intersections retain their original mask.
        const edges=sides.flat();
        for(const [x,y] of edges){for(let ox=-1;ox<=1;ox++)for(let oy=-1;oy<=1;oy++){
          const xx=x+ox,yy=y+oy;if(xx<0||yy<0||xx>=rw||yy>=rh)continue;
          const ix=yy*rw+xx;
          if(!occupied[ix]&&!roadG[ix]){roadG[ix]=1;added++;}
        }}
      }
      if(overlaps.length){
        Wd.roadRle=Array.from({length:rh},(_,y)=>{const row=[],off=y*rw;let a=-1;
          for(let x=0;x<=rw;x++){const on=x<rw&&roadG[off+x];if(on&&a<0)a=x;
            if(!on&&a>=0){row.push(a,x);a=-1;}}return row;});
        // Also update streetlight/road sampling for the newly routed footprint.
        for(const {x0,x1,y0,y1} of overlaps){
          for(let y=Math.max(0,y0-5);y<=Math.min(rh-1,y1+5);y+=3)
            for(let x=Math.max(0,x0-5);x<=Math.min(rw-1,x1+5);x+=3)
              if(roadG[y*rw+x]&&!occupied[y*rw+x]) RS.push({x:(x+.5)*cellPx,y:(y+.5)*cellPx,a:0,w:cellPx*2});
        }
        // Existing samples inside buildings are invalid for lighting/vehicle spawns.
        for(let i=RS.length-1;i>=0;i--){const x=Math.floor(RS[i].x/cellPx),y=Math.floor(RS[i].y/cellPx);
          if(x>=0&&y>=0&&x<rw&&y<rh&&occupied[y*rw+x])RS.splice(i,1);}
        // Replace hash so nearestRoad uses the new road centerline samples.
        RG.clear();RS.forEach((q,i)=>{const k=Math.floor(q.x/RC)+','+Math.floor(q.y/RC);
          if(!RG.has(k))RG.set(k,[]);RG.get(k).push(i);});
        Wd.roadSamples=RS.map(q=>[q.x/P,q.y/P,q.a,q.w/P]);
      }
      CT.roadAudit={conflictingBuildings:overlaps.length,removedCells:removed,detourCells:added,
        unresolvedBuildings:CT.placementAudit.unresolved};
    }
    // райони
    for (const z of Wd.districts) M.zones.push({ id: z.id, name: z.name, n: z.n, poly: z.poly.map(T), raiders: 0, ghouls: 0 });
    CT.zoneName = (n) => (Wd.districts.find(z => z.n === n) || {}).name;
    for (const b of CT.buildings) if (b.doorCells) { const h = hsh01(b.id * 3 + 11); b.locked = b.kind !== 'industrial' && b.kind !== 'warehouse' && h > 0.82; b.doorOpen = b.locked ? 0 : (b.kind === 'industrial' || b.kind === 'warehouse' || h < 0.5) ? 1 : 0; setDoorCells(b, b.doorOpen); }
    // блокпост евакуації — найближчий до Павлового Яру (з півночі), старт — на вулиці поруч із ним
    const pav = Wd.districts.find(z => z.id === (s.startId || 'pavlov_yar')), pa = T(pav.anchor); // район старту (вибір гравця, WL_START)
    let gp = Wd.blockposts[0]; for (const q of Wd.blockposts) if (Math.hypot(q[0] * P - pa.x, q[1] * P - pa.y) < Math.hypot(gp[0] * P - pa.x, gp[1] * P - pa.y)) gp = q;
    M.gate = Object.assign(T(gp), { r: 48, name: C.CITY.gate.name });
    M.gates = Wd.blockposts.map(q => T(q));
    const freeNear = (x, y, rad, r) => { for (let t = 0; t < 600; t++) { const xx = x + rr(s, -rad, rad), yy = y + rr(s, -rad, rad); if (freeSpot(s, xx, yy, r) && !CT.nearRoad(xx, yy, 0)) return { x: xx, y: yy }; } return { x, y }; };
    grid(s);
    let sp0 = nearestRoad(pa.x, pa.y + (s.startId ? 0 : 300)) || pa;
    { const zh = s.startId && M.zones.find(z => z.id === s.startId); // старт суворо всередині вибраного району: найближча до центру ділянка дороги в його полігоні
      if (zh && !inPoly(sp0.x, sp0.y, zh.poly)) { let bd = 1e18; for (const q of RS) if (inPoly(q.x, q.y, zh.poly)) { const d = Math.hypot(q.x - pa.x, q.y - pa.y); if (d < bd) { bd = d; sp0 = q; } } } }
    const spawn = freeNear(sp0.x, sp0.y, 120, 14); M.spawn = spawn;
    const nodeAt = (n, name) => { const z = Wd.districts.find(q => q.n === n), q = T(z.anchor), r0 = nearestRoad(q.x, q.y) || q, f = freeNear(r0.x, r0.y, 160, 40); return { id: 'n' + (n === 4 ? 0 : n === 7 ? 1 : 2), name, x: f.x, y: f.y, r: 40, open: n === 4 }; };
    M.nodes = [nodeAt(4, C.CITY.nodes[0][1]), nodeAt(7, C.CITY.nodes[1][1]), nodeAt(5, C.CITY.nodes[2][1])];
    M.nodes[0].x = spawn.x; M.nodes[0].y = spawn.y;
    // дерева: парки густо
    { let k = 0; for (let t = 0; t < 40000 && k < 3200; t++) { const cx = ri(s, 0, rw - 1), cy = ri(s, 0, rh - 1); if (!parkG[cy * rw + cx]) continue; const x = (cx + rnd(s)) * cellPx, y = (cy + rnd(s)) * cellPx; if (!freeSpot(s, x, y, 22)) continue; add(x - 2.5, y - 2.5, 5, 5, 'tree', null, { low: true }); k++; } }
    // ліхтарі вздовж доріг, припарковані машини
    const place = (x, y, w, h, kind, extra) => { if (!freeSpot(s, x + w / 2, y + h / 2, Math.max(w, h) / 2 + 6)) return false; add(x - 0, y - 0, w, h, kind, null, extra); return true; };
    const lampCells = new Map(), lampCellSize = 160;
    const lampKey = (cx, cy) => cx + ',' + cy;
    const lampNearby = (x, y) => {
      const cx = Math.floor(x / lampCellSize), cy = Math.floor(y / lampCellSize);
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
        const cell = lampCells.get(lampKey(cx + dx, cy + dy));
        if (cell && cell.some(p => (p.x-x)**2 + (p.y-y)**2 < 160*160)) return true;
      }
      return false;
    };
    const lampRemember = (x, y) => {
      const key = lampKey(Math.floor(x / lampCellSize), Math.floor(y / lampCellSize));
      if (!lampCells.has(key)) lampCells.set(key, []);
      lampCells.get(key).push({x,y});
    };
    RS.forEach((q, i) => {
      const a = q.a * Math.PI / 180, ux = Math.cos(a), uy = Math.sin(a), half = Math.max(q.w, 60) / 2;
      if (i % 9 === 0 && q.w > 70) {
        const side = (i % 2 ? 1 : -1), off = half+27;
        const x=q.x-uy*off*side,y=q.y+ux*off*side;
        // Validate a pavement/roadside anchor and avoid nearby lights.
        const duplicate=lampNearby(x,y);
        if (!duplicate && !CT.nearRoad(x,y,0)) {
          const vx=uy*side,vy=-ux*side;
          if (place(x-3,y-3,6,6,'lamp',{
            low:true,renderLayer:'street-objects',collider2D:{shape:'circle',radius:3},
            light2D:{position:{x,y},direction:{x:vx,y:vy},spread_angle:105,
              intensity_distribution:i%3===0?'wide':'cosine4',intensity:0.72,range:130}
          })) lampRemember(x,y);
        }
      }
      else if (i % 23 === 1 && q.w > 60 && q.w < 220) {
        const side = rnd(s) < 0.5 ? 1 : -1, off = half - 9, horiz = Math.abs(ux) > Math.abs(uy), cw = horiz ? 45 : 18, ch = horiz ? 18 : 45, x = q.x - uy * off * side, y = q.y + ux * off * side;
        if (place(x - cw / 2, y - ch / 2, cw, ch, 'car', { low: true })) CT.cars.push(walls.length - 1);
      }
    });
    // дерев’яні опори вздовж вулиць
    RS.forEach((q, i) => { if (i % 31 === 2 && q.w > 60 && q.w < 200) { const a = q.a * Math.PI / 180, off = Math.max(q.w, 60) / 2 + 28; place(q.x + Math.sin(a) * off - 1.5, q.y - Math.cos(a) * off - 1.5, 3, 3, 'pole', { low: true }); } });
    for (const b of CT.buildings) if (b.kind === 'booth') b.sign = ['ПРОДУКТИ', 'ПИВО', 'ЧАЙ 24', 'ТЮТЮН'][Math.floor(hsh01(b.id) * 4)];
    // нутрощі будівель, у які можна зайти
    for (const E_ of enterables) {
      const { c, ux, uy, vx, vy, iw, id_ } = E_; let nr = 0;
      if (E_.kind === 'house' || E_.kind === 'panel') { // житлові: кімнати (перегородки з дверним прорізом) і шафи / ящики
        const alongU = iw >= id_, Lh = alongU ? iw : id_, Wh = alongU ? id_ : iw, au = alongU ? [ux, uy] : [vx, vy], an = alongU ? [vx, vy] : [ux, uy];
        const aligned = Math.abs(((E_.ang % 90) + 90) % 90) < 6 || Math.abs(((E_.ang % 90) + 90) % 90 - 90) < 6;
        const nroom = Math.max(1, Math.min(E_.kind === 'panel' ? 8 : 3, Math.round(Lh * 2 / (E_.kind === 'panel' ? 70 : 55))));
        for (let k = 0; k < nroom; k++) {
          const t0 = -Lh + k * (2 * Lh / nroom), t1 = t0 + 2 * Lh / nroom, tm = (t0 + t1) / 2;
          if (k > 0 && aligned) { // перегородка на t0 із прорізом
            const g = rr(s, -Wh * 0.5, Wh * 0.5);
            for (const [s0, s1] of [[-Wh, g - 6], [g + 6, Wh]]) {
              if (s1 - s0 < 4) continue;
              const pp = [[t0 - 1.5, s0], [t0 + 1.5, s0], [t0 + 1.5, s1], [t0 - 1.5, s1]].map(([a, b]) => ({ x: c.x + au[0] * a + an[0] * b, y: c.y + au[1] * a + an[1] * b }));
              const x0 = Math.min(...pp.map(q => q.x)), x1 = Math.max(...pp.map(q => q.x)), y0 = Math.min(...pp.map(q => q.y)), y1 = Math.max(...pp.map(q => q.y));
              add(x0, y0, x1 - x0, y1 - y0, 'wall', null, { low: false, inb: E_.id, part: true, bear: E_.kind === 'panel' });
            }
          }
          if (rnd(s) < 0.8) { // меблі-контейнер у кімнаті
            const off = rr(s, -Wh * 0.7, Wh * 0.7), x = c.x + au[0] * tm + an[0] * off, y = c.y + au[1] * tm + an[1] * off;
            if (Math.hypot(x - E_.dcx, y - E_.dcy) > 30 && freeSpot(s, x, y, 7)) { const kc = mkCont(s, rnd(s) < 0.6 ? 'locker' : 'crate', x, y); kc.inb = E_.id; cont.push(kc); }
          }
        }
        continue;
      }
      for (let a = -iw + 30; a < iw - 30; a += 42) for (let b2 = -id_ + 26; b2 < id_ - 26; b2 += 52) {
        const x = c.x + ux * a + vx * b2, y = c.y + uy * a + vy * b2; if (Math.hypot(x - E_.dcx, y - E_.dcy) < 45) continue;
        const r0 = rnd(s);
        if (r0 < 0.5 && freeSpot(s, x, y, 16)) add(x - 13, y - 4.5, 27, 9, 'rack', null, { low: false, inb: E_.id });
        else if (r0 < 0.75 && freeSpot(s, x, y, 10)) add(x - 6, y - 6, 12, 12, 'crate', null, { low: true, inb: E_.id });
        else if (nr < 3 && freeSpot(s, x, y, 8)) { const k = mkCont(s, 'crate', x, y); k.inb = E_.id; cont.push(k); nr++; }
      }
    }
    // контейнери: під’їзди, гаражі, багажники, баки
    for (const b of CT.buildings) {
      if (b.kind === 'barrier') continue;
      const a = b.ang * Math.PI / 180, ux = Math.cos(a), uy = Math.sin(a), vx = -uy, vy = ux, rp = nearestRoad(b.c.x, b.c.y) || b.c;
      const sides = [[0, -1], [0, 1], [1, 0], [-1, 0]].map(([k, m]) => ({ x: b.c.x + (k * ux * (b.w / 2 + 22)) + m * vx * (b.d / 2 + 22), y: b.c.y + k * uy * (b.w / 2 + 22) + m * vy * (b.d / 2 + 22), k, m }));
      sides.sort((p, q) => Math.hypot(p.x - rp.x, p.y - rp.y) - Math.hypot(q.x - rp.x, q.y - rp.y));
      const sd = sides[0], count = b.kind === 'panel' ? 2 : 1;
      if (b.kind === 'house' && rnd(s) < 0.45) continue;
      for (let n = 0; n < count; n++) {
        const off = count === 1 ? 0 : (n ? 1 : -1) * (sd.m ? b.w / 4 : b.d / 4), x = sd.x + (sd.m ? ux * off : vx * off), y = sd.y + (sd.m ? uy * off : vy * off);
        const kindC = b.kind === 'garage_row' ? 'garage' : b.kind === 'booth' || b.kind === 'shed' ? 'crate' : 'entrance';
        if (b.kind === 'shed' && rnd(s) < 0.5) continue;
        if (freeSpot(s, x, y, 7)) cont.push(mkCont(s, kindC, x, y));
      }
    }
    for (const i of CT.cars) { const w = walls[i], x = w.w > w.h ? w.x + w.w / 2 : w.x - 10, y = w.w > w.h ? w.y - 10 : w.y + w.h / 2; if (freeSpot(s, x, y, 6)) cont.push(mkCont(s, 'car', x, y)); }
    // objects drawn in the map editor / generated yards (metres): trees, parked cars, containers and bins
    for (const o of Wd.userObjs || []) {
      const x = o[1] * P, y = o[2] * P;
      if (o[0] === 'tree') { if (freeSpot(s, x, y, 10)) add(x - 2.5, y - 2.5, 5, 5, 'tree', null, { low: true }); }
      else if (o[0] === 'car') { const hz = Math.abs(Math.cos((o[3] || 0) * Math.PI / 180)) > 0.7, cw = hz ? 45 : 18, ch = hz ? 18 : 45; if (place(x - cw / 2, y - ch / 2, cw, ch, 'car', { low: true })) CT.cars.push(walls.length - 1); }
      else if (o[0] === 'container' || o[0] === 'bin') cont.push(mkCont(s, o[0] === 'bin' ? 'bin' : 'crate', x, y));
    }
    for (let k = 0, t = 0; !Wd.finalFootprints && CT.buildings.length && k < 400 && t < 4000; t++) { const b = CT.buildings[ri(s, 0, CT.buildings.length - 1)]; if (b.kind === 'barrier') continue; const x = b.c.x + rr(s, -b.w / 2 - 40, b.w / 2 + 40), y = b.c.y + rr(s, -b.d / 2 - 40, b.d / 2 + 40); if (freeSpot(s, x, y, 26)) { cont.push(mkCont(s, rnd(s) < 0.65 ? 'bin' : 'crate', x, y)); k++; } }
    cont.push(mkCont(s, 'crate', spawn.x + 70, spawn.y - 40));
    const far = cont.filter(c => { const d = Math.hypot(c.x - spawn.x, c.y - spawn.y); return d > 900 && d < 4200 && Math.hypot(c.x - M.gate.x, c.y - M.gate.y) > 160 && c.inb == null; });
    if (far.length) pick(s, far).key = true; else cont[cont.length - 1].key = true;
    offRoad(s, cont, Wd, CT);
    s.containers = cont;
    sealPerimeter(s);
  }


  // ---------- периметр: місто запечатане по межі 16 районів ----------
  function sealPerimeter(s) {
    if (!(window.WL_CONFIG && WL_CONFIG.SEAL_PERIMETER)) return; // за рішенням користувача (25.11): межі району на мапі немає; вмикається лише прапорцем SEAL_PERIMETER
    const M = s.map, zg = M.zoneGrid; if (!zg || !M.zones || !M.zones.length) return;
    const W = zg.w, H = zg.h, MP = zg.MP, ids = new Set(M.zones.map(z => z.n)), ins = new Uint8Array(W * H);
    for (let i = 0; i < W * H; i++) ins[i] = ids.has(zg.data[i]) ? 1 : 0;
    const out = new Uint8Array(W * H), st = [];
    const push = (x, y) => { const i = y * W + x; if (!ins[i] && !out[i]) { out[i] = 1; st.push(i); } };
    for (let x = 0; x < W; x++) { push(x, 0); push(x, H - 1); } for (let y = 0; y < H; y++) { push(0, y); push(W - 1, y); }
    while (st.length) { const i = st.pop(), x = i % W, y = (i / W) | 0; if (x > 0) push(x - 1, y); if (x < W - 1) push(x + 1, y); if (y > 0) push(x, y - 1); if (y < H - 1) push(x, y + 1); }
    const R = 2, band = new Uint8Array(W * H); // смуга завтовшки 2 клітинки (~3,8 м) назовні від краю районів
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; if (!out[i]) continue; let near = false; for (let dy = -R; dy <= R && !near; dy++) for (let dx = -R; dx <= R; dx++) { const xx = x + dx, yy = y + dy; if (xx >= 0 && yy >= 0 && xx < W && yy < H && ins[yy * W + xx]) { near = true; break; } } if (near) band[i] = 1; }
    let n = 0;
    for (let y = 0; y < H; y++) { let x = 0; while (x < W) { if (!band[y * W + x]) { x++; continue; } let x2 = x; while (x2 < W && band[y * W + x2]) x2++; M.walls.push({ x: x * MP, y: y * MP, w: (x2 - x) * MP, h: MP, kind: 'border', col: null, perim: true }); n++; x = x2; } }
    delete s._grid; M.perimWalls = n;
  }
  Object.assign(PART, { genWorld, setDoorCells });
})();
