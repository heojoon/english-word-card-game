/* Crystal Quest kingdoms: account-backed team, asynchronous defense and invasion UI. */
(function (root) {
  'use strict';
  const DAILY_LIMIT = 3;
  const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  const labels = {warrior:'전사',mage:'마법사',pugilist:'권투사',ranger:'궁수',sniper:'스나이퍼',bard:'은유시인'};
  function loot(score, available = 300) {
    if (!Number.isFinite(score) || !Number.isFinite(available) || available < 10) return 0;
    return Math.min(300, Math.floor(available), 10 + Math.floor(290 * Math.max(0, Math.min(100, score)) / 100));
  }
  function create(host) {
    let status = null, error = '', busy = false, draft = [], name = '', editing = false;
    let battle = null, feedback = null, clock = 0, requestVersion = 0, clockOffset = 0;
    const call = (name, args = {}) => host.rpc(name, args);
    const active = () => battle?.state === 'active';
    const remaining = () => Math.max(0, Math.ceil((Date.parse(battle?.expires_at) - Date.now() - clockOffset) / 1000));
    const message = err => {
      const text = String(err?.message || err);
      try { return JSON.parse(text).message || '왕국에 연결하지 못했어요. 다시 시도해 주세요.'; }
      catch { return text || '왕국에 연결하지 못했어요. 다시 시도해 주세요.'; }
    };
    function stopClock() { clearInterval(clock); clock = 0; }
    function startClock() {
      stopClock();
      if (!active()) return;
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
      startClock();
    }
    async function load() {
      if (!host.account()) return;
      const version = ++requestVersion;
      busy = true; error = ''; host.render();
      try {
        const next = await call('kingdom_status');
        if (version !== requestVersion) return;
        status = next;
        if (!editing) { draft = next.kingdom?.character_ids?.slice() || []; name = next.kingdom?.name || ''; }
        accept(next.battle);
        if (!next.battle) { battle = null; stopClock(); }
        host.sync(next);
      } catch (err) { error = message(err); }
      finally { if (version === requestVersion) { busy = false; host.render(); } }
    }
    function member(c, select = false) {
      const chosen = draft.includes(c.id);
      return `<${select?'button':'div'} class="kingdom-member ${chosen&&select?'selected':''}" ${select?`type="button" data-action="kingdom-toggle" data-id="${esc(c.id)}" aria-pressed="${chosen}" ${busy?'disabled':''}`:''}>
        ${host.portrait(c)}<span><b>${esc(c.name)}</b><small>${esc(labels[c.class] || c.class)} · LV.${Number(c.level)||1}</small><small>HP ${c.hp ?? c.hp_max ?? '—'}/${c.hp_max ?? '—'} · MP ${c.mp ?? c.mp_max ?? '—'}/${c.mp_max ?? '—'}</small></span>${select?`<strong>${chosen?`선택 ${draft.indexOf(c.id)+1}`:'＋'}</strong>`:''}</${select?'button':'div'}>`;
    }
    function fighter(c, side, index) {
      const reacting = feedback?.phase === 'impact' && (feedback.correct ? side === 'defender' : side === 'attacker') && feedback.target === index;
      const attacking = feedback?.phase === 'attack' && c.hp > 0 && (feedback.correct ? side === 'attacker' : side === 'defender');
      // Reuse the exact class/variant sprite selectors already shipped by the game.
      return `<div class="kingdom-fighter ${c.hp<=0?'down':''} ${reacting?'hurt':''} ${attacking?'hit':''}"><div class="arena kingdom-sprite-arena ${attacking?'hit':''} ${reacting||c.hp<=0?'wrong':''}">${host.sprite(c)}</div><b>${esc(c.name)}</b><small>HP ${c.hp}/${c.hp_max} · MP ${c.mp}/${c.mp_max}</small><progress aria-label="${esc(c.name)} HP" max="${c.hp_max}" value="${c.hp}"></progress></div>`;
    }
    function battleMarkup() {
      const done = battle.state !== 'active';
      if (done) return `<section class="panel kingdom-result"><div class="eyebrow">KINGDOM INVASION</div><h1>${battle.state==='won'?'침략 성공!':'침략 실패'}</h1><p>${esc(battle.defender_name)} 공략 결과</p><strong class="kingdom-loot">◆ ${battle.loot || 0}</strong><p>승리 점수 ${battle.score || 0}점 · 정답 ${battle.correct}/${battle.answered}</p><p>${battle.state==='won'?'참가 캐릭터의 HP·MP가 모두 회복되었어요.':'참가 캐릭터의 HP·MP가 입장 당시의 절반이 되었어요.'}</p><div class="kingdom-roster">${battle.attacker.map(c=>member(c)).join('')}</div><button class="primary" data-action="kingdom-result" ${busy?'disabled':''}>내 왕국으로</button></section>`;
      return `<div class="kingdom-battle-heading"><div><div class="eyebrow">KINGDOM INVASION</div><h1>${esc(battle.defender_name)}</h1></div><strong id="kingdom-clock" role="timer">${remaining()}초</strong></div><section class="kingdom-battle" aria-label="왕국 전투"><div class="kingdom-side">${battle.attacker.map((c,i)=>fighter(c,'attacker',i)).join('')}</div><span class="kingdom-versus">VS</span><div class="kingdom-side kingdom-enemies">${battle.defender.map((c,i)=>fighter(c,'defender',i)).join('')}</div></section><p class="kingdom-feedback" role="status">${feedback?(feedback.correct?`정답! 수비대에 ${feedback.damage} 피해`:`오답 · 아군이 ${feedback.damage} 피해`):'정답을 맞혀 수비대를 공격하세요.'}</p>${battle.charged?`<p class="kingdom-feedback">집중 공격 준비 · 다음 정답 피해 ×2</p>`:''}<div class="kingdom-skills">${battle.attacker.map((c,i)=>`<button class="secondary" data-action="kingdom-skill" data-index="${i}" ${busy||battle.charged||c.hp<=0||c.mp<1?'disabled':''}>${esc(c.name)} · 집중 공격 MP 1</button>`).join('')}</div><section class="question-card"><small>영어에 맞는 뜻을 골라 주세요 · 정답 ${battle.correct}회</small><h1>${esc(battle.question?.prompt || '')}</h1></section><div class="answers">${(battle.question?.choices || []).map((choice,i)=>`<button class="answer" data-action="kingdom-answer" data-index="${i}" ${busy||feedback?'disabled':''}><span>${i+1}</span>${esc(choice)}</button>`).join('')}</div><button class="text-btn" data-action="kingdom-forfeit" ${busy?'disabled':''}>침략 포기 · 실패 처리</button>`;
    }
    function render() {
      const heading = '<div class="page-title"><div class="eyebrow">CRYSTAL KINGDOM</div><h1>나의 왕국</h1><p>함께 싸우는 세 영웅, 우리가 지키는 왕국</p></div>';
      if (!host.account()) return `${heading}<section class="panel"><h2>로그인하고 왕국을 세워 보세요</h2><p>왕국과 침략 기록은 계정에 저장됩니다.</p><button class="primary" data-action="profile">계정 보기</button></section>`;
      if (battle) return `${error?`<p class="notice" role="alert">${esc(error)}</p><button class="secondary" data-action="kingdom-resume" ${busy?'disabled':''}>전투 상태 다시 확인</button>`:''}${battleMarkup()}`;
      if (!status) return `${heading}<div class="panel" role="status">${error?esc(error):'왕국 정보를 불러오는 중…'}</div><button class="secondary" data-action="kingdom-refresh" ${busy?'disabled':''}>다시 불러오기</button>`;
      const kingdom = status.kingdom;
      const form = !kingdom || editing;
      return `${heading}${error?`<p class="notice" role="alert">${esc(error)}</p>`:''}<section class="panel kingdom-summary"><div class="row"><b>${esc(kingdom?.name || '새로운 왕국')}</b><span>◆ ${Number(status.balance)||0}</span></div><p>오늘 남은 침략 <strong>${status.remaining}/${DAILY_LIMIT}회</strong> · 한국시간 자정 초기화</p>${kingdom?.shield_until&&Date.parse(kingdom.shield_until)>Date.now()?`<p>보호막 · ${esc(new Date(kingdom.shield_until).toLocaleString('ko-KR'))}까지</p>`:''}${form?`<label class="form-label" for="kingdom-name">왕국 이름</label><input id="kingdom-name" class="field" maxlength="20" value="${esc(name)}" placeholder="예: 별빛 왕국" ${busy?'disabled':''}><h2>수비대 편성 · ${draft.length}/3</h2><p class="small">선택한 순서대로 앞에서부터 배치해요. 같은 팀으로 침략합니다.</p><div class="kingdom-roster">${status.roster.map(c=>member(c,true)).join('')}</div><div class="actions"><button class="primary" data-action="kingdom-save" ${busy||!draft.length?'disabled':''}>${kingdom?'편성 저장':'왕국 세우기'}</button>${kingdom?'<button class="secondary" data-action="kingdom-cancel">취소</button>':''}</div>`:`<div class="kingdom-roster">${(kingdom.team || []).map(c=>member(c)).join('')}</div><button class="secondary" data-action="kingdom-edit" ${busy?'disabled':''}>팀과 왕국 이름 변경</button>`}</section>${kingdom&&!form?`<section class="kingdom-targets"><div class="section-heading"><h2>침략할 왕국</h2><button class="text-btn" data-action="kingdom-refresh" ${busy?'disabled':''}>새로고침</button></div><p class="small">승리 시 ◆ 10~300 · 같은 왕국은 하루 1회</p>${status.targets.length?status.targets.map(t=>`<article class="panel kingdom-target"><div class="row"><h3>${esc(t.name)}</h3><b>최대 ◆ ${t.available}</b></div><p>수비 전투력 ${t.power}</p><div class="kingdom-target-team">${t.team.map(c=>`<span>${esc(c.name)} · ${esc(labels[c.class]||c.class)}</span>`).join('')}</div><button class="primary" data-action="kingdom-start" data-id="${esc(t.id)}" ${busy||status.remaining<=0?'disabled':''}>침략하기 · 1회 사용</button></article>`).join(''):'<div class="panel empty-state">지금 침략할 수 있는 왕국이 없어요. 다른 모험가가 수비대를 등록하면 이곳에서 만날 수 있어요.</div>'}</section>`:''}<section class="panel"><h2>공격 · 수비 기록</h2>${status.history.length?`<ul class="kingdom-history">${status.history.map(h=>`<li><span>${h.attacking?'공격':'수비'} · ${esc(h.opponent)}</span><b>${h.state==='won'?(h.attacking?'승리':'패배'):(h.attacking?'패배':'방어 성공')} · ${h.attacking?'+':'−'}◆ ${h.loot}</b><small>${esc(new Date(h.created_at).toLocaleString('ko-KR'))}</small></li>`).join('')}</ul>`:'<p class="small">아직 전투 기록이 없어요.</p>'}</section><p class="notice">승리하면 참가자 HP·MP 모두 회복, 패배하면 입장 당시의 절반으로 감소해요. 수비 패배 후 보호막 3시간 · 하루 약탈 피해 최대 600개.</p>`;
    }
    async function act(action, data = {}) {
      if (busy || !host.account()) return;
      if (action === 'refresh' || action === 'result') { battle = null; feedback = null; editing = false; return load(); }
      if (action === 'edit') { editing = true; draft = status.kingdom.character_ids.slice(); name = status.kingdom.name; host.render(); return; }
      if (action === 'cancel') { editing = false; host.render(); return; }
      if (action === 'toggle') {
        name = document.getElementById('kingdom-name')?.value ?? name;
        if (draft.includes(data.id)) draft = draft.filter(id=>id!==data.id);
        else if (draft.length < 3) draft.push(data.id);
        else host.toast('팀에는 최대 3명까지 배치할 수 있어요.');
        host.render(); return;
      }
      if (action === 'forfeit' && !root.confirm('침략을 포기하면 실패로 처리하고 참가자 HP·MP가 절반이 됩니다. 포기할까요?')) return;
      if (action === 'save') name = document.getElementById('kingdom-name')?.value?.trim() || '';
      busy = true; error = ''; host.render();
      try {
        if (action === 'save') { await call('kingdom_save',{p_name:name,p_character_ids:draft}); editing = false; }
        if (action === 'start') accept(await call('kingdom_start',{p_target_id:data.id}));
        if (['answer','skill','forfeit','resume'].includes(action)) {
          const next = await call('kingdom_action',{p_battle_id:battle.id,p_turn:battle.turn,p_action:action,p_index:Number(data.index ?? 0)});
          if (action === 'answer' && next.feedback) {
            feedback = {...next.feedback,phase:'attack'}; host.render();
            await new Promise(resolve=>setTimeout(resolve,host.reducedMotion()?120:640));
            accept(next); host.sync(next);
            feedback = {...next.feedback,phase:'impact'}; host.render();
            host.feedback?.(next.feedback.correct);
            await new Promise(resolve=>setTimeout(resolve,host.reducedMotion()?160:900)); feedback = null;
          } else { accept(next); host.sync(next); }
        }
      } catch (err) { error = message(err); }
      finally { busy = false; host.render(); }
      if (action === 'save' && !error) await load();
    }
    return {render,load,act,active,dispose:stopClock};
  }
  const api = Object.freeze({create,loot,DAILY_LIMIT});
  root.WORDORIA_KINGDOM = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
