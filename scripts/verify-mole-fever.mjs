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

// World12 bonus integration is covered by verify-world-twelve.mjs.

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
