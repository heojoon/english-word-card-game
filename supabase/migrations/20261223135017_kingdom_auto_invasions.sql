alter table public.kingdom_battles add column auto_result jsonb;
alter table public.kingdoms add column plaza_id integer not null default (1+floor(random()*4)::integer)
  check (plaza_id between 1 and 4);

-- The replay is computed once on the server. Each emitted event uses one 1.1s slot.
create function public.kingdom_auto_simulate(p_attacker jsonb, p_defender jsonb)
returns jsonb language plpgsql volatile set search_path='' as $$
declare
  teams jsonb[]:=array[p_attacker,p_defender]; events jsonb:='[]';
  side integer; other integer; slot integer; target integer;
  actor jsonb; victim jsonb; skill text; damage integer; healing integer;
  duration_ms integer:=30000; won boolean:=false; tick integer:=0;
begin
  for beat in 0..161 loop
    side:=beat%2+1; other:=3-side; slot:=(beat/2)%3;
    actor:=teams[side]->slot;
    continue when coalesce((actor->>'hp')::integer,0)<=0;
    select (ordinality-1)::integer into target from jsonb_array_elements(teams[other]) with ordinality
      where (value->>'hp')::integer>0 order by ordinality limit 1;
    if not found then won:=side=1; duration_ms:=greatest(1100,tick*1100); exit; end if;
    skill:='attack'; damage:=greatest(1,(actor->>'damage')::integer); healing:=0;
    victim:=teams[other]->target;
    if actor->>'frozen'='true' then
      skill:='frozen'; damage:=0; actor:=actor-'frozen';
    elsif (actor->>'mp')::integer>0 and random()<0.45 then
      skill:=case actor->>'class' when 'warrior' then 'slash' when 'mage' then 'ice'
        when 'pugilist' then 'fist' when 'ranger' then 'fire' when 'sniper' then 'snipe'
        when 'bard' then 'aria' else 'attack' end;
      if skill='aria' then
        select (ordinality-1)::integer into target from jsonb_array_elements(teams[side]) with ordinality
          where (value->>'hp')::integer between 1 and (value->>'hp_max')::integer-1
          order by (value->>'hp')::numeric / (value->>'hp_max')::numeric, ordinality limit 1;
        if found then
          other:=side; victim:=teams[side]->target; damage:=0;
          healing:=least(2,(victim->>'hp_max')::integer-(victim->>'hp')::integer);
        else
          skill:='attack';
          select (ordinality-1)::integer into target from jsonb_array_elements(teams[other]) with ordinality
            where (value->>'hp')::integer>0 order by ordinality limit 1;
        end if;
      elsif skill='ice' then
        victim:=victim||'{"frozen":true}'::jsonb;
      elsif skill in ('slash','snipe') then damage:=damage*2;
      elsif skill in ('fist','fire') then damage:=damage+2;
      end if;
      if skill<>'attack' then actor:=actor||jsonb_build_object('mp',(actor->>'mp')::integer-1); end if;
    end if;
    teams[side]:=jsonb_set(teams[side],array[slot::text],actor);
    if other=side and target=slot then victim:=actor; end if;
    damage:=least(damage,(victim->>'hp')::integer);
    victim:=victim||jsonb_build_object('hp',greatest(0,(victim->>'hp')::integer-damage+healing));
    teams[other]:=jsonb_set(teams[other],array[target::text],victim);
    events:=events||jsonb_build_array(jsonb_build_object(
      'at',tick*1100,'side',side,'slot',slot,'target_side',other,'target',target,
      'skill',skill,'damage',damage,'healing',healing,'mp',actor->'mp','hp',victim->'hp'));
    tick:=tick+1;
    if not exists(select 1 from jsonb_array_elements(teams[other]) m where (m->>'hp')::integer>0) then
      won:=other=2; duration_ms:=tick*1100; exit;
    end if;
    exit when tick=27;
  end loop;
  return jsonb_build_object('events',events,'won',won,'duration_ms',duration_ms,
    'attacker',teams[1],'defender',teams[2]);
end $$;

-- Both ore charging paths use the same ten-second production boundary.
create function public.kingdom_spend_invasion_ore(p_id uuid, p_at timestamptz)
returns boolean language plpgsql set search_path='' as $$
declare
  k public.kingdoms;
  ticks bigint;
begin
  select * into strict k from public.kingdoms where id=p_id for update;
  -- If a collector already ran after the battle's deadline, exclude those later ticks from eligibility.
  ticks:=floor(extract(epoch from(p_at-k.ore_accrued_at))/10)::bigint;
  if k.ore_balance+ticks<1000 then return false; end if;
  update public.kingdoms set ore_balance=k.ore_balance+greatest(0,ticks)-1000,
    ore_accrued_at=k.ore_accrued_at+greatest(0,ticks)*interval '10 seconds' where id=k.id;
  return true;
end $$;

create function public.kingdom_auto_settle(p_id uuid)
returns void language plpgsql set search_path='' as $$
declare
  b public.kingdom_battles; won boolean; recovered boolean:=false;
  result_attacker jsonb; result_defender jsonb; member jsonb;
  reward_score integer:=0; reward integer:=0;
begin
  select * into b from public.kingdom_battles where id=p_id for update;
  if not found or b.state<>'active' or b.auto_result is null or b.expires_at>clock_timestamp() then return; end if;
  won:=(b.auto_result->>'won')::boolean;
  result_defender:=b.auto_result->'defender';
  if exists(select 1 from jsonb_array_elements(result_defender) m
      where (m->>'hp')::integer<(m->>'hp_max')::integer or (m->>'mp')::integer<(m->>'mp_max')::integer) then
    recovered:=public.kingdom_spend_invasion_ore(b.defender_kingdom_id,b.expires_at);
  end if;
  if recovered then
    select jsonb_agg((m-'frozen')||jsonb_build_object('hp',m->'hp_max','mp',m->'mp_max') order by ordinality)
      into result_defender from jsonb_array_elements(result_defender) with ordinality as t(m,ordinality);
  end if;
  if won then
    select round(80*avg((m->>'hp')::numeric/greatest(1,(m->>'hp_max')::numeric))
      +20*least(1,(30000-(b.auto_result->>'duration_ms')::integer)/27000.0))::integer
      into reward_score from jsonb_array_elements(b.auto_result->'attacker') m;
    reward:=least(b.reserved,10+floor(290*reward_score::numeric/100)::integer);
  end if;
  select jsonb_agg(m||jsonb_build_object(
    'hp',case when won then (m->>'hp_max')::integer else greatest(1,(m->>'hp')::integer/2) end,
    'mp',case when won then (m->>'mp_max')::integer else (m->>'mp')::integer/2 end) order by ordinality)
    into result_attacker from jsonb_array_elements(b.entry_team) with ordinality as t(m,ordinality);
  update public.kingdom_battles set state=case when won then 'won' else 'lost' end,
    attacker=result_attacker, defender=result_defender, score=reward_score, loot=reward, settled_at=clock_timestamp(),
    auto_result=auto_result||jsonb_build_object('defender_recovered',recovered) where id=b.id;
  perform 1 from public.profiles where user_id in (b.attacker_id,b.defender_id) order by user_id for update;
  update public.profiles set crystal_balance=crystal_balance+b.reserved-reward where user_id=b.defender_id;
  if reward>0 then
    update public.profiles set crystal_balance=crystal_balance+reward where user_id=b.attacker_id;
    update public.kingdoms set shield_until=greatest(shield_until,b.expires_at+interval '3 hours')
      where id=b.defender_kingdom_id;
  end if;
  for member in select value from jsonb_array_elements(result_attacker||result_defender) loop
    insert into public.story_character_vitals(character_id,hp,mp)
      values((member->>'id')::uuid,(member->>'hp')::integer,(member->>'mp')::integer)
      on conflict(character_id) do update set hp=excluded.hp,mp=excluded.mp;
  end loop;
end $$;

create or replace function public.kingdom_expire()
returns void language plpgsql security definer set search_path='' as $$
declare entry record;
begin
  perform pg_advisory_xact_lock(21214811);
  for entry in select id,auto_result is not null as automatic from public.kingdom_battles
      where state='active' and expires_at<=clock_timestamp() order by expires_at limit 100 loop
    if entry.automatic then perform public.kingdom_auto_settle(entry.id);
    else perform public.kingdom_settle(entry.id,false); end if;
  end loop;
end $$;

create or replace function public.kingdom_character_lock()
returns trigger language plpgsql security definer set search_path='' as $$
declare v_id uuid;
begin
  if TG_TABLE_NAME='game_characters' then v_id:=old.id;
  elsif TG_OP='DELETE' then v_id:=old.character_id;
  else v_id:=new.character_id; end if;
  if TG_TABLE_NAME='story_character_vitals' then
    perform 1 from public.game_characters where id=v_id for key share;
  end if;
  if exists(select 1 from public.kingdom_battles b where b.state='active'
      and (b.entry_team @> jsonb_build_array(jsonb_build_object('id',v_id))
        or (b.auto_result is not null and b.defender @> jsonb_build_array(jsonb_build_object('id',v_id)))))
    then raise exception '침략 중인 캐릭터는 전투를 마친 뒤 변경할 수 있어요.'; end if;
  if TG_OP='DELETE' then return old; end if;
  return new;
end $$;

create or replace function public.kingdom_view(p_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare b public.kingdom_battles; snapshot jsonb; balance integer;
begin
  select * into b from public.kingdom_battles where id=p_id;
  if b.attacker_id is distinct from auth.uid() then raise exception '이 전투에 접근할 수 없어요.'; end if;
  select crystal_balance into balance from public.profiles where user_id=b.attacker_id;
  snapshot:=jsonb_build_object('id',b.id,'state',b.state,'turn',b.turn,'attacker',b.attacker,
    'defender',b.defender,'defender_name',b.defender_name,'correct',b.correct,'answered',b.answered,
    'question',case when b.state='active' and b.auto_result is null then b.question-'answer' else null end,
    'server_now',clock_timestamp(),'charged',b.charged,'expires_at',b.expires_at,'loot',b.loot,'score',b.score,'balance',balance);
  if b.auto_result is null then return snapshot; end if;
  return snapshot||jsonb_build_object('mode','real','started_at',b.created_at,
    'events',b.auto_result->'events','plaza_id',b.auto_result->'plaza_id',
    'defender_recovered',b.auto_result->'defender_recovered');
end $$;

alter function public.kingdom_action(uuid,integer,text,integer) rename to kingdom_quiz_action;
create function public.kingdom_action(p_battle_id uuid,p_turn integer,p_action text,p_index integer default 0)
returns jsonb language plpgsql security definer set search_path='' as $$
declare b public.kingdom_battles;
begin
  if auth.uid() is null then raise exception '로그인이 필요해요.'; end if;
  perform public.kingdom_expire();
  select * into b from public.kingdom_battles where id=p_battle_id and attacker_id=auth.uid();
  if not found then raise exception '이 전투에 접근할 수 없어요.'; end if;
  if b.auto_result is not null then
    perform public.kingdom_auto_settle(b.id);
    return public.kingdom_view(b.id);
  end if;
  return public.kingdom_quiz_action(p_battle_id,p_turn,p_action,p_index);
end $$;

create function public.kingdom_start_mode(p_target_id uuid,p_mode text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  owner_id uuid:=auth.uid(); k public.kingdoms; t public.kingdoms;
  admin boolean; practice boolean; used integer; active_id uuid; battle_id uuid;
  attackers jsonb; defenders jsonb; simulation jsonb;
  target_balance integer; available integer; started timestamptz; deadline timestamptz;
  today date:=(now() at time zone 'Asia/Seoul')::date;
begin
  if owner_id is null then raise exception '로그인이 필요해요.'; end if;
  select coalesce(role='admin',false) into admin from public.profiles where user_id=owner_id;
  if p_mode is null or p_mode not in ('real','test') or (p_mode='test' and not coalesce(admin,false))
    then raise exception '테스트 침략은 관리자만 할 수 있어요.'; end if;
  -- A test never runs expiry settlement or modifies either account.
  if p_mode='real' then
    perform pg_advisory_xact_lock(21214811);
    select id into active_id from public.kingdom_battles where attacker_id=owner_id
      and state='active' and expires_at>clock_timestamp();
    if found then return public.kingdom_view(active_id); end if;
  end if;
  select count(*) into used from public.kingdom_battles where attacker_id=owner_id and attack_day=today;
  practice:=p_mode='test' or (coalesce(admin,false) and used>=3);
  if not practice then
    perform public.kingdom_expire();
    if used>=3 then raise exception '오늘 침략 기회 3회를 모두 사용했어요.'; end if;
  end if;
  select * into k from public.kingdoms where owner_user_id=owner_id;
  select * into t from public.kingdoms where id=p_target_id;
  if k.id is null or t.id is null or t.owner_user_id=owner_id then raise exception '침략할 왕국을 선택해 주세요.'; end if;
  if not practice then
    if t.shield_until>clock_timestamp() then raise exception '상대 왕국은 보호막으로 보호 중이에요.'; end if;
    if exists(select 1 from public.kingdom_battles where state='active'
        and (attacker_id in (owner_id,t.owner_user_id) or defender_id in (owner_id,t.owner_user_id)))
      then raise exception '전투 중인 왕국은 침략할 수 없어요.'; end if;
    if exists(select 1 from public.kingdom_battles where attacker_id=owner_id and defender_id=t.owner_user_id and attack_day=today)
      then raise exception '같은 왕국은 하루 한 번만 침략할 수 있어요.'; end if;
    perform 1 from public.game_characters where id=any(k.character_ids||t.character_ids) order by id for update;
  end if;
  select jsonb_agg(public.kingdom_character(c.id,practice) order by selected.ordinality) into attackers
    from unnest(k.character_ids) with ordinality selected(id,ordinality)
    join public.game_characters c on c.id=selected.id and c.owner_user_id=owner_id;
  select jsonb_agg(public.kingdom_character(c.id,practice) order by selected.ordinality) into defenders
    from unnest(t.character_ids) with ordinality selected(id,ordinality)
    join public.game_characters c on c.id=selected.id and c.owner_user_id=t.owner_user_id;
  if attackers is null or defenders is null then raise exception '전투할 수 있는 캐릭터가 없어요.'; end if;
  if exists(select 1 from jsonb_array_elements(attackers) m where (m->>'hp')::integer<=0)
    then raise exception 'HP가 0인 공격대 캐릭터를 회복한 뒤 침략해 주세요.'; end if;
  if not exists(select 1 from jsonb_array_elements(defenders) m where (m->>'hp')::integer>0)
    then raise exception '상대 수비대가 모두 쓰러져 있어요.'; end if;
  simulation:=public.kingdom_auto_simulate(attackers,defenders)||jsonb_build_object('plaza_id',t.plaza_id);
  started:=clock_timestamp();
  deadline:=started+(simulation->>'duration_ms')::integer*interval '1 millisecond';
  if practice then
    return jsonb_build_object('mode','test','state','active','started_at',started,'expires_at',deadline,
      'server_now',clock_timestamp(),'attacker',attackers,'defender',defenders,'defender_name',t.name,
      'events',simulation->'events','plaza_id',t.plaza_id,'test_won',simulation->'won');
  end if;
  if not public.kingdom_spend_invasion_ore(k.id,started) then raise exception '침략하려면 광석 1,000개가 필요해요.'; end if;
  perform 1 from public.profiles where user_id in (owner_id,t.owner_user_id) order by user_id for update;
  select crystal_balance into target_balance from public.profiles where user_id=t.owner_user_id;
  select least(300,target_balance,600-coalesce(sum(loot),0))::integer into available from public.kingdom_battles
    where defender_id=t.owner_user_id and attack_day=today;
  if available<10 then raise exception '상대 왕국에 약탈 가능한 크리스탈이 부족해요.'; end if;
  update public.profiles set crystal_balance=crystal_balance-available where user_id=t.owner_user_id;
  started:=clock_timestamp();
  deadline:=started+(simulation->>'duration_ms')::integer*interval '1 millisecond';
  insert into public.kingdom_battles(attacker_id,defender_id,defender_kingdom_id,defender_name,attack_day,
    attacker,entry_team,defender,deck,question,reserved,created_at,expires_at,auto_result)
    values(owner_id,t.owner_user_id,t.id,t.name,today,attackers,attackers,defenders,'[]','{}',available,started,deadline,simulation)
    returning id into battle_id;
  return public.kingdom_view(battle_id);
end $$;

create or replace function public.kingdom_start(p_target_id uuid)
returns jsonb language sql security definer set search_path='' as $$
  select public.kingdom_start_mode(p_target_id,'real');
$$;

alter function public.kingdom_status() rename to kingdom_standard_status;
create function public.kingdom_status()
returns jsonb language plpgsql security definer set search_path='' as $$
declare snapshot jsonb; test_targets jsonb;
begin
  snapshot:=public.kingdom_standard_status();
  if not exists(select 1 from public.profiles where user_id=auth.uid() and role='admin') then return snapshot; end if;
  select coalesce(jsonb_agg(jsonb_build_object('id',k.id,'name',k.name,'team',(
      select jsonb_agg(jsonb_build_object('name',m->'name','class',m->'class')) from jsonb_array_elements(k.team) m),
      'power',k.power) order by k.name,k.id),'[]') into test_targets
    from public.kingdoms k where k.owner_user_id<>auth.uid();
  return snapshot||jsonb_build_object('is_admin',true,'test_targets',test_targets);
end $$;

revoke all on function public.kingdom_auto_simulate(jsonb,jsonb),public.kingdom_spend_invasion_ore(uuid,timestamptz),
  public.kingdom_auto_settle(uuid),public.kingdom_quiz_action(uuid,integer,text,integer),
  public.kingdom_standard_status(),public.kingdom_view(uuid),public.kingdom_start_mode(uuid,text),
  public.kingdom_action(uuid,integer,text,integer),public.kingdom_status() from public,anon,authenticated;
grant execute on function public.kingdom_start_mode(uuid,text),public.kingdom_action(uuid,integer,text,integer),
  public.kingdom_status() to authenticated;
