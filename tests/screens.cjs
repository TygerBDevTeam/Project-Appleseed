// Optional Windows integration test. Build first, then run with Node and Playwright.
// The native host still reads the real bundled UI, runs Windows OCR and saves real
// JSON under a fresh test id. All model replies and update services are simulated.
'use strict';
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process');
const assert=require('node:assert/strict'),crypto=require('node:crypto');
const {chromium}=require('playwright');
process.chdir(path.join(__dirname,'..'));
fs.mkdirSync('scratch',{recursive:true});
const id=crypto.randomUUID().replaceAll('-','');
const bridge=path.resolve('scratch','screens-bridge-'+id+'.exe');
const dbFile=path.resolve('scratch','browser-test-'+id+'.json');
const appURL='http://127.0.0.1:32000/test/';
const executablePath=process.env.APPLESEED_BROWSER||'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const model='qwen3-vl:8b',answer='Local test answer. Block before attacking.';
const heroData=require('../data/pack.json').characters;
const {rank}=require('../app/engine.js');
const sample={
 scene:'reward',character:'Ironclad',mode:'Solo',ascension:0,act:1,floor:6,hp:62,maxHp:80,gold:137,
 boss:'',deckSize:10,energy:-1,block:-1,effects:[],enemies:[],cards:['Anger','Body Slam','Shrug It Off'],
 prices:[],hand:[],deck:[],relics:['Burning Blood'],potions:[],options:[],paths:[],uncertain:[],
 deckComplete:false,relicsComplete:false,potionsComplete:false
};
const combat={...sample,scene:'combat',floor:7,hp:53,energy:2,block:0,cards:[],hand:['Strike','Bash','Defend'],
 enemies:[{name:'Axebot',hp:42,maxHp:70,block:0,intent:'Attack 12',effects:['Weak 1']}],deckSize:11};
const partial={...combat,scene:'deck',energy:-1,block:-1,enemies:[],hand:[],deck:['Strike','Defend'],deckComplete:false};
const other={...sample,character:'Defect',floor:2,hp:69,maxHp:75,gold:114,
 cards:['Sunder','Barrage','Boost Away'],relics:['Cracked Core']};
const state=()=>JSON.parse(fs.readFileSync(dbFile,'utf8'));
const active=()=>{const s=state();return s.runs[s.current].state};
const digest=b=>'"'+crypto.createHash('sha256').update(b).digest('base64')+'"';

async function main(){
 cp.execFileSync(process.env.WINDIR+'\\Microsoft.NET\\Framework64\\v4.0.30319\\csc.exe',
   ['/nologo','/platform:x64','/out:'+bridge,'tests\\browser-bridge.cs'],{windowsHide:true});
 const browser=await chromium.launch({headless:true,executablePath,
   args:['--disable-background-networking','--disable-dev-shm-usage','--disable-gpu','--disable-crash-reporter']});
 const errors=[],images=[],questions=[],calls=[];
 let fixture=null,step='start',p,installed=true,downloading=false,pollCount=0;
 try{
  const context=await browser.newContext({viewport:{width:1200,height:850},serviceWorkers:'block'});
  await context.route('**/*',async route=>{
   const req=route.request();
   try{
    assert.ok(req.url().startsWith(appURL),'No external requests allowed.');
    const endpoint=req.url().slice(appURL.length);
    calls.push(endpoint);
    if(endpoint==='start-local')return route.fulfill({json:{ok:true,owned:false}});
    if(endpoint==='ping'||endpoint==='close')return route.fulfill({json:{ok:true}});
    if(endpoint==='updates')return route.fulfill({json:{manifest:null,latestBeta:null}});
    if(endpoint==='models'||endpoint==='vision-models')return route.fulfill({json:{models:installed?[model]:[]}});
    if(endpoint==='pull-vision'){
     assert.equal(req.method(),'POST');assert.deepEqual(req.postDataJSON(),{model});
     downloading=true;
     return route.fulfill({json:{ok:true}});
    }
    if(endpoint==='pull-status'){
     if(!downloading)return route.fulfill({json:{model:'',state:'idle',message:'',percent:0}});
     if(++pollCount===1)return route.fulfill({json:{model,state:'pulling',message:'Test layer',percent:42}});
     downloading=false;installed=true;
     return route.fulfill({json:{model,state:'complete',message:'Installed in the test double.',percent:100}});
    }
    if(endpoint==='vision'){
     assert.equal(req.method(),'POST');
     const payload=req.postDataJSON();
     assert.equal(payload.model,model);
     assert.equal(payload.schema.type,'object');
     assert.ok(payload.schema.properties.enemies);
     assert.ok(payload.images.length>=1 && payload.images.length<=6);
     for(const image of payload.images)assert.match(image.slice(0,8),/^\/9j\//,'raw JPEG base64');
     images.push(payload.images[0].slice(0,180));
     assert.ok(fixture,'Vision must only run for an explicit screenshot.');
     return route.fulfill({json:{result:fixture}});
    }
    if(endpoint==='explain'){
     const data=req.postDataJSON();
     assert.equal(data.model,model);
     assert.ok(data.prompt && !data.images);
     questions.push(data.prompt);
     return route.fulfill({json:{text:answer+(data.prompt.includes('Can I block this hit?')?' Follow-up confirmed.':'')}});
    }
    assert.ok(['','index.html','app.js','style.css','engine.js','snapshot.js','icons.js','vision.js',
     'pack.json','seed.ico','state','ocr'].includes(endpoint),'Unexpected endpoint '+endpoint);
    const isState=endpoint==='state',headers={};
    if(isState && req.method()==='POST' && req.headers()['if-match']){
     const previous=fs.existsSync(dbFile)?fs.readFileSync(dbFile):Buffer.from('{}');
     if(req.headers()['if-match']!==digest(previous))return route.fulfill({status:409,json:{error:'This run changed in another window.'}});
    }
    const body=cp.execFileSync(bridge,[req.method(),endpoint,id],{
     input:req.postDataBuffer()||Buffer.alloc(0),windowsHide:true,maxBuffer:16*1024*1024
    });
    if(isState)headers.ETag=digest(req.method()==='GET'?body:fs.readFileSync(dbFile));
    const contentType=endpoint.endsWith('.js')?'text/javascript':endpoint.endsWith('.css')?'text/css':
      !endpoint || endpoint==='index.html'?'text/html':endpoint==='seed.ico'?'image/x-icon':'application/json';
    return route.fulfill({contentType:contentType+(endpoint==='seed.ico'?'':'; charset=utf-8'),body,headers});
   }catch(e){
    errors.push(e.message);
    await route.fulfill({status:500,json:{error:e.message}}).catch(()=>{});
   }
  });
  p=await context.newPage();
  p.setDefaultTimeout(12000);
  p.on('pageerror',e=>errors.push(e.message));
  const action=(name,value)=>p.locator('button[data-action="'+name+'"]'+(value?'[data-val="'+value+'"]':'')+':visible').first();
  const click=(name,value)=>action(name,value).click();
  const modal=p.locator('#modal');
  const flush=async()=>{await p.evaluate(()=>stateQueue);assert.deepEqual(errors,[])};
  const close=async()=>{await click('close');await modal.waitFor({state:'hidden'});await flush()};
  const latch=async()=>{await modal.waitFor({state:'hidden'});await flush()};
  const settings=async()=>{
   await click('settings');
   if(!await p.locator('#localModel').count())await click('models');
   await p.locator('#localModel').waitFor();
  };
  const paste=async(frame,expectVision=true,pages=1)=>{
   const count=images.length,ocr=calls.filter(x=>x==='ocr').length;
   const existing=active();
   fixture=frame;
   // Dispatch a real File + ClipboardEvent to the app's paste listener, without ever
   // reading or replacing the system clipboard. Use both 4:3 and 16:9 input sizes.
   await p.evaluate(async f=>{
    const canvas=document.createElement('canvas');
    canvas.width=f.scene==='combat'?960:1280;canvas.height=720;
    const ctx=canvas.getContext('2d'),w=canvas.width;
    ctx.fillStyle='#151c27';ctx.fillRect(0,0,w,720);ctx.fillStyle='white';
    ctx.font='bold 36px Segoe UI';ctx.textAlign='center';
    const row=(labels,y)=>labels.forEach((label,i)=>ctx.fillText(label,w*(i+.5)/labels.length,y));
    row([{combat:'End Turn',deck:'Your Deck',reward:'Choose a Card'}[f.scene]],145);
    if(f.scene==='combat'){
     row(['Axebot'],300);row(f.hand,620);
    }else row(f.scene==='deck'?f.deck:f.cards,330);
    const blob=await new Promise(r=>canvas.toBlob(r,'image/png'));
    const dt=new DataTransfer();
    dt.items.add(new File([blob],'fixture.png',{type:'image/png'}));
    if(document.dispatchEvent(new ClipboardEvent('paste',{clipboardData:dt,cancelable:true})))
      throw new Error('Paste listener did not claim this image.');
   },frame);
   await modal.waitFor();
   await modal.locator('[data-action="applyScan"],[data-action="scanFresh"]').first().waitFor({state:'attached',timeout:35000});
   if(pages>1)await modal.locator('#pageCount').filter({hasText:pages+' pages'}).waitFor({timeout:35000});
   await flush();
   assert.equal(images.length,count,'Fast scans must not automatically invoke vision.');
   if(expectVision){
    await click('deeper');
    await modal.getByText('Local AI + Windows',{exact:true}).waitFor();
    await flush()
   }
   assert.equal(await p.inputValue('#sceneType'),frame.scene,'Each screenshot should be classified independently.');
   assert.ok(calls.filter(x=>x==='ocr').length>ocr,'Each paste invokes native OCR.');
   assert.equal(images.length,count+Number(expectVision),'Local model preference governs image inference.');
   assert.deepEqual(active(),existing,'Review must never mutate the run.');
  };
  step='open app';
  await p.goto(appURL);await action('new').waitFor();await flush();
  const initial=state().current,starter=active();
  assert.equal(starter.character,'Ironclad');
  assert.ok(!calls.some(x=>['start-local','models','vision-models','explain','vision'].includes(x)),'No model calls on app startup.');
  step='single frame capture without AI';
  await p.evaluate(()=>{
   navigator.mediaDevices.getDisplayMedia=async opts=>{
    if(opts.audio!==false||opts.video.displaySurface!=='window')throw Error('Invalid media request');
    const canvas=document.createElement('canvas');
    canvas.width=1280;canvas.height=720;
    const ctx=canvas.getContext('2d');
    ctx.fillStyle='#142329';ctx.fillRect(0,0,1280,720);
    ctx.fillStyle='white';ctx.font='bold 45px Segoe UI';
    ctx.fillText('Choose a Card',470,130);
    ctx.fillText('Anger',120,360);ctx.fillText('Body Slam',470,360);ctx.fillText('Shrug It Off',850,360);
    const video=canvas.captureStream(3);
    window.testVideo=video.getVideoTracks()[0];
    window.testVideo.requestFrame();
    return video
   }
  });
  await click('capture');
  await p.waitForSelector('#reviewCards',{timeout:30000});
  assert.equal(await p.evaluate(()=>window.testVideo.readyState),'ended');
  assert.ok(!calls.some(x=>['start-local','models','vision-models','explain','vision'].includes(x)));
  assert.ok((await p.inputValue('#reviewCards')).includes('Anger'));
  await close();
  step='two-page OCR deck in a separate run';
  await click('new');await click('resetRun');await latch();
  const deckRun=state().current,original=active();
  assert.notEqual(deckRun,initial);
  const first=['Anger','Strike','Bash','Defend'],secondPage=['Bash','Defend','Anger','Body Slam'];
  const combined=[...first,...secondPage.slice(2)];
  const reviewed=async()=>(await p.inputValue('#reviewCards')).split(/[,;\n]/).map(s=>s.trim()).filter(Boolean);
  await click('scanDeck');
  await action('captureDeck').waitFor();
  await paste({...partial,deck:first},false);
  assert.deepEqual(await reviewed(),first);
  await paste({...partial,deck:secondPage},false,2);
  assert.equal(await p.inputValue('#overlap'),'2');
  assert.deepEqual(await reviewed(),combined,'Trim the repeated row but preserve genuine duplicate cards.');
  await p.selectOption('#overlap','0');
  assert.deepEqual(await reviewed(),[...first,...secondPage],'Allow intentional duplicate rows.');
  await p.selectOption('#overlap','2');
  assert.deepEqual(await reviewed(),combined);
  assert.deepEqual(active(),original,'Page review and overlap changes must not edit the run.');
  await p.check('#sync-deck');
  await click('applyScan');await latch();
  assert.deepEqual(active().deck,combined);
  step='rank rewards using the combined deck';
  await paste(sample,false);
  assert.deepEqual(await reviewed(),sample.cards);
  await click('applyScan');await latch();
  assert.deepEqual(active().deck,combined,'A card reward must not replace the scanned deck.');
  const savedDeckRun=state(),pack=savedDeckRun.packs[savedDeckRun.runs[deckRun].pack];
  const best=rank(active(),sample.cards,pack)[0].name;
  assert.notEqual(best,rank(original,sample.cards,pack)[0].name,'Fixture must distinguish deck-specific advice.');
  assert.equal(await p.locator('.result.top h3').first().innerText(),best);
  await p.locator('.result.top [data-action="pick"]').first().click();await flush();
  assert.deepEqual(active().deck,[...combined,best]);
  step='undo pick, reward review and deck replacement';
  await click('undo');await flush();
  assert.deepEqual(active().deck,combined);
  assert.equal(await p.locator('.result.top h3').first().innerText(),best);
  await click('undo');await flush();assert.deepEqual(active().deck,combined);
  await click('undo');await flush();assert.deepEqual(active(),original);
  assert.equal(state().runs[deckRun].history.length,0);
  assert.ok(!calls.some(x=>['start-local','models','vision-models','vision','explain'].includes(x)),'Deck paging and reward comparison stay local without invoking AI.');
  await click('runs');await click('switch',initial);await latch();
  assert.deepEqual(active(),starter);
  step='local model settings';
  await settings();
  assert.equal(await p.inputValue('#localModel'),model,'Automatically select an installed local vision model.');
  await close();
  assert.ok(!calls.includes('pull-vision'));
  step='reward screenshot and confirmation guard';
  await paste(sample);
  const review=p.locator('#reviewCards');
  assert.match(await review.inputValue(),/Body Slam/);
  await review.fill('Definitely not a card');await click('applyScan');
  await flush();
  assert.ok(await modal.isVisible());assert.deepEqual(active(),starter);
  await review.fill(sample.cards.join(', '));await click('applyScan');await latch();
  await p.locator('.result.top').waitFor();
  assert.equal(active().hp,sample.hp);assert.equal(active().gold,sample.gold);
  assert.deepEqual(active().deck,starter.deck,'Applying HUD and offers is not a card pick.');
  const pick=p.locator('.result').filter({has:p.locator('h3',{hasText:/^Anger$/})}).locator('[data-action="pick"]');
  await pick.click();await flush();
  assert.deepEqual(active().deck,[...starter.deck,'Anger']);
  step='combat and follow-up';
  await paste(combat);
  assert.match(await modal.innerText(),/Axebot/);
  await click('applyScan');await latch();
  assert.equal(active().hp,combat.hp);
  assert.equal(questions.length,0,'No unrequested second generation.');
  assert.deepEqual(active().deck,[...starter.deck,'Anger'],'The combat hand is not the permanent deck.');
  await p.fill('#question','Can I block this hit?');await click('ask');
  await p.locator('#answer').filter({hasText:'Follow-up confirmed.'}).waitFor();
  assert.match(questions.at(-1),/Can I block this hit\?/);
  assert.match(questions.at(-1),/Axebot/);
  step='cancel partial deck';
  const preDeck=active();
  await paste(partial);
  assert.ok(!await p.isChecked('#sync-deck'),'A partial deck should not replace the full deck by default.');
  await close();
  assert.deepEqual(active(),preDeck);
  step='conflicting character guard';
  await paste(other);
  assert.ok(await action('scanFresh').isVisible());
  assert.ok(!await action('applyScan').isVisible() || await action('applyScan').isDisabled(),'A different hero must not overwrite this run.');
  await click('scanFresh');await latch();
  const second=state().current;
  assert.notEqual(second,initial);assert.deepEqual(state().runs[initial].state,preDeck);
  assert.equal(active().character,other.character);assert.equal(active().hp,other.hp);
  assert.deepEqual(active().deck,heroData.Defect.deck);
  step='reset and restore';
  await click('new');await click('resetRun');await latch();
  const fresh=state().current;
  assert.notEqual(fresh,initial);assert.notEqual(fresh,second);
  assert.equal(active().gold,99);assert.equal(active().floor,1);
  assert.equal(active().hp,heroData[active().character].hp);
  assert.deepEqual(active().deck,heroData[active().character].deck);
  assert.equal(state().runs[second].state.hp,other.hp);
  await click('runs');await click('switch',initial);await latch();
  assert.deepEqual(active(),preDeck);
  step='reload, turn off vision and use OCR';
  await p.reload();await action('new').waitFor();await flush();
  assert.equal(state().current,initial);assert.deepEqual(active(),preDeck);
  await settings();await p.selectOption('#localModel','Off');await close();
  await paste(sample,false);
  assert.match(await review.inputValue(),/Body Slam/);await close();
  assert.deepEqual(active(),preDeck);
  step='mock explicit model installation';
  installed=false;
  await click('aiSetup');await click('models');await action('pull').waitFor();
  assert.ok(!calls.includes('pull-vision'),'Checking availability must not start a download.');
  await click('pull');
  await modal.locator('progress').waitFor();
  await modal.locator('#localModel').waitFor();
  assert.equal(await p.inputValue('#localModel'),model);
  assert.equal(calls.filter(path=>path==='pull-vision').length,1);
  assert.ok(pollCount>=2);
  await close();
  step='concurrent windows';
  const older=await context.newPage();
  older.on('pageerror',e=>errors.push(e.message));
  await older.goto(appURL);await older.waitForSelector('[data-action="edit"]');
  const changeHP=async(tab,hp)=>{
   await tab.locator('[data-action="edit"]:visible').first().click();
   await tab.fill('#hp',String(hp));
   await tab.locator('[data-action="saveRun"]').click();
   await tab.evaluate(()=>stateQueue);
  };
  await changeHP(p,48);assert.equal(active().hp,48);
  await changeHP(older,37);
  assert.equal(active().hp,48,'A stale tab must never overwrite a newer save.');
  assert.match(await older.locator('#status').innerText(),/failed|conflict|reload|unsaved/i);
  await older.close();
  const saved=fs.readFileSync(dbFile,'utf8');
  assert.ok(!images.some(bytes=>saved.includes(bytes)),'Screenshot bytes must not be saved.');
  assert.deepEqual(errors,[]);
  console.log('Clipboard screenshots, multi-page deck OCR, reward ranking and undo, local model contract, review guards, follow-ups, run history and reset passed.');
 }catch(e){
  console.error('Failed at '+step,errors);
  if(p)console.error((await p.locator('body').innerText().catch(()=>'' )).slice(-1100));
  throw e;
 }finally{await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>{
 for(const item of [bridge,dbFile,dbFile+'.bak',dbFile+'.lock'])if(fs.existsSync(item))fs.unlinkSync(item);
});
