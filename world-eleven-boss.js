/* World 11: five-pair matching boards with contact-driven HP combat. */
(() => {
  'use strict';
  const KINDS=Object.freeze({garel:{name:'쇄문장 가렐',hp:200},orden:{name:'병참관 오르덴',hp:240}});
  const ANIMATIONS={idle:[400,400,400],attack:[300,250,300],hit:[140,180,600]};
  const THRESHOLDS=[80,60,40,20];
  const periodicMs=s=>s.worldElevenBoss==='garel'?15000:12000;
  const scale=s=>s.guardianReducedMotion?.5:1;
  const timeLimit=(hp,dmg)=>Math.max(180,Math.ceil(hp/Math.max(1,dmg))*6)*1000;
  function reset(kind,dmg=1){
    if(!KINDS[kind])throw Error('Unknown World 11 boss');
    const hp=KINDS[kind].hp;
    return {guardian:true,worldElevenBoss:kind,bossHp:hp,bossMaxHp:hp,bossAttackSteps:Math.max(1,dmg),storyTimeLimit:timeLimit(hp,dmg),guardianPhase:'idle',guardianRemaining:0,fortressClock:0,fortressIdleMs:0,fortressStopped:false,fortressWrongContact:false,pendingPair:null,selectedKo:null,selectedEn:null,answeredCorrect:0,
      fortressNextPeriodic:kind==='garel'?15000:12000,fortressPeriodicPending:false,fortressShieldMs:0,fortressVulnerableMs:0,fortressTriggered:[],fortressQueue:[],fortressSkill:'',fortressSkillMs:0,fortressHookCorrect:0,fortressSkillHits:0,fortressRecoveryMs:0,fortressCastMs:0,fortressNotice:'',fortressNoticeMs:0,fortressPlayerHitMs:0};
  }
  function clearSkills(s){
    s.fortressQueue=[];s.fortressSkill='';s.fortressSkillMs=0;s.fortressShieldMs=0;s.fortressVulnerableMs=0;s.fortressRecoveryMs=0;s.fortressCastMs=0;s.fortressPeriodicPending=false;s.fortressNotice='';s.fortressNoticeMs=0;s.fortressPlayerHitMs=0;
  }
  function clear(s){
    clearSkills(s);
    s.fortressStopped=true;s.pendingPair=null;s.selectedKo=null;s.selectedEn=null;s.queuedStoryPairs=[];s.iceTimeActive=false;s.timeStopped=false;s.attack=false;s.locked=true;
  }
  function extend(out,shuffle){
    const cycle=shuffle(out.fortressPool.slice());
    if(cycle[0][0]===out.at(-1)?.entry[0])[cycle[0],cycle[1]]=[cycle[1],cycle[0]];
    out.push(...cycle.map(entry=>({entry,mode:'match'})));
  }
  function deck(words,shuffle){
    if(words.length!==30||new Set(words.map(e=>e[0].toLowerCase())).size!==30||new Set(words.map(e=>e[2])).size!==30)throw Error('World 11 requires 30 distinct pairs');
    const out=[];out.fortressPool=words.slice();extend(out,shuffle);return out;
  }
  function board(s,shuffle){
    while(s.deck.length<s.index+5)extend(s.deck,shuffle);
    s.matchBoard=s.deck.slice(s.index,s.index+5);const pairs=s.matchBoard.map((x,i)=>({entry:x.entry,id:s.index+i}));
    s.matchKo=shuffle(pairs.slice());s.matchEn=shuffle(pairs.slice());s.matched=new Set();s.pendingPair=null;s.selectedKo=null;s.selectedEn=null;s.queuedStoryPairs=[];s.iceTimeActive=false;
  }
  function pick(s,side,id,contactMs){
    if(s.done||s.paused||s.fortressStopped||s.locked||s.stunned||s.weavingStepDodging||s.hp<=0||s.bossHp<=0||s.elapsed>=s.storyTimeLimit||s.guardianPhase!=='idle'||!['ko','en'].includes(side)||s.matched.has(id)||!s.matchEn.some(x=>x.id===id))return false;
    s[side==='ko'?'selectedKo':'selectedEn']=id;
    if(s.selectedKo===null||s.selectedEn===null)return 'selected';
    const correct=s.selectedKo===s.selectedEn;s.pendingPair=correct?id:null;s.selectedKo=null;s.selectedEn=null;s.locked=true;s.timeStopped=false;
    s.guardianPhase=correct?'player-attack':'wrong';s.guardianRemaining=correct?Math.max(1,contactMs):850*scale(s);s.fortressWrongContact=false;
    if(correct)s.attack=true;
    else{s.iceTimeActive=false;s.slashCombo=0;s.stunned=true;}
    return correct?'correct':'wrong';
  }
  function damage(s,amount){
    if(s.done||s.paused||s.fortressStopped||s.hp<=0||s.bossHp<=0||!Number.isFinite(amount)||amount<=0)return 0;
    const multiplier=(s.fortressShieldMs>0?.3:1)*(s.fortressVulnerableMs>0?1.5:1);
    const applied=Math.min(s.bossHp,Math.round(amount*multiplier*100)/100);s.bossHp=Math.max(0,Math.round((s.bossHp-applied)*100)/100);
    if(!s.bossHp){clearSkills(s);s.guardianPhase='defeat';s.guardianRemaining=920*scale(s);s.locked=true;s.pendingPair=null;s.iceTimeActive=false;s.timeStopped=false;s.selectedKo=null;s.selectedEn=null;}
    else for(const threshold of THRESHOLDS)if(s.bossHp*100<=s.bossMaxHp*threshold&&!s.fortressTriggered.includes(threshold)){
      s.fortressTriggered.push(threshold);s.fortressQueue.push(threshold);
    }
    return applied;
  }
  function hurtPlayer(s,events){
    if(s.activeSkills)s.activeSkills.damage(1);else if(s.petEffects)s.petEffects.damage(1);else s.hp=Math.max(0,s.hp-1);
    s.fortressPlayerHitMs=250;events.push('boss-skill-contact');
  }
  function reorder(s,items,shuffle){
    const remaining=items.filter(x=>!s.matched.has(x.id));let mixed=shuffle(remaining.slice());
    // A random identity permutation must still visibly reorder two or more cards.
    if(mixed.length>1&&mixed.every((x,i)=>x.id===remaining[i].id))mixed=mixed.slice(1).concat(mixed[0]);
    let i=0;return items.map(x=>s.matched.has(x.id)?x:mixed[i++]);
  }
  function settleSkillStatuses(s,shuffle,events){
    if(s.bossHp<=0||s.hp<=0||s.fortressStopped)return;
    if(s.elapsed>=s.fortressNextPeriodic){s.fortressPeriodicPending=true;s.fortressNextPeriodic+=periodicMs(s);}
    if(s.fortressPeriodicPending&&(s.worldElevenBoss==='garel'||s.guardianPhase==='idle'&&!s.locked&&!s.stunned&&!s.weavingStepDodging&&s.matchEn.some(x=>!s.matched.has(x.id)))){
      s.fortressPeriodicPending=false;s.fortressCastMs=1200;
      if(s.worldElevenBoss==='garel')s.fortressShieldMs=6000;
      else{
        s.matchKo=reorder(s,s.matchKo,shuffle);s.matchEn=reorder(s,s.matchEn,shuffle);
        s.selectedKo=null;s.selectedEn=null;s.eagleEyePairId=null;
      }
      events.push('skill-feedback');
    }
    if(s.fortressSkill){
      const hook=s.fortressSkill==='hook',end=hook?3850:4200;
      if(s.fortressSkillMs>=end){
        s.fortressSkill='';s.fortressRecoveryMs=hook?850:3000;
        if(!hook)s.fortressVulnerableMs=3000;
        events.push('skill-feedback');
      }
    }
  }
  function interruptHook(s,events){
    if(s.fortressSkill==='hook'&&s.fortressHookCorrect>=3&&s.fortressSkillMs<=3000){
      s.fortressSkill='';s.fortressRecoveryMs=850;s.fortressNotice='갈고리 포획 저지!';s.fortressNoticeMs=1200;events.push('skill-feedback');
    }
  }
  function settleSkills(s,shuffle,events){
    if(s.bossHp<=0||s.hp<=0||s.fortressStopped)return;
    settleSkillStatuses(s,shuffle,events);
    interruptHook(s,events);
    if(s.fortressSkill){
      const hook=s.fortressSkill==='hook',warning=hook?3000:2500,hits=hook?1:2;
      while(s.fortressSkillHits<hits&&s.fortressSkillMs>=warning+550+s.fortressSkillHits*850){
        s.fortressSkillHits++;hurtPlayer(s,events);
        if(s.hp<=0)return;
      }
    }
    if(!s.fortressSkill&&s.fortressRecoveryMs===0&&s.fortressQueue.length&&s.guardianPhase==='idle'&&!s.locked&&!s.stunned&&!s.weavingStepDodging){
      s.fortressQueue.shift();s.fortressSkill=s.worldElevenBoss==='garel'?'hook':'overload';s.fortressSkillMs=0;s.fortressHookCorrect=0;s.fortressSkillHits=0;s.fortressNoticeMs=0;events.push('skill-feedback');
    }
  }
  function skillBoundary(s){
    const boundaries=[s.fortressNextPeriodic-s.elapsed];
    for(const key of ['fortressShieldMs','fortressVulnerableMs','fortressRecoveryMs','fortressCastMs','fortressNoticeMs'])if(s[key]>0)boundaries.push(s[key]);
    if(s.fortressSkill){
      const warning=s.fortressSkill==='hook'?3000:2500,hits=s.fortressSkill==='hook'?1:2;
      for(const t of [warning,...Array.from({length:hits},(_,i)=>warning+550+i*850),warning+850*hits])if(t>s.fortressSkillMs)boundaries.push(t-s.fortressSkillMs);
    }
    return Math.min(...boundaries.filter(n=>n>0));
  }
  function advanceSkillClocks(s,step,events){
    if(s.fortressSkill)s.fortressSkillMs+=step;
    for(const key of ['fortressShieldMs','fortressVulnerableMs','fortressRecoveryMs','fortressCastMs','fortressNoticeMs']){
      const before=s[key];s[key]=Math.max(0,before-step);if(before>0&&s[key]===0)events.push('skill-feedback');
    }
  }
  function skillVisual(s){
    let effect='',notice='',progress=0;
    if(s.fortressSkill){
      const hook=s.fortressSkill==='hook',warning=hook?3000:2500,t=s.fortressSkillMs;
      effect=hook?'hook':'overload';progress=Math.min(1,t/warning);
      notice=hook?(t<warning?`갈고리 포획 · ${(Math.max(0,warning-t)/1000).toFixed(1)}초 · ${s.fortressHookCorrect}/3쌍`:'갈고리 포획!'):(t<warning?`결정 과부하 · ${(Math.max(0,warning-t)/1000).toFixed(1)}초 후 2연타`:`결정 과부하 · ${Math.min(2,s.fortressSkillHits+1)}/2타`);
      if(t>=warning)effect+='-strike';
    }else if(s.fortressNoticeMs>0){effect='interrupted';notice=s.fortressNotice;}
    else if(s.fortressVulnerableMs>0){effect='vulnerable';notice=`과부하 빈틈 · 받는 피해 +50% · ${(s.fortressVulnerableMs/1000).toFixed(1)}초`;}
    else if(s.fortressCastMs>0&&s.worldElevenBoss==='orden'){effect='reorder';notice='수송진 재편 · 남은 카드 재배열!';}
    else if(s.fortressShieldMs>0){effect='shield';notice=`쇄문 방패 · 피해 70% 감소 · ${(s.fortressShieldMs/1000).toFixed(1)}초`;}
    const title=effect.startsWith('hook')?'갈고리 포획':effect.startsWith('overload')?'결정 과부하':effect==='shield'?'쇄문 방패':effect==='reorder'?'수송진 재편':effect==='vulnerable'?'과부하 빈틈':effect==='interrupted'?'갈고리 포획 저지!':'';
    return {effect,notice,title,progress,shield:s.fortressShieldMs>0,reordering:s.worldElevenBoss==='orden'&&s.fortressCastMs>0,vulnerable:s.fortressVulnerableMs>0,playerHit:s.fortressPlayerHitMs>0,impact:s.fortressPlayerHitMs/250,castProgress:1-s.fortressCastMs/1200};
  }
  function visual(s){
    const m=scale(s);let action='idle',elapsed=s.guardianReducedMotion?0:s.fortressIdleMs%1200;
    if(s.guardianPhase==='wrong'){action='attack';elapsed=850-s.guardianRemaining/m;}
    else if(s.guardianPhase==='hit'){action='hit';elapsed=140;}
    else if(s.guardianPhase==='defeat'||s.bossHp===0){action='hit';elapsed=s.fortressStopped?920:920-s.guardianRemaining/m;}
    let motion='none',skillFrame=null;
    // The existing complete SD poses are reused; only skill-specific playback and
    // transforms change. Hit/knockdown always takes precedence over skill poses.
    if(action==='idle'&&s.fortressSkill){
      const hook=s.fortressSkill==='hook',warning=hook?3000:2500,t=s.fortressSkillMs;
      action='attack';elapsed=t<warning?0:(t-warning)%850;
      skillFrame=elapsed<300?0:elapsed<650?1:2;
      if(!s.guardianReducedMotion){
        const p=t<warning?t/warning:Math.sin(Math.min(1,elapsed/550)*Math.PI);
        motion=hook?`translateX(${-p*16}px) rotate(${-p*3}deg)`:`translateY(${-p*5}px) rotate(${p*3}deg)`;
      }
    }else if(action==='idle'&&s.fortressCastMs>0){
      action='attack';elapsed=s.worldElevenBoss==='garel'?300:Math.min(849,1200-s.fortressCastMs);
    }
    const durations=ANIMATIONS[action];let frame=0;
    while(frame<durations.length-1&&elapsed>=durations[frame]){elapsed-=durations[frame];frame++;}
    if(skillFrame!==null)frame=skillFrame;
    return {action,frame,count:3,width:448,height:384,motion};
  }
  function advance(s,delta,shuffle){
    if(s.done||s.paused||s.fortressStopped||!Number.isFinite(delta)||delta<=0)return [];
    const events=[],m=scale(s);let budget=delta;
    while(budget>0){
      if(s.hp<=0){clear(s);events.push('defeat-player');break;}
      const phase=s.guardianPhase,clockOn=s.bossHp>0&&!s.iceTimeActive&&!s.timeStopped&&!(s.petTimeMs>0);
      if(clockOn)settleSkills(s,shuffle,events);
      let step=Math.min(budget,50,s.activeSkills?.nextEventIn?.()??Infinity);
      if(clockOn)step=Math.min(step,skillBoundary(s));
      if(phase!=='idle')step=Math.min(step,s.guardianRemaining);
      if(phase==='wrong'&&!s.fortressWrongContact)step=Math.min(step,Math.max(0,s.guardianRemaining-300*m));
      if(s.petTimeMs>0)step=Math.min(step,s.petTimeMs);
      if(clockOn)step=Math.min(step,Math.max(0,s.storyTimeLimit-s.elapsed));
      budget-=step;
      s.fortressPlayerHitMs=Math.max(0,s.fortressPlayerHitMs-step);
      if(clockOn){s.elapsed+=step;s.fortressClock=s.elapsed;s.fortressIdleMs+=step;advanceSkillClocks(s,step,events);}
      // Expiry wins a tie with contact and cannot award a late victory.
      if(s.bossHp>0&&s.elapsed>=s.storyTimeLimit){clear(s);events.push('timeout');break;}
      // Apply a shield/vulnerability's exact boundary before burn or player
      // contact, but resolve harmful skill contacts after the player's answer.
      if(clockOn)settleSkillStatuses(s,shuffle,events);
      s.petEffects?.advance(step);
      if(s.activeSkills?.advance(step))events.push('skill-feedback');
      // Burn damage can replace a pending action with the knockdown state.
      if(phase!==s.guardianPhase)continue;
      if(phase==='idle'){
        if(clockOn)settleSkills(s,shuffle,events);
        if(s.hp<=0){clear(s);events.push('defeat-player');break;}
        continue;
      }
      s.guardianRemaining=Math.max(0,s.guardianRemaining-step);
      if(phase==='wrong'&&!s.fortressWrongContact&&s.guardianRemaining<=300*m){
        s.fortressWrongContact=true;
        if(s.activeSkills)s.activeSkills.damage(1);else if(s.petEffects)s.petEffects.damage(1);else s.hp=Math.max(0,s.hp-1);
        events.push('wrong-contact');if(s.hp<=0){clear(s);events.push('defeat-player');break;}
      }
      if(s.guardianRemaining<=0&&phase==='player-attack'){
        s.matched.add(s.pendingPair);s.pendingPair=null;s.correct++;s.index++;s.answeredCorrect++;
        const amount=s.activeSkills?.attackDamage(s.bossAttackSteps)??s.bossAttackSteps;damage(s,amount);
        if(s.fortressSkill==='hook'&&s.fortressSkillMs<=3000)s.fortressHookCorrect++;
        interruptHook(s,events);
        s.activeSkills?.observeCorrect?.();s.petEffects?.onCorrect();
        if(s.matched.size===s.matchBoard.length)s.iceTimeActive=false;
        if(s.bossHp>0){s.guardianPhase='hit';s.guardianRemaining=300*m;}
        events.push('hit');
      }else if(s.guardianRemaining<=0&&phase==='defeat'){
        clear(s);events.push('victory');break;
      }else if(s.guardianRemaining<=0){
        s.attack=false;s.stunned=false;s.locked=false;s.guardianPhase='idle';
        events.push(s.matched.size===s.matchBoard.length?'board-ready':'ready');
        // The renderer supplies the next board; no unused large delta can skip it.
      }
      if(clockOn)settleSkills(s,shuffle,events);
      if(s.hp<=0){clear(s);events.push('defeat-player');break;}
      if(events.includes('board-ready'))break;
    }
    return events;
  }
  window.WORDORIA_WORLD_ELEVEN_BOSS={KINDS,ANIMATIONS,timeLimit,reset,clear,deck,board,pick,damage,visual,skillVisual,advance};
})();
