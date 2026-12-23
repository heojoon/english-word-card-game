alter table public.kingdoms
  add column flag_id integer not null default (1 + floor(random() * 30)::integer)
    check (flag_id between 1 and 30);

-- Keep the existing two-argument RPC for earlier clients and reuse its team checks.
create function public.kingdom_save(p_name text, p_character_ids uuid[], p_flag_id integer)
returns uuid language plpgsql security definer set search_path='' as $$
declare v_id uuid;
begin
  if p_flag_id is not null and p_flag_id not between 1 and 30 then
    raise exception '왕국 깃발을 다시 선택해 주세요.';
  end if;
  v_id := public.kingdom_save(p_name,p_character_ids);
  update public.kingdoms
    set flag_id = coalesce(p_flag_id, 1 + floor(random() * 30)::integer)
    where id = v_id and owner_user_id = auth.uid();
  return v_id;
end $$;

revoke execute on function public.kingdom_save(text,uuid[],integer) from public,anon,authenticated;
grant execute on function public.kingdom_save(text,uuid[],integer) to authenticated;
