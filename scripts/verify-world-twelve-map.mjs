import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const root=new URL('../',import.meta.url),read=p=>fs.readFileSync(new URL(p,root),'utf8');
const design=JSON.parse(read('content/world-twelve-design.json'));
assert.equal(design.stages.length,44);
assert.deepEqual(design.stages.filter(s=>s.boss).map(s=>[s.number,s.boss]),[[12,'bran'],[24,'selka'],[44,'hexaron']]);
const context={window:{}};vm.runInNewContext(read('world-twelve-content.js'),context);vm.runInNewContext(read('world-twelve.js'),context);
const world=context.window.WORDORIA_WORLD_TWELVE.world();
assert.equal(world.positions.length,44);
assert.deepEqual(Array.from(world.parts,p=>p.positions.length),[24,20]);
for(const part of world.parts){
 assert.ok(fs.existsSync(new URL(part.art,root)));
 for(let n=1;n<part.positions.length;n++)assert.ok(parseFloat(part.positions[n][1])>parseFloat(part.positions[n-1][1]));
}
const metadata=JSON.parse(read('assets/story/chapter-12-six-pillars-extension-map.png.generation.json'));
assert.equal(metadata.stageCount,20);assert.equal(metadata.waypointCentersPx.length,20);
for(let n=25;n<=44;n++)for(let axis=0;axis<2;axis++)assert.ok(Math.abs(design.stages[n-1].positionPercent[axis]-metadata.waypointCentersPx[n-25][axis]/metadata.actualDimensions[axis]*100)<.01);
assert.match(read('world-twelve.css'),/\.story-world-map-15\{aspect-ratio:1\/3/);
console.log('World12 44 stages across 24+20 top-down waypoints verified.');
