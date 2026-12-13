/* Block-96 wall writing (window.B96_WALLSIGN, config window.B96_GRAFFITI_CFG).
 * Rules (owner, 30.11): one writing per house at most; every third house gets one (the share is a setting);
 * as little repetition as possible; players may write on a wall themselves (only where the house has no writing yet).
 * - Generated writings: chosen deterministically from the building list (no Math.random): a low-discrepancy sequence picks
 *   which houses carry one (raising CFG.share only ADDS houses), a greedy pass picks the phrase: least used so far, and never
 *   one that already stands within CFG.nearM metres.
 * - Player writings: stored in save.tags (client/wallwrite.js), looked up through setTagStore(); the sim is never touched.
 * - Text is drawn with local OFL fonts (assets/fonts/graffiti-*.woff2) into a small cached canvas, then stamped on the facade.
 * All phrases are Ukrainian, original, no profanity. Edit PHRASES to add more. */
(function (root) {
  'use strict';
  const CFG = root.B96_GRAFFITI_CFG = Object.assign({
    share: 1 / 3,                  // share of eligible houses that carry a writing (0..1). Raise it later, nothing else to change.
    languages: ['uk', 'en', 'isv'], // writing languages (owner decision 02.12): Ukrainian, English, Interslavic (Cyrillic form)
    kinds: ['panel', 'house'],     // building kinds that can carry a writing (civic buildings have their own blue sign)
    nearM: 300,                    // the same phrase is never repeated within this distance (metres), while other phrases remain
    maxLines: 4, maxChars: 22,     // limits for player text
  }, root.B96_GRAFFITI_CFG || {});
  try { const q = root.location && /[?&]signs=([0-9.]+)/.exec(root.location.search || ''); if (q) CFG.share = Math.max(0, Math.min(1, parseFloat(q[1]))); } catch (e) { /* no location (tests) */ }

  // style id -> font family, weight, colour, size factor (relative to line height)
  const STY = {
    nb: { f: 'B96 Neucha', w: 400, c: '#2b4db3', k: 1 }, nk: { f: 'B96 Neucha', w: 400, c: '#1a1a1a', k: 1 }, ng: { f: 'B96 Neucha', w: 400, c: '#3d8a3c', k: 1 },
    ab: { f: 'B96 Amatic SC', w: 700, c: '#111111', k: 1.3 }, ar: { f: 'B96 Amatic SC', w: 700, c: '#b6403a', k: 1.3 },
    rr: { f: 'B96 Roboto Condensed Black', w: 900, c: '#c4473b', k: 0.92 }, rk: { f: 'B96 Roboto Condensed Black', w: 900, c: '#26272a', k: 0.92 }, rw: { f: 'B96 Roboto Condensed Black', w: 900, c: '#e6e3c8', k: 0.92 },
    ok: { f: 'B96 Oswald', w: 700, c: '#1a1a1a', k: 1 }, or: { f: 'B96 Oswald', w: 700, c: '#7a1218', k: 1 },
    mk: { f: 'B96 Marck Script', w: 400, c: '#141414', k: 1.05 }, mr: { f: 'B96 Marck Script', w: 400, c: '#a3302a', k: 1.05 },
    pk: { f: 'B96 Play', w: 700, c: '#3a3a3a', k: 0.95 }, pb: { f: 'B96 Play', w: 700, c: '#1e3a8a', k: 0.95 },
  };
  const PLAYER_STYLES = ['nk', 'nb', 'ar', 'rr', 'ok', 'mk', 'pk', 'rw']; // choice offered to the player
  // [style, 'line|line|line']
  const PHRASES_UK = [
    ['nb', 'У КОЖНОГО|«Я ЦЬОГО НЕ|ПЕРЕЖИВУ»|є рік після'], ['rr', 'ВСЕ БУДЕ,|ІНШОГО|ВАРІАНТУ НЕМАЄ'], ['ar', 'що сталося,|те й ПЛАН'],
    ['mk', 'будь|тверезий|і небезпечний'], ['or', 'МУТИ|ДОБРО'], ['rk', 'МАЙБУТНЄ'], ['pk', 'НЕ ВІРИТИ|НЕ БОЯТИСЬ|НЕ ПРОСИТИ'],
    ['ab', 'ДОБРЕ, Я СПАТИ|МЕНІ ЗАВТРА РАНО|СТРАЖДАТИ'], ['nk', 'Я ВДАРИВСЯ|ОБ КУТ —|ЗНАЧИТЬ СВІТ|НЕ ТАКИЙ|УЖ КРУГЛИЙ'], ['nk', 'Лупа — це|попіл|гарячого|розуму'],
    ['ng', 'ЧЕКАТИ Й|СПОДІВАТИСЬ —|ЧУДОВИЙ СПОСІБ|ЗСУНУТИСЬ З ГЛУЗДУ'], ['rk', 'ВСІ|РІЗНІ'], ['ok', 'МИ ВСІ РІВНІ.|НУЛЮ'],
    ['rk', 'ПОВЕРНУСЬ,|КОЛИ СЯДЕ СОНЦЕ'], ['ok', 'Я ВИРІС|І СТАВ НУДНИМ'], ['mk', 'Ти не сумний —|ти просто|втомився'], ['nk', 'МІСЦЕ|ТВОЇХ|АМБІЦІЙ'],
    ['ar', 'Хай|поки буде|неідеально'], ['pb', 'ОБЕРЕЖНО|НА ВУЛИЦІ ЛЮДИ!'], ['ok', 'ДАЙТЕ МЕНІ|ТОЧКУ ОПОРИ —|Я ЗА НЕЇ|СПОТКНУСЬ'],
    ['rr', 'ВОНИ ХОТІЛИ|НАС ПОХОВАТИ,|АЛЕ НЕ ЗНАЛИ,|ЩО МИ НАСІННЯ'], ['nk', 'УСЕ|В МОЇХ РУКАХ,|ТІЛЬКИ РУКИ|МОЇ СЛАБКІ'], ['nk', 'ТАК, ЦЕ НАЙКРАЩІ|РОКИ ТВОГО|Ж И Т Т Я'],
    ['rk', 'ДЯКУЮ|БОГУ|ЗА|ДАРВІНА'], ['ab', 'Я НЕ ВАНДАЛ,|Я ХУДОЖКУ ЗАКІНЧИВ.'], ['rr', 'НЕ ЗГИНАЙ ДУШУ|НЕ СВОЄЮ ПРОФЕСІЄЮ'], ['rw', 'ЦЕНЗУРА,|ХА-ХА'],
    ['mr', 'МІСТО НЕ СПИТЬ'], ['pk', 'ПОКИ ГОРИТЬ СВІТЛО'], ['nb', 'ТУТ БУЛИ МИ'], ['ok', 'НЕ МОВЧИ'], ['rk', 'ЦЕ НАШ ДВІР'], ['mk', 'пам’ятай'],
    ['pk', 'ВИХІД Є'], ['ar', 'ХТОСЬ ЩЕ ТУТ'], ['nb', 'ЗИМА ВСЕРЕДИНІ'], ['ok', 'ЛІФТ НЕ ПРАЦЮЄ,|АЛЕ МИ ДІЙДЕМО'], ['rr', 'МИ ЩЕ ТУТ'],
    ['ng', 'ТИХО.|СТІНИ|СЛУХАЮТЬ'], ['mk', 'двір пам’ятає все'], ['pb', 'ЖИВИ,|ПОКИ ТЕПЛО'], ['ab', 'ДРУЖБА ТРИВАЛІША|ЗА ПАНЕЛІ'],
    ['nk', 'ЗАЛИШ ЛІХТАР|УВІМКНЕНИМ'], ['rr', '1996 —|НЕ ЗАБУТИ'], ['or', 'БЛОК-96|ЖИВЕ'], ['ar', 'ЗАВТРА|БУДЕ|СВІТЛІШЕ'], ['ok', 'ЧЕКАЮ|НА ТЕБЕ|ВДОМА'],
    ['ok', 'ТУТ ЖИВУТЬ|ЛЮДИ'], ['nb', 'не мовчи —|вони чують'], ['rk', 'СЬОГОДНІ|ЖИВІ'], ['mk', 'тримайся,|двір'], ['ab', 'ВІД ПІДЇЗДУ|ДО ПІДЇЗДУ|ТЕПЛО'], ['pk', 'НЕ ГАСИ|СВІТЛО'],
    ['ng', 'ВІД КОЛА|ДО КОЛА|ЦЕ МИ'], ['rr', 'СТІНА ВСЕ|ПАМ’ЯТАЄ'], ['or', 'ЛІТО|БУДЕ'], ['nk', 'мама,|я вдома'], ['ar', 'ДО РАНКУ|ДАЛЕКО'], ['ok', 'ШУКАЙ|СВОЇХ'],
    ['pb', 'КЛЮЧ|ПІД ПОРОГОМ'], ['mr', 'тут було тепло'], ['rk', 'ПЕРШИЙ|ПІД’ЇЗД —|НАШ'], ['nb', 'не сумуй,|сніг розтане'],
    ['nk', 'ФІТЬ|ФІТЬ|ФІТЬ|ФІТЬ'], ['ab', 'ВСЕ БУДЕ ДОБРЕ,|АЛЕ ЯК РАНІШЕ|ВЖЕ НІКОЛИ|НЕ БУДЕ'], ['rk', 'ПРАВДА|ЗВІЛЬНИТЬ,|АЛЕ СПОЧАТКУ|ВОНА ТЕБЕ|ЗНИЩИТЬ.'],
    ['rk', 'ТОБІ ЗДАЛОСЯ,|ЩО ТЕБЕ ЗАЛИШИЛИ,|А ТЕБЕ, ВИХОДИТЬ,|І НЕ БРАЛИ'], ['pb', 'ХІБА ЦЕ ТЕ,|ПРО ЩО ТИ ДУМАВ,|ЗАДУВАЮЧИ СВІЧКИ|В ДИТИНСТВІ?'], ['ar', 'ХОЧУ БУТИ|МОРЕМ|І ТОПИТИ|ЛЮДЕЙ'],
    ['rw', 'найбільша наша драма —|на початку ми майже завжди|знаємо, чим усе скінчиться,|але нас це не зупиняє'], ['nk', 'В ЦЬОМУ ВІЦІ|ЛЕГКО БУТИ|ФІЛОСОФОМ'], ['nk', 'я|ЧИСТІШИЙ ЗА ТЕБЕ,|ЛЮДИНО'],
    ['ab', 'Я ЧАСТИНА СИЛИ,|ЩО БЕЗ ЧИСЛА ТВОРИТЬ|ДОБРО, УСЬОМУ ЖАДАЮЧИ ЗЛА'],
    ['ab', 'ЗАКОН|СОЦІАЛЬНОЇ|РІВНОВАГИ:|ЯКЩО|НАМ|ПІЗДЕЦЬ,|ТО|І ВАМ|ПІЗДЕЦЬ'], ['ng', 'НАЗВАВСЯ|ПАНКОМ —|ЖИВИ|ХУЄВО'], ['ok', 'ПАНКИ — ЛОХИ, ЕМО — ДУРНІ|МИ — ФАНАТИ ДИКТАТУРИ'],
    ['rk', 'Я ВИРІС|І СТАВ|ГОВНОМ'], ['mk', 'Ти не сумний,|ти просто|довбойоб'], ['nk', 'місце|твоїх|АМБІЦІЙ|©Хуйло'], ['nk', 'БУДЕШ СТРИБАТИ —|ЄБАНИ САЛЬТО...'],
    ['ok', 'НІКОМУ|ТУТ НАХУЙ|НЕ ПОТРІБНА|ТВОЯ|ОСОБИСТІСТЬ|ЄБАНА|ЗАПАМ’ЯТАЙ|ВСІМ ПОТРІБНО|ЩОБ ТИ|БУВ ЯК|МАШИНА'],
    ['nk', 'МИСТЕЦТВО,|ХУЙНЯ|ХУДОЖНИКИ,|СМОКЧІТЬ ХУЙ'],
    ['nk', 'НЕ ПИШИ|МЕНІ ПРО|ЗАВТРА'], ['rk', 'ПАНЕЛЬ|НЕ ПАДАЄ'],
  ];
  // The sample sheet's lines in English and Interslavic (Cyrillic form, so the supplied fonts cover it). One sheet line (a slur against a group of people) is left out.
  const PHRASES_EN = [
    ['nb', 'EVERYONE HAS|“I WON’T SURVIVE THIS”|A YEAR LATER'],
    ['rr', 'IT WILL ALL WORK OUT,|THERE IS NO|OTHER OPTION'],
    ['ar', 'what happened|is the PLAN'],
    ['nk', 'WHOOSH|WHOOSH|WHOOSH|WHOOSH'],
    ['ab', 'EVERYTHING WILL BE FINE,|BUT IT WILL NEVER|BE LIKE BEFORE|AGAIN'],
    ['rk', 'THE TRUTH|WILL SET YOU FREE,|BUT FIRST|IT WILL|DESTROY YOU.'],
    ['rk', 'YOU THOUGHT|YOU WERE ABANDONED,|BUT TURNS OUT|THEY NEVER TOOK YOU'],
    ['mr', 'WAITING AND HOPING —|A GREAT WAY|TO LOSE|YOUR MIND'],
    ['mk', 'be|sober|and dangerous'],
    ['or', 'MAKE|GOOD|TROUBLE'],
    ['pb', 'ISN’T THIS|WHAT YOU WISHED FOR|BLOWING OUT CANDLES|AS A CHILD?'],
    ['ar', 'I WANT TO BE|THE SEA|AND DROWN|PEOPLE'],
    ['rw', 'our biggest drama|is that at the start we|almost always know how it ends,|but it does not stop us'],
    ['nk', 'AT THIS AGE|IT IS EASY|TO BE|A PHILOSOPHER'],
    ['rk', 'FUTURE'],
    ['rw', 'DON’T TRUST|DON’T FEAR|DON’T BEG|DON’T LEAN ON ANYONE'],
    ['ab', 'OK, I’M GOING TO SLEEP|I HAVE AN EARLY START|TOMORROW|TO SUFFER'],
    ['ab', 'THE LAW OF|SOCIAL BALANCE:|IF|WE|ARE|FUCKED,|THEN|SO|ARE|YOU'],
    ['nk', 'I HIT MY HEAD|ON A CORNER —|SO THE WORLD|ISN’T SO|ROUND'],
    ['nk', 'Dandruff is|the ash|of a burning|mind'],
    ['ng', 'CALLED HIMSELF|A PUNK —|LIVE|LIKE SHIT'],
    ['rw', 'CENSORSHIP, HA-HA'],
    ['ok', 'PUNKS ARE LOSERS, EMOS ARE FOOLS|WE ARE DICTATORSHIP FANS'],
    ['rk', 'I’LL BE BACK|WHEN THE SUN SETS'],
    ['rk', 'I GREW UP|AND BECAME SHIT'],
    ['mk', 'You’re not sad|you’re just|an asshole'],
    ['nk', 'I|AM CLEANER THAN YOU,|HUMAN'],
    ['nk', 'the place|of your|AMBITIONS|©Dickhead'],
    ['mk', 'Let it|be imperfect|for now'],
    ['pb', 'CAREFUL|PEOPLE ON THE STREET!'],
    ['rk', 'ALL|DIFFERENT'],
    ['ok', 'GIVE ME|A POINT OF SUPPORT —|AND I’LL STUMBLE|OVER IT'],
    ['ab', 'I AM PART OF THAT POWER|THAT ALWAYS WILLS EVIL|AND ALWAYS DOES GOOD'],
    ['rr', 'THEY|WANTED TO|BURY US,|BUT THEY DIDN’T|KNOW WE WERE|SEEDS'],
    ['nk', 'EVERYTHING|IS IN MY|HANDS,|ONLY|MY HANDS|ARE WEAK'],
    ['nk', 'YOU’LL BE JUMPING|DO A FUCKING SOMERSAULT...'],
    ['ok', 'NOBODY|HERE GIVES A FUCK|ABOUT YOUR|FUCKING|PERSONALITY|REMEMBER|EVERYONE NEEDS|YOU TO BE|LIKE A|MACHINE'],
    ['rr', 'DON’T RAPE YOUR SOUL|WITH A PROFESSION|THAT ISN’T YOURS'],
    ['rk', 'WE ARE ALL EQUAL.|TO ZERO'],
    ['nk', 'YES, THESE ARE THE BEST|YEARS OF YOUR|L I F E'],
    ['rk', 'THANK|GOD|FOR|DARWIN'],
    ['ab', 'I’M NOT A VANDAL,|I FINISHED ART SCHOOL.'],
    ['nk', 'ART,|BULLSHIT|ARTISTS,|SUCK A DICK'],
  ];
  const PHRASES_ISV = [
    ['nb', 'КАЖДИ ІМА|“Я ТОГО НЕ ПРЕЖІВУ”|РОК ПОЗДНЬЕ'],
    ['rr', 'ВСЕ БУДЕ ДОБРО,|ДРУГОГО|ВАРІАНТА НЕМА'],
    ['ar', 'что се стало,|то і єст ПЛАН'],
    ['nk', 'ФІТ|ФІТ|ФІТ|ФІТ'],
    ['ab', 'ВСЕ БУДЕ ДОБРО,|АЛЕ КАК РАНЬЕ|УЖЕ НІКОГДА|НЕ БУДЕ'],
    ['rk', 'ПРАВДА|ОСВОБОДІ ТЕБЕ,|АЛЕ СПЕРВА|ОНА ТЕБЕ|ЗНІЧТОЖІ.'],
    ['rk', 'ТЕБЕ СЕ ЗДАЛО,|ЖЕ ТЕБЕ ОСТАВІЛІ,|А ТЕБЕ, ЗНАЧІ, І|НЕ БРАЛІ'],
    ['mr', 'ЧЕКАТІ І|НАДЕЯТІ СЕ —|ОДЛІЧНИ СПОСОБ|СТРАТІТІ УМ'],
    ['mk', 'буді|трезви|і опасни'],
    ['or', 'МУТІ|ДОБРО'],
    ['pb', 'ЧІ ТО ЄСТ|ЧЕГО ТИ ХОТЕЛ,|ДУЮЧІ СВЕЧІ|В ДЕТІНСТВУ?'],
    ['ar', 'ХОЧУ БИТІ|МОРЄМ|І ТОПІТІ|ЛЬУДІ'],
    ['rw', 'наша найвечя драма|єст в том, же на початку ми|скоро всегда знаємо, что нас чека,|але то нас не задержує'],
    ['nk', 'В ТОМ ВОЗРАСТУ|ЄСТ ЛЕГКО БИТІ|ФІЛОЗОФОМ'],
    ['rk', 'БУДУЧНОСТ'],
    ['rw', 'НЕ ВЕРІТІ|НЕ БОЯТІ СЕ|НЕ ПРОСІТІ|НЕ ПРІКЛАНЬАТІ СЕ'],
    ['ab', 'ДОБРЕ, Я СПІМ|МІ ЮТРО РАНО|СТРАДАТІ'],
    ['ab', 'ЗАКОН|СОЦІАЛНОГО|РАВНОВЕСІЯ:|АКО|НАМ|ПІЗДА,|ТО|І|ВАМ|ПІЗДА'],
    ['nk', 'Я УДАРІЛ СЕ|О УГОЛ —|ЗНАЧІ СВЕТ|НЕ ТАК|КРУГЛИ'],
    ['nk', 'Перхот єст|пепел|горячего|ума'],
    ['ng', 'НАЗВАЛ СЕ|ПАНКОМ —|ЖІВІ|ХУЙОВО'],
    ['rw', 'ЦЕНЗУРА, ХА-ХА'],
    ['ok', 'ПАНКІ — ЛОХІ, ЕМО — ДУРНІ|МИ — ФАНАТИ ДІКТАТУРИ'],
    ['rk', 'ВРАТІМ СЕ,|КОГДА СЛУНЦЕ ЗАЙДЕ'],
    ['rk', 'Я ВИРОС|І СТАЛ ГОВНОМ'],
    ['mk', 'Ти не жалостни|ти просто|кретен'],
    ['nk', 'я|ЄСМ ЧІСТШІ ОД ТЕБЕ,|ЧЛОВЕК'],
    ['nk', 'место|твойіх|АМБІЦІЙ|©Хуіло'],
    ['mk', 'Нехай|пока буде|неідеално'],
    ['pb', 'ОСТРОЖНО|НА УЛІЦІ ЛЬУДІ!'],
    ['rk', 'ВСІ|РАЗНІ'],
    ['ok', 'ДАЙТЕ МІ|ТОЧКУ ОПОРИ —|І Я О НЬУ|СПОТКНУ СЕ'],
    ['ab', 'Я ЄСМ ЧАСТ СІЛИ,|ШТО ВЕЧНО ХОЧЕ ЗЛА|І ВЕЧНО ТВОРІ ДОБРО'],
    ['rr', 'ОНІ|ХОТЕЛІ НАС|ПОХОРОНІТІ,|АЛЕ ОНІ НЕ|ЗНАЛІ, ЧТО МИ|СЕМЕНА'],
    ['nk', 'ВСЕ|ЄСТ В МОЙІХ|РУКАХ,|САМО|МОЄ РУКИ|СЛАБИ'],
    ['nk', 'БУДЕШ СКАКАТІ —|ЗДЕЛАЙ ЄБАНИ САЛТО...'],
    ['ok', 'НІКОМУ|ТУТ НА ХУЙ|НЕ ТРЕБА|ТВОЯ|ЛІЧНОСТ|ЄБАНА|ЗАПОМНІ|ВСІМ ТРЕБА|ШТОБИ ТИ|БИЛ КАК|МАШІНА'],
    ['rr', 'НЕ НАСІЛУЙ ДУШУ|НЕ СВОЄЙ ПРОФЕСІЄЙ'],
    ['rk', 'МИ ВСІ РАВНІ.|НУЛЬУ'],
    ['nk', 'ДА, ТО СУТ НАЙЛЕПШЕ|ЛЕТА ТВОЄЙ|Ж І В О Т А'],
    ['rk', 'ХВАЛА|БОГУ|ЗА|ДАРВІНА'],
    ['ab', 'Я НЕ ВАНДАЛ,|Я ЗАКОНЧІЛ ХУДОЖКУ.'],
    ['nk', 'ІСКУСТВО,|ХУЙНЯ|ХУДОЖНИКИ,|СОСІТЕ ХУЙ'],
  ];
  const PHRASES = PHRASES_UK.map((p) => ({ lang: 'uk', sty: p[0], lines: p[1].split('|') }))
    .concat(PHRASES_EN.map((p) => ({ lang: 'en', sty: p[0], lines: p[1].split('|') })))
    .concat(PHRASES_ISV.map((p) => ({ lang: 'isv', sty: p[0], lines: p[1].split('|') })))
    .filter((p) => CFG.languages.indexOf(p.lang) >= 0).map((p, i) => Object.assign(p, { i }));

  const sane = (s) => String(s == null ? '' : s).replace(/[^\p{L}\p{N}\s.,!?:;'’"«»()\-—–…#№+/*%&]/gu, '').replace(/\s+/g, ' ').trim();
  // player text -> up to maxLines lines (split on '/' or newline), each limited; null when nothing is left
  function cleanText(raw) {
    const lines = String(raw == null ? '' : raw).split(/[\n/|]/).map(sane).filter(Boolean).slice(0, CFG.maxLines).map(l => l.slice(0, CFG.maxChars));
    return lines.length ? lines : null;
  }
  const hash = (a, b) => { let h = (a * 374761393 + b * 668265263 + 0x9e3779b9) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

  // ---------- assignment ----------
  const cache = new WeakMap(); // buildings array -> { share, map: id -> phrase }
  function assign(buildings) {
    const kinds = new Set(CFG.kinds), elig = buildings.filter(b => kinds.has(b.kind)).sort((a, b) => a.id - b.id), n = PHRASES.length;
    const use = new Array(n).fill(0), placed = [], map = new Map(), R2 = (CFG.nearM * 10) * (CFG.nearM * 10);
    elig.forEach((b, i) => {
      if (((i * 0.6180339887498949 + 0.5) % 1) >= CFG.share) return; // low-discrepancy: houses with a writing are spread evenly, and a larger share only adds houses
      const near = new Map();
      for (const q of placed) { const dx = q.x - b.c.x, dy = q.y - b.c.y; if (dx * dx + dy * dy < R2) near.set(q.k, (near.get(q.k) || 0) + 1); }
      let best = -1, bs = Infinity;
      for (let k = 0; k < n; k++) { const sc = use[k] + 2.5 * hash(b.id, k + 17) + 1000 * (near.get(k) || 0); if (sc < bs) { bs = sc; best = k; } }
      use[best]++; placed.push({ x: b.c.x, y: b.c.y, k: best }); map.set(b.id, PHRASES[best]);
    });
    return map;
  }
  let tagStore = null;
  const setTagStore = (t) => { tagStore = t && typeof t === 'object' ? t : null; };
  const tagOf = (b) => (tagStore && tagStore[b.id]) || null;
  const eligible = (b) => CFG.kinds.indexOf(b.kind) >= 0;
  // generated writing for building b (null if none or if the player already wrote there)
  function generated(b, buildings) {
    if (!buildings || !eligible(b)) return null;
    let c = cache.get(buildings); if (!c || c.share !== CFG.share) { c = { share: CFG.share, map: assign(buildings) }; cache.set(buildings, c); }
    return c.map.get(b.id) || null;
  }
  // the one writing of building b: { sty, lines, tag } or null. A player tag replaces a generated writing (never both).
  function signFor(b, buildings) {
    const t = tagOf(b); if (t && Array.isArray(t.l) && t.l.length) return { sty: t.st, lines: t.l, tag: t };
    const g = generated(b, buildings); return g ? { sty: g.sty, lines: g.lines, tag: null, i: g.i } : null;
  }
  // can the player write on b? only on eligible houses without a generated writing (own earlier tag may be replaced)
  function canTag(b, buildings) { return eligible(b) && !generated(b, buildings); }

  // geometry of wall i of building b: its length (world px) and whether the fixed isometric camera can see it (outward normal faces south/east on screen)
  function faceInfo(b, i) {
    const a = b.poly[i], c = b.poly[(i + 1) % 4]; let nx = c.y - a.y, ny = -(c.x - a.x);
    if (nx * ((a.x + c.x) / 2 - b.c.x) + ny * ((a.y + c.y) / 2 - b.c.y) < 0) { nx = -nx; ny = -ny; }
    return { len: Math.hypot(c.x - a.x, c.y - a.y), visible: (nx + ny) / (Math.hypot(nx, ny) || 1) >= 0.25 };
  }

  // ---------- drawing ----------
  const bmp = new Map(), asked = new Set(), WEATHER = 0.5;
  function fontReady(st, lines) {
    if (typeof document === 'undefined' || !document.fonts) return true;
    const font = `${st.w} 40px "${st.f}"`, sample = lines.join('');
    try { if (document.fonts.check(font, sample)) return true; if (!asked.has(font)) { asked.add(font); document.fonts.load(font, sample).catch(() => {}); } } catch (e) { return true; }
    return false;
  }
  function render(styId, lines, seed) {
    const st = STY[styId] || STY.nk, key = styId + '|' + lines.join('|');
    let r = bmp.get(key); if (r) return r;
    if (!fontReady(st, lines)) return null;
    const px = 56 * st.k, lh = px * 1.12, pad = px * 0.3, c0 = document.createElement('canvas'), g0 = c0.getContext('2d');
    const font = `${st.w} ${px}px "${st.f}", sans-serif`; g0.font = font;
    const wid = lines.map(l => g0.measureText(l).width), W = Math.ceil(Math.max(...wid) + pad * 2), H = Math.ceil(lines.length * lh + pad * 2);
    c0.width = W; c0.height = H; const g = c0.getContext('2d'); g.font = font; g.textBaseline = 'middle'; g.textAlign = 'center'; g.fillStyle = st.c;
    lines.forEach((l, i) => g.fillText(l, W / 2 + (hash(seed, i + 3) - 0.5) * px * 0.25, pad + lh * (i + 0.5)));
    g.globalCompositeOperation = 'destination-out'; // wear: small holes, as on old paint
    const n = Math.floor(W * H / 260 * WEATHER);
    for (let q = 0; q < n; q++) { g.globalAlpha = 0.25 + 0.5 * hash(seed + q, 5); g.fillRect(hash(seed, q * 2 + 31) * W, hash(seed, q * 2 + 32) * H, 1 + hash(seed, q + 77) * px * 0.12, 1 + hash(seed, q + 91) * px * 0.06); }
    r = { cv: c0, w: W, h: H }; bmp.set(key, r); return r;
  }
  // Stamp the writing in facade space (x along the wall in world px, y up in screen px). centre cx, bottom baseY, limits maxW (px), maxH (screen px).
  // env: { MH } (screen px per metre of height). Returns false while the font is still loading.
  function paint(ctx, sign, cx, baseY, maxW, maxH, env, seed) {
    const r = render(sign.sty, sign.lines, seed || 1); if (!r) return false;
    const P = 10, asp = r.w / r.h, hM = Math.max(0.8, Math.min(2.2, 0.4 * sign.lines.length + 0.3)), hS = env.MH(hM);
    let h = Math.min(hS, maxH), w = h * asp / env.MH(1) * P; // width in world px for true proportions (1 m = 10 px along the wall)
    if (w > maxW) { const k = maxW / w; w *= k; h *= k; }
    const T = ctx.getTransform(), sx = T.a < 0 ? -1 : 1, sy = T.d < 0 ? -1 : 1; // like civicSign: text must read left to right on every wall
    ctx.save(); ctx.translate(cx, baseY + h / 2); ctx.scale(sx, sy); ctx.globalAlpha = 0.86; ctx.drawImage(r.cv, -w / 2, -h / 2, w, h); ctx.restore();
    return true;
  }
  const API = { CFG, PHRASES, STY, PLAYER_STYLES, cleanText, signFor, generated, canTag, eligible, faceInfo, setTagStore, tagOf, paint, assign, hash, bitmap: render }; // bitmap: the writing as a canvas (first-person renderer)
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.B96_WALLSIGN = API;
})(typeof window !== 'undefined' ? window : globalThis);
