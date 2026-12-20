-- Older clients entered fever on every World 12 ordinary stage. Ignore that
-- retired bonus instead of rolling back the valid clear, wallet and chests.
-- The base RPC still enforces ownership, progression, score bounds and replay.
do $migration$
declare definition text;old_guard text;new_guard text;
begin
  select replace(pg_get_functiondef('public.award_game_result(uuid,text,integer,integer,boolean,integer,integer,integer)'::regprocedure),E'\r\n',E'\n') into definition;
  old_guard:=$old$
    if p_stage not in ('스토리 12장 8 · 흰재 분지의 여섯 받침','스토리 12장 20 · 흰재 분지의 여섯 받침')
      or p_cleared is distinct from true or p_total is distinct from 20
$old$;
  new_guard:=$new$
    if p_stage not in ('스토리 12장 8 · 흰재 분지의 여섯 받침','스토리 12장 20 · 흰재 분지의 여섯 받침') then
      p_fever_bonus:=0;
    elsif p_cleared is distinct from true or p_total is distinct from 20
$new$;
  if position(old_guard in definition)=0 then raise exception 'unexpected World 12 collection guard'; end if;
  execute replace(definition,old_guard,new_guard);
end $migration$;
