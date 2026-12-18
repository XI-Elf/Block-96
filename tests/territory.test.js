'use strict';
const assert = require('node:assert/strict');
const W = require('./harness').load({post:['modules/save.js']});
const B = W.WL_BEH, SV = W.WL_SAVE, C = W.WL_CONFIG;
const save = SV.fresh(C);
const city = B.ledger(SV.normalize(save,C).terr);
assert.equal(Object.keys(city.districts).length,16);
assert.equal(Object.keys(city.gangs).length,9); // eight gangs and the street pool
assert.equal(Object.values(city.districts).filter(d=>d.fixed).length,4);
city.gangs.sektor.reserve = 0;
city.gangs.vyshka.strength = 3;
save.terr = city;
const restored = B.ledger(SV.normalize(JSON.parse(JSON.stringify(save)),C).terr);
assert.equal(restored.gangs.sektor.reserve,0);
assert.equal(restored.gangs.vyshka.strength,3);
assert.equal(B.ledger({gangs:{sektor:{reserve:-5}}}).gangs.sektor.reserve,0);
assert.deepEqual(SV.normalize(save,C).stash,SV.normalize(SV.fresh(C),C).stash);
console.log('PASS roster, migration, stash and bounds');
