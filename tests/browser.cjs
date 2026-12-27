// Optional UI integration test. Requires Node, Playwright and an installed Chromium browser.
// Build first. The only synthetic responses are the update services, to test a future beta.
const fs=require('node:fs'),assert=require('node:assert/strict'),cp=require('node:child_process');
const {chromium}=require('playwright'),crypto=require('node:crypto'),path=require('node:path');
process.chdir(path.join(__dirname,'..'));
fs.mkdirSync('scratch',{recursive:true});
const id=crypto.randomUUID().replaceAll('-','');
const testFile='scratch/browser-test-'+id+'.json';
const csc=process.env.WINDIR+'\\Microsoft.NET\\Framework64\\v4.0.30319\\csc.exe';
cp.execFileSync(csc,['/nologo','/platform:x64','/out:scratch\\browser-bridge.exe','tests\\browser-bridge.cs'],{windowsHide:true});
const pack=require('../data/pack.json');
const [major,minor]=pack.patch.split('.').map(Number),future=major+'.'+(minor+1)+'.0';
const next=JSON.stringify({...pack,patch:future,revision:1});
const url='http://127.0.0.1:32000/test/';
const hash=crypto.createHash('sha256').update(next).digest('hex');
const executablePath=process.env.APPLESEED_BROWSER||String.raw`C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe`;
async function main(){
 const browser=await chromium.launch({headless:true,executablePath,args:['--disable-background-networking','--disable-gpu','--disable-crash-reporter']});
 try{
  const p=await browser.newPage({viewport:{width:1250,height:850}});
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  await p.route('**/*',async route=>{
   const req=route.request();assert.ok(req.url().startsWith(url));
   const file=req.url().slice(url.length);
   if(file==='start-local')return route.fulfill({json:{ok:true,owned:false}});
    if(file==='vision-models')return route.fulfill({json:{models:[]}});
   if(file==='updates')return route.fulfill({json:{manifest:{version:'0.1.0',patch:future,revision:1,packSha256:hash},latestBeta:future}});
   if(file==='update-pack')return route.fulfill({body:next,contentType:'application/json'});
   const contentType=file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':file===''?'text/html':file==='seed.ico'?'image/x-icon':'application/json';
   const body=cp.execFileSync('scratch/browser-bridge.exe',[req.method(),file,id],{input:req.postDataBuffer()||Buffer.alloc(0),windowsHide:true,maxBuffer:10*1024*1024});
   await route.fulfill({contentType:contentType+(file==='seed.ico'?'':'; charset=utf-8'),body});
  });
  const click=(act)=>p.locator('button[data-action="'+act+'"]:visible').first().click();
  const choose=(val)=>p.locator('button[data-val="'+val+'"]:visible').first().click();
  const state=()=>JSON.parse(fs.readFileSync(testFile,'utf8'));
  await p.goto(url);await click('example');await click('pick');await click('undo');
  await click('new');await choose('Silent');await choose('Defect');await click('create');
  await p.fill('#input','I have 50/75 HP and an elite next. Offered Sunder, Barrage, Boost Away.');
  await click('analyze');await click('applyScan');
  assert.equal(await p.locator('.result.top h3').innerText(),'Sunder');await click('pick');
  await click('deck');await p.fill('#addition','2x Zap+, Decisions, Decisions');await click('addCard');
  assert.match(await p.locator('dialog').innerText(),/Decisions, Decisions/);
  await click('close');await click('edit');await p.fill('#hp','11');await click('saveRun');
  await choose('camp');await click('pick');await click('heal');
  for(const view of ['route','event']){
   await choose(view);await click('example');await click('compare');
   assert.equal(await p.locator('.result.top').count(),1);
  }
  await choose('shop');await click('shopEdit');
  await p.locator('.shoprow input').first().fill('Sunder');
  await p.locator('.shoprow input[type=number]').first().fill('999');await click('applyShop');
  assert.equal(await p.locator('.result.top h3').innerText(),'Save gold');
  await click('settings');await click('updates');await click('download');await p.locator('#modal').waitFor({state:'hidden',timeout:5000});await p.evaluate(()=>stateQueue);
  const db=state();assert.equal(db.latest,future+'-r1');assert.equal(db.runs[db.current].pack,pack.patch+'-r'+pack.revision);
  await click('new');await choose('Ironclad');await click('create');await p.evaluate(()=>stateQueue);
  await p.reload();await p.waitForSelector('#input');assert.equal(state().runs[state().current].pack,future+'-r1');
  const before=state().runs[state().current].state;
  await p.evaluate(async()=>{
   const canvas=document.createElement('canvas');canvas.width=1400;canvas.height=380;
   const g=canvas.getContext('2d');g.fillStyle='#111418';g.fillRect(0,0,1400,380);g.fillStyle='#fff';g.font='bold 48px Segoe UI';
   g.fillText('Anger',55,135);g.fillText('Body Slam',480,135);g.fillText('Shrug It Off',960,135);
   const dt=new DataTransfer();
   dt.items.add(new File([await new Promise(r=>canvas.toBlob(r))],'test.png',{type:'image/png'}));
   document.dispatchEvent(new ClipboardEvent('paste',{clipboardData:dt,cancelable:true}));
  });
  await p.waitForSelector('#reviewCards');assert.match(await p.inputValue('#reviewCards'),/Body Slam/);
  assert.deepEqual(state().runs[state().current].state,before);
  await click('applyScan');await p.waitForSelector('.result.top');
  for(const width of [450,765,1290]){
   await p.setViewportSize({width,height:840});assert.ok(await p.evaluate(()=>document.body.scrollWidth<=innerWidth))
  }
  assert.deepEqual(errors,[]);console.log('Packaged UI, OCR review, history, shop, camp, routes, events, patch and layout checks passed.');
 }finally{
  await browser.close();
  for(const f of [testFile,testFile+'.bak'])if(fs.existsSync(f))fs.unlinkSync(f)
 }
}
main().catch(e=>{console.error(e);process.exitCode=1})
