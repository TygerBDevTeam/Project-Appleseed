'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const Vision = require('../app/vision.js');
const pack = require('../data/pack.json');
const run = {character:'Defect',mode:'Solo'};
const word = (text,x,y,line,w=80,h=16) => ({text,x,y,w,h,line});
const frame = (...words) => ({width:1000,height:600,words});
const scan = (frames,mode='reward',who=run) => Vision.analyze(frames,who,pack,mode);

test('reward titles are read in display order, without rules text or heading',()=>{
  const r = scan([frame(
    word('Choose a Card',420,122,0),
    word('Skip',434,531,1),
    word('Sunder',440,244,2),
    word('Barrage',745,244,2),
    word('Boost',162,243,3,45),word('Away',210,244,3,40),
    word('Gain',158,324,4,33),word('6',194,324,4,11),word('Block.',208,324,4,46),
    word('Deal 5 damage for each',725,324,5),
    word('Channeled Orb.',715,344,6)
  )]);
  assert.deepEqual(r.cards,['Boost Away','Sunder','Barrage']);
  assert.deepEqual(r.uncertain,[]);
  assert.match(r.raw,/Channeled Orb/);
  assert.deepEqual(r.changes,{});
});

test('overlapping passes add evidence without duplicating physical cards',()=>{
  const a=frame(word('Mangle',143,140,1),word('Hemokinesis',438,140,2),word('Iron Wave',660,140,3));
  const b=frame(word('Mangie',145,142,1),word('Hernokinesis',441,140,2),word('Iron Wave+',658,142,3));
  const result=scan([a,b],'reward',{character:'Ironclad', mode:'Solo'});
  assert.deepEqual(result.cards,['Mangle','Hemokinesis','Iron Wave+']);
  assert.deepEqual(result.uncertain,[]);
});

test('strong fuzzy matches are marked for review and weak short guesses suppressed',()=>{
  const r=scan([frame(word('Gonvergénce',30,213,1), word('Goak of Stars',490,213,2), word('Prophesize',780,213,3))],
    'reward',{character:'Regent'});
  assert.deepEqual(r.cards,['Convergence','Cloak of Stars','Prophesize']);
  assert.deepEqual(r.uncertain,['Convergence','Cloak of Stars']);
  assert.deepEqual(scan([frame(word('Hap',50,88,1), word('Gaw',490,88,2),word('Cue',785,88,3))]).cards,[]);
});

test('the patch pack is the sole source of names',()=>{
  const sample=frame(word('Neon Kite',110,310,1));
  assert.deepEqual(Vision.analyze([sample],run,{cards:[]}).cards,[]);
  assert.deepEqual(Vision.analyze([sample],run,{cards:[{name:'Neon Kite',pool:'Defect'}]}).cards,['Neon Kite']);
});

test('every canonical title in the bundled patch survives exact OCR and preserves its upgrade mark',()=>{
  const names=pack.cards.map(c=>c.name+'+');
  for (let i=0;i<names.length;i+=20) {
    const batch=names.slice(i,i+20);
    const cards=frame(...batch.map((name,n)=>word(name,(n%5)*192,25+Math.floor(n/5)*120,n,160)));
    assert.deepEqual(scan([cards],'deck').cards,batch);
  }
});

test('deck mode counts duplicate cards at different positions, including upgrade marks',()=>{
  const a=frame(word('Strike',30,54,1),word('Strike',230,54,2),word('Defend',440,54,3),word('+',525,54,3,15),
    word('Strike',30,315,4),word('Zap',240,315,5),word('Dualcast+',440,315,6));
  const b=frame(word('Strike',34,55,3),word('Zap',242,317,5));
  assert.deepEqual(scan([a,b],'deck').cards,['Strike','Strike','Defend+','Strike','Zap','Dualcast+']);
});

test('multi-word titles can bridge a false OCR line break',()=>{
  const a=frame(word('Rolling',200,88,1),word('Boulder',299,89,2),word('The Gambit',600,88,3));
  assert.deepEqual(scan([a],'shop').cards,['Rolling Boulder','The Gambit']);
});

test('commas, apostrophes and punctuation remain part of canonical titles',()=>{
  const a=frame(word('Decisions,',35,170,1),word('Decisions',120,170,1),
    word('Banshee’s Cry',415,170,2),word('Yah!',765,170,3));
  assert.deepEqual(scan([a]).cards,['Decisions, Decisions',"Banshee's Cry",'Yah!']);
});

test('HUD pair is required before inferring position-only fields across passes',()=>{
  const hp=frame(word('38/85',92,9,1,55),word('@',165,9,2,16),word('316',200,9,2,34));
  const other=frame(word('15',435,10,3,25),word('17',927,15,4,30));
  assert.deepEqual(scan([hp,other]).changes,{hp:38,maxHp:85,gold:316,floor:15});
  assert.deepEqual(scan([other]).changes,{});
  const enemy=frame(word('170/173',770,460,1),word('394/75',155,12,2),word('42',445,12,3));
  assert.deepEqual(scan([enemy]).changes,{});
});

test('large and partial shop captures pair only prices below the relevant card',()=>{
  const a=frame(word('Mangle',160,58,1),word('Hemokinesis',444,60,2),word('Feel No Pain',744,60,3),
    word('15 damage',160,206,4),word('@',152,325,5,16),word('76',177,325,5,37),
    word('77',465,325,6,36),word('219',664,390,7,40));
  const result=scan([a],'shop',{character:'Ironclad'});
  assert.deepEqual(result.cards,['Mangle','Hemokinesis','Feel No Pain']);
  assert.deepEqual(result.prices,[76,77,null]);
});

test('sale price wins over a later relic row and small digits from the card rules',()=>{
  const sale=frame(word('Tremble',320,58,1), word('25',344,325,2,38),
    word('13',342,210,3,18,9),word('152',330,451,4,52));
  const other=frame(word('Tremble',320,58,1),word('152',330,451,4,52));
  assert.deepEqual(scan([other,sale,other],'shop',{character:'Ironclad'}).prices,[25]);
});

test('combat, menu, and unrelated text should not become recommendations',()=>{
  const a=frame(...['Ethereal.','Gain 6 Block.','Apply 1 Weak.','contains "Strike".','Enemy','Damage','Skip',
    'Card Removal Service','Draw','Choose a Card','Attack','Skill','Power','Exhaust','Unplayable','PC Settings']
    .map((s,i)=>word(s,160,30+i*25,i)));
  assert.deepEqual(scan([a],'deck').cards,[]);
  assert.deepEqual(scan([frame()]).cards,[]);
});

test('invalid pasted input is rejected before decoding or requesting OCR',async()=>{
  await assert.rejects(Vision.read({type:'image/svg+xml'},run,pack),/PNG/);
  await assert.rejects(Vision.read({type:'image/png',size:36*1024*1024},run,pack),/35 MB/);
});

test('deck count requires a recognized HUD and corroboration across passes',()=>{
 const hud=frame(word('77/80',90,10,1,50),word('11',934,22,2,18,15));
 assert.equal(scan([hud,hud],'auto').changes.deckSize,11);
 assert.equal(scan([hud],'auto').changes.deckSize,undefined);
 const other=frame(word('11',934,22,2,18,15));
 assert.equal(scan([other,other],'auto').changes.deckSize,undefined)
});

