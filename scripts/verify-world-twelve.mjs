import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import vm from 'node:vm';

const context={window:{}};vm.createContext(context);
vm.runInContext(readFileSync(new URL('../world-twelve-content.js',import.meta.url),'utf8'),context);
vm.runInContext(readFileSync(new URL('../world-twelve.js',import.meta.url),'utf8'),context);
const world=context.window.WORDORIA_WORLD_TWELVE;
vm.runInContext(readFileSync(new URL('../world-eleven-content.js',import.meta.url),'utf8'),context);
const pools=context.window.WORDORIA_WORLD_ELEVEN_CONTENT.levels;

test('44 ordered stages use internal chapter15 and shared record names',()=>{
  assert.equal(world.stages.length,44);assert.equal(world.world().number,15);
  assert.equal(world.world().displayNumber,'12');
  for(const level of ['elementary','middle'])for(let n=1;n<=44;n++){
    const stage=world.stage(n,level,pools);
    assert.equal(stage.storyChapter,15);assert.equal(stage.storyNumber,n);
    assert.equal(stage.recordName,`스토리 12장 ${n} · 흰재 분지의 여섯 받침`);
    assert.equal(stage.questionCount,level==='elementary'?20:30);
    assert.ok(stage.words.length>=4);
    assert.equal(world.stages[n-1].prerequisite,n===1?'story-ch11-44':`story-ch12-${n-1}`);
  }
});
test('ordinary and bonus question types follow both learning versions',()=>{
  for(let n=1;n<=44;n++)for(const level of ['elementary','middle']){
    const stage=world.stage(n,level,pools);
    if([12,24,44].includes(n)){assert.equal(stage.questionType,level==='elementary'?'B':'C');continue;}
    assert.equal(stage.questionType,n%2?'A':level==='elementary'?'B':'C');
    assert.equal(stage.questionTimeMs*stage.questionCount,180000);
    assert.equal(Boolean(stage.worldTwelveBonus),true);
    assert.equal(Boolean(stage.worldTwelveEnemy),true);
  }
});
test('map is top to bottom and every battle asset exists',()=>{
  const map=world.world();assert.equal(map.positions.length,44);
  assert.deepEqual(Array.from(map.parts,p=>p.positions.length),[24,20]);
  for(const part of map.parts){
    assert.ok(existsSync(new URL('../'+part.art,import.meta.url)));
    for(let n=1;n<part.positions.length;n++)assert.ok(parseFloat(part.positions[n][1])>parseFloat(part.positions[n-1][1]));
  }
  assert.deepEqual(Array.from(world.stages.filter(stage=>stage.worldTwelveBoss),stage=>[stage.number,stage.worldTwelveBoss]),[[12,'bran'],[24,'selka'],[44,'hexaron']]);
  const metadata=JSON.parse(readFileSync(new URL('../assets/story/chapter-12-six-pillars-extension-map.png.generation.json',import.meta.url),'utf8'));
  assert.equal(metadata.stageCount,20);
  assert.equal(metadata.waypointCentersPx.length,20);
  map.parts[1].positions.forEach((position,index)=>position.forEach((coordinate,axis)=>{
    const actualPercent=metadata.waypointCentersPx[index][axis]/metadata.actualDimensions[axis]*100;
    assert.ok(Math.abs(parseFloat(coordinate)-actualPercent)<.01);
  }));
  assert.match(readFileSync(new URL('../world-twelve.css',import.meta.url),'utf8'),/\.story-world-map-15\{aspect-ratio:1\/3/);
  for(const id of ['depot-sentry','pulley-automaton','resonance-wisp'])for(const action of ['idle','attack','hit']){
    const root=new URL(`../assets/monsters/world-12/${id}/`,import.meta.url);
    const manifest=JSON.parse(readFileSync(new URL(`${id}-sd-${action}-strip.json`,root)));
    assert.equal(manifest.frameCount,3);assert.ok(existsSync(new URL(manifest.image,root)));
    if(action==='attack')assert.equal(manifest.frames[1].hit,true);
  }
});
test('each learning version has all seven narrative scenes',()=>{
  for(const level of ['elementary','middle'])for(const phase of ['Prologue','MidbossStart','MidbossEnd','SelkaStart','SelkaEnd','BossStart','BossEnd']){
    const lines=world.story(level,phase);assert.ok(lines.length>2);
    assert.ok(lines.every(line=>line.speaker&&line.text));
  }
});

const runtime=readFileSync(new URL('../crystal-game.js',import.meta.url),'utf8');
function extract(name){const start=runtime.indexOf(`  function ${name}(`);assert.ok(start>=0);const end=runtime.indexOf('\n  function ',start+10);return runtime.slice(start,end);}
test('new ordinary and boss renderers support actual level-specific questions',()=>{
  const env={window:context.window,selectedStage:'stage',stages:{},run:{},esc:String,deployedAssetUrl:x=>x,
    royalSlimeTime:x=>String(x),battleHeroMarkup:()=>'',passiveBannerMarkup:()=>'',storyVitalsMarkup:()=>'',
    iceTimeEffectMarkup:()=>'',eagleEyeEffectMarkup:()=>'',storyBattleActions:()=>'',reducedMotion:()=>false,
    battleContactDelay:()=>300,performance:{now:()=>100},sniperTargetMarkup:()=>'',eaglePairHintMarkup:()=>''};
  vm.createContext(env);
  vm.runInContext(readFileSync(new URL('../world-twelve-boss.js',import.meta.url),'utf8'),env);
  for(const name of ['worldTwelveMonsterStyle','worldTwelveMonsterMarkup','worldTwelveSpriteStyle','worldTwelveSkillMarkup','renderWorldTwelveBattle'])vm.runInContext(extract(name),env);
  for(const level of ['elementary','middle'])for(const n of [1,2,8,12,20,24,25,43,44]){
    const stage=world.stage(n,level,pools);env.stages.stage=stage;
    const boss=stage.worldTwelveBoss;
    env.run={story:true,hp:3,mp:1,index:0,correct:0,elapsed:0,deck:[],storyTimeLimit:180000,worldTwelveEnemy:stage.worldTwelveEnemy};
    if(boss){Object.assign(env.run,env.window.WORDORIA_WORLD_TWELVE_BOSS.reset(boss,level,5));env.run.deck=env.window.WORDORIA_WORLD_TWELVE_BOSS.deck(stage.words,a=>a.slice(),stage.questionCount);env.window.WORDORIA_WORLD_TWELVE_BOSS.board(env.run,a=>a.slice());}
    else{env.run.deck=stage.words.slice(0,stage.questionCount);env.run.question={mode:stage.questionType==='C'?'spelling':'en-ko',prompt:'test',answer:'e',choices:['e','a','b','c'],hidden:[1],meaning:'시험'};}
    const html=env.renderWorldTwelveBattle();assert.ok(html.includes('world-twelve-battle'));
    if(stage.worldTwelveBonus)assert.ok(html.includes('world-twelve-single'));
    if(boss&&level==='elementary')assert.ok(html.includes('data-action="story-pick"'));
    if(boss&&level==='middle')assert.ok(html.includes('data-action="answer"'));
  }
});

test('World12 uses mole fever for both levels without roulette',()=>{
  const env={run:{story:true},stages:{},selectedStage:'stage',learningLevel:()=>env.level};vm.createContext(env);vm.runInContext(extract('storyRouletteEligible'),env);
  for(const level of ['elementary','middle'])for(let n=1;n<=44;n++){
    env.level=level;env.stages.stage=world.stage(n,level,pools);env.run.worldTwelveBoss=env.stages.stage.worldTwelveBoss;
    assert.equal(env.storyRouletteEligible(),false);
  }
});

test('spirit pet hints recognize World12 matching and spelling bosses',()=>{
  const env={window:{}};vm.createContext(env);vm.runInContext(readFileSync(new URL('../pet-system.js',import.meta.url),'utf8'),env);
  for(const spelling of [false,true]){
    const state={story:true,guardian:true,worldTwelveBoss:'bran',spelling,hp:3,matchEn:[{id:7,entry:['hello','단어','안녕']}],matched:new Set(),question:spelling?{answer:'e',choices:['e','a','b','c']}:undefined};
    const pet=env.window.WORDORIA_PETS.attach(state,{code:'pet'},{random:()=>0});
    assert.ok(pet.onQuestion());assert.ok(state.petHint);
    if(!spelling)assert.equal(state.petHint.pairId,7);
  }
});
