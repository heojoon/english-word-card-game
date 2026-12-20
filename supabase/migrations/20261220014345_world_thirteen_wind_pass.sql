-- Wind Pass: 24 shared stages and account-wide first-clear rewards.
create or replace function private.validate_world_thirteen_score(
  p_character_id uuid,p_stage text,p_correct integer,p_total integer,
  p_cleared boolean,p_duration_ms integer,p_boss_claim boolean default false
)
returns void language plpgsql security definer set search_path='' as $function$
declare v_owner uuid;v_level text;v_class text;v_number integer;v_previous text;
  v_questions integer;v_hp integer;v_max_ms integer;
begin
  if p_stage not like '스토리 13장 %' then return; end if;
  if p_stage !~ '^스토리 13장 ([1-9]|1[0-9]|2[0-4]) · 바람의 고개$' then
    raise exception 'invalid world thirteen stage';
  end if;
  select c.owner_user_id,c.class,p.learning_level into v_owner,v_class,v_level
    from public.game_characters c join public.profiles p on p.user_id=c.owner_user_id
    where c.id=p_character_id;
  if not found or v_owner is null or auth.uid() is distinct from v_owner then
    raise exception 'character not found';
  end if;
  v_number:=substring(p_stage from '^스토리 13장 ([0-9]+) ')::integer;
  v_previous:=case when v_number=1 then '스토리 12장 44 · 흰재 분지의 여섯 받침'
    else '스토리 13장 '||(v_number-1)::text||' · 바람의 고개' end;
  if not exists(select 1 from public.profiles p where p.user_id=v_owner and p.role='admin')
    and not exists(select 1 from public.game_scores s join public.game_characters c on c.id=s.character_id
      where c.owner_user_id=v_owner and s.cleared and s.stage=v_previous) then
    raise exception 'previous stage clear required';
  end if;
  if p_correct is null or p_correct<0 or p_total is null or p_total<1 or p_correct>p_total
    or p_cleared is null or p_duration_ms is null or p_duration_ms<0 then
    raise exception 'invalid world thirteen score';
  end if;
  v_questions:=case when v_level='elementary' then 20 else 30 end;
  if v_number in (12,24) then
    v_hp:=case when v_number=12 then case when v_level='elementary' then 180 else 220 end
      else case when v_level='elementary' then 220 else 280 end end;
    -- This conservative ceiling assumes DMG=1. No minimum answer count: skills
    -- and burn can win with zero correct answers. Runtime uses current DMG.
    v_max_ms:=greatest(180000,v_hp*case when v_level='elementary' then 8000 else 6000 end);
    if p_correct>10000 or p_total>10000
      or p_duration_ms>v_max_ms+(case when v_class='warrior' then p_correct*5000 else 0 end) then
      raise exception 'invalid world thirteen boss score';
    end if;
    if p_cleared and (not p_boss_claim or
      current_setting('wordoria.world_thirteen_claim',true) is distinct from p_character_id::text||':'||p_stage) then
      raise exception 'world thirteen bosses require dedicated claim';
    end if;
  elsif p_total<>v_questions or (p_cleared and p_correct<>v_questions)
    or p_duration_ms>180000+(case when v_class='warrior' then v_questions*5000 else 0 end) then
    raise exception 'invalid world thirteen ordinary score';
  end if;
end $function$;
revoke all on function private.validate_world_thirteen_score(uuid,text,integer,integer,boolean,integer,boolean) from public,anon,authenticated;

create or replace function private.guard_world_thirteen_direct_score()
returns trigger language plpgsql security definer set search_path='' as $function$
begin
  if new.stage like '스토리 13장 %' then
    perform private.validate_world_thirteen_score(new.character_id,new.stage,new.correct,new.total,new.cleared,new.duration_ms,true);
  end if;
  return new;
end $function$;
revoke all on function private.guard_world_thirteen_direct_score() from public,anon,authenticated;
drop trigger if exists guard_world_thirteen_direct_score on public.game_scores;
create trigger guard_world_thirteen_direct_score before insert or update of stage,character_id,correct,total,cleared,duration_ms
  on public.game_scores for each row execute function private.guard_world_thirteen_direct_score();

create or replace function public.claim_world_thirteen_boss_result(
  p_character_id uuid,p_stage text,p_correct integer,p_total integer,
  p_duration_ms integer,p_boss_hp integer,p_learning_level text
)
returns table(game_score_id bigint,coins_earned integer,balance integer,personal_best boolean,stage_record boolean,extra_reward integer)
language plpgsql security definer set search_path='' as $function$
declare
  v_owner uuid;v_player text;v_class text;v_level text;v_score bigint;v_balance integer;
  v_question integer;v_combo integer;v_clear integer;v_extra integer;v_reward integer;
  v_replay boolean;v_personal boolean;v_record boolean;v_claim_setting text;
begin
  select c.owner_user_id,c.player,c.class into v_owner,v_player,v_class
    from public.game_characters c where c.id=p_character_id for update;
  if not found or v_owner is null or auth.uid() is distinct from v_owner then raise exception 'character not found'; end if;
  if p_stage is null or p_stage not in ('스토리 13장 12 · 바람의 고개','스토리 13장 24 · 바람의 고개')
    or p_boss_hp is distinct from 0 or p_duration_ms is null or p_duration_ms<1
    or p_total is null or p_total<0 or p_correct is null or p_correct<0 or p_correct>p_total then
    raise exception 'invalid world thirteen boss clear';
  end if;
  -- Serializes all characters and learning levels before checking receipts.
  select p.crystal_balance,p.learning_level into v_balance,v_level
    from public.profiles p where p.user_id=v_owner for update;
  if not found then raise exception 'account wallet unavailable'; end if;
  if p_learning_level is null or p_learning_level not in ('elementary','middle')
    or p_learning_level is distinct from v_level then raise exception 'learning level changed'; end if;
  v_claim_setting:=current_setting('wordoria.world_thirteen_claim',true);
  perform set_config('wordoria.world_thirteen_claim',p_character_id::text||':'||p_stage,true);
  perform private.validate_world_thirteen_score(p_character_id,p_stage,p_correct,greatest(1,p_total),true,p_duration_ms,true);
  select exists(select 1 from public.game_scores s join public.game_characters c on c.id=s.character_id
      where c.owner_user_id=v_owner and s.stage=p_stage and s.cleared) into v_replay;
  v_question:=p_correct;
  v_combo:=floor(p_correct / case when v_class='pugilist' then 3.0 else 5.0 end)::integer;
  v_clear:=10;
  v_extra:=case when p_stage='스토리 13장 12 · 바람의 고개'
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
  perform set_config('wordoria.world_thirteen_claim',coalesce(v_claim_setting,''),true);
  update public.profiles set crystal_balance=crystal_balance+v_reward,updated_at=now()
    where user_id=v_owner returning crystal_balance into v_balance;
  if not v_replay then
    if v_question>0 then insert into public.coin_ledger(character_id,amount,reason,stage,game_score_id)
      values(p_character_id,v_question,'question_reward',p_stage,v_score); end if;
    if v_combo>0 then insert into public.coin_ledger(character_id,amount,reason,stage,game_score_id)
      values(p_character_id,v_combo,'combo_bonus',p_stage,v_score); end if;
    insert into public.coin_ledger(character_id,amount,reason,stage,game_score_id)
      values(p_character_id,v_clear,'stage_clear_bonus',p_stage,v_score),
        (p_character_id,v_extra,'world_thirteen_boss_reward',p_stage,v_score);
  end if;
  return query select v_score,v_reward,v_balance,v_personal,v_record,case when v_replay then 0 else v_extra end;
end $function$;
revoke all on function public.claim_world_thirteen_boss_result(uuid,text,integer,integer,integer,integer,text) from public,anon;
grant execute on function public.claim_world_thirteen_boss_result(uuid,text,integer,integer,integer,integer,text) to authenticated;

-- Use the existing atomic award overloads; collection only follows the two elementary bonus stages.
do $migration$
declare definition text;needle text;
begin
  select pg_get_functiondef('public.award_game_result(uuid,text,integer,integer,boolean,integer,integer)'::regprocedure) into definition;
  needle:='  if p_slash_bonus is null';
  if position(needle in definition)=0 then raise exception 'unexpected slash definition'; end if;
  execute replace(definition,needle,$guard$
  if p_stage in ('스토리 13장 12 · 바람의 고개','스토리 13장 24 · 바람의 고개') and p_slash_bonus>0 then
    raise exception 'world thirteen boss has no slash payout';
  end if;
$guard$||needle);

  select pg_get_functiondef('public.award_game_result(uuid,text,integer,integer,boolean,integer,integer,integer)'::regprocedure) into definition;
  needle:='  if p_fever_bonus is null';
  if position(needle in definition)=0 then raise exception 'unexpected fever definition'; end if;
  execute replace(definition,needle,$guard$
  if p_stage like '스토리 13장 %' and p_fever_bonus>0 and (
    p_stage not in ('스토리 13장 8 · 바람의 고개','스토리 13장 20 · 바람의 고개')
    or p_cleared is distinct from true or p_total is distinct from 20
    or not exists(select 1 from public.game_characters c join public.profiles p on p.user_id=c.owner_user_id
      where c.id=p_character_id and p.user_id=auth.uid() and p.learning_level='elementary')
  ) then raise exception 'world thirteen crystal collection requires elementary bonus clear';
  end if;
$guard$||needle);
end $migration$;

-- Extend the existing weighted, atomic roulette without changing its receipt,
-- ownership, request-replay, elapsed-time or account first-clear safeguards.
do $migration$
declare definition text;needle text;
begin
  select pg_get_functiondef('public.claim_story_roulette_reward(uuid,uuid,text,integer,integer,integer,integer,integer)'::regprocedure) into definition;
  if position('world thirteen roulette requires middle learning level' in definition)=0 then
    needle:=E'  else\n    raise exception ''invalid roulette clear'';';
    definition:=replace(definition,E'\r\n',E'\n');
    if position(needle in definition)=0 then raise exception 'unexpected roulette definition'; end if;
    definition:=replace(definition,needle,$guard$
  elsif p_stage in ('스토리 13장 8 · 바람의 고개','스토리 13장 20 · 바람의 고개') then
    if not exists(select 1 from public.profiles p where p.user_id=v_owner and p.learning_level='middle') then
      raise exception 'world thirteen roulette requires middle learning level';
    end if;
    v_questions:=30;v_base_ms:=180000;
    v_stage_number:=substring(p_stage from '^스토리 13장 ([0-9]+) ')::integer;
    v_previous_stage:='스토리 13장 '||(v_stage_number-1)::text||' · 바람의 고개';
$guard$||needle);
    execute definition;
  end if;
end $migration$;

create or replace function private.story_clear_position(p_stage text)
returns table(stage_value bigint,label text)
language sql immutable set search_path='' as $function$
  with parsed as (
    select regexp_match(p_stage,'^스토리 (?:([1-9]|10|11|12|13)([ABC])?장 )?([0-9]{1,2}|LV\.1) · ') as parts
  ), stage as (
    select coalesce(parts[1]::integer,1) as world,
      coalesce(parts[2],case when parts[1]='6' then 'B' else '' end) as branch,
      case when parts[3]='LV.1' then 2 else parts[3]::integer end as number
    from parsed where parts is not null
  )
  select (world*1000+number)::bigint,concat(world,branch,'-',number)
  from stage where number between 1 and case world
    when 1 then 7 when 2 then 7 when 3 then 8 when 4 then 20
    when 5 then 20 when 6 then 20 when 7 then 30 when 8 then 30 when 9 then 30
    when 10 then 40 when 11 then 44 when 12 then 44 when 13 then 24 else 0 end
    and ((world=6 and branch in ('A','B')) or (world=7 and branch in ('A','B','C')) or (world not in (6,7) and branch=''));
$function$;
revoke all on function private.story_clear_position(text) from public,anon,authenticated;
