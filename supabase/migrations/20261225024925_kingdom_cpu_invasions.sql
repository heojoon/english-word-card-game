-- Computer-controlled kingdoms use the same roster, wallet and battle tables as players.
create table private.kingdom_cpu_owners (
  owner_id uuid primary key references public.profiles(user_id),
  character_level integer not null check (character_level between 1 and 100)
);
alter table private.kingdom_cpu_owners enable row level security;
revoke all on private.kingdom_cpu_owners from public, anon, authenticated;

create or replace function public.kingdom_character(p_character_id uuid,p_full boolean default false)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  c public.game_characters; v_level integer:=1; v_correct bigint; v_needed integer;
  v_base numeric[]; v_growth numeric[]; v_stats numeric[]; v_bonus numeric[];
  v_hp integer; v_mp integer; v_atk integer; v_power integer; v_saved public.story_character_vitals;
  v_equipment jsonb; v_set integer;
begin
  select * into c from public.game_characters where id=p_character_id;
  if not found then raise exception '캐릭터를 찾을 수 없어요.'; end if;
  select character_level into v_level from private.kingdom_cpu_owners where owner_id=c.owner_user_id;
  if not found then
    v_level:=1;
    select coalesce(sum(greatest(0,correct)),0) into v_correct from public.game_scores where character_id=c.id;
    while v_level<100 loop
      v_needed:=100+(v_level/10)*20;
      exit when v_correct<v_needed;
      v_correct:=v_correct-v_needed; v_level:=v_level+1;
    end loop;
  end if;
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

do $seed$
declare
  seed record;
  owner_id uuid;
  hero_ids uuid[];
  hero_id uuid;
  hero record;
  team jsonb;
  team_power integer;
begin
  for seed in select * from (values
    ('초보들의 나라',40,array['warrior','mage','pugilist'],array['검사','마법사','권투사']),
    ('공룡월드',50,array['sniper','bard','pugilist'],array['스나이퍼','치유사','권투사']),
    ('헬로코난',60,array['pugilist','mage','bard'],array['권투사','마법사','치유사']),
    ('L을 가져가',70,array['warrior','warrior','pugilist'],array['검사 1','검사 2','권투사']),
    ('무적탐험대',80,array['mage','ranger','bard'],array['마법사','궁수','치유사'])
  ) as rosters(name,level,classes,names)
  loop
    owner_id:=gen_random_uuid();
    insert into auth.users(id,banned_until,raw_user_meta_data)
      values(owner_id,'9999-12-31 00:00:00+00',jsonb_build_object('display_name',seed.name));
    insert into private.kingdom_cpu_owners values(owner_id,seed.level);
    update public.profiles set crystal_balance=10000 where user_id=owner_id;

    hero_ids:='{}';
    for hero in
      select class,name from unnest(seed.classes,seed.names) with ordinality as t(class,name,slot)
      order by slot
    loop
      insert into public.game_characters(owner_user_id,player,name,class,avatar_variant,accent)
        values(owner_id,seed.name,hero.name,hero.class,
          case when hero.class='sniper' then 'female' else 'male' end,'violet')
        returning id into hero_id;
      hero_ids:=array_append(hero_ids,hero_id);
    end loop;
    select jsonb_agg(public.kingdom_character(id,true) order by slot) into team
      from unnest(hero_ids) with ordinality as t(id,slot);
    select sum((member->>'power')::integer) into team_power from jsonb_array_elements(team) member;
    insert into public.kingdoms(owner_user_id,name,character_ids,team,power,ore_balance)
      values(owner_id,seed.name,hero_ids,team,team_power,100000);
  end loop;
end
$seed$;

-- Each computer kingdom initiates at most one invasion per Korean calendar day.
-- Retry later if every other kingdom is ineligible at the scheduled time.
create function private.kingdom_run_cpu_invasions()
returns integer language plpgsql set search_path='' as $$
declare
  bot record;
  target_id uuid;
  today date:=(now() at time zone 'Asia/Seoul')::date;
  previous_subject text:=current_setting('request.jwt.claim.sub',true);
  started integer:=0;
  snapshot jsonb;
begin
  -- Match the lock used by manual invasions and expiry before choosing targets.
  perform public.kingdom_expire();

  for bot in
    select k.id,k.owner_user_id from private.kingdom_cpu_owners cpu
    join public.kingdoms k on k.owner_user_id=cpu.owner_id
    where k.ore_balance+floor(extract(epoch from(clock_timestamp()-k.ore_accrued_at))/10)>=1000
      and not exists(select 1 from public.kingdom_battles b
        where (b.attacker_id=cpu.owner_id and b.attack_day=today)
          or (b.defender_id=cpu.owner_id and b.state='active'))
      and not exists(select 1 from public.story_character_vitals v where v.character_id=any(k.character_ids) and v.hp=0)
    order by random()
  loop
    -- An earlier bot in this run may have just chosen this bot as a defender.
    continue when exists(select 1 from public.kingdom_battles b
      where b.defender_id=bot.owner_user_id and b.state='active');
    select k.id into target_id
      from public.kingdoms k join public.profiles p on p.user_id=k.owner_user_id
      where k.id<>bot.id and coalesce(k.shield_until,'-infinity')<=clock_timestamp()
        and p.crystal_balance>=10
        and not exists(select 1 from public.kingdom_battles b
          where b.state='active' and k.owner_user_id in (b.attacker_id,b.defender_id))
        and coalesce((select sum(b.loot) from public.kingdom_battles b
          where b.defender_id=k.owner_user_id and b.attack_day=today),0)<=590
        and exists(select 1 from public.game_characters c
          left join public.story_character_vitals v on v.character_id=c.id
          where c.id=any(k.character_ids) and c.owner_user_id=k.owner_user_id and coalesce(v.hp,1)>0)
      order by random() limit 1;
    continue when target_id is null;

    -- Only the scheduler can assume the database-generated, permanently banned CPU identity.
    perform set_config('request.jwt.claim.sub',bot.owner_user_id::text,true);
    begin
      snapshot:=public.kingdom_start_mode_internal(target_id,'real');
      if snapshot->>'mode'='real' and snapshot->>'state'='active' then
        started:=started+1;
      end if;
    exception when raise_exception then
      -- Wallets or Story vitals can change while the existing start RPC gets its row locks.
      if sqlerrm not in ('상대 왕국에 약탈 가능한 크리스탈이 부족해요.',
        '상대 수비대가 모두 쓰러져 있어요.','전투할 수 있는 캐릭터가 없어요.') then raise; end if;
    end;
    perform set_config('request.jwt.claim.sub',coalesce(previous_subject,''),true);
  end loop;
  return started;
end $$;
revoke all on function private.kingdom_run_cpu_invasions() from public, anon, authenticated;

select cron.schedule('kingdom-cpu-invasions','17 * * * *','select private.kingdom_run_cpu_invasions();');
