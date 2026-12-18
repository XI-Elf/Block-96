// Block-96 — ігрові дані. Час гри: 1 ігр. хвилина = 2 с; день 10:00–16:00 (6 год), ніч 18 год (див. enemies.js isDay). ТОЧКА РОЗШИРЕННЯ: зброя, предмети, лут, вороги, стати.
// Змінюється без правки логіки. Одиниці: пікселі світу (10 px = 1 м), секунди, градуси.
'use strict';
window.WL_CONFIG = {
  // ЄДИНА ШКАЛА СВІТУ. Усе рахується в метрах, пікселі — лише похідні. Змінювати тільки тут.
  // Сітка будівництва 2 м = 20 px; тайли арту (32 px) масштабуються на ART_SCALE = 20/32 = 0.625.
  WORLD: { pxPerM: 10, buildCellM: 2, artTilePx: 32 },
  PX_PER_M: 10, // = WORLD.pxPerM (залишено для коду, який уже на нього посилається)
  MAP: { w: 3200, h: 2400, buildings: 16, cars: 22, blocks: 34, crates: 22 },

  // Балістика: dmg за влучання (за пелету), speed px/с, eff — дистанція повної шкоди,
  // max — далі куля «падає» (зникає); між eff і max шкода лінійно спадає до dmg*minDmg.
  // spread — базовий розкид (повний кут), moveSpread — штраф за рух, bloom — приріст за постріл.
  WEAPONS: {
    pistol:  { name: 'Пістолет ПМ',        ammo: '9mm', pen: 1.0, dmg: 20, pellets: 1, speed: 950,  eff: 360, max: 560,  minDmg: 0.45, spread: 2.5, moveSpread: 4, bloom: 2.0, rof: 0.22, mag: 12, reload: 1.3, kick: 2, color: '#7df9ff', sound: 900 },
    shotgun: { name: 'Обріз «Бочка»',     ammo: '12g', pen: 0.8, shell: 0.5, dmg: 11, pellets: 8, speed: 720,  eff: 170, max: 320,  minDmg: 0.15, spread: 12,  moveSpread: 4, bloom: 3.0, rof: 0.75, mag: 2,  reload: 2.0, kick: 6, color: '#ffb23d', sound: 380 },
    rifle:   { name: 'Гвинтівка «Голка»',   ammo: '762', pen: 4.0, dmg: 65, pellets: 1, speed: 1700, eff: 720, max: 1050, minDmg: 0.6,  spread: 0.5, moveSpread: 8, bloom: 4.0, rof: 1.1,  mag: 5,  reload: 2.4, kick: 4, color: '#ff3ea5', sound: 600 },
  },
  // Ближній бій — другорядний: удар прикладом (V).
  MELEE: { dmg: 14, range: 16, arc: 70, cooldown: 0.7 },

  // Евакуація: ключ лежить в одному контейнері; на воротах утримувати E holdTime секунд. guards — варта біля воріт.
  EXTRACTION: { keyItem: 'gate_key', holdTime: 3, guards: 5 },
  // Біг (Shift): витрачає витривалість; spreadAdd — додаток до розкиду, noiseMul — множник чутності пострілу.
  STAMINA: { base: 70, perEnd: 6, drain: 15.6, regen: 15, regenDelay: 0.9, recover: 30, sprintMul: 2.4, spreadAdd: 3, noiseMul: 1.3 },
  // Навісне на зброю: slot — гніздо, mod — множники (eff/max дальність, spread розкид, bloom набір розкиду, kick віддача, dmg шкода, noise чутність).
  ATTACH: {
    silencer: { slot: 'muzzle', mod: { noise: 0.3, dmg: 0.94, eff: 0.94, max: 0.94 } },
    scope:    { slot: 'optic',  mod: { eff: 1.22, max: 1.18, spread: 0.88 } },
    grip:     { slot: 'grip',   mod: { bloom: 0.6, kick: 0.65, spread: 0.92 } },
  },
  ITEMS: {
    gate_key: { name: 'Перепустка блокпоста',  w: 0.1, kind: 'quest' },
    token:    { name: 'Жетон метро',      w: 0.01, kind: 'cash' }, // валюта: падає з ворогів (enemies.js), витрачається в торговця у сховищі
    silencer: { name: 'Глушник',        w: 0.4, kind: 'attach' },
    scope:    { name: 'Оптика ×3',        w: 0.5, kind: 'attach' },
    grip:     { name: 'Руків’я',          w: 0.3, kind: 'attach' },
    '9mm':    { name: 'Набої 9 мм',     w: 0.01, kind: 'ammo' },
    '12g':    { name: 'Дріб 12 к.',      w: 0.04, kind: 'ammo' },
    '762':    { name: 'Набої 7.62',     w: 0.02, kind: 'ammo' },
    bandage:  { name: 'Бинт',             w: 0.1,  kind: 'heal', heal: 15 },
    medkit:   { name: 'Аптечка',          w: 0.5,  kind: 'heal', heal: 45 },
    food:     { name: 'Консерви',         w: 0.4,  kind: 'food', food: 35 },
    water:    { name: 'Вода (фільтр.)',   w: 0.5,  kind: 'food', water: 40 },
    scrap:    { name: 'Металобрухт',       w: 1.0,  kind: 'mat' },
    wires:    { name: 'Дроти',          w: 0.3,  kind: 'mat' },
    cell:     { name: 'Акумулятор',      w: 0.5,  kind: 'mat' },
    fuel:     { name: 'Каністра бензину', w: 4.0,  kind: 'mat' }, // заливається в машину (R за кермом); лежить у багажниках і гаражах
    pistol:   { name: 'Пістолет ПМ',      w: 1.2,  kind: 'weapon' },
    shotgun:  { name: 'Обріз «Бочка»',    w: 2.5,  kind: 'weapon' },
    rifle:    { name: 'Гвинтівка «Голка»',  w: 4.0,  kind: 'weapon' },
  },

  // Контейнери: час обшуку (с), таблиця [id, min, max, вага шансу], скільки кидків.
  CONTAINERS: {
    crate:  { name: 'Ящик',     time: 1.2, rolls: [1, 3], table: [['9mm',8,20,30],['12g',3,8,16],['762',2,6,9],['scrap',1,3,28],['wires',1,2,16],['food',1,1,14],['water',1,1,14],['bandage',1,2,16],['medkit',1,1,4],['shotgun',1,1,3],['rifle',1,1,1.5],['silencer',1,1,1.4],['scope',1,1,1.2],['grip',1,1,1.6]] },
    locker: { name: 'Шафка',  time: 1.8, rolls: [2, 4], table: [['9mm',10,24,20],['12g',4,10,16],['762',3,8,14],['bandage',1,3,18],['medkit',1,1,10],['food',1,2,10],['water',1,2,10],['cell',1,1,8],['shotgun',1,1,6],['rifle',1,1,4],['silencer',1,1,2.5],['scope',1,1,2],['grip',1,1,2.5]] },
    car:    { name: 'Багажник', time: 2.0, rolls: [1, 3], table: [['fuel',1,1,9],['scrap',2,4,30],['wires',1,3,24],['cell',1,2,10],['water',1,2,14],['12g',2,6,10],['9mm',6,14,10]] },
    entrance: { name: 'Поштові скриньки',  time: 1.8, rolls: [1, 3], table: [['9mm',6,16,18],['12g',2,6,10],['762',2,5,6],['bandage',1,2,16],['medkit',1,1,6],['food',1,2,14],['water',1,2,14],['scrap',1,3,16],['wires',1,2,10],['cell',1,1,5],['shotgun',1,1,3],['rifle',1,1,1.2],['silencer',1,1,1.5],['scope',1,1,1.2],['grip',1,1,1.8]] },
    bin:      { name: 'Сміттєвий бак', time: 1.0, rolls: [1, 2], table: [['scrap',1,3,30],['wires',1,2,16],['food',1,1,12],['water',1,1,12],['bandage',1,1,10],['9mm',4,10,10]] },
    garage:   { name: 'Гараж',     time: 2.2, rolls: [2, 4], table: [['fuel',1,1,10],['scrap',2,5,28],['wires',1,3,22],['cell',1,2,12],['9mm',8,20,14],['12g',3,8,12],['762',2,6,8],['medkit',1,1,6],['shotgun',1,1,4],['rifle',1,1,2],['silencer',1,1,2],['scope',1,1,1.6],['grip',1,1,2]] },
    body:   { name: 'Тіло',     time: 0.8, rolls: [1, 2], table: [['9mm',6,15,30],['12g',2,5,12],['762',1,4,8],['food',1,1,12],['water',1,1,12],['bandage',1,1,14],['wires',1,1,8]] },
  },

  ENEMIES: {
    raider: { name: 'Бандит', hp: 60, r: 3.5, speed: 25, sight: 480, keep: 230, xp: 35, color: '#ff2bd6',
              ai: { cover: true, fleeHp: 0.2, keep: 230, peek: [0.9, 2.0] }, // ai: укриття, поріг утечі (частка HP), дистанція, час визирання (с)
              gun: { dmg: 9, pellets: 1, speed: 800, eff: 280, max: 520, minDmg: 0.5, spread: 7, rof: 0.6, mag: 6, reload: 1.8, color: '#ff6b9d' } },
    ghoul:  { name: 'Здичавілий пес',   hp: 45, r: 3.3, speed: 41, sight: 380, xp: 20, color: '#ff7a9c', bite: { dmg: 11, range: 5, cd: 0.8 } },
  },
  // Місто Pavlov Yar (дані рівня — pavlov_yar.js, метри). Зони: rect [x0,y0,x1,y1] у метрах або park:i (полігон парку з рівня).
  // Класи забудови за висотою: приватний будинок 3.2 м, 9-поверхівка 25.2 м тощо (правила репозиторію Block-96).
  // 16 districts (map legend): 3 Administration, 1 Trade Coalition, 5 held by 8 gangs, 7 unclaimed. Names/ids live in world15.js (B96_WORLD.districts); gangs in enemies.js FACTIONS.
  CITY: { objScale: 1, districts: 16, // будівлі ×1.8 за планами (машина 10×4.6 м проти гравця 2.4 м)
    marginM: 15, vk: 4, // vk — пікселів екрана на метр висоти будівлі (вигляд згори з легким нахилом)
    zones: [
      { id: 'park',   name: 'Парк',           park: 0, raiders: 1, ghouls: 6 },
      { id: 'park2',  name: 'Лісопарк',       park: 1, raiders: 1, ghouls: 6 },
      { id: 'micro',  name: 'Мікрорайон',     rect: [165, 118, 322, 238], raiders: 10, ghouls: 2 },
      { id: 'rail',   name: 'Гаражі й залізниця', rect: [0, 240, 170, 320], raiders: 4, ghouls: 5 },
      { id: 'priv',   name: 'Приватний сектор', rect: [30, 70, 165, 240], raiders: 6, ghouls: 6 },
      { id: 'embank', name: 'Набережна',     rect: [270, 60, 360, 330], raiders: 5, ghouls: 3 },
    ],
    base: 'Block-96',
    nodes: [['n0', 'Метро «Павлів Яр»'], ['n1', 'Метро «Муромський Посад»'], ['n2', 'Метро «Дербишівка»']],
    gate: { name: 'Блокпост на мосту', at: [253.5, 7.5] }, // bridge_pavlov_yar_north
  },
  SPAWN: { raiders: 9, ghouls: 12, cap: 40, every: 45, batch: 3, minDistFromPlayer: 420 },

  // РеалРПГ. Базові стати та їхній вплив (лінійні коефіцієнти на очко).
  STATS: {
    names: { str: 'Сила', agi: 'Спритність', per: 'Сприйняття', end: 'Витривалість' },
    hint:  { str: 'вантажопідйомність, шкода прикладом', agi: 'швидкість бігу, перезаряджання', per: 'ефективна дальність, точність', end: 'здоров’я, повільніші голод і спрага' },
    base: 3, max: 10,
  },
  SKILLS: {
    names: { shoot: 'Стрільба', scav: 'Мародерство', med: 'Польова медицина' },
    hint:  { shoot: '−8% розкиду за рівень', scav: 'швидший обшук, шанс зайвої знахідки', med: '+20% до лікування' },
    max: 5,
  },
  ABILITIES: { adrenaline: { name: 'Адреналін', key: 'Q', dur: 5, cd: 30, speed: 1.4, reload: 0.6 } },
  XP: { container: 8, levelBase: 60, levelSq: 25 }, // потрібно XP: base + level² * sq
  NEEDS: { hunger: 0.22, thirst: 0.32, starve: 1.5, regenAbove: 60, regen: 0.6 }, // за секунду

  // v80 mechanics. Each flag is a rollback switch (all ON by default, owner decision of 27 Nov 2026): set false here or add ?off=pen,shell,light to the URL.
  FLAGS: { penetration: true, shellReload: true, flashlight: true, limp: true },
  LIMP: { from: 0.6, min: 0.55 }, // below 60% health a mob's speed falls linearly to 55% at 0%
  // Thin-wall penetration: a bullet with weapon.pen can pass if sum(min(thickness m, cap) x resistance) <= pen x 0.9; damage x max(minK, 1 - cost/pen). Mob guns have no pen (they never pierce).
  PEN: { maxPx: 120, stepPx: 2, minK: 0.25, max: 3, res: { drywall: 0.4, door: 1.0, wood: 1.0, metal: 1.5, brick: 4.0, concrete: 14.0 }, cap: { drywall: 0.1, door: 0.06, wood: 0.25, metal: 0.05 } }, // cap = real thickness in m: collision cells are thicker than a door or a partition, so the cost uses min(thickness, cap)
  // Handheld flashlight (key F when no car is within reach): cone half-angle (deg), range (px), and how much farther mobs notice a lit player at night.
  FLASH: { half: 24, range: 260, mobMul: 1.6, nightFrom: 0.25 },
  START: { inv: [['9mm', 36], ['bandage', 2], ['water', 1], ['food', 1]], weapons: ['pistol'] },
  // Ukrainian district names shown in the game, by district id. world15.json is generated data and is not hand-edited (rule 6),
  // so modules/loader.js (browser) and tests/harness.js (Node) put these names over Wd.districts[].name after loading it.
  DISTRICT_NAMES: { saltov_bor: 'Салтів Бір', aviastroika: 'Авіабудівка', traktornaya_sloboda: 'Тракторна Слобода', pavlov_yar: 'Павлів Яр',
    derbyshevka: 'Дербишівка', kompressorny: 'Компресорний', muromsky_posad: 'Муромський Посад', kazanskaya_sloboda: 'Казанська Слобода',
    nagorny: 'Нагірний', levoberezhe: 'Лівобережжя', holodnaya_gora: 'Холодна Гора', zarechnaya_balka: 'Зарічна Балка',
    pokrovskie_dvory: 'Покровські Двори', novozavodskoy: 'Новозаводський', rechnoy_port: 'Річковий Порт', sormovka: 'Сормівка' },
};
// Похідні від WORLD — не правити руками.
WL_CONFIG.BUILD_CELL_PX = WL_CONFIG.WORLD.buildCellM * WL_CONFIG.WORLD.pxPerM;
WL_CONFIG.ART_SCALE = WL_CONFIG.BUILD_CELL_PX / WL_CONFIG.WORLD.artTilePx;
WL_CONFIG.PX_PER_M = WL_CONFIG.WORLD.pxPerM;
// Сховище: що лежить на складі під час першого запуску й обмеження на вибір у рейд.
WL_CONFIG.META = {
  saveKey: 'wastland.save.v1', // ключ localStorage НЕ змінювати: інакше в гравців зникнуть збереження (назва історична)
  startStash: { items: { '9mm': 60, bandage: 3, water: 2, food: 2, token: 15 }, weapons: [{ id: 'pistol', att: {} }] },
  rescueKit: { items: { '9mm': 24, bandage: 1 }, weapons: [{ id: 'pistol', att: {} }] }, // якщо на складі порожньо — видати, щоб не застрягнути
  carryKinds: ['ammo', 'heal', 'food', 'attach'], // матеріали лишаються у сховищі (на базу)
};
