-- Include public team labels in the existing participant-owned battle response.
create or replace function public.kingdom_view(p_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  b public.kingdom_battles;
  snapshot jsonb;
  balance integer;
  attacker_name text;
  attacker_flag_id integer;
  defender_flag_id integer;
begin
  select * into b from public.kingdom_battles where id=p_id;
  if b.attacker_id is distinct from auth.uid() then raise exception '이 전투에 접근할 수 없어요.'; end if;
  select crystal_balance into balance from public.profiles where user_id=b.attacker_id;
  select name,flag_id into attacker_name,attacker_flag_id from public.kingdoms where owner_user_id=b.attacker_id;
  select flag_id into defender_flag_id from public.kingdoms where id=b.defender_kingdom_id;
  snapshot:=jsonb_build_object('id',b.id,'state',b.state,'turn',b.turn,'attacker',b.attacker,
    'defender',b.defender,'attacker_name',attacker_name,'defender_name',b.defender_name,
    'attacker_flag_id',attacker_flag_id,'defender_flag_id',defender_flag_id,'correct',b.correct,'answered',b.answered,
    'question',case when b.state='active' and b.auto_result is null then b.question-'answer' else null end,
    'server_now',clock_timestamp(),'charged',b.charged,'expires_at',b.expires_at,'loot',b.loot,'score',b.score,'balance',balance);
  if b.auto_result is null then return snapshot; end if;
  return snapshot||jsonb_build_object('mode','real','started_at',b.created_at,
    'events',b.auto_result->'events','plaza_id',b.auto_result->'plaza_id',
    'defender_recovered',b.auto_result->'defender_recovered');
end $$;

-- A test battle does not have a stored row. Enrich its response after the existing authorization checks.
alter function public.kingdom_start_mode(uuid,text) rename to kingdom_start_mode_internal;
create function public.kingdom_start_mode(p_target_id uuid,p_mode text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  snapshot jsonb;
  team_labels jsonb;
begin
  snapshot:=public.kingdom_start_mode_internal(p_target_id,p_mode);
  if snapshot->>'mode'='test' then
    select jsonb_build_object('attacker_name',a.name,'attacker_flag_id',a.flag_id,'defender_flag_id',d.flag_id)
      into team_labels
      from public.kingdoms a cross join public.kingdoms d
      where a.owner_user_id=auth.uid() and d.id=p_target_id;
    return snapshot||coalesce(team_labels,'{}'::jsonb);
  end if;
  return snapshot;
end $$;

revoke all on function public.kingdom_start_mode_internal(uuid,text),public.kingdom_start_mode(uuid,text)
  from public,anon,authenticated;
grant execute on function public.kingdom_start_mode(uuid,text) to authenticated;
