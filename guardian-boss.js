/* Crystal Guardian Golem: local battle rules, shared by both learning levels. */
(() => {
  'use strict';
  const HP=60, BLIND_MS=3000, THRESHOLDS=[48,24,12,6];
  function maskChoice(choice){
    const text=choice.replace(/^(?:\s*\[[^\]]*\])+\s*/u,'').trim();
    const chars=Array.from(text),visible=chars.map((char,index)=>/\S/u.test(char)?index:-1).filter(index=>index>=0);
    return chars.map((char,index)=>index===visible[0]||index===visible.at(-1)||/\s/u.test(char)?char:'◆').join('');
  }
  function deck(words,shuffle){
    const pool=Array.from(new Map(words.map(entry=>[entry[0].toLowerCase(),entry])).values());
    if(![20,30].includes(pool.length))throw new Error('크리스탈 가디언 골렘은 해당 레벨의 20개 또는 30개 단어가 필요해요');
    const result=[];
    for(let cycle=0;cycle<HP/pool.length;cycle++){
      const entries=shuffle(pool);
      if(entries[0][0]===result.at(-1)?.entry[0])[entries[0],entries[1]]=[entries[1],entries[0]];
      entries.forEach((entry,index)=>result.push({entry,mode:cycle===0?'en-ko':cycle===1?'ko-en':index%2?'ko-en':'en-ko'}));
    }
    return result;
  }
  function reset(){return {guardian:true,storyTimeLimit:300000,bossHp:HP,guardianPhase:'idle',guardianRemaining:0,guardianBlindMs:0,guardianThresholds:[],guardianPendingBeam:false,guardianBeamHit:false,guardianVisual:'idle'};}
  function answer(state,correct,contactMs){
    if(state.locked||!['idle','beam-hold'].includes(state.guardianPhase))return false;
    state.locked=true;
    state.guardianPhase=correct?'player-attack':'wrong';
    state.guardianRemaining=correct?contactMs:500;
    state.guardianVisual='idle';state.guardianBeamHit=false;
    if(correct){state.answeredCorrect=(state.answeredCorrect||0)+1;const damage=Math.min(HP-state.correct,(state.activeSkills?.attackDamage(Math.max(1,state.bossAttackSteps||1))??Math.max(1,state.bossAttackSteps||1)));state.correct+=damage;state.index+=damage;state.attack=true;}
    else{if(state.activeSkills)state.activeSkills.damage(1);else if(state.petEffects)state.petEffects.damage(1);else state.hp=Math.max(0,state.hp-1);state.stunned=true;}
    return true;
  }
  function advance(state,delta,random=Math.random,clockDelta=delta){
    const events=[];
    const durationScale=state.guardianReducedMotion?0.5:1;
    let budget=Math.max(0,delta);
    let clockBudget=state.iceTimeActive?0:Math.max(0,clockDelta);
    function advanceMask(step){
      const before=state.guardianBlindMs;
      const activeStep=Math.min(step,clockBudget);clockBudget-=activeStep;
      state.guardianBlindMs=Math.max(0,before-activeStep);
      if(before>0&&!state.guardianBlindMs)events.push('blind-end');
    }
    while(budget>0&&state.guardianPhase!=='idle'){
      const enemyClock=['beam-charge','beam-hold'].includes(state.guardianPhase);
      if(enemyClock&&clockBudget<=0)break;
      const step=Math.min(budget,state.guardianRemaining,enemyClock?clockBudget:Infinity);
      state.guardianRemaining-=step;advanceMask(step);budget-=step;
      if(state.guardianRemaining>0)break;
      switch(state.guardianPhase){
        case 'player-attack':{
          const before=state.bossHp;state.bossHp=Math.max(0,HP-state.correct);state.guardianVisual=state.bossHp?'hit':'defeat';events.push('hit');
          for(const threshold of THRESHOLDS)if(before>threshold&&state.bossHp<=threshold&&!state.guardianThresholds.includes(threshold)){
            state.guardianThresholds.push(threshold);state.guardianPendingBeam=true;state.guardianPendingBeams=(state.guardianPendingBeams||0)+1;
          }
          state.guardianPhase=state.bossHp?'hit':'defeat';state.guardianRemaining=(state.bossHp?300:1000)*durationScale;
          break;}
        case 'hit':
          state.attack=false;
          if(state.guardianPendingBeam){
            if(clockBudget<=0)return events;
            state.guardianPendingBeams=Math.max(0,(state.guardianPendingBeams||1)-1);state.guardianPendingBeam=state.guardianPendingBeams>0;state.guardianPhase='beam-charge';state.guardianRemaining=600*durationScale;state.guardianVisual='attack';state.guardianBeamHit=false;events.push('beam-start');
          }else{state.guardianPhase='idle';state.guardianVisual='idle';state.locked=false;events.push('ready');}
          break;
        case 'beam-charge':
          state.guardianBlindMs=BLIND_MS;state.guardianBeamHit=true;state.locked=false;state.guardianPhase='beam-hold';state.guardianRemaining=300*durationScale;events.push('beam-contact');
          break;
        case 'beam-hold':
          state.guardianVisual='idle';state.guardianPhase='idle';state.guardianBeamHit=false;events.push('beam-end');
          if(state.guardianPendingBeams>0){state.locked=true;state.guardianPhase='hit';state.guardianRemaining=1;}
          break;
        case 'wrong':
          state.stunned=false;state.guardianPhase='idle';state.locked=false;events.push(state.hp?'ready':'defeat-player');break;
        case 'defeat':
          state.guardianPhase='idle';events.push('victory');break;
        default:throw new Error('Unknown guardian phase');
      }
    }
    advanceMask(budget);
    return events;
  }
  window.WORDORIA_GUARDIAN={HP,BLIND_MS,THRESHOLDS,maskChoice,deck,reset,answer,advance};
})();
