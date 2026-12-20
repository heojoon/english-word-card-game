-- World12: preserve stages12/24, add final guardian44 and ordinary mole fever.
create or replace function private.validate_world_twelve_score(
  p_character_id uuid,p_stage text,p_correct integer,p_total integer,
  p_cleared boolean,p_duration_ms integer,p_boss_claim boolean default false
)
returns void language plpgsql security definer set search_path='' as $function$
declare v_owner uuid;v_level text;v_class text;v_number integer;v_previous text;
  v_questions integer;v_hp integer;v_max_ms integer;
begin
  if p_stage not like '스토리 12장 %' then return; end if;
  if p_stage !~ '^스토리 12장 ([1-9]|[1-3][0-9]|4[0-4]) · 흰재 분지의 여섯 받침$' then
    raise exception 'invalid world twelve stage';
  end if;
  select c.owner_user_id,c.class,p.learning_level into v_owner,v_class,v_level
    from public.game_characters c join public.profiles p on p.user_id=c.owner_user_id
    where c.id=p_character_id;
  if not found or v_owner is null or auth.uid() is distinct from v_owner then
    raise exception 'character not found';
  end if;
  v_number:=substring(p_stage from '^스토리 12장 ([0-9]+) ')::integer;
  v_previous:=case when v_number=1 then '스토리 11장 44 · 낙성 요새의 마지막 수송'
    else '스토리 12장 '||(v_number-1)::text||' · 흰재 분지의 여섯 받침' end;
  if not exists(select 1 from public.profiles p where p.user_id=v_owner and p.role='admin')
    and not exists(select 1 from public.game_scores s join public.game_characters c on c.id=s.character_id
      where c.owner_user_id=v_owner and s.cleared and s.stage=v_previous) then
    raise exception 'previous stage clear required';
  end if;
  if p_correct is null or p_correct<0 or p_total is null or p_total<1 or p_correct>p_total
    or p_cleared is null or p_duration_ms is null or p_duration_ms<0 then
    raise exception 'invalid world twelve score';
  end if;
  v_questions:=case when v_level='elementary' then 20 else 30 end;
  if v_number in (12,24,44) then
    v_hp:=case when v_number=44 then case when v_level='elementary' then 320 else 400 end when v_number=12 then case when v_level='elementary' then 180 else 220 end
      else case when v_level='elementary' then 220 else 280 end end;
    -- This conservative ceiling assumes DMG=1. No minimum answer count: skills
    -- and burn can win with zero correct answers. Runtime uses current DMG.
    v_max_ms:=greatest(180000,v_hp*case when v_level='elementary' then 8000 else 6000 end);
    if p_correct>10000 or p_total>10000
      or p_duration_ms>v_max_ms+(case when v_class='warrior' then p_correct*5000 else 0 end) then
      raise exception 'invalid world twelve boss score';
    end if;
    if p_cleared and (not p_boss_claim or
      current_setting('wordoria.world_twelve_claim',true) is distinct from p_character_id::text||':'||p_stage) then
      raise exception 'world twelve bosses require dedicated claim';
    end if;
  elsif p_total<>v_questions or (p_cleared and p_correct<>v_questions)
    or p_duration_ms>180000+(case when v_class='warrior' then v_questions*5000 else 0 end) then
    raise exception 'invalid world twelve ordinary score';
  end if;
end $function$;
revoke all on function private.validate_world_twelve_score(uuid,text,integer,integer,boolean,integer,boolean) from public,anon,authenticated;


create or replace function public.claim_world_twelve_boss_result(
  p_character_id uuid,p_stage text,p_correct integer,p_total integer,
  p_duration_ms integer,p_boss_hp integer,p_learning_level text
)
returns table(game_score_id bigint,coins_earned integer,balance integer,personal_best boolean,stage_record boolean,extra_reward integer)
language plpgsql security definer set search_path='' as $function$
declare
  v_owner uuid;v_player text;v_class text;v_level text;v_score bigint;v_balance integer;
  v_question integer;v_combo integer;v_clear integer;v_extra integer;v_reward integer;
  v_replay boolean;v_personal boolean;v_record boolean;v_legacy_stage text;v_claim_setting text;
begin
  select c.owner_user_id,c.player,c.class into v_owner,v_player,v_class
    from public.game_characters c where c.id=p_character_id for update;
  if not found or v_owner is null or auth.uid() is distinct from v_owner then raise exception 'character not found'; end if;
  if p_stage is null or p_stage not in ('스토리 12장 12 · 흰재 분지의 여섯 받침','스토리 12장 24 · 흰재 분지의 여섯 받침','스토리 12장 44 · 흰재 분지의 여섯 받침')
    or p_boss_hp is distinct from 0 or p_duration_ms is null or p_duration_ms<1
    or p_total is null or p_total<0 or p_correct is null or p_correct<0 or p_correct>p_total then
    raise exception 'invalid world twelve boss clear';
  end if;
  -- Serializes all characters and learning levels before checking receipts.
  select p.crystal_balance,p.learning_level into v_balance,v_level
    from public.profiles p where p.user_id=v_owner for update;
  if not found then raise exception 'account wallet unavailable'; end if;
  if p_learning_level is null or p_learning_level not in ('elementary','middle')
    or p_learning_level is distinct from v_level then raise exception 'learning level changed'; end if;
  v_claim_setting:=current_setting('wordoria.world_twelve_claim',true);
  perform set_config('wordoria.world_twelve_claim',p_character_id::text||':'||p_stage,true);
  perform private.validate_world_twelve_score(p_character_id,p_stage,p_correct,greatest(1,p_total),true,p_duration_ms,true);
  v_legacy_stage:=case when p_stage='스토리 12장 12 · 흰재 분지의 여섯 받침'
    then '스토리 12장 22 · 흰재 분지의 여섯 받침' when p_stage='스토리 12장 24 · 흰재 분지의 여섯 받침' then '스토리 12장 44 · 흰재 분지의 여섯 받침' else null end;
  select exists(select 1 from public.game_scores s join public.game_characters c on c.id=s.character_id
      where c.owner_user_id=v_owner and s.stage=p_stage and s.cleared)
    or exists(select 1 from public.coin_ledger l join public.game_characters c on c.id=l.character_id
      where c.owner_user_id=v_owner and l.reason='world_twelve_boss_reward' and l.stage in (p_stage,v_legacy_stage))
    into v_replay;
  v_question:=p_correct;
  v_combo:=floor(p_correct / case when v_class='pugilist' then 3.0 else 5.0 end)::integer;
  v_clear:=10;
  v_extra:=case when p_stage='스토리 12장 44 · 흰재 분지의 여섯 받침' then case when v_level='elementary' then 200 else 250 end when p_stage='스토리 12장 12 · 흰재 분지의 여섯 받침'
    then case when v_level='elementary' then 100 else 150 end
    else case when v_level='elementary' then 150 else 200 end end;
  v_reward:=case when v_replay then 0 else v_question+v_combo+v_clear+v_extra end;
  select coalesce(p_duration_ms<min(s.duration_ms),true) into v_personal
    from public.game_scores s where s.character_id=p_character_id and s.stage=p_stage and s.cleared;
  select coalesce(p_duration_ms<min(s.duration_ms),true) into v_record
    from public.game_scores s where s.stage=p_stage and s.cleared;
  -- Actual answers include wrong answers. The storage schema requires total>=1
  -- for a zero-answer skill victory; neither correct nor payout is inflated.
  insert into public.game_scores(player,stage,correct,total,cleared,character_id,duration_ms,coins_earned)
    values(v_player,p_stage,p_correct,greatest(1,p_total),true,p_character_id,p_duration_ms,v_reward)
    returning id into v_score;
  perform set_config('wordoria.world_twelve_claim',coalesce(v_claim_setting,''),true);
  update public.profiles set crystal_balance=crystal_balance+v_reward,updated_at=now()
    where user_id=v_owner returning crystal_balance into v_balance;
  if not v_replay then
    if v_question>0 then insert into public.coin_ledger(character_id,amount,reason,stage,game_score_id)
      values(p_character_id,v_question,'question_reward',p_stage,v_score); end if;
    if v_combo>0 then insert into public.coin_ledger(character_id,amount,reason,stage,game_score_id)
      values(p_character_id,v_combo,'combo_bonus',p_stage,v_score); end if;
    insert into public.coin_ledger(character_id,amount,reason,stage,game_score_id)
      values(p_character_id,v_clear,'stage_clear_bonus',p_stage,v_score),
        (p_character_id,v_extra,'world_twelve_boss_reward',p_stage,v_score);
  end if;
  return query select v_score,v_reward,v_balance,v_personal,v_record,case when v_replay then 0 else v_extra end;
end $function$;
revoke all on function public.claim_world_twelve_boss_result(uuid,text,integer,integer,integer,integer,text) from public,anon;
grant execute on function public.claim_world_twelve_boss_result(uuid,text,integer,integer,integer,integer,text) to authenticated;



do $migration$
declare definition text; start_at integer; end_at integer; needle text;
begin
  if to_regprocedure('private.validate_world_thirteen_score(uuid,text,integer,integer,boolean,integer,boolean)') is not null then
    select pg_get_functiondef('private.validate_world_thirteen_score(uuid,text,integer,integer,boolean,integer,boolean)'::regprocedure) into definition;
    execute replace(definition,'스토리 12장 24 · 흰재 분지의 여섯 받침','스토리 12장 44 · 흰재 분지의 여섯 받침');
  end if;
  select pg_get_functiondef('private.story_clear_position(text)'::regprocedure) into definition;
  if position('when 12 then 24' in definition)=0 then raise exception 'unexpected World12 ranking'; end if;
  execute replace(definition,'when 12 then 24','when 12 then 44');

  select pg_get_functiondef('public.award_game_result(uuid,text,integer,integer,boolean,integer,integer)'::regprocedure) into definition;
  needle:='''스토리 12장 24 · 흰재 분지의 여섯 받침'') and p_slash_bonus>0';
  if position(needle in definition)=0 then raise exception 'unexpected World12 slash guard'; end if;
  execute replace(definition,needle,'''스토리 12장 24 · 흰재 분지의 여섯 받침'',''스토리 12장 44 · 흰재 분지의 여섯 받침'') and p_slash_bonus>0');

  select replace(pg_get_functiondef('public.award_game_result(uuid,text,integer,integer,boolean,integer,integer,integer)'::regprocedure),E'\r\n',E'\n') into definition;
  start_at:=position('  if p_stage like ''스토리 12장 %'' and p_fever_bonus>0 then' in definition);
  end_at:=position('  if p_fever_bonus is null' in definition);
  if start_at=0 or end_at<=start_at then raise exception 'unexpected World12 fever guard'; end if;
  definition:=substring(definition from 1 for start_at-1)||substring(definition from end_at);
  needle:='  if p_fever_bonus is null';
  definition:=replace(definition,needle,$guard$
  if p_stage like '스토리 12장 %' and p_fever_bonus>0 then
    if p_stage !~ '^스토리 12장 ([1-9]|[1-3][0-9]|4[0-4]) · 흰재 분지의 여섯 받침$'
      or p_stage in ('스토리 12장 12 · 흰재 분지의 여섯 받침','스토리 12장 24 · 흰재 분지의 여섯 받침','스토리 12장 44 · 흰재 분지의 여섯 받침')
      or p_cleared is distinct from true then raise exception 'World12 mole fever requires ordinary clear'; end if;
    if p_fever_bonus>private.world_twelve_mole_cap(180000+case when
      exists(select 1 from public.game_characters c where c.id=p_character_id and c.class='warrior')
      then p_total*5000 else 0 end) then raise exception 'World12 mole bonus exceeds spawn limit'; end if;
  end if;
$guard$||needle);
  definition:=replace(definition,'if p_fever_bonus::numeric > ceil(p_total::numeric * 3000 / 550) then',
    'if p_stage not like ''스토리 12장 %'' and p_fever_bonus::numeric > ceil(p_total::numeric * 3000 / 550) then');
  execute definition;
end $migration$;
