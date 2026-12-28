import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../kingdom.js',import.meta.url),'utf8');
const gameSource=readFileSync(new URL('../crystal-game.js',import.meta.url),'utf8');
const appearanceSource=gameSource.slice(gameSource.indexOf('  function sdHeroClasses('),gameSource.indexOf('  function hallOfFameMarkup('));
const equipmentSource=gameSource.slice(gameSource.indexOf('  const slotFor ='),gameSource.indexOf('  function portrait('));
function setup(account=true){
  const calls=[],timers=new Map(),sync=[],toasts=[],audio=[];let id=0,renders=0,now=Date.now();
  class TestDate extends Date { static now(){return now;} }
  const context=vm.createContext({console,Date:TestDate,document:{getElementById:()=>null,querySelector:()=>null,querySelectorAll:()=>[]},
    setInterval:fn=>{timers.set(++id,fn);return id;},clearInterval:id=>timers.delete(id),
    setTimeout:fn=>{fn();return ++id;},confirm:()=>true});
  vm.runInContext(source,context);
  context.characters=[];
  context.shopItems=[{id:1,code:'warrior_golden_radiance_skin',slot:'skin'},{id:2,code:'mage_starlight_rose_skin',slot:'skin'}];
  vm.runInContext(appearanceSource+equipmentSource,context);
  const member={id:'hero',name:'<img onerror=alert(1)>',class:'warrior',avatar_variant:'male',hp:4,hp_max:4,mp:1,mp_max:1,power:1200};
  const status={balance:1000,remaining:3,kingdom:null,roster:[member],targets:[],history:[],battle:null};
  let response=status;
  const host={account:()=>account,rpc:async(name,args)=>{calls.push({name,args});return typeof response==='function'?response(name,args):response;},
    render(){renders++;},sync:data=>sync.push(data),toast:t=>toasts.push(t),portrait:()=>'',faceThumbnail:c=>`<span data-portrait="${c.avatar_variant}"></span>`,sprite:context.kingdomHeroMarkup,reducedMotion:()=>true,audio:id=>audio.push(id)};
  return {api:context.WORDORIA_KINGDOM,ui:context.WORDORIA_KINGDOM.create(host),calls,timers,sync,toasts,audio,member,status,characters:context.characters,
    response:value=>{response=value;},document:context.document,renderCount:()=>renders,time:()=>now,setTime:value=>{now=value;}};
}
test('loot spans 10–300, increases with margin and never exceeds available crystals',()=>{
  const {api}=setup();
  assert.equal(api.loot(0),10);assert.equal(api.loot(50),155);assert.equal(api.loot(100),300);
  assert.equal(api.loot(100,42),42);assert.equal(api.loot(100,9),0);assert.equal(api.loot(NaN),0);
  for(let i=1;i<=100;i++)assert.ok(api.loot(i)>=api.loot(i-1));
});
test('guests see account entry and make no server requests',async()=>{
  const s=setup(false);await s.ui.load();assert.equal(s.calls.length,0);assert.match(s.ui.render(),/로그인/);
});
test('team selection caps at three, removes duplicates and escapes character names',async()=>{
  const s=setup();await s.ui.load();
  for(const id of ['a','b','c','d'])await s.ui.act('toggle',{id});
  assert.equal(s.toasts.length,1);assert.match(s.ui.render(),/3\/3/);assert.doesNotMatch(s.ui.render(),/<img onerror/);
  await s.ui.act('toggle',{id:'b'});assert.match(s.ui.render(),/2\/3/);
});
test('battle restore uses the server turn and resumes without spending another invasion',async()=>{
  const s=setup();const battle={id:'battle',turn:7,state:'active',expires_at:new Date(Date.now()+120000).toISOString(),attacker:[s.member],defender:[s.member],question:{prompt:'word',choices:['a','b','c','d']}};
  s.status.battle=battle;await s.ui.load();assert.equal(s.ui.active(),true);assert.equal(s.timers.size,1);
  s.response({...battle,turn:8});await s.ui.act('skill',{index:'0'});
  assert.equal(s.calls.at(-1).name,'kingdom_action');assert.equal(s.calls.at(-1).args.p_turn,7);
  assert.equal(s.calls.at(-1).args.p_action,'skill');assert.equal(s.calls.at(-1).args.p_index,0);
  s.ui.dispose();assert.equal(s.timers.size,0);
});
test('sieges can select all ten shipped arena backgrounds and keep the same one on resume',async()=>{
  const s=setup();
  const backgrounds=new Set();
  for(let i=0;i<10;i++){
    s.status.battle={id:`battle-${i}`,turn:0,state:'active',expires_at:new Date(Date.now()+120000).toISOString(),attacker:[s.member],defender:[s.member]};
    await s.ui.load();
    const path=s.ui.render().match(/assets\/environments\/kingdom\/siege\/[a-z]+\.jpg/)?.[0];
    assert.ok(path);
    assert.equal(readFileSync(new URL('../'+path,import.meta.url)).readUInt16BE(0),0xffd8);
    backgrounds.add(path);
    s.status.battle={...s.status.battle,turn:1};
    await s.ui.load();
    assert.ok(s.ui.render().includes(path));
  }
  assert.equal(backgrounds.size,10);
  s.ui.dispose();
});
test('busy requests cannot double-submit and ambiguous failures offer state recovery',async()=>{
  const s=setup();await s.ui.load();let resolve;
  s.response(()=>new Promise(r=>{resolve=r;}));
  const pending=s.ui.act('start',{id:'target'});await s.ui.act('start',{id:'target'});
  assert.equal(s.calls.filter(x=>x.name==='kingdom_start_mode').length,1);
  resolve({id:'battle',turn:0,state:'active',expires_at:new Date(Date.now()+120000).toISOString(),attacker:[s.member],defender:[s.member],question:{prompt:'word',choices:[]}});await pending;
  s.response(()=>{throw Error('network timeout');});await s.ui.act('answer',{index:'0'});
  assert.equal(s.ui.active(),true);assert.match(s.ui.render(),/전투 상태 다시 확인/);s.ui.dispose();
});
test('terminal server results stop the clock and synchronize winning recovery',async()=>{
  const s=setup();s.status.battle={id:'battle',turn:0,state:'active',expires_at:new Date(Date.now()+120000).toISOString(),attacker:[s.member],defender:[s.member],question:{prompt:'word',choices:[]}};
  await s.ui.load();
  s.response({id:'battle',turn:1,state:'won',attacker:[s.member],defender:[],loot:155,score:50,correct:4,answered:5,balance:1155,feedback:{correct:true,target:0,damage:3}});
  await s.ui.act('answer',{index:1});assert.equal(s.ui.active(),false);assert.equal(s.timers.size,0);
  assert.equal(s.sync.at(-1).balance,1155);assert.match(s.ui.render(),/침략 성공/);assert.match(s.ui.render(),/155/);
});

test('plaza resolves each deployed character’s equipped skin from the account and checks its variant',async()=>{
  const s=setup();
  const mage={...s.member,id:'mage',class:'mage',avatar_variant:'female',hp:0};
  const other={...s.member,id:'other',avatar_variant:'female'};
  s.status.roster=[s.member,mage,other];
  s.status.kingdom={name:'Crystal',character_ids:['hero','mage','other']};
  s.characters.push({...s.member,equipped_items:{skin:1}},{...mage,equipped_item_id:2},{...other,equipped_items:{skin:1}});
  await s.ui.load();
  const markup=s.ui.render();
  assert.match(markup,/data-character-id="hero"[^>]*>.*?battle-skin-warrior_golden_radiance_skin/);
  assert.match(markup,/data-character-id="mage"[^>]*>.*?class="arena plaza-character-body wrong".*?battle-skin-mage_starlight_rose_skin/);
  assert.match(markup,/data-character-id="other"[^>]*>.*?class="battle-hero battle-hero-warrior battle-hero-female"/);
  s.characters[0].equipped_items={};
  assert.doesNotMatch(s.ui.render(),/battle-skin-warrior_golden_radiance_skin/);
  s.ui.dispose();
});
test('the flag picker offers 30 styles and submits the selected ID or the random option',async()=>{
  const s=setup();
  await s.ui.load();
  assert.deepEqual([...s.ui.render().matchAll(/name="kingdom-flag" value="(\d+)"/g)].map(m=>Number(m[1])),Array.from({length:31},(_,i)=>i));
  assert.match(s.ui.render(),/value="0" checked/);
  s.document.getElementById=()=>({value:'Crystal Team'});
  s.document.querySelector=()=>({value:'30'});
  await s.ui.act('toggle',{id:'hero'});
  assert.match(s.ui.render(),/value="30" checked/);
  s.response(action=>action==='kingdom_status'?s.status:'kingdom');
  await s.ui.act('save');
  assert.equal(s.calls.findLast(c=>c.name==='kingdom_save').args.p_flag_id,30);
  s.document.querySelector=()=>({value:'0'});
  await s.ui.act('save');
  assert.equal(s.calls.findLast(c=>c.name==='kingdom_save').args.p_flag_id,null);
});
test('the saved flag appears before the kingdom title and zero HP holds a knockdown pose',async()=>{
  const s=setup();
  s.status.roster=[{...s.member,hp:0}];
  s.status.kingdom={id:'kingdom',name:'My <kingdom>',flag_id:2,character_ids:['hero'],team:[s.member]};
  await s.ui.load();
  let markup=s.ui.render();
  assert.match(markup,/<div class="kingdom-title-line"><span class="kingdom-flag"[^>]*>.*?<\/span><h1>My &lt;kingdom&gt;<\/h1>/);
  assert.match(markup,/class="kingdom-plaza-actor is-down"[^>]*data-character-id="hero".*?class="arena plaza-character-body wrong".*?battle-hero-warrior battle-hero-male.*?쓰러짐/s);
  s.status.roster=[s.member];
  await s.ui.load();
  markup=s.ui.render();
  assert.match(markup,/class="kingdom-plaza-actor"[^>]*data-character-id="hero".*?class="arena plaza-character-body".*?battle-hero-warrior battle-hero-male/s);
  assert.doesNotMatch(markup,/is-down/);
  s.ui.dispose();
});
test('plaza routes stay in the walkable area and differ between team members',()=>{
  const {api}=setup();
  for(let i=0;i<100;i++){
    const route=api.plazaRoute('character-'+i,i%3);
    assert.ok(route.duration>=26&&route.duration<=40);
    for(const point of route.points){assert.ok(point.x>=8&&point.x<=92);assert.ok(point.y>=12&&point.y<=88);}
  }
  assert.notDeepEqual(api.plazaRoute('one',0),api.plazaRoute('two',1));
  assert.deepEqual(api.plazaRoute('one',0),api.plazaRoute('one',0));
});
test('plaza ore actions refresh the deployed team and account wallet',async()=>{
  const s=setup();
  const now=new Date(s.time()).toISOString();
  const ore={established:true,balance:'13000',server_now:now,accrued_at:now};
  const wounded={...s.member,hp:0,mp:0};
  const reserve={...wounded,id:'reserve'};
  Object.assign(s.status,{kingdom:{name:'Crystal',character_ids:['hero']},roster:[wounded,reserve],ore});
  await s.ui.load();
  assert.match(s.ui.render(),/data-action="kingdom-recover-team"[^>]+>[^]*?광석 3,000/);
  assert.match(s.ui.render(),/data-action="kingdom-exchange-ore"[^>]+>[^]*?광석 10,000 → 크리스탈 200/);
  assert.match(s.ui.render(),/data-character-id="hero"[^]*?쓰러짐/);
  s.response({ore:{...ore,balance:'10000'},roster:[s.member],recovered:true});
  await s.ui.act('recover-team');
  assert.equal(s.calls.at(-1).name,'kingdom_recover_team');
  assert.deepEqual(s.sync.at(-1).roster,[s.member]);
  assert.deepEqual(s.status.roster,[s.member,reserve]);
  assert.match(s.ui.render(),/data-action="kingdom-recover-team"[^>]*disabled/);
  assert.doesNotMatch(s.ui.render(),/쓰러짐/);
  s.response({ore:{...ore,balance:'0'},balance:1200});
  await s.ui.act('exchange-ore');
  assert.equal(s.calls.at(-1).name,'kingdom_exchange_ore');
  assert.equal(s.sync.at(-1).balance,1200);
  assert.match(s.ui.render(),/data-action="kingdom-exchange-ore"[^>]*disabled/);
  assert.match(s.ui.render(),/kingdom-ore-value">0</);
  s.ui.dispose();
});

test('ore projection respects ten-second boundaries, clock rollback and bigint balances',()=>{
  const {api}=setup();
  const ore={balance:'9007199254740993',server_now:'2026-12-22T00:00:05Z',accrued_at:'2026-12-22T00:00:00Z'};
  assert.equal(api.projectOre(ore,10000,10000).balance,'9007199254740993');
  assert.equal(api.projectOre(ore,10000,14999).remaining,1);
  assert.equal(api.projectOre(ore,10000,15000).balance,'9007199254740994');
  assert.equal(api.projectOre(ore,10000,15000).remaining,10);
  assert.equal(api.projectOre(ore,10000,1000).balance,'9007199254740993');
  assert.equal(api.projectOre(undefined,0,0).balance,'0');
});
test('a founded kingdom opens the plaza with separate layers and disabled future exchanges',async()=>{
  const s=setup();s.status.kingdom={id:'kingdom',name:'Our <kingdom>',character_ids:['hero'],team:[s.member]};
  s.status.ore={established:true,balance:'42',server_now:new Date().toISOString(),accrued_at:new Date().toISOString()};
  await s.ui.load();const markup=s.ui.render();
  assert.match(markup,/id="kingdom-plaza"/);
  assert.match(markup,/광장 꾸미기 · 준비 중<\/span>\s*<\/section><div class="kingdom-plaza-menu" role="navigation"/);
  for(const layer of ['background','decorations','characters','foreground'])assert.ok(markup.includes(`data-plaza-layer="${layer}"`));
  assert.match(markup,/Our &lt;kingdom&gt;/);assert.match(markup,/광석 10,000 → 크리스탈 200/);
  assert.equal(s.timers.size,1);s.ui.dispose();assert.equal(s.timers.size,0);
});
test('the plaza icons open separate siege pages and return to the plaza',async()=>{
  const s=setup();
  s.status.kingdom={name:'Crystal Team',character_ids:['hero']};
  s.status.targets=[{id:'enemy',name:'Enemy Kingdom',flag_id:2,team:[{name:'Hidden Defender'}],available:250,power:1200}];
  const created_at = new Date().toISOString();
  s.status.history=[
    {attacking:false,attacker_name:'Previous Opponent',attacker_flag_id:2,defender_name:'Crystal Team',defender_flag_id:8,
      attacker:[{...s.member,level:12}],defender:[{...s.member,name:'Guardian',avatar_variant:'female',level:23}],
      state:'won',loot:189,duration_ms:11600,created_at},
    {attacking:true,opponent:'Legacy Opponent',state:'lost',loot:0,created_at}
  ];
  await s.ui.load();
  const plaza=s.ui.render();
  assert.match(plaza,/왕국 일지/);
  assert.match(plaza,/data-page="targets"[^>]*>.*?<span>전쟁<\/span>/s);
  assert.deepEqual([...plaza.matchAll(/data-action="kingdom-page" data-page="([^"]+)"/g)].map(m=>m[1]),['team','targets','history']);
  assert.equal((plaza.match(/class="kingdom-menu-icon"/g)||[]).length,5);
  assert.doesNotMatch(plaza,/kingdom-roster|kingdom-targets|kingdom-history/);

  await s.ui.act('page',{page:'team'});
  assert.match(s.ui.render(),/<h1 id="kingdom-section-title">전투 배치 멤버<\/h1>.*kingdom-roster/s);
  assert.doesNotMatch(s.ui.render(),/kingdom-plaza"|kingdom-targets|kingdom-history/);
  await s.ui.act('edit');
  assert.match(s.ui.render(),/편성 저장/);
  await s.ui.act('cancel');
  assert.match(s.ui.render(),/kingdom-edit/);
  await s.ui.act('back');
  assert.match(s.ui.render(),/id="kingdom-plaza"/);

  await s.ui.act('page',{page:'targets'});
  const war=s.ui.render();
  assert.match(war,/<h1 id="kingdom-section-title">전쟁<\/h1>/);
  assert.match(war,/수정빛 별 깃발.*<h3>Enemy Kingdom<\/h3>\s*<strong>전투력 1,200<\/strong>/s);
  assert.match(war,/data-action="kingdom-start" data-mode="real" data-id="enemy"/);
  assert.doesNotMatch(war,/Hidden Defender|최대 ◆|kingdom-plaza"|kingdom-roster|kingdom-history/);
  await s.ui.act('refresh');
  assert.match(s.ui.render(),/class="kingdom-targets"/);
  assert.equal(s.ui.back(),true);
  assert.match(s.ui.render(),/id="kingdom-plaza"/);

  await s.ui.act('page',{page:'history'});
  const journal=s.ui.render();
  assert.match(journal,/<h1 id="kingdom-section-title">왕국 일지<\/h1>/);
  assert.match(journal,/<b>공격<\/b>.*→.*<b>수비<\/b>/s);
  assert.match(journal,/수정빛 별 깃발.*Previous Opponent.*\(승리\).*data-portrait="male".*&lt;img onerror=alert\(1\)&gt;.*LV\.12/s);
  assert.match(journal,/Crystal Team.*\(패배\).*data-portrait="female".*Guardian.*LV\.23/s);
  assert.match(journal,/잃은 크리스탈 <b>−◆ 189<\/b>.*전투 시간 <b>12초<\/b>/s);
  assert.match(journal,/Legacy Opponent.*획득 크리스탈 <b>◆ 0<\/b>.*전투 시간 <b>—<\/b>/s);
  assert.doesNotMatch(journal,/kingdom-plaza"|kingdom-roster|kingdom-targets/);
  await s.ui.load({enter:true});
  assert.match(s.ui.render(),/id="kingdom-plaza"/);
});
test('ore sync updates counters without replacing the roaming plaza, and stops when hidden from the page',async()=>{
  const s=setup();s.status.kingdom={id:'kingdom',name:'Our kingdom',character_ids:['hero'],team:[s.member]};
  s.status.ore={established:true,balance:'0',server_now:new Date().toISOString(),accrued_at:new Date(Date.now()-10000).toISOString()};
  await s.ui.load();s.ui.render();const renders=s.renderCount();
  const nodes={'kingdom-plaza':{},'kingdom-ore-value':{},'kingdom-ore-next':{},'kingdom-ore-progress':{}};
  s.document.getElementById=id=>nodes[id];
  s.response({established:true,balance:'1',server_now:new Date().toISOString(),accrued_at:new Date().toISOString()});
  const tick=[...s.timers.values()][0];tick();await Promise.resolve();await Promise.resolve();await Promise.resolve();
  assert.equal(s.calls.at(-1).name,'kingdom_collect_ore');assert.equal(nodes['kingdom-ore-value'].textContent,'1');
  assert.equal(s.renderCount(),renders,'production must not restart plaza animation');
  delete nodes['kingdom-ore-value'];tick();assert.equal(s.timers.size,0);
});
test('ore production enables invasion on the target page without the plaza',async()=>{
  const s=setup();
  const now=s.time();
  s.status.kingdom={name:'Crystal Team',character_ids:['hero']};
  s.status.targets=[{id:'enemy',name:'Enemy Kingdom',team:[s.member],power:1200}];
  s.status.ore={established:true,balance:'999',server_now:new Date(now).toISOString(),accrued_at:new Date(now).toISOString()};
  await s.ui.load();
  await s.ui.act('page',{page:'targets'});
  assert.match(s.ui.render(),/data-real-eligible disabled/);
  const value={},warning={hidden:false},start={disabled:true};
  s.document.getElementById=id=>({'kingdom-ore-value':value,'kingdom-ore-warning':warning})[id];
  s.document.querySelectorAll=selector=>selector.includes('kingdom-start')?[start]:[];
  s.response({established:true,balance:'1000',server_now:new Date(now+10000).toISOString(),accrued_at:new Date(now+10000).toISOString()});
  s.setTime(now+10000);
  [...s.timers.values()][0]();
  assert.equal(value.textContent,'1,000');
  assert.equal(warning.hidden,true);
  assert.equal(start.disabled,false);
  assert.equal(s.calls.at(-1).name,'kingdom_collect_ore');
  await Promise.resolve();
  s.ui.dispose();
});
test('deployed characters use current roster vitals and their displayed powers sum beside the team name',async()=>{
  const s=setup();
  const first={...s.member,id:'first',name:'First',hp:0,mp:0,power:1000};
  const second={...s.member,id:'second',name:'Second',hp:2,power:2000};
  const third={...s.member,id:'third',name:'Third',hp:3,power:3400};
  s.status.roster=[s.member,third,second,first];
  s.status.kingdom={name:'Crystal Team',character_ids:['first','second','third'],
    power:3,team:[first,second,third].map(c=>({...c,hp:c.hp_max,mp:c.mp_max,power:1}))};
  await s.ui.load();
  await s.ui.act('page',{page:'team'});
  const summary=s.ui.render().split('class="panel kingdom-summary"')[1].split('</section>')[0];
  assert.match(summary,/<b>Crystal Team<\/b><span class="kingdom-team-power">팀 전투력 <strong>6,400<\/strong>/);
  assert.match(summary,/<b>First<\/b>.*?HP 0\/4 · MP 0\/1.*?전투력 1,000.*?<b>Second<\/b>.*?HP 2\/4 · MP 1\/1.*?전투력 2,000.*?<b>Third<\/b>.*?HP 3\/4 · MP 1\/1.*?전투력 3,400/s);
  assert.doesNotMatch(summary,/1,200/);
  s.ui.dispose();
});
test('automatic replay moves only the indicated turn and applies vitals on contact',()=>{
  const s=setup();
  const a={...s.member,id:'a'};
  const b={...s.member,id:'b'};
  const battle={attacker:[a,b],defender:[b,a],events:[
    {at:0,side:1,slot:0,target_side:2,target:0,skill:'slash',damage:2,mp:0,hp:2},
    {at:1100,side:2,slot:0,target_side:1,target:0,skill:'attack',damage:1,mp:1,hp:3},
    {at:2200,side:1,slot:1,target_side:2,target:0,skill:'fire',damage:2,mp:0,hp:0}
  ]};
  const frame=ms=>s.api.autoFrame(battle,ms);
  assert.equal(frame(0).phase,'windup');
  assert.equal(frame(479).teams[1][0].hp,4);
  assert.equal(frame(480).phase,'impact');
  assert.equal(frame(480).teams[1][0].hp,2);
  assert.equal(frame(1580).teams[0][0].hp,3);
  assert.equal(frame(2680).teams[1][0].hp,0);
  assert.equal(frame(2680).event.slot,1);
  assert.equal(a.hp,4);
  assert.equal(s.api.autoFrame(battle,200,true).teams[1][0].hp,2);
});
test('automatic siege shows each kingdom banner without a countdown or placement instructions',async()=>{
  const s=setup();
  const start=s.time();
  const battle={id:'banners',mode:'real',state:'active',started_at:new Date(start).toISOString(),
    expires_at:new Date(start+2200).toISOString(),attacker:[s.member],defender:[s.member],
    attacker_name:'<Crystal>',attacker_flag_id:2,defender_name:'Moon & Mint',defender_flag_id:10,
    events:[{at:1100,side:1,slot:0,target_side:2,target:0,skill:'slash',damage:4,mp:0,hp:0}]};
  s.status.battle=battle;
  await s.ui.load();
  const markup=s.ui.render();
  const sides=[...markup.matchAll(/class="kingdom-team-banner">(.*?)<\/div>/g)].map(match=>match[1]);
  assert.equal(sides.length,2);
  assert.match(sides[0],/data-color="violet".*data-emblem="star".*<strong>&lt;Crystal&gt;<\/strong>/);
  assert.match(sides[1],/data-color="mint".*data-emblem="crown".*<strong>Moon &amp; Mint<\/strong>/);
  assert.doesNotMatch(markup,/kingdom-clock|role="timer"|공격대|수비대|배치 순서/);
  s.setTime(start+1100);
  assert.match(s.ui.render(),/class="kingdom-feedback" role="status">.*연속 베기/);
  s.ui.dispose();
});
test('siege audio follows the actor, victim and landing once per replay phase',async()=>{
  const s=setup();
  const origin=s.time();
  const victim={...s.member,id:'enemy',class:'sniper',avatar_variant:'female'};
  const battle={id:'siege',state:'active',started_at:new Date(origin).toISOString(),
    expires_at:new Date(origin+30000).toISOString(),attacker:[s.member],defender:[victim],events:[
      {at:0,side:2,slot:0,target_side:1,target:0,damage:0,skill:'frozen',mp:1,hp:4},
      {at:1100,side:1,slot:0,target_side:2,target:0,damage:4,skill:'slash',mp:0,hp:0}
    ]};
  s.response(battle);
  await s.ui.act('start',{id:'enemy-kingdom'});
  const tick=ms=>{
    s.setTime(origin+ms);
    for(const callback of s.timers.values()) callback();
  };
  tick(0); tick(200);
  assert.deepEqual(s.audio,[]);
  tick(1100); tick(1250);
  assert.deepEqual(s.audio,['SIEGE_ATTACK_WARRIOR']);
  tick(1300);
  assert.deepEqual(s.audio,['SIEGE_ATTACK_WARRIOR','SIEGE_HIT_SNIPER_FEMALE']);
  assert.match(s.ui.render(),/kingdom-fighter down hurt/);
  tick(1380); tick(1390);
  assert.deepEqual(s.audio,['SIEGE_ATTACK_WARRIOR','SIEGE_HIT_SNIPER_FEMALE','SIEGE_FALL']);
  assert.doesNotMatch(s.ui.render(),/kingdom-fighter down hurt/);
  s.response({...s.status,battle});
  await s.ui.load();
  tick(1390);
  assert.equal(s.audio.length,3);
  s.ui.dispose();
});
test('each siege attack and voice has a distinct packaged WAV',()=>{
  const {events}=JSON.parse(readFileSync(new URL('../assets/audio/config/audio-manifest.json',import.meta.url)));
  const jobs=['WARRIOR','MAGE','PUGILIST','RANGER','SNIPER','BARD'];
  const ids=['SIEGE_FALL',...jobs.flatMap(job=>[
    `SIEGE_ATTACK_${job}`,`SIEGE_HIT_${job}_MALE`,`SIEGE_HIT_${job}_FEMALE`
  ])];
  const paths=ids.map(id=>events[id].sources[0]);
  assert.equal(new Set(paths).size,ids.length);
  for(const path of paths){
    const wav=readFileSync(new URL('../'+path,import.meta.url));
    assert.equal(wav.toString('ascii',0,4),'RIFF');
    assert.equal(wav.toString('ascii',8,12),'WAVE');
    assert.ok(wav.length>44);
  }
});
test('a final quiz answer shows the defender fall before displaying the result',async()=>{
  const s=setup();
  const secondAttacker={...s.member,id:'second'};
  const defender={...s.member,id:'enemy',class:'ranger',avatar_variant:'male'};
  const battle={id:'quiz',state:'active',turn:1,expires_at:new Date(s.time()+30000).toISOString(),
    attacker:[s.member,secondAttacker],defender:[defender],defender_name:'Enemy'};
  s.response(battle);
  await s.ui.act('start',{id:'enemy-kingdom'});
  s.response({...battle,state:'won',feedback:{correct:true,damage:4,target:0}});
  const answer=s.ui.act('answer',{index:0});
  for(let step=0;step<10 && s.audio.length<3;step++) await Promise.resolve();
  assert.deepEqual(s.audio,['SIEGE_ATTACK_WARRIOR','SIEGE_HIT_RANGER_MALE','SIEGE_FALL']);
  assert.match(s.ui.render(),/kingdom-fighter down/);
  assert.doesNotMatch(s.ui.render(),/kingdom-result/);
  await answer;
  assert.match(s.ui.render(),/kingdom-result/);
});
test('an administrator can test at the limit without sending a settlement or syncing results',async()=>{
  const s=setup();
  const origin=s.time(),started=new Date(origin).toISOString();
  const defender={...s.member,id:'enemy'};
  s.status.kingdom={id:'kingdom',name:'Our kingdom',plaza_id:3,character_ids:['hero'],team:[s.member]};
  s.status.is_admin=true;s.status.remaining=0;
  s.status.test_targets=[{id:'enemy-kingdom',name:'Enemy',team:[defender],power:1200}];
  await s.ui.load();
  let markup=s.ui.render();
  assert.match(markup,/plaza-3\.png/);
  await s.ui.act('page',{page:'targets'});
  markup=s.ui.render();
  assert.match(markup,/data-mode="test"/);
  assert.doesNotMatch(markup,/data-mode="real"/);
  const active={mode:'test',state:'active',server_now:started,started_at:started,
    expires_at:new Date(origin+1100).toISOString(),attacker:[s.member],defender:[defender],
    defender_name:'Enemy',plaza_id:4,test_won:true,
    events:[{at:0,side:1,slot:0,target_side:2,target:0,damage:4,skill:'slash',mp:0,hp:0}]};
  s.response(active);
  const beforeSync=s.sync.length;
  await s.ui.act('start',{id:'enemy-kingdom',mode:'test'});
  assert.equal(s.calls.at(-1).args.p_mode,'test');
  markup=s.ui.render();
  assert.match(markup,/자동 왕국 전투/);
  const siegePath=markup.match(/assets\/environments\/kingdom\/siege\/[a-z]+\.jpg/)?.[0];
  assert.ok(siegePath);
  assert.ok(readFileSync(new URL('../'+siegePath,import.meta.url)).length>0);
  s.setTime(origin+400);
  assert.ok(s.ui.render().includes(siegePath));
  assert.doesNotMatch(markup,/question-card/);
  s.setTime(origin+1100);
  for(const tick of [...s.timers.values()])tick();
  assert.equal(s.ui.active(),false);
  assert.match(s.ui.render(),/테스트 결과는 저장되지 않아요/);
  assert.equal(s.sync.length,beforeSync);
  assert.equal(s.calls.filter(c=>c.name==='kingdom_action').length,0);
  s.ui.dispose();
});
