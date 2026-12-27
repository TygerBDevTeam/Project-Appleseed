'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const Icons=require('../app/icons.js');
const Vision=require('../app/vision.js');
const pack=require('../data/pack.json');
const run={character:'Silent',mode:'Solo'};

// Geometric fixtures exercise HUD detection without storing any images.
function fixture(scale=1,hud=true) {
  const width=1344*scale,height=756*scale,data=new Uint8ClampedArray(4*width*height);
  function rect(x,y,w,h,r,g,b) {
    for(let j=Math.round(y*scale);j<Math.round((y+h)*scale);j++)
      for(let i=Math.round(x*scale);i<Math.round((x+w)*scale);i++)
        data.set([r,g,b,255],4*(j*width+i));
  }
  rect(0,0,1344,54,49,77,80);
  if (hud) {
    rect(90,16,25,25,209,65,67);
    rect(232,15,28,26,221,172,71);
  }
  rect(344,6,144,45,17,25,34);
  rect(22,65,21,29,243,59,190);
  rect(70,65,18,27,40,217,80);
  rect(408,16,17,23,147,65,247);
  rect(451,16,17,23,147,65,247);
  // A bright indicator following the potion tray is not another potion.
  rect(520,18,20,20,70,168,111);
  return {data,width,height};
}

test('occupied slots retain true positions, including gaps in the potion belt',()=>{
  for (const scale of [.5,1,2]) {
    const result=Icons.analyze(fixture(scale),run,{...pack,relics:[],potions:[]});
    assert.deepEqual(result.slots.map(s=>[s.kind,s.index]),[
      ['relic',0],['relic',1],['potion',1],['potion',2]
    ]);
    for (const slot of result.slots) {
      assert.ok(slot.x>=0 && slot.y>=0 && slot.x+slot.w<=1 && slot.y+slot.h<=1);
      assert.match(slot.signature,/^[0-9a-f]{50}$/);
      assert.equal(slot.name,'');
    }
    assert.deepEqual(result.potions,[]);
    assert.deepEqual(result.relics,[]);
    assert.equal(result.character,undefined);
  }
});

test('rejects a screen with missing HUD anchors and unsupported upload types',async()=>{
  assert.deepEqual(Icons.analyze(fixture(1,false),run,pack),{slots:[],relics:[],potions:[]});
  await assert.rejects(Icons.read({type:'text/html'},run,pack),/screenshot/);
});

test('learned names follow explicit corrections, survive JSON and respect the active pack',()=>{
  const img=fixture(), [first,,bottle,other]=Icons.analyze(img,run,pack).slots;
  const original=Icons.learn({},first,'Cracked Core');
  const second=Icons.learn(original,first,'Burning Blood');
  const memory=Icons.learn(Icons.learn(second,bottle,'Fire Potion'),other,'Fire Potion');
  assert.equal(original.entries[0].name,'Cracked Core');
  assert.equal(second.entries.length,1);
  assert.deepEqual(Object.keys(memory.entries[0]).sort(),['kind','name','signature']);
  const state=JSON.parse(JSON.stringify(memory));
  const result=Icons.analyze(img,run,pack,state);
  assert.equal(result.character,'Ironclad');
  assert.ok(result.relics.includes('Burning Blood'));
  assert.deepEqual(result.potions,['Fire Potion','Fire Potion']);
  const removed=Icons.analyze(img,run,{...pack,relics:[],potions:[]},state);
  assert.deepEqual(removed.potions,[]);
  assert.deepEqual(removed.relics,[]);
  assert.equal(removed.character,undefined);
  assert.deepEqual(Icons.learn(memory,{kind:'potion',signature:'broken'},'Fire Potion'),memory);
});

test('a set of independent HUD measurements identifies starters and other held items',()=>{
  const observed=[
    ['relic',0,'Cracked Core','000000000024d8010000000000010144c1b8947c7636337f5e'],
    ['relic',0,'Burning Blood','a35403000000000000000003020000a742276a849528368182'],
    ['relic',0,'Ring of the Snake','000006932511010000000000060c1ca8d38e9880813d3b8031'],
    ['relic',0,'Bound Phylactery','761805000000000000000029040e32ce8e8f8d878732378f65'],
    ['relic',0,'Divine Right','35af000000000000000000001a0000b47851557478262e7fa2'],
    ['relic',8,'Akabeko','a3060000000000000000004105040cb05c665d91803a2a7a6c'],
    ['potion',1,'Blessing of the Forge','9b220000000000000000000a112203b4615e7f87813637805e'],
    ['potion',2,'Stable Serum','03331b2a160100000000000011530a9ea57b647d7a2f38637e'],
    ['potion',3,'Strength Potion','9f35000000000000000000020a100ebf655c767d7e3232716f']
  ];
  for (const [kind,index,name,signature] of observed) {
    const hit=Icons.identify({kind,index,signature},pack);
    assert.equal(hit.name,name);
    assert.ok(hit.confidence>=.9);
  }
});

const frame=(...rows)=>({width:1000,height:600,
  words:rows.map(([text,x,y,w=66,h=16],line)=>({text,x,y,w,h,line}))});
const scan=input=>Vision.analyze([input],run,pack,'auto');

test('auto OCR uses prices, title geometry and headings for rewards, shops and decks',()=>{
  const titles=[['Strike',100,88],['Defend',450,88],['Neutralize',780,88]];
  assert.equal(scan(frame(...titles)).detected,'reward');
  const shop=scan(frame(...titles,['55',130,360,27],['48',480,360,27]));
  assert.equal(shop.detected,'shop');
  assert.deepEqual(shop.prices,[55,48,null]);
  const deck=scan(frame(...titles,['Defend',100,312],['Strike',450,312]));
  assert.equal(deck.detected,'deck');
  assert.equal(deck.cards.length,5);
});

test('auto OCR detects special screens without relying on card text alone',()=>{
  for (const [expected,labels] of [
    ['event',['Choose a card to remove']],['event',['[Leave]']],
    ['camp',['Rest','Smith']],['route',['Map','Merchant','Rest Site']],
    ['unknown',['Gain 3 Block next turn.']],['unknown',[]]
  ]) {
    const pass=frame(...labels.map((t,i)=>[t,500,72+i*27]));
    assert.equal(Vision.classify([pass],run,pack),expected);
  }
});

test('combat OCR reads the orb only and puts a tilted hand in left-to-right order',()=>{
  for (const n of [0,4]) {
    const pass=frame(['End Turn',850,480],['Strike',135,490],['Defend',315,448],['Bash',750,110],
      [n+'/3',67,480,32],['6/8',650,445],['3/5',915,525]);
    const result=scan(pass);
    assert.equal(result.detected,'combat');
    assert.equal(result.changes.energy,n);
    assert.deepEqual(result.cards,['Strike','Defend']);
  }
});
