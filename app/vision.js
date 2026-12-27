/* Local screenshot recognition for Project Appleseed.
   Input comes exclusively from a user-selected Blob. No screen or clipboard polling.
   All candidate names come from the currently selected data pack. */
(function (root) {
  'use strict';

  const clamp = (x, min, max) => Math.max(min, Math.min(max, x));
  const normalized = s => String(s).normalize('NFKD').toLowerCase().replace(/0/g, 'o')
    .replace(/[1|!]/g, 'l').replace(/[^a-z]/g, '');
  const key = s => normalized(String(s).replace(/!+$/, ''));
  const center = p => p.x + p.w / 2;
  const middle = p => p.y + p.h / 2;
  const splitters = /[,;|:•]/;
  const filterText = /^(?:choose a card|skip|ink|attack|power|skill|unplayable|ethereal|exhaust|retain|upgrade|draw|draw pile|hand|card|cards|enemy|turn|next turn|enemies|damage|block|gain|apply|lose|all|gold|deck|cost|energy|discard pile|allies|sly|act|shop|type|name|floor|rarity|sort|upgraded|card removal service)$/i;
  const substitutions = ['ilj', 'cg', 'uvy', 'hn', 'rf', 'qb', 'ao', 'it', 'kx', 'db'];
  const penalties = Array.from({length:26},(_,i)=>Array.from({length:26},(_,j)=>{
    const a=String.fromCharCode(97+i), b=String.fromCharCode(97+j);
    return i===j ? 0 : substitutions.some(g=>g.includes(a) && g.includes(b)) ? .52 : 1;
  }));

  // A bounded set of confusable glyphs handles the game's outlined typeface.
  // More aggressive edits are reserved for longer words with clear best matches.
  function distance(a, b) {
    if (a === b) return 0;
    const dp = [Array.from({length: b.length + 1}, (_, i) => i)];
    for (let i = 1; i <= a.length; i++) {
      const row = dp[i] = [i], prev = dp[i - 1], aa = a[i - 1];
      for (let j = 1; j <= b.length; j++) {
        const bb = b[j - 1];
        const cost = penalties[aa.charCodeAt(0)-97][bb.charCodeAt(0)-97];
        row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + cost);
        if (i > 1 && j > 1 && aa === b[j - 2] && a[i - 2] === bb)
          row[j] = Math.min(row[j], dp[i - 2][j - 2] + .8);
      }
    }
    return dp[a.length][b.length];
  }

  function indexCards(run, pack, mode) {
    const cards = pack.cards.map(c => ({...c, key:key(c.name)}));
    const exact = new Map(cards.map(c => [c.key, c]));
    const cache = new Map();
    return function lookup(text) {
      text = text.trim().replace(/^[^A-Za-z0-9]+/, '').replace(/^[0-9]{1,2}\s*/, '');
      const upgraded = /[+＋✚]\s*[.,;!]*$/.test(text);
      text = text.replace(/[+＋✚*]\s*[.,;!]*$/, '').trim();
      if (filterText.test(text) || !/[a-z]/i.test(text)) return null;
      const token = key(text);
      if (token.length < 3 || token.length > 25) return null;
      const sure = exact.get(token);
      if (sure) return {card:sure, score:1, upgraded};
      if (token.length < 4 || /(?:^|\s)(?:deals?|damage|apply|gain|draw|enemy|lose|each|next|this|turn|attack|card|block|exhausted|your|choose|unplayable|rarity|floor|gold|energy|summon|exhaust|shuffle|deck|take|hand|put|add|when|another|equal)(?:\s|[.,]|$)/i.test(text)) return null;
      if (!cache.has(token)) {
        let best = null, second = 0;
        for (const card of cards) {
          const len = card.key.length;
          if (len <= 3 || Math.abs(len - token.length) > Math.min(3, len * .23)) continue;
          const native = !run.character || ['Any', 'Colorless', run.character].includes(card.pool);
          // Cross-class cards are allowed, but require a stronger name match.
          const cutoff = len < 5 ? .86 : len < 8 ? .79 : .735;
          const d = Math.min(distance(token,card.key),
            token.includes('rn') ? distance(token.replace(/rn/g,'m'),card.key)+.27 : Infinity);
          const score = 1 - d / Math.max(token.length, len) - (native ? 0 : .07)
            - (card.coop && run.mode === 'Solo' && mode !== 'deck' ? .05 : 0);
          if (score < cutoff - .065) continue;
          if (!best || best.score < score) {
            second = best ? best.score : second;
            best = {card, score, cutoff};
          } else second = Math.max(second, score);
        }
        cache.set(token, best && best.score >= best.cutoff && best.score - second >= .047 ? best : null);
      }
      const hit = cache.get(token);
      return hit ? {...hit, upgraded} : null;
    };
  }

  function linesOf(words) {
    const lines = new Map();
    for (const w of words) {
      let id = w.line;
      if (id == null) {
        // Accommodate engines which return only rectangles.
        const other = [...lines.values()].find(a => Math.abs(middle(a[0])-middle(w)) < w.h * .5);
        if (other) {other.push(w); continue;}
        id = lines.size;
      }
      if (!lines.has(id)) lines.set(id, []);
      lines.get(id).push(w);
    }
    return [...lines.values()].map(line => line.sort((a,b) => a.x - b.x));
  }

  function segments(words) {
    const groups = [];
    for (const line of linesOf(words)) {
      let group = [];
      for (const w of line) {
        const prev = group[group.length - 1];
        if (prev && (w.x - prev.x - prev.w > 1.42 * Math.max(w.h,prev.h) ||
            splitters.test(prev.text.slice(-1)) && prev.text !== 'Decisions,' && prev.text.length > 2)) {
          groups.push(group);
          group = [];
        }
        group.push(w);
      }
      groups.push(group);
    }
    return groups;
  }

  function bounds(words) {
    const x = Math.min(...words.map(w => w.x)), y = Math.min(...words.map(w => w.y));
    return {x,y,w:Math.max(...words.map(w => w.x+w.w))-x,h:Math.max(...words.map(w => w.y+w.h))-y};
  }

  function readCandidates(pass, lookup, mode, passIndex) {
    const out = [];
    const groups = segments(pass.words);
    // Windows OCR sometimes splits one title into separate lines horizontally.
    // Recombine close, baseline-aligned fragments only when the whole title fits.
    const occupied = new Set();
    const parts = groups.map(words=>({words,...bounds(words)})).sort((a,b)=>a.x-b.x);
    const label = words => words.map(w=>w.text).join(' ');
    for (const part of parts) {
      if (occupied.has(part)) continue;
      let words = part.words;
      if (words.length<5) {
        const next = parts.find(p=>p!==part && !occupied.has(p) && p.x>=part.x+part.w &&
          p.x-part.x-part.w < 1.55*part.h && Math.abs(middle(p)-middle(part))<.5*part.h);
        if (next && next.words.length<5) {
          const combined=words.concat(next.words);
          const candidate=lookup(label(combined));
          const left=lookup(label(words)), right=lookup(label(next.words));
          if (candidate && !(left && right) && (candidate.score===1 || (!left && !right))) {
            words=combined;
            occupied.add(next);
          }
        }
      }
      const whole = words.map(w => w.text).join(' ');
      if (whole.length > 42) continue;
      const match = lookup(whole);
      // Reject a lone keyword quoted by card rules, e.g. containing "Strike".
      if (!match || /^["“]/.test(whole) || /(?:^|\s)(?:\d+|[io])\s+(?:damage|block)\b/i.test(whole)) continue;
      const b = bounds(words);
      const title = match.card.name;
      const x = center(b) / pass.width, y = middle(b) / pass.height;
      const h = b.h / pass.height;
      if (mode === 'reward' && (y > .75 || (y < .08 && x > .9))) continue;
      if (pass.isGreen && pass.isGreen(b)) match.upgraded = true;
      out.push({...match, x,y,h,passIndex,title,observed:whole});
    }
    return out;
  }

  function getHud(pass, foundHP=false) {
    const {words, width, height} = pass;
    const top = words.filter(w => middle(w) / height < .112);
    const changes = {};
    const positions = [];
    for (const line of linesOf(top)) {
      const text = line.map(w => w.text).join(' ');
      const pair = text.match(/(?:^|\D)(\d{1,3})\s*[/⁄]\s*(\d{1,3})(?!\d)/);
      if (pair && +pair[1] <= +pair[2] && +pair[2] >= 5 && center(line[0]) / width < .56) {
        changes.hp = +pair[1]; changes.maxHp = +pair[2];
      }
      for (const w of line) {
        const v = w.text.replace(/^[^0-9]+(?=\d)/, '');
        if (!/^\d{1,5}$/.test(v)) continue;
        positions.push({x:center(w)/width, y:middle(w)/height, n:+v});
      }
      for (const [field,regex] of [['gold',/(?:\bgold\b\s*:?\s*|@\s*)(\d{1,5})\b/i],['floor',/\bfloor\b\s*:?\s*(\d{1,3})\b/i]]) {
        const found = text.match(regex);
        if (found && (field === 'gold' || (+found[1] > 0 && +found[1] < 150))) changes[field] = +found[1];
      }
    }
    // HUD positioning is used only in a full screenshot with a recognizable HP pair.
    if (changes.hp != null || foundHP) {
      const pos = (a,b) => positions.find(p => p.x > a && p.x < b && p.y < .076);
      const gold = pos(.19,.246), floor = pos(.392,.526);
      const deck = positions.find(p=>p.x>.921&&p.x<.966&&p.y>.025&&p.y<.085&&p.n>0&&p.n<=200);
      if (deck) changes.deckSize=deck.n;
      if (gold) changes.gold = gold.n;
      if (floor && floor.n > 0 && floor.n < 150) changes.floor = floor.n;
    }
    return changes;
  }

  function valueByVotes(values) {
    const votes = new Map();
    for (const v of values) if (v != null) votes.set(v, 1+(votes.get(v)||0));
    return [...votes.keys()].sort((a,b)=>votes.get(b)-votes.get(a))[0];
  }

  function findPrice(card, passes) {
    const candidates = [];
    for (const pass of passes) for (const group of segments(pass.words)) {
      const text = group.map(w => w.text).join(' ').trim();
      const m = /^(?:(?:©|@|O|0|C|\(\))\s*)?(\d{1,4})\s*-?$/.exec(text);
      if (!m || +m[1] < 5) continue;
      const b = bounds(group);
      const dx = center(b)/pass.width-card.x;
      const dy = middle(b)/pass.height-card.y;
      const ratio = dy / card.h;
      if (b.h/pass.height >= .81*card.h && dx > -.025 && dx < .048 && dy > .11 && ratio > 9 && ratio < 31)
        candidates.push({price:+m[1], dy});
    }
    if (!candidates.length) return null;
    // Sale prices may only appear on one pass. A farther-away relic price
    // must not win by being read more often than the card's own label.
    const closest = Math.min(...candidates.map(c=>c.dy));
    return valueByVotes(candidates.filter(c=>c.dy-closest<.04).map(c=>c.price));
  }

  // Use headings first, then the arrangement of prices and cards. A card
  // description mentioning "shop", "turn" or "deck" is insufficient on its own.
  function scene(raw,rows,passes) {
    const text=raw.toLowerCase();
    const heading=pattern=>text.split('\n').some(line=>pattern.test(line.trim()));
    if (/\b(?:map legend|current location|choose a path|travel to)\b/.test(text) ||
        (/\b(?:map|legend)\b/.test(text) && /\b(?:treasure|elite|merchant|rest site)\b/.test(text))) return 'route';
    if (/\b(?:card removal service|leave shop|for sale)\b/.test(text) || heading(/^merchant$/)) return 'shop';
    if (/\b(?:choose|pick|select)\s+(?:a|one|1)\s+card\s+to\s+(?:upgrade|transform|remove|enchant)\b/.test(text)) return 'event';
    if (/\b(?:choose|pick|select)\s+(?:a|one|1)\s+card\b|\bcard rewards?\b/.test(text)) return 'reward';
    if (/\b(?:end\s*turn|enemy turn|player turn)\b/.test(text) || heading(/^turn\s+\d+$/)) return 'combat';
    if (/\b(?:your deck|view deck|deck viewer|sort by|sort cards|show upgrades)\b/.test(text)) return 'deck';
    if (/\b(?:rest site|campfire)\b/.test(text) || (/\brest\b/.test(text) && /\b(?:smith|upgrade)\b/.test(text))) return 'camp';
    if (/\[leave\]/.test(text) || (text.match(/\[[^\]\n]{2,30}\]/g)||[]).length>=2) return 'event';
    const cards=rows.flat().filter(c=>c.score>=.86 || c.votes.length>1);
    if (cards.filter(c=>findPrice(c,passes)!=null).length>=2) return 'shop';
    if (passes.some(p=>getHud(p).hp!=null) && passes.filter(p=>energy(p)!=null).length>=2) return 'combat';
    if (cards.length>=2 && cards.every(c=>c.y>.70)) return 'combat';
    if (cards.length>=5 && (rows.filter(row=>row.length>=2).length>=2 ||
        new Set(cards.map(c=>c.title)).size<cards.length)) return 'deck';
    if (cards.length>=2 && rows.some(row=>row.length>=2 && row[0].y<.7)) return 'reward';
    return 'unknown';
  }

  // Only the energy orb uses this left-hand location and a small denominator.
  // Bonus energy can legitimately exceed the nominal turn maximum.
  function energy(pass) {
    const region=pass.words.filter(w=>center(w)/pass.width>.04 && center(w)/pass.width<.14 &&
      middle(w)/pass.height>.73 && middle(w)/pass.height<.90);
    for (const line of linesOf(region)) {
      const pair=line.map(w=>w.text).join('').match(/^(\d{1,2})\/([1-9])$/);
      if (pair) return +pair[1];
    }
  }

  function analyze(passes, run, pack, mode='reward', lookup=indexCards(run,pack,mode)) {
    const raw = [...new Set(passes.flatMap(pass => linesOf(pass.words).map(line => line.map(w=>w.text).join(' '))))].join('\n');
    // A threshold that preserves white floor digits can erase the red HP text.
    const foundHP = passes.some(p=>getHud(p).hp!=null);
    const hud = passes.map(p=>getHud(p,foundHP));
    const changes = {};
    for (const field of ['hp','maxHp','gold','floor']) {
      const value = valueByVotes(hud.map(h => h[field]));
      if (value != null) changes[field] = value;
    }
    const deckCount=valueByVotes(hud.map(h=>h.deckSize));
    if(deckCount!=null&&hud.filter(h=>h.deckSize===deckCount).length>=2)changes.deckSize=deckCount;
    if (changes.hp > changes.maxHp) {delete changes.hp; delete changes.maxHp;}
    const hits = passes.flatMap((p,i)=>readCandidates(p,lookup,mode,i)).sort((a,b)=>b.score-a.score);
    const spots = [];
    for (const hit of hits) {
      const existing = spots.find(s => Math.abs(s.x-hit.x) < .054 && Math.abs(s.y-hit.y) < .78 * Math.max(s.h,hit.h));
      if (!existing) spots.push({...hit,votes:[hit]});
      else if (existing.title === hit.title) {
        existing.votes.push(hit);
        existing.upgraded ||= hit.upgraded;
      }
    }
    const rows = [];
    for (const hit of spots.sort((a,b)=>a.y-b.y)) {
      let row = rows.find(row=>Math.abs(row[0].y-hit.y) < Math.max(.015, .92*hit.h));
      if (!row) rows.push(row=[]);
      row.push(hit);
    }
    const auto=mode==='auto';
    if (auto) mode=scene(raw,rows,passes);
    const rowConfidence = row => row.reduce((n,h) => n + h.score + Math.min(h.votes.length-1,2)*.08,0);
    const best = rows.slice().sort((a,b)=>rowConfidence(b)-rowConfidence(a))[0] || [];
    const selected = [];
    for (const row of rows) {
      if (mode === 'reward' && best.length > 1 && row !== best && Math.abs(row[0].y-best[0].y) > .075) continue;
      for (const h of row.sort((a,b)=>a.x-b.x)) {
        if (mode==='combat' && h.y<.65) continue;
        if (mode==='reward' && (h.y>.75 || (h.y<.08 && h.x>.9))) continue;
        if (h.score < .86 && h.votes.length < 2 && row.length < 2) continue;
        if (mode === 'reward' && selected.some(s=>s.title===h.title)) continue;
        selected.push(h);
      }
    }
    if (mode==='combat') {
      selected.sort((a,b)=>a.x-b.x);
      const current=valueByVotes(passes.map(energy));
      if (current!=null) changes.energy=current;
    }
    const label = s => s.title+(s.upgraded ? '+' : '');
    const prices = selected.map(h => mode === 'shop' ? findPrice(h,passes) : null);
    return {cards:selected.map(label), prices, changes,raw, ...(auto?{detected:mode}:{}),
      uncertain:selected.filter(h=>h.score<1).map(label)};
  }

  function makeCanvas(width,height) {
    const el = document.createElement('canvas');
    el.width = width;
    el.height = height;
    return el.getContext('2d', {alpha:false, willReadFrequently:true});
  }

  // Source pixels are kept only during this call. No screenshots are persisted.
  function enhance(src, dest, pass) {
    const {width,height,data} = src;
    const out = dest.createImageData(width,height);
    const gray = new Uint8Array(width*height);
    for (let a=0,i=0;a<data.length;a+=4,i++)
      gray[i] = (data[a] + data[a+1] + data[a+2])/3;
    const offsets = [1,width,width+1,width-1];
    const radius = clamp(Math.round(width/(pass===4 ? 360 : 480)),3,7);
    for (let i=0,a=0;i<gray.length;i++,a+=4) {
      const lum = gray[i];
      let value = 255-lum;
      if (pass===1 || pass===4) {
        // White and green letters have a dark outline on both sides of each stroke.
        // Ignore flat parts of the ribbon even when they are just as bright.
        value = 255;
        if (lum > 105) {
          let contrast = 0;
          for (const step of offsets) {
            let left = lum, right = lum;
            for (let k=1;k<=radius;k++) {
              left = Math.min(left,gray[i-step*k]??lum);
              right = Math.min(right,gray[i+step*k]??lum);
            }
            contrast = Math.max(contrast,lum-Math.max(left,right));
          }
          value = 128+((pass===4 ? 55 : 76)-contrast)*3;
        }
      } else if (pass===2) value = 128 + (128-lum)*2;
      else if (pass===3) {
        const light = Math.min(data[a],data[a+1],data[a+2]+45);
        const green = data[a+1]>data[a]+30 && data[a+1]>data[a+2]+53 && data[a]>72 ? data[a+1] : 0;
        value = 128 + (200-Math.max(light,green))*6;
      }
      out.data[a] = out.data[a+1] = out.data[a+2] = value;
      out.data[a+3] = 255;
    }
    dest.putImageData(out,0,0);
  }

  function greenLetters(image,b) {
    const x1=Math.max(0,Math.floor(b.x)), y1=Math.max(0,Math.floor(b.y));
    const x2=Math.min(image.width,Math.ceil(b.x+b.w)), y2=Math.min(image.height,Math.ceil(b.y+b.h));
    let green=0,white=0;
    const d=image.data;
    for (let y=y1;y<y2;y++) for(let x=x1;x<x2;x++) {
      const i=(y*image.width+x)*4, r=d[i],g=d[i+1],blue=d[i+2];
      if(g>150 && g>r+38 && g>blue+54 && r>62) green++;
      if(g>183 && blue>166 && r>177) white++;
    }
    return green > (x2-x1)*(y2-y1)*.045 && green>white*1.3;
  }

  async function recognize(ctx) {
    const png = await new Promise(resolve=>ctx.canvas.toBlob(resolve,'image/png'));
    if (!png || png.size > 15*1024*1024) throw new Error('Try a smaller crop of the screenshot.');
    const response = await fetch('ocr',{method:'POST',body:png});
    const json = await response.json();
    if (!response.ok || !Array.isArray(json.words)) throw new Error(json.error || 'Windows could not read this image.');
    return {words:json.words.filter(w=>w.text && w.h>0 && w.w>0),width:ctx.canvas.width,height:ctx.canvas.height};
  }

  async function read(blob,run,pack,mode='reward',onProgress) {
    const tell = message => {if(typeof onProgress === 'function') onProgress(message);};
    if (!blob || !/^image\/(png|jpeg|webp|bmp)$/i.test(blob.type))
      throw new Error('Paste a PNG, JPEG, WebP or BMP screenshot.');
    if (blob.size>35*1024*1024) throw new Error('Crop the screenshot to less than 35 MB.');
    tell('Preparing the screenshot…');
    const image=await createImageBitmap(blob);
    const scale=Math.min(3.3,2500/image.width,2650/image.height,Math.sqrt(4600000/(image.width*image.height)));
    const width=Math.round(image.width*scale), height=Math.round(image.height*scale);
    const ctx=makeCanvas(width,height);
    try {
      ctx.imageSmoothingQuality='high';
      ctx.drawImage(image,0,0,width,height);
    } finally { image.close(); }
    const original=ctx.getImageData(0,0,width,height);
    const passes=[], lookup=indexCards(run,pack,mode);
    let result;
    const count=mode==='shop' || mode==='auto' ? 5 : 4;
    for(let i=0;i<count;i++) {
      tell(['Reading card names…','Checking outlined letters…','Checking low contrast text…','Matching names to this patch…','Checking small price tags…'][i]);
      enhance(original,ctx,i);
      const pass=await recognize(ctx);
      pass.isGreen=b=>greenLetters(original,b);
      passes.push(pass);
      if (i===count-1 || mode==='reward' && i>=1) {
        result=analyze(passes,run,pack,mode,lookup);
        if (result.cards.length>=3 && !result.uncertain.length &&
            (result.changes.hp==null || result.changes.floor!=null)) break;
      }
    }
    return result;
  }

  const classify=(passes,run,pack)=>analyze(passes,run,pack,'auto').detected;
  const api={read,analyze,classify};
  if (typeof module!=='undefined' && module.exports) module.exports=api;
  else root.Vision=api;
})(globalThis);
