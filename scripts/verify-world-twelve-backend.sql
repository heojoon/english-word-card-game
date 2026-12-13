-- Read-only post-deployment checks. Run against the linked production project.
-- No fixture users, scores, wallet changes, or local database are required.
do $verify$
declare definition text;v_count integer;signature text;
begin
  if has_function_privilege('anon','public.claim_world_twelve_boss_result(uuid,text,integer,integer,integer,integer,text)','EXECUTE')
    or not has_function_privilege('authenticated','public.claim_world_twelve_boss_result(uuid,text,integer,integer,integer,integer,text)','EXECUTE') then
    raise exception 'boss RPC grants are incorrect';
  end if;
  if exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where n.nspname='public' and p.proname='claim_story_world_twelve_boss_reward'
      and (has_function_privilege('anon',p.oid,'EXECUTE') or has_function_privilege('authenticated',p.oid,'EXECUTE'))) then
    raise exception 'retired boss endpoint remains exposed';
  end if;
  if not exists(select 1 from pg_trigger where tgrelid='public.game_scores'::regclass
      and tgname='guard_world_twelve_direct_score' and tgenabled='O') then
    raise exception 'direct score guard missing';
  end if;
  select pg_get_functiondef('private.validate_world_twelve_score(uuid,text,integer,integer,boolean,integer,boolean)'::regprocedure) into definition;
  if position('v_number in (12,24)' in definition)=0
    or position('wordoria.world_twelve_claim' in definition)=0
    or position('previous stage clear required' in definition)=0
    or position('p_total<>v_questions' in definition)=0 then
    raise exception 'stage, count, prerequisite or direct boss validation missing';
  end if;
  -- Bounds must reject malformed, out-of-range and level-suffixed records
  -- before attempting ownership lookup.
  foreach signature in array array[
    '스토리 12장 0 · 흰재 분지의 여섯 받침',
    '스토리 12장 25 · 흰재 분지의 여섯 받침',
    '스토리 12장 44 · 흰재 분지의 여섯 받침',
    '스토리 12장 1 · 흰재 분지의 여섯 받침 · 초등학생'
  ] loop
    begin
      perform private.validate_world_twelve_score(null,signature,1,20,true,1000);
      raise exception 'invalid stage unexpectedly accepted: %',signature;
    exception when others then
      if sqlerrm<>'invalid world twelve stage' then raise; end if;
    end;
  end loop;
  foreach signature in array array[
    'public.award_game_result(uuid,text,integer,integer,boolean,integer)',
    'public.record_game_result_without_reward(uuid,text,integer,integer,boolean,integer)'
  ] loop
    select pg_get_functiondef(signature::regprocedure) into definition;
    if position('private.validate_world_twelve_score(' in definition)=0 then
      raise exception 'unguarded score endpoint: %',signature;
    end if;
  end loop;
  select pg_get_functiondef('public.claim_world_twelve_boss_result(uuid,text,integer,integer,integer,integer,text)'::regprocedure) into definition;
  if position('auth.uid() is distinct from v_owner' in definition)=0
    or position('p_learning_level is distinct from v_level' in definition)=0
    or position('p_correct>p_total' in definition)=0
    or position('for update' in definition)=0
    or position('world_twelve_boss_reward' in definition)=0
    or position('greatest(1,p_total)' in definition)=0 then
    raise exception 'boss ownership, level, actual answers or atomic receipts missing';
  end if;
  select pg_get_functiondef('public.award_game_result(uuid,text,integer,integer,boolean,integer,integer,integer)'::regprocedure) into definition;
  if position('world twelve crystal collection requires elementary bonus clear' in definition)=0
    or position('world_twelve_mole_cap' in definition)>0 then
    raise exception 'obsolete mole fever or missing elementary bonus guard';
  end if;
  select pg_get_functiondef('public.claim_story_roulette_reward(uuid,uuid,text,integer,integer,integer,integer,integer)'::regprocedure) into definition;
  if position('world twelve roulette requires middle learning level' in definition)=0 then
    raise exception 'middle roulette guard missing';
  end if;
  select count(*) into v_count from generate_series(1,24) n
    cross join lateral private.story_clear_position('스토리 12장 '||n||' · 흰재 분지의 여섯 받침') p
    where p.stage_value=12000+n and p.label='12-'||n;
  if v_count<>24 or exists(select 1 from private.story_clear_position('스토리 12장 25 · 흰재 분지의 여섯 받침')) then
    raise exception 'hall of fame must have exactly 24 World 12 positions';
  end if;
  raise notice 'World 12 backend contract verified (read-only)';
end $verify$;
