import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const root=new URL('../',import.meta.url);
function battle(kind='garel',dmg=4){
  const c=vm.createContext({window:{}});
  for(const file of ['world-eleven-boss.js','active-skills.js','pet-system.js'])vm.runInContext(readFileSync(new URL(file,root),'utf8'),c);
  const b=c.window.WORDORIA_WORLD_ELEVEN_BOSS,shuffle=a=>a.slice().reverse();
  const words=Array.from({length:30},(_,i)=>[`word${i}`,'단어',`뜻${i}`]);
  const s={...b.reset(kind,dmg),deck:b.deck(words,shuffle),hp:10,hpMax:10,mp:5,mpMax:5,index:0,correct:0,elapsed:0,story:true};
  b.board(s,shuffle);
  const advance=n=>b.advance(s,n,shuffle);
  const correct=()=>{
    const id=s.matchEn.find(x=>!s.matched.has(x.id)).id;
    assert.equal(b.pick(s,'ko',id,200),'selected');assert.equal(b.pick(s,'en',id,200),'correct');
    advance(200);const events=advance(300);if(events.includes('board-ready'))b.board(s,shuffle);
  };
  return {b,s,c,shuffle,advance,correct};
}
test('Garel shield starts at 15s, reduces all incoming damage by 70% for exactly 6s',()=>{
  const {b,s,advance}=battle();advance(14999);assert.equal(s.fortressShieldMs,0);
  advance(1);assert.equal(s.fortressShieldMs,6000);assert.equal(b.damage(s,10),3);
  advance(5999);assert.equal(b.damage(s,1),0.3);advance(1);assert.equal(b.damage(s,4),4);
  advance(9000);assert.equal(s.fortressShieldMs,6000);
});
test('Hook counts real answer contacts across a board boundary and cancels at three',()=>{
  const {b,s,advance,correct}=battle();for(let i=0;i<4;i++)correct();
  b.damage(s,24);advance(1);assert.equal(s.fortressSkill,'hook');
  correct();correct();assert.equal(s.fortressHookCorrect,2);const hp=s.hp;correct();
  assert.equal(s.fortressSkill,'');advance(2000);assert.equal(s.hp,hp);assert.equal(s.correct,7);
});
test('Hook failure damages at contact once, through the real mana shield pipeline',()=>{
  const {b,s,c,advance}=battle();s.activeSkills=c.window.WORDORIA_ACTIVE_SKILLS.attach(s,'mage',{unlocked:true});s.activeSkills.activate();
  b.damage(s,40);advance(3000);assert.equal(s.hp,10);assert.equal(s.mp,5);
  advance(549);assert.equal(s.mp,5);advance(1);assert.equal(s.mp,4);assert.equal(s.hp,10);
  advance(1000);assert.equal(s.mp,4);
});
test('Orden shuffles only remaining cards on both sides, clears selection and preserves pair IDs',()=>{
  const {s,advance,correct}=battle('orden');correct();s.selectedKo=s.matchKo.find(x=>!s.matched.has(x.id)).id;s.selectedEn=null;
  const before=s.matchKo.map(x=>x.id),beforeEn=s.matchEn.map(x=>x.id),pairs=new Map(s.matchKo.map(x=>[x.id,x.entry[0]]));
  advance(11499);assert.deepEqual(s.matchKo.map(x=>x.id),before);advance(1);
  assert.equal(s.selectedKo,null);assert.equal(s.selectedEn,null);
  for(const [side,old]of [['matchKo',before],['matchEn',beforeEn]]){
    assert.notDeepEqual(s[side].map(x=>x.id),old);
    s[side].forEach((x,i)=>{assert.equal(x.entry[0],pairs.get(x.id));if(s.matched.has(x.id))assert.equal(x.id,old[i]);});
  }
});
test('Reorder waits for the actual pending player contact and leaves the matched card intact',()=>{
  const {b,s,advance}=battle('orden');advance(11900);
  const id=s.matchEn[0].id;b.pick(s,'ko',id,200);b.pick(s,'en',id,200);
  advance(100);assert.equal(s.pendingPair,id);advance(100);assert.ok(s.matched.has(id));assert.equal(s.correct,1);
  advance(300);assert.equal(s.selectedKo,null);assert.ok(s.matched.has(id));assert.equal(s.fortressPeriodicPending,false);
});
test('Overload warns 2.5s, lands two separate hits, then grants exactly 3s of +50% vulnerability',()=>{
  const {b,s,advance}=battle('orden');b.damage(s,48);advance(2500);assert.equal(s.hp,10);
  advance(549);assert.equal(s.hp,10);advance(1);assert.equal(s.hp,9);
  advance(849);assert.equal(s.hp,9);advance(1);assert.equal(s.hp,8);
  advance(300);assert.equal(s.fortressVulnerableMs,3000);assert.equal(b.damage(s,4),6);
  advance(2999);assert.equal(b.damage(s,2),3);advance(1);assert.equal(b.damage(s,4),4);
});
test('Every crossed HP threshold is queued once; dying discards all remaining attacks',()=>{
  const {b,s,advance}=battle('orden');b.damage(s,145);advance(1);
  assert.deepEqual(Array.from(s.fortressTriggered),[80,60,40]);assert.equal(s.fortressQueue.length,2);
  advance(7199);assert.equal(s.fortressSkill,'overload');assert.equal(s.fortressQueue.length,1);
  b.damage(s,999);assert.equal(s.fortressQueue.length,0);assert.equal(s.fortressSkill,'');
  const hp=s.hp;advance(10000);assert.equal(s.hp,hp);assert.equal(b.visual(s).frame,2);
});
test('Ice Time, pet time stop and pause freeze skill timers; reuse freezes a second cast',()=>{
  for(const kind of ['garel','orden']){
    const {b,s,advance}=battle(kind);b.damage(s,s.bossMaxHp*.2);advance(1000);
    const skillMs=s.fortressSkillMs,elapsed=s.elapsed;
    s.iceTimeActive=true;advance(10000);assert.equal(s.fortressSkillMs,skillMs);assert.equal(s.elapsed,elapsed);
    s.iceTimeActive=false;s.petTimeMs=10000;advance(5000);assert.equal(s.fortressSkillMs,skillMs);s.petTimeMs=0;
    s.paused=true;advance(10000);assert.equal(s.fortressSkillMs,skillMs);s.paused=false;
    advance(500);assert.equal(s.fortressSkillMs,skillMs+500);
    s.mp=1;s.iceTimeActive=true;advance(2000);assert.equal(s.fortressSkillMs,skillMs+500);
    b.clear(s);const hp=s.hp;assert.equal(advance(20000).length,0);assert.equal(s.hp,hp);assert.equal(s.fortressQueue.length,0);
  }
});
test('Reduced motion keeps the same skill warning and two distinct contact times',()=>{
  const {b,s,advance}=battle('orden');s.guardianReducedMotion=true;b.damage(s,48);
  advance(3049);assert.equal(s.hp,10);advance(1);assert.equal(s.hp,9);advance(850);assert.equal(s.hp,8);
});
test('Large delta agrees with small steps, and timeout cancels a skill contact at the boundary',()=>{
  const a=battle('orden'),z=battle('orden');a.b.damage(a.s,48);z.b.damage(z.s,48);
  a.advance(7200);for(let i=0;i<144;i++)z.advance(50);
  for(const key of ['hp','bossHp','fortressSkill','fortressSkillMs','fortressVulnerableMs','elapsed'])assert.equal(a.s[key],z.s[key],key);
  const t=battle('orden');t.b.damage(t.s,48);t.s.storyTimeLimit=3050;
  const events=t.advance(4000);assert.ok(events.includes('timeout'));assert.equal(t.s.hp,10);
});
test('The real renderer exposes each skill, shield status, synchronized SD pose and contact feedback',()=>{
  const source=readFileSync(new URL('crystal-game.js',root),'utf8');
  const start=source.indexOf('  function worldElevenSpriteStyle('),end=source.indexOf('  function worldElevenPick(',start);
  for(const kind of ['garel','orden']){
    const {b,s,c,advance}=battle(kind);
    Object.assign(c,{run:s,esc:x=>String(x),deployedAssetUrl:x=>x,royalSlimeTime:x=>String(x),battleHeroMarkup:()=>'<i class="hero"></i>',storyVitalsMarkup:()=>'',iceTimeEffectMarkup:()=>'',eagleEyeEffectMarkup:()=>'',storyBattleActions:()=>'',passiveBannerMarkup:()=>'',sniperTargetMarkup:()=>''});
    vm.runInContext(source.slice(start,end),c);
    b.damage(s,s.bossMaxHp*.2);advance(500);
    const html=c.renderWorldElevenBattle();
    assert.match(html,kind==='garel'?/갈고리 포획/:/결정 과부하/);
    assert.match(html,/world-eleven-skill-progress/);assert.match(html,/world-eleven-skill-effects/);
    assert.match(c.worldElevenSpriteStyle(),/transform:translate/);
    advance(kind==='garel'?3050:2550);
    assert.match(c.renderWorldElevenBattle(),/world-eleven-player-hit/);
    assert.match(c.worldElevenSpriteStyle(),/-sd-attack-strip.png/);
  }
});
test('Player protection and separate overload hits honor the real shared defense state',()=>{
  const {b,s,c,advance}=battle('orden');
  s.activeSkills=c.window.WORDORIA_ACTIVE_SKILLS.attach(s,'warrior',{unlocked:true});s.activeSkills.activate();
  b.damage(s,48);advance(4200);assert.equal(s.hp,10);assert.equal(s.fortressSkillHits,2);
});
test('The third correct contact interrupts Hook immediately even while Ice Time is active',()=>{
  const {b,s,advance,correct}=battle();b.damage(s,40);advance(1000);s.iceTimeActive=true;
  correct();correct();correct();assert.equal(s.fortressSkill,'');assert.match(b.skillVisual(s).notice,/저지/);
});
test('Shield and vulnerability apply before an incoming contact exactly on their start boundary',()=>{
  const a=battle();a.advance(14800);let id=a.s.matchEn[0].id;a.b.pick(a.s,'ko',id,200);a.b.pick(a.s,'en',id,200);
  a.advance(200);assert.equal(a.s.bossHp,198.8);
  const z=battle('orden');z.b.damage(z.s,48);z.advance(4000);id=z.s.matchEn[0].id;
  z.b.pick(z.s,'ko',id,200);z.b.pick(z.s,'en',id,200);z.advance(200);assert.equal(z.s.bossHp,186);
});
test('A due reorder waits across the final matched board and remains visible during Overload',()=>{
  const {b,s,advance,correct,shuffle}=battle('orden');for(let i=0;i<4;i++)correct();
  advance(9600);const id=s.matchEn.find(x=>!s.matched.has(x.id)).id;b.pick(s,'ko',id,200);b.pick(s,'en',id,200);
  advance(200);advance(300);assert.equal(s.matched.size,5);assert.equal(s.fortressPeriodicPending,true);
  b.board(s,shuffle);advance(1);assert.equal(s.fortressPeriodicPending,false);assert.equal(b.skillVisual(s).reordering,true);
  b.damage(s,28);advance(1);assert.equal(s.fortressSkill,'overload');assert.equal(b.skillVisual(s).reordering,true);
});
