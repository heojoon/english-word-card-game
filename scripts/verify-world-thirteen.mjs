import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const root=new URL('../',import.meta.url);
const sandbox=vm.createContext({window:{}});
for(const script of [
  'world-eleven-content.js','world-twelve-content.js','world-twelve.js','world-twelve-boss.js',
  'world-thirteen-content.js','world-thirteen.js',
]){
  vm.runInContext(readFileSync(new URL(script,root),'utf8'),sandbox);
}
const {WORDORIA_WORLD_THIRTEEN:world,WORDORIA_WORLD_TWELVE_BOSS:combat,
  WORDORIA_WORLD_ELEVEN_CONTENT:{levels:pools}}=sandbox.window;
const shuffle=items=>items.slice().reverse();

test('Wind Pass has sequential, shared progression and 44 ordered map positions across two panels',()=>{
  const map=world.world();
  assert.equal(map.name,'바람의 고개');
  assert.equal(map.unlockAfter,15);
  assert.equal(world.stages.length,44);
  assert.equal(map.parts.length,2);
  const [first,second]=map.parts;
  assert.equal(first.positions.length,24);
  assert.equal(second.positions.length,20);
  assert.ok(existsSync(new URL(map.connector.art,root)));
  assert.equal(first.cropBottom,2.5);
  assert.equal(second.cropTop,12.5);
  for(const part of map.parts){
    const {waypoints}=JSON.parse(readFileSync(new URL(part.art+'.generation.json',root),'utf8'));
    const visibleHeight=(100-part.cropTop-part.cropBottom)/100;
    waypoints.forEach((point,index)=>{
      assert.equal(parseFloat(part.positions[index][0]),point.xPercent);
      const restored=parseFloat(part.positions[index][1])*visibleHeight+part.cropTop;
      assert.ok(Math.abs(restored-point.yPercent)<0.000001,'cropping preserves each crystal center');
    });
    assert.ok(existsSync(new URL(part.art,root)));
    for(const [index,position] of part.positions.entries()){
      if(index)assert.ok(parseFloat(position[1])>parseFloat(part.positions[index-1][1]));
    }
  }
  for(const [index,entry] of world.stages.entries()){
    const n=index+1;
    assert.equal(entry.key,`story-ch13-${n}`);
    assert.equal(entry.prerequisite,index?`story-ch13-${index}`:'story-ch12-44');
    assert.equal(entry.part,n<=24?1:2);
    const elementary=world.stage(n,'elementary',pools),middle=world.stage(n,'middle',pools);
    assert.equal(elementary.recordName,`스토리 13장 ${n} · 바람의 고개`);
    assert.equal(elementary.recordName,middle.recordName);
    assert.equal(elementary.questionCount,20);
    assert.equal(middle.questionCount,30);
    assert.equal(elementary.questionType,n%2?'A':'B');
    assert.equal(middle.questionType,n%2?'A':'C');
    assert.equal(elementary.worldTwelveBonus,[8,20].includes(n));
    assert.equal(Boolean(middle.worldThirteenBoss),[22,44].includes(n));
    assert.equal(elementary.words.length,20);
    assert.equal(middle.words.length,30);
    for(const [level,stage,added] of [['elementary',elementary,4],['middle',middle,6]]){
      assert.equal(stage.questionCount*stage.questionTimeMs,180000);
      assert.equal(new Set(stage.words.map(row=>row[0].toLowerCase())).size,stage.questionCount);
      assert.equal(new Set(stage.words.map(row=>row[2])).size,stage.questionCount);
      const baseline=new Set(pools[level][index].words.map(row=>row[0].toLowerCase()));
      assert.ok(stage.words.slice(0,added).every(row=>row[2]));
      assert.ok(stage.words.slice(0,added).filter(row=>!baseline.has(row[0])).length>=added/2);
      if(stage.questionType==='C')assert.ok(stage.words.every(row=>/[a-z]/i.test(row[0].slice(1,-1))));
    }

  }
});

test('moved bosses have their encounter names and ordinary stages regain enemies',()=>{
  assert.equal(world.stages[21].worldThirteenBoss.id,'click');
  assert.equal(world.stages[43].worldThirteenBoss.id,'rasel');
  assert.equal(world.stages[21].name,'검문 자동병기 철컥');
  assert.equal(world.stages[43].name,'중계감독 라셀');
  for(const n of [12,24]){
    assert.equal(world.stages[n-1].kind,'ordinary');
    assert.ok(world.stages[n-1].enemy);
    assert.equal(world.stage(n,'middle',pools).worldTwelveBoss,undefined);
  }
});

test('both boss decks apply damage at contact and hold the last knockdown frame',()=>{
  for(const number of [22,44])for(const level of ['elementary','middle']){
    const stage=world.stage(number,level,pools);
    const battle={...combat.reset(stage.worldTwelveBoss,level,5,stage.worldThirteenBoss.skills),
      elapsed:0,hp:3,correct:0,index:0,deck:combat.deck(stage.words,shuffle,stage.questionCount)};
    combat.board(battle,shuffle);
    if(level==='elementary'){
      const pair=battle.matchEn[0].id;
      assert.equal(combat.pick(battle,'en',pair,220),'selected');
      assert.equal(combat.pick(battle,'ko',pair,220),'correct');
    }else{
      assert.equal(battle.question.choices.length,4);
      assert.equal(combat.answer(battle,true,220),'correct');
    }
    combat.advance(battle,219,shuffle);
    assert.equal(battle.bossHp,battle.bossMaxHp);
    assert.ok(combat.advance(battle,1,shuffle).includes('hit'));
    assert.equal(battle.bossHp,battle.bossMaxHp-5);
    combat.damage(battle,battle.bossHp);
    assert.ok(combat.advance(battle,540,shuffle).includes('victory'));
    assert.equal(combat.visual(battle).frame,2);
    assert.equal(combat.visual(battle).action,'hit');
  }
});

test('story phases and all five transparent sprite manifest references are wired',()=>{
  const enemies=new Set(world.stages.map(stage=>stage.worldThirteenBoss?.id||stage.enemy).filter(Boolean));
  assert.equal(enemies.size,5);
  for(const id of enemies)for(const action of ['idle','attack','hit']){
    const folder=new URL(`assets/monsters/world-13/${id}/`,root);
    const manifest=JSON.parse(readFileSync(new URL(`${id}-sd-${action}-strip.json`,folder),'utf8'));
    const png=readFileSync(new URL(manifest.image,folder));
    assert.equal(png.readUInt32BE(16),manifest.frameWidth*3);
    assert.equal(png.readUInt32BE(20),manifest.frameHeight);
    assert.equal(png[25],6);
    if(action==='attack')assert.equal(manifest.frames[1].hit,true);
    if(action==='hit')assert.equal(manifest.frames[2].hold,true);
  }
  for(const level of ['elementary','middle'])for(const phase of ['Prologue','MidbossStart','MidbossEnd','BossStart','BossEnd']){
    const lines=world.story(level,phase);
    assert.ok(lines.length>2);
    for(const line of lines){
      assert.ok(existsSync(new URL(line.backgroundPath,root)));
      if(line.artPath)assert.ok(existsSync(new URL(line.artPath,root)));
    }
  }
});
