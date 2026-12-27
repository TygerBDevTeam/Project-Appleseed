'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const data=require('../data/pack.json');
const catalog=new Map(data.cards.map(card=>[card.name,card]));

test('Starter decks resolve by name without duplicate catalog keys',()=>{
 assert.equal(data.schema,1);
 assert.match(data.patch,/^\d+\.\d+\.\d+$/);
 assert.ok(Number.isSafeInteger(data.revision)&&data.revision>0);
 assert.equal(catalog.size,data.cards.length);
 for(const [hero,stats] of Object.entries(data.characters)){
  assert.equal(stats.deck.length,hero==='Silent'?12:10);
  assert.ok(data.relics.includes(stats.relic));
  for(const name of stats.deck)assert.ok([hero,'Any'].includes(catalog.get(name).pool),hero+' '+name);
 }
 assert.equal(data.relics.length,new Set(data.relics).size);
 assert.equal(data.potions.length,new Set(data.potions).size);
 for(const card of data.cards){
  assert.ok(Array.isArray(card.tags));
  assert.ok(typeof card.cost==='string'&&card.cost.length);
  assert.ok(!/[^0-9X★—]/.test(card.cost));
  assert.ok(['Any','Other','Colorless',...Object.keys(data.characters)].includes(card.pool));
 }
});

test('Key beta changes are distinct from the main branch',{skip:data.patch!=='0.115.0'},()=>{
 assert.equal(catalog.get('Fear').type,'skill');
 assert.ok(catalog.get('Fear').tags.includes('vulnerable'));
 assert.equal(catalog.get('Death March').cost,'0');
 assert.equal(catalog.get('Death March').damage,4);
 assert.equal(catalog.get('Sow').cost,'2');
 assert.equal(catalog.get('Sow').damage,12);
 assert.equal(catalog.get('Steady Cadence').cost,'0');
 assert.equal(catalog.get('Harmonic Shield').block,5);
 assert.equal(catalog.get('Arrow Stab').damage,14);
 assert.equal(catalog.get('Tune').cost,'2');
 assert.equal(catalog.get('Memento Mori').cost,'3');
});
