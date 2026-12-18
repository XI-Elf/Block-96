// Block-96: behaviour data and rules (owner: enemies/behaviour thread). Pure data + pure functions, no DOM, no random.
// "Behaviour" here means scripted NPC/mob algorithms (state machines, rules, timers): no neural nets, no network.
// Source: BLOCK96_AI_AND_SIMULATION_TDD.md, adapted to project decisions (README v5, 16 m view, home-district rule, dogs).
// Units: world px (10 px = 1 m), seconds, game hours.
'use strict';
(function () {
  // ---------- clock ----------
  const CLOCK = {
    dayFrom: 10, dayTo: 16,            // GREY_WINDOW 10:00-16:00 (6 h); the other 18 h are DARK_TIME
    returnHomeFrom: 15.5,              // civilians start RETURN_HOME at 15:30 (TDD bug fixed: "now >= 15:30 OR now < 10:00")
    ambient: { day: 0.65, night: 0.12 },
    ppsMult: { day: 1.0, night: 0.2 }, gangPatrolMult: { day: 0.25, night: 1.0 },
  };
  const isDay = (h) => h >= CLOCK.dayFrom && h < CLOCK.dayTo;
  const returnHome = (h) => h >= CLOCK.returnHomeFrom || h < CLOCK.dayFrom;   // OR, not AND
  // Detection range may change slightly with light (project rule: view stays 16 m; light only +-25%).
  const lightRange = (ambient, underLamp) => Math.min(1.25, 0.75 + 0.25 * Math.max(0, Math.min(1, (ambient - 0.12) / 0.53)) + (underLamp ? 0.2 : 0));

  // ---------- factions ----------
  // internal faction key (enemies.js TYPES[].fac) -> TDD FactionId
  const FID = { admin: 'ADMIN_PPS', coalition: 'TRADE_COALITION', holodnogorskie: 'GANG_KHOLODNOGOR', vyshka: 'GANG_VYSHKA', brigada: 'GANG_BRIGADA', kooperativ: 'GANG_KOOPERATIV',
    kazanskie: 'GANG_KAZANSKIE', sobor: 'GANG_SOBOR', sektor: 'GANG_SEKTOR', cherdak: 'GANG_CHERDAK', street: 'SCAV_GANG', civ: 'CIVILIAN', dogs: 'DOGS' };
  const GANGS = ['GANG_KHOLODNOGOR', 'GANG_VYSHKA', 'GANG_BRIGADA', 'GANG_KOOPERATIV', 'GANG_KAZANSKIE', 'GANG_CHERDAK'];
  // TDD section 4. Columns: ADMIN_PPS, TRADE_COALITION, GANGS, SOBOR, SEKTOR, SCAV_GANG, CIVILIAN
  const COLS = ['ADMIN_PPS', 'TRADE_COALITION', 'GANGS', 'GANG_SOBOR', 'GANG_SEKTOR', 'SCAV_GANG', 'CIVILIAN'];
  const M = {
    ADMIN_PPS:       [100, 20, -80, -90, -90, -100, 40],
    TRADE_COALITION: [20, 100, 0, 0, 0, -60, 50],
    GANGS:           [-80, 0, -70, -85, -85, -75, 10],
    GANG_SOBOR:      [-90, 0, -85, 100, -95, -90, -10],
    GANG_SEKTOR:     [-90, 0, -85, -95, 100, -100, -80],
    SCAV_GANG:       [-100, -60, -75, -90, -100, -40, -70],
    CIVILIAN:        [40, 50, 10, -10, -80, -70, 100],
  };
  const rowOf = (f) => GANGS.includes(f) ? 'GANGS' : f;
  const colOf = (f) => GANGS.includes(f) ? 'GANGS' : f;
  // relation(a, b, ctx): how a feels about b, -100..100. ctx = { day, inPort, holstered, sameDistrict }.
  function relation(a, b, ctx) {
    ctx = ctx || {};
    if (a === 'DOGS' || b === 'DOGS') return a === b ? 100 : -100;
    if (a === b && a !== 'CIVILIAN' && GANGS.includes(a)) return 100;           // same gang
    const r = M[rowOf(a)], c = COLS.indexOf(colOf(b)); if (!r || c < 0) return 0;
    let v = r[c];
    if (a === 'ADMIN_PPS' && b === 'CIVILIAN') v = ctx.day ? 40 : 0;               // "+40 (day)"
    if (a === 'TRADE_COALITION' && ctx.inPort && ctx.holstered && v === 0) v = 0;
    if (rowOf(a) === 'GANGS' && b === 'CIVILIAN') v = ctx.sameDistrict ? 10 : -10;
    if (a === 'SCAV_GANG' && b === 'CIVILIAN') v = ctx.day ? 0 : -70;               // "-70 (night)"
    return v;
  }
  // Stance of a mob towards the player stranger. Returns 'hostile' | 'warn' | 'neutral'.
  // ctx: { fac (internal), zone, day, weaponOut, wanted, portShot, home (player's home district id) }
  const PORT = 'rechnoy_port', LEFT_BANK = 'levoberezhe';
  function stance(ctx) {
    const f = ctx.fac;
    if (f === 'dogs') return 'hostile';
    if (f === 'civ') return 'neutral';
    if (f === 'coalition') {                                           // Rule 1: the port is neutral ground while the gun is holstered
      if (ctx.portShot) return 'hostile';                              // any shot inside the port -> -100 against the shooter
      return ctx.weaponOut ? 'warn' : 'neutral';
    }
    if (f === 'admin') {                                               // v61: ППС reacts to order violations only (any variant, any hour)
      if (ctx.wanted) return 'hostile';                                // shot in their zone, attack on ППС / civilians, killed a civilian or officer
      return ctx.weaponOut ? 'warn' : 'neutral';                       // weapon in hands -> warning, then combat if not holstered
    }
    if (f === 'sektor' && ctx.zone === LEFT_BANK) return ctx.home === LEFT_BANK ? 'hostile-if-provoked' : 'hostile'; // Rule 3 (ZERO_TOLERANCE, no warning)
    return 'hostile';
  }

  // ---------- population ----------
  // Archetype shares and stats (TDD 2.1). speed in px/s (10 px = 1 m).
  const ARCH = {
    CIV_ADULT_M: { share: 0.42, walk: 25, run: 55, hp: 100, sight: 1.0, role: 'carrier' },
    CIV_ADULT_F: { share: 0.33, walk: 24, run: 52, hp: 90, sight: 1.0, role: 'medic' },
    CIV_ELDER:   { share: 0.17, walk: 16, run: 28, hp: 65, sight: 0.8, role: 'camera', leash: 600 },
    CIV_TEEN:    { share: 0.08, walk: 30, run: 64, hp: 75, sight: 1.15, role: 'scout' },
  };
  const archFor = (x01) => { let a = 0; for (const k in ARCH) { a += ARCH[k].share; if (x01 < a) return k; } return 'CIV_ADULT_M'; };
  // TDD section 6, by game district id. owner: faction key (internal) or array; 'CONTESTED' = street gangs.
  const SPAWN_TABLE = {
    novozavodskoy:       { owner: ['admin'], dayCap: 28, nightCap: 22, civRatio: 0.05 },
    kompressorny:        { owner: ['admin'], dayCap: 32, nightCap: 18, civRatio: 0.35 },
    nagorny:             { owner: ['admin'], dayCap: 42, nightCap: 22, civRatio: 0.50 },
    rechnoy_port:        { owner: ['coalition'], dayCap: 50, nightCap: 28, civRatio: 0.55 },
    holodnaya_gora:      { owner: ['holodnogorskie'], dayCap: 32, nightCap: 28, civRatio: 0.45 },
    saltov_bor:          { owner: ['vyshka'], dayCap: 22, nightCap: 22, civRatio: 0.25 },
    traktornaya_sloboda: { owner: ['brigada', 'kooperativ'], dayCap: 28, nightCap: 34, civRatio: 0.30 },
    kazanskaya_sloboda:  { owner: ['kazanskie', 'sobor'], dayCap: 38, nightCap: 38, civRatio: 0.40 },
    levoberezhe:         { owner: ['sektor', 'cherdak'], dayCap: 28, nightCap: 34, civRatio: 0.30 },
    aviastroika:         { owner: ['CONTESTED'], dayCap: 12, nightCap: 24, civRatio: 0.17 },
    pavlov_yar:          { owner: ['CONTESTED'], dayCap: 22, nightCap: 18, civRatio: 0.40 },
    sormovka:            { owner: ['CONTESTED'], dayCap: 18, nightCap: 14, civRatio: 0.50 },
    derbyshevka:         { owner: ['CONTESTED'], dayCap: 22, nightCap: 18, civRatio: 0.45 },
    muromsky_posad:      { owner: ['CONTESTED'], dayCap: 22, nightCap: 18, civRatio: 0.40 },
    zarechnaya_balka:    { owner: ['CONTESTED'], dayCap: 12, nightCap: 18, civRatio: 0.20 },
    pokrovskie_dvory:    { owner: ['CONTESTED'], dayCap: 18, nightCap: 18, civRatio: 0.35 },
  };
  // TDD ids -> game ids (kept for tools that read the TDD table)
  const TDD_ID = { kholodnaya_gora: 'holodnaya_gora', traktornaya: 'traktornaya_sloboda', kazanskaya: 'kazanskaya_sloboda', muromsky: 'muromsky_posad', zarechnaya: 'zarechnaya_balka', pokrovskie: 'pokrovskie_dvory' };
  // Starting density of hostile mobs: project rule "few enemies on the first levels" (TDD caps are the ceiling at level >= 8).
  const hostileK = (level) => 0.35 + 0.65 * Math.max(0, Math.min(1, ((level || 1) - 1) / 7));
  const NIGHT_MULT = 1.5;
  const dogsFor = (row) => Math.max(1, Math.round(row.nightCap * 0.08));
  // target head-count of a district: { civ, armed, dogs } (armed excludes dogs; at night dogs are part of nightCap)
  function target(zoneId, day, level, isHome, terr) {
    const district = terr?.districts[zoneId];
    if (district?.changed && !district.fixed) {
      const quota = target(zoneId, day, level, isHome);
      const g = terr.gangs[district.owner];
      if (g) quota.armed = Math.min(quota.armed, g.strength + g.reserve);
      return quota;
    }
    const row = SPAWN_TABLE[zoneId]; if (!row) return null;
    const k = hostileK(level) * (isHome ? 0.6 : 1);
    if (!day) { const dogs = Math.min(dogsFor(row), row.nightCap); return { civ: 0, armed: Math.max(1, Math.round((row.nightCap - dogs) * NIGHT_MULT)), dogs: Math.round(dogs * NIGHT_MULT) }; } // v62: the night is the gangs' time: TDD table x1.5 from level 1, no home discount
    if (day) { const civ = Math.round(row.dayCap * row.civRatio); return { civ, armed: Math.max(1, Math.round((row.dayCap - civ) * k)), dogs: 0 }; }
    const dogs = Math.min(dogsFor(row), row.nightCap); return { civ: 0, armed: Math.max(1, Math.round((row.nightCap - dogs) * k)), dogs: Math.round(dogs * Math.max(0.5, k)) };
  }

  // Persistent roster. Never trust keys, capacities or rates from local storage.
  function ledger(saved) {
    const gangs = {}, districts = {};
    for (const [id,row] of Object.entries(SPAWN_TABLE)) {
      const owner = row.owner[0], fixed = owner === 'admin' || owner === 'coalition';
      districts[id] = { owner: owner === 'CONTESTED' ? null : owner, fixed, control: owner === 'CONTESTED' ? 0 : 100, garrison: [], contestedBy: null };
      if (fixed) continue;
      for (const name of row.owner) {
        const fac = name === 'CONTESTED' ? 'street' : name;
        const g = gangs[fac] ||= { capacity: 0, districts: [], recover: fac === 'street' ? 6 : 2 };
        g.capacity += Math.ceil(target(id, false, 1, false).armed / row.owner.length);
        g.districts.push(id);
      }
    }
    for (const [fac,g] of Object.entries(gangs)) {
      const prev = saved?.gangs?.[fac];
      const count = (v, fallback) => Number.isFinite(v) ? Math.max(0, Math.min(760, Math.floor(v))) : fallback;
      g.supplies = Number.isFinite(prev?.supplies) ? Math.max(0,Math.min(g.capacity,prev.supplies)) : Math.ceil(g.capacity/3);
      g.credit = Number.isFinite(prev?.credit) ? Math.max(0,Math.min(1,prev.credit)) : 0;
      g.strength = count(prev?.strength, g.capacity);
      g.reserve = count(prev?.reserve, Math.ceil(g.capacity / 2));
    }
    for (const [id,d] of Object.entries(districts)) {
      const old = saved?.districts?.[id];
      if (!old || d.fixed) continue;
      const valid = name => typeof name === 'string' && name !== 'street' && Object.hasOwn(gangs,name);
      if (old.changed && (old.owner === null || valid(old.owner))) {
        d.owner = old.owner;
        d.changed = true;
      }
      d.control = Number.isFinite(old.control) ? Math.max(0,Math.min(100,old.control)) : d.control;
      if (valid(old.contestedBy)) d.contestedBy = old.contestedBy;
    }
    const terr = { gangs, districts };
    holdings(terr);
    return terr;
  }

  function holdings(terr) {
    for (const g of Object.values(terr.gangs)) g.districts = [];
    for (const [id,d] of Object.entries(terr.districts)) {
      if (d.fixed) continue;
      const owners = d.changed ? [d.owner] : SPAWN_TABLE[id].owner;
      for (const fac of owners) (terr.gangs[fac] || terr.gangs.street).districts.push(id);
    }
  }

  // Every five seconds score actual presence. Empty districts lose control.
  // Claimants must break the defence and then build their own majority.
  function contest(terr, id, forces) {
    const d = terr.districts[id];
    if (!d || d.fixed) return;
    const ranking = Object.entries(forces).filter(([fac,n]) => n > 0 && terr.gangs[fac]).sort((a,b)=>b[1]-a[1]);
    const [leader,count] = ranking[0] || [null,0];
    const margin = count - (ranking[1]?.[1] || 0);
    const challenger = leader !== 'street' && margin > 0 ? leader : null;
    const gain = Math.min(20,4 + margin * 2);
    if (d.owner) {
      if (leader === d.owner && margin > 0) {
        d.control = Math.min(100,d.control + gain);
        d.contestedBy = null;
      } else if (!forces[d.owner] || (leader !== d.owner && margin > 0)) {
        d.contestedBy = challenger;
        d.control = Math.max(0,d.control - (leader ? gain : 5));
        if (!d.control) { d.owner = null; d.changed = true; holdings(terr); }
      }
    } else {
      if (d.contestedBy !== challenger && d.control > 0) d.control = Math.max(0,d.control - gain);
      else {
        d.contestedBy = challenger;
        if (challenger) d.control = Math.min(100,d.control + gain);
        if (d.control === 100 && challenger) {
          d.owner = challenger; d.changed = true; d.contestedBy = null;
          holdings(terr);
        }
      }
    }
  }

  // One game hour takes 150 real seconds. Off-duty fighters remain on the roster.
  function recover(terr, seconds) {
    for (const g of Object.values(terr.gangs)) {
      g.credit += g.recover * seconds / 150;
      const seats = Math.max(0, Math.ceil(g.capacity / 2) - g.reserve);
      // Production scales with holdings. One recruit costs two supplies.
      g.supplies = Math.min(g.capacity,g.supplies + g.districts.length * 3 * seconds / 150);
      const recruits = Math.min(seats,Math.floor(g.credit),Math.floor(g.supplies/2));
      g.reserve += recruits;
      g.supplies -= 2*recruits;
      g.credit %= 1;
    }
  }
  // Extraction rewards the faction for scouting. No item is removed from the stash.
  function resupply(terr, fac, searched, success) {
    const g = terr?.gangs[fac];
    if (!success || !g || !Number.isFinite(searched) || searched <= 0) return 0;
    const bonus = Math.min(6, Math.floor(searched), Math.floor(g.capacity-g.supplies));
    g.supplies += bonus;
    return bonus;
  }
  function deploy(g, active, size) {
    if (!g) return size;
    const needed = Math.max(0, active + size - g.strength);
    const moved = Math.min(needed, g.reserve);
    g.reserve -= moved;
    g.strength += moved;
    return Math.max(0, Math.min(size, g.strength - active));
  }

  // ---------- combat profiles of the 8 big gangs (TDD 5.5) ----------
  // keepK: multiplier of the preferred distance (the 16 m view rule compresses the TDD distances, ratios are kept).
  const PROFILES = {
    holodnogorskie: { id: 'SWARM_RUSH', range: [5, 20], keepK: 0.5, whistle: 800 },
    vyshka:         { id: 'SNIPER_OVERWATCH', range: [35, 90], keepK: 1.0, relocateShots: [2, 3], high: true },
    brigada:        { id: 'HEAVY_ADVANCE', range: [5, 18], keepK: 0.45, noMoraleLoss: true, tight: true },
    kooperativ:     { id: 'GADGET_AMBUSH', range: [10, 30], keepK: 0.75, ambush: 100 },
    kazanskie:      { id: 'AGGRESSIVE_FLANK', range: [8, 25], keepK: 0.65, pairs: true },
    sobor:          { id: 'ZEALOT_PURGE', range: [4, 20], keepK: 0.45, noRetreat: true, meleeBelow: 0.5 },
    sektor:         { id: 'ZERO_TOLERANCE', range: [8, 28], keepK: 0.7, noWarn: true },
    cherdak:        { id: 'HIT_AND_RUN', range: [5, 22], keepK: 0.55, nightOnly: true, breakAfterHit: 2.5 },
  };

  // ---------- perception ----------
  const SOUND = { step: 80, run: 180, shotDay: 1400, shotNight: 2200, door: 450, civFlee: 450, shakalAvoidPPS: 400, shakalListen: 1800, shakalStandoff: 350, shakalWait: 10 };
  const MEMORY = { experienced: 8, scav: 4 };       // seconds a mob keeps lastKnownTargetPos after losing sight
  const WARN_HOLSTER = 3.0, REINFORCE_AFTER = 15, ELDER_ALERT_R = 1200, ELDER_SCAN = 150, ELDER_RATE = 25, TOKEN_DROP = 0.65, TEEN_RUN = 64;

  const G = typeof window !== 'undefined' ? window : globalThis;
  G.WL_BEH = { ledger, contest, resupply, recover, deploy, CLOCK, isDay, returnHome, lightRange, FID, GANGS, COLS, MATRIX: M, relation, stance, ARCH, archFor, SPAWN_TABLE, TDD_ID, hostileK, target, PROFILES, SOUND, MEMORY,
    WARN_HOLSTER, REINFORCE_AFTER, ELDER_ALERT_R, ELDER_SCAN, ELDER_RATE, TOKEN_DROP, PORT, LEFT_BANK, dogsFor };
  if (typeof module !== 'undefined') module.exports = G.WL_BEH;
})();
