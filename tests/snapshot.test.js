'use strict';
// Synthetic, text-only fixtures. No image, service, model or game is needed.
const assert=require('node:assert/strict');
const {test}=require('node:test');
const S=require('../app/snapshot.js');
const pack=require('../data/pack.json');
const run={
  character:'Defect',mode:'Solo',ascension:0,act:1,floor:4,hp:72,maxHp:75,gold:132,boss:'',next:'Elite',
  deck:pack.characters.Defect.deck,relics:['Cracked Core'],potions:['Fire Potion']
};
const model={
  scene:'combat',character:'Defect',mode:'',ascension:-1,act:1,floor:4,hp:68,maxHp:75,gold:132,boss:'',deckSize:10,
  energy:0,block:0,effects:['Strength 1'],enemies:[{name:'Axebot',hp:62,maxHp:70,block:0,intent:'Attack 8 × 2',effects:['Weak 1']}],
  cards:[],prices:[],hand:['Strike','Strike','Zap+'],deck:[],relics:['Cracked Core'],potions:['Fire Potion'],
  options:[],paths:[],uncertain:[],deckComplete:false,relicsComplete:true,potionsComplete:true
};
const merge=(ocr={},icons={},reading=null,mode)=>S.merge(run,pack,ocr,icons,reading,mode);

test('compact local vision contract, no carryover guesses',()=>{
  assert.equal(S.schema.type,'object');
  assert.deepEqual(new Set(S.schema.required),new Set(Object.keys(model)));
  assert.equal(S.schema.additionalProperties,false);
  assert.equal(S.schema.properties.enemies.items.properties.intent.type,'string');
  const p=S.prompt({...run,boss:'PRIVATE BOSS',gold:98989},pack,{raw:'a'.repeat(20000),cards:['Sunder']},{},'What is the next choice?');
  assert.doesNotMatch(p,/PRIVATE BOSS|98989/);
  assert.match(p,/Sunder/);
  assert.match(p,/top bar/i);
  assert.match(p,/count objects once/i);
  assert.ok(p.length<2600);
});

test('combat stays separate from rewards and permanent deck, including zero values and duplicate cards',()=>{
  const s=merge({detected:'combat',cards:['Strike','Zap+'],changes:{maxHp:75}}, {}, JSON.stringify(model));
  assert.equal(s.scene,'combat');
  assert.deepEqual(s.hand,model.hand);
  assert.deepEqual(s.enemies,model.enemies);
  assert.deepEqual(s.effects,['Strength 1']);
  assert.equal(s.block,0);
  assert.equal(s.energy,0);
  assert.deepEqual(s.changes,{hp:68});
  assert.deepEqual(s.observed,{hp:68,maxHp:75,gold:132,floor:4,act:1,character:'Defect',energy:0,block:0,deckSize:10});
  assert.deepEqual(s.cards,[]);
  assert.deepEqual(s.deck,[]);
  assert.equal(s.recommendation,null);
  assert.deepEqual(s.delta,['HP 72 → 68']);
  assert.match(s.summary,/Axebot 62 HP/);
  assert.doesNotMatch(s.summary,/Sunder/);
  assert.equal(s.potionsComplete,true);
});

test('reward reads use the local engine and no model-supplied ranking',()=>{
  const s=merge({raw:'Choose a Card',cards:['Sunder','Boost Away'],changes:{gold:0}}, {}, {
    scene:'reward',cards:['sunder','Barrage','Boost Away'],recommendation:{name:'Strike'},energy:10,
    deck:['Doubt'],hand:['Doubt'],enemies:model.enemies,gold:0
  });
  assert.deepEqual(s.cards,['Sunder','Barrage','Boost Away']);
  assert.equal(s.recommendation.name,'Sunder');
  assert.deepEqual(s.changes,{gold:0});
  assert.deepEqual(s.deck,[]);
  assert.deepEqual(s.enemies,[]);
  assert.equal(s.energy,null);
  assert.ok(s.uncertain.length);
  assert.match(s.summary,/0 gold/);
  assert.doesNotMatch(s.summary,/72|132/);
});

test('unknown relics and potions never get named by guessing a blind slot',()=>{
  const slots=[{kind:'relic',index:0,name:'Cracked Core',confidence:.95},{kind:'relic',index:1,name:'',confidence:0},
               {kind:'potion',index:0,name:'Blood Potion',confidence:.84}];
  const icons={slots,relics:['Cracked Core'],potions:[]};
  const s=merge({},icons,{...model,relics:['Cracked Core','Vajra'],potions:['Blood Potion']});
  assert.deepEqual(s.relics,['Cracked Core']);
  assert.deepEqual(s.potions,[]);
  assert.equal(s.relicsComplete,false);
  assert.equal(s.potionsComplete,false);
  assert.ok(s.uncertain.some(x=>/icon/.test(x)));
  assert.ok(!s.delta.some(x=>/Potion/.test(x)));
  assert.equal(slots[1].name,'');
});

test('inventory deltas preserve copies and distinguish complete from partial reads',()=>{
  const partial=merge({},{},{relics:['Vajra','Fake Relic'],potions:['Block Potion','Block Potion']});
  assert.deepEqual(partial.relics,['Vajra']);
  assert.ok(partial.uncertain.some(x=>/Fake Relic/.test(x)));
  assert.deepEqual(partial.delta,['Relics + Vajra','Potions + Block Potion ×2']);
  assert.equal(partial.relicsComplete,false);
  assert.equal(partial.potionsComplete,false);
  const complete=merge({},{},{...model,potions:[]});
  assert.ok(complete.delta.includes('Potions − Fire Potion'));
  assert.equal(Object.hasOwn(complete.changes,'potions'),false);
});

test('incomplete deck screenshots do not imply removals or overwrite the run',()=>{
  const partial=merge({detected:'deck',cards:['Strike','Strike','Dualcast+']},{},{scene:'deck',deckComplete:true,deckSize:10});
  assert.equal(partial.deckComplete,false);
  assert.deepEqual(partial.deck,['Strike','Strike','Dualcast+']);
  assert.deepEqual(partial.delta,['Deck + Dualcast+']);
  assert.deepEqual(partial.changes,{});
  const full=merge({detected:'deck',cards:run.deck},{},{scene:'deck',deckSize:10,deckComplete:true,deck:run.deck});
  assert.equal(full.deckComplete,true);
  const disagreement=merge({detected:'deck',cards:['Strike','Zap']},{},{scene:'deck',deckSize:2,deckComplete:true,deck:['Strike','Zap+']});
  assert.equal(disagreement.deckComplete,false);
  assert.ok(disagreement.uncertain.some(x=>x.includes('+')));
  const crop=merge({},{},{scene:'deck',deckSize:2,deckComplete:false,deck:['Strike','Defend']});
  assert.equal(crop.deckComplete,false);
  const upgraded=merge({},{},{scene:'deck',deckSize:10,deckComplete:true,deck:run.deck.map(x=>x==='Zap'?'Zap+':x)});
  assert.deepEqual(upgraded.delta,['Upgraded Zap+']);
});

test('shop prices align to matched cards, missing or disputed prices require review',()=>{
  const s=merge({detected:'shop',cards:['Sunder','Coolheaded','Zap'],prices:[89,null,43]}, {}, {
    scene:'shop',cards:['Coolheaded','Zap','Sunder'],prices:[55,44,89],options:['Remove card 75g']
  });
  assert.deepEqual(s.cards,['Sunder','Coolheaded','Zap']);
  assert.deepEqual(s.prices,[89,55,null]);
  assert.deepEqual(s.options,['Remove card 75g']);
  assert.ok(s.uncertain.some(x=>x.includes('price')));
  assert.ok(s.missing.includes('Some shop prices'));
  assert.equal(s.recommendation,null);
});

test('health, floor, run identity and uncertain status fields cannot silently cross runs',()=>{
  const s=merge({changes:{hp:61,maxHp:75,floor:4}},{character:'Defect'},{hp:55,maxHp:75,floor:1,character:'Fool',ascension:12,act:7});
  assert.deepEqual(s.changes,{});
  assert.deepEqual(s.resetHints,[]);
  assert.ok(s.uncertain.length>=4);
  const stale=merge({changes:{floor:1,hp:76,maxHp:75}});
  assert.deepEqual(stale.resetHints,[]);
  assert.deepEqual(stale.changes,{floor:1});
  assert.ok(stale.uncertain.some(t=>/Earlier floor/.test(t)));
  const newRun=merge({cards:['Coda','Tune']},{character:'Fool'},{scene:'reward',character:'The Fool',floor:1,gold:99});
  assert.equal(newRun.changes.character,'Fool');
  assert.ok(newRun.resetHints.length);
  assert.equal(newRun.recommendation,null);
  assert.deepEqual(newRun.delta,['Character Defect → Fool']);
  const unclear=merge({},{},{character:'Silent',hp:22,gold:9,uncertain:['Character portrait','HP','Gold']});
  assert.deepEqual(unclear.changes,{});
  assert.deepEqual(unclear.resetHints,[]);
});

test('OCR fallback does not treat enemy health or card rules as HUD fields',()=>{
  const s=merge({raw:'End Turn\nCharacter: Defect\nEnemy: Axebot 55/70 Attack 9\nBlock: 7\nEnergy 1/3\nEffects: Frail 2, Strength 1\nHand: Strike, Strike, Zap+\nGain 15 Block.\nDeal 9 damage.'});
  assert.equal(s.scene,'combat');
  assert.equal(s.energy,1);
  assert.equal(s.block,7);
  assert.deepEqual(s.enemies,[{name:'Axebot',hp:55,maxHp:70,block:null,intent:'Attack 9',effects:[]}]);
  assert.deepEqual(s.hand,['Strike','Strike','Zap+']);
  assert.deepEqual(s.effects,['Frail 2','Strength 1']);
  assert.equal(Object.hasOwn(s.changes,'hp'),false);
  assert.ok(s.missing.includes('Player HP'));
});

test('map, campfire and event screens never auto-convert to reward picks',()=>{
  const path='Shop → Rest → Elite';
  assert.equal(merge({raw:'Map legend\n'+path}).paths[0],path);
  assert.deepEqual(merge({raw:'Rest\nSmith'}).options,['Rest','Smith']);
  const event=merge({raw:'[Gamble] Lose 8 HP, gain 100 gold\n[Leave]',cards:['Sunder']});
  assert.equal(event.scene,'event');
  assert.equal(event.options.length,2);
  assert.equal(event.cards.length,0);
  assert.equal(S.classify('Choose a card to remove'),'event');
  assert.equal(S.classify({detected:'reward',raw:'Select a card to transform'}),'event');
  assert.equal(S.classify({}, {scene:'map'}),'route');
});

test('empty, malformed, wrapped and partially valid model output',()=>{
  assert.equal(merge().scene,'unknown');
  assert.match(merge().summary,/No reliable details/);
  const malformed=merge({detected:'reward',cards:['Sunder']},{},'{"scene":');
  assert.ok(malformed.uncertain.length);
  assert.equal(malformed.recommendation.name,'Sunder');
  assert.equal(merge({},{},{response:JSON.stringify(model)}).scene,'combat');
  const hostile=merge({},{},{scene:'combat',energy:-1,block:100000,hand:['Fake','zap +','Decisions, Decisions'],gold:{},enemies:[false,{}, {name:'X',hp:22,maxHp:8}],changes:{hp:1},paths:['fake']});
  assert.deepEqual(hostile.hand,['Zap+','Decisions, Decisions']);
  assert.deepEqual(hostile.changes,{});
  assert.equal(hostile.energy,null);
  assert.equal(hostile.block,null);
  assert.equal(hostile.enemies[0].hp,null);
  assert.deepEqual(hostile.paths,[]);
});
