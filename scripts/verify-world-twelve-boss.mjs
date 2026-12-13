import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const path=new URL('../world-twelve-boss.js',import.meta.url);
assert.ok(fs.existsSync(path),'World 12 boss runtime exists');
const context={window:{}};vm.runInNewContext(fs.readFileSync(path,'utf8'),context);
vm.runInNewContext(fs.readFileSync(new URL('../active-skills.js',import.meta.url),'utf8'),context);
vm.runInNewContext(fs.readFileSync(new URL('../pet-system.js',import.meta.url),'utf8'),context);
const B=context.window.WORDORIA_WORLD_TWELVE_BOSS,shuffle=a=>a.slice().reverse();
const words=Array.from({length:30},(_,i)=>['word'+String.fromCharCode(97+i),null,'의미'+i]);
function state(kind='bran',level='elementary',dmg=10){const s={...B.reset(kind,level,dmg),hp:5,elapsed:0,index:0,correct:0};s.deck=B.deck(words,shuffle,s.worldTwelveDeckSize);B.board(s,shuffle);return s;}
for(const [kind,level,hp] of [['bran','elementary',180],['bran','middle',220],['selka','elementary',220],['selka','middle',280]]){const s=state(kind,level);assert.equal(s.bossHp,hp);assert.equal(s.storyTimeLimit,Math.max(180,Math.ceil(hp/10)*(level==='elementary'?8:6))*1000);}
{
 const s=state();s.iceTimeActive=true;const id=s.matchEn[0].id;B.pick(s,'en',id,100);B.pick(s,'ko',id,100);assert.equal(s.bossHp,180);B.advance(s,100,shuffle);assert.equal(s.bossHp,170);assert.equal(s.elapsed,0);assert.equal(s.iceTimeActive,true);B.advance(s,360,shuffle);
 for(const item of s.matchEn.filter(x=>!s.matched.has(x.id))){B.pick(s,'en',item.id,100);B.pick(s,'ko',item.id,100);B.advance(s,460,shuffle);}
 assert.equal(s.iceTimeActive,false);s.iceTimeActive=true;B.board(s,shuffle);assert.equal(s.iceTimeActive,false);
}
{
 const s=state('bran','middle');s.iceTimeActive=true;B.answer(s,true,100);assert.equal(s.iceTimeActive,true);B.advance(s,100,shuffle);assert.equal(s.iceTimeActive,false);assert.equal(s.correct,1);
 s.iceTimeActive=true;B.advance(s,1000,shuffle);assert.equal(s.elapsed,0);assert.equal(s.guardianPhase,'idle');B.answer(s,false,100);assert.equal(s.iceTimeActive,false);B.advance(s,179,shuffle);assert.equal(s.hp,5);B.advance(s,1,shuffle);assert.equal(s.hp,4);assert.equal(B.visual(s).frame,1);B.advance(s,460,shuffle);assert.equal(s.hp,4);
}
{
 const s=state();B.advance(s,20000,shuffle);assert.equal(s.w12ShieldMs,4000);assert.equal(B.damage(s,10),6);B.advance(s,4000,shuffle);assert.equal(s.w12ShieldMs,0);assert.equal(B.damage(s,10),10);
 s.paused=true;const t=s.elapsed;B.advance(s,10000,shuffle);assert.equal(s.elapsed,t);s.paused=false;s.petTimeMs=1000;s.petEffects={advance:d=>{s.petTimeMs=Math.max(0,s.petTimeMs-d);}};B.advance(s,1000,shuffle);assert.equal(s.elapsed,t);
}
{
 const s=state('selka');s.matched.add(s.matchEn[0].id);const fixed=s.matchEn[0],ids=s.matchEn.map(x=>x.id).sort();B.advance(s,22000,shuffle);assert.equal(s.matchEn[0],fixed);assert.deepEqual(s.matchEn.map(x=>x.id).sort(),ids);assert.equal(s.matched.size,1);
 const m=state('selka','middle'),answer=m.question.answer;B.advance(m,16000,shuffle);assert.equal(m.question.answer,answer);assert.equal(m.question.choices.filter(x=>x===answer).length,1);
}
{
 const s=state('selka');B.damage(s,110);B.advance(s,1,shuffle);assert.equal(s.w12ThresholdTriggered,true);B.advance(s,3179,shuffle);assert.equal(s.hp,4);B.damage(s,1);B.advance(s,10000,shuffle);assert.equal(s.hp,4);
 const v=state();B.damage(v,1000);B.advance(v,920,shuffle);assert.equal(B.visual(v).frame,2);assert.equal(B.visual(v).action,'hit');const hp=v.hp;assert.deepEqual(Array.from(B.advance(v,100000,shuffle)),[]);assert.equal(v.hp,hp);
 const e=state('bran','middle');B.answer(e,false,100);B.clear(e);B.advance(e,10000,shuffle);assert.equal(e.hp,5);
}
for(const kind of ['bran','selka'])for(const level of ['elementary','middle']){
 const s=state(kind,level);B.damage(s,s.bossMaxHp*.5);B.advance(s,100,shuffle);const elapsed=s.elapsed,skillMs=s.w12SkillMs,idle=s.w12IdleMs;
 s.iceTimeActive=true;B.advance(s,5000,shuffle);assert.equal(s.elapsed,elapsed);assert.equal(s.w12SkillMs,skillMs);assert.equal(s.w12IdleMs,idle);
 s.iceTimeActive=false;s.petTimeMs=1000;B.advance(s,500,shuffle);assert.equal(s.w12SkillMs,skillMs);s.petTimeMs=0;
 s.paused=true;B.advance(s,2000,shuffle);assert.equal(s.w12SkillMs,skillMs);s.paused=false;
 B.advance(s,50,shuffle);assert.equal(s.w12SkillMs,skillMs+50);s.mp=1;s.iceTimeActive=true;B.advance(s,2000,shuffle);assert.equal(s.w12SkillMs,skillMs+50);
 B.clear(s);assert.equal(s.w12Skill,'');assert.equal(s.w12ThresholdPending,false);
}
{
 const s=state('bran','middle');Object.assign(s,{story:true,mp:5,mpMax:5,hpMax:5});s.activeSkills=context.window.WORDORIA_ACTIVE_SKILLS.attach(s,'mage',{unlocked:true});assert.equal(s.activeSkills.activate(),true);
 B.damage(s,110);B.advance(s,1679,shuffle);assert.equal(s.mp,5);B.advance(s,1,shuffle);assert.equal(s.mp,4);assert.equal(s.hp,5);assert.equal(B.visual(s).frame,1);B.advance(s,1000,shuffle);assert.equal(s.mp,4);
 const p=state('bran','middle');Object.assign(p,{story:true,mp:3,mpMax:3,hpMax:5});p.activeSkills=context.window.WORDORIA_ACTIVE_SKILLS.attach(p,'pugilist',{unlocked:true});p.activeSkills.activate();B.answer(p,true,100);B.advance(p,100,shuffle);assert.equal(p.bossHp,190);
}
{
 const s=state('selka','middle');s.guardianReducedMotion=true;B.damage(s,140);B.advance(s,2089,shuffle);assert.equal(s.hp,5);B.advance(s,1,shuffle);assert.equal(s.hp,4);assert.equal(B.visual(s).frame,1);
 const a=state('selka','middle'),b=state('selka','middle');B.damage(a,140);B.damage(b,140);B.advance(a,5000,shuffle);for(let i=0;i<100;i++)B.advance(b,50,shuffle);for(const key of ['elapsed','hp','bossHp','w12Skill','w12SkillMs'])assert.equal(a[key],b[key]);
 const t=state('selka','middle');B.damage(t,140);t.storyTimeLimit=2180;assert.ok(B.advance(t,3000,shuffle).includes('timeout'));assert.equal(t.hp,5);
}
console.log('World 12 boss regression checks passed');
