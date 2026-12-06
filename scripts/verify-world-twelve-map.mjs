import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const root = new URL('../', import.meta.url);
const read = file => fs.readFileSync(new URL(file, root), 'utf8');
const design = JSON.parse(read('content/world-twelve-design.json'));
assert.equal(design.stages.length, 44, 'World 12 must have 44 stages');
const context = {window: {WORDORIA_NOVELS: {}}};
vm.runInNewContext(read('world-eleven-content.js'), context);
vm.runInNewContext(read('world-twelve-content.js'), context);
const runtime = context.window.WORDORIA_WORLD_TWELVE;
assert.equal(runtime.stages.length, 44);
assert.deepEqual(JSON.parse(JSON.stringify(runtime.stages)), design.stages, 'Generated bundle must match source');
assert.deepEqual(design.stages.filter(s => s.boss).map(s => [s.number, s.boss]), [[22, 'bran'], [44, 'selka']]);
assert.deepEqual(design.stages.filter(s => s.kind === 'bonus').map(s => s.number), [8, 20]);
let previousY = 0;
for (const [index, stage] of design.stages.entries()) {
  assert.equal(stage.number, index + 1);
  assert.equal(stage.key, `story-ch12-${index + 1}`);
  assert.match(stage.name, /[가-힣]/, 'Stage name must retain Korean text');
  assert.ok(!stage.name.includes('?'), 'Stage name must not contain encoding replacements');
  assert.equal(stage.prerequisite, index ? `story-ch12-${index}` : 'story-ch11-44');
  const [x, y] = stage.positionPercent;
  assert.ok(x > 5 && x < 95 && y > previousY && y < 100, `Stage ${stage.number} must advance downward inside map`);
  previousY = y;
  for (const level of ['elementary', 'middle']) {
    const settings = stage.levels[level];
    assert.equal(settings.vocabularySource.poolNumber, stage.number);
    const pool = context.window.WORDORIA_WORLD_ELEVEN_CONTENT.levels[level][stage.number - 1];
    assert.ok(pool.words.length >= settings.deckSize, `${stage.key}: ${level} vocabulary`);
    assert.equal(settings.deckSize, level === 'elementary' ? 20 : 30);
    if (settings.questionType === 'B') assert.equal(settings.deckSize % 5, 0);
  }
}
const game = read('crystal-game.js');
const localClaims = {demoState: {records: []}, player: 'guest'};
vm.runInNewContext(game.match(/  function worldTwelveLocalBossClaimed\(stage,kind\)\{[\s\S]*?\n  \}/)[0], localClaims);
for (const [kind, oldStage, newStage] of [['bran', 12, 22], ['selka', 24, 44]]) {
  const title = n => `스토리 12장 ${n} · 흰재 분지의 여섯 받침`;
  localClaims.demoState.records = [{id: 'demo-world12-old', player: 'guest', cleared: true, stage: title(oldStage)}];
  assert.equal(localClaims.worldTwelveLocalBossClaimed(title(newStage), kind), true, 'Previously claimed boss stays claimed');
  localClaims.demoState.records[0].id = 'ordinary-score';
  assert.equal(localClaims.worldTwelveLocalBossClaimed(title(newStage), kind), false, 'New ordinary stage does not consume boss reward');
}
assert.ok(!game.includes('chapter===15?24:'));
assert.ok(!game.includes('chapter===15&&[1,12,24]'));
assert.ok(!game.includes('chapter===15&&[12,24]'));
assert.match(read('package.json'), /generate-world-twelve-content\.mjs/);
const css = read('crystal-game.css');
assert.match(css, /\.story-world-map-15\s*\{[^}]*aspect-ratio:\s*1\s*\/\s*6/);
assert.match(css, /\.story-world-map-15 \.story-world-map-art\s*\{[^}]*object-fit:\s*contain/);
console.log('World 12: 44 stages, shared records, 88 vocabulary pools, bosses and map sizing verified.');
