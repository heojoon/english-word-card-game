-- Spend against the same production clock for invasions, recovery, and exchange.
create function public.kingdom_spend_ore(p_id uuid, p_at timestamptz, p_cost bigint)
returns boolean language plpgsql set search_path='' as $$
declare
  k public.kingdoms;
  ticks bigint;
begin
  select * into strict k from public.kingdoms where id=p_id for update;
  -- A collector may already have credited ticks after an invasion's deadline.
  ticks:=floor(extract(epoch from(p_at-k.ore_accrued_at))/10)::bigint;
  if k.ore_balance+ticks<p_cost then return false; end if;
  update public.kingdoms set ore_balance=k.ore_balance+greatest(0,ticks)-p_cost,
    ore_accrued_at=k.ore_accrued_at+greatest(0,ticks)*interval '10 seconds' where id=k.id;
  return true;
end $$;

create or replace function public.kingdom_spend_invasion_ore(p_id uuid, p_at timestamptz)
returns boolean language sql set search_path='' as $$
  select public.kingdom_spend_ore(p_id,p_at,1000);
$$;

create function public.kingdom_auto_recover(p_id uuid, p_at timestamptz, p_entry jsonb, p_result jsonb)
returns jsonb language plpgsql set search_path='' as $$
declare
  team jsonb:='[]';
  recovered integer:=0;
  entry jsonb;
  member jsonb;
begin
  for member in select value-'frozen' from jsonb_array_elements(p_result) with ordinality order by ordinality loop
    select value into entry from jsonb_array_elements(p_entry) where value->>'id'=member->>'id';
    if (member->>'hp')::integer<(entry->>'hp')::integer or (member->>'mp')::integer<(entry->>'mp')::integer then
      if public.kingdom_spend_ore(p_id,p_at,1000) then
        member:=member||jsonb_build_object('hp',member->'hp_max','mp',member->'mp_max');
        recovered:=recovered+1;
      end if;
    end if;
    team:=team||jsonb_build_array(member);
  end loop;
  return jsonb_build_object('team',team,'count',recovered);
end $$;

create or replace function public.kingdom_auto_settle(p_id uuid)
returns void language plpgsql set search_path='' as $$
declare
  b public.kingdom_battles;
  won boolean;
  attacker_kingdom uuid;
  result_attacker jsonb;
  attacker_recovery jsonb;
  defender_recovery jsonb;
  member jsonb;
  reward_score integer:=0;
  reward integer:=0;
begin
  select * into b from public.kingdom_battles where id=p_id for update;
  if not found or b.state<>'active' or b.auto_result is null or b.expires_at>clock_timestamp() then return; end if;
  won:=(b.auto_result->>'won')::boolean;
  result_attacker:=b.auto_result->'attacker';
  if won then
    select round(80*avg((m->>'hp')::numeric/greatest(1,(m->>'hp_max')::numeric))
      +20*least(1,(30000-(b.auto_result->>'duration_ms')::integer)/27000.0))::integer
      into reward_score from jsonb_array_elements(result_attacker) m;
    reward:=least(b.reserved,10+floor(290*reward_score::numeric/100)::integer);
  else
    select jsonb_agg(m||jsonb_build_object('hp',greatest(1,(m->>'hp')::integer/2),
      'mp',(m->>'mp')::integer/2) order by ordinality)
      into result_attacker from jsonb_array_elements(b.entry_team) with ordinality as t(m,ordinality);
  end if;
  select id into strict attacker_kingdom from public.kingdoms where owner_user_id=b.attacker_id;
  attacker_recovery:=public.kingdom_auto_recover(attacker_kingdom,b.expires_at,b.entry_team,result_attacker);
  defender_recovery:=public.kingdom_auto_recover(b.defender_kingdom_id,b.expires_at,b.defender,b.auto_result->'defender');
  update public.kingdom_battles set state=case when won then 'won' else 'lost' end,
    attacker=attacker_recovery->'team', defender=defender_recovery->'team',
    score=reward_score, loot=reward, settled_at=clock_timestamp(), auto_result=auto_result||jsonb_build_object(
      'attacker_recovery_count',attacker_recovery->'count', 'defender_recovery_count',defender_recovery->'count',
      'defender_recovered',(defender_recovery->>'count')::integer>0) where id=b.id;
  perform 1 from public.profiles where user_id in (b.attacker_id,b.defender_id) order by user_id for update;
  update public.profiles set crystal_balance=crystal_balance+b.reserved-reward where user_id=b.defender_id;
  if reward>0 then
    update public.profiles set crystal_balance=crystal_balance+reward where user_id=b.attacker_id;
    update public.kingdoms set shield_until=greatest(shield_until,b.expires_at+interval '3 hours')
      where id=b.defender_kingdom_id;
  end if;
  for member in select value from jsonb_array_elements((attacker_recovery->'team')||(defender_recovery->'team')) loop
    insert into public.story_character_vitals(character_id,hp,mp)
      values((member->>'id')::uuid,(member->>'hp')::integer,(member->>'mp')::integer)
      on conflict(character_id) do update set hp=excluded.hp,mp=excluded.mp;
  end loop;
end $$;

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
    'attacker_recovery_count',b.auto_result->'attacker_recovery_count',
    'defender_recovery_count',b.auto_result->'defender_recovery_count',
    'defender_recovered',b.auto_result->'defender_recovered');
end $$;

create function public.kingdom_recover_team()
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  owner_id uuid:=auth.uid();
  k public.kingdoms;
  team jsonb;
  member jsonb;
begin
  if owner_id is null then raise exception '로그인이 필요해요.'; end if;
  perform public.kingdom_expire();
  select * into k from public.kingdoms where owner_user_id=owner_id;
  if not found then raise exception '먼저 왕국을 세워 주세요.'; end if;
  if exists(select 1 from public.kingdom_battles where state='active' and (attacker_id=owner_id or defender_id=owner_id))
    then raise exception '전투가 끝난 뒤 회복할 수 있어요.'; end if;
  perform 1 from public.game_characters where id=any(k.character_ids) and owner_user_id=owner_id order by id for no key update;
  perform 1 from public.story_character_vitals where character_id=any(k.character_ids) order by character_id for update;
  select coalesce(jsonb_agg(public.kingdom_character(c.id,false) order by s.ordinality),'[]') into team
    from unnest(k.character_ids) with ordinality s(id,ordinality)
    join public.game_characters c on c.id=s.id and c.owner_user_id=owner_id;
  if not exists(select 1 from jsonb_array_elements(team) m where
      (m->>'hp')::integer<(m->>'hp_max')::integer or (m->>'mp')::integer<(m->>'mp_max')::integer)
    then return jsonb_build_object('ore',public.kingdom_collect_ore(),'roster',team,'recovered',false); end if;
  if not public.kingdom_spend_ore(k.id,clock_timestamp(),3000)
    then raise exception '전체 회복에는 광석 3,000개가 필요해요.'; end if;
  for member in select value from jsonb_array_elements(team) loop
    insert into public.story_character_vitals(character_id,hp,mp)
      values((member->>'id')::uuid,(member->>'hp_max')::integer,(member->>'mp_max')::integer)
      on conflict(character_id) do update set hp=excluded.hp,mp=excluded.mp;
  end loop;
  select jsonb_agg(m||jsonb_build_object('hp',m->'hp_max','mp',m->'mp_max') order by ordinality) into team
    from jsonb_array_elements(team) with ordinality t(m,ordinality);
  return jsonb_build_object('ore',public.kingdom_collect_ore(),'roster',team,'recovered',true);
end $$;

create function public.kingdom_exchange_ore()
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  owner_id uuid:=auth.uid();
  kingdom_id uuid;
  balance integer;
begin
  if owner_id is null then raise exception '로그인이 필요해요.'; end if;
  perform public.kingdom_expire();
  select id into kingdom_id from public.kingdoms where owner_user_id=owner_id;
  if not found then raise exception '먼저 왕국을 세워 주세요.'; end if;
  if not public.kingdom_spend_ore(kingdom_id,clock_timestamp(),10000)
    then raise exception '교환에는 광석 10,000개가 필요해요.'; end if;
  update public.profiles set crystal_balance=crystal_balance+200 where user_id=owner_id
    returning crystal_balance into strict balance;
  return jsonb_build_object('ore',public.kingdom_collect_ore(),'balance',balance);
end $$;

revoke all on function public.kingdom_spend_ore(uuid,timestamptz,bigint),
  public.kingdom_auto_recover(uuid,timestamptz,jsonb,jsonb),public.kingdom_recover_team(),
  public.kingdom_exchange_ore() from public,anon,authenticated;
grant execute on function public.kingdom_recover_team(),public.kingdom_exchange_ore() to authenticated;
