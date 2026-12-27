'use strict';
// Run with node --test tests/engine.test.js. All fixtures are synthetic.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const E=require('../app/engine.js');
const pack=require('../data/pack.json');

function start(character, extra=[], overrides={}) {
  const {hp,deck,relic}=pack.characters[character];
  return {character,ascension:0,mode:'Solo',act:1,floor:4,hp,maxHp:hp,gold:99,
    deck:[...deck,...extra],relics:[relic],potions:[],next:'Elite',boss:'',...overrides};
}
const defect=start('Defect'), iron=start('Ironclad');
const offer=['Sunder','Barrage','Boost Away'];
const early={
  Defect:offer,
  Ironclad:['Anger','Shrug It Off','Body Slam'],
  Silent:['Blade Dance','Backflip','Accuracy'],
  Necrobinder:['Sow','Fear','Blight Strike'],
  Regent:['Solar Strike','Parry','Seven Stars'],
  Fool:['Sky Shot','Harmonic Shield','Tune']
};
const score=(r,name,p=pack)=>E.rank(r,[name],p).find(item=>item.name===name).score;

test('six Act 1 openers with a looming elite, including beta Fool',()=>{
  for (const [hero,cards] of Object.entries(early)) {
    const r=start(hero), rows=E.rank(r,cards,pack);
    assert.equal(rows[0].name,cards[0],hero);
    assert.equal(rows.length,4);
    assert.ok(rows.some(x=>x.name==='Skip'));
    assert.ok(E.analyze(r,pack).needs.length>0);
  }
  assert.deepEqual(E.rank(defect,offer,pack).map(x=>x.name),['Sunder','Boost Away','Skip','Barrage']);
});

test('ranking changes with health, deck synergy, encounter and relics',()=>{
  const boss={act:2,next:'Boss',floor:23};
  assert.equal(E.rank({...iron,hp:18},early.Ironclad,pack)[0].name,'Shrug It Off');
  for (const [hero,extra,winner] of [
    ['Silent',['Blade Dance','Cloak and Dagger','Hidden Daggers','Dash'],'Accuracy'],
    ['Ironclad',['Barricade','Impervious','Flame Barrier','Uppercut','Pommel Strike'],'Body Slam'],
    ['Fool',['Ki Chant','Ki Hop','Cho Ready','Trick Shot','Nock'],'Tune'],
    ['Regent',['Gather Light','Genesis','Hidden Cache','Wrought in War','Photon Cut','Furnace'],'Parry']
  ]) assert.equal(E.rank(start(hero,extra,boss),early[hero],pack)[0].name,winner,hero);
  const doom=start('Necrobinder',['Blight Strike','Countdown','Reave','Negative Pulse','Grave Warden','Scourge'],boss);
  assert.equal(E.rank(doom,["Time's Up",'Shroud','Reap'],pack)[0].name,'Shroud');
  assert.ok(score(start('Defect',['Ball Lightning','Glacier']),'Barrage')>score(defect,'Barrage'));
  assert.ok(score({...iron,relics:['Kunai']},'Anger')>score(iron,'Anger'));
  assert.ok(score({...iron,boss:'The Kin'},'Whirlwind')>score(iron,'Whirlwind'));
  assert.ok(score(defect,'Sunder+')>score(defect,'Sunder'));
});

test('skipping, co-op, singleton, unknown entries and deduplication',()=>{
  const s=start('Silent',['Dash','Predator','Poisoned Stab','Leg Sweep','Backflip','Deadly Poison']);
  assert.equal(E.rank(s,['Accuracy','Knife Trap','Grand Finale'],pack)[0].name,'Skip');
  assert.equal(E.rank(defect,['Sunder'],pack)[0].name,'Sunder');
  assert.equal(E.rank(defect,['Sunder','sunder','skip'],pack).length,2);
  assert.equal(E.rank(iron,['not in this build'],pack)[0].name,'Skip');
  assert.equal(score(iron,'Blaze'),0);
  assert.ok(score({...iron,mode:'Co-op'},'Blaze')>0);
  assert.equal(score(iron,'Offering')>score({...iron,hp:4},'Offering'),true);
});

test('free text understands context, scope, punctuation, quantities and upgrades',()=>{
  const a=E.parse('I’m playing Defect, A10 act II floor 23, 31/75 HP, 121 gold. I was offered Sunder, Barrage or Boost Away. Elite coming up.',iron,pack);
  assert.deepEqual(a,{changes:{character:'Defect',ascension:10,act:2,floor:23,hp:31,maxHp:75,gold:121,next:'Elite'},offers:offer});
  const b=E.parse('Next: Boss. Boss is Queen. My deck: 2 Strikes, Defend x2, Pommel Strike+. Relics: Kunai, Shuriken. Potions: Fire Potion, Block Potion. Cards offered: upgraded Offering, Anger, Shrug It Off+',iron,pack);
  assert.deepEqual(b.changes,{next:'Boss',boss:'Queen',deck:['Strike','Strike','Defend','Defend','Pommel Strike+'],relics:['Kunai','Shuriken'],potions:['Fire Potion','Block Potion']});
  assert.deepEqual(b.offers,['Offering+','Anger','Shrug It Off+']);
  assert.deepEqual(E.parse("I'm co-op, act three. Next room shop. HP 27 of 74 health, 0g. Offering, Anger, Shrug It Off",iron,pack).changes,{mode:'Co-op',act:3,next:'Shop',hp:27,maxHp:74,gold:0});
  assert.deepEqual(E.parse('I added Shrug It Off and removed 2 Strikes.',iron,pack).changes.deck,[...iron.deck.slice(2),'Shrug It Off']);
  assert.deepEqual(E.parse('FTL, TURBO or All for One',defect,pack).offers,['FTL','TURBO','All for One']);
  assert.deepEqual(E.parse('Choices: Decisions, Decisions or BEGONE!',iron,pack).offers,['Decisions, Decisions','BEGONE!']);
  assert.deepEqual(E.parse('A10, 45/75. Next:Elite',defect,pack).changes,{ascension:10,hp:45,maxHp:75,next:'Elite'});
});

test('campfire prioritizes survival, estimates recovery, never upgrades a plus twice',()=>{
  const wounded={...iron,hp:17,relics:['Regal Pillow']};
  const advice=E.camp(wounded,pack);
  assert.equal(advice.action,'Rest');
  assert.match(advice.reason,/39 HP/);
  assert.equal(E.camp(iron,pack).card,'Bash');
  assert.notEqual(E.camp({...iron,deck:['Defend','Bash+']},pack).card,'Bash+');
  assert.equal(E.camp({...iron,deck:['Bash+','Shame']},pack).card,null);
  assert.match(E.camp({...wounded,relics:['Miniature Tent']},pack).reason,/Miniature Tent/);
});

test('shop respects budget, unavailable items, card removal and saving gold',()=>{
  const expensive={name:'Anchor',price:120,kind:'relic'};
  assert.equal(E.shop(iron,[expensive],pack)[0].name,'Save gold');
  assert.equal(E.shop(iron,[{kind:'card',name:'Unknown',price:0}],pack)[0].name,'Save gold');
  assert.equal(E.shop(defect,[expensive,{name:'Sunder',kind:'card',price:65}],pack)[0].name,'Sunder');
  const removal=E.shop(start('Ironclad',['Doubt']),[{name:'Remove',kind:'remove',price:75}],pack);
  assert.equal(removal[0].target,'Doubt');
  assert.equal(E.shop({...iron,relics:['Sozu']},[{kind:'potion',name:'Fire Potion',price:10}],pack)[0].kind,'save');
});

test('events and paths reflect visible HP and ordering',()=>{
  const low={...iron,hp:7};
  const ev=E.event(low,['Lose 8 HP and gain a relic','Heal 17 HP','Pay 125 gold for a relic','Leave'],pack);
  assert.equal(ev[0].name,'Heal 17 HP');
  assert.equal(ev.filter(x=>x.score===0).length,2);
  assert.equal(E.route(low,['Elite → Rest → Shop','Event → Rest → Shop'],pack)[0].name,'Event → Rest → Shop');
  assert.equal(E.route({...iron,hp:32},['Elite → Rest','Rest → Elite'],pack)[0].name,'Rest → Elite');
});

test('data pack replacement and catalog-wide robustness',()=>{
  const extended={...pack,cards:[...pack.cards,{name:'Sample Card',type:'attack',cost:'1',rarity:'common',pool:'Any',tags:['damage'],damage:12}]};
  assert.ok(score(iron,'Sample Card',extended)>0);
  assert.equal(score(iron,'Sample Card'),0);
  const before=JSON.stringify({iron,pack});
  for (const card of pack.cards) {
    const offer=card.name+'+';
    assert.deepEqual(E.parse('Offered: '+offer,iron,pack),{offers:[offer],changes:{}},card.name);
    const rows=E.rank(iron,[offer],pack);
    assert.ok(rows.every(x=>Number.isFinite(x.score) && x.score>=0 && x.score<=100 && x.reason.length),card.name);
  }
  assert.equal(JSON.stringify({iron,pack}),before);
});
