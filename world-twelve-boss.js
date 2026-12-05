/* World 12: one contact-driven combat clock for matching and spelling. */
(() => {
  'use strict';
  const EPS=1e-7;
  const ANIMATIONS={idle:[600,600],attack:[300,250,300],hit:[140,180,900]};
  function config(kind,level){
    if(!['bran','selka'].includes(kind))throw Error('Unknown World 12 boss');
    const elementary=level==='elementary';
    return {name:kind==='bran'?'권양감독 브란':'조율관 셀카',hp:kind==='bran'?(elementary?180:220):(elementary?220:280),questionType:elementary?'B':'C',periodMs:kind==='bran'?(elementary?20000:15000):(elementary?22000:16000),warningMs:kind==='bran'?(elementary?2500:1500):(elementary?3000:2000),firstExtra:kind==='bran'?(elementary?100:150):(elementary?150:200),shieldDurationMs:elementary?4000:5000,shieldReduction:elementary?.4:.5};
  }
  function reset(kind,level,dmg=1,reduced=false){
    const c=config(kind,level),attack=Number.isFinite(dmg)?Math.max(1,dmg):1;
    return {worldTwelveBoss:kind,worldTwelveLevel:level,worldTwelveMatching:c.questionType==='B',bossHp:c.hp,bossMaxHp:c.hp,bossAttackSteps:attack,storyTimeLimit:Math.max(180,Math.ceil(c.hp/attack)*(c.questionType==='B'?8:6))*1000,elapsed:0,index:0,correct:0,answeredCorrect:0,selectedEn:null,selectedKo:null,pendingPair:null,matched:new Set(),twelveReduced:reduced,twelveClosed:false,twelveAction:null,twelveIdleMs:0,twelveHitMs:0,twelveVictoryMs:null,twelveShieldMs:0,twelveNextPeriodic:c.periodMs,twelveHalfTriggered:false,twelveSkill:null,twelveNoticeMs:0,twelvePlayerHitMs:0};
  }
  const scale=s=>s.twelveReduced?.5:1;
  function stopSkills(s){s.twelveSkill=null;s.twelveShieldMs=0;s.twelveNoticeMs=0;}
  function clear(s){
    stopSkills(s);s.twelveClosed=true;s.twelveAction=null;s.pendingPair=null;s.selectedEn=null;s.selectedKo=null;s.queuedStoryPairs=[];s.attack=false;s.stunned=false;s.locked=true;s.iceTimeActive=false;s.timeStopped=false;
  }
  function unique(words){
    const en=new Set(),ko=new Set();
    return words.filter(e=>{const key=String(e[0]).toLowerCase(),meaning=String(e[2]);if(en.has(key)||ko.has(meaning))return false;en.add(key);ko.add(meaning);return true;});
  }
  function extend(out,shuffle){
    const cycle=shuffle(out.twelvePool.slice());
    if(cycle.length>1&&cycle[0][0]===out.at(-1)?.entry[0])cycle.push(cycle.shift());
    out.push(...cycle.map(entry=>({entry,mode:out.twelveMatching?'match':'spelling'})));
    return out;
  }
  function deck(words,shuffle,matching=true){
    const pool=unique(words);
    if(pool.length<(matching?5:1))throw Error('World 12 requires distinct vocabulary pairs');
    const out=[];out.twelvePool=pool;out.twelveMatching=matching;return extend(out,shuffle);
  }
  function board(s,shuffle){
    while(s.deck.length<s.index+5)extend(s.deck,shuffle);
    // A board spanning a cycle boundary must still contain five unique words.
    const seen=new Set();
    for(let i=s.index;i<s.index+5;i++){
      let j=i;
      while(j<s.deck.length&&seen.has(String(s.deck[j].entry[0]).toLowerCase()))j++;
      if(j===s.deck.length){extend(s.deck,shuffle);while(seen.has(String(s.deck[j].entry[0]).toLowerCase()))j++;}
      [s.deck[i],s.deck[j]]=[s.deck[j],s.deck[i]];seen.add(String(s.deck[i].entry[0]).toLowerCase());
    }
    s.matchBoard=s.deck.slice(s.index,s.index+5);
    const pairs=s.matchBoard.map((x,i)=>({entry:x.entry,id:s.index+i}));
    s.matchEn=shuffle(pairs.slice());s.matchKo=shuffle(pairs.slice());s.matched=new Set();s.selectedEn=null;s.selectedKo=null;s.pendingPair=null;s.queuedStoryPairs=[];s.iceTimeActive=false;s.petEffects?.onQuestion();
  }
  function available(s){return !s.done&&!s.paused&&!s.twelveClosed&&!s.locked&&!s.stunned&&!s.weavingStepDodging&&!s.twelveAction&&s.hp>0&&s.bossHp>0&&s.elapsed<s.storyTimeLimit;}
  function answer(s,correct,contactMs){
    if(!available(s))return false;
    const m=scale(s),contact=correct?(Number.isFinite(contactMs)?Math.max(0,contactMs):550*m):300*m;
    s.twelveAction={correct,elapsed:0,contactMs:contact,contact:false,duration:correct?contact+300*m:850*m};s.locked=true;s.attack=correct;s.stunned=!correct;
    if(!correct){s.iceTimeActive=false;s.timeStopped=false;s.slashCombo=0;}
    return true;
  }
  function pick(s,side,id,contactMs){
    if(!s.worldTwelveMatching||!available(s)||!['en','ko'].includes(side)||s.matched.has(id)||!s.matchEn?.some(x=>x.id===id))return null;
    s[side==='en'?'selectedEn':'selectedKo']=id;
    if(s.selectedEn===null||s.selectedKo===null)return 'selected';
    const correct=s.selectedEn===s.selectedKo;s.pendingPair=correct?id:null;s.selectedEn=null;s.selectedKo=null;
    if(!answer(s,correct,contactMs))return null;
    return correct?'correct':'wrong';
  }
  function damage(s,amount){
    if(s.done||s.paused||s.twelveClosed||s.hp<=0||s.bossHp<=0||!Number.isFinite(amount)||amount<=0)return 0;
    const c=config(s.worldTwelveBoss,s.worldTwelveLevel),applied=Math.min(s.bossHp,amount*(s.twelveShieldMs>0?1-c.shieldReduction:1));
    s.bossHp=Math.max(0,Math.round((s.bossHp-applied)*1000000)/1000000);s.twelveHitMs=320*scale(s);
    if(s.bossHp<=0){stopSkills(s);s.twelveVictoryMs=1220*scale(s);s.twelveAction=null;s.pendingPair=null;s.attack=false;s.locked=true;s.iceTimeActive=false;s.timeStopped=false;}
    else if(!s.twelveHalfTriggered&&s.bossHp<=s.bossMaxHp/2){s.twelveHalfTriggered=true;s.twelveSkill={elapsed:0,contact:false};}
    return applied;
  }
  function hurt(s){
    if(s.activeSkills)s.activeSkills.damage(1);else if(s.petEffects)s.petEffects.damage(1);else s.hp=Math.max(0,s.hp-1);
    s.twelvePlayerHitMs=250;
  }
  function reorder(items,matched,shuffle){
    const remaining=items.filter(x=>!matched.has(x.id));let mixed=shuffle(remaining.slice());
    if(mixed.length>1&&mixed.every((x,i)=>x===remaining[i]))mixed.push(mixed.shift());
    let i=0;return items.map(x=>matched.has(x.id)?x:mixed[i++]);
  }
  function periodic(s,shuffle,events){
    const c=config(s.worldTwelveBoss,s.worldTwelveLevel);
    while(s.elapsed>=s.twelveNextPeriodic-EPS){
      s.twelveNextPeriodic+=c.periodMs;
      if(s.worldTwelveBoss==='bran')s.twelveShieldMs=c.shieldDurationMs;
      else if(s.worldTwelveMatching&&s.matchEn){s.matchEn=reorder(s.matchEn,s.matched,shuffle);s.matchKo=reorder(s.matchKo,s.matched,shuffle);}
      else if(s.question?.choices){const original=s.question.choices;s.question.choices=shuffle(original.slice());if(original.length>1&&s.question.choices.every((x,i)=>x===original[i]))s.question.choices.push(s.question.choices.shift());}
      s.twelveNoticeMs=1200;events.push('skill-feedback');
    }
  }
  function advance(s,delta,shuffle,onNextQuestion,onCorrectContact){
    if(s.done||s.paused||s.twelveClosed||!Number.isFinite(delta)||delta<=0)return [];
    const events=[],c=config(s.worldTwelveBoss,s.worldTwelveLevel),m=scale(s);let left=delta;
    while(left>EPS){
      if(s.hp<=0){clear(s);events.push('defeat');break;}
      if(s.twelveVictoryMs!==null){const step=Math.min(left,s.twelveVictoryMs);s.twelveVictoryMs-=step;left-=step;if(s.twelveVictoryMs<=EPS){clear(s);events.push('victory');break;}continue;}
      const a=s.twelveAction,k=s.twelveSkill,frozen=s.iceTimeActive||s.timeStopped||s.petTimeMs>0;
      if(!frozen)periodic(s,shuffle,events);
      let step=Math.min(left,50);
      if(a)step=Math.min(step,Math.max(0,(a.contact?a.duration:a.contactMs)-a.elapsed));
      if(s.petTimeMs>0)step=Math.min(step,s.petTimeMs);
      const effectBoundary=s.activeSkills?.nextEventIn?.();if(effectBoundary>EPS)step=Math.min(step,effectBoundary);
      if(!frozen){
        step=Math.min(step,Math.max(0,s.storyTimeLimit-s.elapsed),Math.max(0,s.twelveNextPeriodic-s.elapsed));
        if(s.twelveShieldMs>EPS)step=Math.min(step,s.twelveShieldMs);
        if(k)step=Math.min(step,Math.max(0,(k.contact?c.warningMs+850*m:c.warningMs+300*m)-k.elapsed));
      }
      left=Math.max(0,left-step);
      if(a)a.elapsed+=step;
      s.twelveHitMs=Math.max(0,s.twelveHitMs-step);s.twelvePlayerHitMs=Math.max(0,s.twelvePlayerHitMs-step);
      if(!frozen){
        s.elapsed+=step;s.twelveIdleMs+=step;if(k)k.elapsed+=step;
        const shield=s.twelveShieldMs;s.twelveShieldMs=Math.max(0,shield-step);s.twelveNoticeMs=Math.max(0,s.twelveNoticeMs-step);if(shield>0&&!s.twelveShieldMs)events.push('skill-feedback');
      }
      if(s.elapsed>=s.storyTimeLimit-EPS){clear(s);events.push('timeout');break;}
      // Shields expire before shared burn/player contact; new periodic shields
      // apply at their exact boundary. Pending attacks continue during freezes.
      if(!frozen)periodic(s,shuffle,events);
      if(s.petEffects)s.petEffects.advance(step);else if(s.petTimeMs>0)s.petTimeMs=Math.max(0,s.petTimeMs-step);
      if(s.activeSkills?.advance?.(step))events.push('skill-feedback');
      if(s.hp<=0){clear(s);events.push('defeat');break;}
      if(s.bossHp<=0)continue;
      if(a===s.twelveAction&&a&&!a.contact&&a.elapsed>=a.contactMs-EPS){
        a.contact=true;
        if(a.correct){
          if(s.worldTwelveMatching){s.matched.add(s.pendingPair);s.pendingPair=null;}
          s.correct++;s.answeredCorrect++;s.index++;
          damage(s,s.activeSkills?.attackDamage(s.bossAttackSteps)??s.bossAttackSteps);
          // Shared correct-answer passives are dispatched by the root contact handler.
          if(!s.worldTwelveMatching||s.matched.size===s.matchBoard.length)s.iceTimeActive=false;
          onCorrectContact?.();events.push('correct-contact');
        }else{hurt(s);events.push('wrong-contact');}
      }
      if(s.hp<=0){clear(s);events.push('defeat');break;}
      if(s.bossHp<=0)continue;
      // Player contact wins a tie with a harmful boss skill.
      if(!frozen&&k===s.twelveSkill&&k&&!k.contact&&k.elapsed>=c.warningMs+300*m-EPS){k.contact=true;hurt(s);events.push('skill-contact','skill-feedback');}
      if(s.hp<=0){clear(s);events.push('defeat');break;}
      if(!frozen&&k===s.twelveSkill&&k&&k.elapsed>=c.warningMs+850*m-EPS){s.twelveSkill=null;events.push('skill-feedback');}
      if(a===s.twelveAction&&a&&a.elapsed>=a.duration-EPS){
        s.twelveAction=null;s.locked=false;s.attack=false;s.stunned=false;
        if(a.correct){
          if(s.worldTwelveMatching){if(s.matched.size===s.matchBoard.length)board(s,shuffle);}
          else{while(s.deck.length<=s.index)extend(s.deck,shuffle);onNextQuestion?.();}
          events.push('next');
        }else events.push('next');
      }
      // All zero boundaries are settled above before the next iteration.
    }
    return events;
  }
  function visual(s){
    const m=scale(s);let action='idle',elapsed=s.twelveReduced?0:s.twelveIdleMs%1200;
    if(s.twelveVictoryMs!==null||s.bossHp<=0){action='hit';elapsed=s.twelveClosed?1220:1220-s.twelveVictoryMs/m;}
    else if(s.twelveHitMs>0){action='hit';elapsed=140;}
    else if(s.twelveAction&&!s.twelveAction.correct){action='attack';elapsed=s.twelveAction.elapsed/m;}
    else if(s.twelveSkill){action='attack';elapsed=s.twelveSkill.elapsed<config(s.worldTwelveBoss,s.worldTwelveLevel).warningMs?0:(s.twelveSkill.elapsed-config(s.worldTwelveBoss,s.worldTwelveLevel).warningMs)/m;}
    const durations=ANIMATIONS[action];let frame=0;
    while(frame<durations.length-1&&elapsed>=durations[frame]){elapsed-=durations[frame];frame++;}
    return {action,frame0Based:frame,frame,count:durations.length,width:448,height:384,motion:'none'};
  }
  function skillVisual(s){
    const c=config(s.worldTwelveBoss,s.worldTwelveLevel),warning=Boolean(s.twelveSkill&&s.twelveSkill.elapsed<c.warningMs);
    let notice='';
    if(s.twelveSkill)notice=(s.worldTwelveBoss==='bran'?'권양추 강타':'받침 공명')+(warning?` · ${(Math.max(0,c.warningMs-s.twelveSkill.elapsed)/1000).toFixed(1)}초`:'!');
    else if(s.twelveShieldMs>0)notice=`권양 방패 · 피해 ${Math.round(c.shieldReduction*100)}% 감소 · ${(s.twelveShieldMs/1000).toFixed(1)}초`;
    else if(s.twelveNoticeMs>0&&s.worldTwelveBoss==='selka')notice='받침 재조율 · 남은 보기 재배열';
    return {notice,shield:s.twelveShieldMs>0,warning,playerHit:s.twelvePlayerHitMs>0};
  }
  window.WORDORIA_WORLD_TWELVE_BOSS={ANIMATIONS,config,reset,deck,extend,board,pick,answer,advance,damage,clear,visual,skillVisual};
})();
