/* World 12 post-clear bonus. All timestamps use the paused Story game clock. */
(() => {
  'use strict';
  const speeds = Object.freeze([
    {index:0,label:'천천히',interval:1100,lifetime:1500},
    {index:1,label:'중간',interval:800,lifetime:1150},
    {index:2,label:'빠르게',interval:550,lifetime:850},
    {index:3,label:'최고 속도!',interval:350,lifetime:650},
  ].map(Object.freeze));
  function create(start,end){
    return {start,end,duration:Math.max(0,end-start),nextAt:start,sequence:0,collected:0,holes:Array(9).fill(null),speedIndex:-1};
  }
  function speed(state,now){
    const elapsed=Math.max(0,now-state.start),duration=state.duration;
    return speeds[duration<=0||elapsed>=duration*.9?3:elapsed>=duration*.6?2:elapsed>=duration*.3?1:0];
  }
  function advance(state,now,random=Math.random){
    let changed=false;
    state.holes.forEach((mole,i)=>{
      if(mole&&(now>=mole.expiresAt||now>=state.end)){state.holes[i]=null;changed=true;}
    });
    if(now>=state.end)return changed;
    const pace=speed(state,now);
    if(state.speedIndex!==pace.index){
      state.speedIndex=pace.index;state.nextAt=Math.min(state.nextAt,now+pace.interval);changed=true;
    }
    if(now>=state.nextAt){
      const empty=state.holes.map((mole,i)=>mole===null?i:-1).filter(i=>i>=0);
      if(empty.length){
        const hole=empty[Math.min(empty.length-1,Math.floor(Math.max(0,random())*empty.length))];
        state.holes[hole]={id:++state.sequence,expiresAt:now+pace.lifetime,caught:false};changed=true;
      }
      state.nextAt=now+pace.interval;
    }
    return changed;
  }
  function catchMole(state,hole,id,now){
    const mole=state.holes[hole];
    if(now>=state.end||!mole||mole.id!==id||mole.caught||now>=mole.expiresAt)return false;
    mole.caught=true;mole.expiresAt=now+200;state.collected++;return true;
  }
  window.WORDORIA_MOLE_FEVER=Object.freeze({create,speed,advance,catch:catchMole});
})();
