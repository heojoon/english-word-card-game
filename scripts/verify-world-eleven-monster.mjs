import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const source=readFileSync(new URL('../crystal-game.js',import.meta.url),'utf8');
function extract(start,end){const i=source.indexOf(start);assert.ok(i>=0,`Missing ${start}`);return source.slice(i,source.indexOf(end,i));}
function battle(reduced=false){
  let now=0;const jobs=[],events=[];
  const c=vm.createContext({run:{story:true,convoyMob:true,hp:3,index:0,correct:0,mp:1,iceTimeActive:true,timeStopped:true,selectedKo:null,selectedEn:null,matched:new Set(),matchBoard:Array(5).fill({}),matchEn:Array.from({length:5},(_,id)=>({id,entry:['word']})),deck:Array(30).fill({})},
    STORY_QUESTIONS_PER_TURN:5,selectedCharacter:{class:'warrior'},performance:{now:()=>now},reducedMotion:()=>reduced,battleContactDelay:()=>reduced?150:420,
    setTimeout(fn,delay){jobs.push({fn,at:now+delay});return jobs.length;},
    document:{dispatchEvent:e=>events.push({kind:e.detail.kind,at:now})},CustomEvent:class{constructor(name,data){Object.assign(this,data);}},$:()=>null,
    render(){},persistStoryBattleVitals(){},speak(){},equippedMap:()=>({}),itemById:()=>null,
    playQueuedStoryPair:()=>false,queueStorySelection(){},prepareQuestion(){c.prepared=true;},beginFeverIntro(){c.fever=true;},finishBattle(){c.run.done=true;}});
  vm.runInContext(extract('  function storyAttackDuration(','  function syncBGM('),c);
  vm.runInContext(extract('  function crystalSpiderMobsMarkup(','  function bardSchedule('),c);
  vm.runInContext(extract('  function crystalSpiderSchedule(','  function worldEightCommonMonster('),c);
  vm.runInContext(extract('  function worldElevenCommonMonster(','  function worldEightCommonMonster('),c);
  vm.runInContext(extract('  function storyPick(','  function canSkipLocalBossBattle('),c);
  c.advance=ms=>{const end=now+ms;for(let i=0;i<1000;i++){jobs.sort((a,b)=>a.at-b.at);if(!jobs.length||jobs[0].at>end){now=end;return;}const job=jobs.shift();now=job.at;job.fn();}throw Error('unsettled clock');};
  c.pick=(ko,en)=>{c.storyPick({dataset:{side:'ko',id:ko}});c.storyPick({dataset:{side:'en',id:en}});};
  c.events=events;return c;
}
test('all 42 ordinary stages select guard; bosses and other worlds do not',()=>{
  const c=battle();let count=0;
  for(let n=-1;n<=46;n++){const value=c.worldElevenCommonMonster({story:true,storyChapter:14,storyNumber:n});assert.equal(value,n>=1&&n<=44&&![22,44].includes(n));if(value)count++;}
  assert.equal(count,42);
  for(const s of [{story:true,storyChapter:13,storyNumber:1},{storyChapter:14,storyNumber:1},{story:true,storyChapter:14,storyNumber:1.5}])assert.equal(c.worldElevenCommonMonster(s),false);
});
for(const reduced of [false,true]){
  test(`matching reduced=${reduced}: wrong answer thrust deals one damage at contact and releases Ice Time`,()=>{
    const c=battle(reduced),contact=reduced?90:240;c.pick(0,1);assert.equal(c.run.hp,3);assert.equal(c.run.spiderAttacking,true);assert.equal(c.run.iceTimeActive,false);
    c.pick(0,1);c.advance(contact-1);assert.equal(c.run.hp,3);c.advance(1);assert.equal(c.run.hp,2);assert.equal(c.events.length,1);
    c.advance(300);assert.equal(c.run.stunned,false);assert.equal(c.run.index,0);assert.equal(c.run.matched.size,0);
  });
  test(`matching reduced=${reduced}: down frame holds until target removal; five enemies become four`,()=>{
    const c=battle(reduced),contact=reduced?150:420;
    assert.equal((c.crystalSpiderMobsMarkup().match(/convoy-guard-mob/g)||[]).length,5);
    c.pick(0,0);assert.equal(c.run.spiderHitStartedAt,0);assert.equal(c.run.correct,1);assert.equal(c.run.hp,3);
    c.advance(contact-1);assert.equal(c.events.length,0);c.advance(1);assert.equal(c.events[0].kind,'success');
    assert.ok(c.crystalSpiderMobsMarkup().includes('spider-is-hit'));c.advance(50);assert.equal(c.run.pendingDefeat,true);
    c.advance(1000);assert.equal(c.run.pendingDefeat,false);assert.equal((c.crystalSpiderMobsMarkup().match(/convoy-guard-mob/g)||[]).length,4);
  });
}
test('pause freezes pending damage and stale battle callbacks are discarded',()=>{
  const c=battle();c.pick(0,1);c.advance(100);c.run.paused=true;c.advance(1000);assert.equal(c.run.hp,3);
  c.run.spiderPausedMs=1000;c.run.paused=false;c.advance(139);assert.equal(c.run.hp,3);c.advance(1);assert.equal(c.run.hp,2);
  for(const correct of [false,true]){const b=battle();b.pick(0,correct?0:1);b.run={hp:3,index:0};b.advance(2000);assert.equal(b.run.hp,3);assert.equal(b.run.index,0);assert.equal(b.events.length,0);}
});
test('actual matching renderer displays the convoy formation in World 11',()=>{
  const c=battle();
  Object.assign(c,{stages:{fortress:{storyChapter:14,name:'Fortress'}},selectedStage:'fortress',esc:String,
    storyBattleBackgroundClass:()=> 'world-eleven-battle',storyVitalsMarkup:()=>'',iceTimeEffectMarkup:()=>'',eagleEyeEffectMarkup:()=>'',
    battleHeroMarkup:()=>'',passiveBannerMarkup:()=>'',storyBattleActions:()=>'',earnedCoins:()=>0,sniperPairHintAttributes:()=>'',eaglePairHintMarkup:()=>''});
  Object.assign(c.run,{question:{},storyTimeLimit:180000,elapsed:0,matchKo:c.run.matchEn});
  const start=source.indexOf('  function renderBattle('),end=source.indexOf('\n  function ',start+4);
  vm.runInContext(source.slice(start,end),c);
  const html=c.renderBattle();assert.ok(html.includes('world-eleven-battle'));assert.equal((html.match(/convoy-guard-mob/g)||[]).length,5);
  assert.equal((html.match(/data-action="story-pick"/g)||[]).length,10);
});
test('runtime manifests have transparent PNG cells, contact marker and final down hold',()=>{
  const root=new URL('../assets/monsters/world-11/convoy-guard/',import.meta.url);
  for(const [action,count] of [['idle',2],['attack',3],['hit',3]]){
    const m=JSON.parse(readFileSync(new URL(`convoy-guard-sd-${action}-strip.json`,root)));
    const png=readFileSync(new URL(m.image,root));assert.equal(png.readUInt32BE(16),count*320);assert.equal(png.readUInt32BE(20),320);assert.equal(png[25],6);
    assert.equal(m.frameCount,count);assert.equal(m.sourceFrameGapPx,50);assert.deepEqual(m.anchor,{x:.5,y:.975});
    if(action==='attack')assert.equal(m.frames[2].hit,true);
    if(action==='hit'){assert.equal(m.frames[2].name,'complete-down');assert.equal(m.frames[2].hold,true);}
  }
});
