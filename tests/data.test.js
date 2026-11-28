// Map data lives in JSON (world15.json, road_network.json), loaded by modules/loader.js in the browser and by tests/harness.js in node.
const fs = require('fs'), path = require('path'), assert = require('assert');
const H = require('./harness');
let fail = 0; const t = (n, f) => { try { f(); console.log('ok  ', n); } catch (e) { fail++; console.log('FAIL', n, '-', e.message); } };
const read = f => fs.readFileSync(path.join(H.ROOT, f), 'utf8');

t('world15.json parses and has the world layers', () => {
  const W = JSON.parse(read('world15.json'));
  for (const k of ['mPerPx', 'w', 'h', 'water', 'park', 'waterRle', 'parkRle', 'bridges', 'buildings', 'districts', 'districtRle', 'rail', 'userObjs']) assert(k in W, 'missing ' + k);
  assert.strictEqual(W.districts.length, 16, 'districts');
  assert(W.buildings && Object.keys(W.buildings).length > 0, 'buildings');
});
t('road_network.json parses and has the road raster', () => {
  const N = JSON.parse(read('road_network.json'));
  for (const k of ['road', 'roadRle', 'roadSamples', 'mapWidth', 'mapHeight', 'rasterDownscale', 'districts']) assert(k in N, 'missing ' + k);
  assert.strictEqual(N.districts.length, 16, 'districts');
});
t('world15.js / road_network.js carry no embedded map data', () => {
  assert(!fs.existsSync(path.join(H.ROOT, 'world15.js')), 'world15.js must not exist (data is in world15.json)');
  assert(read('road_network.js').length < 20000, 'road_network.js should be code only');
});
t('harness loads data: roads and bridges applied to the world', () => {
  const w = H.load();
  const W = w.B96_WORLD, N = w.B96_ROAD_NETWORK;
  assert(W.roadRle === N.roadRle || W.roadRle.length === N.roadRle.length, 'road raster attached');
  assert(W.roadSamples.length > 0 && W.bridges.length > 0, 'roads/bridges');
  assert.strictEqual(w.B96_ROAD_DATA.districts.length, 16);
});
t('loader.js lists every script index.html needs and the data files', () => {
  const L = read('modules/loader.js'), I = read('index.html');
  assert(/world15\.json/.test(L) && /road_network\.json/.test(L), 'data files');
  assert(!/world15\.js/.test(I), 'index.html must not load world15.js');
  for (const f of ['sim.js', 'game.js', 'road_network.js', 'modules/save.js']) assert(L.includes("'" + f + "'"), f + ' in loader SCRIPTS');
});
if (fail) { console.log(fail + ' failed'); process.exit(1); } console.log('all passed');
