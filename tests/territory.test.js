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
const unit = restored.gangs.vyshka;
unit.reserve = 1;
assert.equal(B.deploy(unit,3,3),1);
assert.equal(unit.reserve,0);
assert.equal(unit.strength,4);
assert.equal(B.deploy(unit,4,1),0);
B.recover(restored,37.5);
assert.equal(unit.reserve,0);
B.recover(restored,37.5);
assert.equal(unit.reserve,1);
const sim = require('./harness').boot({hour:0,seed:31337});
sim.step(1/60);
const {s,S} = sim;
const victim = s.enemies.find(e=>s.sq[e.sq].fac==='sektor');
const start = s.terr.gangs.sektor.strength;
S.API.damage(s,victim,1000,null);
assert.equal(s.terr.gangs.sektor.strength,start-1);
assert.equal(B.ledger(s.terr).gangs.sektor.strength,start-1);
console.log('PASS reserve depletion, recovery and persistent casualties');
const patrols = Object.values(s.sq).filter(q=>q.destination);
assert.ok(patrols.length>0);
assert.ok(patrols.every(q=>q.members.length<=3 && !q.known));
for(const [fac,g] of Object.entries(s.terr.gangs)) {
  assert.ok(s.enemies.filter(e=>s.sq[e.sq].fac===fac).length<=g.strength,fac);
}
console.log('PASS patrol assignments without automatic target knowledge');
const battle = B.ledger();
for(let i=0;i<20;i++) {
  for(const zone of ['holodnaya_gora','rechnoy_port','nagorny','pavlov_yar']) B.contest(battle,zone,{sektor:10});
}
assert.equal(battle.districts.rechnoy_port.owner,'coalition');
assert.equal(battle.districts.nagorny.owner,'admin');
assert.equal(battle.districts.holodnaya_gora.owner,'sektor');
assert.equal(B.ledger(battle).districts.pavlov_yar.owner,'sektor');
assert.ok(battle.gangs.sektor.districts.includes('pavlov_yar'));
for(let i=0;i<20;i++) B.contest(battle,'pavlov_yar',{});
assert.equal(B.ledger(battle).districts.pavlov_yar.owner,null);
console.log('PASS conquest, fixed zones, persistence and abandonment');
