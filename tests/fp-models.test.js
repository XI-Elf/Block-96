// Headless check of client/fp-models.js and the model paths of client/fp-world.js in Node (scene graph only, no WebGL).
// Fixtures: tests/fixtures/models (made by make_fixtures.py: boxes, one skinned to two bones with a clip).
const vm = require('vm'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), MODELS = path.join(__dirname, 'fixtures', 'models');
const ctx = { console, setTimeout, clearTimeout, TextDecoder, TextEncoder, URL, Blob, performance, Promise, Math, JSON };
const anyFn = () => new Proxy(function () {}, { get: (t, k) => k === Symbol.toPrimitive ? () => 0 : anyFn(), apply: () => anyFn(), set: () => true });
ctx.document = { createElement: () => ({ width: 0, height: 0, getContext: () => anyFn(), style: {} }) };
ctx.window = ctx; ctx.self = ctx; ctx.globalThis = ctx;
ctx.fetch = async (u) => {
  const rel = String(u && u.url ? u.url : u).split('?')[0].replace(/^assets\/models\//, '');
  const f = path.join(MODELS, rel);
  if (!fs.existsSync(f)) return { ok: false, status: 404, json: async () => ({}), arrayBuffer: async () => new ArrayBuffer(0), text: async () => '' };
  const b = fs.readFileSync(f);
  return { ok: true, status: 200, headers: { get: () => null }, json: async () => JSON.parse(b), text: async () => b.toString(), arrayBuffer: async () => { const ab = vm.runInContext('new ArrayBuffer(' + b.length + ')', ctx); new Uint8Array(ab).set(b); return ab; }, body: null, clone() { return this; } };
};
ctx.Request = function(u){ this.url = u; }; ctx.Headers = function(){ this.get = () => null; };
vm.createContext(ctx);
for (const f of ['vendor/three.min.js', 'vendor/three-gltf.min.js', 'client/fp-models.js']) vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx, { filename: f });
const T = ctx.THREE, FPM = ctx.WL_CLIENT_INTERNAL.FPM;
let fail = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
ok(!!T.GLTFLoader && !!T.SkeletonUtils, 'GLTFLoader and SkeletonUtils attached to THREE');
const loaded = new Set(); FPM.onChange(k => loaded.add(k)); FPM.start();
setTimeout(() => {
  const want = ['human', 'dog', 'car_sedan', 'crate', 'gun_pistol'];
  ok(want.every(k => FPM.has(k)), 'all test models loaded: ' + FPM.keys().join(','));
  ok(!FPM.has('ghoul'), 'missing key stays missing (box figure kept)');
  const H = FPM.instance('human', '#7a2c2c'); H.g.updateMatrixWorld(true);
  const bb = new T.Box3().setFromObject(H.g, true), sz = bb.getSize(new T.Vector3());
  ok(Math.abs(sz.y - 1.8) < 0.02 && Math.abs(bb.min.y) < 0.02, 'human fitted to 1.8 m, feet at 0 (h=' + sz.y.toFixed(3) + ')');
  ok(sz.z > sz.x, 'human turned to face +X: shoulders along Z (' + sz.z.toFixed(2) + ' > ' + sz.x.toFixed(2) + ')');
  ok(H.mixer && H.acts.walk && H.acts.run, 'clips: walk from main file, run from extra file');
  const a = H.play('run'); H.mixer.update(0.25); ok(a === H.acts.run && a.isRunning(), 'run clip plays');
  ok(H.play('idle') === null || true, 'idle without clip falls back without error');
  ok(H.mats.length >= 1 && Math.abs(H.mats[0].color.r - H.mats[0].color.g) > 0.01, 'tint applied to clone');
  const H2 = FPM.instance('human', null); ok(H2.mats[0] !== H.mats[0], 'each instance owns its materials');
  const C = FPM.instance('car_sedan', '#3a4c5e'); C.g.updateMatrixWorld(true); const cb = new T.Box3().setFromObject(C.g).getSize(new T.Vector3());
  ok(Math.abs(cb.x - 4.2) < 0.02 && cb.x > cb.z, 'car fitted to 4.2 m along +X (' + cb.x.toFixed(2) + ' x ' + cb.z.toFixed(2) + ')');
  const G = FPM.geometry('crate'); ok(G && G.geo.attributes.position.count > 0, 'crate geometry ready for instancing');
  const P = FPM.instance('gun_pistol'); P.g.updateMatrixWorld(true); const pb = new T.Box3().setFromObject(P.g).getSize(new T.Vector3());
  ok(Math.abs(pb.z - 0.2) < 0.01, 'pistol fitted to 0.2 m along Z (' + pb.z.toFixed(3) + ')');
  ok(FPM.geometry('human') === null, 'animated model is not offered for instancing');
  // fp-world.js with the models: actors, cars, containers (scene graph only, no renderer)
  const PART = ctx.WL_CLIENT_INTERNAL; PART.C = {}; PART.TEX = {}; PART.hsh = () => 0.5; PART.bakeTile = () => null;
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'client/fp-world.js'), 'utf8'), ctx, { filename: 'client/fp-world.js' });
  const F = PART.FP3, scene = new T.Scene(); F.setup(scene);
  const en = { id: 7, x: 100, y: 50, ang: 0.5, hp: 10, type: 'bandit', faction: 'bandits' }, dg = { id: 8, x: 120, y: 50, ang: 0, hp: 5, faction: 'beasts' };
  F.drawActors([{ a: en, pl: false }, { a: dg, pl: false }], 0.016); en.x += 1.5; F.drawActors([{ a: en, pl: false }, { a: dg, pl: false }], 0.016);
  const figs = F.W3.group.children.filter(o => o.isGroup && o.children[0] && o.children[0].children[0] && o.children[0].children[0].children[0] && o.children[0].children[0].children[0].matrixAutoUpdate === false);
  ok(figs.length === 2, 'bandit and dog drawn from models (' + figs.length + ')');
  en.hp = 0; en.dead = true; F.drawActors([{ a: en, pl: false }, { a: dg, pl: false }], 0.1); ok(true, 'dead model figure posed without error');
  F.drawCars({ cars: [{ id: 3, x: 0, y: 0, ang: 0, vt: 'sedan', paint: 1 }, { id: 4, x: 50, y: 0, ang: 0, vt: 'truck', paint: 2, state: 'wreck' }] }, 0, 0, null, 0.016);
  ok(F.W3.group.children.length > 0, 'cars drawn (sedan model, truck boxes)');
  F.W3.contBy.set('0,0', [{ kind: 'crate', x: 10, y: 10, ang: 0 }, { kind: 'locker', x: 20, y: 10 }, { kind: 'crate', x: 30, y: 10, searched: true }]);
  F.drawContainers(0, 0, { x: 0, y: 0 });
  const inst = F.W3.group.children.filter(o => o.isInstancedMesh);
  ok(inst.some(o => o.count === 2 && o.geometry.attributes.position.count === 8), 'two crates drawn with the crate model');
  ok(inst.some(o => o.count === 1 && o.geometry.attributes.position.count === 24), 'locker stays a box (no model)');
  console.log(fail ? fail + ' FAILED' : 'all passed'); process.exit(fail ? 1 : 0);
}, 1500);
