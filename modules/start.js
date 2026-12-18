// Block-96: стартовий екран. Інтро-текст, v61: вибір банди перед рейдом (район, зовнішній вигляд, екіпірування, свої/чужі), старт о 00:00.
// Модуль самостійний: UI не залежить від game.js, sim-частина (friendly/provoke) без DOM і без Math.random.
// Підключати ПІСЛЯ world15.js (потрібні полігони районів), ДО game.js.
(function () {
  'use strict';
  const { html: hx, setHtml, h: el_ } = window.WL_DOM;
  const KEY = 'b96.home';
  const DEFAULT_ID = 'pavlov_yar';

  // Коротка фраза в шапці старту. Назву міста навмисно НЕ згадано.
  const INTRO = {
    tag: '16 районів · 8 банд · одна ніч',
    sub: 'Після розлому 1996 року ельфи, орки, гноми й люди змагаються за місто. Обери банду, знайди перепустку й винеси здобич через блокпост.',
  };

  // Описи — зі складу забудови у world15.js (кількість будинків/панельок/промбудівель за полігоном району), не з лору.
  // line = один рядок у списку; сусідні райони для старту вибирає гравець, а не сюжет.
  const DISTRICTS = [
    { n: 1,  id: 'saltov_bor',          line: 'Приватний сектор і кілька десятків панельок на північному заході.' },
    { n: 2,  id: 'aviastroika',         line: 'Склади й заводські цехи серед приватних будинків. Північ, далеко від центру.' },
    { n: 3,  id: 'traktornaya_sloboda', line: 'Корпуси, склади, гаражі. Мало житла, багато стін для засідок.' },
    { n: 4,  id: 'pavlov_yar',          line: 'Приватний сектор поруч із блокпостом. Найпростіший старт.' },
    { n: 5,  id: 'derbyshevka',         line: 'Щільний приватний сектор і гаражні ряди в центрі міста.' },
    { n: 6,  id: 'kompressorny',        line: 'Невеликий промрайон. Цехи, склади, гаражі; будинків мало.' },
    { n: 7,  id: 'muromsky_posad',      line: 'Тихий приватний сектор, майже без висоток.' },
    { n: 8,  id: 'kazanskaya_sloboda',  line: 'Приватний сектор із панельними блоками й гаражами.' },
    { n: 9,  id: 'nagorny',             line: 'Панельки, склади й заводи впереміш: тісно й небезпечно.' },
    { n: 10, id: 'levoberezhe',         line: 'Величезний район приватних будинків на лівому березі.' },
    { n: 11, id: 'holodnaya_gora',      line: 'Приватний сектор на західній околиці, склади біля краю.' },
    { n: 12, id: 'zarechnaya_balka',    line: 'Найзабудованіший район: понад триста будинків і сараїв.' },
    { n: 13, id: 'pokrovskie_dvory',    line: 'Двори, панельки й склади серед приватних будинків.' },
    { n: 14, id: 'novozavodskoy',       line: 'Заводи й склади, житла мало. Південний захід.' },
    { n: 15, id: 'rechnoy_port',        line: 'Порт: склади, цехи й гаражі біля води. Південний схід.' },
    { n: 16, id: 'sormovka',            line: 'Житлові квартали за річкою на півночі, між Салтовим Бором і Авіабудівкою.' },
  ];
  const NAMES = {}; // заповнюється з B96_WORLD.districts, якщо він є, інакше із запасного списку
  const FALLBACK = ['Салтів Бір', 'Авіабудівка', 'Тракторна Слобода', 'Павлів Яр', 'Дербишівка', 'Компресорний', 'Муромський Посад', 'Казанська Слобода', 'Нагірний', 'Лівобережжя', 'Холодна Гора', 'Зарічна Балка', 'Покровські Двори', 'Новозаводський', 'Річковий Порт', 'Сормівка'];
  DISTRICTS.forEach((d, i) => { d.name = FALLBACK[i]; NAMES[d.id] = d.name; });

  const byId = (id) => DISTRICTS.find((d) => d.id === id);
  function load() { try { const v = localStorage.getItem(KEY); return byId(v) ? v : DEFAULT_ID; } catch (e) { return DEFAULT_ID; } }
  let chosen = load();
  const GKEY = 'b96.gender';
  let gender = 'male'; try { const g = localStorage.getItem(GKEY); if (g === 'female' || g === 'male') gender = g; } catch (e) { /* приватний режим */ }
  function setGender(g) { gender = g === 'female' ? 'female' : 'male'; try { localStorage.setItem(GKEY, gender); } catch (e) { /* приватний режим */ } }
  const listeners = [];
  function setChosen(id) {
    if (!byId(id)) return; chosen = id;
    try { localStorage.setItem(KEY, id); } catch (e) { /* приватний режим */ }
    listeners.forEach((f) => f(id));
  }

  // ---------------- sim-частина: свої й чужі ----------------
  // s.homeZone = id району старту (його ставить sim.newWorld). Загін «домашній», якщо sq.zone (або sq.dz, район створення
  // для загонів без зони) дорівнює s.homeZone. Собаки ворожі завжди. Перший постріл по члену загону робить увесь загін ворогом.
  function squadOf(s, e) { return s.sq && s.sq[e.sq]; }
  function friendly(s, e) {
    if (!s || !(s.homeDistrict || s.homeZone) || !e || e.type === 'dog') return false;
    const q = squadOf(s, e); if (!q || q.angry) return false;
    return (q.zone || q.dz) === s.homeZone;
  }
  function provoke(s, e) { const q = squadOf(s, e); if (q && !q.angry) { q.angry = true; return true; } return false; }

  // ---------------- v61: банди ----------------
  // Район, зовнішній вигляд (стиль у modules/characters.js STYLES: g_<id>), екіпірування. Зброя гравця в рушії буває трьох типів (pistol / shotgun / rifle),
  // тому «ТТ», «обріз», «Сайга» — це pistol/shotgun/rifle з підписом банди. Ворожнеча: enemies.js stanceOf за s.playerFac.
  const START_HOUR = 0;                       // рейд стартує опівночі: усі банди в активній фазі
  const UNCLAIMED = ['pavlov_yar', 'aviastroika', 'derbyshevka', 'muromsky_posad', 'zarechnaya_balka', 'pokrovskie_dvory', 'sormovka'];
  const GANGS = [
    { id: 'holodnogorskie', name: 'Холодногірські', dist: 'holodnaya_gora', mate: null,
      look: 'олімпійка зі смужками, анорак поверх жилета, червона пов’язка', gear: 'ТТ, обріз, 30 набоїв 9 мм, 8 набоїв 12 к.',
      kit: { weapons: [{ id: 'pistol' }, { id: 'shotgun' }], inv: [['9mm', 42], ['12g', 8], ['bandage', 2]] } },
    { id: 'vyshka', name: 'Вишка', dist: 'saltov_bor', mate: null,
      look: 'темна стьобанка, монтажний пояс, шапка-маска, червона лампа', gear: 'мисливська гвинтівка з оптикою й глушником, 20 набоїв',
      kit: { weapons: [{ id: 'rifle', att: { optic: 'scope', muzzle: 'silencer' } }], inv: [['762', 25], ['bandage', 2]] } },
    { id: 'brigada', name: 'Бригада', dist: 'traktornaya_sloboda', mate: 'kooperativ',
      look: 'промаслений бушлат, шахтарська каска, сталеві листи', gear: 'важкий саморобний обріз 12 к., 16 набоїв',
      kit: { weapons: [{ id: 'shotgun' }], inv: [['12g', 16], ['bandage', 2], ['scrap', 2]] } },
    { id: 'kooperativ', name: 'Кооператив', dist: 'traktornaya_sloboda', mate: 'brigada',
      look: 'косуха, потертий пуховик, мотошолом', gear: 'переточений пістолет, 48 набоїв 9 мм',
      kit: { weapons: [{ id: 'pistol', att: { grip: 'grip' } }], inv: [['9mm', 60], ['bandage', 1], ['wires', 2]] } },
    { id: 'kazanskie', name: 'Казанські', dist: 'kazanskaya_sloboda', mate: 'sobor',
      look: 'довгий чорний шкіряний плащ, формовка, трофейний жилет', gear: 'ТТ, обріз, 24 набої 9 мм, 8 набоїв 12 к.',
      kit: { weapons: [{ id: 'pistol' }, { id: 'shotgun' }], inv: [['9mm', 36], ['12g', 8], ['bandage', 2]] } },
    { id: 'sobor', name: 'Собор', dist: 'kazanskaya_sloboda', mate: 'kazanskie',
      look: 'чорний прогумований плащ, каптур, мідна канітель', gear: 'двостволка, 14 набоїв 12 к., аптечка',
      kit: { weapons: [{ id: 'shotgun' }], inv: [['12g', 14], ['medkit', 1], ['bandage', 1]] } },
    { id: 'sektor', name: 'Сектор', dist: 'levoberezhe', mate: 'cherdak',
      look: 'короткий бомбер, камуфляжні штани, білі шнурки, біла нашивка', gear: 'обріз «Сайги», перероблений газовий пістолет',
      kit: { weapons: [{ id: 'shotgun' }, { id: 'pistol' }], inv: [['12g', 12], ['9mm', 24], ['bandage', 1]] } },
    { id: 'cherdak', name: 'Горище', dist: 'levoberezhe', mate: 'sektor',
      look: 'чорна толстовка з каптуром, шапка-маска, хокейні щитки', gear: 'пістолет, 48 набоїв 9 мм, бинти',
      kit: { weapons: [{ id: 'pistol', att: { grip: 'grip' } }], inv: [['9mm', 60], ['bandage', 2]] } },
    { id: 'none', name: 'Без банди', dist: null, mate: null,
      look: 'потерта куртка, кепка, нічого зайвого', gear: 'один пістолет і 12 набоїв',
      kit: { weapons: [{ id: 'pistol' }], inv: [['9mm', 24]] } },
  ];
  const kin = {
    holodnogorskie:'orc', vyshka:'elf', brigada:'dwarf', kooperativ:'human',
    kazanskie:'orc', sobor:'elf', sektor:'human', cherdak:'dwarf',
  };
  const peoples = {
    elf: { name:'Ельфи', sign:'довгі вуха та бірюзові пов’язки', skin:'#d6b692', color:'#4cbfb3' },
    orc: { name:'Орки', sign:'ікла й багряні пов’язки', skin:'#849767', color:'#d85139' },
    dwarf: { name:'Гноми', sign:'мідні окуляри й бурштинові пов’язки', skin:'#bd885e', color:'#efa233' },
    human: { name:'Люди', sign:'сині пов’язки', skin:'#c9a98c', color:'#739adb' }
  };
  const heritage = id => ({kind:kin[id] || 'human', ...peoples[kin[id] || 'human']});
  const gangById = (id) => GANGS.find((g) => g.id === id) || GANGS[GANGS.length - 1];
  const GKEY2 = 'b96.gang';
  let gang = 'none'; try { const v = localStorage.getItem(GKEY2); if (GANGS.some((g) => g.id === v)) gang = v; } catch (e) { /* приватний режим */ }
  function setGang(id) { gang = gangById(id).id; try { localStorage.setItem(GKEY2, gang); } catch (e) { /* приватний режим */ } listeners.forEach((f) => f(gang)); }
  const distName = (id) => (byId(id) || {}).name || id;
  // Що вирішує вибір: { fac, district, kit, hour }. seed потрібен лише для «Без банди» (випадковий незахоплений район).
  function resolve(seed, id) {
    const g = gangById(id || gang), district = g.dist || UNCLAIMED[Math.abs(seed | 0) % UNCLAIMED.length];
    return { fac: g.id, district, kit: g.kit, hour: START_HOUR, gang: g };
  }

  // ---------------- UI ----------------
  const CSS = `
  .gp{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.1fr);gap:14px;margin:12px 0 6px}
  .gp-list{max-height:230px;overflow:auto;border:1px solid var(--line);background:rgba(8,6,14,.5)}
  .gp-row{display:block;width:100%;text-align:left;background:none;border:0;border-bottom:1px solid rgba(43,36,66,.6);color:var(--dim);padding:7px 10px;font:inherit;font-size:13px;cursor:pointer}
  .gp-row b{color:var(--ink);font-weight:600;letter-spacing:.04em}.gp-row small{display:block;color:var(--dim);font-size:11px}
  .gp-row:hover,.gp-row:focus-visible{background:rgba(61,242,255,.07);outline:none}
  .gp-row.on{border-left:3px solid var(--cyan);background:rgba(61,242,255,.12);color:var(--ink)}
  .gp-info{font-size:13px;color:var(--dim);line-height:1.45;border:1px solid var(--line);background:rgba(8,6,14,.5);padding:10px 12px;max-height:300px;overflow:auto}
  .gp-info b{color:var(--cyan);letter-spacing:.06em}.gp-info em{font-style:normal;color:var(--amber)}.gp-info u{text-decoration:none;color:var(--ink)}
  .gp-map{position:relative;border:1px solid var(--line);background:rgba(8,6,14,.7);aspect-ratio:3/2;margin-top:8px}
  .gp-map canvas{position:absolute;inset:0;width:100%;height:100%;display:block}
  .hg{display:flex;gap:8px;align-items:center;margin:10px 0 0}
  .hg-b{background:rgba(8,6,14,.7);border:1px solid var(--line);color:var(--dim);padding:6px 14px;font:inherit;font-size:13px;cursor:pointer}
  .hg-b.on{border-color:var(--cyan);color:var(--ink);background:rgba(61,242,255,.12)}
  .homeh{font-size:12px;letter-spacing:.12em;text-transform:uppercase;color:var(--cyan);margin:16px 0 0}
  @media (max-width:620px){.gp{grid-template-columns:1fr}}`;

  // el — контейнер. opts.onChange(id). Повертає { refresh, destroy }.
  function mountGang(el, opts) {
    opts = opts || {};
    if (!document.getElementById('gp-css')) { const st = document.createElement('style'); st.id = 'gp-css'; st.textContent = CSS; document.head.appendChild(st); }
    const W = window.B96_WORLD, polys = {};
    if (W && W.districts) for (const z of W.districts) { polys[z.id] = z.poly; if (byId(z.id)) byId(z.id).name = z.name; }
    el.replaceChildren(el_('div', { class: 'hg' }, el_('span', { class: 'homeh', style: { margin: '0' } }, 'Персонаж'), el_('button', { type: 'button', class: 'hg-b', 'data-g': 'male' }, 'Чоловік'), el_('button', { type: 'button', class: 'hg-b', 'data-g': 'female' }, 'Жінка')),
      el_('div', { class: 'gp' }, el_('div', { class: 'gp-list', role: 'listbox', 'aria-label': 'Банда' }), el_('div', null, el_('div', { class: 'gp-info', 'aria-live': 'polite' }, ), el_('div', { class: 'gp-map' }, el_('canvas', { 'aria-label': 'Район появи' })))));
    const gbs = [...el.querySelectorAll('.hg-b')], syncG = () => gbs.forEach((b) => b.classList.toggle('on', b.dataset.g === gender));
    gbs.forEach((b) => b.addEventListener('click', () => { setGender(b.dataset.g); syncG(); })); syncG();
    const list = el.querySelector('.gp-list'), info = el.querySelector('.gp-info'), cv = el.querySelector('canvas');
    list.replaceChildren(...GANGS.map((g) => el_('button', { type: 'button', class: 'gp-row', role: 'option', 'data-id': g.id }, el_('b', null, g.name + ' · ' + heritage(g.id).name), el_('small', null, g.dist ? distName(g.dist) : 'випадковий незахоплений район'))));
    const rows = [...list.children];
    function draw() {
      const r = cv.getBoundingClientRect(), dpr = window.devicePixelRatio || 1, w = Math.max(1, Math.round(r.width * dpr)), h = Math.max(1, Math.round(r.height * dpr));
      if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
      const ctx = cv.getContext('2d'); if (!ctx) return; ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, w, h);
      const MW = (W && W.w ? W.w * W.mPerPx : 2916.5), MH = (W && W.h ? W.h * W.mPerPx : 1945.6), k = Math.min(w / MW, h / MH), ox = (w - MW * k) / 2, oy = (h - MH * k) / 2, g = gangById(gang);
      const on = g.dist ? [g.dist] : UNCLAIMED;
      for (const d of DISTRICTS) {
        const p = polys[d.id]; if (!p) continue;
        ctx.beginPath(); p.forEach((q, i) => { const x = ox + q[0] * k, y = oy + q[1] * k; i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }); ctx.closePath();
        const sel = on.includes(d.id);
        ctx.fillStyle = sel ? 'rgba(61,242,255,.30)' : 'rgba(120,110,170,.10)'; ctx.fill();
        ctx.strokeStyle = sel ? '#3df2ff' : 'rgba(143,136,173,.55)'; ctx.lineWidth = (sel ? 2 : 1) * dpr; ctx.stroke();
      }
    }
    function describe() {
      const g = gangById(gang), mate = g.mate ? gangById(g.mate) : null;
      const where = g.dist ? hx`<u>${distName(g.dist)}</u>` : 'один із семи незахоплених районів (випадковий)';
      const rel = g.id === 'none'
        ? hx`<em>Тобі ворожі всі: банди, вуличні зграї, собаки.</em> Ніхто не прикриє. ППС і Коаліція чіпають лише за порушення порядку.`
        : hx`<em>Свої:</em> «${g.name}» не ворожі, поки ти їх не б’єш.${mate ? hx` <em>У районі також «${mate.name}»: вони ворожі.</em>` : ''} Решта банд, зграй і собаки ворожі.`;
      setHtml(info, hx`<b>${g.name.toUpperCase()}</b><br>${heritage(g.id).name} · ${heritage(g.id).sign}<br>Поява: ${where}.<br>Одяг: ${g.look}.<br>Спорядження: ${g.gear}.<br>${rel}<br>ППС (Адміністрація) й охорона Коаліції в Річковому Порту починають стріляти лише при порушенні порядку: зброя в руках після окрику, постріл у їхньому районі, напад на них або на мирних.<br><em>Старт рейду: 00:00.</em>`);
      rows.forEach((r) => { const on = r.dataset.id === gang; r.classList.toggle('on', on); r.setAttribute('aria-selected', on); });
    }
    function pick(id) { setGang(id); describe(); draw(); if (opts.onChange) opts.onChange(id); }
    list.addEventListener('click', (e) => { const b = e.target.closest('.gp-row'); if (b) pick(b.dataset.id); });
    const ro = window.ResizeObserver ? new ResizeObserver(draw) : null; if (ro) ro.observe(cv);
    window.addEventListener('resize', draw);
    describe(); requestAnimationFrame(draw);
    return { refresh() { describe(); draw(); }, destroy() { if (ro) ro.disconnect(); window.removeEventListener('resize', draw); el.replaceChildren(); } };
  }
  const mount = mountGang; // сумісність зі старим ім’ям

  // Підставляє новий текст у шапку стартового екрана (#intro .tag) і додає .sub під нею.
  function applyIntro(root) {
    root = root || document; const tag = root.querySelector('#intro .tag'); if (!tag) return;
    tag.textContent = INTRO.tag;
    if (!root.querySelector('#intro .sub')) { const p = document.createElement('p'); p.className = 'muted sub'; p.textContent = INTRO.sub; tag.after(p); }
  }

  window.WL_START = { heritage, INTRO, DISTRICTS, NAMES, GANGS, UNCLAIMED, START_HOUR, gang: () => gang, setGang, gangById, resolve, chosen: () => chosen, setChosen, gender: () => gender, setGender, onChange: (f) => listeners.push(f), mount, mountGang, applyIntro, friendly, provoke, DEFAULT_ID };
})();
