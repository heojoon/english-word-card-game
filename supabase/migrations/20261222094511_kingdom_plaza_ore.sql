-- Kingdom ore is separate from spendable crystals. Exchanges remain unavailable.
alter table public.kingdoms
  add column ore_balance bigint not null default 0 check (ore_balance>=0),
  add column ore_accrued_at timestamptz;
-- Existing kingdoms start production at their actual founding time.
update public.kingdoms set ore_accrued_at=created_at;
alter table public.kingdoms alter column ore_accrued_at set default now(),
  alter column ore_accrued_at set not null;

create function public.kingdom_collect_ore()
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  v_owner uuid:=auth.uid();
  k public.kingdoms;
  v_now timestamptz;
  v_ticks bigint;
begin
  if v_owner is null then raise exception '로그인이 필요해요.'; end if;
  select * into k from public.kingdoms where owner_user_id=v_owner for update;
  v_now:=clock_timestamp();
  if not found then
    return jsonb_build_object('established',false,'balance','0','server_now',v_now,'interval_seconds',10);
  end if;
  v_ticks:=greatest(0,floor(extract(epoch from(v_now-k.ore_accrued_at))/10))::bigint;
  if v_ticks>0 then
    update public.kingdoms set ore_balance=ore_balance+v_ticks,
      ore_accrued_at=ore_accrued_at+v_ticks*interval '10 seconds'
      where id=k.id returning * into k;
  end if;
  return jsonb_build_object('established',true,'balance',k.ore_balance::text,
    'accrued_at',k.ore_accrued_at,'next_at',k.ore_accrued_at+interval '10 seconds',
    'server_now',v_now,'interval_seconds',10);
end $$;
revoke all on function public.kingdom_collect_ore() from public,anon,authenticated;
grant execute on function public.kingdom_collect_ore() to authenticated;

create or replace function public.kingdom_status()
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
  select coalesce(jsonb_agg(to_jsonb(h)),'[]') into v_history from (
    select b.attacker_id=v_owner as attacking,
      case when b.attacker_id=v_owner then b.defender_name else coalesce(a.name,'모험가의 왕국') end as opponent,
      b.state,b.loot,b.created_at
    from public.kingdom_battles b left join public.kingdoms a on a.owner_user_id=b.attacker_id
    where (b.attacker_id=v_owner or b.defender_id=v_owner) and b.state<>'active'
    order by b.created_at desc limit 20
  ) h;
  return jsonb_build_object('kingdom',case when k.id is null then null else to_jsonb(k) end,
    'roster',v_roster,'targets',v_targets,'history',v_history,'remaining',greatest(0,3-v_count),
    'ore',v_ore,'balance',v_balance,'battle',case when v_active is null then null else public.kingdom_view(v_active) end);
end $$;
