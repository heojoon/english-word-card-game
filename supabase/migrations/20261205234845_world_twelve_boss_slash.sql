-- Preserve common Warrior consecutive-slash rewards in World 12 boss victories.
-- Add a required sixth argument without breaking the original five-argument API.
do $migration$
declare definition text;needle text;
begin
  select pg_get_functiondef('public.claim_story_world_twelve_boss_reward(uuid,text,integer,integer,integer)'::regprocedure) into definition;
  needle:='p_boss_hp integer)';
  if position(needle in definition)=0 then raise exception 'unexpected boss signature'; end if;
  definition:=replace(definition,needle,'p_boss_hp integer, p_slash_bonus integer)');
  needle:='  perform private.validate_world_twelve_score(p_character_id,p_stage,p_correct,greatest(1,p_correct),true,p_duration_ms,true);';
  if position(needle in definition)=0 then raise exception 'unexpected boss validator'; end if;
  definition:=replace(definition,needle,needle||E'\n'||$guard$
  if p_slash_bonus is null or p_slash_bonus<0
    or (p_slash_bonus>0 and v_class is distinct from 'warrior')
    or p_slash_bonus::numeric>p_correct::numeric*(p_correct+1) then
    raise exception 'invalid world twelve boss slash bonus';
  end if;
$guard$);
  needle:='v_question+v_combo+v_clear+v_extra end;';
  if position(needle in definition)=0 then raise exception 'unexpected boss reward'; end if;
  definition:=replace(definition,needle,'v_question+v_combo+v_clear+v_extra+p_slash_bonus end;');
  needle:='  if not v_replay then';
  if position(needle in definition)=0 then raise exception 'unexpected boss ledger'; end if;
  definition:=replace(definition,needle,needle||E'\n'||$ledger$
    if p_slash_bonus>0 then
      insert into public.coin_ledger(character_id,amount,reason,stage,game_score_id)
        values(p_character_id,p_slash_bonus,'warrior_consecutive_slash',p_stage,v_score);
    end if;
$ledger$);
  execute definition;
end $migration$;
revoke all on function public.claim_story_world_twelve_boss_reward(uuid,text,integer,integer,integer,integer) from public,anon;
grant execute on function public.claim_story_world_twelve_boss_reward(uuid,text,integer,integer,integer,integer) to authenticated;

-- No default on the sixth argument: PostgREST resolves old and new calls exactly.
create or replace function public.claim_story_world_twelve_boss_reward(
  p_character_id uuid,p_stage text,p_correct integer,p_duration_ms integer,p_boss_hp integer
)
returns table(game_score_id bigint,coins_earned integer,balance integer,personal_best boolean,stage_record boolean)
language sql security invoker set search_path='' as $function$
  select * from public.claim_story_world_twelve_boss_reward(
    p_character_id,p_stage,p_correct,p_duration_ms,p_boss_hp,0
  );
$function$;
revoke all on function public.claim_story_world_twelve_boss_reward(uuid,text,integer,integer,integer) from public,anon;
grant execute on function public.claim_story_world_twelve_boss_reward(uuid,text,integer,integer,integer) to authenticated;
