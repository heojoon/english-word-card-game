import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const env={window:{}};vm.runInNewContext(readFileSync(new URL('../world-twelve-fever.js',import.meta.url),'utf8'),env);
const F=env.window.WORDORIA_WORLD_TWELVE_FEVER;
const state=(budget=30000)=>({elapsed:180000-budget,storyTimeLimit:180000,deck:[{entry:['crystal',null,'수정']},{entry:['pillar',null,'기둥']}]});
test('moles use only the remaining countdown and a target pays exactly once',()=>{
 const s=state();F.start(s);const id=s.moleTarget.id;assert.equal(F.pick(s,id),true);assert.equal(F.pick(s,id),false);assert.equal(s.feverCollected,1);
 F.advance(s,1100,()=>0);assert.notEqual(s.moleTarget.id,id);assert.equal(F.pick(s,id),false);assert.equal(s.feverCollected,1);
 F.advance(s,500000);assert.equal(s.elapsed,s.storyTimeLimit);assert.equal(F.pick(s,s.moleTarget?.id),false);
});
test('pause freezes time and target, expired and missing targets do not pay',()=>{
 const s=state();F.start(s);const id=s.moleTarget.id,expires=s.moleTarget.expiresAt;
 s.paused=true;F.advance(s,5000);assert.equal(s.elapsed,150000);assert.equal(s.moleTarget.expiresAt,expires);assert.equal(F.pick(s,id),false);
 s.paused=false;F.advance(s,1000);assert.equal(s.moleTarget,null);assert.equal(s.moleMissed,1);assert.equal(F.pick(s,id),false);assert.equal(s.feverCollected,0);
 F.advance(s,100);assert.ok(s.moleTarget);assert.notEqual(s.moleTarget.id,id);
});
test('cadence accelerates, spawn count fits the server cap, and no consecutive hole repeats',()=>{
 const s=state(180000);F.start(s);const slots=new Set();let previous;
 while(s.elapsed<s.storyTimeLimit){if(s.moleTarget&&!slots.has(s.moleTarget.id)){assert.notEqual(s.moleTarget.hole,previous);previous=s.moleTarget.hole;slots.add(s.moleTarget.id);F.pick(s,s.moleTarget.id);}F.advance(s,10,()=>0);}
 assert.equal(F.interval(s,s.moleStartedAt),1100);assert.equal(F.interval(s,s.moleStartedAt+60000),800);assert.equal(F.interval(s,s.moleStartedAt+120000),550);assert.equal(F.interval(s,s.moleStartedAt+170000),350);
 assert.ok(s.feverCollected>200);assert.ok(s.feverCollected<=273);assert.equal(slots.size,s.feverCollected);
 const zero=state(0);F.start(zero);assert.equal(zero.moleTarget,null);
});
const combatEnv={window:{}};vm.runInNewContext(readFileSync(new URL('../world-twelve-boss.js',import.meta.url),'utf8'),combatEnv);const B=combatEnv.window.WORDORIA_WORLD_TWELVE_BOSS,shuffle=x=>x.slice().reverse();
function boss(level){const s={...B.reset('hexaron',level,10),hp:10,elapsed:0,index:0,correct:0};s.deck=B.deck(Array.from({length:30},(_,i)=>['word'+String.fromCharCode(97+i),null,'뜻'+i]),shuffle,s.worldTwelveDeckSize);B.board(s,shuffle);return s;}
test('Hexaron has its own HP, shield and three one-time threshold attacks',()=>{
 for(const level of ['elementary','middle']){const s=boss(level);assert.equal(s.bossHp,level==='middle'?400:320);B.damage(s,s.bossMaxHp*.8);assert.equal(s.w12ThresholdQueue,3);B.advance(s,20000,shuffle);assert.equal(s.hp,7);assert.equal(s.w12ThresholdQueue,0);assert.equal(s.w12ThresholdPending,false);const hp=s.hp;B.advance(s,10000,shuffle);assert.equal(s.hp,hp);assert.ok(s.w12ShieldMs>=0);}
});
test('Hexaron contact damage, Ice Time pause, board release and held defeat frame',()=>{
 const s=boss('middle');s.iceTimeActive=true;B.answer(s,true,100);B.advance(s,99,shuffle);assert.equal(s.bossHp,400);B.advance(s,1,shuffle);assert.equal(s.bossHp,390);assert.equal(s.elapsed,0);assert.equal(s.iceTimeActive,false);
 B.advance(s,360,shuffle);B.board(s,shuffle);B.damage(s,200);B.advance(s,1,shuffle);s.iceTimeActive=true;const ms=s.w12SkillMs,idle=s.w12IdleMs;B.advance(s,3000,shuffle);assert.equal(s.w12SkillMs,ms);assert.equal(s.w12IdleMs,idle);s.iceTimeActive=false;s.paused=true;const time=s.elapsed;B.advance(s,10000,shuffle);assert.equal(s.elapsed,time);s.paused=false;B.damage(s,999);assert.ok(B.advance(s,540,shuffle).includes('victory'));assert.equal(B.visual(s).frame,2);assert.equal(s.w12ThresholdQueue,0);
});
