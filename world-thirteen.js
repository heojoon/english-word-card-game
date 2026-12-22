/* Wind Pass uses shared Story records and level-specific vocabulary. */
(() => {
  'use strict';
  const {stories,maps}=window.WORDORIA_WORLD_THIRTEEN_CONTENT;
  const name='바람의 고개';
  const stageNames=[
    '고갯길 입구','돌가루 바퀴 자국','휘날리는 이정표','유리판 오솔길','바람깃 언덕','수레 대피소',
    '옛 검문 초소','흩어진 화물표','저울 앞마당','반송 전표 보관소','검문소 정문','검문 자동병기 철컥',
    '승강기 레일','추가 매달린 다리','승강장 계단','바람막이 회랑','가벼운 짐칸','수정 풍향계',
    '메아리 바위길','비어 있는 수레','첫 종의 전망대','두 번째 종의 회랑','중계실 앞 난간','중계감독 라셀',
    '바람종 뒤편','북쪽으로 난 길','풀잎 바람턱','하얀 돌난간','경비 초소','돌다리 첫 기둥',
    '물안개 샛길','옛 수레 쉼터','수로 받침길','바퀴 자국 둔덕','풍향 깃발터','물레 정비소',
    '아치 아래 바위길','낮은 폭포 난간','수로 전망대','수정 물길','수문 점검로','두 갈래 물살',
    '마지막 풍향계','북쪽 수로 관문',
  ];
  const enemies={
    'pass-sentry':'고갯길 경비병',
    'lift-automaton':'승강기 자동병기',
    'wind-wisp':'바람 수정령',
  };
  const bosses={
    bran:{id:'click',skills:{periodic:'저울 방패',threshold:'반송 강타'},description:'저울 방패 · 주기적으로 받는 피해 감소. HP 50%에서 반송 강타!'},
    selka:{id:'rasel',skills:{periodic:'돌풍 재배열',threshold:'바람종 충격파'},description:'돌풍 재배열 · 남은 카드 또는 보기를 재배열. HP 50%에서 바람종 충격파!'},
  };
  const bossAt={22:'bran',44:'selka'};
  const bonusStages=[8,20];
  // Keep every stage key in place while moving the two encounters and their names.
  for(const [from,to] of [[12,22],[24,44]]){
    [stageNames[from-1],stageNames[to-1]]=[stageNames[to-1],stageNames[from-1]];
  }
  const challenge={
    elementary:[
      ['breeze','산들바람'],['valley','골짜기'],['trail','오솔길'],['shelter','대피소'],
      ['lantern','등불'],['compass','나침반'],['waterfall','폭포'],['cliff','절벽'],
      ['whistle','호루라기'],['narrow','폭이 좁은'],['slippery','미끄러운'],['steady','흔들리지 않는'],
      ['careful','조심하는'],['curious','궁금해하는'],['notice','알아차리다'],['gather','모으다'],
      ['carry','운반하다'],['deliver','배달하다'],['follow','따라가다'],['reach','도착하다'],
      ['borrow','빌리다'],['return','돌려주다'],['protect','지키다'],['prepare','준비하다'],
      ['search','찾아보다'],['repair','고치다'],['escape','벗어나다'],['together','함께'],
      ['footprint','발자국'],['entrance','입구'],['further','더 멀리'],['suddenly','갑자기'],
    ],
    middle:[
      ['current','물살'],['passage','통로'],['obstacle','장애물'],['surface','표면'],
      ['equipment','장비'],['inspection','점검'],['warning','경고'],['distance','거리'],
      ['direction','방향'],['signal','신호'],['evidence','증거'],['destination','목적지'],
      ['precise','정확한'],['fragile','깨지기 쉬운'],['cautious','신중한'],['temporary','일시적인'],
      ['gradual','점진적인'],['reliable','믿을 수 있는'],['visible','눈에 보이는'],['secure','확보하다'],
      ['restore','복구하다'],['transfer','옮기다'],['verify','검증하다'],['adjust','조절하다'],
      ['observe','관찰하다'],['maintain','유지하다'],['investigate','조사하다'],['identify','식별하다'],
      ['proceed','계속 나아가다'],['decline','거절하다'],['respond','응답하다'],['transport','수송하다'],
      ['route','이동 경로'],['mechanism','작동 장치'],['balance','균형'],['pressure','압력'],
    ],
  };
  const stages=stageNames.map((stageName,index)=>{
    const number=index+1,worldTwelveBoss=bossAt[number];
    const part=number<=maps[0].positions.length?1:2;
    const kind=worldTwelveBoss?'boss':bonusStages.includes(number)?'bonus':'ordinary';
    const enemy=kind==='ordinary'
      ?(number<=8||number>=25&&number<=30?'pass-sentry':number<=16||number>=31&&number<=36?'lift-automaton':'wind-wisp')
      :null;
    return {number,chapter:16,part,key:'story-ch13-'+number,name:stageName,kind,enemy,worldTwelveBoss,
      prerequisite:index?'story-ch13-'+index:'story-ch12-44',worldThirteenBoss:bosses[worldTwelveBoss]};
  });
  function world(){
    const parts=maps.map((map,index)=>({...map,number:index+1,
      positions:map.positions.map(center=>center.map(coordinate=>coordinate+'%'))}));
    return {...parts[0],number:16,displayNumber:'13',unlockAfter:15,name,region:'WIND PASS',parts,
      connector:{art:'assets/story/chapter-13-wind-pass-short-bridge.webp',width:724,height:144}};
  }
  function stage(number,level,pools){
    const entry=stages[number-1];
    if(!entry||!challenge[level])throw Error('Invalid World 13 stage');
    const elementary=level==='elementary',count=elementary?20:30;
    const questionType=number%2?'A':elementary?'B':'C';
    const advanced=challenge[level],advancedCount=elementary?4:6;
    const offset=(number-1)*advancedCount;
    const words=Array.from({length:advancedCount},(_,index)=>{
      const [word,meaning]=advanced[(offset+index)%advanced.length];
      return [word,'',meaning];
    });
    const seenWords=new Set(words.map(row=>row[0])),seenMeanings=new Set(words.map(row=>row[2]));
    for(const row of pools[level]?.[number-1]?.words||[]){
      if(words.length===count)break;
      const word=row[0].toLowerCase().trim(),meaning=row[2].trim();
      if(seenWords.has(word)||seenMeanings.has(meaning)||questionType==='C'&&!/[a-z]/i.test(word.slice(1,-1)))continue;
      words.push(row);seenWords.add(word);seenMeanings.add(meaning);
    }
    if(words.length!==count)throw Error('Incomplete vocabulary for World 13 stage '+number+' ('+level+')');
    return {name:name+' · '+entry.name,recordName:'스토리 13장 '+number+' · '+name,
      desc:entry.worldThirteenBoss?'보스 HP 0까지 도전':count+'문제 · 180초',
      questionCount:count,questionTimeMs:180000/count,questionType,story:true,
      storyChapter:16,storyNumber:number,learningLevel:level,words,source:'world-thirteen',
      worldThirteenBoss:entry.worldThirteenBoss,worldTwelveBoss:entry.worldTwelveBoss,worldTwelveBonus:entry.kind==='bonus',
      worldTwelveEnemy:entry.enemy,encounterName:enemies[entry.enemy]||entry.name};
  }
  function story(level,phase){return stories[level]?.[phase]||[];}
  window.WORDORIA_WORLD_THIRTEEN={stages,world,stage,story};
})();
