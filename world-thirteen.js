/* Wind Pass shares the World 12 battle and question rules. */
(() => {
  'use strict';
  const base=window.WORDORIA_WORLD_TWELVE;
  const {stories,positions}=window.WORDORIA_WORLD_THIRTEEN_CONTENT;
  const name='바람의 고개';
  const map='assets/story/chapter-13-wind-pass-map.webp';
  const stageNames=[
    '고갯길 입구','돌가루 바퀴 자국','휘날리는 이정표','유리판 오솔길','바람깃 언덕','수레 대피소',
    '옛 검문 초소','흩어진 화물표','저울 앞마당','반송 전표 보관소','검문소 정문','검문 자동병기 철컥',
    '승강기 레일','추가 매달린 다리','승강장 계단','바람막이 회랑','가벼운 짐칸','수정 풍향계',
    '메아리 바위길','비어 있는 수레','첫 종의 전망대','두 번째 종의 회랑','중계실 앞 난간','중계감독 라셀',
  ];
  const enemies={
    'pass-sentry':'고갯길 경비병',
    'lift-automaton':'승강기 자동병기',
    'wind-wisp':'바람 수정령',
  };
  const enemyTypes=Object.keys(enemies);
  const bosses={
    bran:{id:'click',skills:{periodic:'저울 방패',threshold:'반송 강타'},description:'저울 방패 · 주기적으로 받는 피해 감소. HP 50%에서 반송 강타!'},
    selka:{id:'rasel',skills:{periodic:'돌풍 재배열',threshold:'바람종 충격파'},description:'돌풍 재배열 · 남은 카드 또는 보기를 재배열. HP 50%에서 바람종 충격파!'},
  };
  const stages=base.stages.slice(0,24).map((stage,index)=>{
    const number=index+1;
    return {...stage,chapter:16,key:`story-ch13-${number}`,name:stageNames[index],
      prerequisite:index?`story-ch13-${index}`:'story-ch12-44',
      positionPercent:positions[index],
      kind:stage.worldTwelveBoss?'boss':[8,20].includes(number)?'bonus':'ordinary',worldThirteenBoss:bosses[stage.worldTwelveBoss],
      enemy:!stage.worldTwelveBoss&&![8,20].includes(number)?enemyTypes[index<8?0:index<16?1:2]:null};
  });
  function world(){
    return {number:16,displayNumber:'13',unlockAfter:15,name,region:'WIND PASS',art:map,
      positions:positions.map(center=>center.map(coordinate=>`${coordinate}%`))};
  }
  function stage(number,level,pools){
    const config=base.stage(number,level,pools),entry=stages[number-1];
    return {...config,name:`${name} · ${entry.name}`,recordName:`스토리 13장 ${number} · ${name}`,
      storyChapter:16,source:'world-thirteen',worldThirteenBoss:entry.worldThirteenBoss,worldTwelveBonus:[8,20].includes(number),
      worldTwelveEnemy:entry.enemy,
      encounterName:entry.worldThirteenBoss?entry.name:entry.kind==='bonus'?entry.name:enemies[entry.enemy]};
  }
  function story(level,phase){return stories[level]?.[phase]||[];}
  window.WORDORIA_WORLD_THIRTEEN={stages,world,stage,story};
})();
