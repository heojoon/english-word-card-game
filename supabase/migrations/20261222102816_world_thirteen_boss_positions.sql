-- Move Wind Pass encounters without rewriting shared progression or reward history.
do $migration$
declare
  definition text;
  updated text;
  routine record;
begin
  for routine in
    select p.oid from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where (n.nspname='private' and p.proname='validate_world_thirteen_score')
       or (n.nspname='public' and p.proname in ('claim_world_thirteen_boss_result','award_game_result'))
  loop
    definition:=pg_get_functiondef(routine.oid);
    updated:=replace(replace(definition,
      '스토리 13장 12 · 바람의 고개','스토리 13장 22 · 바람의 고개'),
      '스토리 13장 24 · 바람의 고개','스토리 13장 44 · 바람의 고개');
    if definition like '%v_number in (12,24)%' then
      updated:=replace(replace(updated,'v_number in (12,24)','v_number in (22,44)'),
        'v_number=12','v_number=22');
    end if;
    if updated<>definition then execute updated; end if;
  end loop;

  select pg_get_functiondef('private.validate_world_thirteen_score(uuid,text,integer,integer,boolean,integer,boolean)'::regprocedure) into definition;
  if position('v_number in (22,44)' in definition)=0
    or position('v_number=22' in definition)=0 then
    raise exception 'World 13 boss validation did not move to 22 and 44';
  end if;
  select pg_get_functiondef('public.claim_world_thirteen_boss_result(uuid,text,integer,integer,integer,integer,text)'::regprocedure) into definition;
  if position('스토리 13장 22 · 바람의 고개' in definition)=0
    or position('스토리 13장 44 · 바람의 고개' in definition)=0
    or position('스토리 13장 12 · 바람의 고개' in definition)>0
    or position('스토리 13장 24 · 바람의 고개' in definition)>0 then
    raise exception 'World 13 boss rewards did not move to 22 and 44';
  end if;
end $migration$;
