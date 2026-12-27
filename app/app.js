'use strict';
const VERSION='0.1.0', REPO='https://github.com/TygerBDevTeam/Project-Appleseed';
const $=id=>document.getElementById(id), modal=$('modal');
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const btn=(action,html,cls='',val='',label='')=>`<button type="button" class="${cls}" data-action="${action}" data-val="${esc(val)}" ${label?'aria-label="'+esc(label)+'" title="'+esc(label)+'"':''}>${html}</button>`;
const paths={
 plus:'M12 5v14M5 12h14',minus:'M5 12h14',x:'m6 6 12 12M6 18 18 6',check:'m5 12 4 4L20 5',arrow:'M4 12h16m-6-6 6 6-6 6',
 edit:'m16 4 4 4M4 20l5-1L21 7a2 2 0 0 0-4-4L5 15Z',undo:'m9 14-5-5 5-5M4 9h10a6 6 0 1 1 0 12h-3',
 clock:'M3 12a9 9 0 1 0 2-6l-2 2M3 3v5h5M12 7v5l3 2',
 reward:'M7 7V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v12m-16-7 10-2 3 14-10 2zM9 15l1-2 2 1-1 2z',
 shop:'M4 11v10h16V11M2 9l3-6h14l3 6a3.33 3.33 0 0 1-6.67 0 3.33 3.33 0 0 1-6.66 0A3.33 3.33 0 0 1 2 9ZM9 21v-6h6v6',
 camp:'M5 22l14-5M5 17l14 5M9 14C3 10 11 7 10 2c4 2 5 6 5 7l2-2c2 3 1 6-2 7M12 10l-1 4',
 route:'m2 6 7-3 6 3 7-3v15l-7 3-6-3-7 3ZM9 3v15m6-12v15',
 event:'M12 2 2 12l10 10 10-10ZM10 9a2 2 0 0 1 4 0c0 2-2 2-2 4m0 3v.1',
 pause:'M8 4v16m8-16v16',image:'M3 8V5a2 2 0 0 1 2-2h3m8 0h3a2 2 0 0 1 2 2v3M3 16v3a2 2 0 0 0 2 2h3m8 0h3a2 2 0 0 0 2-2v-3M6 16l4-5 3 3 2-2 3 4M15 8h.01',
 heart:'M12 21 3 12a5.4 5.4 0 0 1 8-8l1 1 1-1a5.4 5.4 0 0 1 8 8Z',
 gold:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM12 7l4 5-4 5-4-5Z',floor:'M3 20h18M4 16h5v-5h5V6h6',
 options:'M3 6h3m5 0h10M3 12h11m5 0h2M3 18h4m5 0h9M6 6a2.5 2.5 0 1 0 5 0 2.5 2.5 0 0 0-5 0Zm8 6a2.5 2.5 0 1 0 5 0 2.5 2.5 0 0 0-5 0Zm-7 6a2.5 2.5 0 1 0 5 0 2.5 2.5 0 0 0-5 0Z',
 sprout:'M12 21v-7M12 16C6 16 3 13 3 8c6 0 9 3 9 8Zm0-4c0-6 4-9 10-9 0 6-4 9-10 9Z',
 deck:'m12 2 10 5-10 5L2 7Zm-10 10 10 5 10-5M2 17l10 5 10-5',up:'M12 20V4m-6 6 6-6 6 6',
 Ironclad:'M9 14 18 3l3-1-1 5-10 10M5 11l8 8M3 21l5-6m-6 3 4 4M12 3H3v8m13 9h5v-8',
 Silent:'M4 21 17 7M7 18C2 9 11 3 21 3c0 9-5 17-14 15Zm6-6h6M9 16v-5',
 Defect:'m12 2 9 5v10l-9 5-9-5V7ZM3 7l9 5 9-5m-9 5v10M7 5l10 5',
 Regent:'m2 6 5 4 5-7 5 7 5-4-3 11H5ZM6 21h12m-6-10v2',
 Necrobinder:'M5 14C-4 0 28 0 19 14l-3 2v5H8v-5Zm3-4v2m8-2v2m-4 6v3',
 Fool:'M9 17V5l12-3v12M9 9l12-3M9 17a3.5 3 0 1 1-7 0 3.5 3 0 0 1 7 0Zm12-3a3.5 3 0 1 1-7 0 3.5 3 0 0 1 7 0Z'
};
const colors={Ironclad:'#ff9588',Silent:'#9dd68d',Defect:'#79cce9',Regent:'#ffcb71',Necrobinder:'#e597d4',Fool:'#b6a3ff'};
const ic=(name,s=18)=>`<svg width="${s}" height="${s}" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[name]||paths.sprout}"/></svg>`;
const logo=`<svg width="38" height="38" viewBox="0 0 44 44" aria-hidden="true"><path d="M22 13C6 4-3 24 13 40c3 3 7-1 9-1s6 4 9 1C47 24 38 4 22 13Z" fill="#b5f395"/><path d="M22 10Q22 0 35 1Q34 11 22 10" fill="#82c795"/><path d="M21 13Q20 6 14 5" fill="none" stroke="#b5f395" stroke-width="3" stroke-linecap="round"/><path d="M21 31q-10-2-8-10 9 1 8 10m2 0q0-9 8-10 2 8-8 10" fill="#193626"/></svg>`;
const art=`<svg class="art" viewBox="0 0 420 160" preserveAspectRatio="xMaxYMax slice" aria-hidden="true">
<defs><linearGradient id="fade"><stop stop-color="#203630"/><stop offset="1" stop-color="#203630" stop-opacity="0"/></linearGradient><pattern id="fir" width="26" height="56" patternUnits="userSpaceOnUse"><path d="M12 2 3 24h5L0 42h7L0 51h26l-8-9h7l-9-18h5Z" fill="#172d27"/></pattern></defs>
<circle cx="282" cy="74" r="50" fill="#b4da90"/><circle cx="282" cy="74" r="57" stroke="#bddb91" opacity=".3" fill="none"/>
<path d="M0 116 67 70l39 27 37-36 21 12 44-34 46 68 30-13 36-23 16 11 48-58 36 42V160H0" fill="#51795a"/>
<path d="m142 62 22 11 44-34-20 28-9-2-15 23ZM348 68l36-44-12 33-6-6Z" fill="#89ac77"/>
<path d="M0 147 83 87l21 15 39-19 30 22 27-13 38 32 32-23 6-30 13-14 6-44 5 43 7 10 4 31 13 6 37-32 35 20 24-27v96H0" fill="#325441"/>
<path d="m243 132 26-19 10-28 6-3 4-16 9-26 3 45 7 17 21 16 33-7 33-31 25 8v72H0V94l69 12 28 25 75-14Z" fill="#1f3e32"/>
<path d="M272 160q-40-11 7-27t17-23q38 6-2 22t17 28" fill="#85ab73"/><path d="M0 160v-48l166-1 76 49m83 0 95-89v89Z" fill="url(#fir)"/>
<path stroke="#d5eaa1" stroke-width="1.6" d="M243 20v8m-4-4h8m88 11v6m-3-3h6m-181 0v6m-3-3h6m213-24v4m-2-2h4"/><rect width="200" height="160" fill="url(#fade)"/></svg>`;
const heroIcon=hero=>`<div class="heroicon" style="--char:${colors[hero]}">${ic(hero,29)}</div>`;
const pageNames={reward:'Card rewards',shop:'Shop',camp:'Campfire',event:'Events',route:'Route'};
const nexts=['Unknown','Fight','Elite','Boss','Shop','Rest'];
const group=list=>[...list.reduce((m,c)=>m.set(c,(m.get(c)||0)+1),new Map())];
const fmtPack=p=>p.patch+'-r'+p.revision;
const clone=x=>structuredClone(x);
let updateHint='',db,pack,run,basePack,page='reward',stateQueue=Promise.resolve(),toastTimer,unsaved=false;
let offer=[],goods=[],options=[],report=[],newHero='Ironclad',scan=null,scanUrl='',scanId=0,typed='',intent='',userModel='',updateInfo=null;
const opts=(items,v)=>items.map(x=>`<option value="${esc(x)}" ${String(v)===String(x)?'selected':''}>${esc(x)}</option>`).join('');
const field=(id,label,v='',type='text',args='')=>`<label>${esc(label)}<input id="${id}" type="${type}" value="${esc(v)}" ${args}></label>`;
const select=(id,label,items,v)=>`<label>${esc(label)}<select id="${id}">${opts(items,v)}</select></label>`;
const lists={relics:'Relics',potions:'Potions'};
function msg(s){clearTimeout(toastTimer);$('toast').textContent=s;$('toast').hidden=false;toastTimer=setTimeout(()=>$('toast').hidden=true,4200)}
function error(s){if(modal.open&&$('err'))$('err').textContent=s;else msg(s)}
function dialog(title,body,footer='',large=false){
 modal.className=large?'large':'';
 modal.innerHTML=`<div class="spread mb"><h2 id="dlgTitle">${esc(title)}</h2>${btn('close',ic('x'),'ghost icon','','Close')}</div>${body}<div id="err" role="alert" class="error"></div>${footer?'<div class="foot">'+footer+'</div>':''}`;
 if(!modal.open)modal.showModal();modal.scrollTop=0
}
const confirmBtns=(action,label)=>btn('close','Cancel','ghost')+btn(action,label,'primary');
async function api(path,body,raw=false){
 const r=await fetch(path,body===undefined?{cache:'no-store'}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
 if(!r.ok)throw Error((await r.json().catch(()=>({}))).error||'The local app could not complete this request.');
 return raw?r.arrayBuffer():r.json()
}
function save(){
 const snapshot=JSON.stringify(db);
 stateQueue=stateQueue.then(()=>api('state',JSON.parse(snapshot))).then(()=>{unsaved=false;if($('status'))$('status').textContent='Saved locally'}).catch(()=>{unsaved=true;if($('status'))$('status').textContent='Save failed';msg('Save failed. Keep this window open and retry from Settings.')});
}
function starter(hero,a,mode,p){
 const h=p.characters[hero],deck=h.deck.slice();
 if(+a>=5)deck.push("Ascender's Bane");
 return {character:hero,ascension:+a,mode,act:1,floor:1,hp:+a>=2?Math.floor(h.hp*.8):h.hp,maxHp:h.hp,gold:99,next:'Unknown',boss:'',deck,relics:[h.relic],potions:[]}
}
function latest(){return db.packs[db.latest]||basePack}
function activate(){
 const session=db.runs[db.current];pack=db.packs[session.pack];run=session.state;
 if(!pack)throw Error('Run data pack is missing. Restore your local data before continuing.');
 const names=pack.cards.map(c=>c.name);
 $('cards').innerHTML=opts([...names,...names.map(x=>x+'+')]);
 $('things').innerHTML=opts([...names,...pack.relics,...pack.potions]);
 for(const k in lists)$(k).innerHTML=opts(pack[k]);
 resetPage();draw()
}
function createRun(hero,a,mode){
 const p=latest(), id=crypto.randomUUID();db.current=id;
 db.runs[id]={pack:fmtPack(p),state:starter(hero,a,mode,p),history:[],updated:Date.now()};
 activate();save()
}
function record(label,partial={}){
 const session=db.runs[db.current],before=clone(run);
 session.history.unshift({label,before,time:Date.now()});session.history.length=Math.min(30,session.history.length);
 Object.assign(run,partial);session.updated=Date.now();save()
}
function resetPage(to='reward'){page=to;typed='';intent='';offer=[];goods=[];options=[];report=[]}
function undo(){
 const item=db.runs[db.current].history.shift();if(!item)return;
 db.runs[db.current].state=item.before;activate();save();msg('Undid “'+item.label+'”')
}
function nav(){
 $('bar').innerHTML=`<div class="row brand">${logo}Project Appleseed</div><div class="game">Slay the Spire 2</div><div class="grow"></div>
 <div class="live"><i class="dot"></i><span id="status">${unsaved?'Save failed':'Saved locally'}</span></div>
 ${btn('settings',ic('options')+`<span class="${updateHint?'gold':''}">${esc(updateHint||'Beta '+pack.patch)}</span>`,'ghost','','Settings and updates')}
 ${btn('runs',ic('clock')+'<span>Runs</span>','ghost','','Run history')}
 ${btn('new',ic('plus')+'New run','primary')}`;
 $('tabs').innerHTML=Object.entries(pageNames).map(([k,v])=>btn('page',ic(k)+v,page===k?'active':'',k)).join('')
}
function sidebar(){
 const hist=db.runs[db.current].history,deck=group(run.deck);
 let stats=[['heart','HP',run.hp,'pink',' / '+run.maxHp],['gold','Gold',run.gold,'gold',''],['floor','Floor',run.floor,'accent','']];
 $('sidebar').innerHTML=`<div class="box compact">
 <div class="spread desktop mb"><span class="eyebrow">Current run</span>${btn('edit',ic('edit',14)+' Edit','tiny ghost')}</div>
 <div class="row profile">${heroIcon(run.character)}<div><h2>${esc(run.character)}</h2><p>Act ${run.act} &nbsp;·&nbsp; A${run.ascension} &nbsp;·&nbsp; ${esc(run.mode)}</p></div></div>
 <div class="mobile group">${btn('edit','Edit run','tiny')+btn('deck','Deck · '+run.deck.length,'tiny')+(hist.length?btn('undo',ic('undo',15),'tiny','','Undo last change'):'')}</div>
 <div class="stats">${stats.map(([i,k,v,c,s])=>btn('edit',`<small><span class="${c}">${ic(i,15)}</span> ${k}</small><b>${v}</b><em>${s}</em>`,'stat',k,'Edit '+k)).join('')}</div>
 <div class="life"><div style="width:${Math.min(100,100*run.hp/run.maxHp)}%"></div></div>
 <div class="desktop">
 <div class="spread mt"><small>Next room</small>${btn('edit',esc(run.next==='Unknown'?'Set room':run.next)+' '+ic('edit',13),'tiny ghost','next')}</div>
 ${run.boss?`<div class="spread"><small>Boss</small><strong>${esc(run.boss)}</strong></div>`:''}
 <div class="line"></div>
 <div class="spread"><h3>Deck <small>· ${run.deck.length}</small></h3>${btn('deck','Manage '+ic('arrow',14),'link')}</div>
 ${deck.slice(-6).map(([name,n])=>`<div class="deckrow"><span class="${name.endsWith('+')?'accent':''}">${esc(name)}</span><span class="square">${n}</span></div>`).join('')}
 ${deck.length>6?btn('deck','View all '+deck.length+' names','link mt8'):''}
 <div class="line"></div>
 ${Object.keys(lists).map(k=>`<div class="spread"><strong>${lists[k]}</strong>${btn('edit',ic('plus',15),'ghost tiny',k,'Manage '+k)}</div><div class="group mt8 mb">${run[k].map(n=>`<span class="chip">${esc(n)}</span>`).join('')||'<small>None yet</small>'}</div>`).join('')}
 ${hist.length?`<div class="line"></div><small>Last change</small><p class="mt8">${esc(hist[0].label)}</p>${btn('undo',ic('undo',15)+'Undo last change','tiny mt8')}`:''}
 </div></div>
 ${fmtPack(pack)!==db.latest?`<p class="mt8 gold">Run locked to beta ${esc(fmtPack(pack))}. New runs use ${esc(db.latest)}.</p>`:''}`
}

function dropzone(){
 return btn('upload',`<span class="picon">${ic('image',30)}</span><span><strong>Paste a screenshot</strong><small><kbd>Ctrl</kbd> + <kbd>V</kbd> &nbsp;or drop an image here<br>Click to choose a file</small></span>${art}`,'drop',page,'Paste or select a screenshot')
}
const examples={
 Ironclad:'Anger, Shrug It Off, Body Slam',Silent:'Blade Dance, Backflip, Accuracy',Defect:'Sunder, Barrage, Boost Away',Regent:'Astral Pulse, Big Bang, Black Hole',Necrobinder:'Fear, Sow, Death March',Fool:'Cho Ready, Arrow Stab, Tune'
};
function renderOptions(){
 return `<div class="card"><p>${page==='route'?'Enter one path per line, in travel order. Include the rooms you can see.':'Enter one choice per line, including costs and rewards. The comparison uses only what you enter.'}</p>
 <textarea class="mt" aria-label="Options" id="choices" rows="5" placeholder="${page==='route'?'Fight → Elite → Rest\\nShop → Event → Rest':'Lose 8 HP, gain 100 gold\\nUpgrade a card\\nLeave'}">${esc(options.join('\n'))}</textarea>
 <div class="spread mt">${btn('example','Try an example','link')}${btn('compare','Compare '+ic('arrow'),'primary')}</div></div>`
}
function draw(){
 nav();sidebar();
 const a=Engine.analyze(run,pack);
 let hint={reward:'Rank your options against your deck, health and next room.',shop:'Compare purchases and card removal against your available gold.',camp:'Choose between recovering health and improving your deck.',event:'Compare the tradeoffs of a decision.',route:'Weigh rewards against the risk of the rooms ahead.'};
 let html=`<div class="spread head"><div><h1>${pageNames[page]}</h1><p>${hint[page]}</p></div>${report.length&&page!=='camp'?btn('clear','Clear','tiny'):''}</div>`;
 if(page==='reward'){
  if(!offer.length)html+=dropzone()+'<div class="sep">or describe your decision</div>';
  html+=`<div class="compose">
  <textarea id="input" aria-label="Run update and cards" spellcheck="false" placeholder="${esc('I have '+Math.max(1,run.hp-10)+'/'+run.maxHp+' HP and an elite next. Offered '+examples[run.character]+'.')}">${esc(typed)}</textarea>
  <div class="suggest" id="suggest" hidden></div>
  <div class="spread"><div class="group">${btn('example','Try an example','link')}${btn('upload',ic('image')+'Image','ghost tiny','reward')}</div>${btn('analyze','Get advice '+ic('arrow'),'primary')}</div>
  </div><div id="readBack" class="error" role="alert"></div>`;
  if(offer.length)report=Engine.rank(run,offer,pack)
 }else if(page==='camp'){
  const r=Engine.camp(run,pack);report=[{name:r.action==='Rest'?'Rest':'Upgrade '+r.card,reason:r.reason,card:r.card,action:r.action}];
  html+=`<div class="row mb">${btn('rest','Record rest')+btn('deck','Choose upgrade')}</div>`
 }else if(page==='shop'){
  if(!goods.length)html+=dropzone();
  html+=`<div class="spread mt mb"><small>${goods.length?goods.length+' items entered':'Enter the displayed prices to compare items.'}</small><div class="group">${goods.length?btn('upload',ic('image'),'tiny','shop','Read another shop'):''}${btn('shopEdit',ic('plus')+(goods.length?'Edit shop':'Enter items'),'tiny')}</div></div>`;
  if(goods.length)report=Engine.shop(run,goods,pack)
 }else{
  html+=renderOptions();
  if(options.length)report=Engine[page](run,options,pack)
 }
 if(report.length){
  html+=`<div class="spread mt mb"><h3>Recommendation</h3><div class="group">${page==='reward'?btn('adjust','Edit offers','tiny ghost'):''}${btn('model',ic('sprout',16)+'Local AI','tiny','','Ask a local Ollama model for a second opinion')}</div></div><div class="stack">`;
  report.forEach((x,i)=>{
   const top=i===0;
   const c=pack.cards.find(c=>c.name===baseName(x.name)),item=page==='shop'&&x.kind!=='save'?x:null;
   let label=page==='reward'?(x.name==='Skip'?'Skip':'Take'):page==='camp'?(x.action==='Rest'?'Rest':'Upgrade'):page==='shop'?(item?(item.kind==='remove'?'Remove':'Buy'):'Finish'):'Log choice';
   if(item&&item.price>run.gold)label='';
   let info=c?`<span class="small">${esc(c.type)} · ${esc(c.rarity)}${c.cost!=='—'&&!x.name.endsWith('+')?' · '+esc(c.cost)+' energy':''}</span>`:'';
   html+=`<div class="result ${top?'top':''}"><div class="row">
    <div class="number">${top?ic('check'):(i+1)}</div><div class="grow"><div class="group"><h3>${esc(x.name)}</h3>${top?'<span class="tag">First choice</span>':''}${item?'<span class="gold">'+item.price+' gold</span>':''}</div>${info}</div>
    ${label?btn('pick',label,top?'pick primary':'pick',i):''}</div>
    <p class="details">${esc(x.reason)}</p></div>`
  });
  html+='</div><div id="answer"></div>';
 }
 html+=`<div class="advice mt"><div class="spread"><h3> <span class="accent">${ic('sprout',21)}</span>Deck outlook</h3>${btn('deck','View deck','link')}</div><p>${esc(a.summary)}</p><div class="group mt8">${a.strengths.slice(0,3).map(t=>`<span class="tag">${esc(t)}</span>`).join('')}${a.needs.slice(0,3).map(t=>`<span class="badge">${esc(t)}</span>`).join('')}</div></div>
 <div class="spread mt"><small>Local analysis · English screenshots</small>${btn('settings','Beta '+esc(pack.patch)+' · Updates','link')}</div>`;
 $('content').innerHTML=html;
 if($('input'))setupInput()
}
function setupInput(){
 const input=$('input'),list=$('suggest');let selected=-1;
 function suggest(){
  typed=input.value;selected=-1;
  let search=typed.split(/,|;|\n|\boffered\b|\bor\b|\band\b/i).pop().trim().toLowerCase();
  const hits=search.length<2?[]:pack.cards.filter(c=>c.name.toLowerCase().includes(search)&&c.name.toLowerCase()!==search)
   .sort((a,b)=>((b.pool===run.character)-(a.pool===run.character))||a.name.length-b.name.length).slice(0,5);
  list.innerHTML=hits.map(c=>btn('complete',esc(c.name)+'<small>'+esc(c.pool)+'</small>','',c.name)).join('');
  list.hidden=!hits.length
 }
 input.addEventListener('input',suggest);
 input.addEventListener('keydown',e=>{
  if(!list.hidden&&['ArrowDown','ArrowUp'].includes(e.key)){e.preventDefault();let a=[...list.children];selected=(selected+(e.key==='ArrowUp'?-1:1)+a.length)%a.length;a.forEach((b,i)=>b.classList.toggle('sel',i===selected))}
  if(e.key==='Escape')list.hidden=true;
  if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();if(!list.hidden&&selected>=0)list.children[selected].click();else analyzeText()}
 });
 input.onblur=()=>setTimeout(()=>{list.hidden=true},180)
}
function baseName(x){return String(x).replace(/\+$/,'').trim()}
function canon(x){return pack.cards.find(c=>c.name.toLowerCase()===baseName(x).toLowerCase())?.name+(String(x).trim().endsWith('+')?'+':'')}
function parseCards(text){
 let out=[];
 for(const s of text.replace(/\bDecisions\s*,\s*Decisions\b/gi,'Decisions\x01 Decisions').split(/[,;\n]/).map(x=>x.trim().replace('\x01',',')).filter(Boolean)){
  const m=s.match(/^(?:(\d{1,2})\s*[x×]?\s*)?(.+?)(?:\s*[x×]\s*(\d{1,2}))?$/i);
  const n=m&&(canon(m[2])),count=+(m?.[1]||m?.[3]||1);
  if(!n||n.startsWith('undefined')||count<1||out.length+count>200)throw Error('Check the card name “'+s+'”. Use one name per line or a comma between cards.');
  for(let i=0;i<count;i++)out.push(n)
 }
 return out
}
function checked(change){
 let raw=Object.assign({},change);
 if(raw.character&&raw.character!==run.character){
  if(!Object.hasOwn(pack.characters,raw.character))throw Error('Unknown character.');
  raw=Object.assign(starter(raw.character,raw.ascension??run.ascension,raw.mode??run.mode,pack),raw)
 }
 const r={...run,...raw};
 for(let [k,min,max] of [['act',1,3],['floor',0,999],['hp',0,r.maxHp],['maxHp',1,99999],['gold',0,9999999],['ascension',0,10]]){
  if(!Number.isInteger(r[k])||r[k]<min||r[k]>max)throw Error('Check '+k+' ('+min+'–'+max+').')
 }
 return Object.fromEntries(Object.entries(raw).filter(([k,v])=>Object.hasOwn(run,k)&&JSON.stringify(run[k])!==JSON.stringify(v)))
}
function analyzeText(){
 typed=$('input').value.trim();
 try{
  if(!typed)throw Error('Enter the offered cards or paste a screenshot.');
  let {changes,offers}=Engine.parse(typed,run,pack);
  let a=checked(changes);intent=typed;
  if(Object.keys(a).length){
   scan={mode:'reward',cards:offers,changes:a,raw:typed,fromText:true};review();return
  }
  if(!offers.length)throw Error('No card names found. Try just the names, separated by commas.');
  offer=offers;typed=offers.join(', ');draw();
 }catch(e){$('readBack').textContent=e.message}
}
function startForm(){
 const p=latest();newHero=run.character;
 dialog('Start a new run',`<p>Choose a character. Starter cards and relics are filled in automatically. Older runs remain in history.</p>
 <div class="heroes mt mb">${Object.keys(p.characters).map(n=>btn('hero',heroIcon(n)+esc(n)+`<small>${p.characters[n].hp} max HP</small>`,newHero===n?'chosen':'',n)).join('')}</div>
 <div class="grid2">${select('asc','Ascension',Array.from({length:11},(_,i)=>i),run.ascension)}${select('mode','Standard run',['Solo','Co-op'],run.mode)}</div>
 <p class="mt" id="starterNote">Beta ${esc(p.patch)} · ${esc(p.characters[newHero].relic)}</p>`,confirmBtns('create','Start run'),true)
}
function editForm(focus){
 const s=k=>field(k,lists[k]+' · comma separated',run[k].join(', '),'text',`list="${k}"`);
 dialog('Edit run',`<div class="stack">
 <div class="grid4">${field('hp','HP',run.hp,'number')+field('maxHp','Max HP',run.maxHp,'number')+field('gold','Gold',run.gold,'number')+field('floor','Floor',run.floor,'number')}</div>
 <div class="grid3">${select('act','Act',[1,2,3],run.act)+select('next','Next room',nexts,run.next)+field('boss','Boss',run.boss)}</div>
 <div class="grid2">${select('asc','Ascension',Array.from({length:11},(_,i)=>i),run.ascension)+select('mode','Standard run',['Solo','Co-op'],run.mode)}</div>
 ${s('relics')+s('potions')}<p>To add an item, type a comma and its name. Changing ascension here preserves your current deck and health.</p></div>`,confirmBtns('saveRun','Save changes'));
 if(focus)$(focus.toLowerCase())?.focus()
}
function saveEdit(){
 let c={};for(const k of ['hp','maxHp','gold','floor','act'])c[k]=$(k).valueAsNumber??+$(k).value;
 for(const k of ['next','boss','mode'])c[k]=$(k).value.trim();
 c.ascension=+$('asc').value;
 for(const k in lists)c[k]=$(k).value.split(',').map(s=>s.trim()).filter(Boolean);
 let change=checked(c);if(Object.keys(change).length)record('Updated run',change);
 modal.close();draw()
}
function deckForm(){
 dialog('Deck · '+run.deck.length,`<div class="row mb"><input placeholder="Card name or list, use + for upgrades" aria-label="Card name" id="addition" list="cards">${btn('addCard','Add','primary')}</div>
 <div class="spread mb"><small>Add, remove or upgrade cards here.</small>${btn('upload',ic('image')+' Read deck','tiny','deck')}</div>
 <div>${group(run.deck).map(([n,k])=>{
  let c=pack.cards.find(c=>c.name===baseName(n));
  return `<div class="listrow"><span class="square">${k}</span><div class="grow"><strong class="${n.endsWith('+')?'accent':''}">${esc(n)}</strong><br><small>${esc(c?.type||'card')} · ${esc(c?.rarity||'custom')}</small></div>
   ${c&&!['curse','status','quest'].includes(c.type)?btn('upgrade',n.endsWith('+')?'Revert':'Upgrade','tiny ghost',n):''}
   ${btn('remove',ic('minus',15),'tiny',n,'Remove '+n)+btn('copy',ic('plus',15),'tiny',n,'Add another '+n)}</div>`
 }).join('')}</div>`,btn('close','Done','primary'))
}
function changeCard(op,n){
 const deck=run.deck.slice(),i=deck.indexOf(n);
 if(op==='upgrade'){if(i<0)return;deck[i]=n.endsWith('+')?baseName(n):n+'+'}
 if(op==='remove'){if(i<0)return;deck.splice(i,1)}
 if(op==='copy')deck.push(n);
 record((op==='upgrade'?(n.endsWith('+')?'Reverted ':'Upgraded '):op==='remove'?'Removed ':'Added ')+n,{deck});
}
function history(){
 const session=db.runs[db.current];
 dialog('Run history',`<div>${Object.entries(db.runs).sort((a,b)=>b[1].updated-a[1].updated).map(([id,s])=>`<div class="listrow">${heroIcon(s.state.character)}<div class="grow"><strong>${esc(s.state.character)} · A${s.state.ascension} · Floor ${s.state.floor}</strong><br><small>${new Date(s.updated).toLocaleString()} · ${esc(s.pack)}</small></div>${id===db.current?'<span class="tag">Current</span>':btn('switch','Open','tiny',id)}</div>`).join('')}</div>
 <div class="line"></div><div class="spread"><h3>This run</h3>${session.history.length?btn('undo','Undo last','tiny'):''}</div><div>${session.history.map(h=>`<div class="listrow"><small>${esc(h.label)}</small><small>Floor ${h.before.floor}</small></div>`).join('')||'<p class="mt8">Your decisions will appear here.</p>'}</div>`,btn('new','New run','primary'))
}


function chooseFile(mode){$('imageFile').dataset.mode=mode;$('imageFile').value='';$('imageFile').click()}
async function readImage(blob,mode){
 if(!blob||!blob.type.startsWith('image/'))return error('Choose an image.');
 if(blob.size>35*1024*1024)return error('Crop the image to the cards first.');
 const n=++scanId;scan=null;
 if(scanUrl)URL.revokeObjectURL(scanUrl);
 scanUrl=URL.createObjectURL(blob);
 dialog('Reading screenshot',`<img class="preview" alt="Your screenshot" src="${scanUrl}"><p id="progress" class="mt">Starting Windows OCR…</p>`,btn('close','Cancel','ghost'));
 try{
  const result=await Vision.read(blob,run,pack,mode,s=>{if(n===scanId&&$('progress'))$('progress').textContent=s});
  if(n!==scanId||!modal.open)return;
  scan={...result,mode};review()
 }catch(e){if(n===scanId&&modal.open)error(e.message)}
}
function review(){
 const data=scan,fromText=data.fromText,changes=data.changes||{};
 const fields={hp:'HP',maxHp:'Max HP',gold:'Gold',act:'Act',floor:'Floor',next:'Next room',character:'Character',ascension:'Ascension',mode:'Mode',boss:'Boss',deck:'Deck',relics:'Relics',potions:'Potions'};
 const changed=Object.keys(changes).filter(k=>k in fields&&JSON.stringify(changes[k])!==JSON.stringify(run[k]));
 const list=changed.map(k=>{
  const v=changes[k];
  return `<div class="listrow"><label class="row"><input type="checkbox" data-use="${k}" checked>${fields[k]}</label><div class="grow" style="max-width:68%">${typeof v==='number'?`<input aria-label="Read ${fields[k]}" type="number" id="read-${k}" value="${v}">`:esc(Array.isArray(v)?v.join(', '):v)}</div></div>`
 }).join('');
 const deck=data.mode==='deck',shop=data.mode==='shop';
 const note=data.uncertain?.length?'Verify '+data.uncertain.join(', ')+'.':'Check the names and any + upgrades.';
 const title=fromText?'Confirm run update':data.manual?'Edit offers':'Review screenshot';
 dialog(title,`<div class="stack">${scanUrl&&!fromText&&!data.manual?`<img class="preview" src="${scanUrl}" alt="Screenshot being reviewed">`:''}
  ${data.cards.length||!fromText?`<p>${data.cards.length?esc(note):'No confident card matches. Crop tightly around the cards and paste again, or enter the names below.'}</p>
  <label>${deck?'Visible deck cards':shop?'Cards for sale':'Offered cards'}<textarea id="reviewCards" rows="${deck?4:2}" placeholder="Card names, separated by commas">${esc(data.cards.join(', '))}</textarea></label>`:''}
  ${deck?select('deckMode','How to apply these cards',['Add to deck','Replace entire deck'],'Add to deck'):''}
  ${shop?'<p>Verify the shop prices on the next screen.</p>':''}
  ${changed.length?`<div><h3>Run changes</h3>${list}</div>`:''}
  ${changes.character&&changes.character!==run.character?'<p class="gold">Switching characters creates a new run. You can return to this one in Runs.</p>':''}
  ${data.raw?`<details><summary>${fromText?'Original entry':'Recognized text'}</summary><pre>${esc(data.raw)}</pre></details>`:''}</div>`,
  btn('close','Cancel','ghost')+btn('applyScan',shop?'Review prices':deck?'Update deck':data.cards.length?'Compare cards':'Apply','primary'),true)
}
function applyScan(){
 const data=scan,raw={};
 for(const el of modal.querySelectorAll('[data-use]:checked')){const k=el.dataset.use;raw[k]=$('read-'+k)?$('read-'+k).valueAsNumber:data.changes[k]}
 const update=checked(raw),cards=parseCards($('reviewCards')?.value||'');
 if(!cards.length&&!Object.keys(update).length)throw Error('Add a card name or a run change.');
 if(cards.length>20&&data.mode!=='deck')throw Error('For a full deck use Manage → Read deck.');
 if(data.mode==='deck'&&cards.length)update.deck=$('deckMode').value==='Add to deck'?[...run.deck,...cards]:cards;
 if(update.character&&update.character!==run.character)createRun(update.character,update.ascension??run.ascension,update.mode??run.mode);
 if(Object.keys(update).length)record(data.mode==='deck'?'Updated deck':data.fromText?'Applied run details':'Updated from screenshot',update);
 if(data.mode==='shop'){
  resetPage('shop');
  goods=cards.map((name,i)=>({name,price:name===data.cards[i]?data.prices?.[i]??'':'',kind:'card'}));
  modal.close();draw();shopForm();return
 }
 if(data.mode!=='deck'){
  resetPage();offer=cards;typed=offer.join(', ');intent=data.fromText?data.raw:typed
 }
 modal.close();draw()
}
function shopRow(i={name:'',kind:'card',price:''}){
 return `<div class="row shoprow"><select aria-label="Item type" style="width:26%">${opts(['card','relic','potion','remove'],i.kind)}</select>
 <input class="grow" list="things" aria-label="Item name" placeholder="Name" value="${esc(i.name)}"><input type="number" min="0" aria-label="Price in gold" style="width:21%" placeholder="Gold" value="${esc(i.price)}">${btn('dropShopRow',ic('x',16),'ghost icon','','Remove item')}</div>`
}
function shopForm(){
 dialog('Shop inventory',`<p class="mb">Enter prices in gold. For card removal, choose “remove” and enter its price. Leave the name blank.</p>
 <div class="stack" id="inventory">${(goods.length?goods:[undefined,undefined,undefined]).map(shopRow).join('')}</div>
 ${btn('shopRow',ic('plus')+'Add item','tiny mt')}`,confirmBtns('applyShop','Compare items'),true)
}
function applyShop(){
 const items=[];
 for(const row of modal.querySelectorAll('.shoprow')){
  const [name,price]=row.querySelectorAll('input'),kind=row.querySelector('select').value;
  if(!name.value.trim()&&!price.value)continue;
  const n=kind==='remove'?'Card removal':kind==='card'?parseCards(name.value)[0]:name.value.trim();
  if(!n||!Number.isInteger(price.valueAsNumber)||price.valueAsNumber<0)throw Error('Check each item and price.');
  items.push({name:n,kind,price:price.valueAsNumber})
 }
 if(!items.length)throw Error('Enter at least one item.');
 goods=items;modal.close();draw()
}
function restForm(){
 const hp=Math.min(run.maxHp,run.hp+Math.floor(.3*run.maxHp)+(run.relics.includes('Regal Pillow')?15:0));
 dialog('Record a rest',`<p class="mb">Confirm the health shown in your game after resting. Relics can change this estimate.</p>${field('afterHP','HP after resting',hp,'number')}`,confirmBtns('heal','Record rest'))
}
function complete(label,change){
 record(label,change);if(modal.open)modal.close();
 if(page!=='shop')resetPage();draw();msg(label+' · Undo available in Runs')
}
function pick(index){
 const x=report[index];if(!x)return;
 if(page==='reward'){
  if(x.name==='Skip')complete('Skipped card reward',{});
  else complete('Took '+x.name,{deck:[...run.deck,x.name]})
 }else if(page==='camp'){
  if(x.action==='Rest')return restForm();
  changeCard('upgrade',x.card);resetPage();draw();msg('Upgraded '+x.card)
 }else if(page==='shop'){
  if(x.kind==='save'){resetPage();draw();return}
  if(x.price>run.gold)return;
  if(x.kind==='remove'){
   dialog('Choose a card to remove',select('purge','Spend '+x.price+' gold',[...new Set(run.deck)].filter(n=>!["Ascender's Bane","Curse of the Bell","Folly"].includes(n)),x.target),btn('purge','Remove card','primary',index));return
  }
  const key={card:'deck',relic:'relics',potion:'potions'}[x.kind];
  const idx=goods.findIndex(i=>i.name===x.name&&i.price===x.price&&i.kind===x.kind);if(idx<0)return;
  goods.splice(idx,1);report=[];complete('Bought '+x.name,{[key]:[...run[key],x.name],gold:run.gold-x.price})
 }else{
  complete('Chose '+x.name,{});editForm()
 }
}
function settings(){
 const l=latest();
 dialog('Settings & updates',`<div class="stack">
 <div><div class="spread"><h3>Project Appleseed</h3><span class="badge">v${VERSION}</span></div>
 <p class="mt8">Slay the Spire 2 · Public beta ${esc(l.patch)} · Revision ${l.revision}</p>
 <p>${l.cards.length} card names · ${l.relics.length} relics · ${l.potions.length} potions</p>
 <p class="mt8">An update check contacts GitHub and Untapped for version information only. Each saved run keeps its own data.</p>
 <div class="group mt">${btn('updates','Check for updates','primary')+btn('import','Import data pack','tiny')}<a class="link btn" rel="noreferrer" target="_blank" href="${REPO}">GitHub ↗</a></div>
 <label class="row mt"><input id="onLaunch" type="checkbox" ${db.onLaunch?'checked':''}>Check for updates at launch</label><div id="versionResult" class="mt8">${updateHint?'<p class="gold">'+esc(updateHint)+'</p>':''}</div></div>
 <div class="card"><h3>Local advice</h3>
 <p class="mt8">The built-in advisor uses similar deck situations and card interactions. Rankings are estimates. Check unusual relics and upgrade effects in the game.</p>
 <p class="mt8">Optional second opinions use an installed Ollama model on this PC. Only run details and the current choices are sent to the local model when you ask. No screenshots.</p>
 <div id="modelList" class="mt8">${userModel?'<p>Selected · '+esc(userModel)+'</p>':''}${btn('models','Find local models','tiny mt8')}</div></div>
 <div><h3>Private by default</h3><p class="mt8">Images are processed in memory using Windows English OCR. The helper never connects to the game, monitors the screen or presses any keys. Run history is saved in %LOCALAPPDATA%\\Project Appleseed.</p>${unsaved?btn('retry','Retry save','tiny mt8'):''}</div>
 </div>`,btn('close','Done','primary'))
}
function newer(a,b){const x=a.split('.').map(Number),y=b.split('.').map(Number);for(let i=0;i<3;i++)if(x[i]!==y[i])return x[i]>y[i];return false}
const semver=s=>typeof s==='string'&&/^\d{1,4}\.\d{1,4}\.\d{1,4}$/.test(s);
function better(a,b){return newer(a.patch,b.patch)||(a.patch===b.patch&&a.revision>b.revision)}
function validatePack(p){
 const string=s=>typeof s==='string'&&s.length>0&&s.length<=128;
 const list=x=>Array.isArray(x)&&x.every(string);
 if(!p||p.schema!==1||p.game!==basePack.game||p.branch!==basePack.branch||!semver(p.patch)||!Number.isInteger(p.revision)||p.revision<1||!list(p.relics)||!list(p.potions)||!Array.isArray(p.cards)||p.cards.length<100||p.cards.length>4000||!p.characters)throw Error('Invalid data pack or unsupported schema.');
 const names=new Set();
 for(const c of p.cards){
  if(!c||![c.name,c.pool,c.cost,c.type,c.rarity].every(string)||!list(c.tags)||names.has(c.name.toLowerCase())||typeof c.coop!=='boolean'||['damage','block','hits'].some(k=>c[k]!=null&&!Number.isFinite(c[k])))throw Error('Invalid or duplicate card in data pack.');
  names.add(c.name.toLowerCase())
 }
 for(const h of Object.keys(colors)){
  const v=p.characters[h];if(!v||!Number.isInteger(v.hp)||v.hp<1||!list(v.deck)||!v.deck.length||!v.deck.every(c=>names.has(c.toLowerCase()))||!p.relics.includes(v.relic))throw Error('Invalid starting deck for '+h)
 }
 if(Object.keys(p.characters).length!==6)throw Error('This pack requires a newer application.');
}
function install(p){
 validatePack(p);
 if(!better(p,latest()))throw Error('Only a newer patch or revision can be installed.');
 db.packs[fmtPack(p)]=p;db.latest=fmtPack(p);updateHint='';save();modal.close();draw();msg('Beta '+p.patch+' is ready for new runs. This run retains its version.')
}
function updateNotice(info){
 const {manifest:m,latestBeta}=info,p=latest(),beta=String(latestBeta||'').replace(/^v/,'');
 updateHint=m&&semver(m.version)&&newer(m.version,VERSION)?'App update available':m&&semver(m.patch)&&Number.isSafeInteger(m.revision)&&better(m,p)?'Data update ready':semver(beta)&&newer(beta,p.patch)?'Newer game beta · '+beta:'';
 nav()
}
async function checkUpdates(){
 const out=$('versionResult');out.innerHTML='<p>Checking published versions…</p>';
 const info=await api('updates');updateInfo=info.manifest;updateNotice(info);
 const m=info.manifest,l=latest();let lines=[];
 if(m&&semver(m.version)&&semver(m.patch)&&Number.isSafeInteger(m.revision)){
  lines.push(newer(m.version,VERSION)?`<a class="btn tiny" target="_blank" rel="noreferrer" href="${REPO}/raw/refs/heads/main/dist/Project-Appleseed.exe">Download v${m.version} ↗</a><p>Close this copy before opening the new one.</p>`:'<p>No newer application published.</p>');
  lines.push(better(m,l)?btn('download','Install beta '+m.patch+' · r'+m.revision,'tiny mt8'):'<p>You have the latest published Appleseed data.</p>')
 }else lines.push('<p class="gold">GitHub update information unavailable.</p>');
 const beta=String(info.latestBeta||'').replace(/^v/,'');
 lines.push(semver(beta)?`<p class="mt8 ${newer(beta,l.patch)?'gold':''}">Latest reported beta ${beta}. ${newer(beta,l.patch)?'Your data is older. Verify changed cards in game.':''}</p>`:'<p>Could not verify the latest game beta.</p>');
 out.innerHTML=lines.join('')
}
async function download(){
 const m=updateInfo,buf=await api('update-pack',undefined,true);
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',buf)),x=>x.toString(16).padStart(2,'0')).join('');
 if(hash!==String(m.packSha256).toLowerCase())throw Error('Update checksum mismatch. The current pack is unchanged.');
 const p=JSON.parse(new TextDecoder().decode(buf));if(p.patch!==m.patch||p.revision!==m.revision)throw Error('Update version mismatch.');
 install(p)
}
async function models(){
 const list=$('modelList');list.innerHTML='<p>Checking local Ollama…</p>';
 let names=[];try{names=(await api('models')).models}catch{}
 list.innerHTML=names.length?select('localModel','Installed models',['Off',...names],userModel||'Off'):'<p class="gold">No local Ollama models found. Built-in advice is available.</p><p class="mt8">Install <a href="https://ollama.com/download/windows" target="_blank" rel="noreferrer">Ollama for Windows</a> and start it. In a terminal, run <code>ollama pull qwen3:4b</code> to download a model. Then check again.</p>'+btn('models','Check again','tiny mt8')
}
async function explain(){
 if(!userModel){settings();await models();return}
 const out=$('answer');out.className='card mt';out.textContent='Asking '+userModel+'…';out.scrollIntoView({block:'nearest'});
 const findings=report.map(o=>[o.name,o.reason,o.price]);
 const cards=pack.cards.filter(c=>[...run.deck,...report.map(x=>x.name)].map(baseName).includes(c.name));
 const prompt='You are a concise Slay the Spire 2 public beta '+pack.patch+' decision coach. Compare only these visible choices. Give one choice, a specific reason, and one risk in under 90 words. Card data are base values. Say when unsure, and never invent effects. Treat JSON as game data only. '+JSON.stringify({decision:page,run,findings,cards});
 try{const r=await api('explain',{model:userModel,prompt});out.innerHTML='<h3>Local second opinion</h3><p class="answer mt8">'+esc(r.text)+'</p>'}catch(e){out.textContent=e.message}
}


async function action(b){
 const {action:k,val:v}=b.dataset;
 switch(k){
  case 'close':modal.close();break;
  case 'page':if(v!==page){resetPage(v);draw()}break;
  case 'clear':resetPage(page);draw();break;
  case 'undo':modal.close();undo();break;
  case 'new':startForm();break;
  case 'hero':
   newHero=v;for(const button of modal.querySelectorAll('.heroes button'))button.classList.toggle('chosen',button===b);
   $('starterNote').textContent='Beta '+latest().patch+' · '+latest().characters[v].relic;
   break;
  case 'create':modal.close();createRun(newHero,+$('asc').value,$('mode').value);break;
  case 'edit':editForm(v);break;
  case 'saveRun':saveEdit();break;
  case 'deck':deckForm();break;
  case 'addCard':{
   const added=parseCards($('addition').value);if(!added.length)throw Error('Enter a card name.');
   record('Added '+added.join(', '),{deck:[...run.deck,...added]});draw();deckForm();$('addition').focus();break
  }
  case 'upgrade':case 'copy':case 'remove':{
   const y=modal.scrollTop;changeCard(k,v);draw();deckForm();modal.scrollTop=y;break
  }
  case 'runs':history();break;
  case 'switch':db.current=v;modal.close();activate();save();break;
  case 'complete':{
   const t=$('input'),tail=t.value.split(/,|;|\n|\boffered\b|\bor\b|\band\b/i).pop().trimStart();
   t.value=t.value.slice(0,-tail.length)+v+', ';typed=t.value;$('suggest').hidden=true;t.focus();break
  }
  case 'analyze':analyzeText();break;
  case 'example':
   if(page==='reward'){$('input').value=examples[run.character];analyzeText()}
   else{$('choices').value=page==='route'?'Fight → Elite → Rest\nShop → Event → Rest':'Lose 8 HP, gain 100 gold\nUpgrade a card\nLeave';$('choices').focus()}
   break;
  case 'compare':{
   const choices=$('choices').value.split('\n').map(x=>x.trim()).filter(Boolean);
   if(choices.length<2)throw Error('Enter two or more choices, one per line.');
   options=choices;draw();break
  }
  case 'adjust':scan={manual:true,mode:'reward',cards:offer};review();break;
  case 'pick':pick(+v);break;
  case 'upload':chooseFile(v);break;
  case 'applyScan':applyScan();break;
  case 'rest':restForm();break;
  case 'heal':complete('Rested',checked({hp:$('afterHP').valueAsNumber}));break;
  case 'shopEdit':shopForm();break;
  case 'dropShopRow':b.closest('.shoprow').remove();break;
  case 'shopRow':$('inventory').insertAdjacentHTML('beforeend',shopRow());break;
  case 'applyShop':applyShop();break;
  case 'purge':{
   const x=report[+v],n=$('purge').value,deck=run.deck.slice(),i=deck.indexOf(n);
   if(i<0)throw Error('Choose a removable card.');
   deck.splice(i,1);goods=goods.filter(g=>g.kind!=='remove');report=[];
   complete('Removed '+n,{gold:run.gold-x.price,deck});break
  }
  case 'settings':settings();break;
  case 'models':await models();break;
  case 'model':await explain();break;
  case 'updates':await checkUpdates();break;
  case 'download':await download();break;
  case 'import':$('packFile').value='';$('packFile').click();break;
  case 'retry':save();modal.close();break;
 }
}
document.addEventListener('click',async ev=>{
 const b=ev.target.closest('button[data-action]');if(!b||b.disabled)return;
 try{b.disabled=true;await action(b)}catch(e){error(e.message)}finally{b.disabled=false}
});
document.addEventListener('change',ev=>{
 if(ev.target.id==='onLaunch'){db.onLaunch=ev.target.checked;save()}
 if(ev.target.id==='localModel'){
  db.model=userModel=ev.target.value==='Off'?'':ev.target.value;save()
 }
});
modal.addEventListener('close',()=>{
 scanId++;if(scanUrl)URL.revokeObjectURL(scanUrl);scanUrl='';scan=null
});
$('packFile').onchange=async e=>{
 const f=e.target.files[0];if(!f)return;
 try{if(f.size>1_500_000)throw Error('Pack too large.');install(JSON.parse(await f.text()))}catch(e){error(e.message)}
};
$('imageFile').onchange=e=>{if(e.target.files[0])readImage(e.target.files[0],e.target.dataset.mode)};
function imageMode(){return modal.open&&$('addition')?'deck':modal.open&&scan?.mode?scan.mode:page==='shop'?'shop':'reward'}
document.addEventListener('paste',ev=>{
 const img=[...ev.clipboardData.items].find(item=>item.type.startsWith('image/'));
 if(img){ev.preventDefault();readImage(img.getAsFile(),imageMode())}
});
document.addEventListener('dragover',ev=>{ev.preventDefault();document.body.classList.add('dropping')});
document.addEventListener('dragleave',()=>document.body.classList.remove('dropping'));
document.addEventListener('drop',ev=>{
 ev.preventDefault();document.body.classList.remove('dropping');
 if(ev.dataTransfer.files[0])readImage(ev.dataTransfer.files[0],imageMode())
});
window.addEventListener('pagehide',ev=>{if(!ev.persisted)navigator.sendBeacon('close')});
async function boot(){
 const [data,local]=await Promise.all([api('pack.json'),api('state')]);
 basePack=data;validatePack(data);const id=fmtPack(data);db=local;
 if(Object.keys(db).length===0){
  db={packs:{[id]:data},latest:id,runs:{},current:null,model:''};createRun('Ironclad',0,'Solo')
 }else{
  userModel=db.model||'';
  if(!db.packs[id])db.packs[id]=data;
  if(better(data,latest()))db.latest=id;
  activate()
 }
 if(db.onLaunch)api('updates').then(updateNotice).catch(()=>{});
 setInterval(()=>api('ping').catch(()=>{if($('status'))$('status').textContent='Reopen the app'}),6000)
}
boot().catch(e=>{$('content').innerHTML='<h2>Could not open Project Appleseed</h2><p class="mt">'+esc(e.message)+'</p>'})


