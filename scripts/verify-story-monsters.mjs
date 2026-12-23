import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const source=readFileSync(new URL('../crystal-game.js',import.meta.url),'utf8');
function extract(start,end){const i=source.indexOf(start),j=source.indexOf(end,i);assert.ok(i>=0&&j>i,start);return source.slice(i,j);}
const monsters=[
  {name:'World 8',chapter:11,flags:{wedgeMob:true},css:'ashen-wedge-soldier-mob'},
  {name:'World 9 basic',chapter:12,flags:{trainingDummyVariant:'basic'},css:'training-dummy-basic'},
  {name:'World 9 advanced',chapter:12,flags:{trainingDummyVariant:'advanced'},css:'training-dummy-advanced'},
  {name:'World 10',chapter:13,flags:{starlightScout:true},css:'starlight-scout-mob'},
];
function battle(monster,reduced=false){
  let now=0;const pending=[],events=[],node={textContent:'',classList:{add(){}}};
  const c=vm.createContext({run:{story:true,spelling:true,...monster.flags,index:0,correct:0,hp:3,mp:1,iceTimeActive:true,timeStopped:true,
    question:{entry:['apple','n','fruit'],answer:'p',choices:['a','p','c','d'],hidden:[1],prompt:'a_ple',meaning:'fruit'},deck:Array(40).fill({}),storyTimeLimit:240000,elapsed:0},
    selectedCharacter:{class:'warrior'},performance:{now:()=>now},reducedMotion:()=>reduced,battleContactDelay:()=>reduced?150:420,
    setTimeout(fn,delay){pending.push({fn,at:now+delay});return pending.length;},
    document:{querySelectorAll:()=>[],dispatchEvent:event=>events.push({kind:event.detail.kind,at:now})},CustomEvent:class{constructor(name,data){Object.assign(this,data);}},$:()=>node,
    render(){},persistStoryBattleVitals(){},setHeroAttackTravel(){},speak(){},consumePugilistWeavingStep:()=>false,
    continueAfterFeedback(){c.run.index++;c.run.locked=false;},finishBattle(){c.run.done=true;}});
  vm.runInContext(extract('  function crystalSpiderSchedule(','  function crystalSpiderWrongAnswer('),c);
  vm.runInContext(extract('  function worldEightCommonMonster(','  function blackrootSpriteStyle('),c);
  vm.runInContext(extract('  function answerStorySpelling(','  function renderBattle('),c);
  c.advance=ms=>{const end=now+ms;for(let i=0;i<1000;i++){pending.sort((a,b)=>a.at-b.at);if(!pending.length||pending[0].at>end){now=end;return;}const job=pending.shift();now=job.at;job.fn();}throw Error('Timer did not settle');};
  c.events=events;return c;
}

test('ordinary monster selection excludes bosses and other worlds',()=>{
  const c=battle(monsters[0]);
  for(const chapter of [10,11,12,13,14])for(let n=1;n<=43;n++){
    const s={story:true,storyChapter:chapter,storyNumber:n};
    assert.equal(c.worldEightCommonMonster(s),chapter===11&&![15,30].includes(n));
    assert.equal(c.worldNineTrainingDummyVariant(s),chapter===12&&n<=30&&![15,30].includes(n)?n<15?'basic':'advanced':'');
    assert.equal(c.worldTenCommonMonster(s),chapter===13&&![20,40,43].includes(n));
    s.story=false;
    assert.equal(c.worldEightCommonMonster(s),false);assert.equal(c.worldNineTrainingDummyVariant(s),'');assert.equal(c.worldTenCommonMonster(s),false);
  }
  for(const n of [-1,0,1.5,44])assert.equal(c.worldTenCommonMonster({story:true,storyChapter:13,storyNumber:n}),false);
});

test('ordinary spelling enemies damage once at contact, release Ice Time and retain wrong questions',()=>{
  for(const monster of monsters)for(const reduced of [false,true]){
    const c=battle(monster,reduced),contact=reduced?90:240,q=c.run.question;
    c.answerStorySpelling(0);c.answerStorySpelling(0);
    assert.equal(c.run.hp,3,monster.name);assert.equal(c.run.spiderAttacking,true);assert.equal(c.run.iceTimeActive,false);
    c.advance(contact-1);assert.equal(c.run.hp,3);c.advance(1);assert.equal(c.run.hp,2);assert.equal(c.events.length,1);
    c.advance(300);assert.equal(c.run.locked,false);assert.equal(c.run.spiderAttacking,false);assert.equal(c.run.question,q);assert.equal(c.run.index,0);
  }
});

test('ordinary spelling enemies hold the down state before advancing exactly once',()=>{
  for(const monster of monsters)for(const reduced of [false,true]){
    const c=battle(monster,reduced),contact=reduced?150:420;
    c.answerStorySpelling(1);c.answerStorySpelling(1);assert.equal(c.run.correct,1);assert.equal(c.run.hp,3);
    c.advance(contact-1);assert.equal(c.events.length,0);c.advance(1);assert.equal(c.events[0].kind,'success');
    c.advance(reduced?100:300);assert.equal(c.run.attack,true);assert.equal(c.run.index,0);
    c.advance(1000);assert.equal(c.run.attack,false);assert.equal(c.run.index,1);
  }
});

test('pause freezes contact and stopped or replaced battles discard pending callbacks',()=>{
  for(const monster of monsters){
    const c=battle(monster);c.answerStorySpelling(0);c.advance(100);c.run.paused=true;c.run.pausedAt=100;
    c.advance(1000);assert.equal(c.run.hp,3);c.run.spiderPausedMs=1000;c.run.paused=false;
    c.advance(139);assert.equal(c.run.hp,3);c.advance(1);assert.equal(c.run.hp,2);
    for(const stop of ['timeoutPending','done','replacement'])for(const answer of [0,1]){
      const b=battle(monster);b.answerStorySpelling(answer);const old=b.run;
      if(stop==='replacement')b.run={hp:3,index:0};else b.run[stop]=true;
      b.advance(2000);assert.equal(b.run.hp,3);assert.equal(b.run.index,0);assert.equal(b.events.length,0);assert.equal(old.hp,3);
    }
  }
});

test('spelling renderer selects each ordinary variant and preserves the boss route',()=>{
  for(const monster of monsters){
    const c=battle(monster);
    Object.assign(c,{stages:{stage:{storyChapter:monster.chapter,name:monster.name}},selectedStage:'stage',esc:String,
      battleHeroMarkup:()=>'',passiveBannerMarkup:()=>'',storyVitalsMarkup:()=>'',iceTimeEffectMarkup:()=>'',eagleEyeEffectMarkup:()=>'',storyBattleActions:()=>''});
    vm.runInContext(extract('  function renderStorySpellingBattle(','  function answerWorldNineBossSpelling('),c);
    c.worldNineBossMarkup=()=>'<div class="boss-sentinel"></div>';
    assert.ok(c.renderStorySpellingBattle().includes(monster.css),monster.name);
    c.run.trainingBoss=true;const html=c.renderStorySpellingBattle();assert.ok(html.includes('boss-sentinel'));assert.ok(!html.includes(monster.css));
  }
});
