/* Project Appleseed. Recognizes only the top HUD of a user-selected image.
   No network, clipboard, persistent storage, or screen capture APIs.
   Each reference describes aggregate color and shape statistics, not artwork. */
(function(root) {
  'use strict';

  // Approximate descriptors from the public Wanwiki item indexes and
  // published compendium/HUD screenshots. Compare against the active pack
  // below, so removed entries cannot leak into a recommendation.
  const reference = {
    "relic": {
      "Akabeko": "9e0500000000000000000044010511b35b665f9181392a7b6b",
      "Amethyst Aubergine": "4213000000000000005d3a0c0303008850796184792e2d7981",
      "Anchor": "0001020000001299020000001e2d046982923f7a8835386c51",
      "Bag of Marbles": "0154090705000000000000002c5712aaa08949898135247394",
      "Bag of Preparation": "02c21e000000000000000000100a03ae90697a70853531816f",
      "Black Blood": "00000000000000002cc80000070300643c9c3a80862c377d70",
      "Blood Vial": "794d020000000000000000000c1813af655255798d35386268",
      "Bone Flute": "6e8900000000000000000003020300bd7c5f657d853a35a46d",
      "Book of Five Rings": "b63e01000000000000000006000103c658487e807f2f348d70",
      "Booming Conch": "52a900000000000000000000030100a16545417874252d77a8",
      "Bound Phylactery": "590d06010000000000000054020c30cd838e8c878832378f66",
      "Bowler Hat": "0000be2c00000000000000000b0a00979e53538f7a32298586",
      "Bronze Scales": "0ed21a000000000000000000010302b28451767a87362a7a78",
      "Burning Blood": "a45602000000000000000003000000a7422767849527368185",
      "Candelabra": "000005130300000000000000904e069097872d84693b3b7c4c",
      "Centennial Puzzle": "00000000001b970b00000000070e2e87c4c0677b772e2d7d85",
      "Cracked Core": "000000000021da010000000000010142c1b8957c7736337f5e",
      "Data Disk": "000c3800000000000002300155161aa6958d62827837337860",
      "Divine Destiny": "0100000000039d39000000001d060145b9c9547f78262d7fa3",
      "Divine Right": "25b9030000000000000000001e0000bd7946527a6b26308098",
      "Eternal Feather": "000000000000569400000000050d026c9db3578b7434306386",
      "Exercise Mat": "1fcf00000000000000000000070702cd854d657b782c318d87",
      "Fencing Manual": "0034100000000a79020000000d0f197c8382847d732d3c8765",
      "Festive Popper": "4d5b15000001010200000009011d15c58f71767f803130717a",
      "Gorget": "00191b0100010101000000004081069c9e8f65758a34287883",
      "Gremlin Horn": "008379000000000000000000010101d5b043519e7939357e4c",
      "Happy Flower": "15992e0209010000000000000a0a02ae916351807b20407c62",
      "Horn Cleat": "000000000000538b000000000b1403688fa134827e381c759d",
      "Infused Core": "002693000000000000000000080f2fd0c6739b7c7b36347f5c",
      "Joss Paper": "8d630e000000000000000001000000d067468c827f382e8066",
      "Juzu Bracelet": "0006050000016f540000000005111980b1bc6c7f753b357f4b",
      "Kusarigama": "00000000000000000000000040714daab1b12e917c3a3c6d2f",
      "Lantern": "000000446e0000000000000036090e85b4791483a11a2d82c1",
      "Lasting Candy": "0a350c0000152411000000000d104cb3bb9ea2808235397659",
      "Letter Opener": "00475e000000000914000000100c1fc6b680387f9633389b7c",
      "Lucky Fysh": "1b3e200f0901000000000000070b5bcfbb94967f86323b7c54",
      "Meal Ticket": "0000000000095f1c000000000e274692bebf5e7c7f30287492",
      "Mercury Hourglass": "0004050000000729020000003a5830909ea432779020397087",
      "Miniature Cannon": "26a303000000000000000000270c00896e5a20a6993534907b",
      "Nunchaku": "b01e00000000000000000015081102aa535234877833346e76",
      "Oddly Smooth Stone": "0000000000020a0000000000276962a6b8b86f7c7d3529747d",
      "Orichalcum": "00000090580000000000000004080a89bc7163728831306d7b",
      "Ornamental Fan": "010000000000000005bb3606000101995ec06879733629737a",
      "Pantograph": "0108236602000000000000000c1f40b0c18f37957b3c27907b",
      "Paper Phrog": "1d1911902200000000000001000104a2bf6f747674382b7b6d",
      "Parrying Shield": "000000000000000000000000ea1500797d7f30915d353a813d",
      "Pear": "0023c502000000000000000002070ce0d987647c9c28367a82",
      "Pen Nib": "00718c000000000000000000000101c4a949458b823131628f",
      "Pendulum": "00002c0f00000206000000006552058e95844280a236477e34",
      "Permafrost": "0000000000010f03000000000d23bdcbe0e174828631308078",
      "Petrified Toad": "000043290000000000000000197902a2a9846e7485332d767f",
      "Planisphere": "002f140000000039520000001c0d076d70852e809026297fb0",
      "Potion Belt": "008571000000000000000000080100bd9b3e6180a73d38823f",
      "Red Mask": "eb0300000000000000000010000000bd5255587f892c307e7c",
      "Red Skull": "e31900000000000000000003000000ad322c958076353c7d49",
      "Regal Pillow": "df0600000000000000000012020403a53e40658077312c8087",
      "Reptile Trinket": "0000000009ee070000000000010000308f5f44808c26387e89",
      "Ring of the Drake": "00a60a0000000000000000001a35009c866e6c7e733138765d",
      "Ring of the Snake": "00000386290d010000000000080f29a8d0919480813e3b8030",
      "Ripple Basin": "01150401045e620000000000100e036bab974f8284321e80a0",
      "Snecko Skull": "00001684020000000000000004134ba7be858b807d39326d61",
      "Song Bow": "145b5a06000000000000000015110ab1965d61817a3c407d3b",
      "Sparkling Rouge": "3daf0e000000000000000005000000b670475a87873335a27c",
      "Stone Cracker": "4a6b00000000000000000000430600a26d563c846328397e6b",
      "Storyteller": "007d250000000000000000000e153acdb7949086822f3b7965",
      "Strawberry": "d41a08060000000000000002010000ac453c6f6c9832367867",
      "Strike Dummy": "02da1b0000000000000000000305008b6c466080882c3e7a64",
      "Tingsha": "002f7c530100000000000000000000aaad526f7589383c944a",
      "Tiny Mailbox": "cb3300000000000000000000000000a23b2f9484893633815c",
      "Tuning Fork": "000000000000000000000000473b7db0bcba2d7877312e9d9d",
      "Vajra": "00576d0000000000000000000a1021bcae7a3680813433617b",
      "Vambrace": "00000000000037b100000000090e01668aa1597d8331359e7f",
      "Venerable Tea Set": "00000000073b010000000000447404849f904b89872e307691",
      "War Paint": "0cbb04000000000401000000131902ae8a695c819236257f81",
      "Whetstone": "4d0900000000004a1901000814240685738540727c3327708b"
    },
    "potion": {
      "Ambergris": "013e3a0000000000000000000e3544c7ba938d818a37387462",
      "Ashwater": "22230200000019370100000212470c909295997b7a35386e5d",
      "Attack Potion": "693a00000000000000000007182815b97a6d77817e2e357574",
      "Beetle Juice": "000000006b5c00000000000006102288ca9879857e323a7158",
      "Blessing of the Forge": "a51f00000000000000000005091e0ebe625e7c868235378062",
      "Block Potion": "041100000000269300000000101f0375a3c278758f37377259",
      "Blood Potion": "7f6203000000000000000005040d05a86c608c748a373a695f",
      "Bone Brew": "00121f000000022a041a0700123a30a4a2b15f8188353b6965",
      "Bottled Potential": "010400000003c30c000000000c0e0e79cccd68738c32306e81",
      "Bottled Song": "0406180801031f03000000111d3947b1bdb16d867f39356e63",
      "Clarity Extract": "00000000000000003d831b00060f0fa078db9c7e7835357f5c",
      "Colorless Potion": "000000000001080100000000715e2793a0a05a897c313a7454",
      "Cosmic Concoction": "001712020000024b040000001f362d929da05a7989343d6566",
      "Crystalline Euphoria": "0000000000000102000000001f5488c3c4c686858a36377263",
      "Cunning Potion": "0000000000000a0e0000000032991b9aa8ad6c7a8d32376e78",
      "Cure All": "002c0600000d274700000000162c1095b0af8a7f8c3a378157",
      "Dexterity Potion": "071f00096d1b010000000000211f077ba7754164a731406859",
      "Distilled Chaos": "0200000000131600000000203a5b1e9f989cad80843a3f8146",
      "Droplet of Precognition": "002a3309061e3a01000000001f1a00828e6526758c34336c7a",
      "Duplicator": "0000060200000572030000002c440d7b97ab3a7f78323c6161",
      "Energy Potion": "05904100000000000000000009140bc8a86961887d30376683",
      "Entropic Brew": "1a86100f0701020d07000000150b019985597a7c8333367461",
      "Essence of Darkness": "000a1b210d00000000023703092d3aaea49c857e8c36328267",
      "Explosive Ampoule": "593300000000000000000003193b1bc1857840689836395972",
      "Fairy in a Bottle": "0120430f00000000000000001f3538b7b38a4a8a733a3d714d",
      "Fire Potion": "a73f00000000000000000002050e05cb685795748a37367959",
      "Flex Potion": "003352000000000000000000162f34cec29477807435358070",
      "Focus Potion": "005a430000012113000000001119029fa37e77818430308074",
      "Fortifier": "0000000000003a6200000000282a117694a16a7d9d303c806c",
      "Foul Potion": "0c030000000003200f0f10130a6023aa99b6747a8a33306f73",
      "Fruit Juice": "000a164857050000000000000c230c8fbb796777833232687e",
      "Fysh Oil": "000000000000953800000000131c0368a6af7a809735337669",
      "Gambler's Brew": "0204000000000104000000004e6e38a0a8ab73837d33317d74",
      "Ghost in a Jar": "0000000001050000000000001f7e5dafbeb6737d7c37386d4f",
      "Gigantification Potion": "c905000000000000000000080b1a05c45e5e61728f30317686",
      "Glowwater Potion": "0000000b1c304400000000001d291d86b9a261708833337368",
      "Heart of Iron": "000000000000023f02000000336c1e8fa3b49981803d3b7a47",
      "King's Courage": "099e1b0000000a06000000000a140dcfa36a8281893336786a",
      "Liquid Bronze": "19a6020000000000000000000e2011bb8d6a6b828032317a70",
      "Liquid Memories": "06380d000000000000002d2a182a1aa07b81487c853a36635e",
      "Lucky Tonic": "010a034d820000000000000006150870ae5f89827d33357969",
      "Mazaleth's Gift": "000101000002104601000000213e4593afbb5978862c316e95",
      "Orobic Acid": "080c00000000000000000303348b25ac9da03b808739355782",
      "Poison Potion": "000003231a010702000000003b5a2096b2967189843739666a",
      "Pot of Ghouls": "1c0a020001030050180101090f351b9593a3b17f7e373a7f51",
      "Potion of Binding": "031f02000000000000000000265065c0b2a66b7c85322f767b",
      "Potion of Capacity": "000d040000005c36000000000e37188abfc7887e8337376766",
      "Potion of Doom": "0000000000000000235f08000b2545b49bd6807b8835366d6e",
      "Potion-Shaped Rock": "000000000000000100000000847a008b9296777a8032327674",
      "Powdered Demise": "2b5f00000000000200000000412d05987f7156758634366182",
      "Power Potion": "0000000000005e6b000000000e1a0e6ba8be7e807e2e357570",
      "Precision Potion": "068b04000000000000000000102337dcb18864937a362e7686",
      "Radiant Tincture": "00191c02012f1b0e0900000012470d99b09878808936386673",
      "Regen Potion": "00081c1b00000000000000001f6f31acb08e697570353b7356",
      "Shackling Potion": "00020000000014ab030000001e19036389a9667b832f2e748a",
      "Ship in a Bottle": "0121020000002846000000001f321c8da7af6a7a8835357267",
      "Skill Potion": "0000002a651400000000000019281a7dad7a7e827e2e357571",
      "Snecko Oil": "020700782f00000000000000112c128fb47675758e323a8860",
      "Soldier's Stew": "31a42a000000000000000000000000aa7a4bb580903c3c844f",
      "Speed Potion": "0000000000009a2b00000000151f0462acb4516c8f302f6b89",
      "Stable Serum": "0532173516000000000000000f4e099fa478667f7b2f39637b",
      "Star Potion": "0205000000004992000000000a0a0962a8ca6381873230708b",
      "Strength Potion": "a43900000000000000000003090e09c15f56777d7f3232716e",
      "Swift Potion": "0001000000407f0000000000151d0c5db4a47b757933337772",
      "Touch of Insanity": "165d00000000000006670d050e00007b5166357b793839546c",
      "Vulnerable Potion": "670000000000000502000064081411cb4f708c738b3737795d",
      "Weak Potion": "0f0901315c0200000000000022290e8eb57f64738d3a39654d"
    }
  };
  const signatureFormat = /^[0-9a-f]{50}$/;
  const encode = values => values.map(v => Math.max(0,Math.min(255,Math.round(v*255)))
    .toString(16).padStart(2,'0')).join('');
  const decode = s => s.match(/../g).map(v=>parseInt(v,16)/255);

  // Summarize bright foreground pixels. No pixel grid is retained.
  // Features are a soft hue histogram, neutral shades, mean RGB, coverage,
  // centroid, x/y spread, diagonal tilt and inner/outer weight.
  function describe(image,cx,cy,size) {
    const {width,data}=image;
    const bins=Array(15).fill(0);
    let nr=0,ng=0,nb=0,mass=0,total=0,sx=0,sy=0,sxx=0,syy=0,sxy=0,inside=0;
    let highlights=0,dark=0;
    for (let y=Math.round(cy-size/2);y<cy+size/2-.5;y++) {
      for (let x=Math.round(cx-size/2);x<cx+size/2-.5;x++) {
        const X=(x+.5-cx)/size,Y=(y+.5-cy)/size;
        if (X*X+Y*Y>.282) continue;
        const i=4*(y*width+x);
        const r=data[i], g=data[i+1], b=data[i+2];
        const v=Math.max(r,g,b), c=v-Math.min(r,g,b);
        total++;
        if (v<108) dark++;
        if (v>148) highlights++;
        if (v<92) continue;
        const w=Math.min(1,(v-92)/52);
        const saturation=Math.max(0,Math.min(1,(c/v-.11)*3.8));
        const h=!c ? 0 : (12+2*(v===r?(g-b)/c:v===g?2+(b-r)/c:4+(r-g)/c))%12;
        const k=Math.floor(h);
        bins[k]+=saturation*w*(1-(h-k));
        bins[(k+1)%12]+=saturation*w*(h-k);
        bins[v<153?12:v<202?13:14]+=(1-saturation)*w;
        mass+=w; nr+=r*w; ng+=g*w; nb+=b*w;
        sx+=X*w; sy+=Y*w; sxx+=X*X*w; syy+=Y*Y*w; sxy+=X*Y*w;
        if (X*X+Y*Y<.06) inside+=w;
      }
    }
    if (!mass || highlights<.015*total || dark<.068*total || mass<.048*total) return null;
    return encode([...bins.map(v=>v/mass),nr/(mass*255),ng/(mass*255),nb/(mass*255),
      mass/total,.5+sx/mass,.5+sy/mass,Math.sqrt(sxx/mass),Math.sqrt(syy/mass),
      .5+4*sxy/mass,inside/mass]);
  }

  function distance(a,b) {
    let sum=0;
    for(let i=0;i<a.length;i++) {
      const weight=i<15 ? .17 : i<18 ? .32 : i===18 ? .32 : i===24 ? .29 : .55;
      sum+=weight*Math.abs(a[i]-b[i]);
    }
    return sum;
  }

  function isSlot(entry) {
    return !!entry && (entry.kind==='relic'||entry.kind==='potion') &&
      typeof entry.signature==='string' && signatureFormat.test(entry.signature);
  }
  function valid(entry) {
    return isSlot(entry) && typeof entry.name==='string' && !!entry.name && entry.name.length<=90;
  }
  function entries(memory) {
    return memory?.version===1 && Array.isArray(memory.entries) ?
      memory.entries.slice(-500).filter(valid).map(({kind,name,signature})=>({kind,name,signature})) : [];
  }

  // Called only after a user explicitly confirms or corrects the label.
  function learn(memory,slot,name) {
    const entry={kind:slot?.kind,name:typeof name==='string'?name.trim():'',signature:slot?.signature};
    const prior=entries(memory);
    if (!valid(entry)) return {version:1,entries:prior};
    return {version:1,entries:prior.filter(e=>e.kind!==entry.kind || e.signature!==entry.signature)
      .concat(entry).slice(-500)};
  }

  function catalogue(pack,memory,kind) {
    const allowed=new Set((kind==='relic'?pack.relics:pack.potions)||[]);
    const values=new Map(Object.entries(reference[kind]).map(([name,s])=>[s,name]));
    for (const entry of entries(memory)) if (entry.kind===kind && allowed.has(entry.name))
      values.set(entry.signature,entry.name);
    return [...values.entries()].filter(([,name])=>allowed.has(name))
      .map(([signature,name])=>({name,values:decode(signature)}));
  }

  function match(signature,library,tolerance) {
    const source=decode(signature);
    const scores=library.map(v=>({name:v.name,d:distance(source,v.values)})).sort((a,b)=>a.d-b.d);
    const best=scores[0];
    if (!best) return {name:'',confidence:0};
    if (best.d===0) return {name:best.name,confidence:1};
    const margin=(scores.find(v=>v.name!==best.name)?.d??2)-best.d;
    const confidence=Math.max(0,1-best.d*tolerance-Math.max(0,.06-margin)*2.5);
    return {name:confidence>=.84?best.name:'',confidence};
  }

  // Can also re-check a previously measured slot after a manual correction.
  function identify({kind,index,signature},pack,memory={},library) {
    if (!isSlot({kind,signature})) return {name:'',confidence:0};
    // Require a closer match in the main relic row, where variable
    // backgrounds can distort a silhouette more than in the potion tray.
    return match(signature,library||catalogue(pack,memory,kind),kind==='relic' && index>0 ? .92 : .8);
  }

  // Verify both the health heart and gold coin before interpreting the image.
  // Reject close-ups and other screens instead of treating a random row as items.
  function findScale(image) {
    const {data,width,height}=image;
    if (width<480 || height<160) return 0;
    const colors=(scale,cx,predicate)=>{
      let count=0,all=0;
      for (let y=Math.round(18*scale);y<37*scale;y++)
        for (let x=Math.round((cx-11)*scale);x<(cx+11)*scale;x++) {
          const i=4*(y*width+x);
          if (predicate(data[i],data[i+1],data[i+2])) count++;
          all++;
        }
      return count/all;
    };
    const scales=[height/756,width/1344];
    if (Math.abs(scales[0]-scales[1])<.025*scales[0]) scales.reverse();
    for (const scale of scales) {
      if (scale<.33 || 600*scale>width || 110*scale>height) continue;
      const heart=colors(scale,102,(r,g,b)=>r>125 && r>g*1.5 && r>b*1.4);
      const coin=colors(scale,245,(r,g,b)=>r>128 && g>88 && r>b*1.7 && g>b*1.2);
      if (heart>.46 && coin>.35) return scale;
    }
    return 0;
  }

  // Count the dark recesses only. The next bright icon after the potion
  // tray is a map indicator. A wider belt can accommodate extra potions.
  function inTray({width,data},cx,scale) {
    let dark=0;
    for (const dx of [-16,-10,0,10,16]) for (const y of [9,45]) {
      const offset=4*(Math.round(y*scale)*width+Math.round(cx+scale*dx));
      if (data[offset+2]<61) dark++;
    }
    return dark>=5;
  }

  function analyze(image,run,pack,memory={}) {
    const result={relics:[],potions:[],slots:[]};
    const scale=findScale(image);
    if (!scale) return result;
    const {width,height}=image;
    for (const kind of ['relic','potion']) {
      const relic=kind==='relic';
      const library=catalogue(pack,memory,kind);
      const size=(relic?43:39)*scale;
      const cy=(relic?81:27.5)*scale;
      for(let index=0;index<(relic?28:5);index++) {
        const cx=(relic?32.2+47.6*index:373.1+43.4*index)*scale;
        if (cx+size/2>width || cy+size/2>height) break;
        if (!relic && index>=2 && !inTray(image,cx,scale)) break;
        const signature=describe(image,cx,cy,size);
        if (!signature) {
          if (relic) break;
          continue;
        }
        const {name,confidence}=identify({kind,index,signature},pack,memory,library);
        const x=(cx-size/2)/width,y=(cy-size/2)/height,w=size/width,h=size/height;
        result.slots.push({kind,index,name,signature,confidence,x,y,w,h});
        if (!name || confidence<.9) continue;
        if (relic) {
          if (!result.relics.includes(name)) result.relics.push(name);
          if (index===0) {
            const character=Object.keys(pack.characters||{}).find(c=>pack.characters[c].relic===name);
            if (character) result.character=character;
          }
        } else result.potions.push(name);
      }
    }
    return result;
  }

  async function read(blob,run,pack,memory={}) {
    if (!blob || !/^image\/(png|jpeg|webp|bmp)$/i.test(blob.type) || blob.size>35*1024*1024)
      throw new Error('Choose a screenshot under 35 MB.');
    const image=await createImageBitmap(blob);
    try {
      const scale=Math.min(1,2560/image.width,1600/image.height);
      const width=Math.max(1,Math.round(image.width*scale)), height=Math.max(1,Math.round(image.height*scale));
      const canvas=document.createElement('canvas');
      canvas.width=width;
      canvas.height=Math.min(height,Math.ceil(110*Math.max(width/1344,height/756)));
      const ctx=canvas.getContext('2d',{alpha:false});
      ctx.imageSmoothingQuality='high';
      ctx.drawImage(image,0,0,width,height);
      const {data}=ctx.getImageData(0,0,width,canvas.height);
      return analyze({width,height,data},run,pack,memory);
    } finally { image.close(); }
  }

  const api={read,analyze,identify,learn};
  if (typeof module!=='undefined' && module.exports) module.exports=api;
  else root.Icons=api;
})(globalThis);
