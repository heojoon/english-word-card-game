import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, existsSync, readdirSync} from 'node:fs';
import vm from 'node:vm';

const root = new URL('../', import.meta.url);
const source = readFileSync(new URL('crystal-game.js', root), 'utf8');
const context = vm.createContext({window: {}});
vm.runInContext(readFileSync(new URL('pet-system.js', root), 'utf8'), context);
const start = source.indexOf('allCharacters=demoState.characters;shopItems=') + 'allCharacters=demoState.characters;shopItems='.length;
const catalog = vm.runInContext(source.slice(start, source.indexOf('];', start) + 1), context);
const parts = ['sword','staff','armor','helmet','boots','cape','ring'];
const baseLoadout = {weapon:'sword',body:'armor',head:'helmet',feet:'boots',back:'cape',aura:'ring'};

test('seven Crystal offers cost and improve attack by 20%, rounded to integer, without class restrictions', () => {
  assert.equal(catalog.filter(i=>i.code.startsWith('crystal_')).length, 7);
  for(const part of parts){
    const item=catalog.find(i=>i.code===`crystal_${part}`),base=catalog.find(i=>i.code===`infinity_${part}`);
    assert.ok(item,part);
    assert.equal(item.price,Math.round(base.price*1.2));
    assert.equal(item.stat_value,Math.round(base.stat_value*1.2));
    assert.equal(item.stat_key,base.stat_key);
    assert.equal(item.slot,base.slot);
    assert.equal(item.rarity,'rare');assert.equal(item.stars,3);
    assert.equal(catalog.filter(i=>i.id===item.id).length,1);
    assert.ok(existsSync(new URL(item.art_path,root)));
    assert.match(item.description,/체력 \+50/);
    assert.ok(!item.required_class);
  }
});

function combat(loadout=baseLoadout){
  const ctx=vm.createContext({shopItems:catalog,selectedCharacter:{class:'mage'},stats:()=>({level:1}),characterDef:()=>({stats:{hp:2,mp:2,atk:3,luk:1},growth:{hp:5,mp:5,atk:5,luk:5}})});
  ctx.selectedCharacter.equipped_items=Object.fromEntries(Object.entries(loadout).map(([slot,part])=>[slot,catalog.find(i=>i.code===`crystal_${part}`)?.id||-1]));
  vm.runInContext('const itemById=id=>shopItems.find(i=>String(i.id)===String(id)); const slotFor=i=>i.slot;',ctx);
  vm.runInContext(source.slice(source.indexOf('  function equippedMap('),source.indexOf('  function portrait(')),ctx);
  const helper=source.indexOf('  function crystalSetStatus(');
  vm.runInContext(source.slice(helper>=0?helper:source.indexOf('  function combatStats('),source.indexOf('  function bossAttackSteps(')),ctx);
  return {ctx,stats:()=>vm.runInContext('combatStats(1)',ctx)};
}

test('either weapon completes six slots and grants exactly 50 HP; missing or mixed pieces do not',()=>{
  for(const weapon of ['sword','staff']){
    const {ctx,stats}=combat({...baseLoadout,weapon});
    assert.equal(stats().bonus.hp,50);assert.equal(stats().hp,150);
    assert.equal(Math.floor(stats().hp/50),3);
    for(const slot of Object.keys(baseLoadout)){
      const saved=ctx.selectedCharacter.equipped_items[slot];
      delete ctx.selectedCharacter.equipped_items[slot];assert.equal(stats().bonus.hp,0,slot);
      ctx.selectedCharacter.equipped_items[slot]=catalog.find(i=>i.code==='infinity_'+baseLoadout[slot]).id;
      assert.equal(stats().bonus.hp,0,`mixed ${slot}`);
      ctx.selectedCharacter.equipped_items[slot]=saved;
    }
    ctx.selectedCharacter.equipped_items=JSON.stringify(ctx.selectedCharacter.equipped_items);
    assert.equal(stats().bonus.hp,50,'persisted JSON loadout');
  }
});

test('inventory ownership alone and placing a Crystal item into the wrong slot cannot complete the set',()=>{
  const {ctx,stats}=combat();
  ctx.selectedCharacter.equipped_items.pet=ctx.selectedCharacter.equipped_items.head;
  delete ctx.selectedCharacter.equipped_items.head;
  assert.equal(stats().bonus.hp,0);
  ctx.selectedCharacter.equipped_items={};assert.equal(stats().bonus.hp,0);
});

test('set changes affect max HP while preserving current HP and clamp HP on removal',()=>{
  const {ctx}=combat();
  ctx.storyVitalsCache=new Map([['test',{hp:2,mp:1}]]);
  ctx.storyVitalsKey=()=> 'test';ctx.localStateStorage={getItem:()=>null};
  vm.runInContext(source.slice(source.indexOf('  function storyVitals(){'),source.indexOf('  function saveStoryVitals(')),ctx);
  let vitals=vm.runInContext('storyVitals()',ctx);
  assert.equal(vitals.hpMax,3);assert.equal(vitals.hp,2,'no free healing on equip');
  ctx.storyVitalsCache.set('test',{hp:3,mp:1});
  delete ctx.selectedCharacter.equipped_items.aura;
  vitals=vm.runInContext('storyVitals()',ctx);
  assert.equal(vitals.hpMax,2);assert.equal(vitals.hp,2,'clamp after unequip');
});

test('remote catalog migration matches every guest offer',()=>{
  const folder=new URL('supabase/migrations/',root);
  const file=readdirSync(folder).find(f=>f.endsWith('_add_crystal_rare_equipment.sql'));
  assert.ok(file,'missing Crystal migration');
  const sql=readFileSync(new URL(file,folder),'utf8');
  for(const item of catalog.filter(i=>i.code.startsWith('crystal_'))){
    const row=sql.split('\n').find(line=>line.includes(`('${item.code}',`));
    assert.ok(row?.includes(`'avatar', ${item.price},`),item.code);
    assert.ok(row.includes(`false, true, '${item.slot}', 'rare', 3, 'atk', ${item.stat_value}, '${item.art_path}'`),item.code);
  }
  assert.match(sql,/on conflict \(code\) do update/i);
  assert.match(sql,/substring\(v_stage from '\^스토리 \[0-9\]\+\[A-Z\]\?장 \(\[0-9\]\+\)'\)/);
  assert.match(sql,/greatest\(1,least\(3,v_stage_number-1\)\)/);
  for(const guard of ['for update', 'auth.uid() is distinct from v_owner', 's.character_id=p_character_id and s.cleared and s.treasure_claimed', 'story item already claimed'])assert.ok(sql.includes(guard),guard);
});

test('Crystal joins Unique reward chests, without leaking into normal or special-world pools',()=>{
  const ctx=vm.createContext({shopItems:catalog});
  const start=source.indexOf('  function storyRewardCandidates(');
  assert.ok(start>=0,'missing reward pool helper');
  vm.runInContext(source.slice(start,source.indexOf('  async function claimStoryItemReward(',start)),ctx);
  const codes=(rarity,special)=>Array.from(vm.runInContext(`storyRewardCandidates('${rarity}',${special}).map(i=>i.code)`,ctx));
  const high=codes('unique',false);
  for(const part of parts)assert.ok(high.includes(`crystal_${part}`));
  for(const code of high.filter(c=>!c.startsWith('crystal_')))assert.equal(catalog.find(i=>i.code===code).rarity,'unique');
  assert.ok(codes('normal',false).every(c=>!c.startsWith('crystal_')));
  assert.ok(codes('unique',true).every(c=>!c.startsWith('crystal_')));
  ctx.shopItems=[...catalog,{...catalog.find(i=>i.code==='crystal_sword'),code:'crystal_sword',active:false,id:900},{code:'crystal_fake',category:'avatar',slot:'weapon',rarity:'rare'}];
  const eligible=vm.runInContext("storyRewardCandidates('unique',false)",ctx);
  assert.ok(!eligible.some(i=>i.id===900||i.code==='crystal_fake'));
});
