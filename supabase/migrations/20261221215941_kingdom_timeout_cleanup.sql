-- Perfect victories within the first 24 seconds can earn the advertised 300 crystals.
create or replace function public.kingdom_settle(p_id uuid,p_won boolean)
returns void language plpgsql security definer set search_path='' as $$
declare b public.kingdom_battles; v_score integer:=0; v_loot integer:=0; v_team jsonb; v_member jsonb;
begin
  select * into b from public.kingdom_battles where id=p_id for update;
  if not found or b.state<>'active' then return; end if;
  if p_won then
    select round(50*avg((x->>'hp')::numeric/greatest(1,(x->>'hp_max')::numeric))
      +30*b.correct::numeric/greatest(1,b.answered)
      +20*least(1,greatest(0,extract(epoch from (b.expires_at-clock_timestamp())))/96))::integer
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

create or replace function public.kingdom_view(p_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare b public.kingdom_battles; v_balance integer;
begin
  select * into b from public.kingdom_battles where id=p_id;
  if b.attacker_id is distinct from auth.uid() then raise exception '이 전투에 접근할 수 없어요.'; end if;
  select crystal_balance into v_balance from public.profiles where user_id=b.attacker_id;
  return jsonb_build_object('id',b.id,'state',b.state,'turn',b.turn,'attacker',b.attacker,
    'defender',b.defender,'defender_name',b.defender_name,'correct',b.correct,'answered',b.answered,
    'question',case when b.state='active' then b.question-'answer' else null end,
    'server_now',clock_timestamp(),'charged',b.charged,'expires_at',b.expires_at,'loot',b.loot,'score',b.score,'balance',v_balance);
end $$;

-- Return abandoned reservations even when neither player opens the kingdom screen.
select cron.schedule('kingdom-expiry','* * * * *','select public.kingdom_expire();');
