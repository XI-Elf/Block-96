// Block-96: territory model, stage 1 - gang ledger (docs/TERRITORY_MODEL_PLAN.md).
// Bookkeeping only: it records the strength, reserve and losses of the 8 big gangs and carries them between raids
// through the save. Nothing reads the ledger yet, so spawning and behaviour do not change (stage 2 will draw squads from it).
// Deterministic: no random, no DOM; the state lives in the world object (s.terr). Load AFTER behavior/factions.js and enemies.js.
'use strict';
(function () {
  const B = window.WL_BEH, E = window.WL_ENEMIES;
  if (!B || !E) throw new Error('behavior/territory.js needs behavior/factions.js and enemies.js loaded first');
  const VERSION = 1;
  // Placeholder for stage 2 tuning (owner decision): share of the base a gang gets back at the start of each new raid.
  const RECOVER_PER_RAID = 0.25;

  // gang -> its home districts, from the static owner table (enemies.js FACTIONS.gangs)
  const HOME = {};
  for (const d in E.FACTIONS.gangs.districts) for (const g of E.FACTIONS.gangs.districts[d]) (HOME[g] = HOME[g] || []).push(d);
  const GANGS = Object.keys(HOME).sort();

  // Base strength: the night head-count of armed mobs in the gang's home districts (night tables do not depend on the
  // player's level), split evenly when two gangs share a district. This is the full-strength size of the gang.
  function baseOf(g) {
    let n = 0;
    for (const d of HOME[g]) { const tg = B.target(d, false, 1, false); if (tg) n += tg.armed / E.FACTIONS.gangs.districts[d].length; }
    return Math.max(1, Math.round(n));
  }
  const BASE = {}; for (const g of GANGS) BASE[g] = baseOf(g);

  const int = (n, d, lo, hi) => { n = Math.floor(Number(n)); if (!Number.isFinite(n)) n = d; return Math.max(lo, Math.min(hi, n)); };

  // New ledger for a raid. saved: the save's `terr` field (or nothing for a new or old save).
  // Each gang starts from its saved reserve plus one raid's recovery, never above its base.
  function init(s, saved) {
    const sg = saved && saved.gangs && typeof saved.gangs === 'object' ? saved.gangs : {};
    const gangs = {};
    for (const g of GANGS) {
      const base = BASE[g], o = sg[g];
      const had = o ? int(o.reserve, base, 0, base) : base;
      const reserve = o ? Math.min(base, had + Math.ceil(base * RECOVER_PER_RAID)) : base;
      gangs[g] = { base, reserve, lost: o ? int(o.lost, 0, 0, 1e9) : 0, lostRaid: 0 };
    }
    s.terr = { v: VERSION, gangs };
    return s.terr;
  }
  const ensure = (s) => s.terr || init(s, null);

  // A mob of a big gang died (any cause: the player, another gang, dogs). Civilians, dogs, police, street gangs: ignored.
  function onKill(s, fac) {
    if (!fac || !HOME[fac]) return;
    const g = ensure(s).gangs[fac];
    g.reserve = Math.max(0, g.reserve - 1); g.lost++; g.lostRaid++;
  }

  // What goes into the save after a raid (death or evacuation alike: the city does not reset).
  function snapshot(s) {
    const T = ensure(s), out = { v: VERSION, gangs: {} };
    for (const g of GANGS) out.gangs[g] = { reserve: T.gangs[g].reserve, lost: T.gangs[g].lost };
    return out;
  }

  window.WL_TERR = { VERSION, GANGS, BASE, HOME, RECOVER_PER_RAID, init, onKill, snapshot };
})();
