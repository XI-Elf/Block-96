// First-person view: optional 3D models (glTF/GLB) for figures that client/fp-world.js and client/fp.js otherwise build from boxes.
// The list of models lives in assets/models/index.json. A key that is missing there, or a file that fails to load, keeps the
// box figure, so the game works with no models at all. Reads nothing from the simulation; draws nothing by itself.
// Part of the client split (internal shared registry window.WL_CLIENT_INTERNAL). Load order: after vendor/three-gltf.min.js,
// before client/fp-world.js.
//
// index.json: { "<key>": { "file": "human.glb", "height": 1.8 | "length": 4.2, "yaw": 1.5708, "tint": 0.6,
//                          "clips": { "walk": "human_walk.glb", "run": "human_run.glb", "death": "human_death.glb" } } }
// Keys used by the game: human, ghoul, dog, car_sedan, car_niva, car_van, car_truck, crate, locker, bin,
//                        gun_pistol, gun_shotgun, gun_rifle.
// height / length: the model is scaled so its height (Y) or its longest horizontal side equals this, in metres.
// yaw: extra turn around Y, radians, applied before fitting. Figures face +X in the world (glTF models usually face +Z,
//      so the default for figures is +PI/2); weapons in hand face -Z (default PI).
// tint: 0..1, how strongly a figure's outfit colour (modules/characters.js) is multiplied into the model's own colours.
// clips: extra files whose first animation is played on the model's skeleton; animations inside the main file are used too,
//        matched by name (idle, walk, run, death).
'use strict';
(function () {
  const PART = (window.WL_CLIENT_INTERNAL = window.WL_CLIENT_INTERNAL || {});
  const T = window.THREE;
  if (!T || !T.GLTFLoader) return; // no three.js or no loader: every figure stays a box figure
  const BASE = 'assets/models/';
  const GUN = { gun_pistol: 1, gun_shotgun: 1, gun_rifle: 1 };
  const reg = new Map();   // key -> { spec, scene, clips: {name: AnimationClip}, fit: Matrix4, geo, mat }
  const listeners = [];
  let started = false;

  function clipName(n) { n = String(n || '').toLowerCase(); return /death|die|dead/.test(n) ? 'death' : /run|sprint/.test(n) ? 'run' : /walk/.test(n) ? 'walk' : /idle|stand/.test(n) ? 'idle' : n; }
  function fitMatrix(scene, spec, key) { // turn, scale to the target size, feet at y = 0, centred in x and z
    const yaw = spec.yaw != null ? spec.yaw : GUN[key] ? Math.PI : Math.PI / 2;
    const holder = new T.Group(); holder.rotation.y = yaw; holder.add(scene); holder.updateMatrixWorld(true);
    const box = new T.Box3().setFromObject(holder), size = box.getSize(new T.Vector3());
    holder.remove(scene);
    let k = 1;
    if (spec.height) k = spec.height / Math.max(1e-6, size.y);
    else if (spec.length) k = spec.length / Math.max(1e-6, Math.max(size.x, size.z));
    const c = box.getCenter(new T.Vector3());
    const M = new T.Matrix4().makeScale(k, k, k);
    M.multiply(new T.Matrix4().makeTranslation(-c.x, GUN[key] ? -c.y : -box.min.y, -c.z));
    M.multiply(new T.Matrix4().makeRotationY(yaw));
    return M;
  }
  function firstMesh(scene) { let me = null; scene.traverse(o => { if (!me && o.isMesh && !o.isSkinnedMesh) me = o; }); return me; }

  function loadOne(loader, key, spec) {
    const files = [spec.file].concat(Object.values(spec.clips || {}));
    Promise.all(files.map(f => loader.loadAsync(BASE + f))).then(gl => {
      const main = gl[0], clips = {};
      for (const a of main.animations || []) clips[clipName(a.name)] = a;
      Object.keys(spec.clips || {}).forEach((name, i) => { const a = gl[i + 1].animations && gl[i + 1].animations[0]; if (a) clips[name] = a; });
      main.scene.updateMatrixWorld(true);
      const e = { spec, scene: main.scene, clips, fit: fitMatrix(main.scene, spec, key), geo: null, mat: null };
      const me = firstMesh(main.scene); // static props are drawn instanced: one geometry and material, fit baked in
      if (me && !Object.keys(clips).length) { e.geo = me.geometry.clone(); e.geo.applyMatrix4(new T.Matrix4().multiplyMatrices(e.fit, me.matrixWorld)); e.mat = me.material; }
      reg.set(key, e);
      for (const f of listeners) f(key);
    }).catch(err => { console.warn('[models] ' + key + ': ' + (err && err.message || err) + ' (box figure kept)'); });
  }
  function start() {
    if (started) return; started = true;
    fetch(BASE + 'index.json', { cache: 'no-cache' }).then(r => r.ok ? r.json() : {}).catch(() => ({})).then(idx => {
      const loader = new T.GLTFLoader();
      for (const [key, spec] of Object.entries(idx || {})) if (spec && spec.file) loadOne(loader, key, spec);
    });
  }

  // a fresh copy of a model: { g, mats, mixer, act(name), anim } ; tint = CSS colour multiplied in by spec.tint
  function instance(key, tint) {
    const e = reg.get(key); if (!e) return null;
    const copy = T.SkeletonUtils ? T.SkeletonUtils.clone(e.scene) : e.scene.clone(true), mats = [];
    copy.traverse(o => {
      if (!o.isMesh) return;
      o.frustumCulled = !o.isSkinnedMesh; // skinned meshes keep their bind-pose bounds; animated limbs leave them
      o.material = (Array.isArray(o.material) ? o.material : [o.material]).map(mt => {
        const c = mt.clone();
        if (tint && e.spec.tint) c.color.setRGB(1, 1, 1).lerp(new T.Color(tint), e.spec.tint).multiply(mt.color);
        if (!c.emissive) c.emissive = new T.Color(0); mats.push(c); return c;
      });
      if (o.material.length === 1) o.material = o.material[0];
    });
    const fitG = new T.Group(); fitG.matrixAutoUpdate = false; fitG.matrix.copy(e.fit); fitG.add(copy);
    const g = new T.Group(); g.add(fitG);
    const R = { g, mats, mixer: null, acts: {}, cur: null };
    if (Object.keys(e.clips).length) {
      R.mixer = new T.AnimationMixer(copy);
      for (const [n, c] of Object.entries(e.clips)) R.acts[n] = R.mixer.clipAction(c);
      if (R.acts.death) { R.acts.death.setLoop(T.LoopOnce, 1); R.acts.death.clampWhenFinished = true; }
    }
    R.play = (name, fade) => { // cross-fade to an animation; falls back idle <- walk, run <- walk
      const a = R.acts[name] || (name === 'run' ? R.acts.walk : null) || (name === 'idle' ? null : R.acts.walk);
      if (a === R.cur) return a; if (R.cur) R.cur.fadeOut(fade || 0.2); if (a) a.reset().fadeIn(fade || 0.2).play(); R.cur = a; return a;
    };
    return R;
  }

  PART.FPM = {
    start,
    has: (key) => reg.has(key),
    instance,
    geometry: (key) => { const e = reg.get(key); return e && e.geo ? { geo: e.geo, mat: e.mat } : null; },
    onChange: (f) => listeners.push(f),
    keys: () => [...reg.keys()]
  };
})();
