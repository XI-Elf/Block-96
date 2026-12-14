// Ground and textures: building index, ground bake, texture/sprite loading, tiles, bridges.
// Part of the game.js split (internal shared registry window.WL_CLIENT_INTERNAL). Load order matters: see index.html.
'use strict';
(function () {
  const PART = (window.WL_CLIENT_INTERNAL = window.WL_CLIENT_INTERNAL || {});
  const CS = (PART.G = PART.G || {});
  const { ctx } = PART;
  const SCR = (...a) => PART.SCR(...a); // defined in a later module

  // ---------- земля: ночной двор под снегом (косметика; детерминирована сидом мира) ----------
  const mulberry = (a) => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const hsh = (a, b) => { let h = Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  CS.visWalls = [];
  // v65: пространственный индекс зданий. До этого каждый кадр обходил весь город
  // трижды (тени, фасады, вывески), даже если на экране один квартал.
  const BUILD_CELL = 640;
  CS.buildingIndex = null, CS.visibleBuildings = [];
  function initBuildingIndex(state) {
    const ct = state.map.city;
    CS.buildingIndex = null; CS.visibleBuildings = [];
    if (!ct || !ct.buildings) return;
    const cells = new Map();
    for (const b of ct.buildings) {
      const x0 = b.minX == null ? b.c.x - b.w / 2 : b.minX;
      const x1 = b.maxX == null ? b.c.x + b.w / 2 : b.maxX;
      const y0 = b.minY == null ? b.c.y - b.d / 2 : b.minY;
      const y1 = b.maxY == null ? b.c.y + b.d / 2 : b.maxY;
      for (let x = Math.floor(x0 / BUILD_CELL); x <= Math.floor(x1 / BUILD_CELL); x++)
        for (let y = Math.floor(y0 / BUILD_CELL); y <= Math.floor(y1 / BUILD_CELL); y++) {
          const key = x + ',' + y;
          let list = cells.get(key); if (!list) cells.set(key, list = []);
          list.push(b);
        }
    }
    CS.buildingIndex = { cells, mark: new Set() };
  }
  function getVisibleBuildings() {
    if (!CS.buildingIndex) return [];
    const index = CS.buildingIndex, found = [], seen = index.mark;
    seen.clear();
    // Небольшой запас для высоких домов, длинных фасадов и изометрической проекции.
    const x0 = CS.cam.x - 480, y0 = CS.cam.y - 480;
    const x1 = CS.cam.x + CS.VW + 480, y1 = CS.cam.y + CS.VH + 480;
    for (let x = Math.floor(x0 / BUILD_CELL); x <= Math.floor(x1 / BUILD_CELL); x++)
      for (let y = Math.floor(y0 / BUILD_CELL); y <= Math.floor(y1 / BUILD_CELL); y++) {
        const list = index.cells.get(x + ',' + y); if (!list) continue;
        for (const b of list) {
          if (seen.has(b)) continue;
          seen.add(b);
          if (b.maxX >= x0 && b.minX <= x1 && b.maxY >= y0 && b.minY <= y1) found.push(b);
        }
      }
    return found;
  }

  CS.GS = 1; // масштаб запечённой земли (город запекается вдвое грубее, чтобы поместиться в память телефона)
  function buildGroundCity(s) {
    const CT = s.map.city, R = mulberry(s.seed ^ 0x51ed270b); CS.GS = s.map.w * s.map.h > 5e7 ? 0.35 : 0.5;
    const g = document.createElement('canvas'); g.width = Math.round(s.map.w * CS.GS); g.height = Math.round(s.map.h * CS.GS);
    const c = g.getContext('2d'); c.scale(CS.GS, CS.GS);
    const W = s.map.w, H = s.map.h, AK = W * H / 7680000, poly = (pts) => { c.beginPath(); pts.forEach((p, i) => i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y)); c.closePath(); };
    const line = (pts, w, col, cap) => { c.beginPath(); pts.forEach((p, i) => i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y)); c.lineWidth = w; c.strokeStyle = col; c.lineCap = cap || 'round'; c.lineJoin = 'round'; c.stroke(); };
    c.fillStyle = '#26323b'; c.fillRect(0, 0, W, H); // окраина: серый снег
    for (let i = 0; i < 9000 * AK; i++) { c.fillStyle = R() > 0.5 ? 'rgba(190,212,226,0.07)' : 'rgba(10,20,30,0.13)'; c.fillRect(R() * W, R() * H, 1 + R() * 14, 1 + R() * 3); }
    for (const d of CT.district) { poly(d); c.fillStyle = '#2d3a44'; c.fill(); } // застроенная часть чуть светлее
    for (const pk of CT.parks) { poly(pk); c.fillStyle = '#222f2b'; c.fill(); c.save(); poly(pk); c.clip(); for (let i = 0; i < 2600; i++) { c.fillStyle = R() > 0.55 ? 'rgba(160,190,170,0.06)' : 'rgba(10,28,22,0.2)'; c.fillRect(R() * W, R() * H, 2 + R() * 22, 1 + R() * 4); } c.restore(); }
    // река: тёмная вода, лёд пятнами, течение
    const wpath = () => { c.beginPath(); for (const w of CT.water) { w.forEach((p, i) => i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y)); c.closePath(); } }; wpath(); c.fillStyle = '#1d3248'; c.fill(); c.save(); wpath(); c.clip();
    for (let i = 0; i < 700; i++) { const x = R() * W, y = R() * H, rx = 20 + R() * 90; c.fillStyle = R() > 0.4 ? 'rgba(170,200,222,0.10)' : 'rgba(8,20,34,0.22)'; c.beginPath(); c.ellipse(x, y, rx, rx * 0.22, 0.9 + R() * 0.5, 0, 7); c.fill(); }
    c.restore(); wpath(); c.lineWidth = 16; c.strokeStyle = 'rgba(205,224,236,0.16)'; c.stroke(); // снежный берег
    // дороги: тротуар, асфальт, разметка, колея
    const roads = CT.roads.slice().sort((a, b) => b.w - a.w);
    for (const r of roads) line(r.pts, r.w + 34, '#3b4852');
    for (const r of roads) line(r.pts, r.w + 8, '#242f38');
    for (const r of roads) line(r.pts, r.w, r.type === 'lane' ? '#1e2832' : '#18222b');
    for (const r of roads) {
      if (r.type === 'lane') continue;
      c.setLineDash([26, 30]); line(r.pts, 2.5, 'rgba(200,214,222,0.28)', 'butt'); c.setLineDash([]);
      for (const o of [-0.28, 0.28]) { c.save(); c.translate(0, 0); line(r.pts.map(p => ({ x: p.x + (o > 0 ? 3 : -3), y: p.y })), 3, 'rgba(6,12,18,0.3)'); c.restore(); }
    }
    for (let i = 0; i < 900 * AK; i++) { const r = roads[Math.floor(R() * roads.length)], k = Math.floor(R() * (r.pts.length - 1)), a = r.pts[k], b = r.pts[k + 1], t = R(); c.fillStyle = 'rgba(200,218,230,0.10)'; c.fillRect(a.x + (b.x - a.x) * t + (R() - 0.5) * r.w, a.y + (b.y - a.y) * t + (R() - 0.5) * r.w, 2 + R() * 10, 1 + R() * 3); }
    // железная дорога: балласт, шпалы, рельсы
    for (const rl of CT.rails) { line(rl, 46, '#2a2724'); c.setLineDash([5, 12]); line(rl, 26, '#3b322b', 'butt'); c.setLineDash([]); for (const o of [-9, 9]) line(rl.map(p => ({ x: p.x, y: p.y + o })), 3, '#6d7480'); }
    // мосты: настил и ограждение
    for (const b of CT.bridges) { line(b.pts, b.w + 10, '#2c333b', 'butt'); line(b.pts, b.w, '#4a4f58', 'butt'); line(b.pts, 3, 'rgba(255,255,255,0.12)', 'butt'); }
    // основание зданий: тёмная кромка и отмостка
    for (const b of CT.buildings) { poly(b.poly); c.lineWidth = 26; c.strokeStyle = 'rgba(10,16,22,0.30)'; c.lineJoin = 'round'; c.stroke(); poly(b.poly); c.fillStyle = '#1c252d'; c.fill(); }
    c.strokeStyle = 'rgba(0,0,0,0.45)'; c.lineWidth = 1.5; // трещины и наледь
    for (let i = 0; i < 260 * AK; i++) { let x = R() * W, y = R() * H; c.beginPath(); c.moveTo(x, y); for (let k = 0; k < 5; k++) { x += (R() - 0.5) * 50; y += (R() - 0.5) * 50; c.lineTo(x, y); } c.stroke(); }
    return g;
  }
  // ---------- земля большого города: плитки 2048 px мира, запекаются по мере появления в кадре ----------
  // ---------- текстуры v03 (assets/*.png): наложение режимом overlay, привязано к мировым координатам ----------
  const TEX = {}; for (const n of ['asphalt', 'concrete', 'earth', 'roof', 'rust', 'floor', 'wall', 'pave', 'wall_panel_grey', 'wall_panel_ochre', 'wall_brick', 'wall_stucco', 'floor_linoleum', 'floor_parquet', 'floor_tile']) { const im = new Image(); im.onload = () => { TEX[n] = im; }; im.src = (window.B96_ASSET_BASE || 'assets/') + n + '.png'; }
  const texReady = () => ['asphalt', 'concrete', 'earth', 'roof'].every(n => TEX[n]);
  // заливает текущий путь текстурой: sc — масштаб (мировые px на px текстуры), M — матрица мир->канвас (или null, если ctx уже в мировых координатах)
  const TEXMEAN = { asphalt: [66, 73, 72], concrete: [134, 139, 130], earth: [69, 76, 62], roof: [75, 84, 81], wall: [120, 116, 105], pave: [50, 52, 50], floor: [128, 128, 128], wall_panel_grey: [119,119,114], wall_panel_ochre: [139,124,103], wall_brick: [111,77,66], wall_stucco: [135,128,117], floor_linoleum: [120,115,105], floor_parquet: [107,86,68], floor_tile: [125,128,127] };
  // base: цвет (#rrggbb), который текстура должна «нести»: текстура кладётся целиком и умножается на base/среднее -> видна фактура и сохраняется цвет
  function texFill(c, name, alpha, sc, M, rule, ox, oy, base, gain) {
    const im = TEX[name]; if (!im) return; const pat = c.createPattern(im, 'repeat'); c.save();
    if (M) { c.clip(rule || 'nonzero'); c.setTransform(M[0], M[1], M[2], M[3], M[4], M[5]); } else c.clip(rule || 'nonzero');
    pat.setTransform(new DOMMatrix().translate(ox || 0, oy || 0).scale(sc, sc)); c.fillStyle = pat;
    const R = M ? [-1e5, -1e5, 2e5, 2e5] : [-1e6, -1e6, 2e6, 2e6];
    if (base) {
      c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1; c.fillRect(R[0], R[1], R[2], R[3]);
      const m = TEXMEAN[name] || [128, 128, 128], gn = gain || 1.1, rgb = base[0] === '#' ? [parseInt(base.slice(1, 3), 16), parseInt(base.slice(3, 5), 16), parseInt(base.slice(5, 7), 16)] : base.match(/\d+/g).map(Number);
      const ch = (s, i) => Math.min(255, Math.round(rgb[i] / m[i] * 255 * gn));
      c.globalCompositeOperation = 'multiply'; c.fillStyle = `rgb(${ch(0, 0)},${ch(0, 1)},${ch(0, 2)})`; c.fillRect(R[0], R[1], R[2], R[3]);
    } else { c.globalCompositeOperation = 'overlay'; c.globalAlpha = alpha; c.fillRect(R[0], R[1], R[2], R[3]); }
    c.restore();
  }
  const _wallPatterns = {}; function wallPat(name = 'wall') { const im = TEX[name] || TEX.wall; if (!im) return null; if (!_wallPatterns[name]) _wallPatterns[name] = ctx.createPattern(im, 'repeat'); return _wallPatterns[name]; }
  let _pt = null; // плиты тротуара v03, подкрашенные под ночную палитру (один раз)
  function paveTint() { if (_pt) return _pt; const im = TEX.pave, cv = document.createElement('canvas'); cv.width = im.width; cv.height = im.height; const x = cv.getContext('2d'); x.drawImage(im, 0, 0); x.globalCompositeOperation = 'multiply'; x.fillStyle = 'rgb(230,255,255)'; x.fillRect(0, 0, cv.width, cv.height); x.globalCompositeOperation = 'lighter'; x.fillStyle = 'rgb(40,52,60)'; x.fillRect(0, 0, cv.width, cv.height); return (_pt = cv); }
  // матрица мира (с высотой h в экранных px) для патерна на крыше/фасаде: x,y мировые px -> экран
  const worldM = (hPx) => { const o = SCR(0, 0), px = SCR(1, 0), py = SCR(0, 1); return [px.x - o.x, px.y - o.y, py.x - o.x, py.y - o.y, o.x, o.y - hPx]; };
  // спрайт-лист v03: props (4x2); у каждой ячейки берётся рамка по альфа-каналу
  const SPR = {};
  const BOX = { props: [[66,9,322,427],[610,10,195,425],[938,42,342,382],[1382,70,360,339],[30,461,387,425],[470,484,402,368],[1042,449,150,427],[1434,446,235,434]] };
  function loadSheet(name) {
    const im = new Image(); im.onload = () => { SPR[name] = { im, cells: BOX[name].map(b => ({ sx: b[0], sy: b[1], sw: b[2], sh: b[3] })) }; };
    im.src = (window.B96_ASSET_BASE || 'assets/') + name + '.png';
  }
  loadSheet('props'); // спрайты машин убраны: машины рисует modules/vehicles-draw.js из примитивов
  // рисует ячейку листа: низ-центр в (x, y), заданная ширина или высота (px экрана); возвращает размеры или null, если лист не загружен
  // спрайт, у которого дальняя половина опущена вниз (перекос): колёса встают на землю в нашей проекции. dir=-1: опускается левый край, +1: правый; sag — доля высоты
  const SHC = new Map(); // кэш перекошенных спрайтов: один drawImage вместо 28 срезов на машину
  function sprSheared(name, idx, x, y, wPx, dir, sag) {
    const S = SPR[name]; if (!S) return null; const c = S.cells[idx], wq = Math.round(wPx / 4) * 4, key = name + idx + '_' + wq + '_' + dir + '_' + sag; let e = SHC.get(key);
    if (!e) {
      const k = wq / c.sw, w = wq, h = c.sh * k, N = 28, dw = c.sw / N, pad = Math.ceil(sag * h) + 2, cv = document.createElement('canvas'); cv.width = Math.ceil(w) + 2; cv.height = Math.ceil(h) + pad; const g2 = cv.getContext('2d');
      for (let i = 0; i < N; i++) { const t = dir < 0 ? 1 - (i + 0.5) / N : (i + 0.5) / N, dy = sag * h * t * t; g2.drawImage(S.im, c.sx + i * dw, c.sy, dw + 0.6, c.sh, i * dw * k, dy, dw * k + 0.7, h); }
      e = { cv, w, h }; SHC.set(key, e);
    }
    ctx.drawImage(e.cv, x - e.w / 2, y - e.h); return { w: e.w, h: e.h };
  }
  function spr(name, idx, x, y, wPx, hPx) {
    const S = SPR[name]; if (!S) return null; const c = S.cells[idx], k = wPx ? wPx / c.sw : hPx / c.sh, w = c.sw * k, h = c.sh * k;
    ctx.drawImage(S.im, c.sx, c.sy, c.sw, c.sh, x - w / 2, y - h, w, h); return { w, h };
  }
  // v65: 600x600 вместо 1000x1000 на тайл: в 2.78 раза меньше пикселей
  // запекания и около 64% экономии памяти на каждый тайл.
  const TS = 400, TG = 1.5;
  // Terrain v62: отдельные материалы для пустырей, грунта, зелёных зон,
  // дорог и поднятых тротуаров. Все декоративные элементы запекаются в тайл.
  function bakeTile(tx, ty) {
    const CT = CS.s.map.city, Wd = CT.world, MP = CT.MP;
    const g = document.createElement('canvas'); g.width = g.height = TS * TG;
    const c = g.getContext('2d'); c.scale(TG, TG); c.translate(-tx * TS, -ty * TS);
    const R = mulberry((tx * 7919 + ty * 104729) ^ 0x51ed270b);
    const x0 = tx * TS, y0 = ty * TS;
    const cs = Wd.chunk * MP, k0x = Math.floor(x0 / cs), k1x = Math.floor((x0 + TS) / cs);
    const k0y = Math.floor(y0 / cs), k1y = Math.floor((y0 + TS) / cs), sc = MP / 4;
    const path = polys => { c.beginPath(); for (const p of polys) { c.moveTo(p[0]*sc,p[1]*sc); for(let i=2;i<p.length;i+=2)c.lineTo(p[i]*sc,p[i+1]*sc);c.closePath(); } };
    const each = (layer, fn) => { if (!Wd[layer]) return; for(let ky=k0y;ky<=k1y;ky++)for(let kx=k0x;kx<=k1x;kx++){const pl=Wd[layer][kx+','+ky];if(pl)fn(pl);}};
    // Неровная основа старого двора: земля + плотный утрамбованный грунт.
    c.fillStyle = '#666661'; c.fillRect(x0,y0,TS,TS);
    c.beginPath();c.rect(x0,y0,TS,TS);
    texFill(c,'earth',1,0.2,null,'nonzero',0,0,'#6d6c65',1.04);
    for(let i=0;i<135;i++){
      const x=x0+R()*TS,y=y0+R()*TS,rx=4+R()*30;
      c.fillStyle=R()<0.52?'rgba(45,48,49,0.16)':'rgba(170,158,119,0.11)';
      c.beginPath();c.ellipse(x,y,rx,rx*(0.28+R()*0.35),R()*Math.PI,0,Math.PI*2);c.fill();
    }
    // Вытоптанные участки дворов и пыльный бетон, не на проезжей части.
    for(let i=0;i<25;i++){
      const x=x0+R()*TS,y=y0+R()*TS,rx=12+R()*54;
      c.fillStyle=R()>0.5?'rgba(111,107,91,0.20)':'rgba(68,68,65,0.19)';
      c.beginPath();c.ellipse(x,y,rx,rx*(0.3+R()*0.38),R()*Math.PI,0,Math.PI*2);c.fill();
    }
    // Парк и газон: самостоятельный зелёный слой, не просто окрашенный бетон.
    each('park', pl=>{
      path(pl);c.fillStyle='#666b65';c.fill('evenodd');
      texFill(c,'earth',1,0.19,null,'evenodd',0,0,'#727571',1.13);
      c.save();path(pl);c.clip('evenodd');
      for(let i=0;i<185;i++){
        const x=x0+R()*TS,y=y0+R()*TS,rr=3+R()*22;
        c.fillStyle=R()<0.45?'rgba(59,58,54,0.22)':'rgba(185,188,186,0.18)';
        c.beginPath();c.ellipse(x,y,rr,rr*(0.4+R()*0.5),R()*3,0,Math.PI*2);c.fill();
      }
      c.restore();
    });
    // Травинки и низкие кусты: размещаются до дорог, чтобы не расти на асфальте.
    const grass=['#827b6b','#777063','#a5a097','#58534e','#bbb4a0'];
    for(let i=0;i<340;i++){
      const x=x0+R()*TS,y=y0+R()*TS,thick=R()<0.13;
      const rr=thick?7+R()*10:2+R()*4,nb=thick?17:4;
      c.fillStyle='rgba(33,36,38,0.20)';c.beginPath();c.ellipse(x,y,rr*0.8,rr*0.36,0,0,7);c.fill();
      for(let k=0;k<nb;k++){
        const a=R()*6.283, len=rr*(0.35+R()*0.8);
        c.strokeStyle=grass[(R()*grass.length)|0];c.lineWidth=thick?0.85:0.6;
        c.beginPath();c.moveTo(x,y);c.quadraticCurveTo(x+Math.cos(a)*len*.5,y+Math.sin(a)*len*.3,x+Math.cos(a)*len,y+Math.sin(a)*len);c.stroke();
      }
      if(thick){c.fillStyle='rgba(183,182,174,0.35)';c.beginPath();c.arc(x-rr*.2,y-rr*.15,rr*.33,0,7);c.fill();}
    }
    // Открытая вода перекрывает растительность.
    each('water',pl=>{path(pl);c.fillStyle='#243c4b';c.fill('evenodd');c.lineWidth=11;c.strokeStyle='rgba(160,188,189,0.22)';c.stroke();});
    // Под асфальтом явно выступает светлый тротуар. Граница и бордюр —
    // отдельные полосы, затем клипованная текстура дороги.
    each('road',pl=>{
      c.save();c.lineJoin='round';
      path(pl);c.lineWidth=94;c.strokeStyle='rgba(16,20,24,0.65)';c.stroke(); // кромка вокруг плит
      path(pl);c.lineWidth=85;c.strokeStyle='#9c9e9f';c.stroke();
      // Плиточная поверхность; рисунок не зависит от направления дороги.
      if(TEX.pave){const pt=c.createPattern(TEX.pave,'repeat');pt.setTransform(new DOMMatrix().scale(.105,.105));path(pl);c.lineWidth=80;c.strokeStyle=pt;c.stroke();}
      // Сетка швов и дефекты покрытия в пределах полосы тротуара.
      path(pl);c.lineWidth=69;c.strokeStyle='rgba(180,183,187,0.22)';c.stroke();
      path(pl);c.lineWidth=12;c.strokeStyle='#373a3d';c.stroke(); // вертикальная грань бордюра
      path(pl);c.lineWidth=5;c.strokeStyle='#c6c9cc';c.stroke(); // светлый верх бордюра
      c.restore();
    });
    each('road',pl=>{
      // Основная дорога темнее тротуара и грунта, сохраняет собственную фактуру.
      path(pl);c.fillStyle='#242b32';c.fill('evenodd');
      texFill(c,'asphalt',1,.16,null,'evenodd',0,0,'#343b42',1.08);
      c.save();path(pl);c.clip('evenodd');
      // Мелкий щебень, заплатки, наледь и износ без повторяющихся крупных деталей.
      for(let i=0;i<50;i++){
        const x=x0+R()*TS,y=y0+R()*TS,r=1+R()*9;
        c.fillStyle=R()<.68?'rgba(12,19,22,0.12)':'rgba(164,170,161,0.12)';
        c.beginPath();c.ellipse(x,y,r*(1+R()),r*.25,R()*6.28,0,6.28);c.fill();
      }
      c.restore();
    });
    if(Wd.rail){each('rail',pl=>{path(pl);c.fillStyle='#34383c';c.fill('evenodd');c.lineWidth=1.25;c.strokeStyle='rgba(103,110,114,0.22)';c.stroke();});}
    for(const b of CT.bridges){const a=b.pts[0],d=b.pts[1];if(Math.max(a.x,d.x)<x0-120||Math.min(a.x,d.x)>x0+TS+120||Math.max(a.y,d.y)<y0-120||Math.min(a.y,d.y)>y0+TS+120)continue;(window.WL_BRIDGES?WL_BRIDGES.paint(c,b):paintBridge(c,b));}
    g._plain = !texReady();
    return g;
  }
  // мост: опоры и тень на воде, полотно, бордюры/перила, разметка (рисуется в запечённый тайл c)
  function paintBridge(c, b) {
    const a = b.pts[0], d = b.pts[1], dx = d.x - a.x, dy = d.y - a.y, L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L, nx = -uy, ny = ux, hw = b.w / 2;
    const quad = (o, hh, col) => { c.fillStyle = col; c.beginPath(); c.moveTo(a.x + nx * hh + o.x, a.y + ny * hh + o.y); c.lineTo(d.x + nx * hh + o.x, d.y + ny * hh + o.y); c.lineTo(d.x - nx * hh + o.x, d.y - ny * hh + o.y); c.lineTo(a.x - nx * hh + o.x, a.y - ny * hh + o.y); c.closePath(); c.fill(); };
    quad({ x: 16, y: 22 }, hw + 6, 'rgba(0,0,0,0.38)'); // тень на воде
    const np = Math.max(1, Math.round(L / 150)); // опоры: бетонные быки поперёк течения под полотном, видны по краям
    for (let i = 0; i <= np; i++) { const t = (i + 0.5) / (np + 1) * L, px = a.x + ux * t, py = a.y + uy * t; c.fillStyle = '#2a3139'; c.beginPath(); c.moveTo(px + nx * (hw + 10) - ux * 7, py + ny * (hw + 10) - uy * 7); c.lineTo(px + nx * (hw + 10) + ux * 7, py + ny * (hw + 10) + uy * 7); c.lineTo(px - nx * (hw + 10) + ux * 7, py - ny * (hw + 10) + uy * 7); c.lineTo(px - nx * (hw + 10) - ux * 7, py - ny * (hw + 10) - uy * 7); c.closePath(); c.fill(); }
    quad({ x: 0, y: 0 }, hw + 7, '#66717c'); // парапеты / ограждение
    quad({ x: 0, y: 0 }, hw - 3, '#2f3942'); // асфальт
    quad({ x: 0, y: 0 }, hw - 3 - Math.min(26, hw * 0.28), '#39444e'); // проезжая часть
    c.lineCap = 'butt'; c.strokeStyle = '#d9c46a'; c.lineWidth = 3; c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(d.x, d.y); c.stroke(); // осевая
    c.strokeStyle = 'rgba(235,235,235,0.55)'; c.lineWidth = 2; c.setLineDash([22, 26]);
    for (const o of [-hw * 0.5, hw * 0.5]) { c.beginPath(); c.moveTo(a.x + nx * o, a.y + ny * o); c.lineTo(d.x + nx * o, d.y + ny * o); c.stroke(); }
    c.setLineDash([]); c.strokeStyle = '#8b97a3'; c.lineWidth = 2; // перила: линия и стойки
    for (const o of [-hw - 3, hw + 3]) { c.beginPath(); c.moveTo(a.x + nx * o, a.y + ny * o); c.lineTo(d.x + nx * o, d.y + ny * o); c.stroke(); for (let t = 0; t <= L; t += 40) { c.fillStyle = '#8b97a3'; c.fillRect(a.x + ux * t + nx * o - 2, a.y + uy * t + ny * o - 2, 4, 4); } }
  }
  function drawGroundWorld() {
    const gr = CS.ground, W = CS.s.map.w, H = CS.s.map.h; let baked = 0;
    for (let ty = Math.max(0, Math.floor(CS.cam.y / TS)); ty <= Math.min(Math.floor((H - 1) / TS), Math.floor((CS.cam.y + CS.VH) / TS)); ty++)
      for (let tx = Math.max(0, Math.floor(CS.cam.x / TS)); tx <= Math.min(Math.floor((W - 1) / TS), Math.floor((CS.cam.x + CS.VW) / TS)); tx++) {
        const key = tx + ',' + ty; let t = gr.tiles.get(key);
        if (!t) { if (baked >= 1 && gr.tiles.size > 0) { ctx.fillStyle = '#1f2a33'; ctx.fillRect(tx * TS - CS.cam.x, ty * TS - CS.cam.y, TS, TS); continue; } t = bakeTile(tx, ty); baked++; if (t._plain) { ctx.drawImage(t, tx * TS - CS.cam.x, ty * TS - CS.cam.y, TS, TS); continue; } gr.tiles.set(key, t); if (gr.tiles.size > 12) gr.tiles.delete(gr.tiles.keys().next().value); }
        else { gr.tiles.delete(key); gr.tiles.set(key, t); }
        ctx.drawImage(t, tx * TS - CS.cam.x, ty * TS - CS.cam.y, TS, TS);
      }
  }
  function buildGround(s) {
    if (s.map.city && s.map.city.world) return { world: true, tiles: new Map(), s };
    if (s.map.city) return buildGroundCity(s);
    CS.GS = 1;
    const g = document.createElement('canvas'); g.width = s.map.w; g.height = s.map.h;
    const c = g.getContext('2d'), R = mulberry(s.seed ^ 0x9e3779b9);
    c.fillStyle = '#2b3944'; c.fillRect(0, 0, g.width, g.height);
    const AK = g.width * g.height / 7680000;
    for (let i = 0; i < Math.max(300, 9000 * AK | 0); i++) { // снежная крупа
      c.fillStyle = R() > 0.5 ? 'rgba(190,212,226,0.07)' : 'rgba(10,20,30,0.13)';
      c.fillRect(R() * g.width, R() * g.height, 1 + R() * 14, 1 + R() * 3);
    }
    for (let i = 0; i < Math.max(10, 240 * AK | 0); i++) { // сугробы
      const x = R() * g.width, y = R() * g.height, r = 30 + R() * 90, gr = c.createRadialGradient(x, y, 2, x, y, r);
      gr.addColorStop(0, 'rgba(205,224,236,0.10)'); gr.addColorStop(1, 'rgba(205,224,236,0)');
      c.fillStyle = gr; c.beginPath(); c.ellipse(x, y, r, r * 0.55, R() * 3, 0, 7); c.fill();
    }
    const roadY = s.mode === 'base' ? [] : [s.map.spawn.y - 40, 600, 1800], roadX = s.mode === 'base' ? [] : [900, 2100];
    c.fillStyle = '#1b2630';
    roadY.forEach(y => c.fillRect(0, y, g.width, 80)); roadX.forEach(x => c.fillRect(x, 0, 80, g.height));
    c.fillStyle = 'rgba(205,224,236,0.16)'; // валы снега по краям дорог
    roadY.forEach(y => { c.fillRect(0, y - 5, g.width, 6); c.fillRect(0, y + 79, g.width, 6); });
    roadX.forEach(x => { c.fillRect(x - 5, 0, 6, g.height); c.fillRect(x + 79, 0, 6, g.height); });
    c.strokeStyle = 'rgba(200,214,222,0.22)'; c.lineWidth = 3; c.setLineDash([26, 30]);
    roadY.forEach(y => { c.beginPath(); c.moveTo(0, y + 40); c.lineTo(g.width, y + 40); c.stroke(); });
    roadX.forEach(x => { c.beginPath(); c.moveTo(x + 40, 0); c.lineTo(x + 40, g.height); c.stroke(); });
    c.setLineDash([]); c.strokeStyle = 'rgba(8,16,24,0.35)'; c.lineWidth = 2; // колея
    roadY.forEach(y => { for (const o of [22, 58]) { c.beginPath(); c.moveTo(0, y + o); c.lineTo(g.width, y + o + (R() - 0.5) * 6); c.stroke(); } });
    roadX.forEach(x => { for (const o of [22, 58]) { c.beginPath(); c.moveTo(x + o, 0); c.lineTo(x + o + (R() - 0.5) * 6, g.height); c.stroke(); } });
    c.strokeStyle = 'rgba(0,0,0,0.5)'; c.lineWidth = 1.5; // трещины
    for (let i = 0; i < Math.max(8, 260 * AK | 0); i++) { let x = R() * g.width, y = R() * g.height; c.beginPath(); c.moveTo(x, y); for (let k = 0; k < 5; k++) { x += (R() - 0.5) * 50; y += (R() - 0.5) * 50; c.lineTo(x, y); } c.stroke(); }
    for (let i = 0; i < Math.max(4, 90 * AK | 0); i++) { // наледь
      const x = R() * g.width, y = R() * g.height, rx = 14 + R() * 40;
      c.fillStyle = 'rgba(140,180,200,0.10)'; c.beginPath(); c.ellipse(x, y, rx, rx * 0.5, R() * 3, 0, 7); c.fill();
    }
    for (const b of s.map.blds) { // полы внутри зданий
      c.fillStyle = '#202b34'; c.fillRect(b.x, b.y, b.w, b.h);
      c.strokeStyle = 'rgba(255,255,255,0.04)'; c.lineWidth = 1;
      for (let x = b.x; x < b.x + b.w; x += 24) { c.beginPath(); c.moveTo(x, b.y); c.lineTo(x, b.y + b.h); c.stroke(); }
      for (let y = b.y; y < b.y + b.h; y += 24) { c.beginPath(); c.moveTo(b.x, y); c.lineTo(b.x + b.w, y); c.stroke(); }
      for (let i = 0; i < 40; i++) { c.fillStyle = 'rgba(0,0,0,0.12)'; c.fillRect(b.x + R() * b.w, b.y + R() * b.h, 2 + R() * 10, 1 + R() * 3); }
    }
    return g;
  }
  Object.assign(PART, { SPR, TEX, TEXMEAN, bakeTile, buildGround, drawGroundWorld, getVisibleBuildings, hsh, initBuildingIndex, spr, texFill, wallPat, worldM });
})();
