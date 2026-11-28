// Block-96 build: turns the 30 classic <script> tags of index.html into two minified, content-hashed files
// (data.<hash>.js, game.<hash>.js) with source maps, and writes a ready-to-deploy folder `dist/`.
// Scripts stay classic (non-module): concatenation keeps the shared global scope the game relies on.
// Usage: node tools/build.mjs [--outdir dist] [--no-minify]
import { transform } from 'esbuild';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const opt = (name, def) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : def; };
const OUT = path.resolve(ROOT, opt('--outdir', 'dist'));
const MINIFY = !args.includes('--no-minify');
// Files copied next to the bundles. Everything the page loads at run time by relative URL must be listed here.
const STATIC = ['assets'];
// Map data (world15.json, road_network.json) is fetched by modules/loader.js at run time, so it is copied, not bundled.
const DATA_FILES = ['world15.json', 'road_network.json'];
const LOADER = 'modules/loader.js';

const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const SCRIPT_RE = /<script\s+src="([^"]+)"\s*><\/script>\s*\n?/g;
const srcs = [...html.matchAll(SCRIPT_RE)].map(m => m[1]);
if (!srcs.length) throw new Error('index.html has no <script src> tags');
const li = srcs.indexOf(LOADER);
if (li < 0) throw new Error('index.html must load ' + LOADER);
const loaderSrc = fs.readFileSync(path.join(ROOT, LOADER), 'utf8');
const SCRIPTS_RE = /const SCRIPTS = \[([\s\S]*?)\];/;
const m = loaderSrc.match(SCRIPTS_RE);
if (!m) throw new Error('cannot find SCRIPTS in ' + LOADER);
const loaded = [...m[1].matchAll(/'([^']+)'/g)].map(x => x[1]);
// Everything that runs before the loader plus everything the loader injects becomes one game bundle (same order as in the source build).
const gameFiles = [...srcs.slice(0, li), ...loaded];
const groups = { game: gameFiles };

// Per-file minify + index-format source map (sections), so DevTools shows the original file names.
async function bundle(name, files, override = {}) {
  let code = '', line = 0; const sections = [];
  for (const f of files) {
    const src = override[f] ?? fs.readFileSync(path.join(ROOT, f), 'utf8');
    const r = await transform(src, { minify: MINIFY, sourcemap: 'external', sourcefile: f, sourcesContent: true, target: 'es2020', charset: 'utf8', legalComments: 'none' });
    const js = r.code.replace(/\n+$/, '') + '\n;\n'; // ';' guards against files that end without a semicolon
    sections.push({ offset: { line, column: 0 }, map: JSON.parse(r.map) });
    code += js; line += js.split('\n').length - 1;
  }
  const hash = createHash('sha256').update(code).digest('hex').slice(0, 10);
  const file = `${name}.${hash}.js`;
  code += `//# sourceMappingURL=${file}.map\n`;
  fs.writeFileSync(path.join(OUT, file), code);
  fs.writeFileSync(path.join(OUT, file + '.map'), JSON.stringify({ version: 3, sections }));
  return { file, bytes: Buffer.byteLength(code), files };
}

fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT, { recursive: true });
const built = {};
for (const [name, files] of Object.entries(groups)) if (files.length) built[name] = await bundle(name, files);

// The loader gets the single game bundle as its script list and the bundle hash as the cache-busting build id.
const gh = built.game.file.split('.')[1];
const patched = loaderSrc.replace(SCRIPTS_RE, `const SCRIPTS = ['${built.game.file}'];`).replace(/const BUILD = '[^']*';/, `const BUILD = '${gh}';`);
built.loader = await bundle('loader', [LOADER], { [LOADER]: patched });
// index.html: keep the inline <script> blocks, replace all src tags by the loader bundle.
let first = true;
const out = html.replace(SCRIPT_RE, () => { if (!first) return ''; first = false; return `<script src="${built.loader.file}"></script>\n`; });
fs.writeFileSync(path.join(OUT, 'index.html'), out);
for (const p of [...STATIC, ...DATA_FILES]) fs.cpSync(path.join(ROOT, p), path.join(OUT, p), { recursive: true });

const kb = n => (n / 1024).toFixed(0) + ' KB';
console.log(`built ${gameFiles.length + 1} scripts -> ${Object.keys(built).length} bundles in ${path.relative(ROOT, OUT) || '.'}/`);
for (const [n, b] of Object.entries(built)) console.log(`  ${b.file}  ${kb(b.bytes)}  (${b.files.length} files)`);
