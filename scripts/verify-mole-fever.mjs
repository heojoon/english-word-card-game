import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

function api(){
  const ctx=vm.createContext({window:{}});
  vm.runInContext(readFileSync(new URL('../mole-fever.js',import.meta.url),'utf8'),ctx);
  return ctx.window.WORDORIA_MOLE_FEVER;
}
test('speed follows bonus duration boundaries, independent of the original stage clock',()=>{
  const m=api(),s=m.create(120000,180000);
  for(const [now,speed] of [[120000,0],[137999,0],[138000,1],[156000,2],[174000,3],[180000,3]])
    assert.equal(m.speed(s,now).index,speed);
  assert.equal(s.duration,60000);
});
test('only a live mole pays once and expired moles cannot pay',()=>{
  const m=api(),s=m.create(10000,20000);
  m.advance(s,10000,()=>0);
  const first=s.holes[0];assert.ok(first);
  assert.equal(m.catch(s,0,first.id,10000),true);
  assert.equal(m.catch(s,0,first.id,10000),false);
  assert.equal(s.collected,1);
  m.advance(s,11100,()=>0);
  const next=s.holes.find(x=>x&&!x.caught);assert.ok(next);
  assert.equal(m.catch(s,s.holes.indexOf(next),next.id,next.expiresAt),false);
  assert.equal(s.collected,1);
});

const source=readFileSync(new URL('../crystal-game.js',import.meta.url),'utf8');
function runtime(){
  const nodes=new Map(),calls=[];
  const c=vm.createContext({window:{WORDORIA_MOLE_FEVER:api()},run:{story:true,worldTwelveNormal:true,elapsed:120000,storyTimeLimit:180000,mobs:[],deck:[],correct:30},
    stages:{stage:{storyChapter:15}},selectedStage:'stage',selectedCharacter:{class:'mage'},
    performance:{now:()=>0},Math,render(){},speak(){},emitAudio(){},reducedMotion:()=>true,
    document:{querySelector:()=>null,dispatchEvent(){}},CustomEvent:class{},$:id=>nodes.get(id),
    timerId:null,nextTimer:null,clearInterval(){},setInterval:fn=>{c.frame=fn;return 1;},setTimeout:fn=>{c.intro=fn;return 1;},
    updateEnemyApproach(){},storyRouletteEligible:()=>false,finishBattle:(...args)=>calls.push(args),
  });
  for(const [start,end] of [['  function advanceMoleFever(){','  function continueAfterFeedback(){'],['  function advanceFeverCrystals(){','  function collectFeverCrystal('],['  function tick()','  function pauseActionsMarkup(']]){
    const a=source.indexOf(start);assert.ok(a>=0);vm.runInContext(source.slice(a,source.indexOf(end,a)),c);
  }
  return Object.assign(c,{calls,nodes});
}

test('mole hit shows a distinct face and plays once; spawn cue only follows a new mole',()=>{
  const c=runtime(),sounds=[];
  c.esc=value=>String(value);
  c.emitAudio=id=>sounds.push(id);
  c.run.moleFever=c.window.WORDORIA_MOLE_FEVER.create(120000,180000);
  c.run.fever=true;
  c.advanceMoleFever();
  assert.deepEqual(sounds,['MOLE_APPEAR']);
  c.advanceMoleFever();
  assert.equal(sounds.length,1);
  const hole=c.run.moleFever.holes.findIndex(Boolean),id=c.run.moleFever.holes[hole].id;
  assert.doesNotMatch(c.renderMoleFever(),/mole-dizzy/);
  c.collectMole(hole,id);c.collectMole(hole,id);
  assert.deepEqual(sounds,['MOLE_APPEAR','MOLE_HIT']);
  assert.match(c.renderMoleFever(),/mole-dizzy/);
  assert.match(c.renderMoleFever(),/아이코~/);
  assert.equal(c.run.feverCollected,1);
  c.run.paused=true;c.collectMole(hole,id);
  assert.equal(sounds.length,2);
});
test('real runtime freezes intro and pause; uses only remaining time for normal and boss fever',()=>{
  for(const boss of [false,true]){
    const c=runtime();c.run.worldTwelveBoss=boss?'bran':null;c.run.worldTwelveNormal=!boss;
    c.beginFeverIntro();assert.equal(c.run.worldTwelveBonusStarted,true);
    c.tick();c.performance.now=()=>1000;c.frame();assert.equal(c.run.elapsed,120000);
    c.intro();assert.equal(c.run.moleFever.duration,60000);
    const hole=c.run.moleFever.holes.findIndex(Boolean),id=c.run.moleFever.holes[hole].id;
    c.collectMole(hole,id);assert.equal(c.run.feverCollected,1);
    c.run.paused=true;c.performance.now=()=>2000;c.frame();assert.equal(c.run.elapsed,120000);
    c.collectMole(hole,id);assert.equal(c.run.feverCollected,1);
    c.run.paused=false;c.tick();c.performance.now=()=>62000;c.frame();
    assert.equal(c.run.elapsed,180000);assert.deepEqual(Array.from(c.calls[0]),[true,'fever-complete']);
  }
});
test('all World 12 clear routes open fever, while boss settlement forwards the caught count',async()=>{
  const c=runtime();
  let opened=0;c.beginFeverIntro=()=>{opened++;};
  const a=source.indexOf('  async function finishBattle(');
  vm.runInContext(source.slice(a,source.indexOf('  async function saveBattleResult(',a)),c);
  for(const boss of [false,true]){
    c.run.worldTwelveNormal=!boss;c.run.worldTwelveBoss=boss?'bran':null;
    await c.finishBattle(true,'complete');
  }
  assert.equal(opened,2);
  const b=source.indexOf('  async function saveWorldTwelveBossResult(');
  vm.runInContext(source.slice(b,source.indexOf('  function renderKeurusMob(',b)),c);
  Object.assign(c,{localMode:false,dbOnline:true,records:[],player:'tester',stageRecordName:()=> '스토리 12장 22 · 흰재 분지의 여섯 받침',rpc:async(name,args)=>{
    assert.equal(name,'claim_story_world_twelve_boss_reward');assert.equal(args.p_fever_bonus,17);
    return [{game_score_id:1,coins_earned:200,balance:500}];
  }});
  Object.assign(c.run,{bossHp:0,correct:40,storyStageKey:'stage',storyCharacterId:'hero',feverCollected:17});
  await c.saveWorldTwelveBossResult(c.run);assert.equal(c.run.saveError,false);assert.equal(c.run.result.balance,500);
});
test('World 12 intro takes priority over spelling renderer for ordinary and boss battles',()=>{
  const c=runtime(),a=source.indexOf('  function renderBattle(){');
  vm.runInContext(source.slice(a,source.indexOf('\n  function ',a+10)),c);
  c.run.spelling=true;c.run.feverTransition=true;c.run.question=undefined;
  for(const boss of [null,'bran','selka']){
    c.run.worldTwelveBoss=boss;
    assert.match(c.renderBattle(),/CRYSTAL MOLE RUSH/);
  }
});
test('leaving a bonus settles the completed stage and preserves catches',async()=>{
  for(const transition of [false,true]){
    const c=runtime(),a=source.indexOf('  async function finishBattle(');
    vm.runInContext(source.slice(a,source.indexOf('  async function saveBattleResult(',a)),c);
    c.recoverAfterBattle=(battle,clear)=>{assert.equal(clear,true);assert.equal(battle.feverCollected,7);battle.done=true;};
    Object.assign(c.run,{worldTwelveBonusStarted:true,fever:!transition,feverTransition:transition,feverCollected:7});
    await c.finishBattle(false,'leave');assert.equal(c.run.done,true);
  }
});
test('no spawns or catches after deadline, and delayed ticks do not flood the board',()=>{
  const m=api(),s=m.create(0,10000);
  m.advance(s,9000,()=>0);
  assert.equal(s.holes.filter(Boolean).length,1);
  const mole=s.holes.find(Boolean);
  assert.equal(m.catch(s,s.holes.indexOf(mole),mole.id,10000),false);
  m.advance(s,10000,()=>0);
  assert.equal(s.holes.filter(Boolean).length,0);
  const empty=m.create(10000,10000);m.advance(empty,10000,()=>0);
  assert.equal(empty.holes.filter(Boolean).length,0);
});
test('stale inputs cannot catch a replacement in the same hole',()=>{
  const m=api(),s=m.create(0,20000);
  m.advance(s,0,()=>0);const old=s.holes[0];
  m.advance(s,2000,()=>0);assert.notEqual(s.holes[0].id,old.id);
  assert.equal(m.catch(s,0,old.id,2000),false);
});
