/* World 12: level-specific question groups and contact-timed boss combat. */
(() => {
  'use strict';
  const KINDS=Object.freeze({bran:{name:'권양감독 브란',hp:180},selka:{name:'조율관 셀카',hp:220},hexaron:{name:'육주 수호자 헥사론',hp:320}});
  const ANIMATIONS={idle:[300,300,300],attack:[180,180,180],hit:[180,180,180]};
  const reduced=s=>s.guardianReducedMotion?.5:1;
  const middle=s=>s.worldTwelveLevel==='middle';
  const periodic=s=>s.worldTwelveBoss==='bran'?(middle(s)?15000:20000):(middle(s)?16000:22000);
  const warning=s=>s.worldTwelveBoss==='bran'?(middle(s)?1500:2500):(middle(s)?2000:3000);
  const timeLimit=(hp,dmg,level='elementary')=>Math.max(180,Math.ceil(hp/Math.max(1,dmg))*(level==='middle'?6:8))*1000;
  function reset(kind,learningLevel='elementary',dmg=1,skillNames){
    if(!KINDS[kind])throw Error('Unknown World 12 boss');
    const level=learningLevel==='elementary'?'elementary':'middle';
    const hp=kind==='hexaron'?(level==='middle'?400:320):kind==='bran'?(level==='middle'?220:180):(level==='middle'?280:220);
    const s={guardian:true,worldTwelveBoss:kind,worldTwelveLevel:level,worldTwelveDeckSize:level==='middle'?30:20,bossHp:hp,bossMaxHp:hp,bossAttackSteps:Math.max(1,Number(dmg)||1),storyTimeLimit:timeLimit(hp,dmg,level),guardianPhase:'idle',guardianRemaining:0,pendingPair:null,selectedKo:null,selectedEn:null,answeredCorrect:0,w12Stopped:false,w12IdleMs:0,w12ShieldMs:0,w12CastMs:0,w12PlayerHitMs:0,w12ThresholdTriggered:false,w12ThresholdPending:false,w12Skill:'',w12SkillMs:0,w12SkillContact:false,w12WrongContact:false};
    s.w12NextPeriodic=periodic(s);s.w12SkillNames=skillNames;return s;
  }
  function clearSkills(s){s.w12ThresholdQueue=0;s.w12ShieldMs=0;s.w12CastMs=0;s.w12PlayerHitMs=0;s.w12ThresholdPending=false;s.w12Skill='';s.w12SkillMs=0;s.w12SkillContact=false;}
  function clear(s){clearSkills(s);s.w12Stopped=true;s.pendingPair=null;s.selectedKo=null;s.selectedEn=null;s.queuedStoryPairs=[];s.iceTimeActive=false;s.timeStopped=false;s.attack=false;s.stunned=false;s.locked=true;}
  function extend(out,shuffle){
    const cycle=shuffle(out.worldTwelvePool.slice());
    if(cycle.length>1&&cycle[0][0]===out.at(-1)?.entry[0])[cycle[0],cycle[1]]=[cycle[1],cycle[0]];
    out.push(...cycle.map(entry=>({entry,mode:'match'})));
  }
  function deck(words,shuffle,count=20){
    if(![20,30].includes(count)||words.length<count)throw Error('World 12 requires its full vocabulary pool');
    const pool=words.slice(0,count);
    if(new Set(pool.map(e=>e[0].toLowerCase())).size!==count||new Set(pool.map(e=>e[2])).size!==count)throw Error('World 12 requires distinct pairs');
    const out=[];out.worldTwelvePool=pool;extend(out,shuffle);return out;
  }
  function spelling(entry,shuffle,index){
    const word=entry[0],internal=Array.from({length:Math.max(0,word.length-2)},(_,i)=>i+1).filter(i=>/[a-z]/i.test(word[i]));
    if(!internal.length)throw Error('World 12 spelling words require internal letters');
    const hidden=shuffle(internal).slice(0,Math.min(internal.length,1+(index%2))).sort((a,b)=>a-b);
    const answer=hidden.map(i=>word[i]).join(''),wrong=[];
    for(let i=0;wrong.length<3;i++){
      const choice=Array.from(answer,(_,j)=>'abcdefghijklmnopqrstuvwxyz'[(i+j*7)%26]).join('');
      if(choice.toLowerCase()!==answer.toLowerCase()&&!wrong.includes(choice))wrong.push(choice);
    }
    return {entry,mode:'spelling',prompt:Array.from(word,(c,i)=>hidden.includes(i)?'□':c).join(''),meaning:entry[2],hidden,answer,choices:shuffle([answer,...wrong])};
  }
  function board(s,shuffle){
    const count=middle(s)?1:5;
    while(s.deck.length<s.index+count)extend(s.deck,shuffle);
    if(middle(s))s.question=spelling(s.deck[s.index].entry,shuffle,s.index);
    else{
      s.matchBoard=s.deck.slice(s.index,s.index+5);
      const pairs=s.matchBoard.map((x,i)=>({entry:x.entry,id:s.index+i}));
      s.matchKo=shuffle(pairs.slice());s.matchEn=shuffle(pairs.slice());s.matched=new Set();
    }
    s.pendingPair=null;s.selectedKo=null;s.selectedEn=null;s.queuedStoryPairs=[];s.iceTimeActive=false;
  }
  function canAnswer(s){return !s.done&&!s.paused&&!s.w12Stopped&&!s.locked&&!s.stunned&&!s.weavingStepDodging&&s.hp>0&&s.bossHp>0&&s.elapsed<s.storyTimeLimit&&s.guardianPhase==='idle';}
  function startAnswer(s,correct,contactMs){
    s.locked=true;s.timeStopped=false;s.eagleEyeActive=false;s.w12WrongContact=false;
    s.guardianPhase=correct?'player-attack':'wrong';s.guardianRemaining=correct?Math.max(1,Number(contactMs)||1):540*reduced(s);
    if(correct)s.attack=true;else{s.iceTimeActive=false;s.slashCombo=0;s.stunned=true;}
    return correct?'correct':'wrong';
  }
  function pick(s,side,id,contactMs){
    if(middle(s)||!canAnswer(s)||!['ko','en'].includes(side)||s.matched.has(id)||!s.matchEn.some(x=>x.id===id))return false;
    s[side==='ko'?'selectedKo':'selectedEn']=id;
    if(s.selectedKo===null||s.selectedEn===null)return 'selected';
    const correct=s.selectedKo===s.selectedEn;s.pendingPair=correct?id:null;s.selectedKo=null;s.selectedEn=null;
    return startAnswer(s,correct,contactMs);
  }
  function answer(s,correct,contactMs){if(!middle(s)||!canAnswer(s))return false;return startAnswer(s,!!correct,contactMs);}
  function damage(s,amount){
    if(s.done||s.paused||s.w12Stopped||s.hp<=0||s.bossHp<=0||!Number.isFinite(amount)||amount<=0)return 0;
    const before=s.bossHp,multiplier=s.w12ShieldMs>0?(middle(s)?.5:.6):1;
    const applied=Math.min(before,Math.round(amount*multiplier*100)/100);s.bossHp=Math.max(0,Math.round((before-applied)*100)/100);
    if(!s.bossHp){clearSkills(s);s.guardianPhase='defeat';s.guardianRemaining=540*reduced(s);s.locked=true;s.pendingPair=null;s.attack=false;s.iceTimeActive=false;s.timeStopped=false;s.selectedKo=null;s.selectedEn=null;}
    else if(s.worldTwelveBoss==='hexaron'){
      s.w12ThresholdQueue=(s.w12ThresholdQueue||0)+[.75,.5,.25].filter(t=>before>s.bossMaxHp*t&&s.bossHp<=s.bossMaxHp*t).length;
      s.w12ThresholdPending=s.w12ThresholdQueue>0;
    }else if(!s.w12ThresholdTriggered&&before>s.bossMaxHp*.5&&s.bossHp<=s.bossMaxHp*.5){s.w12ThresholdTriggered=true;s.w12ThresholdPending=true;}
    return applied;
  }
  function hurtPlayer(s,events,event){
    if(s.activeSkills)s.activeSkills.damage(1);else if(s.petEffects)s.petEffects.damage(1);else s.hp=Math.max(0,s.hp-1);
    s.w12PlayerHitMs=250;events.push(event);
  }
  function reorder(items,shuffle,fixed=()=>false){
    const available=items.filter(x=>!fixed(x));let mixed=shuffle(available.slice());
    if(mixed.length>1&&mixed.every((x,i)=>x===available[i]))mixed=mixed.slice(1).concat(mixed[0]);
    let n=0;return items.map(x=>fixed(x)?x:mixed[n++]);
  }
  function settlePeriodic(s,shuffle,events){
    if(s.elapsed<s.w12NextPeriodic)return;
    if(s.worldTwelveBoss==='selka'&&(s.guardianPhase!=='idle'||s.locked||s.stunned||s.weavingStepDodging))return;
    s.w12NextPeriodic+=periodic(s);s.w12CastMs=1200;
    if(s.worldTwelveBoss==='bran'||s.worldTwelveBoss==='hexaron')s.w12ShieldMs=middle(s)?5000:4000;
    else if(middle(s))s.question.choices=reorder(s.question.choices,shuffle);
    else{
      s.matchKo=reorder(s.matchKo,shuffle,x=>s.matched.has(x.id));s.matchEn=reorder(s.matchEn,shuffle,x=>s.matched.has(x.id));
      s.selectedKo=null;s.selectedEn=null;s.eagleEyePairId=null;
    }
    events.push('skill-feedback');
  }
  function settleSkills(s,shuffle,events){
    if(s.bossHp<=0||s.hp<=0||s.w12Stopped)return;
    settlePeriodic(s,shuffle,events);
    if(s.w12Skill){
      if(!s.w12SkillContact&&s.w12SkillMs>=warning(s)+180*reduced(s)){s.w12SkillContact=true;hurtPlayer(s,events,'boss-skill-contact');}
      if(s.w12SkillMs>=warning(s)+540*reduced(s)){s.w12Skill='';events.push('skill-feedback');}
    }
    if(!s.w12Skill&&s.w12ThresholdPending&&s.guardianPhase==='idle'&&!s.locked&&!s.stunned&&!s.weavingStepDodging){
      if(s.worldTwelveBoss==='hexaron'){s.w12ThresholdQueue=Math.max(0,(s.w12ThresholdQueue||0)-1);s.w12ThresholdPending=s.w12ThresholdQueue>0;}else s.w12ThresholdPending=false;s.w12Skill=s.worldTwelveBoss==='bran'?'smash':'resonance';s.w12SkillMs=0;s.w12SkillContact=false;events.push('skill-feedback');
    }
  }
  function skillBoundary(s){
    const times=[50];if(s.w12NextPeriodic>s.elapsed)times.push(s.w12NextPeriodic-s.elapsed);
    for(const k of ['w12ShieldMs','w12CastMs'])if(s[k]>0)times.push(s[k]);
    if(s.w12Skill)for(const at of [warning(s),warning(s)+180*reduced(s),warning(s)+540*reduced(s)])if(at>s.w12SkillMs)times.push(at-s.w12SkillMs);
    return Math.min(...times);
  }
  function visual(s){
    const m=reduced(s);let action='idle',frame=s.guardianReducedMotion?0:Math.floor(s.w12IdleMs/300)%3,motion='none';
    if(s.guardianPhase==='wrong'){
      action='attack';const t=540-s.guardianRemaining/m;frame=t<180?0:t<360?1:2;
    }else if(s.guardianPhase==='hit'){action='hit';frame=s.guardianRemaining/m>180?0:1;}
    else if(s.guardianPhase==='defeat'||s.bossHp===0){action='hit';const t=s.w12Stopped?540:540-s.guardianRemaining/m;frame=t<180?0:t<360?1:2;}
    else if(s.w12Skill){
      action='attack';const t=(s.w12SkillMs-warning(s))/m;frame=t<180?0:t<360?1:2;
      if(!s.guardianReducedMotion&&t>=0)motion=`translateY(${-Math.sin(Math.min(1,t/540)*Math.PI)*6}px)`;
    }else if(s.w12CastMs>0){action='attack';frame=1;}
    return {action,frame,count:3,width:448,height:384,motion};
  }
  function skillVisual(s){
    let effect='',notice='',title='',progress=0;
    if(s.w12Skill){
      const strike=s.w12SkillMs>=warning(s);title=s.w12SkillNames?.threshold||(s.worldTwelveBoss==='hexaron'?'육주 공명파':s.worldTwelveBoss==='bran'?'권양 강타':'분지 공명');effect=s.w12Skill+(strike?'-strike':'');progress=Math.min(1,s.w12SkillMs/warning(s));notice=strike?title+'!':`${title} · ${(Math.max(0,warning(s)-s.w12SkillMs)/1000).toFixed(1)}초`;
    }else if(s.w12ShieldMs>0){effect='shield';title=s.w12SkillNames?.periodic||(s.worldTwelveBoss==='hexaron'?'육주 보호막':'권양 방패');notice=`${title} · 피해 ${middle(s)?50:40}% 감소 · ${(s.w12ShieldMs/1000).toFixed(1)}초`;}
    else if(s.w12CastMs>0&&s.worldTwelveBoss==='selka'){effect='reorder';title=s.w12SkillNames?.periodic||'받침 재조율';notice=(s.w12SkillNames?title+' · ':'')+(middle(s)?'선택지 재배열!':'남은 카드 재배열!');}
    return {effect,notice,title,progress,shield:s.w12ShieldMs>0,reordering:s.worldTwelveBoss==='selka'&&s.w12CastMs>0,playerHit:s.w12PlayerHitMs>0,impact:s.w12PlayerHitMs/250,castProgress:1-s.w12CastMs/1200};
  }
  function advance(s,delta,shuffle){
    if(s.done||s.paused||s.w12Stopped||!Number.isFinite(delta)||delta<=0)return [];
    const events=[],m=reduced(s);let budget=delta;
    while(budget>0){
      if(s.hp<=0){clear(s);events.push('defeat-player');break;}
      const phase=s.guardianPhase,clockOn=s.bossHp>0&&!s.iceTimeActive&&!s.timeStopped&&!(s.petTimeMs>0);
      if(clockOn)settleSkills(s,shuffle,events);
      let step=Math.min(budget,50);
      const activeBoundary=s.activeSkills?.nextEventIn?.();if(activeBoundary>0)step=Math.min(step,activeBoundary);
      if(clockOn)step=Math.min(step,skillBoundary(s),Math.max(0,s.storyTimeLimit-s.elapsed));
      if(phase!=='idle')step=Math.min(step,s.guardianRemaining);
      if(phase==='wrong'&&!s.w12WrongContact)step=Math.min(step,Math.max(0,s.guardianRemaining-360*m));
      if(s.petTimeMs>0)step=Math.min(step,s.petTimeMs);
      budget-=step;s.w12PlayerHitMs=Math.max(0,s.w12PlayerHitMs-step);
      if(clockOn){s.elapsed+=step;s.w12IdleMs+=step;if(s.w12Skill)s.w12SkillMs+=step;for(const k of ['w12ShieldMs','w12CastMs']){const before=s[k];s[k]=Math.max(0,before-step);if(before>0&&!s[k])events.push('skill-feedback');}}
      if(s.bossHp>0&&s.elapsed>=s.storyTimeLimit){clear(s);events.push('timeout');break;}
      // Shield expiry precedes damage; harmful boss contact follows player contact.
      if(clockOn)settlePeriodic(s,shuffle,events);
      s.petEffects?.advance(step);if(s.activeSkills?.advance(step))events.push('skill-feedback');
      if(phase!==s.guardianPhase)continue;
      if(phase!=='idle')s.guardianRemaining=Math.max(0,s.guardianRemaining-step);
      if(phase==='wrong'&&!s.w12WrongContact&&s.guardianRemaining<=360*m){s.w12WrongContact=true;hurtPlayer(s,events,'wrong-contact');}
      if(s.hp<=0){clear(s);events.push('defeat-player');break;}
      if(s.guardianRemaining<=0&&phase==='player-attack'){
        if(!middle(s)){s.matched.add(s.pendingPair);s.pendingPair=null;}
        s.correct++;s.index++;s.answeredCorrect++;
        damage(s,s.activeSkills?.attackDamage(s.bossAttackSteps)??s.bossAttackSteps);
        s.activeSkills?.observeCorrect?.();s.petEffects?.onCorrect();
        if(middle(s)||s.matched.size===s.matchBoard.length)s.iceTimeActive=false;
        if(s.bossHp>0){s.guardianPhase='hit';s.guardianRemaining=360*m;}
        events.push('hit');
      }else if(s.guardianRemaining<=0&&phase==='defeat'){clear(s);events.push('victory');break;}
      else if(s.guardianRemaining<=0&&phase!=='idle'){
        s.attack=false;s.stunned=false;s.locked=false;s.guardianPhase='idle';
        events.push(middle(s)?(phase==='hit'?'next-question':'ready'):s.matched.size===s.matchBoard.length?'board-ready':'ready');
      }
      if(clockOn)settleSkills(s,shuffle,events);
      if(s.hp<=0){clear(s);events.push('defeat-player');break;}
      if(events.includes('board-ready')||events.includes('next-question'))break;
    }
    return events;
  }
  window.WORDORIA_WORLD_TWELVE_BOSS={KINDS,ANIMATIONS,timeLimit,reset,clear,deck,board,pick,answer,damage,visual,skillVisual,advance};
})();
