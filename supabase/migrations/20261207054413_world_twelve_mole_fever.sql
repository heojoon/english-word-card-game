-- All World 12 clears use mole fever for both learning levels.
-- Keep established ownership, progression, wallet locks and first-clear rules.
create function private.world_twelve_mole_cap(p_budget_ms integer)
returns integer language sql immutable strict set search_path='' as $function$
  select case when p_budget_ms<=0 then 0 else
    ceil(p_budget_ms::numeric*.3/1100)::integer+
    ceil(p_budget_ms::numeric*.3/800)::integer+
    ceil(p_budget_ms::numeric*.3/550)::integer+
    ceil(p_budget_ms::numeric*.1/350)::integer+4 end;
$function$;
revoke all on function private.world_twelve_mole_cap(integer) from public,anon,authenticated;

do $migration$
declare definition text;old_guard text;
begin
  select replace(pg_get_functiondef('public.award_game_result(uuid,text,integer,integer,boolean,integer,integer,integer)'::regprocedure),E'\r\n',E'\n') into definition;
  old_guard:=$old$
  if p_stage like '스토리 12장 %' and p_fever_bonus>0 then
    if p_stage not in ('스토리 12장 8 · 흰재 분지의 여섯 받침','스토리 12장 20 · 흰재 분지의 여섯 받침')
      or p_cleared is distinct from true
      or not exists(select 1 from public.game_characters c join public.profiles p on p.user_id=c.owner_user_id
        where c.id=p_character_id and p.learning_level='elementary') then
      raise exception 'world twelve collection requires elementary bonus clear';
    end if;
  end if;
$old$;
  if position(old_guard in definition)=0 then raise exception 'unexpected World 12 collection guard'; end if;
  definition:=replace(definition,old_guard,$new$
  if p_stage like '스토리 12장 %' and p_fever_bonus>0 then
    if p_stage !~ '^스토리 12장 ([1-9]|[1-3][0-9]|4[0-4]) · 흰재 분지의 여섯 받침$'
      or p_stage in ('스토리 12장 22 · 흰재 분지의 여섯 받침','스토리 12장 44 · 흰재 분지의 여섯 받침')
      or p_cleared is distinct from true then
      raise exception 'world twelve mole fever requires ordinary clear';
    end if;
    if p_fever_bonus>private.world_twelve_mole_cap(180000+case when
      exists(select 1 from public.game_characters c where c.id=p_character_id and c.class='warrior')
      then p_total*5000 else 0 end) then
      raise exception 'world twelve mole bonus exceeds spawn limit';
    end if;
  end if;
$new$);
  if position('if p_fever_bonus::numeric > ceil(p_total::numeric * 3000 / 550) then' in definition)=0 then
    raise exception 'unexpected shared spawn limit';
  end if;
  definition:=replace(definition,'if p_fever_bonus::numeric > ceil(p_total::numeric * 3000 / 550) then',
    'if p_stage not like ''스토리 12장 %'' and p_fever_bonus::numeric > ceil(p_total::numeric * 3000 / 550) then');
  execute definition;
end $migration$;

-- Explicit seven-argument overload keeps old clients compatible.
create function public.claim_story_world_twelve_boss_reward(
  p_character_id uuid,p_stage text,p_correct integer,p_duration_ms integer,
  p_boss_hp integer,p_slash_bonus integer,p_fever_bonus integer
)
returns table(game_score_id bigint,coins_earned integer,balance integer,personal_best boolean,stage_record boolean)
language plpgsql security definer set search_path='' as $function$
declare v_base record;v_owner uuid;v_level text;v_class text;v_hp integer;v_budget integer;v_balance integer;
begin
  select c.owner_user_id,p.learning_level,c.class into v_owner,v_level,v_class
    from public.game_characters c join public.profiles p on p.user_id=c.owner_user_id
    where c.id=p_character_id;
  if not found or auth.uid() is distinct from v_owner then raise exception 'character not found'; end if;
  if p_stage not in ('스토리 12장 22 · 흰재 분지의 여섯 받침','스토리 12장 44 · 흰재 분지의 여섯 받침') or p_stage is null then
    raise exception 'invalid World 12 boss';
  end if;
  v_hp:=case when p_stage='스토리 12장 22 · 흰재 분지의 여섯 받침' then
    case when v_level='elementary' then 180 else 220 end else
    case when v_level='elementary' then 220 else 280 end end;
  v_budget:=greatest(180000,v_hp*case when v_level='elementary' then 8000 else 6000 end)
    +case when v_class='warrior' then p_correct*5000 else 0 end;
  if p_fever_bonus is null or p_fever_bonus<0 or p_fever_bonus>private.world_twelve_mole_cap(v_budget) then
    raise exception 'invalid World 12 boss mole bonus';
  end if;
  select * into v_base from public.claim_story_world_twelve_boss_reward(
    p_character_id,p_stage,p_correct,p_duration_ms,p_boss_hp,p_slash_bonus);
  if p_fever_bonus=0 or v_base.coins_earned=0 then
    return query select v_base.game_score_id,v_base.coins_earned,v_base.balance,v_base.personal_best,v_base.stage_record;
    return;
  end if;
  update public.profiles set crystal_balance=crystal_balance+p_fever_bonus,updated_at=now()
    where user_id=v_owner returning crystal_balance into v_balance;
  update public.game_scores s set coins_earned=s.coins_earned+p_fever_bonus where s.id=v_base.game_score_id;
  insert into public.coin_ledger(character_id,amount,reason,stage,game_score_id)
    values(p_character_id,p_fever_bonus,'fever_bonus',p_stage,v_base.game_score_id);
  return query select v_base.game_score_id,v_base.coins_earned+p_fever_bonus,v_balance,v_base.personal_best,v_base.stage_record;
end $function$;
revoke all on function public.claim_story_world_twelve_boss_reward(uuid,text,integer,integer,integer,integer,integer) from public,anon;
grant execute on function public.claim_story_world_twelve_boss_reward(uuid,text,integer,integer,integer,integer,integer) to authenticated;

do $verify$
begin
  if private.world_twelve_mole_cap(0)<>0 or private.world_twelve_mole_cap(180000)<>273 then
    raise exception 'mole fever cap regression';
  end if;
end $verify$;
