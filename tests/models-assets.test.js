// Loads the real assets/models/index.json and every model it lists through client/fp-models.js in Node (no WebGL).
// Checks: each listed file exists and loads, the fitted size matches the spec, and the file stays small enough to ship.
const vm = require('vm'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), MODELS = path.join(ROOT, 'assets', 'models');
const ctx = { console, setTimeout, clearTimeout, TextDecoder, TextEncoder, URL, Blob, performance, Promise, Math, JSON };
const anyFn = () => new Proxy(function () {}, { get: (t, k) => k === Symbol.toPrimitive ? () => 0 : anyFn(), apply: () => anyFn(), set: () => true });
ctx.document = { createElement: () => ({ width: 0, height: 0, getContext: () => anyFn(), style: {} }), createElementNS: () => ({ style: {}, addEventListener() {}, removeEventListener() {} }) };
ctx.window = ctx; ctx.self = ctx; ctx.globalThis = ctx;
ctx.createImageBitmap = async () => ({ width: 1, height: 1, close() {} });
ctx.fetch = async (u) => {
  const rel = String(u && u.url ? u.url : u).split('?')[0].replace(/^assets\/models\//, '');
  const f = path.join(MODELS, rel);
  if (!fs.existsSync(f)) return { ok: false, status: 404, json: async () => ({}), arrayBuffer: async () => new ArrayBuffer(0), text: async () => '' };
  const b = fs.readFileSync(f);
  return { ok: true, status: 200, headers: { get: () => null }, json: async () => JSON.parse(b), text: async () => b.toString(), arrayBuffer: async () => { const ab = vm.runInContext('new ArrayBuffer(' + b.length + ')', ctx); new Uint8Array(ab).set(b); return ab; }, blob: async () => ({ size: b.length }), body: null, clone() { return this; } };
};
ctx.Request = function (u) { this.url = u; }; ctx.Headers = function () { this.get = () => null; };
vm.createContext(ctx);
for (const f of ['vendor/three.min.js', 'vendor/three-gltf.min.js', 'client/fp-models.js']) vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx, { filename: f });
const T = ctx.THREE, FPM = ctx.WL_CLIENT_INTERNAL.FPM;
let fail = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
const idx = JSON.parse(fs.readFileSync(path.join(MODELS, 'index.json'), 'utf8'));
const KEYS = ['human', 'ghoul', 'dog', 'car_sedan', 'car_niva', 'car_van', 'car_truck', 'crate', 'locker', 'bin', 'gun_pistol', 'gun_shotgun', 'gun_rifle'];
for (const [k, s] of Object.entries(idx)) {
  ok(KEYS.includes(k), k + ': key is one the game uses');
  ok(s.file && fs.existsSync(path.join(MODELS, s.file)), k + ': file ' + s.file + ' exists');
  if (s.file && fs.existsSync(path.join(MODELS, s.file))) ok(fs.statSync(path.join(MODELS, s.file)).size < 1.5e6, k + ': file under 1.5 MB');
  ok(!!(s.height || s.length), k + ': has height or length');
}
FPM.start();
setTimeout(() => {
  for (const [k, s] of Object.entries(idx)) {
    ok(FPM.has(k), k + ': loaded');
    if (!FPM.has(k)) continue;
    const R = FPM.instance(k, '#808080'); R.g.updateMatrixWorld(true);
    const sz = new T.Box3().setFromObject(R.g).getSize(new T.Vector3());
    if (s.height) ok(Math.abs(sz.y - s.height) < 0.02, k + ': height ' + sz.y.toFixed(2) + ' m');
    else ok(Math.abs(Math.max(sz.x, sz.z) - s.length) < 0.02, k + ': length ' + Math.max(sz.x, sz.z).toFixed(2) + ' m');
    let tris = 0; R.g.traverse(o => { if (o.isMesh) tris += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; });
    ok(tris > 0 && tris <= 30000, k + ': ' + tris + ' triangles (limit 30000)');
  }
  console.log(fail ? fail + ' FAILED' : 'all passed'); process.exit(fail ? 1 : 0);
}, 3000);
