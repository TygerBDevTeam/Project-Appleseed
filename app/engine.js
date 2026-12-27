/* Project Appleseed • standalone strategy engine. No I/O or game state access.
 * Scores express relative utility here, never a probability of victory.
 * UMD-style wrapper keeps the exact same algorithm available to Node tests.
 */
(function(root, make) {
  'use strict';
  const api = Object.freeze(make());
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Engine = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function() {
  'use strict';
  const clamp = (n, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, n));
  const clean = s => String(s ?? '').replace(/\s*\++\s*$/, '').trim();
  const norm = s => clean(s).normalize('NFKD').toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  const up = s => /\+\s*$/.test(s);
  const count = (list, fn) => list.filter(fn).length;
  const has = (card, ...tags) => tags.some(t => card?.tags?.includes(t));
  const inGroup = (name, list) => list.split('|').includes(name);
  const attack = c => c?.type === 'attack';
  const slash = c => Number(c?.damage) || 0;
  const shield = c => Number(c?.block) || 0;
  const cost = c => Number.parseInt(c?.cost, 10) || 0;
  const stars = c => Number(String(c?.cost).split('★')[1]) || 0;
  const roleNames = ['early damage', 'defense', 'multi-enemy damage', 'card draw', 'scaling', 'energy'];
  const hints = ['one efficient attack', 'reliable block or Weak', 'an answer to groups', 'a way to find key cards', 'scaling for long fights', 'extra energy or cheaper plays'];
  const sorted = rows => rows.sort((a,b) => b.score - a.score);
  const result = (name, score, reason) => ({name, score: clamp(Math.round(score), 0, 100), reason});
  const labels = new WeakMap();
  function catalog(pack) {
    if (!labels.has(pack)) {
      const index = new Map();
      for (const c of pack.cards) index.set(norm(c.name), c);
      labels.set(pack, index);
    }
    return labels.get(pack);
  }
  const lookup = (pack, name) => catalog(pack).get(norm(name));
  function canonical(pack, name) {
    const c = lookup(pack, name);
    return c ? c.name + (up(name) ? '+' : '') : String(name).trim();
  }

  // Supervised k-nearest-neighbor policy. Each row is an authored example
  // of a run situation, paired with relative values for six capabilities.
  // These are strategy judgments, not player data or fabricated win rates.
  // Features: progress, HP pressure, immediate hard encounter, boss,
  // then deficits for damage, mitigation, area, draw, scaling and energy.
  // Targets: marginal value of those same six capabilities in this position.
  const training = [
    [[0,0,0,0, 1,.5,1,.5,1,0],  [21,10,10,7,7,4]],   // first reward
    [[0,0,1,0, 1,.5,1,.5,1,0],  [25,12,9,5,4,3]],    // racing a first elite
    [[0,1,1,0, 1,1,1,.5,1,0],   [19,23,10,5,2,3]],
    [[0,1,0,0, .5,1,1,.5,1,0],  [10,25,11,6,3,3]],
    [[0,0,0,0, 0,1,1,1,1,0],    [4,20,12,12,9,4]],
    [[0,0,0,0, 1,0,0,1,1,1],    [18,4,2,9,9,16]],
    [[.2,0,1,1, 0,.5,1,1,1,0],  [6,12,3,13,23,5]],   // no boss plan
    [[.2,1,1,1, 0,1,1,0,0,1],   [4,25,2,3,4,17]],
    [[.2,0,1,1, 1,0,1,0,0,0],   [22,4,3,4,4,4]],
    [[.4,0,0,0, .5,.5,1,.5,1,0],[10,14,18,10,15,5]], // entering Act 2
    [[.4,1,1,0, .5,1,1,1,0,0],  [9,23,17,10,3,5]],
    [[.4,0,1,0, 1,0,0,1,0,0],   [21,5,2,14,3,5]],
    [[.5,0,0,0, 0,0,0,1,0,1],   [3,5,2,17,5,21]],
    [[.5,0,0,0, 0,0,0,1,1,0],   [4,5,2,18,19,5]],
    [[.5,0,0,0, 0,0,0,0,0,0],   [4,6,2,6,6,5]],
    [[.5,0,0,0, 0,0,1,0,0,0],   [4,6,18,5,6,5]],
    [[.5,1,0,0, 0,1,0,0,1,0],   [4,25,2,6,9,5]],
    [[.6,0,1,1, 0,.5,0,0,1,.5], [5,12,2,6,25,10]],
    [[1,0,0,0, 0,0,0,0,0,0],    [2,4,2,8,5,5]],     // finished core
    [[1,0,0,0, 0,0,0,1,0,0],    [3,5,2,24,5,4]],
    [[1,0,0,0, 0,0,0,0,1,0],    [3,4,2,9,25,4]],
    [[1,0,1,1, 0,1,0,0,0,0],    [3,26,1,5,4,3]],
    [[1,0,1,1, 0,.5,1,1,1,0],   [4,12,2,17,23,4]],
    [[1,1,1,1, 0,1,1,1,0,0],    [4,24,2,16,4,4]],
    [[1,0,1,1, 0,0,0,0,0,1],    [2,4,1,6,5,24]],
    [[1,1,1,0, .5,1,1,0,0,1],   [10,21,14,4,4,17]],
    [[1,0,0,0, 1,0,0,0,1,0],    [20,4,2,8,19,4]]
  ];
  function priorities(x) {
    const near = training.map(([sample,y]) => ({
      y, weight: 1 / Math.pow(.24 + sample.reduce((d,a,i) => d + (a-x[i])**2,0), 2)
    })).sort((a,b) => b.weight - a.weight).slice(0,5);
    const sum = near.reduce((n,e) => n + e.weight,0);
    return roleNames.map((_,i) => near.reduce((n,e) => n + e.y[i]*e.weight, 0)/sum);
  }

  // Role estimates reflect how reliably a card can help immediately.
  function roles(c) {
    const n = c.name;
    // Only waive credit for the part that actually requires setup. A kill
    // trigger, for example, does not reduce Sunder's initial damage.
    const conditional = inGroup(n,"Barrage|Grand Finale|Body Slam|Pact's End|Nail|Finisher|Lunar Blast|Radiate|Knife Trap|Time's Up|Flak Cannon|Pull from Below|Helix Drill|Bubble Bubble|Optimism|Steady Cadence|Coda|Midnight|Banshee's Cry|Hailstorm|Mirage|Shroud|All Is Well|Spirit of Ash|Devour Life|Song Path|Lullaby|Feel No Pain|Rupture|Speedster");
    const hit = slash(c) * (c.hits || (has(c,'multi') ? 2 : 1));
    const immediate = attack(c) || (hit>0 && c.type!=='power') || inGroup(n,'Blade Dance|Blade of Ink|Fan of Knives|Deadly Poison|Scourge|Deathbringer|End of Days|Bouncing Flask|Hidden Daggers|Outbreak|Cloak and Dagger');
    const guard = !inGroup(n,'Hailstorm|Juggernaut') && (shield(c) || has(c,'block','frost','intangible','weak','summon','dexterity') || inGroup(n,'Buffer|Piercing Wail|Malaise|Dying Star|Enfeebling Touch|Shackles|Dark Shackles'));
    const draw=has(c,'draw') && !inGroup(n,'Bullet Time|Hellraiser|Kingly Kick|Kingly Punch|Speedster|Corrosive Wave');
    const energy=has(c,'energy','plasma') && !inGroup(n,"Coda|Midnight|Sunder|Pinpoint|Stomp|Cho Limbs|Blot out the Sky|White Noise|Abundance|Discovery|Infernal Blade|Expect a Fight");
    const scaling = has(c,'scaling','strength','focus','forge','dexterity') || c.type === 'power' || inGroup(n,'Rampage|Claw|Hang|Kingly Punch|Genetic Algorithm|The Scythe');
    return [
      immediate ? (conditional ? .5 : 1) * clamp(.55+hit/27, .75, 1.28) : 0,
      guard ? (conditional ? .58 : 1) * clamp(.65+shield(c)/24,.8,1.25) : 0,
      has(c,'aoe') && (immediate || has(c,'poison','doom') || c.type==='power') ? (conditional ? .55 : 1) : 0,
      draw ? (conditional ? .58 : 1) : inGroup(n,'Reave|Capture Spirit|Grave Warden|Severance|Dirge|Seance') ? .5 : 0,
      scaling ? (c.type==='power' ? 1 : .65) : 0,
      energy ? .95 : 0
    ];
  }

  function position(run,pack) {
    const deck = (run.deck || []).map(s=>lookup(pack,s)).filter(Boolean);
    const relics = new Set(run.relics || []);
    const hp = clamp(run.hp / Math.max(1,run.maxHp));
    const act = clamp(run.act || 1,1,3);
    const boss = run.next === 'Boss';
    const hard = boss || run.next==='Elite';
    const pressure = clamp((.69-hp)*2 + (hard ? .09 : 0) + (run.ascension>=9 ? .1 : 0));
    const totals = roleNames.map(() => 0);
    for (const card of deck) {
      if (card.rarity==='basic' || inGroup(card.name,'Strike|Defend')) continue;
      roles(card).forEach((x,i) => totals[i]+=x);
    }
    const curve = count(deck,c=>cost(c)>=2) - count(deck,c=>cost(c)===0 && !stars(c))*.4;
    if (relics.has('Bag of Preparation') || relics.has('Ring of the Snake')) totals[3]+=.6;
    if (relics.has('Anchor') || relics.has('Horn Cleat')) totals[1]+=.6;
    if (relics.has('Lantern') || relics.has('Happy Flower')) totals[5]+=.5;
    if (['Velvet Choker','Sozu',"Philosopher's Stone",'Ectoplasm'].some(x=>relics.has(x))) totals[5]+=1.6;
    const size = run.deck?.length || 0;
    const goals = [2.35+act*.5, 1.3+act*.95, 1.1, Math.max(1.7,size*.17), act===1 && !boss ? .95 : act, Math.max(0,(curve-1.7)*.6)];
    const deficits = totals.map((total,i) => goals[i] ? clamp(1-total/goals[i]) : 0);
    // Starter decks contain basic defense but still need efficient alternatives.
    if (act===1 && !boss && count(deck,c=>c.name==='Defend')>=4) deficits[1]*=.62;
    if (size<14) deficits[3]*=.6;
    const progress=clamp((act-1)/2 + (act===1 ? Math.min(.2,(run.floor||1)/70) : 0));
    const weights = priorities([progress, pressure,+hard,+boss,...deficits]);
    const skip = clamp(37+(act-1)*3.2+clamp((size-12)*.56,0,10)+count(deficits,v=>v<.2)*1.15-(hard && deficits[0]>.7 ? 2 : 0),35,62);
    return {run,pack,deck,relics,hp,act,boss,hard,pressure,totals,size,deficits,weights,skip};
  }

  function analyze(run,pack) {
    const p=position(run,pack);
    const order=p.weights.map((value,i)=>({value:value*(.1+p.deficits[i]), i})).sort((a,b)=>b.value-a.value);
    const strengths = roleNames.filter((_,i)=>p.totals[i]>=1 && p.deficits[i]<.26);
    const needs = order.filter(x=>p.deficits[x.i]>.28 && !(p.boss && x.i===2)).map(x=>hints[x.i]).slice(0,3);
    const risk = p.hp < .4 ? 'Health is tight. ' : p.hard ? 'A tough fight is next. ' : '';
    const missing = p.size-p.deck.length;
    return {strengths,needs,summary:risk+(needs.length ? 'Prioritize '+needs[0]+'.' : 'Your main roles are covered. Be selective and improve consistency.')+
      (missing ? ' '+missing+' unrecognized '+(missing===1?'card is':'cards are')+' excluded.' : '')};
  }


  // Direction matters. A card that needs Poison is not automatically a
  // Poison source. Count actual enablers and avoid circular synergies.
  const links = [
    // Payoffs, enablers, desired support count, benefit at target, setup penalty, reason
    ['Body Slam|Barricade|Unmovable|Juggernaut','Barricade|Unmovable|Impervious|Flame Barrier|Shrug It Off|Blood Wall|Second Wind|Feel No Pain|Expect a Fight|Rage|Crimson Mantle',2,18,14,'repeatable or large blocks'],
    ['Feel No Pain|Dark Embrace|Midnight|Ashen Strike|Evil Eye|Forgotten Ritual|Pact\'s End','Corruption|Fiend Fire|Burning Pact|True Grit|Havoc|Second Wind|Brand|Stoke|Thrash|Purity|Cinder|Tyranny',2,21,12,'Exhaust triggers'],
    ['Rupture|Inferno|Spite|Tear Asunder','Hemokinesis|Blood Wall|Crimson Mantle|Bloodletting|Brand|Breakthrough|Offering|Inferno',2,19,14,'self-damage'],
    ['Bully|Vicious|Cruelty|Molten Fist|Dominate|Colossus|Dismantle','Bash|Uppercut|Tremble|Thunderclap|Taunt|Shockwave|Putrefy|Exposure|Expose',2,12,6,'Vulnerable'],
    ['Sword Boomerang|Whirlwind|Twin Strike|Conflagration|Thrash','Inflame|Demon Form|Brand|Dominate|Rupture|Setup Strike|Fight Me!',1,12,0,'Strength'],
    ['Accuracy|Knife Trap|Phantom Blades|Finisher|Envenom','Blade Dance|Cloak and Dagger|Infinite Blades|Blade of Ink|Hidden Daggers|Up My Sleeve|Leading Strike|Storm of Steel|Fan of Knives|Blade Symphony',2,22,16,'Shiv production'],
    ['Accelerant|Bubble Bubble|Mirage','Bouncing Flask|Noxious Fumes|Deadly Poison|Poisoned Stab|Snakebite|Haze|Envenom|Outbreak|Corrosive Wave',2,22,16,'Poison'],
    ['Tactician|Reflex|Memento Mori|Flick-Flack|Untouchable|Ricochet|Abrasive','Survivor|Calculated Gamble|Tools of the Trade|Acrobatics|Dagger Throw|Prepared|Hidden Daggers|Shadow Step|Storm of Steel',3,16,11,'discard outlets'],
    ['Speedster|Murder|Death March|Corrosive Wave','Backflip|Acrobatics|Calculated Gamble|Tools of the Trade|Adrenaline|Dagger Throw|Prepared|Reflex|Expertise|Parse|Reave|Severance|Grave Warden|Dirge|Capture Spirit|Neurosurge|Scourge|Master of Strategy',2,17,7,'extra draw'],
    ['Afterimage|Serpent Form|Strangle|Panache','Blade Dance|Cloak and Dagger|Infinite Blades|Blade of Ink|Hidden Daggers|Up My Sleeve|Leading Strike|Storm of Steel|Fan of Knives|Adrenaline|Acrobatics|Prepared',2,13,0,'turns with many plays'],
    ['Barrage|Capacitor|Shatter|Defragment|Coolant|Biased Cognition|Loop|Synchronize|Compile Driver','Ball Lightning|Cold Snap|Glacier|Chill|Cold Snap|Coolheaded|Tempest|Rainbow|Glasswork|Spinner|Ice Lance|Storm|Darkness|Chaos|Refract|Null|Lightning Rod|Shadow Shield|Consuming Shadow|Hibernate|Trash to Treasure',2,17,11,'orb generation beyond Zap'],
    ['Hailstorm','Glacier|Chill|Cold Snap|Coolheaded|Ice Lance|Rainbow|Hibernate',1,21,23,'Frost'],
    ['Thunder|Voltaic|Tesla Coil','Zap|Lightning Rod|Ball Lightning|Tempest|Storm|Rainbow',3,17,11,'Lightning'],
    ['Storm|Subroutine|Signal Boost','Echo Form|Defragment|Capacitor|Creative AI|Machine Learning|Loop|Storm|Buffer|White Noise|Subroutine|Biased Cognition|Spinner',3,16,10,'Power density'],
    ['Iteration|Trash to Treasure|Flak Cannon|Smokestack|Compact','Boost Away|Fight Through|Gunk Up|TURBO|Overclock',2,18,13,'Status creation'],
    ['One for All|All for One|Feral|Scrape','Claw|Go for the Eyes|Beam Cell|FTL|Helix Drill|Tesla Coil|Momentum Strike',3,19,11,'low-cost attacks'],
    ['Parry|Conqueror|Sword Sage|Seeking Edge|Hammer Time','Bulwark|Furnace|Refine Blade|Seeking Edge|Wrought in War|Spoils of Battle|Beat into Shape|The Smith|Summon Forth|Big Bang',2,21,14,'Forge'],
    ['Black Hole|Radiate|Child of the Stars','Venerate|Solar Strike|Genesis|Shining Strike|Glow|Gather Light|Hidden Cache|Big Bang|Convergence|The Sealed Throne',3,20,8,'Star generation'],
    ['Arsenal|Supermassive|Pillar of Creation|Heirloom Hammer','Manifest Authority|Quasar|Bundle of Joy|Spectrum Shift|Jack of All Trades|Discovery|GUARDS!!!|CHARGE!!|BEGONE!',2,16,11,'card creation'],
    ['Shroud|No Escape|Time\'s Up|Death\'s Door','Blight Strike|Countdown|Deathbringer|Scourge|Negative Pulse|Oblivion|Reaper Form|End of Days',2,22,15,'Doom'],
    ['Devour Life|Soul Storm|Haunt|Soulbound','Reave|Grave Warden|Capture Spirit|Dirge|Seance|Glimpse Beyond|Severance',2,21,16,'Souls'],
    ["Banshee's Cry|Spirit of Ash|Pagestorm|Eidolon|Pull from Below","Defy|Defile|Parse|Sculpting Strike|Seance|Demesne|Fear|Lethality|Call of the Void|Enfeebling Touch",3,19,15,'Ethereal cards'],
    ['Calcify|Rattle|Squeeze|Sic \'Em|Flatten','Unleash|Fetch|Snap|Poke|High Five|Rattle|Right Hand Hand|Sic \'Em|Protector|Flatten',3,14,7,'Osty attacks'],
    ['Protector|Sacrifice|Necro Mastery','Afterlife|Bodyguard|Spur|Reanimate|Pull Aggro|Cleanse|Invoke|Legion of Bone|Dirge|Devour Life',3,16,6,'Osty support'],
    ['Optimism|All Is Well|Anguish|Ecstasy','Jest|Rummage|Mourning Blow|Ennui|Brighten Up|Self Deprecate|Sorrowful Strike|Vitriol',2,21,15,'Sadness'],
    ['Quick Shot|Heavy Shot|Repeat Shot|Twin Shot|Trick Shot|Blossom Shot|Rain Shot|Explosive Arrows|Nail','Archery|Nock|Arrow Stab|Cho Ready|Tune|Show Off|Brace|Quiver|Honing|Recall|Wrest|Uproot',2,12,0,'Arrow support'],
    ['Yah!|Quiver|Archery|Quietus|Honing|Explosive Arrows|Serrated Arrows|Recall|Wrest|Uproot|Nock|Show Off|Locked In|Whistling Arrows','Foolish Shot|Sky Shot|Quick Shot|Trick Shot|Hobbling Shot|Heavy Shot|Melodic Shot|Twin Shot|Rain Shot|Blossom Shot|Repeat Shot|Divine Shot',3,17,10,'Shots']
  ].map(([a,b,target,bonus,risk,topic]) => ({pay:new Set(a.split('|')), give:new Set(b.split('|')),target,bonus,risk,topic}));

  const exceptions = {
    'Sunder':[11,'Can refund energy on a kill. Lead with it only when it finishes the target or the hit is worth your turn.'],
    'Grand Finale':[-31,'Requires an empty draw pile. Skip unless you can control the exact draw count.'],
    'Feed':[12,'Taking fatal hits with this early builds a health buffer for later acts.'],
    'Genetic Algorithm':[9,'The earlier you take it, the more fights you have to grow its block.'],
    'Blade Dance':[8,'Three separate attacks let you trigger attack-count effects cheaply.'],
    'Adrenaline':[17,'Adds energy while cycling into other cards without a setup turn.'],
    'Offering':[16,'Burst draw and energy let you find an answer quickly. Budget the HP cost.'],
    'Neurosurge':[14,'Draw and energy give you a strong opening, but self-Doom puts a clock on the fight.'],
    'All for One':[1,'Recovers zero-cost cards from the discard pile.'],
    'Biased Cognition':[12,'Strong short-term orb output. Delay it in long fights to avoid the Focus decay.'],
    'Anger':[6,'Free damage fills awkward turns, but extra copies can crowd out defense in a long fight.'],
    'Glacier':[6,'Provides immediate block and leaves Frost to cover later turns.'],
    'Cold Snap':[6,'Deals damage now and sets up Frost for later turns.'],
    'Ball Lightning':[6,'Adds a hit and a Lightning orb in one play.'],
    'Echo Form':[12,'Repeating a strong card each turn pays off if you can absorb the setup turn.'],
    'Wraith Form':[12,'Protects critical turns. Save it until the fight is close to ending.'],
    'Big Bang':[14,'Draw, energy, Stars and Forge make this a flexible setup play.'],
    'Blight Strike':[6,'An immediate hit also sets up Doom for a later finish.'],
    'Sow':[5,'Retain lets you hold this two-energy attack until it can clear a group.'],
    'Defragment':[8,'Extra Focus strengthens repeated Lightning and Frost activations.'],
    'Hammer Time':[-3,'Its value depends on your allies being ready to use Forge.'],
    'Fear':[7,'This is an Ethereal skill. Follow Vulnerable with attacks before it wears off.'],
    'Boost Away':[-5,'Free defense buys time, but the Dazed can spoil your next draw.'],
    'Sky Shot':[7,'A strong opening hit, especially with Aim ready on turn one.'],
    'Trick Shot':[5,'Draws into your follow-up while spending your Arrow.'],
    'Apotheosis':[17,'Upgrades the deck for this fight, especially useful with many unimproved cards.'],
    'Master of Strategy':[14,'Free draw helps find an answer without using energy.']
  };

  function scoreCard(p,name) {
    const {deck,relics,run,weights,deficits}=p;
    const c = lookup(p.pack,name);
    if (!c) return result(name,0,'Unknown in this patch. Check the spelling or add updated data before deciding.');
    const n=c.name;
    if (c.coop && run.mode !== 'Co-op') return result(name,0,'Co-op only. Check the run mode or correct the recognized card.');
    if (['status','curse','quest'].includes(c.type)) return result(name,0,'This is a special deck entry. Verify the event or reward before taking it.');
    const values=roles(c).map((v,i)=>v*weights[i]*(.64+.36*deficits[i]));
    const most=values.indexOf(Math.max(...values));
    const effect=[...values].sort((a,b)=>b-a);
    let score=33 + effect[0]+(effect[1]||0)*.67+(effect[2]||0)*.36;
    const reasons=[];
    function tune(delta,why,weight=Math.abs(delta)) {
      score+=delta;
      if (why) reasons.push({why, weight});
    }
    const copies = count(deck,card=>card.name===n);
    const based = inGroup(n,'Defend|Strike');
    if (based) tune(-26,'Another starter card dilutes stronger draws.');
    if (up(name)) tune(6,'Already upgraded, saving a campfire action.',4);
    if (copies && !inGroup(n,'Claw|Hang|Defragment|Pommel Strike|Shrug It Off|Coolheaded|Acrobatics|Backflip|Blade Dance|Blade of Ink|Wisp|Adrenaline|Offering|Glacier|Finesse|Flash of Steel|Master of Strategy|Blight Strike|Reave')) {
      tune(-Math.min(21, (c.type==='power'?9:4)*copies), 'You already have '+copies+' '+n+'. A duplicate costs another draw.');
    }
    if (Object.hasOwn(exceptions,n)) {
      const [bonus,why] = exceptions[n];
      if (p.act===3 && inGroup(n,'Genetic Algorithm|Feed')) tune(-5,'With few fights left there is less time to grow this payoff.');
      else tune(bonus,why,Math.max(8,Math.abs(bonus)));
    }
    let incoming=0;
    for (const link of links) {
      if (link.pay.has(n)) {
        let sources = deck.filter(x=>link.give.has(x.name) && x.name!==n);
        let supply = sources.length;
        if (sources.some(x=>inGroup(x.name,'Corruption|Fiend Fire|Second Wind|Noxious Fumes|Glacier|Rainbow|Envenom|Furnace|Creative AI|Genesis'))) supply++;
        const factor=clamp(supply/link.target);
        const change=link.bonus*factor-link.risk*(1-factor);
        if (change>1) tune(change, sources[0].name+' supports this pick through '+link.topic+'.');
        else if (change<0) tune(change,'You need more '+link.topic+' to make this reliable.',Math.max(9,-change));
      } else if (link.give.has(n) && incoming<16) {
        const payoff=deck.find(x=>link.pay.has(x.name) && !link.give.has(x.name));
        if (payoff) {
          const gain=Math.min(16-incoming, count(deck,x=>link.give.has(x.name))>=link.target ? 6 : 12);
          tune(gain,'Supplies '+link.topic+' for '+payoff.name+'.');
          incoming+=gain;
        }
      }
    }
    const cheap = cost(c)===0 && !stars(c) && !/X/.test(c.cost);
    if (cost(c)>3 && !inGroup(n,"Coda|Midnight|Banshee's Cry|Kingly Kick")) {
      const extra=count(deck,x=>roles(x)[5]>0 && x.name!==n);
      if (extra<cost(c)-3 && !relics.has('Snecko Eye')) tune(-29,'At '+c.cost+' energy it can sit dead in hand without reliable extra energy.');
    }
    if (cost(c)>=3 && c.type==='power' && p.pressure>.55) tune(-13,'Setup can cost an entire turn while your health is low.');
    if (cost(c)>=2 && deficits[5]>.55 && !has(c,'energy','sly')) tune(-7,'Your expensive cards already compete for energy.');
    if (cheap) tune(3);
    if (inGroup(n,'Backflip|Shrug It Off|Coolheaded|Pommel Strike|Dagger Throw|Reave|Guiding Star|Acrobatics|Grave Warden|Sweeping Beam')) tune(6,'Helps cycle toward the next useful card without giving up the whole turn.',8);
    if (inGroup(n,'Fight Through|Blood Wall|Gunk Up|Crash Landing')) tune(-4,'Check the drawback before relying on this play repeatedly.');
    if (inGroup(n,'Sunder|Bludgeon|Reap|Sky Shot') && p.totals[0]>=3) tune(-5,'You already have several ways to deal damage.');
    if (has(c,'hpLoss') && n!=='Rupture' && p.hp<.32 && !relics.has('Tungsten Rod')) tune(n==='Offering' && run.hp<=6 ? -65 : -19,'Paying HP at '+run.hp+' health leaves little room for a bad draw.');
    if (has(c,'vulnerable') && p.totals[0]>1) tune(6,'Vulnerable improves the attacks you already have.');
    if (has(c,'weak')) tune(4,'Weak helps against repeated hits.');
    if (has(c,'heal')) tune(4+10*p.pressure,'Recovery gives you more room to take fights.');
    if (inGroup(n,'Bludgeon|Sunder|Dash|Uppercut|Dagger Spray|Blade Dance|Pommel Strike|Hemokinesis|Adaptive Strike|Reap|Reave|Wrought in War|Solar Strike|Hobbling Shot|Blight Strike|Ball Lightning|Cold Snap|Backstab|Dagger Throw|Defile') && p.act===1 && deficits[0]>.5 && count(deck,x=>x.rarity==='basic')>deck.length/2)
      tune(7,'Adds immediate damage while your deck is still mostly starters.',p.hard ? 12 : 7);
    if (has(c,'aoe') && p.totals[2]<.2 && !p.boss && !has(c,'conditional')) tune(4,'Gives you a way to handle several enemies at once.',9);
    if (p.boss && c.type==='power' && deficits[4]>.5 && !has(c,'conditional')) tune(5,'Helps your deck scale in a longer boss fight.',10);
    if (has(c,'block','weak','intangible') && p.pressure>.65 && !has(c,'conditional')) tune(5,'At '+run.hp+'/'+run.maxHp+' HP, taking less damage matters immediately.',11);
    if (has(c,'draw') && p.size>=22 && deficits[3]>.5 && !has(c,'conditional')) tune(5,'Helps find key cards in a '+p.size+'-card deck.',9);
    if (stars(c)>0) {
      const producers = count(deck,x=>inGroup(x.name,'Genesis|Glow|Hidden Cache|Venerate|Gather Light|Solar Strike|Shining Strike|Big Bang|The Sealed Throne|Convergence|Royal Gamble'));
      if ((stars(c)>=4 && producers<2) || (stars(c)>=6 && producers<3)) tune(-38,'Costs '+stars(c)+' Stars. Add more Star production before relying on it.');
      else if (producers>=3) tune(7,'Your Star production makes this easier to play.');
    }
    if (has(c,'melody')) {
      const voices = n==='Tune' ? ['Ki'] : n==='Song Path' ? ['Cho'] : n==='Violent Chord' ? ['Wah'] : ['Ki','Cho','Wah'];
      const matched=voices.filter(word=>deck.some(x=>x.name.split(' ').includes(word)));
      if (matched.length===1 && n==='Coda') tune(-21,'A single Melody type leaves this too expensive on normal turns.');
      else if (matched.length) tune(matched.length*(voices.length===1?15:6),'Your '+matched.join(', ')+' cards provide Melody support.');
      else if (!inGroup(n,'Wah Blast|Ki Rest|Cho Limbs')) tune(n==='Coda'?-36:-16,'Needs '+voices.join(' or ')+' cards to build Melodies.');
    }
    if (n==='Claw' && copies) tune(9,'Multiple Claws share the same damage boost.');
    if (n==='Claw' && !copies && !deck.some(x=>inGroup(x.name,'All for One|Feral|Hologram'))) tune(-9,'Takes repeated plays to beat an ordinary attack.');
    if (n==='Perfected Strike' || n==='Hellraiser') {
      const strikes=count(deck,x=>x.name.includes('Strike'));
      tune(strikes>=5 ? 10 : -9,'You have '+strikes+' cards with Strike in their names.');
    }
    if ((n==='My Shinies' && run.gold<75) || (n==='Mind Blast' && p.size<15)) tune(-10,'The current resource count limits this payoff.');
    if (has(c,'shot') && /Shot/.test(n) && count(deck,x=>/Shot/.test(x.name))>=3 && !deck.some(x=>inGroup(x.name,'Recall|Wrest|Uproot|Quiver'))) tune(-12,'Several Shots already compete for your Arrow. Look for Dislodge or an extra Arrow.');
    const boss=norm(run.boss);
    const matchup=p.boss?13:6;
    if (/\b(kin|kaiser crab|rocket|crusher|queen)\b/.test(boss) && has(c,'aoe')) tune(matchup,'Group damage can reach several targets in this boss fight.');
    if (boss.includes('lagavulin') && c.type==='power') tune(matchup,'The opening sleep gives you time to set up a Power.');
    if (boss.includes('waterfall giant') && shield(c)>=9) tune(matchup,'Reserve block for the explosion after the Giant falls.');
    if (boss.includes('aeonglass') && c.name==='Expose') tune(matchup,'Strip Artifact to enable follow-up debuffs.');
    if (boss.includes('knowledge demon') && values[4]>4) tune(matchup,'Scaling helps you keep up with the demon’s healing and Strength.');
    const fastAttack=(attack(c) && cheap) || inGroup(n,'Blade Dance|Infinite Blades|Blade of Ink|Leading Strike|Cloak and Dagger|Hidden Daggers');
    const usableRelic = [
      [fastAttack,'Velvet Choker',-11,'uses up your six-card turn limit faster'],
      [fastAttack,'Kunai|Shuriken|Ornamental Fan',13,'helps trigger your three-attack relic'],
      [c.type==='power','Mummified Hand',10,'can make another card free'],
      [has(c,'discard') && n!=='Well-Laid Plans','Tough Bandages|Tingsha',12,'turns discards into a relic payoff'],
      [has(c,'poison') && !inGroup(n,'Mirage|Accelerant'),'Snecko Skull',10,'adds extra Poison through Snecko Skull'],
      [has(c,'exhaust') && !has(c,'conditional'),"Charon's Ashes",10,'pairs an Exhaust with group damage'],
      [String(c.cost)==='X','Chemical X',14,'gets extra value from Chemical X'],
      [n.includes('Strike'),'Strike Dummy',8,'picks up bonus damage from Strike Dummy'],
      [has(c,'multi') && attack(c),'Vajra|Akabeko',9,'applies your damage boost to multiple hits'],
      [inGroup(n,'Iron Wave|Leap|Shrug It Off|Backflip|Deflect|Dodge and Roll|Armaments|Charge Battery'),'Oddly Smooth Stone',5,'benefits from extra Dexterity']
    ].find(([active,rs])=>active && rs.split('|').some(r=>relics.has(r)));
    if (usableRelic) {
      const [,rs,value,why]=usableRelic;
      tune(value,'With '+rs.split('|').find(r=>relics.has(r))+', this '+why+'.',12);
    }
    const base = effect[0]>5 ? ['Adds damage for the next fight.','Improves your defensive options.','Helps against multiple enemies.','Helps find your key cards sooner.','Adds a way to grow stronger in long fights.','Helps fund more plays.'][most] : 'No clear synergy with the cards tracked so far.';
    const selected=reasons.sort((a,b)=>b.weight-a.weight).slice(0,2).map(x=>x.why);
    if (selected.length===0) {
      const hardFight=p.hard ? ' against the '+run.next.toLowerCase() : '';
      if (c.coop) selected.push('Check whether your teammates can use this effect before committing.');
      else if (most===0 && values[0]>5 && deficits[0]>.5) selected.push('Your deck is short on immediate damage'+hardFight+'.');
      else if (most===1 && values[1]>5 && deficits[1]>.5) selected.push('You need more ways to prevent damage'+hardFight+'.');
      else if (score<p.skip && p.size>=16 && effect[0]<10) selected.push('Your '+p.size+'-card deck has more valuable draws. Adding this makes them harder to find.');
      else selected.push(base);
    }
    else if (selected.length===1 && reasons[0].weight<8 && score>p.skip) selected.push(base);
    return result(name,score,selected.join(' '));
  }

  function rank(run,offers,pack) {
    const p=position(run,pack);
    const choices = [...new Set(offers.map(x=>canonical(pack,x)).filter(x=>x && norm(x)!=='skip'))];
    const rows=sorted(choices.map(name=>scoreCard(p,name)));
    const unknown = rows.some(x=>!lookup(pack,x.name));
    const why = !rows.length ? 'Enter the available cards first.' : unknown ? 'Verify any unrecognized cards before skipping.' :
      rows[0].score>Math.round(p.skip) ? rows[0].name+' adds enough value to justify the extra draw.' :
      'Keep your '+p.size+'-card deck consistent. None of these picks clearly fills a gap.';
    rows.unshift(result('Skip',p.skip,why));
    return sorted(rows);
  }


  function upgradeTarget(p) {
    const key = {
      Bash:'Extends Vulnerable so another turn of attacks can benefit.',
      Neutralize:'An extra turn of Weak protects you across enemy attacks.',
      Dualcast:'A free double Evoke leaves more energy to defend.',
      'Falling Star':'A stronger opening hit without an extra energy cost.',
      Bodyguard:'More Summon protects you and boosts Osty attacks.',
      'Foolish Shot':'Increases the damage of your starting Shot.'
    };
    const candidates = [];
    for (const name of p.run.deck) {
      const c=lookup(p.pack,name);
      if (up(name) || !c || !['skill','attack','power'].includes(c.type) || ['token','status','curse','quest'].includes(c.rarity)) continue;
      let bonus = c.rarity==='basic' ? -14 : 0;
      if (Object.hasOwn(key,c.name)) bonus=10;
      if (inGroup(c.name,'Armaments|True Grit|Defragment|Coolheaded|Pommel Strike|Uppercut|Acrobatics|Footwork|Inflame|Wraith Form|Apotheosis|Adrenaline|Sunder|Blade Dance|Whirlwind')) bonus+=15;
      if (p.hard && attack(c) && p.deficits[0]>.4) bonus+=6;
      // Evaluate the existing copy, not the desirability of taking a duplicate.
      const context={...p,deck:p.deck.filter(x=>x.name!==c.name)};
      const basis = scoreCard(context,name).score;
      const reason = Object.hasOwn(key,c.name) ? key[c.name] :
        has(c,'draw') ? 'Improve a card you cycle through repeatedly.' :
        c.type==='power' ? 'An early Power upgrade can keep paying off throughout the fight.' :
        has(c,'block','frost','weak') ? 'Prioritize the defensive plays already in your deck.' :
        attack(c) ? 'Improve your existing damage without adding a draw.' : 'Strengthens a play that already fits your deck.';
      candidates.push({name,score:basis+bonus,reason});
    }
    return sorted(candidates)[0];
  }

  function camp(run,pack) {
    const p=position(run,pack), target=upgradeTarget(p);
    const heal=Math.max(0,Math.min(run.maxHp-run.hp,Math.floor(run.maxHp*.3)+(p.relics.has('Regal Pillow')?15:0)));
    const note=p.relics.has('Miniature Tent') && target && heal>0 ? ' Miniature Tent lets you also take the other action.' : '';
    const threshold=.38+(p.hard ? .17 : 0)+(run.ascension>=9 ? .05 : 0)+(p.deficits[1]>.75 ? .06 : 0)-(run.potions?.length ? .035 : 0);
    if (!target || (p.hp<threshold && heal>0)) {
      return {action:'Rest',card:null,reason:!heal ? 'Already at full HP and no known upgrade target. Check for other rest actions.' :
        'Rest recovers about '+heal+' HP, bringing you to '+(run.hp+heal)+'/'+run.maxHp+'. '+
        (!target ? 'No known upgrade is available.' : p.hard ? 'Take a safer health buffer into the '+run.next.toLowerCase()+'.' : 'Avoid losing the run to one bad draw.')+note};
    }
    return {action:'Upgrade',card:target.name,reason:target.reason+(heal ? ' Rest would recover about '+heal+' HP.' : ' You are at full HP.')+note};
  }

  function removable(p) {
    const curse=p.deck.find(c=>c.type==='curse' && !inGroup(c.name,"Ascender's Bane|Curse of the Bell|Folly"));
    if (curse) return curse.name;
    const options = p.deck.some(c=>inGroup(c.name,'Perfected Strike|Hellraiser')) || p.relics.has('Strike Dummy') || p.deficits[0]>.6 ? ['Defend','Strike'] : ['Strike','Defend'];
    return options.find(x=>p.run.deck.includes(x) && (x!=='Defend' || p.deficits[1]<.7 || count(p.deck,c=>c.name==='Defend')>=4));
  }
  function shop(run,items,pack) {
    const p=position(run,pack);
    const rows=items.map(item=>{
      const name=String(item.name ?? '').trim(), costGold=Number(item.price), type=item.kind;
      let target;
      function row(score,why) {return {...item,...(target?{target}:{}),...result(name,score,why)};}
      if (item.price==null || String(item.price).trim()==='' || !Number.isFinite(costGold) || costGold<0) return row(0,'Check this price before buying.');
      if (costGold>run.gold) return row(0,'Short by '+(costGold-run.gold)+' gold.');
      const costPenalty=costGold*.052+(run.gold-costGold<50 && p.act<3?4:0);
      let value=0, why='';
      if (type==='remove') {
        target=removable(p);
        if (!target) return row(1,'No clear expendable card. Save the gold.');
        const curse=lookup(pack,target).type==='curse';
        value=curse ? 88 : p.act===1 && p.deficits[0]>.6 ? 43 : 58;
        why='Remove '+target+' if allowed. '+(curse ? 'It costs a draw and hurts consistency.' : 'Find key cards more often.');
      } else if (type==='potion') {
        if (p.relics.has('Sozu')) return row(0,'Sozu prevents obtaining potions.');
        const slots=(run.ascension>=4?2:3)+(p.relics.has('Potion Belt')?2:0)+(p.relics.has('Phial Holster')?1:0)+(p.relics.has('Alchemical Coffer')?4:0);
        const full=run.potions?.length>=slots;
        value=(p.hard?53:29)+13*p.pressure-(full?18:0);
        why=full ? 'Check for a free potion slot before buying.' : p.hard ? 'A one-fight safety net before the '+run.next.toLowerCase()+'.' : 'Save gold unless this covers an immediate threat.';
      } else if (type==='relic') {
        if (p.relics.has(name)) return row(1,'This relic is already in your tracker.');
        value=57; why='A lasting benefit without adding a card. Check its exact effect.';
        if (name==="Lee's Waffle") {value=40+54*(1-p.hp);why='Full recovery is most valuable when you are hurt.';}
        if (name==='Membership Card') {value=run.gold-costGold>=costGold || p.act===1 ? 78 : 34;why='Best when you have enough gold or future shops to use the discount.';}
        const paired = [
          ['Shuriken|Kunai|Ornamental Fan',c=>has(c,'shiv') || (attack(c) && cost(c)===0),'cheap attacks'],
          ['Mummified Hand',c=>c.type==='power','Powers'],
          ['Tough Bandages|Tingsha',c=>has(c,'discard'),'discards'],
          ["Charon's Ashes",c=>has(c,'exhaust'),'Exhaust'],
          ['Chemical X',c=>c.cost==='X','X-cost cards'],
          ['Snecko Skull',c=>has(c,'poison'),'Poison']
        ].find(([names])=>inGroup(name,names));
        if (paired) {
          const hits=count(p.deck,paired[1]);
          value=hits ? 63+Math.min(17,hits*6) : 29;
          why=(hits ? 'Works with your ' : 'You still need ')+paired[2]+'.';
        }
      } else {
        const card=scoreCard(p,name);
        if (!card.score) return row(0,card.reason);
        value=card.score; why=card.reason;
        if (value<=p.skip) return row(2,'Pass on this card. '+why);
      }
      return row(value-costPenalty, (value-costPenalty<33?'Consider saving the gold. ':'')+why);
    });
    const buy=rows.some(x=>x.score>33);
    rows.unshift({kind:'save',price:0,...result('Save gold',33,buy?
      'Keep a reserve if another merchant is ahead. The stronger options above offer value now.' :
      'No affordable purchase stands out. Keep your '+run.gold+' gold for a better offer.')});
    return sorted(rows);
  }

  // Only score the visible consequences supplied by the player. A room
  // title alone is insufficient to infer an unobserved event or outcome.
  function event(run,options,pack) {
    const p=position(run,pack);
    return sorted(options.map(name=>{
      const s=String(name).toLowerCase().replace(/−/g,'-');
      let value=40;
      const reasons=[];
      const add=(v,reason)=>{value+=v;reasons.push(reason);};
      const gainHP=s.match(/(?:\bheal\b|\brecover\b|\brestore\b|\+)\s*(\d+)\s*(%)?(?:\s*(?:of (?:your )?max )?(?:hp|health))?/);
      const loss=s.match(/(?:\b(?:lose|pay|take|sacrifice)\b|-)\s*(\d+)\s*(%)?\s*(?:of (?:your )?max )?(?:hp|health|damage)\b/);
      const price=s.match(/(?:\b(?:lose|pay|spend|costs?|give)\b|-)\s*(\d+)\s*(?:gold|g)\b/);
      const gold=s.match(/(?:\b(?:get|receive|gain|take|obtain)\b|\+)\s*(\d+)\s*(?:gold|g)\b/);
      if (price) {
        if (+price[1]>run.gold) return result(name,0,'Costs more gold than you have.');
        add(-Math.min(40,+price[1]*.15),'Costs '+price[1]+' gold.');
      }
      if (loss) {
        const amount=loss[2] ? Math.ceil(run.maxHp*Number(loss[1])/100) : +loss[1];
        if (amount>=run.hp) return result(name,0,'This HP cost could end the run.');
        add(-amount*(p.hard?2:1.2)*(1+p.pressure),'Leaves about '+(run.hp-amount)+' HP.');
      }
      if (gold) {
        if (p.relics.has('Ectoplasm')) add(-5,'Ectoplasm blocks gold gains.');
        else add(Math.min(31,+gold[1]*.16),'Adds spending room for the next shop.');
      }
      if (/\b(heal|recover|restore)\b|\+\s*\d+\s*hp\b/.test(s)) {
        const missing=run.maxHp-run.hp;
        const amount=gainHP ? Math.min(missing,gainHP[2] ? Math.floor(run.maxHp*Number(gainHP[1])/100) : +gainHP[1]) : Math.min(18,missing);
        add(clamp(amount*(1+p.pressure),0,40),missing ? 'Recovery matters more at low HP.' : 'Already at full HP.');
      }
      if (/\b(?:gain|increase|raise)\b.{0,12}max(?:imum)? (?:hp|health)|\+\s*\d+\s*max hp/.test(s)) add(13,'Raises your long-term health ceiling.');
      if (/\b(?:lose|decrease|reduce)\b.{0,10}max(?:imum)? (?:hp|health)|-\s*\d+\s*max hp/.test(s)) add(-14,'Cuts your maximum HP.');
      if (/\b(?:remove|purge|delete)\b/.test(s) && !/\brelic\b/.test(s)) {
        const target=removable(p);
        add(target?23:3,target?'Consider removing '+target+'.':'Check which cards are eligible.');
      }
      if (/\bupgrade\b/.test(s)) {
        const target=upgradeTarget(p);
        add(target?18:0,target?'If selectable, improve '+target.name+'.':'No known upgrade target.');
      }
      if (/\btransform\b/.test(s)) add(11,'Trade a weak starter if you can tolerate a random result.');
      if (/\brelics?\b/.test(s)) {
        if (/\b(?:lose|give up|trade away|sacrifice|remove)\b.{0,18}\brelic/.test(s)) add(-20,'Weigh the lost relic before committing.');
        else add(25,'A relic can improve several fights without diluting draws.');
      }
      if (/\bcurs(?:e|es|ed)\b/.test(s) && !/\b(?:remove|purge|delete)\b/.test(s)) add(-28,'A curse hurts consistency until removed.');
      if (/\b(?:battle|combat|fight|elite)\b/.test(s)) add(p.hp<.55?-24:-7,'Allow for damage in the extra fight.');
      if (/\b(?:leave|skip|decline|nothing|walk away|refuse)\b/.test(s) && !reasons.length) add(1,'Keep your current resources and avoid the risk.');
      return result(name,reasons.length ? value : 20,reasons.length ? reasons.slice(0,3).join(' ') : 'Include the effects or costs. The option name alone is not enough.');
    }));
  }

  function route(run,paths,pack) {
    const p=position(run,pack);
    return sorted(paths.map(name=>{
      const stops=String(name).toLowerCase().match(/\b(?:elites?|rest(?: site)?s?|camp(?:fire)?s?|shop(?:s)?|merchants?|chests?|treasures?|fight(?:s)?|combats?|monsters?|boss(?:es)?|events?|unknowns?)\b|\?/g)||[];
      if (!stops.length) return result(name,0,'List stops in order, such as Fight → Rest → Elite.');
      let hp=p.hp, gold=run.gold, potions=run.potions?.length||0, score=43, risky=false, rested=false;
      const reasons=new Set();
      for (const stop of stops) {
        if (/elite|boss/.test(stop)) {
          const threat=.44+.11*p.deficits[0]+.08*p.deficits[1]+(run.ascension>=9 ? .07 : 0)-(potions ? .08 : 0);
          if (hp<threat) {
            score-=36;
            risky=true;reasons.add('A hard fight comes before you are ready.');
          } else {
            score+=18+(p.relics.has('Black Star')||p.relics.has('White Star')?7:0);
            reasons.add(rested ? 'A rest stop comes before the tough fight.' : 'You have a health buffer for a tougher fight.');
          }
          hp-=.22+(p.deficits[0]+p.deficits[1])*.05;
          potions=Math.max(0,potions-1);
          rested=false;
        } else if (/rest|camp/.test(stop)) {
          score+=hp<.55?22:10;
          if (hp<.55 && !risky) reasons.add('Early recovery reduces the risk of a bad draw.');
          hp=Math.min(1,hp+.3);
          rested=true;
        } else if (/shop|merchant/.test(stop)) {
          score+=gold>=145?16:gold>=75?7:-4;
          if (gold>=145) reasons.add('You have enough gold to shop effectively.');
          if (p.relics.has('Meal Ticket')) hp=Math.min(1,hp+15/run.maxHp);
          gold=Math.max(0,gold-125);
        } else if (/chest|treasure/.test(stop)) {score+=12;reasons.add('Treasure offers value without a standard fight.');}
        else if (/fight|combat|monster/.test(stop)) {score+=hp<.4?-10:p.act===1?5:2;hp-=.09;}
        else {score+=1;}
      }
      return result(name,score-(risky?12:0),[...reasons].slice(0,2).join(' ') || (rested?'A rest site gives you a chance to heal or upgrade.':'Compare the number of fights and keep a route to recovery.'));
    }));
  }


  function scanNames(text,names,quantities=false) {
    const index=new Map();
    for (const name of names) {
      const key=norm(name);
      if (!index.has(key) && key) index.set(key,name);
    }
    const tokens=String(text).normalize('NFKD').toLowerCase().replace(/['’]/g,'').replace(/([a-z])x(\d+)\b/g,'$1 x$2').replace(/,\s*(?=upgraded\b)/g,';').match(/[a-z0-9]+|\+|[;\n]/g)||[];
    const found=[];
    for (let i=0;i<tokens.length && found.length<120;i++) {
      for (let n=Math.min(7,tokens.length-i);n>0;n--) {
        const phrase=tokens.slice(i,i+n).join(' ');
        const label=index.get(phrase) || (phrase.endsWith('s') && index.get(phrase.slice(0,-1)));
        if (!label) continue;
        let end=i+n;
        const upgraded=tokens[end]==='+' || tokens[end]==='upgraded' || tokens[i-1]==='upgraded';
        if (tokens[end]==='+' || tokens[end]==='upgraded') end++;
        const prefix=/^(\d{1,2})x?$/.exec(tokens[i-1]) || (tokens[i-1]==='x' && /^(\d{1,2})$/.exec(tokens[i-2]));
        const suffix=/^x(\d{1,2})$/.exec(tokens[end]) || (tokens[end]==='x' && /^(\d{1,2})$/.exec(tokens[end+1]));
        const qty=quantities ? clamp(Number(suffix?.[1] || prefix?.[1] || 1),1,40) : 1;
        for (let j=0;j<qty && found.length<120;j++) found.push(label+(upgraded?'+':''));
        i=end-1;
        break;
      }
    }
    return found;
  }
  function parse(input,run,pack) {
    const s=String(input).slice(0,10000);
    const changes={};
    const context=s.split(/\b(?:offers?|offered|rewards?|choices?|options?|between|pick from|cards?\s+(?:are|offered|presented)|presented with)\b/i)[0];
    const hero=Object.keys(pack.characters).find(x=>new RegExp('\\b'+x+'\\b','i').test(context));
    if (hero) changes.character=hero;
    function setInt(key,m,min,max) {
      if (m && +m[1]>=min && +m[1]<=max) changes[key]=+m[1];
    }
    setInt('ascension',s.match(/\b(?:ascension|asc|a)\s*[:#=-]?\s*(10|[0-9])\b/i),0,10);
    const act=s.match(/\bact\s*[:#=-]?\s*(1|2|3|i{1,3}|one|two|three)\b/i);
    if (act) changes.act=({i:1,ii:2,iii:3,one:1,two:2,three:3})[act[1].toLowerCase()]||Number(act[1]);
    setInt('floor',s.match(/\b(?:floor|fl|f)\s*[:#=-]?\s*(\d{1,3})\b/i),1,999);
    setInt('gold',s.match(/\b(?:gold|coins?)\s*[:=]?\s*(\d+)\b/i) || s.match(/\b(\d+)\s*(?:gold|coins?|g)\b/i),0,99999);
    const ratio=s.match(/\b(\d+)\s*(?:\/|out of|of(?=\s*\d+\s*(?:hp|health)\b))\s*(\d+)\b/i);
    if (ratio && +ratio[1]<=+ratio[2] && +ratio[2]<=9999 && +ratio[2]>0) {
      changes.hp=+ratio[1]; changes.maxHp=+ratio[2];
    } else {
      setInt('maxHp',s.match(/\bmax(?:imum)?\s*(?:hp|health)\s*[:=]?\s*(\d+)\b/i) || s.match(/\b(\d+)\s*max(?:imum)? (?:hp|health)\b/i),1,9999);
      const withoutMax=s.replace(/\bmax(?:imum)?\s*(?:hp|health)\b/gi,'');
      setInt('hp',withoutMax.match(/\b(\d+)\s*(?:hp|health)\b/i) || withoutMax.match(/\b(?:hp|health)\s*(?:is|[:=])?\s*(\d+)\b/i),0,9999);
    }
    if (/\b(?:co[- ]?op|multiplayer|[234]\s*(?:players?|p))\b/i.test(s)) changes.mode='Co-op';
    else if (/\b(?:solo|single[- ]?player)\b/i.test(s)) changes.mode='Solo';

    const rooms={elite:'Elite',boss:'Boss',shop:'Shop',merchant:'Shop',rest:'Rest',campfire:'Rest',camp:'Rest',fight:'Fight',combat:'Fight',unknown:'Unknown'};
    const room=s.match(/\b(?:up next|next(?: room)?|heading (?:to|into)|before|about to fight|approaching|upcoming|facing|going (?:to|into))\s*(?:is|[:=-])?\s*(?:(?:the|an?|my|another)\s+)?(elite|boss|shop|merchant|rest|campfire|camp|fight|combat|unknown)\b/i)
      || s.match(/\b(elite|boss|shop|merchant|rest|campfire|camp|fight|combat)\s+(?:is\s+)?(?:coming up|coming|ahead|soon|next|in \d+ rooms?)\b/i)
      || s.match(/(?:^|[,;.]\s*)(?:an? )?(elite|boss|shop|merchant|rest|campfire|camp|fight|combat)\s*(?=$|[,;.])/i);
    if (room) changes.next=rooms[room[1].toLowerCase()];
    const boss=s.match(/\bboss\s*(?:is\b|[:=])\s*([^.;,\n]{1,48})/i);
    if (boss && !/^(?:next|coming|ahead|soon)\b/i.test(boss[1])) changes.boss=boss[1].trim();

    // Explicit section labels separate cards already owned from new choices.
    // Never replace a deck based on a casual mention of a card.
    const chunks=s.split(/\b((?:my\s+)?deck(?:\s+(?:is|has|contains|includes)|(?=\s*[:=]|\s*\d))|(?:my\s+)?(?:relics|potions|relic(?=\s*[:=])|potion(?=\s*[:=]))|(?:i\s+)?(?:just\s+)?(?:picked(?: up)?|took|added)|(?:i\s+)?(?:removed|deleted)|i\s+(?:just\s+)?upgraded|offers?|offered|(?:is|are|they['’]re)\s+offering|rewards?|choices?|options?|choose between|between|pick from|cards?\s+(?:are|offered|presented)|presented with)\b\s*[:=-]?\s*/i);
    const names = pack.cards.map(c=>c.name);
    let offerText=chunks[0], sawOffer=false;
    for (let i=1;i<chunks.length;i+=2) {
      const heading=chunks[i].toLowerCase(), body=chunks[i+1] || '';
      if (/^(?:offers?|offered|.*offering|rewards?|choices?|options?|choose between|between|pick from|cards?|presented)/.test(heading)) {
        if (!sawOffer) offerText='';
        offerText+=';'+body;
        sawOffer=true;
      } else if (/relic|potion/.test(heading)) {
        const field=heading.includes('relic')?'relics':'potions';
        const matches=scanNames(body,pack[field] || []).map(clean);
        if (matches.length) changes[field]=matches;
        else if (/^(?:none|empty|no)\b/i.test(body)) changes[field]=[];
      } else {
        const matches=scanNames(body,names,true);
        if (!matches.length) continue;
        const old=changes.deck || (hero && hero!==run.character ? pack.characters[hero].deck : run.deck) || [];
        if (heading.includes('deck')) changes.deck=matches;
        else if (/picked|added|took/.test(heading)) changes.deck=old.concat(matches);
        else {
          const updated=old.slice();
          for (const match of matches) {
            const index=updated.indexOf(heading.includes('upgraded') ? clean(match) : match);
            if (index<0) continue;
            if (heading.includes('upgraded')) updated[index]+='+';
            else updated.splice(index,1);
          }
          if (updated.join('|')!==old.join('|')) changes.deck=updated;
        }
      }
    }
    const candidates=scanNames(offerText,names);
    if (!sawOffer && !/\b(?:or|versus|vs|which)\b/i.test(offerText) &&
        (/\b(?:own|already|carrying|in my deck)\b/i.test(offerText) ||
         (candidates.length===1 && /\b(?:i have|i['’]ve got)\s+(?:an? |[0-9]+x? )?[a-z]/i.test(offerText)))) {
      return {changes,offers:[]};
    }
    const offers=[...new Set(candidates)].filter(name=>{
      const c=lookup(pack,name);
      return c && (sawOffer || c.pool!=='Other') && !(hero==='Fool' && name==='The Fool' && !sawOffer);
    });
    return {changes,offers};
  }
  return {rank,analyze,camp,shop,event,route,parse};
});
