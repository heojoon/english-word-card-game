import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../kingdom.js',import.meta.url),'utf8');
function setup(account=true){
  const calls=[],timers=new Map(),sync=[],toasts=[];let id=0;
  const context=vm.createContext({console,Date,document:{getElementById:()=>null},
    setInterval:fn=>{timers.set(++id,fn);return id;},clearInterval:id=>timers.delete(id),
    setTimeout:fn=>{fn();return ++id;},confirm:()=>true});
  vm.runInContext(source,context);
  const member={id:'hero',name:'<img onerror=alert(1)>',class:'warrior',avatar_variant:'male',hp:4,hp_max:4,mp:1,mp_max:1};
  const status={balance:1000,remaining:3,kingdom:null,roster:[member],targets:[],history:[],battle:null};
  let response=status;
  const host={account:()=>account,rpc:async(name,args)=>{calls.push({name,args});return typeof response==='function'?response(name,args):response;},
    render(){},sync:data=>sync.push(data),toast:t=>toasts.push(t),portrait:()=>'',sprite:()=>'',reducedMotion:()=>true};
  return {api:context.WORDORIA_KINGDOM,ui:context.WORDORIA_KINGDOM.create(host),calls,timers,sync,toasts,member,status,
    response:value=>{response=value;}};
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
test('busy requests cannot double-submit and ambiguous failures offer state recovery',async()=>{
  const s=setup();await s.ui.load();let resolve;
  s.response(()=>new Promise(r=>{resolve=r;}));
  const pending=s.ui.act('start',{id:'target'});await s.ui.act('start',{id:'target'});
  assert.equal(s.calls.filter(x=>x.name==='kingdom_start').length,1);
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
