/* Crystal Quest kingdoms: account-backed team, asynchronous defense and invasion UI. */
(function (root) {
  'use strict';
  const DAILY_LIMIT = 3;
  const INVASION_ORE = 1000n;
  const plazaActions = {
    'recover-team': {rpc:'kingdom_recover_team',cost:3000n,label:'전투팀 전체 회복',detail:'광석 3,000',icon:'M16 27S5 20 5 12a6 6 0 0 1 11-3 6 6 0 0 1 11 3c0 8-11 15-11 15Z M16 12v8m-4-4h8'},
    'exchange-ore': {rpc:'kingdom_exchange_ore',cost:10000n,label:'크리스탈 교환',detail:'광석 10,000 → 크리스탈 200',icon:'M4 10h11m-4-4 4 4-4 4m17 7H17m4-4-4 4 4 4 M22 4l5 4-5 5-5-5Z M9 18l5 4-5 6-5-6Z'}
  };
  const plazaPages = {
    team: {label:'전투 배치 멤버', icon:'M16 3 27 7v8c0 6-4 10-11 14-7-4-11-8-11-14V7Z M16 9v12m-6-6h12'},
    targets: {label:'전쟁', icon:'M4 27V11h6v5h3V8h6v8h3v-5h6v16Z M13 27v-5a3 3 0 0 1 6 0v5 M16 8V3h8l-2 2.5L24 8h-5'},
    history: {label:'왕국 일지', icon:'M8 5h12l5 5v17H8Z M20 5v5h5 M12 14h9m-9 4h9m-9 4h6'}
  };
  const knockdownDelay = reduced => reduced ? 80 : 160;
  const AUTO_SKILLS = {
    attack:'기본 공격', slash:'연속 베기', ice:'아이스 타임', frozen:'빙결 · 행동 불가',
    fist:'폭렬권', fire:'파이어 애로우', snipe:'데드아이즈', aria:'치유의 아리아'
  };
  function plazaImage(id) {
    const plaza = Number.isInteger(id)&&id>=1&&id<=4?id:1;
    return `--kingdom-plaza-image:url('assets/environments/kingdom/plaza-${plaza}.png')`;
  }
  const siegeThemes = ['sunstone','ivory','amethyst','garden','alpine','autumn','copper','moonstone','rainwashed','starlight'];
  function siegeImage(battle) {
    // Seed the selection from the battle so that re-rendering or resuming keeps its arena.
    const seed = String(battle.id || battle.started_at || battle.expires_at || '');
    let hash = 0;
    for (const char of seed) hash = (Math.imul(hash,31) + char.charCodeAt(0)) | 0;
    const theme = siegeThemes[(hash >>> 0) % siegeThemes.length];
    return `--kingdom-siege-image:url('assets/environments/kingdom/siege/${theme}.jpg')`;
  }
  const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  const labels = {warrior:'전사',mage:'마법사',pugilist:'권투사',ranger:'궁수',sniper:'스나이퍼',bard:'은유시인'};
  const FALL_AUDIO = 'SIEGE_FALL';
  function siegeCue(action, character, variant) {
    const job = character?.class;
    if (!Object.hasOwn(labels, job)) return null;
    const prefix = `SIEGE_${action}_${job.toUpperCase()}`;
    return action === 'HIT' ? `${prefix}_${variant === 'female' ? 'FEMALE' : 'MALE'}` : prefix;
  }
  const siegeAudio = [FALL_AUDIO, ...Object.keys(labels).flatMap(job => [
    siegeCue('ATTACK', {class:job}),
    siegeCue('HIT', {class:job}, 'male'),
    siegeCue('HIT', {class:job}, 'female')
  ])];
  const flagColors = [
    ['violet','수정빛'], ['mint','물결빛'], ['blue','달빛'], ['rose','장밋빛'], ['gold','새벽빛']
  ];
  const flagEmblems = [
    ['crystal','크리스털'], ['star','별'], ['moon','초승달'], ['crown','왕관'], ['wings','날개'], ['flower','꽃']
  ];
  const flags = flagColors.flatMap(([color,colorName])=>flagEmblems.map(([emblem,emblemName])=>
    ({color,emblem,name:`${colorName} ${emblemName}`})));
  function flagMarkup(id) {
    const flag = flags[id - 1];
    return flag ? `<span class="kingdom-flag" data-color="${flag.color}" role="img" aria-label="${flag.name} 깃발"><i data-emblem="${flag.emblem}" aria-hidden="true"></i></span>` : '';
  }
  function flagPicker(selected, busy) {
    const option = (id, content) => `<label class="kingdom-flag-option"><input type="radio" name="kingdom-flag" value="${id}" ${id === selected?'checked':''}><span>${content}</span></label>`;
    return `<fieldset class="kingdom-flag-picker" ${busy?'disabled':''}><legend>왕국 깃발</legend>
      ${option(0,'무작위 선택')}
      <div class="kingdom-flag-grid">${flags.map((_,i)=>option(i+1,flagMarkup(i+1))).join('')}</div>
    </fieldset>`;
  }
  const ORE_INTERVAL_MS = 10000;
  function plazaRoute(id, index = 0) {
    let seed = Array.from(String(id)).reduce((n,ch)=>(Math.imul(n,31)+ch.charCodeAt(0))>>>0,7919+index*101);
    const next = () => { seed=(Math.imul(seed,1664525)+1013904223)>>>0; return seed/4294967296; };
    const points = Array.from({length:4},()=>({x:Math.round(8+next()*84),y:Math.round(12+next()*76)}));
    return {points,duration:26+Math.round(next()*14),delay:-Math.round(next()*24)};
  }
  function projectOre(ore, receivedAt, now = Date.now()) {
    const serverNow = Date.parse(ore?.server_now), accrued = Date.parse(ore?.accrued_at);
    let balance = 0n;
    try { balance = BigInt(ore?.balance ?? 0); } catch {}
    if (!Number.isFinite(serverNow) || !Number.isFinite(accrued) || !Number.isFinite(receivedAt)) return {balance:String(balance),pending:0,remaining:10,progress:0};
    const elapsed = Math.max(0,serverNow + Math.max(0,now-receivedAt) - accrued);
    const pending = Math.floor(elapsed/ORE_INTERVAL_MS), remainder = elapsed%ORE_INTERVAL_MS;
    return {balance:String(balance+BigInt(pending)),pending,remaining:Math.max(1,Math.ceil((ORE_INTERVAL_MS-remainder)/1000)),progress:remainder/ORE_INTERVAL_MS};
  }
  function loot(score, available = 300) {
    if (!Number.isFinite(score) || !Number.isFinite(available) || available < 10) return 0;
    return Math.min(300, Math.floor(available), 10 + Math.floor(290 * Math.max(0, Math.min(100, score)) / 100));
  }
  function autoFrame(battle, elapsed, reduced = false) {
    const teams = [battle.attacker.map(c=>({...c})),battle.defender.map(c=>({...c}))];
    const contact = reduced?200:480;
    let event = null, phase = '';
    for (const turn of battle.events) {
      const age = elapsed-turn.at;
      if (age<0) break;
      if (age>=contact) {
        teams[turn.side-1][turn.slot].mp = turn.mp;
        teams[turn.target_side-1][turn.target].hp = turn.hp;
      }
      event = turn;
      phase = age<contact?'windup':age<contact+360?'impact':'';
    }
    const landed = phase==='impact' && event.damage>0 && event.hp<=0 &&
      elapsed-event.at>=contact+knockdownDelay(reduced);
    return {teams,event,phase,landed};
  }
  function create(host) {
    let status = null, error = '', busy = false, draft = [], name = '', flagId = 0, editing = false;
    let section = 'plaza';
    let battle = null, feedback = null, clock = 0, requestVersion = 0, clockOffset = 0;
    let frameKey = '', autoRetryAt = 0;
    let audioBattle = '', audioPrepared = false;
    const playedAudio = new Set();
    let oreClock = 0, oreReceivedAt = 0, oreBusy = false, oreRetryAt = 0;
    const call = (name, args = {}) => host.rpc(name, args);
    const readFlag = () => Number(document.querySelector('input[name="kingdom-flag"]:checked')?.value ?? flagId);
    const active = () => battle?.state === 'active';
    const elapsed = () => Math.max(0,Date.now()+clockOffset-Date.parse(battle.started_at));
    const isAuto = () => Array.isArray(battle?.events);
    const remaining = () => Math.max(0, Math.ceil((Date.parse(battle?.expires_at) - Date.now() - clockOffset) / 1000));
    const message = err => {
      const text = String(err?.message || err);
      try { return JSON.parse(text).message || '왕국에 연결하지 못했어요. 다시 시도해 주세요.'; }
      catch { return text || '왕국에 연결하지 못했어요. 다시 시도해 주세요.'; }
    };
    function stopClock() { clearInterval(clock); clock = 0; }
    function prepareAudio() {
      if (audioPrepared) return;
      audioPrepared = true;
      host.preloadAudio?.(siegeAudio);
    }
    function playAudio(id) {
      if (id && !document.hidden) host.audio?.(id);
    }
    function fighterCue(action, character) {
      playAudio(siegeCue(action, character, host.variant?.(character) ?? character?.avatar_variant));
    }
    function playAutoCue(event, phase, landed, teams) {
      if (!phase) return;
      const cue = `${event.at}/${landed ? 'landed' : phase}`;
      if (playedAudio.has(cue)) return;
      playedAudio.add(cue);
      if (phase==='windup' && event.skill!=='frozen') {
        fighterCue('ATTACK', teams[event.side-1][event.slot]);
      } else if (phase==='impact' && event.damage>0) {
        const contactCue = `${event.at}/impact`;
        if (!landed || !playedAudio.has(contactCue)) {
          playedAudio.add(contactCue);
          fighterCue('HIT', teams[event.target_side-1][event.target]);
          host.feedback?.(event.side===1);
        }
        if (landed) playAudio(FALL_AUDIO);
      }
    }
    function stopOreClock() { clearInterval(oreClock); oreClock = 0; }
    function acceptOre(ore) {
      if (!status || !ore?.established) return;
      if (Date.parse(ore.server_now)<Date.parse(status.ore?.server_now)) return;
      status.ore = ore; oreReceivedAt = Date.now(); oreRetryAt = 0;
    }
    function paintOre() {
      if (!status?.ore?.established) return;
      const projection = projectOre(status.ore,oreReceivedAt);
      const value = document.getElementById('kingdom-ore-value');
      const next = document.getElementById('kingdom-ore-next');
      const progress = document.getElementById('kingdom-ore-progress');
      if (value) value.textContent = BigInt(projection.balance).toLocaleString('ko-KR');
      if (next) next.textContent = `다음 광석까지 ${projection.remaining}초`;
      if (progress) progress.value = projection.progress;
      const enough = BigInt(projection.balance)>=INVASION_ORE;
      const warning = document.getElementById('kingdom-ore-warning');
      if (warning) warning.hidden = enough;
      for (const button of document.querySelectorAll('[data-action="kingdom-start"][data-real-eligible]')) {
        button.disabled = busy||!enough;
      }
      for (const button of document.querySelectorAll('[data-kingdom-ore-cost]')) {
        button.disabled = busy||button.hasAttribute('data-team-full')||BigInt(projection.balance)<BigInt(button.dataset.kingdomOreCost);
      }
    }
    async function syncOre() {
      if (busy || oreBusy || !host.account() || Date.now()<oreRetryAt) return;
      oreBusy = true;
      try { acceptOre(await call('kingdom_collect_ore')); paintOre(); }
      catch { oreRetryAt = Date.now()+15000; }
      finally { oreBusy = false; }
    }
    function startOreClock() {
      if (oreClock || !status?.ore?.established) return;
      oreClock = setInterval(()=>{
        if (!document.getElementById('kingdom-ore-value')) { stopOreClock(); return; }
        if (document.hidden) return;
        paintOre();
        if (projectOre(status.ore,oreReceivedAt).pending>0) void syncOre();
      },1000);
    }
    function startClock() {
      stopClock();
      if (!active()) return;
      if (isAuto()) {
        frameKey = '';
        clock = setInterval(() => {
          const time = elapsed();
          const {teams,event,phase,landed} = autoFrame(battle,time,host.reducedMotion());
          const key = `${event?.at ?? -1}/${phase}/${landed}`;
          if (key!==frameKey) {
            frameKey = key;
            playAutoCue(event,phase,landed,teams);
            host.render();
          }
          if (!remaining() && !busy && Date.now()>=autoRetryAt) {
            if (battle.mode==='test') {
              const {teams} = autoFrame(battle,Infinity);
              accept({...battle,state:battle.test_won?'won':'lost',attacker:teams[0],defender:teams[1]});
              host.render();
            } else {
              autoRetryAt = Date.now()+2000;
              void act('resume');
            }
          }
        },80);
        return;
      }
      clock = setInterval(() => {
        const el = document.getElementById('kingdom-clock');
        if (el) el.textContent = `${remaining()}초`;
        if (!remaining() && !busy) void act('resume');
      }, 1000);
    }
    function accept(next) {
      if (!next) return;
      if (next.server_now) clockOffset = Date.parse(next.server_now) - Date.now();
      battle = next;
      if (active()) {
        prepareAudio();
        const identity = next.id || next.started_at;
        if (audioBattle !== identity) {
          audioBattle = identity;
          playedAudio.clear();
        }
      }
      startClock();
    }
    async function load({enter = false} = {}) {
      if (!host.account()) return;
      if (enter && !battle) { section = 'plaza'; editing = false; }
      const version = ++requestVersion;
      busy = true; error = ''; host.render();
      try {
        const next = await call('kingdom_status');
        if (version !== requestVersion) return;
        status = next;
        acceptOre(next.ore);
        if (!editing) { draft = next.kingdom?.character_ids?.slice() || []; name = next.kingdom?.name || ''; flagId = next.kingdom?.flag_id ?? 0; }
        accept(next.battle);
        if (!next.battle) { battle = null; stopClock(); }
        host.sync(next);
      } catch (err) { error = message(err); }
      finally { if (version === requestVersion) { busy = false; host.render(); } }
    }
    function member(c, select = false, deployed = false) {
      const chosen = draft.includes(c.id);
      return `<${select?'button':'div'} class="kingdom-member ${chosen&&select?'selected':''}" ${select?`type="button" data-action="kingdom-toggle" data-id="${esc(c.id)}" aria-pressed="${chosen}" ${busy?'disabled':''}`:''}>
        ${host.portrait(c)}<span><b>${esc(c.name)}</b><small>${esc(labels[c.class] || c.class)} · LV.${Number(c.level)||1}</small><small>HP ${c.hp ?? c.hp_max ?? '—'}/${c.hp_max ?? '—'} · MP ${c.mp ?? c.mp_max ?? '—'}/${c.mp_max ?? '—'}</small>${deployed?`<small class="kingdom-power">전투력 ${c.power.toLocaleString('ko-KR')}</small>`:''}</span>${select?`<strong>${chosen?`선택 ${draft.indexOf(c.id)+1}`:'＋'}</strong>`:''}</${select?'button':'div'}>`;
    }
    function oreMarkup() {
      const ore = projectOre(status.ore,oreReceivedAt);
      startOreClock();
      const oreIcon = '<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M7 27 10 13 22 6 33 16 35 29 20 35Z" fill="#8b88a5"/><path d="m10 13 12-7 2 15-17 6Z" fill="#c9c4dd"/><path d="m24 21 9-5 2 13-15 6Z" fill="#6e688b"/><path d="m22 6 11 10-9 5Z" fill="#e1ddee"/><path d="m16 18 7-4 5 7-6 7-7-3Z" fill="#60d9cf"/><path d="m23 14 5 7-6 7 1-14Z" fill="#5751d8"/></svg>';
      return `<section class="kingdom-ore-bar" aria-label="광석 생산"><span class="kingdom-ore-icon">${oreIcon}</span><div><span>보유 광석</span><strong id="kingdom-ore-value">${BigInt(ore.balance).toLocaleString('ko-KR')}</strong></div><div class="kingdom-ore-production"><b>10초마다 +1</b><small id="kingdom-ore-next">${status.ore?.established?`다음 광석까지 ${ore.remaining}초`:'생산 정보를 연결하는 중…'}</small><progress id="kingdom-ore-progress" max="1" value="${ore.progress}" aria-label="다음 광석 생산 진행"></progress></div></section>`;
    }
    function plazaMarkup(kingdom, team) {
      return `<section id="kingdom-plaza" class="kingdom-plaza" data-plaza-theme="crystal" role="group" aria-label="${esc(kingdom.name)} 광장 · 수비대 ${team.length}명">
          <div class="kingdom-plaza-background" data-plaza-layer="background" style="${plazaImage(kingdom.plaza_id)}" aria-hidden="true"></div>
          <div class="kingdom-plaza-decoration" data-plaza-layer="decorations" aria-hidden="true"></div>
          <div class="kingdom-plaza-title"><h2>왕국 광장</h2></div>
          <div class="kingdom-plaza-walkable" data-plaza-layer="characters">${team.map((c,index)=>{
            const down = c.hp === 0;
            const art = host.sprite(c,true);
            if (!art) return `<span class="plaza-missing">${esc(c.name)} · ${down?'쓰러짐':'SD 준비 중'}</span>`;
            const route = plazaRoute(c.id,index);
            const variables = route.points.map((p,i)=>`--x${i}:${p.x}%;--y${i}:${p.y}%;--face${i}:${route.points[(i+1)%4].x<p.x?-1:1}`).join(';');
            return `<div class="kingdom-plaza-actor${down?' is-down':''}" data-character-id="${esc(c.id)}" style="${variables};--down-x:${(index+1)*100/(team.length+1)}%;--route-duration:${route.duration}s;--route-delay:${route.delay}s;z-index:${index+2}"><span class="plaza-character-shadow" aria-hidden="true"></span><span class="plaza-character-facing"><span class="arena plaza-character-body${down?' wrong':''}">${art}</span></span><span class="plaza-character-name">${esc(c.name)}${down?' · 쓰러짐':''}</span></div>`;
          }).join('')}</div>
          <div class="kingdom-plaza-foreground" data-plaza-layer="foreground" aria-hidden="true"></div><span class="kingdom-plaza-decoration-hint">광장 꾸미기 · 준비 중</span>
        </section><div class="kingdom-plaza-menu" role="navigation" aria-label="공성전 메뉴">${Object.entries(plazaPages).map(([id,{label,icon}])=>`
          <button type="button" data-action="kingdom-page" data-page="${id}" ${busy?'disabled':''}>
            <span class="kingdom-menu-icon" aria-hidden="true"><svg viewBox="0 0 32 32" focusable="false"><path d="${icon}"/></svg></span>
            <span>${label}</span>
          </button>`).join('')}</div>${plazaActionsMarkup(team)}`;
    }
    function plazaActionsMarkup(team) {
      const balance = BigInt(projectOre(status.ore,oreReceivedAt).balance);
      const teamNeedsRecovery = team.some(c=>c.hp<c.hp_max || c.mp<c.mp_max);
      return `<div class="kingdom-plaza-menu kingdom-plaza-actions" role="group" aria-label="광석 사용">${Object.entries(plazaActions).map(([id,{cost,label,detail,icon}])=>{
        const teamFull = id==='recover-team' && !teamNeedsRecovery;
        return `<button type="button" data-action="kingdom-${id}" data-kingdom-ore-cost="${cost}" ${teamFull?'data-team-full':''} ${busy||teamFull||balance<cost?'disabled':''}>
          <span class="kingdom-menu-icon" aria-hidden="true"><svg viewBox="0 0 32 32" focusable="false"><path d="${icon}"/></svg></span>
          <span>${label}</span><small>${detail}</small>${teamFull?'<small>HP·MP 가득 참</small>':''}
        </button>`;
      }).join('')}</div>`;
    }
    function fighter(c, side, index) {
      const target = feedback && (feedback.correct ? side === 'defender' : side === 'attacker') && feedback.target === index;
      const reacting = target && feedback.phase === 'impact' && feedback.damage > 0;
      const hp = target && feedback.phase !== 'attack' ? feedback.targetHp : c.hp;
      const attacking = feedback?.phase === 'attack' && c.hp > 0 && (feedback.correct ? side === 'attacker' : side === 'defender');
      // Reuse the exact class/variant sprite selectors already shipped by the game.
      return `<div class="kingdom-fighter ${hp<=0?'down':''} ${reacting?'hurt':''} ${attacking?'hit':''}"><div class="arena kingdom-sprite-arena ${attacking?'hit':''} ${reacting||hp<=0?'wrong':''}">${host.sprite(c)}</div><b>${esc(c.name)}</b><small>HP ${hp}/${c.hp_max} · MP ${c.mp}/${c.mp_max}</small><progress aria-label="${esc(c.name)} HP" max="${c.hp_max}" value="${hp}"></progress></div>`;
    }
    function battleMarkup() {
      if (isAuto()) return autoBattleMarkup();
      const done = battle.state !== 'active';
      if (done) return `<section class="panel kingdom-result"><div class="eyebrow">KINGDOM INVASION</div><h1>${battle.state==='won'?'침략 성공!':'침략 실패'}</h1><p>${esc(battle.defender_name)} 공략 결과</p><strong class="kingdom-loot">◆ ${battle.loot || 0}</strong><p>승리 점수 ${battle.score || 0}점 · 정답 ${battle.correct}/${battle.answered}</p><p>${battle.state==='won'?'참가 캐릭터의 HP·MP가 모두 회복되었어요.':'참가 캐릭터의 HP·MP가 입장 당시의 절반이 되었어요.'}</p><div class="kingdom-roster">${battle.attacker.map(c=>member(c)).join('')}</div><button class="primary" data-action="kingdom-result" ${busy?'disabled':''}>내 왕국으로</button></section>`;
      return `<div class="kingdom-battle-heading"><div><div class="eyebrow">KINGDOM INVASION</div><h1>${esc(battle.defender_name)}</h1></div><strong id="kingdom-clock" role="timer">${remaining()}초</strong></div><section class="kingdom-battle" aria-label="왕국 전투" style="${siegeImage(battle)}"><div class="kingdom-side">${battle.attacker.map((c,i)=>fighter(c,'attacker',i)).join('')}</div><span class="kingdom-versus">VS</span><div class="kingdom-side kingdom-enemies">${battle.defender.map((c,i)=>fighter(c,'defender',i)).join('')}</div></section><p class="kingdom-feedback" role="status">${feedback?(feedback.correct?`정답! 수비대에 ${feedback.damage} 피해`:`오답 · 아군이 ${feedback.damage} 피해`):'정답을 맞혀 수비대를 공격하세요.'}</p>${battle.charged?`<p class="kingdom-feedback">집중 공격 준비 · 다음 정답 피해 ×2</p>`:''}<div class="kingdom-skills">${battle.attacker.map((c,i)=>`<button class="secondary" data-action="kingdom-skill" data-index="${i}" ${busy||battle.charged||c.hp<=0||c.mp<1?'disabled':''}>${esc(c.name)} · 집중 공격 MP 1</button>`).join('')}</div><section class="question-card"><small>영어에 맞는 뜻을 골라 주세요 · 정답 ${battle.correct}회</small><h1>${esc(battle.question?.prompt || '')}</h1></section><div class="answers">${(battle.question?.choices || []).map((choice,i)=>`<button class="answer" data-action="kingdom-answer" data-index="${i}" ${busy||feedback?'disabled':''}><span>${i+1}</span>${esc(choice)}</button>`).join('')}</div><button class="text-btn" data-action="kingdom-forfeit" ${busy?'disabled':''}>침략 포기 · 실패 처리</button>`;
    }
    function autoFighter(c, side, index, event, phase, landed) {
      const isActor = event?.side===side && event.slot===index;
      const impacted = phase==='impact' && event?.target_side===side && event.target===index;
      const attacking = phase==='windup' && isActor && event.skill!=='frozen';
      const hit = impacted && event.damage>0;
      const knockedOut = c.hp<=0;
      const impact = hit || knockedOut;
      return `<div class="kingdom-fighter ${knockedOut?'down':''} ${hit&&!landed?'hurt':''} ${isActor&&phase?'is-acting':''}" data-slot="${index+1}">
        <div class="arena kingdom-sprite-arena ${impact?'wrong':attacking?'hit':''}">${host.sprite(c)}${impacted&&event.healing?`<span class="kingdom-hit-number healed">+${event.healing}</span>`:hit?`<span class="kingdom-hit-number">−${event.damage}</span>`:''}</div>
        <b>${esc(c.name)}</b><small>${knockedOut?'쓰러짐':`HP ${c.hp}/${c.hp_max} · MP ${c.mp}/${c.mp_max}`}</small>
        <progress aria-label="${esc(c.name)} HP" max="${c.hp_max}" value="${c.hp}"></progress></div>`;
    }
    function autoBattleMarkup() {
      const practice = battle.mode==='test';
      if (!active()) {
        const won = battle.state==='won';
        const defendersRecovered = battle.defender_recovery_count;
        return `<section class="panel kingdom-result"><div class="eyebrow">${practice?'테스트':'침략 결과'}</div><h1>${won?'침략 성공!':'침략 실패'}</h1>
          <p>${esc(battle.defender_name)}${won?' 수비대를 모두 쓰러뜨렸어요.':' 수비대를 모두 쓰러뜨리지 못했어요.'}</p>
          ${practice?'<p>테스트 결과는 저장되지 않아요.</p>':`<strong class="kingdom-loot">◆ ${battle.loot || 0}</strong>${battle.attacker_recovery_count>0?`<p>광석 ${(battle.attacker_recovery_count*1000).toLocaleString('ko-KR')}개로 공격대 ${battle.attacker_recovery_count}명이 자동 회복했어요.</p>`:''}`}
          ${defendersRecovered>0?`<p>수비대 ${defendersRecovered}명이 자동 회복했어요.</p>`:battle.defender_recovered?'<p>수비대가 자동 회복했어요.</p>':''}
          <div class="kingdom-roster">${battle.attacker.map(c=>member(c)).join('')}</div><button class="primary" data-action="kingdom-result" ${busy?'disabled':''}>내 왕국으로</button></section>`;
      }
      const time = elapsed();
      const {teams,event,phase,landed} = autoFrame(battle,time,host.reducedMotion());
      const announce = event && phase ? `${esc(teams[event.side-1][event.slot].name)} · ${esc(AUTO_SKILLS[event.skill])}` : '';
      const attackerName = battle.attacker_name ?? status?.kingdom?.name ?? '내 왕국';
      const attackerFlag = battle.attacker_flag_id ?? status?.kingdom?.flag_id;
      return `<h1 class="kingdom-auto-title">${practice?'테스트 침략':'자동 침략'}</h1>
        <div class="kingdom-auto-labels">
          <div class="kingdom-team-banner">${flagMarkup(attackerFlag)}<strong>${esc(attackerName)}</strong></div>
          <div class="kingdom-team-banner">${flagMarkup(battle.defender_flag_id)}<strong>${esc(battle.defender_name ?? '상대 왕국')}</strong></div>
        </div>
        <section class="kingdom-battle kingdom-battle-auto" aria-label="자동 왕국 전투" data-skill="${phase?esc(event?.skill):''}" style="${siegeImage(battle)}">
          <div class="kingdom-side">${teams[0].map((c,i)=>autoFighter(c,1,i,event,phase,landed)).join('')}</div><span class="kingdom-versus" aria-hidden="true">VS</span><div class="kingdom-side kingdom-enemies">${teams[1].map((c,i)=>autoFighter(c,2,i,event,phase,landed)).join('')}</div>
        </section><p class="kingdom-feedback" role="status">${announce}</p>`;
    }
    function targetsMarkup() {
      const realTargets = new Map(status.targets.map(target=>[target.id,target]));
      const targets = status.is_admin?status.test_targets:status.targets;
      const oreEnough = BigInt(projectOre(status.ore,oreReceivedAt).balance)>=INVASION_ORE;
      return `<section class="kingdom-targets" aria-labelledby="kingdom-section-title"><div class="section-heading">${invasionCount()}<button class="text-btn" data-action="kingdom-refresh" ${busy?'disabled':''}>새로고침</button></div>
        <p class="small">자동 전투 최대 30초 · 진심 침략 광석 1,000개</p>
        ${status.remaining>0?`<p id="kingdom-ore-warning" class="small" ${oreEnough?'hidden':''}>진심 침략에 필요한 광석이 부족해요.</p>`:''}
        ${status.is_admin&&status.remaining<=0?'<p class="small">오늘의 진심 침략을 모두 사용했어요. 테스트 침략은 계속할 수 있어요.</p>':''}
        ${targets.length?targets.map(t=>{
          const real = realTargets.get(t.id);
          const realDisabled = busy||!real||!oreEnough||status.remaining<=0;
          return `<article class="panel kingdom-target"><div class="kingdom-target-heading">${flagMarkup(t.flag_id)}<h3>${esc(t.name)}</h3>
            <strong>전투력 ${Number(t.power).toLocaleString('ko-KR')}</strong></div>
            <div class="kingdom-invasion-actions">${(!status.is_admin||status.remaining>0)?`<button class="primary" data-action="kingdom-start" data-mode="real" data-id="${esc(t.id)}" ${real&&status.remaining>0?'data-real-eligible':''} ${realDisabled?'disabled':''}>${status.is_admin?'진심':'침략하기'} · 광석 1,000</button>`:''}
            ${status.is_admin?`<button class="secondary" data-action="kingdom-start" data-mode="test" data-id="${esc(t.id)}" ${busy?'disabled':''}>테스트</button>`:''}</div></article>`;
        }).join(''):'<div class="panel empty-state">지금 침략할 수 있는 왕국이 없어요.</div>'}</section>`;
    }
    function invasionCount() {
      return `<p>오늘 남은 침략 <strong>${status.remaining}/${DAILY_LIMIT}회</strong> · 한국시간 자정 초기화</p>`;
    }
    function teamMarkup(kingdom, team) {
      if (!kingdom || editing) return `<section class="panel kingdom-summary">
        <label class="form-label" for="kingdom-name">왕국 이름</label><input id="kingdom-name" class="field" maxlength="20" value="${esc(name)}" placeholder="예: 별빛 왕국" ${busy?'disabled':''}>
        ${flagPicker(flagId,busy)}<h2>수비대 편성 · ${draft.length}/3</h2><p class="small">선택한 순서대로 앞에서부터 배치해요. 같은 팀으로 침략합니다.</p>
        <div class="kingdom-roster">${status.roster.map(c=>member(c,true)).join('')}</div>
        <div class="actions"><button class="primary" data-action="kingdom-save" ${busy||!draft.length?'disabled':''}>${kingdom?'편성 저장':'왕국 세우기'}</button>${kingdom?`<button class="secondary" data-action="kingdom-cancel" ${busy?'disabled':''}>취소</button>`:''}</div>
      </section>`;
      const teamPower = team.reduce((total,c)=>total+c.power,0);
      return `<section class="panel kingdom-summary"><div class="kingdom-team-heading"><b>${esc(kingdom.name)}</b><span class="kingdom-team-power">팀 전투력 <strong>${teamPower.toLocaleString('ko-KR')}</strong></span></div>
        <div class="kingdom-roster">${team.map(c=>member(c,false,true)).join('')}</div><button class="secondary" data-action="kingdom-edit" ${busy?'disabled':''}>팀·왕국 이름·깃발 변경</button>
      </section>`;
    }
    function historyTeamMarkup(team, name, flag, won) {
      return `<div class="kingdom-history-team">
        <div class="kingdom-history-banner">${flagMarkup(flag)}<span><strong>${esc(name)}</strong> <span class="kingdom-history-outcome" data-won="${won}">(${won?'승리':'패배'})</span></span></div>
        ${team?.length ? `<ul class="kingdom-history-roster">${team.map(c=>`<li>
          ${host.faceThumbnail(c)}<span><b>${esc(c.name)}</b><small>LV.${Number(c.level)||1}</small></span>
        </li>`).join('')}</ul>` : ''}
      </div>`;
    }
    function historyEntryMarkup(h) {
      const ownKingdom = status.kingdom;
      const attackerWon = h.state === 'won';
      const attacker = h.attacker_name ?? (h.attacking ? ownKingdom.name : h.opponent);
      const defender = h.defender_name ?? (h.attacking ? h.opponent : ownKingdom.name);
      const attackerFlag = h.attacker_flag_id ?? (h.attacking ? ownKingdom.flag_id : null);
      const defenderFlag = h.defender_flag_id ?? (h.attacking ? null : ownKingdom.flag_id);
      const loot = Number(h.loot) || 0;
      const crystals = `${!loot ? '' : h.attacking ? '+' : '−'}◆ ${loot.toLocaleString('ko-KR')}`;
      const seconds = Math.ceil(h.duration_ms / 1000);
      const duration = h.duration_ms == null ? '—' : seconds < 60 ? `${seconds}초` : `${Math.floor(seconds / 60)}분 ${seconds % 60}초`;
      const startedAt = new Date(h.created_at);
      return `<li class="kingdom-history-entry">
        <div class="kingdom-history-match">
          <b>공격</b><span class="kingdom-history-arrow" aria-hidden="true">→</span><b>수비</b>
          ${historyTeamMarkup(h.attacker, attacker, attackerFlag, attackerWon)}
          <span class="kingdom-history-arrow kingdom-history-team-arrow" aria-hidden="true">→</span>
          ${historyTeamMarkup(h.defender, defender, defenderFlag, !attackerWon)}
        </div>
        <div class="kingdom-history-meta">
          <span>${!h.attacking && loot ? '잃은 크리스탈' : '획득 크리스탈'} <b>${crystals}</b></span>
          <span>전투 시간 <b>${duration}</b></span>
          <time datetime="${esc(h.created_at)}">${esc(startedAt.toLocaleString('ko-KR'))}</time>
        </div>
      </li>`;
    }
    function historyMarkup() {
      return `<section class="panel" aria-labelledby="kingdom-section-title">${status.history.length ? `<ul class="kingdom-history">${status.history.map(historyEntryMarkup).join('')}</ul>` : '<p class="small">아직 전투 기록이 없어요.</p>'}</section>`;
    }
    function render() {
      const savedKingdom = status?.kingdom;
      const heading = `<div class="page-title kingdom-page-title"><div class="eyebrow">CRYSTAL KINGDOM</div><div class="kingdom-title-line">${flagMarkup(savedKingdom?.flag_id)}<h1>${esc(savedKingdom?.name ?? '나의 왕국')}</h1></div></div>`;
      if (!host.account()) return `${heading}<section class="panel"><h2>로그인하고 왕국을 세워 보세요</h2><p>왕국과 침략 기록은 계정에 저장됩니다.</p><button class="primary" data-action="profile">계정 보기</button></section>`;
      if (battle) return `${error?`<p class="notice" role="alert">${esc(error)}</p><button class="secondary" data-action="kingdom-resume" ${busy?'disabled':''}>전투 상태 다시 확인</button>`:''}${battleMarkup()}`;
      if (!status) return `${heading}<div class="panel" role="status">${error?esc(error):'왕국 정보를 불러오는 중…'}</div><button class="secondary" data-action="kingdom-refresh" ${busy?'disabled':''}>다시 불러오기</button>`;
      const kingdom = status.kingdom;
      const notice = error?`<p class="notice" role="alert">${esc(error)}</p>`:'';
      if (!kingdom) return heading + notice + teamMarkup();
      const subpageHeading = section==='plaza'?'':`<div class="page-title kingdom-page-title"><button type="button" class="text-btn kingdom-back" data-action="kingdom-back" ${busy?'disabled':''}><span aria-hidden="true">←</span> 왕국 광장</button><h1 id="kingdom-section-title">${plazaPages[section].label}</h1></div>`;
      if (section==='history') return subpageHeading + notice + historyMarkup();
      if (section==='targets') return subpageHeading + notice + oreMarkup() + targetsMarkup() + '<p class="notice">전투 후 HP·MP가 줄어든 캐릭터는 1명당 광석 1,000개로 자동 회복해요.</p>';
      const rosterById = new Map(status.roster.map(c=>[c.id,c]));
      const team = kingdom.character_ids.map(id=>rosterById.get(id)).filter(Boolean);
      if (section==='team') return subpageHeading + notice + teamMarkup(kingdom,team);
      const shield = Date.parse(kingdom.shield_until)>Date.now()?`<p>보호막 · ${esc(new Date(kingdom.shield_until).toLocaleString('ko-KR'))}까지</p>`:'';
      return `${heading}${notice}${oreMarkup()}${plazaMarkup(kingdom,team)}<section class="panel kingdom-summary">
        <div class="row kingdom-summary-meta">${invasionCount()}<span>◆ ${Number(status.balance)||0}</span></div>${shield}
        <p class="small">수비 패배 후 보호막 3시간 · 하루 약탈 피해 최대 600개.</p>
      </section>`;
    }
    function showSection(next) {
      section = next;
      editing = false;
      error = '';
      host.render();
      host.focus?.();
    }
    function back() {
      if (battle || section==='plaza') return false;
      if (!busy) showSection('plaza');
      return true;
    }
    async function act(action, data = {}) {
      if (busy || !host.account()) return;
      if (action === 'page' && !battle && status?.kingdom && Object.hasOwn(plazaPages,data.page)) { showSection(data.page); return; }
      if (action === 'back') { back(); return; }
      if (action === 'refresh') return load();
      const oreAction = Object.hasOwn(plazaActions,action) ? plazaActions[action] : null;
      if (oreAction && (battle || section!=='plaza' || !status?.kingdom)) return;
      if (action === 'result') { battle = null; feedback = null; section = 'plaza'; editing = false; const pending = load(); host.focus?.(); return pending; }
      if (action === 'edit') { editing = true; draft = status.kingdom.character_ids.slice(); name = status.kingdom.name; flagId = status.kingdom.flag_id ?? 0; host.render(); return; }
      if (action === 'cancel') { editing = false; host.render(); return; }
      if (action === 'toggle') {
        name = document.getElementById('kingdom-name')?.value ?? name;
        flagId = readFlag();
        if (draft.includes(data.id)) draft = draft.filter(id=>id!==data.id);
        else if (draft.length < 3) draft.push(data.id);
        else host.toast('팀에는 최대 3명까지 배치할 수 있어요.');
        host.render(); return;
      }
      if (action === 'forfeit' && !root.confirm('침략을 포기하면 실패로 처리하고 참가자 HP·MP가 절반이 됩니다. 포기할까요?')) return;
      if (action === 'save') {
        name = document.getElementById('kingdom-name')?.value?.trim() || '';
        flagId = readFlag();
      }
      busy = true; error = ''; host.render();
      try {
        if (oreAction) {
          const next = await call(oreAction.rpc);
          acceptOre(next.ore);
          if (next.roster) {
            const updated = new Map(next.roster.map(c=>[c.id,c]));
            status.roster = status.roster.map(c=>updated.get(c.id)||c);
            host.toast(next.recovered?'전투팀의 HP·MP가 모두 회복되었어요.':'전투팀의 HP·MP가 이미 가득 찼어요.');
          }
          if (Number.isFinite(next.balance)) {
            status.balance = next.balance;
            host.toast('크리스탈 200개를 받았어요.');
          }
          host.sync(next);
        }
        if (action === 'save') { await call('kingdom_save',{p_name:name,p_character_ids:draft,p_flag_id:flagId || null}); editing = false; }
        if (action === 'start') {
          prepareAudio();
          autoRetryAt = 0;
          accept(await call('kingdom_start_mode',{p_target_id:data.id,p_mode:data.mode||'real'}));
        }
        if (['answer','skill','forfeit','resume'].includes(action)) {
          const next = await call('kingdom_action',{p_battle_id:battle.id,p_turn:battle.turn,p_action:action,p_index:Number(data.index ?? 0)});
          if (action === 'answer' && next.feedback) {
            stopClock();
            const {correct,damage,target} = next.feedback;
            const reduced = host.reducedMotion();
            const attacking = correct ? battle.attacker : battle.defender;
            const victim = (correct ? battle.defender : battle.attacker)[target];
            const targetHp = Math.max(0,(victim?.hp ?? 0)-damage);
            feedback = {...next.feedback,targetHp,phase:'attack'}; host.render();
            const attackCues = new Set(attacking.filter(actor=>actor.hp>0).map(actor=>siegeCue('ATTACK',actor)));
            for (const cue of attackCues) playAudio(cue);
            await new Promise(resolve=>setTimeout(resolve,reduced?120:640));
            feedback.phase = 'impact'; host.render();
            if (damage>0) fighterCue('HIT', victim);
            host.feedback?.(correct);
            if (victim && victim.hp>0 && targetHp===0) {
              await new Promise(resolve=>setTimeout(resolve,knockdownDelay(reduced)));
              feedback.phase = 'landed'; host.render();
              playAudio(FALL_AUDIO);
            }
            await new Promise(resolve=>setTimeout(resolve,reduced?160:900));
            feedback = null;
            accept(next); host.sync(next);
          } else { accept(next); host.sync(next); }
        }
      } catch (err) { error = message(err); }
      finally { busy = false; host.render(); }
      if (action === 'save' && !error) await load();
    }
    return {render,load,act,active,back,dispose:()=>{stopClock();stopOreClock();}};
  }
  const api = Object.freeze({create,loot,autoFrame,DAILY_LIMIT,plazaRoute,projectOre,ORE_INTERVAL_MS});
  root.WORDORIA_KINGDOM = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
