-- Kingdoms and authoritative Study = Battle invasions.
-- No client can write teams, battle state, answers, loot or another account's wallet.
create table public.kingdoms (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null unique references public.profiles(user_id),
  name text not null check (char_length(btrim(name)) between 1 and 20),
  character_ids uuid[] not null check (cardinality(character_ids) between 1 and 3),
  team jsonb not null check (jsonb_typeof(team)='array'),
  power integer not null check (power>0),
  shield_until timestamptz,
  created_at timestamptz not null default now()
);
create table public.kingdom_vocabulary (
  learning_level text not null check (learning_level in ('elementary','middle')),
  english text not null check (char_length(english) between 1 and 120),
  korean text not null check (char_length(korean) between 1 and 240),
  primary key (learning_level,english)
);
create table public.kingdom_battles (
  id uuid primary key default gen_random_uuid(),
  attacker_id uuid not null references public.profiles(user_id),
  defender_id uuid not null references public.profiles(user_id),
  defender_kingdom_id uuid not null references public.kingdoms(id),
  defender_name text not null,
  attack_day date not null default ((now() at time zone 'Asia/Seoul')::date),
  state text not null default 'active' check (state in ('active','won','lost')),
  attacker jsonb not null,
  entry_team jsonb not null,
  defender jsonb not null,
  deck jsonb not null,
  question jsonb not null,
  turn integer not null default 0,
  correct integer not null default 0,
  answered integer not null default 0,
  charged boolean not null default false,
  reserved integer not null check (reserved between 10 and 300),
  loot integer not null default 0 check (loot between 0 and 300),
  score integer not null default 0 check (score between 0 and 100),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now()+interval '120 seconds'),
  last_action_at timestamptz not null default now(),
  settled_at timestamptz,
  check (attacker_id<>defender_id),
  unique (attacker_id,defender_id,attack_day)
);
create unique index kingdom_one_outgoing on public.kingdom_battles(attacker_id) where state='active';
create unique index kingdom_one_incoming on public.kingdom_battles(defender_id) where state='active';
create index kingdom_defense_history on public.kingdom_battles(defender_id,attack_day);
create index kingdom_expiry on public.kingdom_battles(expires_at) where state='active';
alter table public.kingdoms enable row level security;
alter table public.kingdom_battles enable row level security;
alter table public.kingdom_vocabulary enable row level security;
revoke all on public.kingdoms,public.kingdom_battles,public.kingdom_vocabulary from public,anon,authenticated;
grant select on public.kingdoms to authenticated;
create policy kingdom_owner_read on public.kingdoms for select to authenticated
  using (owner_user_id=(select auth.uid()));
-- Battle rows contain the private answer and deck: they are reachable only through sanitized RPCs.

create function public.kingdom_character(p_character_id uuid,p_full boolean default false)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  c public.game_characters; v_level integer:=1; v_correct bigint; v_needed integer;
  v_base numeric[]; v_growth numeric[]; v_stats numeric[]; v_bonus numeric[];
  v_hp integer; v_mp integer; v_atk integer; v_power integer; v_saved public.story_character_vitals;
  v_equipment jsonb; v_set integer;
begin
  select * into c from public.game_characters where id=p_character_id;
  if not found then raise exception '캐릭터를 찾을 수 없어요.'; end if;
  select coalesce(sum(greatest(0,correct)),0) into v_correct from public.game_scores where character_id=c.id;
  while v_level<100 loop
    v_needed:=100+(v_level/10)*20;
    exit when v_correct<v_needed;
    v_correct:=v_correct-v_needed; v_level:=v_level+1;
  end loop;
  v_base:=case c.class when 'warrior' then array[4,1,4,2] when 'mage' then array[2,2,6,3]
    when 'pugilist' then array[4,1,3,3] when 'ranger' then array[3,1,3,4] else array[3,2,4,2] end;
  v_growth:=case c.class when 'warrior' then array[3.6,2.2,4.8,3.0] when 'mage' then array[2.6,3.8,5.8,1.5]
    when 'pugilist' then array[4.1,2.1,4.0,3.3] when 'ranger' then array[3.1,3.1,3.8,4.0] else array[2.9,3.5,5.8,1.6] end;
  v_equipment:=coalesce(c.equipped_items,'{}'::jsonb);
  if c.equipped_item_id is not null then
    select v_equipment || jsonb_build_object(coalesce(i.slot,'aura'),to_jsonb(i.id)) into v_equipment
      from public.shop_items i where i.id=c.equipped_item_id and not v_equipment ? coalesce(i.slot,'aura');
    v_equipment:=coalesce(v_equipment,c.equipped_items,'{}'::jsonb);
  end if;
  select array[coalesce(sum(i.stat_value) filter(where i.stat_key in ('hp','def')),0),
    coalesce(sum(i.stat_value) filter(where i.stat_key='mp'),0),
    coalesce(sum(i.stat_value) filter(where i.stat_key='atk'),0),
    coalesce(sum(i.stat_value) filter(where i.stat_key='luk'),0)],
    count(*) filter(where (e.key,i.code) in (('head','crystal_helmet'),('body','crystal_armor'),
      ('weapon','crystal_sword'),('weapon','crystal_staff'),('feet','crystal_boots'),('back','crystal_cape'),('aura','crystal_ring')))
    into v_bonus,v_set
    from jsonb_each_text(v_equipment) e join public.shop_items i on i.id::text=e.value
    where exists(select 1 from public.character_inventory ci where ci.character_id=c.id and ci.item_id=i.id)
      and coalesce(i.slot,'aura')=e.key and i.category='avatar';
  v_stats:=array[v_base[1]*50+(v_level-1)*v_growth[1]+v_bonus[1]+case when v_set=6 then 50 else 0 end,
    v_base[2]*50+(v_level-1)*v_growth[2]+v_bonus[2],v_base[3]*50+(v_level-1)*v_growth[3]+v_bonus[3],
    v_base[4]*50+(v_level-1)*v_growth[4]+v_bonus[4]];
  v_hp:=greatest(1,floor(v_stats[1]/50)); v_mp:=greatest(0,floor(v_stats[2]/50));
  v_atk:=greatest(1,ceil((v_stats[3]-200)/100));
  v_power:=greatest(1,floor(v_stats[1]*4+v_stats[2]*2+v_stats[3]*12+v_stats[4]*8));
  select * into v_saved from public.story_character_vitals where character_id=c.id;
  return jsonb_build_object('id',c.id,'name',c.name,'class',c.class,'avatar_variant',c.avatar_variant,
    'level',v_level,'hp_max',v_hp,'mp_max',v_mp,'damage',v_atk,'power',v_power,
    'hp',case when p_full then v_hp else least(v_hp,coalesce(v_saved.hp,v_hp)) end,
    'mp',case when p_full then v_mp else least(v_mp,coalesce(v_saved.mp,v_mp)) end);
end $$;

create function public.kingdom_question(p_deck jsonb,p_index integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_word jsonb; v_choices jsonb; v_answer integer;
begin
  v_word:=p_deck->(p_index%jsonb_array_length(p_deck));
  select jsonb_agg(korean order by random()) into v_choices from (
    select v_word->>'korean' as korean union all
    select korean from (select korean from (select distinct x->>'korean' as korean from jsonb_array_elements(p_deck) x
      where x->>'korean'<>v_word->>'korean') unique_meanings order by random() limit 3) distractors
  ) q;
  select (ordinality-1)::integer into v_answer from jsonb_array_elements_text(v_choices) with ordinality
    where value=v_word->>'korean';
  return jsonb_build_object('prompt',v_word->>'english','choices',v_choices,'answer',v_answer);
end $$;

-- Settlement marks the battle terminal BEFORE changing Story vitals, so the lock trigger allows it.
create function public.kingdom_settle(p_id uuid,p_won boolean)
returns void language plpgsql security definer set search_path='' as $$
declare b public.kingdom_battles; v_score integer:=0; v_loot integer:=0; v_team jsonb; v_member jsonb;
begin
  select * into b from public.kingdom_battles where id=p_id for update;
  if not found or b.state<>'active' then return; end if;
  if p_won then
    select floor(50*avg((x->>'hp')::numeric/greatest(1,(x->>'hp_max')::numeric))
      +30*b.correct::numeric/greatest(1,b.answered)
      +20*greatest(0,extract(epoch from (b.expires_at-clock_timestamp())))/120)::integer
      into v_score from jsonb_array_elements(b.attacker) x;
    v_score:=greatest(0,least(100,v_score));
    v_loot:=least(b.reserved,10+floor(290*v_score::numeric/100)::integer);
  end if;
  select jsonb_agg(x || jsonb_build_object(
    'hp',case when p_won then (x->>'hp_max')::integer else greatest(1,(x->>'hp')::integer/2) end,
    'mp',case when p_won then (x->>'mp_max')::integer else (x->>'mp')::integer/2 end) order by ordinality)
    into v_team from jsonb_array_elements(b.entry_team) with ordinality as t(x,ordinality);
  update public.kingdom_battles set state=case when p_won then 'won' else 'lost' end,
    attacker=v_team,score=v_score,loot=v_loot,settled_at=clock_timestamp() where id=b.id;
  update public.profiles set crystal_balance=crystal_balance+b.reserved-v_loot where user_id=b.defender_id;
  if v_loot>0 then
    update public.profiles set crystal_balance=crystal_balance+v_loot where user_id=b.attacker_id;
    update public.kingdoms set shield_until=clock_timestamp()+interval '3 hours' where id=b.defender_kingdom_id;
  end if;
  for v_member in select value from jsonb_array_elements(v_team) loop
    insert into public.story_character_vitals(character_id,hp,mp)
      values((v_member->>'id')::uuid,(v_member->>'hp')::integer,(v_member->>'mp')::integer)
      on conflict(character_id) do update set hp=excluded.hp,mp=excluded.mp;
  end loop;
end $$;

create function public.kingdom_expire()
returns void language plpgsql security definer set search_path='' as $$
declare v_id uuid;
begin
  -- A shared, short transaction lock also serializes daily limits and escrow reservations.
  perform pg_advisory_xact_lock(21214811);
  for v_id in select id from public.kingdom_battles where state='active' and expires_at<=clock_timestamp()
    order by created_at limit 100 loop perform public.kingdom_settle(v_id,false); end loop;
end $$;

create function public.kingdom_view(p_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare b public.kingdom_battles; v_balance integer;
begin
  select * into b from public.kingdom_battles where id=p_id;
  if b.attacker_id is distinct from auth.uid() then raise exception '이 전투에 접근할 수 없어요.'; end if;
  select crystal_balance into v_balance from public.profiles where user_id=b.attacker_id;
  return jsonb_build_object('id',b.id,'state',b.state,'turn',b.turn,'attacker',b.attacker,
    'defender',b.defender,'defender_name',b.defender_name,'correct',b.correct,'answered',b.answered,
    'question',case when b.state='active' then b.question-'answer' else null end,
    'expires_at',b.expires_at,'loot',b.loot,'score',b.score,'balance',v_balance);
end $$;

create function public.kingdom_save(p_name text,p_character_ids uuid[])
returns uuid language plpgsql security definer set search_path='' as $$
declare v_owner uuid:=auth.uid(); v_team jsonb; v_power integer; v_id uuid;
begin
  if v_owner is null then raise exception '로그인이 필요해요.'; end if;
  perform public.kingdom_expire();
  if exists(select 1 from public.kingdom_battles where state='active' and (attacker_id=v_owner or defender_id=v_owner))
    then raise exception '전투 중에는 팀을 변경할 수 없어요.'; end if;
  if p_name is null or char_length(btrim(p_name)) not between 1 and 20 then raise exception '왕국 이름은 1~20자로 입력해 주세요.'; end if;
  if p_character_ids is null or cardinality(p_character_ids) not between 1 and 3
    or (select count(distinct x) from unnest(p_character_ids) x)<>cardinality(p_character_ids)
    or (select count(*) from public.game_characters where id=any(p_character_ids) and owner_user_id=v_owner)<>cardinality(p_character_ids)
    then raise exception '본인의 캐릭터를 중복 없이 1~3명 선택해 주세요.'; end if;
  select jsonb_agg(public.kingdom_character(x,true) order by ordinality) into v_team
    from unnest(p_character_ids) with ordinality t(x,ordinality);
  select sum((x->>'power')::integer)::integer into v_power from jsonb_array_elements(v_team) x;
  insert into public.kingdoms(owner_user_id,name,character_ids,team,power)
    values(v_owner,btrim(p_name),p_character_ids,v_team,v_power)
    on conflict(owner_user_id) do update set name=excluded.name,character_ids=excluded.character_ids,team=excluded.team,power=excluded.power
    returning id into v_id;
  return v_id;
end $$;

create function public.kingdom_start(p_target_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_owner uuid:=auth.uid(); k public.kingdoms; t public.kingdoms; v_active uuid; v_id uuid;
  v_attacker jsonb; v_deck jsonb; v_level text; v_balance integer; v_available integer; v_day date:=(now() at time zone 'Asia/Seoul')::date;
begin
  if v_owner is null then raise exception '로그인이 필요해요.'; end if;
  perform public.kingdom_expire();
  select id into v_active from public.kingdom_battles where attacker_id=v_owner and state='active';
  if found then return public.kingdom_view(v_active); end if;
  select * into k from public.kingdoms where owner_user_id=v_owner;
  select * into t from public.kingdoms where id=p_target_id;
  if k.id is null or t.id is null or t.owner_user_id=v_owner then raise exception '침략할 왕국을 선택해 주세요.'; end if;
  if t.shield_until>clock_timestamp() then raise exception '상대 왕국은 보호막으로 보호 중이에요.'; end if;
  if exists(select 1 from public.kingdom_battles where defender_id=t.owner_user_id and state='active')
    then raise exception '상대 왕국은 다른 침략을 방어 중이에요.'; end if;
  if (select count(*) from public.kingdom_battles where attacker_id=v_owner and attack_day=v_day)>=3
    then raise exception '오늘 침략 기회 3회를 모두 사용했어요.'; end if;
  if exists(select 1 from public.kingdom_battles where attacker_id=v_owner and defender_id=t.owner_user_id and attack_day=v_day)
    then raise exception '같은 왕국은 하루 한 번만 침략할 수 있어요.'; end if;
  perform 1 from public.profiles where user_id in (v_owner,t.owner_user_id) order by user_id for update;
  select crystal_balance into v_balance from public.profiles where user_id=t.owner_user_id;
  select least(300,v_balance,600-coalesce(sum(loot),0))::integer into v_available from public.kingdom_battles
    where defender_id=t.owner_user_id and attack_day=v_day;
  if v_available<10 then raise exception '상대 왕국에 약탈 가능한 크리스탈이 부족해요.'; end if;
  perform 1 from public.game_characters where id=any(k.character_ids) order by id for update;
  perform 1 from public.story_character_vitals where character_id=any(k.character_ids) order by character_id for update;
  if (select count(*) from public.game_characters where id=any(k.character_ids) and owner_user_id=v_owner)<>cardinality(k.character_ids)
    then raise exception '팀을 다시 편성해 주세요.'; end if;
  select jsonb_agg(public.kingdom_character(x,false) order by ordinality) into v_attacker
    from unnest(k.character_ids) with ordinality t(x,ordinality);
  if exists(select 1 from jsonb_array_elements(v_attacker) x where (x->>'hp')::integer<=0)
    then raise exception 'HP가 0인 캐릭터를 회복한 뒤 침략해 주세요.'; end if;
  select learning_level into v_level from public.profiles where user_id=v_owner;
  select jsonb_agg(jsonb_build_object('english',english,'korean',korean) order by random()) into v_deck
    from public.kingdom_vocabulary where learning_level=v_level;
  if coalesce(jsonb_array_length(v_deck),0)<4 then raise exception '해당 학습 수준의 침략 문제를 준비 중이에요.'; end if;
  update public.profiles set crystal_balance=crystal_balance-v_available where user_id=t.owner_user_id;
  insert into public.kingdom_battles(attacker_id,defender_id,defender_kingdom_id,defender_name,
    attacker,entry_team,defender,deck,question,reserved)
    values(v_owner,t.owner_user_id,t.id,t.name,v_attacker,v_attacker,t.team,v_deck,public.kingdom_question(v_deck,0),v_available)
    returning id into v_id;
  return public.kingdom_view(v_id);
end $$;

create function public.kingdom_action(p_battle_id uuid,p_turn integer,p_action text,p_index integer default 0)
returns jsonb language plpgsql security definer set search_path='' as $$
declare b public.kingdom_battles; v_team jsonb; v_member jsonb; v_i integer; v_damage integer; v_correct boolean;
  v_feedback jsonb; v_won boolean; v_dead boolean;
begin
  if auth.uid() is null then raise exception '로그인이 필요해요.'; end if;
  perform public.kingdom_expire();
  select * into b from public.kingdom_battles where id=p_battle_id for update;
  if not found or b.attacker_id<>auth.uid() then raise exception '이 전투에 접근할 수 없어요.'; end if;
  -- Replayed/stale requests return the committed state and cannot answer the next question.
  if b.state<>'active' or p_turn is distinct from b.turn then return public.kingdom_view(b.id); end if;
  if p_action='resume' then return public.kingdom_view(b.id); end if;
  if p_action='forfeit' then perform public.kingdom_settle(b.id,false); return public.kingdom_view(b.id); end if;
  if p_action='skill' then
    if p_index is null or p_index<0 or p_index>=jsonb_array_length(b.attacker) or b.charged then raise exception '집중 공격을 사용할 수 없어요.'; end if;
    v_member:=b.attacker->p_index;
    if (v_member->>'mp')::integer<1 or (v_member->>'hp')::integer<=0 then raise exception 'MP 또는 HP가 부족해요.'; end if;
    b.attacker:=jsonb_set(b.attacker,array[p_index::text,'mp'],to_jsonb((v_member->>'mp')::integer-1));
    update public.kingdom_battles set attacker=b.attacker,charged=true,turn=turn+1 where id=b.id;
    return public.kingdom_view(b.id);
  end if;
  if p_action is distinct from 'answer' or p_index is null or p_index not between 0 and 3 then raise exception '올바른 답안을 선택해 주세요.'; end if;
  if clock_timestamp()<b.last_action_at+interval '700 milliseconds' then raise exception '문제를 확인한 뒤 답을 선택해 주세요.'; end if;
  v_correct:=p_index=(b.question->>'answer')::integer;
  v_team:=case when v_correct then b.defender else b.attacker end;
  select coalesce(sum((x->>'damage')::integer),1)::integer into v_damage
    from jsonb_array_elements(case when v_correct then b.attacker else b.defender end) x where (x->>'hp')::integer>0;
  v_damage:=greatest(1,v_damage)*case when v_correct and b.charged then 2 else 1 end;
  select (ordinality-1)::integer into v_i from jsonb_array_elements(v_team) with ordinality
    where (value->>'hp')::integer>0 order by ordinality limit 1;
  v_member:=v_team->v_i;
  v_team:=jsonb_set(v_team,array[v_i::text,'hp'],to_jsonb(greatest(0,(v_member->>'hp')::integer-v_damage)));
  if v_correct then b.defender:=v_team; b.correct:=b.correct+1; else b.attacker:=v_team; end if;
  b.answered:=b.answered+1;
  update public.kingdom_battles set attacker=b.attacker,defender=b.defender,correct=b.correct,answered=b.answered,
    charged=false,turn=turn+1,last_action_at=clock_timestamp(),question=public.kingdom_question(deck,b.answered) where id=b.id;
  select not exists(select 1 from jsonb_array_elements(b.defender) x where (x->>'hp')::integer>0) into v_won;
  select not exists(select 1 from jsonb_array_elements(b.attacker) x where (x->>'hp')::integer>0) into v_dead;
  if v_won or v_dead then perform public.kingdom_settle(b.id,v_won); end if;
  v_feedback:=jsonb_build_object('correct',v_correct,'damage',v_damage,'target',v_i);
  return public.kingdom_view(b.id)||jsonb_build_object('feedback',v_feedback);
end $$;

create function public.kingdom_status()
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_owner uuid:=auth.uid(); k public.kingdoms; v_roster jsonb; v_targets jsonb; v_history jsonb;
  v_balance integer; v_count integer; v_active uuid; v_day date:=(now() at time zone 'Asia/Seoul')::date;
begin
  if v_owner is null then raise exception '로그인이 필요해요.'; end if;
  perform public.kingdom_expire();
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
    'balance',v_balance,'battle',case when v_active is null then null else public.kingdom_view(v_active) end);
end $$;

-- An invasion owns participating characters' energy until it settles. Other tabs, Story,
-- equipment changes and direct Data API writes cannot overwrite that pending outcome.
create function public.kingdom_character_lock()
returns trigger language plpgsql security definer set search_path='' as $$
declare v_id uuid;
begin
  if TG_TABLE_NAME='game_characters' then v_id:=old.id;
  elsif TG_OP='DELETE' then v_id:=old.character_id;
  else v_id:=new.character_id;
  end if;
  if exists(select 1 from public.kingdom_battles b where b.state='active'
    and exists(select 1 from jsonb_array_elements(b.entry_team) x where x->>'id'=v_id::text))
    then raise exception '침략 중인 캐릭터는 전투를 마친 뒤 변경할 수 있어요.'; end if;
  if TG_OP='DELETE' then return old; end if;
  return new;
end $$;
create trigger kingdom_lock_character before update or delete on public.game_characters
  for each row execute function public.kingdom_character_lock();
create trigger kingdom_lock_vitals before insert or update or delete on public.story_character_vitals
  for each row execute function public.kingdom_character_lock();

-- Explicit execution privileges: helpers, answers and settlement are never callable by browsers.
revoke all on function public.kingdom_character(uuid,boolean),public.kingdom_question(jsonb,integer),
  public.kingdom_settle(uuid,boolean),public.kingdom_expire(),public.kingdom_view(uuid),
  public.kingdom_character_lock(),public.kingdom_save(text,uuid[]),public.kingdom_start(uuid),
  public.kingdom_action(uuid,integer,text,integer),public.kingdom_status() from public,anon,authenticated;
grant execute on function public.kingdom_save(text,uuid[]),public.kingdom_start(uuid),
  public.kingdom_action(uuid,integer,text,integer),public.kingdom_status() to authenticated;

-- Bundled vocabulary snapshot (generated by scripts/generate-kingdom-vocabulary.mjs).
insert into public.kingdom_vocabulary(learning_level,english,korean) values
('middle','declare','선언하다, 표명하다'),
('middle','blackboard','칠판'),
('middle','refuse','거절하다'),
('middle','tap','(가볍게) 톡톡 두드리다'),
('middle','maximum','최고의, 최대의'),
('middle','minimum','최저의, 최소한의'),
('middle','actually','실제로, 실은'),
('middle','classmate','반 친구'),
('middle','signal','신호; 신호를 보내다'),
('middle','highlight','강조하다; 가장 흥미로운 부분'),
('middle','sincere','진실된, 진심 어린'),
('middle','bet','내기하다; 내기'),
('middle','chore','허드렛일, 하기 싫은 일'),
('middle','chilly','쌀쌀한, 추운'),
('middle','concentrate','집중하다'),
('middle','satellite','인공위성'),
('middle','shuttle','정기 왕복 항공기(버스, 열차)'),
('middle','delay','지연, 지체; 미루다, 연기하다'),
('middle','solution','해결책, 해법'),
('middle','fully','완전히, 충분히'),
('middle','department','부서, 학과'),
('middle','generous','인심 좋은, 관대한'),
('middle','population','인구'),
('middle','frame','뼈대, 틀, 액자'),
('middle','lyrics','(노래의) 가사, 서정시'),
('middle','industry','산업, 업계'),
('middle','opposite','반대의; 반대편'),
('middle','understanding','이해, 이해력'),
('middle','dizzy','어지러운, 아찔한'),
('middle','even though','비록 ~일지라도'),
('middle','journey','여행'),
('middle','shelter','피난처'),
('middle','hurricane','허리케인'),
('middle','ruler','통치자, 지배자'),
('middle','tax','세금'),
('middle','fingerprint','지문'),
('middle','slip','미끄러지다'),
('middle','budget','예산'),
('middle','electricity','전기'),
('middle','insult','모욕; 모욕하다'),
('middle','summarize','요약하다'),
('middle','scrape','긁어내다, 벗겨내다'),
('middle','reveal','드러내다, 밝히다'),
('middle','below','아래에, ~아래에'),
('middle','brick','벽돌'),
('middle','space','우주'),
('middle','passion','열정'),
('middle','as long as','~하는 한'),
('middle','national','국가의, 전국적인'),
('middle','display','전시하다; 전시'),
('middle','billion','10억'),
('middle','perspective','관점, 시각'),
('middle','optical','시각적인'),
('middle','rush','서두르다'),
('middle','trait','특성'),
('middle','compass','나침반'),
('middle','pole','막대기, (지구의) 극'),
('middle','rely on','~에 의존하다, ~에 의지하다'),
('middle','lid','뚜껑'),
('middle','impossible','불가능한, 믿기 어려운'),
('middle','liquid','액체; 액체의'),
('middle','campaign','(사회적) 운동, 캠페인'),
('middle','make-up','화장품, 화장'),
('middle','draw','끌어당기다, 잡아당기다'),
('middle','conduct','(특정 행동을) 하다, 실시하다'),
('middle','impression','인상, 느낌'),
('middle','exhibit','전시하다'),
('middle','starve','굶주리다, 굶어 죽다'),
('middle','post','우편; 우편물을 발송하다'),
('middle','notice','주의, 공고; 알아차리다, 인지하다'),
('middle','erupt','폭발하다, 터지다'),
('middle','stay up','안 자다, 깨어 있다'),
('middle','remain','여전히 ~이다, 남다'),
('middle','press','누르다, 바짝 대다'),
('middle','intellectual','지능의, 지적인'),
('middle','talented','재능 있는'),
('middle','occur','발생하다, 일어나다'),
('middle','experiment','실험; 실험하다'),
('middle','hatch','부화하다'),
('middle','code','암호, 부호'),
('middle','durable','견고한, 오래가는'),
('middle','rent','집세, 방세; 세를 내다, 빌리다'),
('middle','grassland','풀밭, 초원'),
('middle','expense','비용, 돈'),
('middle','connection','연결, 관련성'),
('middle','achieve','성취하다, 달성하다'),
('middle','metal','금속'),
('middle','adviser','조언자, 상담가'),
('middle','harm','손해, 피해; 해를 끼치다'),
('middle','log','통나무'),
('middle','sculpture','조각, 조각품'),
('middle','title','제목을 붙이다'),
('middle','accidentally','우연히, 실수로'),
('middle','visitor','방문객, 손님'),
('middle','be made of','~로 만들어지다'),
('middle','real','진짜의, 실제의'),
('middle','balloon','풍선'),
('middle','inspire','영감을 주다'),
('middle','everyday','일상적인, 매일의'),
('middle','such as','~와 같은'),
('middle','vacuum cleaner','진공청소기'),
('middle','modern','현대의, 현대적인'),
('middle','bring A together','A를 결합시키다'),
('middle','stainless steel','스테인리스(강철)'),
('middle','stand','서다, 서 있다'),
('middle','shiny','반짝이는, 빛나는'),
('middle','surface','표면'),
('middle','reflection','(거울 등에 비친) 모습'),
('middle','work','작품'),
('middle','value','가치'),
('middle','scream','비명을 지르다; 비명'),
('middle','dot','점'),
('middle','expedite','신속하게 처리하다, 촉진하다'),
('middle','construct','건설하다, 구성하다'),
('middle','cheat','속이다, 부정행위를 하다'),
('middle','bother','괴롭히다, 귀찮게 하다'),
('middle','lift','(들어) 올리다; 올리기'),
('middle','approach','접근하다; 접근, 접촉'),
('middle','token','표시, 상징'),
('middle','buddy','친구, 동료'),
('middle','literal','문자 그대로의'),
('middle','international','국제적인'),
('middle','product','생산품, 상품'),
('middle','shock','충격; 충격을 주다'),
('middle','spray','뿌리다; 분무기, 스프레이'),
('middle','gifted','재능이 있는'),
('middle','sunlight','햇빛, 햇살'),
('middle','theme','주제, 테마'),
('middle','image','이미지, 인상'),
('middle','speed','속도'),
('middle','leader','지도자, 대표'),
('middle','deeply','깊게'),
('middle','elbow','팔꿈치'),
('middle','fearful','무서운, 걱정하는'),
('middle','route','길, 경로, 노선'),
('middle','meadow','목초지, 초원'),
('middle','negative','부정적인'),
('middle','reporter','기자'),
('middle','gate','문, 입구, 탑승구'),
('middle','rhythm','리듬, 율동'),
('middle','piece','(작품) 한 점; 작품'),
('middle','nickname','별명을 붙이다'),
('middle','bin','쓰레기통 (= trash can)'),
('middle','search','찾아보다, 뒤지다'),
('middle','snatch','잡아채다'),
('middle','introduce','도입하다, 들여오다'),
('middle','beetle','딱정벌레'),
('middle','damage','피해를 입히다, 손상을 주다; 피해'),
('middle','crop','농작물'),
('middle','spread','확산되다'),
('elementary','map','지도'),
('elementary','last','마지막, 최근'),
('elementary','take','잡다, 가져가다'),
('elementary','yeah','예(찬성, 긍정)'),
('elementary','bridge','다리'),
('elementary','soccer','축구'),
('elementary','pink','분홍'),
('elementary','come','오다'),
('elementary','excellent','뛰어난'),
('elementary','other','그밖의'),
('elementary','become','~이되다'),
('elementary','day','낮, 하루'),
('elementary','travel','여행하다'),
('elementary','strange','이상한, 낯선'),
('elementary','sugar','설탕'),
('elementary','leaf','잎'),
('elementary','than','~보다(도)'),
('elementary','bell','종'),
('elementary','time','시간'),
('elementary','potato','감자'),
('elementary','oh','오!'),
('elementary','shape','모양'),
('elementary','dolphin','돌고래'),
('elementary','sister','자매'),
('elementary','temple','절'),
('elementary','cat','고양이'),
('elementary','turn','돌다'),
('elementary','pick','따다, 골라내다'),
('elementary','kick','차다'),
('elementary','office','사무실'),
('elementary','library','도서관'),
('elementary','bad','나쁜'),
('elementary','fall','가을, 떨어지다'),
('elementary','no','아니다, 없다'),
('elementary','stay','머물다'),
('elementary','pants','바지'),
('elementary','shoot','쏘다'),
('elementary','new','새로운'),
('elementary','heart','심장, 마음'),
('elementary','cloud','구름'),
('elementary','hot','뜨거운'),
('elementary','tea','차'),
('elementary','top','꼭대기'),
('elementary','only','오직'),
('elementary','fast','빠른'),
('elementary','pin','핀'),
('elementary','side','옆, 측면'),
('elementary','repeat','반복하다'),
('elementary','parent','부모'),
('elementary','which','어느쪽(의문사)'),
('elementary','hall','회관, 넓은방'),
('elementary','try','노력, 시도하다'),
('elementary','dance','춤추다'),
('elementary','follow','뒤를따르다'),
('elementary','sea','바다'),
('elementary','hard','단단한, 열심히'),
('elementary','student','학생'),
('elementary','center','중앙'),
('elementary','hen','암닭'),
('elementary','market','상점'),
('elementary','body','몸'),
('elementary','it','그것'),
('elementary','again','다시'),
('elementary','vegetable','야채'),
('elementary','ticket','표'),
('elementary','capital','수도, 대문자'),
('elementary','group','단체'),
('elementary','tall','키가 큰'),
('elementary','color','색깔'),
('elementary','jump','뛰어오르다'),
('elementary','with','~와함께'),
('elementary','cheap','값싼'),
('elementary','early','일찍'),
('elementary','hand','손'),
('elementary','some','약간의'),
('elementary','pig','돼지'),
('elementary','sun','태양'),
('elementary','name','이름'),
('elementary','famous','유명한'),
('elementary','enjoy','즐기다'),
('elementary','mouth','입'),
('elementary','ruler','자'),
('elementary','tooth','이'),
('elementary','engine','엔진'),
('elementary','train','기차, 훈련하다'),
('elementary','movie','영화'),
('elementary','weather','날씨'),
('elementary','dry','마른'),
('elementary','chicken','닭'),
('elementary','apartment','아파트'),
('elementary','bag','가방'),
('elementary','surprise','놀라게 하다, 놀라움'),
('elementary','often','흔히, 종종'),
('elementary','see','보다'),
('elementary','lesson','학과'),
('elementary','any','어떤'),
('elementary','shower','소나기, 샤워'),
('elementary','skate','스케이트'),
('elementary','stamp','우표'),
('elementary','fix','고정시키다'),
('elementary','left','왼쪽'),
('elementary','milk','우유'),
('elementary','banana','바나나'),
('elementary','supermarket','슈퍼마켓'),
('elementary','glass','유리, 컵'),
('elementary','button','단추'),
('elementary','lot','많음'),
('elementary','fight','싸움'),
('elementary','into','~속으로'),
('elementary','hurt','다치게하다'),
('elementary','door','문'),
('elementary','restaurant','식당'),
('elementary','calendar','달력'),
('elementary','fire','불'),
('elementary','ready','준비가 된'),
('elementary','begin','시작하다'),
('elementary','hill','언덕'),
('elementary','hose','호스'),
('elementary','make','만들다'),
('elementary','strike','치다'),
('elementary','kind','친절한, 종류'),
('elementary','leg','다리'),
('elementary','bring','가져오다'),
('elementary','album','사진첩'),
('elementary','large','큰, 넓은'),
('elementary','friend','친구'),
('elementary','trip','여행'),
('elementary','knife','칼'),
('elementary','spend','쓰다, 보내다'),
('elementary','sport','운동경기'),
('elementary','monkey','원숭이'),
('elementary','close','닫다'),
('elementary','excite','흥분시키다'),
('elementary','true','참된, 진짜의'),
('elementary','ma''am','아주머니'),
('elementary','always','항상'),
('elementary','birthday','생일'),
('elementary','box','상자'),
('elementary','write','쓰다'),
('elementary','piano','피아노'),
('elementary','till','~까지'),
('elementary','cassette','카셋트'),
('elementary','thirsty','목마른, 갈망'),
('elementary','because','~때문에'),
('elementary','when','언제'),
('elementary','club','클럽'),
('elementary','key','열쇠'),
('elementary','pretty','예쁜'),
('elementary','below','~아래'),
('elementary','at','~에')
on conflict(learning_level,english) do update set korean=excluded.korean;
