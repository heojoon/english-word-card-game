-- Extend shared World 12 records to 44 stages; bosses move to 22 and 44.
-- Keep existing scores, bonus stages 8/20, ownership and atomic wallet rules.
do $migration$
declare definition text;signature text;
begin
  signature:='private.validate_world_twelve_score(uuid,text,integer,integer,boolean,integer,boolean)';
  select pg_get_functiondef(signature::regprocedure) into definition;
  if position('([1-9]|1[0-9]|2[0-4])' in definition)=0
    or position('v_number in (12,24)' in definition)=0 then
    raise exception 'unexpected World 12 validator';
  end if;
  definition:=replace(definition,'([1-9]|1[0-9]|2[0-4])','([1-9]|[1-3][0-9]|4[0-4])');
  definition:=replace(definition,'v_number in (12,24)','v_number in (22,44)');
  definition:=replace(definition,'v_number=12 then','v_number=22 then');
  execute definition;

  signature:='public.claim_story_world_twelve_boss_reward(uuid,text,integer,integer,integer,integer)';
  select pg_get_functiondef(signature::regprocedure) into definition;
  if position('스토리 12장 12 · 흰재 분지의 여섯 받침' in definition)=0
    or position('스토리 12장 24 · 흰재 분지의 여섯 받침' in definition)=0 then
    raise exception 'unexpected World 12 boss claim';
  end if;
  definition:=replace(definition,'스토리 12장 12 · 흰재 분지의 여섯 받침','스토리 12장 22 · 흰재 분지의 여섯 받침');
  definition:=replace(definition,'스토리 12장 24 · 흰재 분지의 여섯 받침','스토리 12장 44 · 흰재 분지의 여섯 받침');
  -- A previously paid boss must not pay its extra reward again after moving.
  -- Do not rename historical scores or copy clears to a different stage.
  if position('into v_replay;' in definition)=0 then raise exception 'unexpected replay guard'; end if;
  definition:=replace(definition,'into v_replay;',$guard$
    or exists(select 1 from public.coin_ledger l join public.game_characters c on c.id=l.character_id
      where c.owner_user_id=v_owner and l.reason='world_twelve_boss_reward'
        and l.stage=case when p_stage='스토리 12장 22 · 흰재 분지의 여섯 받침'
          then '스토리 12장 12 · 흰재 분지의 여섯 받침'
          else '스토리 12장 24 · 흰재 분지의 여섯 받침' end)
    into v_replay;
$guard$);
  execute definition;

  signature:='public.award_game_result(uuid,text,integer,integer,boolean,integer,integer)';
  select pg_get_functiondef(signature::regprocedure) into definition;
  if position('world twelve boss has no slash payout' in definition)=0 then raise exception 'unexpected slash guard'; end if;
  definition:=replace(definition,'스토리 12장 12 · 흰재 분지의 여섯 받침','스토리 12장 22 · 흰재 분지의 여섯 받침');
  definition:=replace(definition,'스토리 12장 24 · 흰재 분지의 여섯 받침','스토리 12장 44 · 흰재 분지의 여섯 받침');
  execute definition;

  signature:='private.story_clear_position(text)';
  select pg_get_functiondef(signature::regprocedure) into definition;
  if position('when 12 then 24' in definition)=0 then raise exception 'unexpected World 12 ranking'; end if;
  execute replace(definition,'when 12 then 24','when 12 then 44');
end $migration$;

-- Read-only regression assertions; no user records or wallet mutations.
do $verify$
begin
  if (select stage_value from private.story_clear_position('스토리 12장 44 · 흰재 분지의 여섯 받침')) is distinct from 12044::bigint
    or exists(select 1 from private.story_clear_position('스토리 12장 45 · 흰재 분지의 여섯 받침')) then
    raise exception 'World 12 ranking range regression';
  end if;
end $verify$;
