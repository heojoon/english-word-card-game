create or replace function public.kingdom_status()
returns jsonb language plpgsql security definer set search_path='' as $$
declare snapshot jsonb; real_targets jsonb; test_targets jsonb;
begin
  snapshot:=public.kingdom_standard_status();
  select coalesce(jsonb_agg(t.entry||jsonb_build_object('flag_id',k.flag_id) order by t.position),'[]')
    into real_targets
    from jsonb_array_elements(snapshot->'targets') with ordinality as t(entry,position)
    left join public.kingdoms k on k.id=(t.entry->>'id')::uuid;
  snapshot:=jsonb_set(snapshot,'{targets}',real_targets);

  if not exists(select 1 from public.profiles where user_id=auth.uid() and role='admin') then return snapshot; end if;
  select coalesce(jsonb_agg(jsonb_build_object('id',k.id,'name',k.name,'team',(
      select jsonb_agg(jsonb_build_object('name',m->'name','class',m->'class')) from jsonb_array_elements(k.team) m),
      'power',k.power,'flag_id',k.flag_id) order by k.name,k.id),'[]') into test_targets
    from public.kingdoms k where k.owner_user_id<>auth.uid();
  return snapshot||jsonb_build_object('is_admin',true,'test_targets',test_targets);
end $$;
