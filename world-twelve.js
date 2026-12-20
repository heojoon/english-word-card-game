/* World 12 uses internal chapter 15; all learning levels share story records. */
(() => {
  'use strict';
  const content=window.WORDORIA_WORLD_TWELVE_CONTENT;
  if(!content)throw Error('World 12 content is missing');
  const enemies={'depot-sentry':'집하장 경비병','pulley-automaton':'도르래 자동병기','resonance-wisp':'공명 수정령'};
  const stages=content.stages.map(s=>({...s,chapter:15,worldTwelveBoss:s.boss}));
  const bossNames={bran:'권양감독 브란',selka:'조율관 셀카',hexaron:'육주 수호자 헥사론'};
  function world(){return {number:15,displayNumber:'12',unlockAfter:14,name:content.name,region:'WHITE DUST BASIN',art:'assets/story/chapter-12-white-dust-basin-map-runtime.webp',positions:stages.map(s=>s.positionPercent.map(n=>`${n}%`)),parts:[{number:1,name:content.name,art:'assets/story/chapter-12-white-dust-basin-map-runtime.webp',positions:stages.filter(s=>s.part===1).map(s=>s.positionPercent.map(n=>`${n}%`))},{number:2,name:'육주 성소로 가는 길',art:'assets/story/chapter-12-six-pillars-extension-map.png',positions:stages.filter(s=>s.part===2).map(s=>s.positionPercent.map(n=>`${n}%`))}]};}
  function stage(number,level,pools){
    const s=stages[number-1];if(!s||!['elementary','middle'].includes(level))throw Error('Invalid World 12 stage');
    const config=s.levels[level],pool=pools[level]?.[config.vocabularySource.poolNumber-1];
    const words=(pool?.words||[]).filter(row=>config.questionType!=='C'||row[0].length>=3&&/[a-z]/i.test(row[0].slice(1,-1)));
    return {name:`${content.name} · ${number}단계`,recordName:`스토리 12장 ${number} · ${content.name}`,
      desc:s.boss?'보스 HP 0까지 도전':`${config.questionCount}문제 · ${config.timeSeconds}초`,
      questionCount:config.questionCount||config.deckSize,questionTimeMs:config.timeSeconds*1000/(config.questionCount||config.deckSize),
      questionType:config.questionType,story:true,storyChapter:15,storyNumber:number,learningLevel:level,words,
      worldTwelveBoss:s.boss,worldTwelveBonus:!s.boss,worldTwelveEnemy:!s.boss?s.enemy:null,
      encounterName:s.boss?bossNames[s.boss]:enemies[s.enemy],source:'world-twelve'};
  }
  function story(level,phase){return content.stories[level]?.[phase]||[];}
  window.WORDORIA_WORLD_TWELVE={stages,world,stage,story,enemies,bossNames};
})();
