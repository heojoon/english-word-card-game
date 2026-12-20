/* Remaining-time bonus. Simulation uses battle time, so pause freezes every target. */
(() => {
  'use strict';
  const intervals=[1100,800,550,350];
  function start(s){
    s.moleFever=true;s.feverCollected=0;s.moleStartedAt=s.elapsed;
    s.moleBudget=Math.max(0,s.storyTimeLimit-s.elapsed);s.moleNextAt=s.elapsed;
    s.moleSequence=0;s.moleTarget=null;s.moleFeedback=null;s.moleMissed=0;
    spawn(s,Math.random);
  }
  function interval(s,at){const progress=s.moleBudget?(at-s.moleStartedAt)/s.moleBudget:1;return intervals[progress<.3?0:progress<.6?1:progress<.9?2:3];}
  function spawn(s,random){
    const at=s.moleNextAt;if(at>=s.storyTimeLimit)return;
    const duration=interval(s,at),previous=s.moleLastHole;
    let hole=Math.min(8,Math.max(0,Math.floor(random()*9)));if(hole===previous)hole=(hole+1)%9;
    const entry=s.deck[Math.min(s.deck.length-1,Math.floor(random()*s.deck.length))]?.entry;
    s.moleTarget={id:`mole-${++s.moleSequence}`,hole,entry,createdAt:at,expiresAt:Math.min(s.storyTimeLimit,at+duration*.85)};
    s.moleLastHole=hole;s.moleNextAt=at+duration;
  }
  function advance(s,delta,random=Math.random){
    if(!s.moleFever||s.done||s.paused||!Number.isFinite(delta)||delta<=0)return false;
    const before=s.elapsed;s.elapsed=Math.min(s.storyTimeLimit,s.elapsed+delta);let changed=false;
    while(s.moleTarget&&s.elapsed>=s.moleTarget.expiresAt||s.moleNextAt<=s.elapsed&&s.moleNextAt<s.storyTimeLimit){
      if(s.moleTarget&&s.elapsed>=s.moleTarget.expiresAt){s.moleTarget=null;s.moleMissed++;changed=true;}
      if(s.moleNextAt<=s.elapsed&&s.moleNextAt<s.storyTimeLimit){spawn(s,random);changed=true;}else break;
    }
    if(s.moleFeedback&&s.elapsed>=s.moleFeedback.until){s.moleFeedback=null;changed=true;}
    return changed||Math.floor(before/100)!==Math.floor(s.elapsed/100);
  }
  function pick(s,id){
    const t=s.moleTarget;if(!s.moleFever||s.done||s.paused||s.elapsed>=s.storyTimeLimit||!t||t.id!==id||s.elapsed>=t.expiresAt)return false;
    s.feverCollected++;s.moleFeedback={entry:t.entry,until:s.elapsed+650};s.moleTarget=null;return true;
  }
  window.WORDORIA_WORLD_TWELVE_FEVER={start,advance,pick,interval};
})();
