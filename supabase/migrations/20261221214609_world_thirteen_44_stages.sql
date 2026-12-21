-- Keep existing scores and boss receipts while admitting the extension stages.
do $migration$
declare
  definition text;
  signature regprocedure;
  previous text;
begin
  signature:='private.validate_world_thirteen_score(uuid,text,integer,integer,boolean,integer,boolean)'::regprocedure;
  select pg_get_functiondef(signature) into definition;
  previous:='([1-9]|1[0-9]|2[0-4]) · 바람의 고개$';
  if position(previous in definition)=0 then
    raise exception 'Unexpected World 13 score stage range';
  end if;
  execute replace(definition,previous,'([1-9]|[1-3][0-9]|4[0-4]) · 바람의 고개$');

  signature:='private.story_clear_position(text)'::regprocedure;
  select pg_get_functiondef(signature) into definition;
  previous:='when 13 then 24';
  if position(previous in definition)=0 then
    raise exception 'Unexpected World 13 ranking stage range';
  end if;
  execute replace(definition,previous,'when 13 then 44');
  if (select label from private.story_clear_position('스토리 13장 24 · 바람의 고개')) is distinct from '13-24'
    or (select label from private.story_clear_position('스토리 13장 44 · 바람의 고개')) is distinct from '13-44'
    or exists(select 1 from private.story_clear_position('스토리 13장 45 · 바람의 고개')) then
    raise exception 'World 13 ranking range did not update';
  end if;
end $migration$;
