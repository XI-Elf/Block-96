/* Block-96 boot loader.
 * 1. Shows a loading screen.
 * 2. Fetches the map data (world15.json, road_network.json) asynchronously, in parallel, and exposes it as
 *    window.B96_WORLD and window.B96_ROAD_DATA (consumed by modules/bridges.js, road_network.js, sim.js, ...).
 * 3. Then injects the remaining game scripts in the exact order listed in SCRIPTS (async=false keeps the order,
 *    the files still download in parallel) and removes the loading screen when the last one has run.
 * Cache busting: every data/script URL gets ?v=<BUILD>. Bump BUILD on every release.
 * Needs http(s): fetch() of local JSON is blocked on file:// (serve the folder, e.g. `python3 -m http.server`).
 * Node tests do not use this file: tests/harness.js loads the same JSON files itself.
 * window.B96_READY === true and the 'b96:ready' event fire after game.js has run.
 */
(function () {
  'use strict';
  const BUILD = 'v87.0';
  const DATA = [
    { url: 'world15.json', key: 'B96_WORLD', weight: 5 },
    { url: 'road_network.json', key: 'B96_ROAD_DATA', weight: 2 },
  ];
  const SCRIPTS = [
    'road_network.js', 'modules/bridges-data.js', 'modules/bridges.js', 'nav.js', 'modules/interiors_sim.js',
    'sim/core.js', 'sim/genmap.js', 'sim/gencity.js', 'sim/genworld.js', 'sim/entities.js', 'sim/combat.js', 'sim/cars.js', 'sim/player.js', 'sim/enemies-builtin.js', 'sim.js',
    'behavior/factions.js', 'enemies.js', 'player.js', 'hud.js', 'feel.js', 'threat.js', 'modules/vision.js',
    'behavior/extras.js', 'modules/vehicle-view.js', 'modules/characters.js', 'modules/graffiti.js',
    'modules/interiors.js', 'modules/start.js', 'modules/map.js', 'modules/shop.js', 'modules/save.js',
    'modules/audio.js',
    'vendor/three.min.js',
    'client/state.js', 'client/ground.js', 'client/input.js', 'client/events.js', 'client/fog.js', 'client/lights.js', 'client/overlays.js', 'client/draw-buildings.js', 'client/draw-props.js', 'client/draw-actors.js', 'client/render.js', 'client/fp-world.js', 'client/fp.js', 'client/hud.js', 'client/raid.js', 'client/wallwrite.js', 'game.js',
  ];
  const v = u => u + '?v=' + BUILD;
  const SCRIPT_WEIGHT = 1;
  const total = DATA.reduce((a, d) => a + d.weight, 0) + SCRIPTS.length * SCRIPT_WEIGHT;
  let done = 0;

  // ---- loading screen (plain DOM, textContent only) ----
  const box = document.createElement('div');
  box.id = 'b96Loading';
  box.setAttribute('role', 'status');
  box.style.cssText = 'position:fixed;inset:0;z-index:9999;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;background:#07090c;color:#cfd8dc;font:500 15px "Chakra Petch",system-ui,sans-serif;letter-spacing:.06em';
  const title = document.createElement('div');
  title.textContent = 'BLOCK-96';
  title.style.cssText = 'font-size:28px;font-weight:700;letter-spacing:.2em';
  const msg = document.createElement('div');
  msg.textContent = 'Завантаження міста…';
  const bar = document.createElement('div');
  bar.style.cssText = 'width:min(320px,70vw);height:6px;background:#1b2229;border-radius:3px;overflow:hidden';
  const fill = document.createElement('div');
  fill.style.cssText = 'width:0;height:100%;background:#2fd6c8;transition:width .15s linear';
  bar.appendChild(fill);
  box.append(title, msg, bar);
  (document.body || document.documentElement).appendChild(box);

  function progress(add) {
    done += add;
    fill.style.width = Math.min(100, Math.round(done / total * 100)) + '%';
  }
  function fail(what, err) {
    msg.textContent = 'Не вдалося завантажити: ' + what + (location.protocol === 'file:' ? ' — відкрий гру через http(s), а не file://' : '');
    msg.style.color = '#ff6b5b';
    fill.style.background = '#ff6b5b';
    if (window.console) console.error('B96 loader:', what, err);
  }

  function loadData(d) {
    return fetch(v(d.url), { credentials: 'same-origin' })
      .then(r => { if (!r.ok) throw new Error(d.url + ' HTTP ' + r.status); return r.json(); })
      .then(obj => { if (d.key === 'B96_WORLD') localizeDistricts(obj); window[d.key] = obj; progress(d.weight); });
  }
  // world15.json keeps the editor's original names; the game shows the Ukrainian ones from config.js (DISTRICT_NAMES).
  function localizeDistricts(W) {
    const N = window.WL_CONFIG && WL_CONFIG.DISTRICT_NAMES;
    if (N && W && Array.isArray(W.districts)) for (const z of W.districts) if (z && N[z.id]) z.name = N[z.id];
  }

  function injectScripts() {
    return new Promise((resolve, reject) => {
      let left = SCRIPTS.length;
      SCRIPTS.forEach(src => {
        const el = document.createElement('script');
        el.src = v(src);
        el.async = false; // execute in insertion order
        el.onload = () => { progress(SCRIPT_WEIGHT); if (--left === 0) resolve(); };
        el.onerror = () => reject(new Error('script ' + src));
        document.body.appendChild(el);
      });
    });
  }

  Promise.all(DATA.map(loadData))
    .then(injectScripts)
    .then(() => {
      window.B96_READY = true;
      box.remove();
      window.dispatchEvent(new Event('b96:ready'));
    })
    .catch(e => fail(e && e.message || 'data', e));
})();
