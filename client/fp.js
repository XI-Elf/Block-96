// First-person view, part 2: renderer, eye camera, lights, the weapon in hand and the screen overlay (crosshair, prompts, labels).
// The game is played from the eyes of the character. The old isometric renderer stays as a fallback: ?view=iso, or automatically
// when WebGL is not available. The simulation is untouched: the client sends the same commands (move vector, aim point).
// Part of the client split (internal shared registry window.WL_CLIENT_INTERNAL). Load order: after client/fp-world.js.
'use strict';
(function () {
  const PART = (window.WL_CLIENT_INTERNAL = window.WL_CLIENT_INTERNAL || {});
  const CS = (PART.G = PART.G || {});
  const T = window.THREE;
  const { C, LOCAL, S, cv, ctx, ctxScr, nightK, updateInside, carHint, getVisibleBuildings, kick, dirMarks, sfx, FP3 } = PART;
  const toast = (...a) => PART.toast(...a);
  let want = true; try { want = new URLSearchParams(location.search).get('view') !== 'iso'; } catch (_) { /* no location */ }
  CS.fp = !!(T && FP3 && want); // requested view; CS.fpOn = the 3D renderer is running
  CS.fpOn = false; CS.fpYaw = 0; CS.fpPitch = 0;
  window.B96_VIEW = { get fp() { return CS.fpOn; }, get yaw() { return CS.fpYaw; } };
  if (!CS.fp) return;
  const m = FP3.m, SENS = 0.0022, EYE = 1.62, TAU = Math.PI * 2;

  // ---------------------------------------------------------------- pointer lock: the mouse turns the head
  const uiOpen = () => !!document.querySelector('.screen:not([hidden])') || ['inv', 'char'].some(id => { const e = document.getElementById(id); return e && !e.hidden; }) || CS.picking;
  cv.addEventListener('mousedown', () => { if (!CS.fpOn || !CS.started || CS.ended || uiOpen()) return; if (document.pointerLockElement !== cv && cv.requestPointerLock) { try { const r = cv.requestPointerLock(); if (r && r.catch) r.catch(() => {}); } catch (_) { /* denied */ } } });
  document.addEventListener('mousemove', (e) => {
    if (!CS.fpOn || document.pointerLockElement !== cv) return;
    const k = SENS * (CS.fpFov || 72) / 72;
    CS.fpYaw += (e.movementX || 0) * k; CS.fpPitch = Math.max(-1.45, Math.min(1.45, CS.fpPitch - (e.movementY || 0) * k));
  });

  // ---------------------------------------------------------------- renderer setup
  // Render the world and the view model onto the same plate, keeping the HUD sharp.
  function inkPlate(renderer) {
    const target = new T.WebGLRenderTarget(1, 1, { colorSpace:T.SRGBColorSpace });
    const scene = new T.Scene(), camera = new T.OrthographicCamera(-1,1,1,-1,0,1);
    const pixel = new T.Vector2(), size = new T.Vector2();
    const brush = new T.ShaderMaterial({
      uniforms: { plate:{ value:target.texture }, pixel:{ value:pixel } },
      depthTest:false, depthWrite:false,
      vertexShader: `varying vec2 st;
        void main(){ st=uv; gl_Position=vec4(position.xy,0.,1.); }`,
      fragmentShader: `varying vec2 st;
        uniform sampler2D plate;
        uniform vec2 pixel;
        float light(vec2 p) { return sqrt(dot(texture2D(plate,p).rgb,vec3(.25,.62,.13))); }
        void main() {
          vec2 dx=vec2(pixel.x,0.), dy=vec2(0.,pixel.y);
          vec3 c=sqrt(max(texture2D(plate,st).rgb,vec3(0.)));
          float l=dot(c,vec3(.25,.62,.13));
          float stroke=length(vec2(light(st+dx)-light(st-dx),light(st+dy)-light(st-dy)));
          float edge=smoothstep(.055,.27,stroke);
          // Broken pen strokes in the middle values, warm light on indigo paper.
          vec2 p=gl_FragCoord.xy;
          float grit=fract(52.982*fract(dot(p,vec2(.06711,.00584))))-.5;
          float band=floor(l*11.+.5+grit*.28)/11.;
          float hatch=smoothstep(.78,1.,sin((p.x+p.y*.72)*1.22+.32*sin(p.y*.2)));
          c+=.43*(band-l)+grit*.025-.024*hatch*smoothstep(.05,.22,l)*(1.-smoothstep(.32,.6,l));
          c=mix(vec3(.032,.066,.111)+c*vec3(.91,1.,1.08),c*vec3(1.07,1.,.91),smoothstep(.06,.62,l));
          c=mix(c,vec3(.018,.028,.05),edge*.8);
          c*=1.-.23*dot(st-.5,st-.5);
          gl_FragColor=vec4(c,1.);
        }`
    });
    const plane = new T.Mesh(new T.PlaneGeometry(2,2),brush);
    plane.frustumCulled=false; scene.add(plane);
    return {
      begin() {
        renderer.getDrawingBufferSize(size);
        target.setSize(size.x,size.y);
        pixel.set(1/size.x,1/size.y);
        renderer.setRenderTarget(target);
      },
      finish() {
        renderer.setRenderTarget(null);
        renderer.render(scene,camera);
      }
    };
  }

  function winterSky(scene) {
    const horizon = new T.Color(), night = {value:1};
    const material = new T.ShaderMaterial({
      side:T.BackSide, depthWrite:false,
      uniforms:{horizon:{value:horizon},night},
      vertexShader:`varying vec3 dir;
        void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader:`varying vec3 dir;
        uniform float night;
        uniform vec3 horizon;
        void main(){
          vec3 d=normalize(dir);
          float h=max(d.y,0.);
          float a=atan(d.z,d.x);
          float cloud=.009*sin(a*26.+h*50.)+.014*sin(a*9.-h*12.);
          float wash=floor(16.*smoothstep(.0,.62,h+cloud))*.0625;
          vec3 zenith=mix(vec3(.11,.29,.39),vec3(.002,.007,.026),night);
          vec3 rgb=mix(horizon,zenith,wash);
          float r=length(d-normalize(vec3(1.,.31,-.38)));
          rgb+=vec3(.38,.14,.036)*exp(-10.*r);
          rgb=mix(rgb,vec3(1.,.55,.215),1.-smoothstep(.068,.071,r));
          gl_FragColor=vec4(rgb,1.);
          #include <colorspace_fragment>
        }`
    });
    const dome = new T.Mesh(new T.SphereGeometry(490,40,24),material);
    dome.renderOrder=-10; scene.add(dome);
    return (camera,color,nk)=>{ dome.position.copy(camera.position); horizon.copy(color); night.value=nk; };
  }
  let R = null;
  function init() {
    const c3 = document.createElement('canvas'); c3.id = 'game3d'; c3.style.cssText = 'position:fixed;inset:0;display:block;pointer-events:none;background:#05080c';
    let renderer;
    try { renderer = new T.WebGLRenderer({ canvas: c3, antialias: true, powerPreference: 'high-performance' }); }
    catch (e) { console.warn('B96 first-person: WebGL unavailable, isometric view', e && e.message); CS.fp = false; return null; }
    cv.parentNode.insertBefore(c3, cv);
    renderer.setPixelRatio(Math.min(1.25, window.devicePixelRatio || 1));
    const scene = new T.Scene(), camera = new T.PerspectiveCamera(72, 1, 0.05, 700); camera.rotation.order = 'YXZ'; scene.add(camera);
    scene.fog = new T.FogExp2(0x0a1018, 0.03); scene.background = new T.Color(0x0a1018);
    const hemi = new T.HemisphereLight(0xb8c8d8, 0x6a6e72, 1), sun = new T.DirectionalLight(0xffffff, 1); sun.position.set(-60, 120, -40); scene.add(hemi, sun, sun.target);
    const lamps = []; for (let i = 0; i < 8; i++) { const L = new T.PointLight(0xffb870, 0, 34, 1.6); scene.add(L); lamps.push(L); }
    const torch = new T.SpotLight(0xfff4e0, 0, 40, 0.5, 0.6, 1.2); torch.position.set(0.2, -0.15, 0); camera.add(torch); const tt = new T.Object3D(); tt.position.set(0.1, -0.2, -5); camera.add(tt); torch.target = tt;
    const muzzle = new T.PointLight(0xffd08a, 0, 14, 1.8); scene.add(muzzle);
    const fireL = new T.PointLight(0xff7a2a, 0, 18, 1.6); scene.add(fireL);
    FP3.setup(scene);
    // weapon in hand: own scene and camera, drawn over the world after a depth clear
    const vScene = new T.Scene(), vCam = new T.PerspectiveCamera(60, 1, 0.01, 10); vScene.add(new T.HemisphereLight(0xc8d4e0, 0x202428, 1.4)); const vSun = new T.DirectionalLight(0xffffff, 1); vSun.position.set(1, 2, 1); vScene.add(vSun);
    const vm = viewModel(); vScene.add(vm.g);
    return { plate:inkPlate(renderer), sky:winterSky(scene), renderer, scene, camera, hemi, sun, lamps, torch, muzzle, fireL, vScene, vCam, vm, vSun, w: 0, h: 0, s: null, bob: 0, eye: EYE };
  }
  function viewModel() {
    const g = new T.Group(), dark = new T.MeshLambertMaterial({ color: 0x1b1e22 }), metal = new T.MeshLambertMaterial({ color: 0x5a6068 }), wood = new T.MeshLambertMaterial({ color: 0x5a3a22 }), skin = new T.MeshLambertMaterial({ color: 0xc9a98c }), sleeve = new T.MeshLambertMaterial({ color: 0x27414d });
    const B = (mat, w, h, d, x, y, z) => { const me = new T.Mesh(new T.BoxGeometry(w, h, d), mat); me.position.set(x, y, z); return me; };
    const pistol = new T.Group(); pistol.add(B(dark, 0.035, 0.05, 0.2, 0, 0, -0.1), B(dark, 0.03, 0.1, 0.045, 0, -0.06, -0.03), B(metal, 0.012, 0.012, 0.03, 0, 0.012, -0.21));
    const shotgun = new T.Group(); shotgun.add(B(metal, 0.035, 0.035, 0.72, 0, 0.01, -0.36), B(wood, 0.05, 0.05, 0.2, 0, -0.03, -0.42), B(wood, 0.045, 0.1, 0.25, 0, -0.04, 0.05), B(dark, 0.05, 0.06, 0.2, 0, -0.01, -0.08));
    const rifle = new T.Group(); rifle.add(B(dark, 0.04, 0.06, 0.62, 0, 0, -0.3), B(metal, 0.02, 0.02, 0.25, 0, 0.012, -0.72), B(dark, 0.035, 0.14, 0.06, 0, -0.1, -0.22), B(wood, 0.045, 0.09, 0.24, 0, -0.03, 0.08), B(wood, 0.05, 0.05, 0.22, 0, -0.01, -0.45));
    const hands = new T.Group(), right = B(skin, 0.045, 0.05, 0.07, 0.0, -0.07, -0.01), rArm = B(sleeve, 0.06, 0.06, 0.26, 0.04, -0.11, 0.13), left = B(skin, 0.045, 0.045, 0.07, -0.03, -0.075, -0.05), lArm = B(sleeve, 0.06, 0.06, 0.26, -0.1, -0.12, 0.07);
    // Jacket cuffs, sights, slide serrations and brass witness marks.
    const brass = new T.MeshLambertMaterial({ color:0xd49849 });
    for (const [gun,len,y] of [[pistol,.18,.025],[shotgun,.67,.028],[rifle,.77,.031]]) {
      gun.add(B(metal,.04,.007,.055,0,y,-.05),B(brass,.006,.017,.012,0,y+.006,-len));
      for (const side of [-1,1]) {
        gun.add(B(dark,.008,.016,.016,side*.015,y+.009,-.036));
        for(let j=0;j<6;j++) gun.add(B(metal,.004,.029,.005,side*.019,0,-.025-j*.011));
      }
    }
    const cuff = B(brass.clone(),.067,.067,.05,0,0,-.082);
    rArm.add(cuff);
    hands.add(right, rArm, left, lArm);
    g.add(pistol, shotgun, rifle, hands);
    return { g, skin, cuff, pistol, shotgun, rifle, hands, left, lArm, ph: 0, rec: 0, low: 0 };
  }

  // ---------------------------------------------------------------- helpers
  const ang = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  const v3 = T ? new T.Vector3() : null;
  function project(x, y, h) { // world px + height m -> screen px; null behind the eye or off screen
    v3.set(m(x), h, m(y)).project(R.camera); if (v3.z > 1 || v3.z < -1) return null;
    const sx = (v3.x + 1) / 2 * CS.W, sy = (1 - v3.y) / 2 * CS.H; return { x: sx, y: sy, d: Math.hypot(x - R.camera.position.x * 10, y - R.camera.position.z * 10) / 10 };
  }
  function weaponId(p) { const w = p.weapons && p.weapons[p.cur]; return w && w.id; }

  // ---------------------------------------------------------------- frame
  function renderFP(dt) {
    if (!R) { R = init(); PART.FPR = R; if (!R) { toast('3D-вигляд недоступний у цьому браузері: увімкнено ізометричний вигляд.', true); return PART.render(dt); } }
    const p = CS.s.players[LOCAL]; if (!p) return;
    CS.fpOn = true;
    if (R.s !== CS.s) { // new world: look where the character looks, world index rebuilt
      R.s = CS.s; FP3.ensure(CS.s); CS.fpYaw = Math.atan2((p.ay || p.y) - p.y, ((p.ax != null ? p.ax : p.x + 1)) - p.x); if (!isFinite(CS.fpYaw)) CS.fpYaw = 0; CS.fpPitch = -0.05; R.lastCar = null;
      const kin = window.WL_START?.heritage(CS.s.playerFac);
      if (kin) { R.vm.skin.color.set(kin.skin); R.vm.cuff.material.color.set(kin.color); }
      for (const c of CS.corpses || []) void c; CS.corpses = []; CS.prevEn = [];
    }
    if (R.w !== CS.W || R.h !== CS.H) { R.w = CS.W; R.h = CS.H; R.renderer.setSize(CS.W, CS.H, false); R.renderer.domElement.style.width = CS.W + 'px'; R.renderer.domElement.style.height = CS.H + 'px'; R.camera.aspect = CS.W / CS.H; R.camera.updateProjectionMatrix(); R.vCam.aspect = CS.W / CS.H; R.vCam.updateProjectionMatrix(); }
    if (document.pointerLockElement === cv && uiOpen()) document.exitPointerLock();
    // shared client state that other parts read (camera box, inside-building flag, feel, decays)
    CS.cam.x = p.x - CS.VW / 2; CS.cam.y = p.y - CS.VH / 2;
    if (window.WL_ENEMIES && WL_ENEMIES.setCamera) WL_ENEMIES.setCamera(0, 0);
    kick.x *= Math.exp(-dt * 12); kick.y *= Math.exp(-dt * 12);
    if (window.WL_FEEL) { WL_FEEL.camera(p, dt); if (!p.dead) WL_FEEL.update(p, dt, { sfx }); }
    CS.shake = Math.max(0, CS.shake - dt * 30); CS.hurt = Math.max(0, CS.hurt - dt); CS.shx = CS.shy = 0;
    CS.lookK += ((CS.mouse.look && !p.dead ? 1 : 0) - CS.lookK) * Math.min(1, dt * 8);
    CS.visibleBuildings = getVisibleBuildings(); updateInside(p);
    // touch: the right stick turns the head
    if (CS.touchMode && PART.tAim) { const ta = Math.hypot(PART.tAim.x, PART.tAim.y); if (ta > 0.13) { CS.fpYaw += PART.tAim.x * 2.6 * dt; CS.fpPitch = Math.max(-1, Math.min(1, CS.fpPitch - PART.tAim.y * 1.2 * dt)); } }
    // eye position: standing, driving (driver seat turns with the car) or dead (on the ground)
    let ex = p.x, ey = p.y, eh = EYE; const car = p.drive != null ? (CS.s.cars || []).find(q => q.id === p.drive) : null;
    if (car) { if (R.lastCar === car.id) CS.fpYaw += ang(car.ang - R.lastAng); R.lastCar = car.id; R.lastAng = car.ang; const Ty = B96_VEH.typeOf(car), u = -0.08 * Ty.L * 10, v = -0.24 * Ty.W * 10; ex = car.x + Math.cos(car.ang) * u - Math.sin(car.ang) * v; ey = car.y + Math.sin(car.ang) * u + Math.cos(car.ang) * v; eh = 1.2; }
    else R.lastCar = null;
    const mv = p.moving && !p.dead && !car ? 1 : 0; R.bob += dt * (p.sprinting ? 13 : 9) * mv; R.eye += ((p.dead ? 0.35 : eh) - R.eye) * Math.min(1, dt * (p.dead ? 2 : 12));
    const bobY = Math.sin(R.bob) * 0.035 * mv, rec = Math.min(0.12, Math.hypot(kick.x, kick.y) * 0.012);
    R.camera.position.set(m(ex), R.eye + bobY, m(ey));
    R.camera.rotation.set(CS.fpPitch + rec, -CS.fpYaw - Math.PI / 2, p.dead ? 0.5 : Math.sin(R.bob * 0.5) * 0.004 * mv);
    const fov = 72 - 26 * CS.lookK; if (Math.abs(fov - R.camera.fov) > 0.05) { R.camera.fov = fov; R.camera.updateProjectionMatrix(); } CS.fpFov = fov;
    // day and night: hemisphere + sun/moon, fog closes in at night (mobs see 16 m, the street is dark)
    const hr = CS.s.hour == null ? 10 : CS.s.hour, nk = CS.s.mode === 'base' ? 0.55 : nightK(hr), inside = CS.insideId >= 0;
    const fogC = new T.Color().setRGB(0.58 * (1 - nk) + 0.115 * nk, 0.63 * (1 - nk) + 0.175 * nk, 0.67 * (1 - nk) + 0.235 * nk, T.SRGBColorSpace);
    R.scene.fog.color.copy(fogC); R.scene.background.copy(fogC); R.scene.fog.density = 0.0065 * (1 - nk) + 0.034 * nk;
    R.hemi.intensity = 2.2 * (1 - nk) + 1.19 * nk; R.hemi.color.setRGB(0.75 * (1 - nk) + 0.45 * nk, 0.8 * (1 - nk) + 0.56 * nk, 0.85 * (1 - nk) + 0.78 * nk, T.SRGBColorSpace);
    R.sun.intensity = 1.6 * (1 - nk) + 0.47 * nk; R.sun.color.setRGB(1, 0.96 - 0.2 * nk, 0.9 + 0.1 * nk);
    // world
    FP3.stream(ex, ey, 5);
    FP3.drawDoors(ex, ey); FP3.drawContainers(ex, ey, p); FP3.drawMarkers(CS.s, p); FP3.drawSigns(CS.s, ex, ey);
    const list = [];
    { const cur = new Set(CS.s.enemies); for (const e of CS.prevEn || []) if (!cur.has(e)) { e.dead = true; e.hp = 0; e._cT = 0; CS.corpses.push(e); } CS.prevEn = CS.s.enemies.slice();
      for (let i = CS.corpses.length - 1; i >= 0; i--) { const c = CS.corpses[i]; c._cT += dt; if (c._cT > 8) { CS.corpses.splice(i, 1); continue; } list.push({ a: c, pl: false }); } }
    for (const e of CS.s.enemies) if (Math.abs(e.x - ex) < 1500 && Math.abs(e.y - ey) < 1500) list.push({ a: e, pl: false });
    for (const id in CS.s.players) { const q = CS.s.players[id]; if (id !== LOCAL && !q.dead && !q.extracted && q.drive == null) list.push({ a: q, pl: true }); }
    FP3.drawActors(list, dt); FP3.drawCars(CS.s, ex, ey, car ? car.id : null, dt); FP3.drawFx(CS.s, dt, { x: ex, y: ey });
    // lights: nearest street lamps (night), flashlight, muzzle flash, fires
    const ls = nk > 0.02 ? FP3.nearLamps(ex, ey, R.lamps.length) : [];
    R.lamps.forEach((L, i) => { const q = ls[i]; if (!q) { L.intensity = 0; return; } L.position.set(m(q.x), 7.1, m(q.y)); L.intensity = 95 * nk; });
    R.torch.intensity = p.flash && !p.dead ? 70 : 0;
    let mz = null; for (const f of CS.fx) if (f.k === 'light' && (!mz || f.life > mz.life)) mz = f;
    if (mz) { R.muzzle.position.set(m(mz.x), 1.4, m(mz.y)); R.muzzle.intensity = 40 * (mz.life / mz.max); R.muzzle.color.set(mz.color && mz.color[0] === '#' ? mz.color : '#ffd08a'); } else R.muzzle.intensity = 0;
    { let best = null, bd = 1e9; const X = CS.s._x; for (const fi of (X && X.fires) || []) { const d = Math.hypot(fi.x - ex, fi.y - ey); if (d < bd) { bd = d; best = fi; } } for (const c of CS.s.cars || []) if (c.state === 'burn') { const d = Math.hypot(c.x - ex, c.y - ey); if (d < bd) { bd = d; best = c; } }
      if (best && bd < 600) { R.fireL.position.set(m(best.x), 1.5, m(best.y)); R.fireL.intensity = 30 * (0.8 + 0.2 * Math.sin(performance.now() / 60)); } else R.fireL.intensity = 0; }
    R.sky(R.camera,fogC,nk);
    R.plate.begin();
    R.renderer.render(R.scene, R.camera);
    // weapon in hand
    if (!p.dead && !car && CS.started) { drawViewModel(p, dt, mv, nk); R.renderer.autoClear = false; R.renderer.clearDepth(); R.renderer.render(R.vScene, R.vCam); R.renderer.autoClear = true; }
    R.plate.finish();
    overlay(p, dt, car);
  }
  function drawViewModel(p, dt, mv, nk) {
    const V = R.vm, id = weaponId(p), kind = id === 'shotgun' || id === 'sawnoff' ? 'shotgun' : id === 'rifle' || id === 'ak' ? 'rifle' : id ? 'pistol' : null;
    V.pistol.visible = kind === 'pistol'; V.shotgun.visible = kind === 'shotgun'; V.rifle.visible = kind === 'rifle';
    V.rec = Math.max(V.rec * Math.exp(-dt * 14), Math.min(1, Math.hypot(kick.x, kick.y) / 6)); V.low += (((p.reload > 0 || p.search || p.melee > 0) ? 1 : 0) - V.low) * Math.min(1, dt * 10);
    const ads = CS.lookK, bx = Math.cos(R.bob) * 0.012 * mv, by = Math.abs(Math.sin(R.bob)) * 0.014 * mv;
    V.hands.visible = !!kind; const longGun = kind === 'shotgun' || kind === 'rifle'; V.left.position.set(longGun ? -0.01 : -0.03, longGun ? -0.05 : -0.075, longGun ? -0.4 : -0.05); V.lArm.position.set(longGun ? -0.1 : -0.1, longGun ? -0.1 : -0.12, longGun ? -0.2 : 0.07); V.g.position.set(0.2 * (1 - ads) + bx, -0.21 + 0.07 * ads - by - V.low * 0.12, -0.5 + V.rec * 0.07);
    V.g.rotation.set(V.rec * 0.25 - V.low * 0.5, (1 - ads) * 0.04, 0);
    R.vSun.intensity = 1.2 * (1 - nk) + 0.83 * nk; R.vScene.children[0].intensity = 1.3 * (1 - nk) + 0.92 * nk + (p.flash ? 0.5 : 0);
  }

  // ---------------------------------------------------------------- screen overlay on the 2D canvas
  function txt(s, x, y, colr, font, align) { ctx.font = font || '600 12px "Chakra Petch", sans-serif'; ctx.textAlign = align || 'center'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(5,8,12,0.8)'; ctx.strokeText(s, x, y); ctx.fillStyle = colr; ctx.fillText(s, x, y); }
  function overlay(p, dt, car) {
    ctxScr(); ctx.clearRect(0, 0, CS.W, CS.H); ctx.globalAlpha = 1;
    const s = CS.s, cx = CS.W / 2, cy = CS.H / 2, t = performance.now() / 1000;
    // labels in the world: gate, metro entrances, shelter points, kiosk signs, base building names
    const G = s.map.gate, base = s.mode === 'base', has = base || S.invCount(p, C.EXTRACTION.keyItem) > 0;
    if (G) { const q = project(G.x, G.y, 3.7); if (q && q.d < 160) txt((base ? 'У РЕЙД' : 'БЛОКПОСТ') + (q.d > 6 ? ' · ' + Math.round(q.d) + ' м' : ''), q.x, q.y, has ? '#22f2ff' : '#8f98ad', '700 12px "Chakra Petch", sans-serif');
      if (p.extract > 0) ring(cx, cy + 60, 22, Math.min(1, p.extract / (base ? 1 : C.EXTRACTION.holdTime)), '#b6ff3d'); }
    if (!base) for (const n of s.map.nodes || []) { const q = project(n.x, n.y, 3.7); if (!q || q.d > 90 || (q.d > 12 && !WL_SIM.API.los(s, p, n))) continue; txt('ВХІД У МЕТРО · ' + n.name + (n.open ? '' : ' (зачинено)'), q.x, q.y, n.open ? '#b6ff3d' : '#8f98ad', '700 11px "Chakra Petch", sans-serif');
      if (p.nodeT > 0 && Math.hypot(n.x - p.x, n.y - p.y) < n.r) ring(cx, cy + 60, 18, Math.min(1, p.nodeT / (n.open ? 15 : 3)), '#ffffff'); }
    for (const pt of s.map.points || []) { const q = project(pt.x, pt.y, 1.6); if (!q || q.d > 30) continue; const near = Math.hypot(pt.x - p.x, pt.y - p.y) < pt.r; txt(pt.name + (near ? ' · E' : ''), q.x, q.y, near ? '#ffffff' : '#8f98ad'); }
    for (const b of s.map.blds || []) { const q = project(b.x + b.w / 2, b.y + b.h / 2, 3.6); if (q && q.d < 40) txt(b.name, q.x, q.y, 'rgba(200,212,230,0.75)', '700 11px "Chakra Petch", sans-serif'); }
    for (const b of CS.visibleBuildings || []) { if (!b.sign) continue; const q = project(b.c.x, b.c.y, (b.h || 3) + 0.6); if (!q || q.d > 70) continue; const colr = b.id % 2 ? '#ff4a6e' : '#3df2ff', fl = Math.sin(t * 6 + b.id * 2.3) > 0.92 ? 0.35 : 1; ctx.globalAlpha = fl; ctx.shadowColor = colr; ctx.shadowBlur = 9; txt(b.sign, q.x, q.y, colr, '700 13px "Chakra Petch", sans-serif'); ctx.shadowBlur = 0; ctx.globalAlpha = 1; }
    // wounded or alert enemies: health bar and mark over the head, only when in sight and close
    for (const e of s.enemies) { const d = Math.hypot(e.x - p.x, e.y - p.y); if (d > 350) continue; const hurt = e.hp < e.maxHp, LK = window.WL_ENEMIES && WL_ENEMIES.look ? WL_ENEMIES.look(e) : null; if (!hurt && !(LK && LK.mark)) continue;
      if (!WL_SIM.API.los(s, p, e)) continue; const q = project(e.x, e.y, 2.05); if (!q) continue;
      if (hurt) { const w = 34, x0 = q.x - w / 2; ctx.fillStyle = 'rgba(0,0,0,0.65)'; ctx.fillRect(x0 - 1, q.y - 1, w + 2, 5.5); ctx.fillStyle = '#f08a24'; ctx.fillRect(x0, q.y, w * Math.max(0, e.hp / e.maxHp), 3.5); }
      if (LK && LK.mark) txt(LK.mark, q.x, q.y - 8, LK.mark === '!' ? '#ff3ea5' : '#ffd24a', '700 14px "Chakra Petch", sans-serif'); }
    CS.floaters = CS.floaters.filter(f => (f.life -= dt) > 0);
    for (const f of CS.floaters) { const q = project(f.x, f.y, 1.9 + (0.8 - f.life) * 0.8); if (!q) continue; ctx.globalAlpha = Math.min(1, f.life * 2); txt(f.text, q.x, q.y, f.color, '700 13px "JetBrains Mono", monospace'); } ctx.globalAlpha = 1;
    // screen layers: vignette, hurt, damage direction, crosshair, prompts
    const vg = ctx.createRadialGradient(cx, cy, Math.min(CS.W, CS.H) * 0.45, cx, cy, Math.max(CS.W, CS.H) * 0.75); vg.addColorStop(0, 'rgba(3,6,12,0)'); vg.addColorStop(1, 'rgba(3,6,12,0.55)'); ctx.fillStyle = vg; ctx.fillRect(0, 0, CS.W, CS.H);
    { const lowHp = p.maxHp ? Math.max(0, 1 - p.hp / p.maxHp - 0.55) * 1.6 : 0, ha = Math.min(1, CS.hurt * 2.2 + lowHp * (0.6 + 0.4 * Math.sin(s.t * 4)));
      if (ha > 0.01 && !p.dead) { const rg = ctx.createRadialGradient(cx, cy, Math.min(CS.W, CS.H) * 0.25, cx, cy, Math.max(CS.W, CS.H) * 0.75); rg.addColorStop(0, 'rgba(150,10,20,0)'); rg.addColorStop(1, `rgba(150,10,20,${0.75 * ha})`); ctx.fillStyle = rg; ctx.fillRect(0, 0, CS.W, CS.H); } }
    for (let i = dirMarks.length - 1; i >= 0; i--) { const mk = dirMarks[i]; mk.t -= dt; if (mk.t <= 0) { dirMarks.splice(i, 1); continue; }
      const a = ang(Math.atan2(mk.y - p.y, mk.x - p.x) - CS.fpYaw) - Math.PI / 2, k = mk.t / mk.max, Rr = Math.min(CS.W, CS.H) * 0.3;
      ctx.strokeStyle = mk.hit ? `rgba(255,50,60,${0.9 * k})` : `rgba(255,140,60,${0.55 * k})`; ctx.lineWidth = mk.hit ? 7 : 4; ctx.lineCap = 'round'; ctx.beginPath(); ctx.arc(cx, cy, Rr, a - 0.22, a + 0.22); ctx.stroke(); }
    if (!p.dead && !p.extracted && CS.started) {
      if (S.weaponStats(p) && !car) crosshair(p, cx, cy);
      prompts(p, cx, cy, car);
      if (!base && has) compass(G, p);
      if (window.WL_FEEL) WL_FEEL.drawScreen(ctx, p, { cam: CS.cam, zoom: CS.zoom, W: CS.W, H: CS.H, mouse: { x: cx, y: cy }, t: s.t });
      if (CS.mode === 'raid' && car) carHint(p);
    }
    if (CS.mode === 'raid' && !p.dead && CS.started) { const hh = Math.floor(s.hour == null ? 10 : s.hour), mm = Math.floor(((s.hour == null ? 10 : s.hour) - hh) * 60); txt(String(hh).padStart(2, '0') + ':' + String(mm).padStart(2, '0'), CS.W - 16, 24, 'rgba(190,200,210,0.75)', '600 13px "IBM Plex Mono", monospace', 'right'); }
    if (CS.started && !CS.ended && !p.dead && !CS.touchMode && document.pointerLockElement !== cv && !uiOpen()) { ctx.fillStyle = 'rgba(5,8,12,0.6)'; ctx.fillRect(cx - 190, cy + 70, 380, 28); txt('Клік по екрану — керувати поглядом мишею (Esc — відпустити)', cx, cy + 89, '#e6ecf2'); }
  }
  function ring(x, y, r, k, colr) { ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,255,255,0.15)'; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke(); ctx.strokeStyle = colr; ctx.beginPath(); ctx.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + k * TAU); ctx.stroke(); }
  function crosshair(p, cx, cy) {
    const gap = 5 + Math.min(18, (p.bloom || 0) * 3) + (p.moving ? 4 : 0), L = 7;
    for (const [w, c] of [[4, 'rgba(7,6,11,0.7)'], [1.6, '#f4f7ff']]) { ctx.lineWidth = w; ctx.strokeStyle = c; ctx.beginPath(); ctx.moveTo(cx - gap - L, cy); ctx.lineTo(cx - gap, cy); ctx.moveTo(cx + gap, cy); ctx.lineTo(cx + gap + L, cy); ctx.moveTo(cx, cy - gap - L); ctx.lineTo(cx, cy - gap); ctx.moveTo(cx, cy + gap); ctx.lineTo(cx, cy + gap + L); ctx.stroke(); }
    ctx.fillStyle = '#f4f7ff'; ctx.fillRect(cx - 1, cy - 1, 2, 2);
    if (p.reload > 0) txt('перезаряджання…', cx, cy + 34, '#f4f7ff', '600 11px "JetBrains Mono", monospace');
  }
  function prompts(p, cx, cy, car) {
    const s = CS.s;
    if (p.pry && !p.search) { const D = (window.WL_HOUSES_SIM && WL_HOUSES_SIM.near(s, p, 22) || {}).o; if (D) { ring(cx, cy, 22, Math.min(1, p.pry.t / p.pry.need), '#ff4d5e'); txt('ЗЛАМ · шум', cx, cy - 32, '#ff4d5e'); } return; }
    if (p.search) { const c = s.containers.find(q => q.id === p.search.id); if (c) ring(cx, cy, 22, Math.min(1, p.search.t / p.search.need), '#ffb23d'); return; }
    let best = null, bd = 20; for (const c of s.containers) if (!c.searched && Math.abs(c.x - p.x) < bd && Math.abs(c.y - p.y) < bd && (c.inb == null || c.inb === CS.insideId)) { const d = Math.hypot(c.x - p.x, c.y - p.y); if (d < bd) { bd = d; best = c; } }
    let line = best ? `[E] ${C.CONTAINERS[best.kind].name}` : null, colr = '#f4f2ff';
    if (!line && !car && CS.mode === 'raid') for (const c of s.cars || []) { if (c.state === 'wreck' || B96_VEH.distTo(c, p.x, p.y) > 26) continue; line = c.locked ? '[E] розкрити й обшукати · постріл розбиває скло' : '[F] сісти · [E] обшукати'; colr = c.locked ? '#ffb23d' : '#3df2ff'; break; }
    if (line) txt(line, cx, cy + 54, colr);
  }
  function compass(G, p) { // the gate is off screen: an arrow on the edge, turned to where it is relative to the view
    const q = project(G.x, G.y, 1.5); if (q && q.x > 40 && q.x < CS.W - 40 && q.y > 40 && q.y < CS.H - 40) return;
    const a = ang(Math.atan2(G.y - p.y, G.x - p.x) - CS.fpYaw) - Math.PI / 2, cx = CS.W / 2, cy = CS.H / 2, k = Math.min((CS.W / 2 - 40) / Math.abs(Math.cos(a) || 1e-6), (CS.H / 2 - 60) / Math.abs(Math.sin(a) || 1e-6));
    ctx.save(); ctx.translate(cx + Math.cos(a) * k, cy + Math.sin(a) * k); ctx.rotate(a); ctx.fillStyle = '#22f2ff'; ctx.strokeStyle = '#06141a'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(14, 0); ctx.lineTo(-8, -9); ctx.lineTo(-4, 0); ctx.lineTo(-8, 9); ctx.closePath(); ctx.stroke(); ctx.fill(); ctx.restore();
  }
  Object.assign(PART, { renderFP });
})();
