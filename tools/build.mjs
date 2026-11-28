// Block-96 build: turns the 30 classic <script> tags of index.html into two minified, content-hashed files
// (data.<hash>.js, game.<hash>.js) with source maps, and writes a ready-to-deploy folder `dist/`.
// Scripts stay classic (non-module): concatenation keeps the shared global scope the game relies on.
// The page itself loads boot.<hash>.js (config, dom, vehicles, loader); the loader then fetches the hashed map JSON and game.<hash>.js.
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
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const SCRIPT_RE = /<script\s+src="([^"]+)"\s*><\/script>\s*\n?/g;
const bootSrcs = [...html.matchAll(SCRIPT_RE)].map(m => m[1]); // classic scripts that index.html loads itself (the last one is modules/loader.js)
if (!bootSrcs.length) throw new Error('index.html has no <script src> tags');
const LOADER = 'modules/loader.js';
if (!bootSrcs.includes(LOADER)) throw new Error('index.html must load ' + LOADER);
const loaderSrc = fs.readFileSync(path.join(ROOT, LOADER), 'utf8');
const scriptsM = loaderSrc.match(/const SCRIPTS = \[([\s\S]*?)\];/);
if (!scriptsM) throw new Error('SCRIPTS array not found in ' + LOADER);
const gameSrcs = [...scriptsM[1].matchAll(/'([^']+)'/g)].map(m => m[1]); // scripts the loader injects after the data has arrived
const dataUrls = [...loaderSrc.matchAll(/url:\s*'([^']+)'/g)].map(m => m[1]);

// Per-file minify + index-format source map (sections), so DevTools shows the original file names.
// `patch` may rewrite the source of a single file before it is minified.
async function bundle(name, files, patch = {}) {
  let code = '', line = 0; const sections = [];
  for (const f of files) {
    const src = (patch[f] || (x => x))(fs.readFileSync(path.join(ROOT, f), 'utf8'));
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
  return { file, hash, bytes: Buffer.byteLength(code), files };
}

fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT, { recursive: true });
// 1. Map data: content-hashed copies of the JSON files the loader fetches.
const dataMap = {};
for (const u of dataUrls) {
  const buf = fs.readFileSync(path.join(ROOT, u));
  const h = createHash('sha256').update(buf).digest('hex').slice(0, 10);
  dataMap[u] = u.replace(/\.json$/, `.${h}.json`);
  fs.writeFileSync(path.join(OUT, dataMap[u]), buf);
}
// 2. Game scripts -> one bundle.
const game = await bundle('game', gameSrcs);
// 3. Boot scripts (config, dom, vehicles, loader) -> one bundle; the loader is patched to fetch the hashed data and the game bundle.
const BUILD = createHash('sha256').update(game.hash + Object.values(dataMap).join()).digest('hex').slice(0, 8);
const patchLoader = src => {
  let o = src.replace(scriptsM[0], `const SCRIPTS = ['${game.file}'];`).replace(/const BUILD = '[^']*';/, `const BUILD = '${BUILD}';`);
  for (const [from, to] of Object.entries(dataMap)) o = o.replace(`'${from}'`, `'${to}'`);
  if (o === src) throw new Error('loader patch had no effect');
  return o;
};
const boot = await bundle('boot', bootSrcs, { [LOADER]: patchLoader });
const built = { boot, game };

let first = true;
const out = html.replace(SCRIPT_RE, () => { if (!first) return ''; first = false; return `<script src="${boot.file}"></script>\n`; });
fs.writeFileSync(path.join(OUT, 'index.html'), out);
for (const p of [...STATIC, ...DATA_FILES]) fs.cpSync(path.join(ROOT, p), path.join(OUT, p), { recursive: true });

const kb = n => (n / 1024).toFixed(0) + ' KB';
console.log(`built ${bootSrcs.length + gameSrcs.length} scripts -> ${Object.keys(built).length} bundles in ${path.relative(ROOT, OUT) || '.'}/`);
for (const [n, b] of Object.entries(built)) console.log(`  ${b.file}  ${kb(b.bytes)}  (${b.files.length} files)`);
