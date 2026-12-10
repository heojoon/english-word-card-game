import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import vm from 'node:vm';
const root=new URL('../',import.meta.url);
const source=readFileSync(new URL('crystal-game.js',root),'utf8');
const ctx=vm.createContext({window:{}});
vm.runInContext(readFileSync(new URL('pet-system.js',root),'utf8'),ctx);
const start=source.indexOf('allCharacters=demoState.characters;shopItems=')+'allCharacters=demoState.characters;shopItems='.length;
const catalog=vm.runInContext(source.slice(start,source.indexOf('];',start)+1),ctx);
const slots={weapon:'sword',feet:'boots',head:'helmet',back:'cape',body:'armor',aura:'pants'};
test('six Dragon pieces cost and improve attack by 10%, with pants occupying aura',()=>{
  assert.equal(catalog.filter(i=>i.code.startsWith('dragon_')).length,6);
  for(const [slot,part] of Object.entries(slots)){
    const item=catalog.find(i=>i.code===`dragon_${part}`),base=catalog.find(i=>i.code===`crystal_${part==='pants'?'ring':part}`);
    assert.equal(item.slot,slot);assert.equal(item.price,Math.round(base.price*1.1));
    assert.equal(item.stat_value,Math.round(base.stat_value*1.1));assert.equal(item.stat_key,base.stat_key);
    assert.equal(catalog.filter(i=>i.id===item.id).length,1);assert.ok(existsSync(new URL(item.art_path,root)));
  }
});
test('only all six correct slots activate Dragon, and unrelated aura cannot substitute pants',()=>{
  const c=vm.createContext({selectedCharacter:{},itemById:id=>catalog.find(i=>i.id===id)});
  c.loadout=Object.fromEntries(Object.entries(slots).map(([slot,part])=>[slot,catalog.find(i=>i.code===`dragon_${part}`)?.id]));
  vm.runInContext('const equippedMap=()=>loadout;',c);
  const helper=source.indexOf('  function dragonSetStatus(');
  assert.ok(helper>=0);vm.runInContext(source.slice(helper,source.indexOf('  function ',helper+12)),c);
  assert.equal(vm.runInContext('dragonSetStatus().complete',c),true);
  for(const slot of Object.keys(slots)){
    const id=c.loadout[slot];delete c.loadout[slot];assert.equal(vm.runInContext('dragonSetStatus().complete',c),false);c.loadout[slot]=id;
  }
  c.loadout.aura=catalog.find(i=>i.code==='crystal_ring').id;
  assert.equal(vm.runInContext('dragonSetStatus().complete',c),false);
});
function battle({roll=.0999,pet=null,dragonSet=true,...flags}={}){
  const state={story:true,hp:2,hpMax:3,mp:1,mpMax:3,...flags};
  const effect=ctx.window.WORDORIA_PETS.attach(state,pet,{dragonSet,random:()=>roll});return {state,effect};
}
test('Dragon works without a pet, uses a strict 10% roll, and expires after exactly 3s',()=>{
  const {state,effect}=battle();assert.ok(effect);assert.equal(effect.onCorrect(),true);assert.equal(state.petTimeMs,3000);
  assert.match(state.petNotice,/드래곤/);assert.equal(effect.advance(1000),0);
  assert.equal(effect.onCorrect(),false);assert.equal(state.petTimeMs,2000);
  state.paused=true;assert.equal(effect.advance(500),0);assert.equal(state.petTimeMs,2000);
  state.paused=false;assert.equal(effect.advance(2500),500);assert.equal(state.petTimeMs,0);
  assert.equal(battle({roll:.1}).effect.onCorrect(),false);
  assert.equal(battle({dragonSet:false}).effect,null);
});
test('Dragon respects Story, pause, death, result, Fever and pet coexistence',()=>{
  assert.equal(battle({story:false}).effect,null);
  for(const flags of [{paused:true},{hp:0},{done:true},{fever:true},{feverTransition:true}])assert.equal(battle(flags).effect.onCorrect(),false);
  const {state,effect}=battle({roll:0,pet:{code:'pet_sparktail_fox'}});
  assert.equal(effect.onCorrect(),true);assert.equal(state.hp,3);assert.equal(state.petTimeMs,3000);
  effect.clear();assert.equal(state.petTimeMs,0);
  assert.equal(effect.damage(1),1);assert.equal(state.hp,2);
  const t=battle({roll:0,pet:{code:'pet_mint_sparrow'}});t.effect.onCorrect();t.effect.advance(1000);t.effect.onCorrect();assert.equal(t.state.petTimeMs,2000);
  state.fever=true;effect.advance(100);assert.equal(state.petTimeMs,0);
});
test('runtime attaches set effects even with no owned pet',()=>{
  const initialize=source.slice(source.indexOf('  function initializeBattlePet('),source.indexOf('  function petAnswerHintMarkup('));
  assert.match(initialize,/dragonSet:dragonSetStatus\(\)\.complete/);
  assert.doesNotMatch(initialize,/if\(!pet\|\|!itemOwned\(pet\)\)return/);
});
test('hidden crystal king initializes Dragon and freezes the actual countdown at contact',()=>{
  const entry=source.slice(source.indexOf('  async function startWorldFiveHidden('),source.indexOf('  function prepareHiddenKingBoard('));
  assert.match(entry,/initializeBattlePet\(\)/);
  const hidden=source.slice(source.indexOf('  function hiddenKingPick('),source.indexOf('  function renderHiddenKing('));
  assert.match(hidden,/petEffects\?\.onCorrect\(\)/);
  const {state,effect}=battle({roll:0});effect.onCorrect();
  Object.assign(state,{hiddenKind:'king',elapsed:0,storyTimeLimit:300000,petEffects:effect});
  const c=vm.createContext({run:state,$:()=>null,document:{querySelector:()=>null},royalSlimeTime:()=>'',refreshPetBattleFeedback(){}});
  const start=source.indexOf('  function advanceWorldFiveHidden(');
  vm.runInContext(source.slice(start,source.indexOf('  function hiddenKingPick(',start)),c);
  c.advanceWorldFiveHidden(1000);assert.equal(state.elapsed,0);assert.equal(state.petTimeMs,2000);
  c.advanceWorldFiveHidden(2500);assert.equal(state.elapsed,500);
});
test('World 2 freezes beam and blind clocks while preserving correct contact feedback',()=>{
  const c=vm.createContext({window:{}});vm.runInContext(readFileSync(new URL('guardian-boss.js',root),'utf8'),c);
  const g=c.window.WORDORIA_GUARDIAN;
  const s={...g.reset(),hp:3,correct:0,index:0};
  Object.assign(s,{guardianPhase:'beam-charge',guardianRemaining:600,guardianBlindMs:1000});
  assert.equal(g.advance(s,1000,Math.random,0).length,0);assert.equal(s.guardianRemaining,600);assert.equal(s.guardianBlindMs,1000);
  g.advance(s,100,Math.random,100);assert.equal(s.guardianRemaining,500);assert.equal(s.guardianBlindMs,900);
  Object.assign(s,{guardianPhase:'idle',guardianBlindMs:0});g.answer(s,true,100);
  assert.ok(g.advance(s,100,Math.random,0).includes('hit'));assert.equal(s.bossHp,59);
});
