import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const source=read('crystal-game.js');
function load(env,...names){
  vm.createContext(env);
  for(const name of names){
    const start=source.indexOf(`  function ${name}(`);
    assert.ok(start>=0,name);
    const end=source.indexOf('\n  function ',start+10);
    vm.runInContext(source.slice(start,end),env);
  }
  return env;
}

test('World 12 A/B/C clear shows the fever intro and moles before question rendering',()=>{
  for(const type of ['A','B','C']){
    const env=load({run:{story:true,spelling:type!=='B',feverTransition:true},
      renderStorySpellingBattle(){throw Error('Question screen must not render after clear');},
      renderFeverBattle:()=>'<moles>'},'renderFeverIntro','renderBattle');
    assert.match(env.renderBattle(),/FEVER TIME!/);
    env.run.feverTransition=false;env.run.fever=true;env.run.moleFever=true;
    assert.equal(env.renderBattle(),'<moles>');
  }
});

test('World 12 correct choice speaks immediately before rebuilding the battle screen',()=>{
  for(const mode of ['en-ko','ko-en','spelling']){
    const events=[],pending=[];
    const env=load({run:{story:true,worldTwelveEnemy:'depot-sentry',correct:0,
      question:{entry:['crystal','n','수정'],mode,choices:['yes','no'],answer:'yes'}},
      selectedCharacter:{class:'warrior'},performance:{now:()=>100},
      document:{querySelectorAll:()=>[],dispatchEvent(){}},
      $:()=>({classList:{add(){}},textContent:''}),
      speak:text=>events.push(['speech',text]),render:()=>events.push(['render']),
      setHeroAttackTravel(){},battleContactDelay:()=>300,reducedMotion:()=>false,
      crystalSpiderSchedule:fn=>pending.push(fn),setTimeout(){},
      continueAfterFeedback(){env.run.index=1;},
    },'answerStorySpelling');
    env.answerStorySpelling(0);
    assert.deepEqual(events,[['speech','crystal'],['render']]);
    assert.equal(env.run.correct,1);
    env.answerStorySpelling(0);
    assert.equal(events.length,2,'locked answers must not repeat speech');
    pending.at(-1)();assert.equal(env.run.index,1);
  }
});

test('World 12 matching stages retain their single animated enemy',()=>{
  const env=load({run:{worldTwelveEnemy:'depot-sentry',worldTwelveBonus:true},
    worldTwelveMonsterMarkup:()=>'<animated-enemy>'},'crystalSpiderMobsMarkup');
  assert.equal(env.crystalSpiderMobsMarkup(),'<animated-enemy>');
});

test('World 12 CSS overrides the shared square cells and uses all three idle frames',()=>{
  const css=read('world-twelve.css'),shared=read('crystal-game.css');
  const sharedSelector='.arena .enemy.story-mob.crystal-spider-mob';
  const specific='.arena.world-twelve-battle .enemy.story-mob.crystal-spider-mob.world-twelve-single';
  const classes=s=>(s.match(/\.[\w-]+/g)||[]).length;
  assert.ok(shared.includes(sharedSelector+'{width:102px;height:102px'));
  assert.ok(classes(specific)>classes(sharedSelector));
  assert.ok(css.includes(specific+'{right:0;bottom:18px;width:216px;height:180px'));
  assert.ok(css.includes(specific+'{width:192px;height:160px}'));
  for(const id of ['depot-sentry','pulley-automaton','resonance-wisp']){
    const manifest=JSON.parse(read(`assets/monsters/world-12/${id}/${id}-sd-idle-strip.json`));
    assert.equal(216/180,manifest.frameWidth/manifest.frameHeight);
    assert.equal(192/160,manifest.frameWidth/manifest.frameHeight);
    assert.equal(manifest.frameCount,3);
  }
  assert.match(css,/\.world-twelve-mob \.spider-idle-strip\{[^}]*background-size:300% 100%;[^}]*steps\(2,end\)/);
});

test('mole timeout completes the stage exactly through the fever result path',()=>{
  const finished=[];
  const env=load({window:{},run:{elapsed:900,storyTimeLimit:1000,deck:[{entry:['crystal','n','수정']}]},
    render(){},finishBattle:(...args)=>finished.push(args)},'advanceWorldTwelveMoles');
  vm.runInContext(read('world-twelve-fever.js'),env);
  env.window.WORDORIA_WORLD_TWELVE_FEVER.start(env.run);
  env.advanceWorldTwelveMoles(100);
  assert.equal(env.run.elapsed,1000);
  assert.deepEqual(finished,[[true,'fever-complete']]);
});
