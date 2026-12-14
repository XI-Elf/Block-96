// v87: the painted 3D textures in assets/painted/ match the list in client/fp-world.js, are 512x512 PNG, and have an old tile with the same name.
const fs = require('fs'), path = require('path'), assert = require('assert');
const ROOT = path.join(__dirname, '..');
const src = fs.readFileSync(path.join(ROOT, 'client/fp-world.js'), 'utf8');
const m = src.match(/const PAINTED = \[([^\]]+)\]/); assert(m, 'PAINTED list not found in client/fp-world.js');
const list = m[1].split(',').map(s => s.trim().replace(/'/g, '')).filter(Boolean);
const dir = path.join(ROOT, 'assets/painted');
const files = fs.readdirSync(dir).filter(f => f.endsWith('.png')).map(f => f.slice(0, -4)).sort();
assert.deepStrictEqual(files, [...list].sort(), 'assets/painted/*.png and the PAINTED list differ');
for (const n of list) {
  const b = fs.readFileSync(path.join(dir, n + '.png'));
  assert.strictEqual(b.toString('latin1', 1, 4), 'PNG', n + ' is not a PNG');
  assert.strictEqual(b.readUInt32BE(16), 512, n + ' width'); assert.strictEqual(b.readUInt32BE(20), 512, n + ' height');
  assert(fs.existsSync(path.join(ROOT, 'assets', n + '.png')), n + ' has no old tile in assets/ (the iso view and the ?paint=0 fallback use it)');
}
assert(fs.existsSync(path.join(dir, 'README.md')), 'assets/painted/README.md (source and terms) is missing');
console.log('painted textures: ' + list.length + ' passed');
