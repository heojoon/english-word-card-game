alter table public.kingdom_battles
  add column attacker_name text,
  add column attacker_flag_id integer,
  add column defender_flag_id integer;

create function public.kingdom_snapshot_battle_identity()
returns trigger language plpgsql set search_path='' as $$
begin
  select name,flag_id into new.attacker_name,new.attacker_flag_id
    from public.kingdoms where owner_user_id=new.attacker_id;
  select flag_id into new.defender_flag_id
    from public.kingdoms where id=new.defender_kingdom_id;
  return new;
end $$;

create trigger kingdom_snapshot_battle_identity before insert on public.kingdom_battles
  for each row execute function public.kingdom_snapshot_battle_identity();

create function public.kingdom_journal_roster(p_team jsonb)
returns jsonb language sql immutable set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'name',member->'name','class',member->'class',
    'avatar_variant',member->'avatar_variant','level',member->'level'
  ) order by slot),'[]'::jsonb)
    from jsonb_array_elements(p_team) with ordinality as t(member,slot);
$$;

create or replace function public.kingdom_standard_status()
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_owner uuid:=auth.uid(); k public.kingdoms; v_roster jsonb; v_targets jsonb; v_history jsonb;
  v_ore jsonb; v_balance integer; v_count integer; v_active uuid; v_day date:=(now() at time zone 'Asia/Seoul')::date;
begin
  if v_owner is null then raise exception '로그인이 필요해요.'; end if;
  perform public.kingdom_expire();
  v_ore:=public.kingdom_collect_ore();
  select * into k from public.kingdoms where owner_user_id=v_owner;
  select crystal_balance into v_balance from public.profiles where user_id=v_owner;
  select coalesce(jsonb_agg(public.kingdom_character(id,false) order by created_at),'[]') into v_roster
    from public.game_characters where owner_user_id=v_owner;
  select count(*) into v_count from public.kingdom_battles where attacker_id=v_owner and attack_day=v_day;
  select id into v_active from public.kingdom_battles where attacker_id=v_owner and state='active';
  select coalesce(jsonb_agg(to_jsonb(t)),'[]') into v_targets from (
    select z.id,z.name,z.team,z.power,least(300,p.crystal_balance,600-coalesce((
      select sum(b.loot) from public.kingdom_battles b where b.defender_id=z.owner_user_id and b.attack_day=v_day),0))::integer as available
    from public.kingdoms z join public.profiles p on p.user_id=z.owner_user_id
    where z.owner_user_id<>v_owner and (z.shield_until is null or z.shield_until<=clock_timestamp())
      and p.crystal_balance>=10 and not exists(select 1 from public.kingdom_battles b
        where (b.defender_id=z.owner_user_id and b.state='active')
          or (b.attacker_id=v_owner and b.defender_id=z.owner_user_id and b.attack_day=v_day))
      and coalesce((select sum(b.loot) from public.kingdom_battles b where b.defender_id=z.owner_user_id and b.attack_day=v_day),0)<=590
    order by abs(z.power-coalesce(k.power,z.power)),z.id limit 10
  ) t;
  select coalesce(jsonb_agg(to_jsonb(h) order by h.created_at desc,h.id desc),'[]') into v_history from (
    select b.id,b.attacker_id=v_owner as attacking,
      case when b.attacker_id=v_owner then b.defender_name else names.attacker_name end as opponent,
      names.attacker_name,b.defender_name,
      coalesce(b.attacker_flag_id,a.flag_id) as attacker_flag_id,
      coalesce(b.defender_flag_id,d.flag_id) as defender_flag_id,
      public.kingdom_journal_roster(b.entry_team) as attacker,
      public.kingdom_journal_roster(b.defender) as defender,
      b.state,b.loot,b.created_at,
      coalesce((b.auto_result->>'duration_ms')::integer,
        case when b.settled_at is not null then
          greatest(0,extract(epoch from (least(b.settled_at,b.expires_at)-b.created_at))*1000)::integer
        end) as duration_ms
    from public.kingdom_battles b
    left join public.kingdoms a on a.owner_user_id=b.attacker_id
    left join public.kingdoms d on d.id=b.defender_kingdom_id
    cross join lateral (
      select coalesce(b.attacker_name,a.name,'모험가의 왕국') as attacker_name
    ) names
    where (b.attacker_id=v_owner or b.defender_id=v_owner) and b.state<>'active'
    order by b.created_at desc,b.id desc limit 20
  ) h;
  return jsonb_build_object('kingdom',case when k.id is null then null else to_jsonb(k) end,
    'roster',v_roster,'targets',v_targets,'history',v_history,'remaining',greatest(0,3-v_count),
    'ore',v_ore,'balance',v_balance,'battle',case when v_active is null then null else public.kingdom_view(v_active) end);
end $$;

revoke all on function public.kingdom_snapshot_battle_identity(),public.kingdom_journal_roster(jsonb),
  public.kingdom_standard_status() from public,anon,authenticated;
