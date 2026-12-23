-- Production-linked verification. All fixture changes are rolled back.
begin;
do $test$
declare
  owners uuid[]:=array[gen_random_uuid(),gen_random_uuid(),gen_random_uuid(),gen_random_uuid()];
  heroes uuid[]:=array[gen_random_uuid(),gen_random_uuid(),gen_random_uuid(),gen_random_uuid()];
  kingdom_ids uuid[]:='{}'; result jsonb; battle_id uuid; denied boolean:=false;
  simulation jsonb; team jsonb; unit jsonb;
begin
  unit:='{"class":"warrior","hp":5000,"hp_max":5000,"mp":0,"mp_max":0,"damage":1}'::jsonb;
  team:=jsonb_build_array(unit,unit,unit);
  simulation:=public.kingdom_auto_simulate(team,team);
  assert simulation->>'duration_ms'='30000' and simulation->>'won'='false','30-second limit';
  assert jsonb_array_length(simulation->'events')=27,'turn cap';
  assert (select jsonb_agg(jsonb_build_array(e->'side',e->'slot') order by ordinality)
    from jsonb_array_elements(simulation->'events') with ordinality as t(e,ordinality)
    where ordinality<=6)='[[1,0],[2,0],[1,1],[2,1],[1,2],[2,2]]'::jsonb,'paired turn order';

  for i in 1..4 loop
    insert into auth.users(id,email,raw_user_meta_data)
      values(owners[i],owners[i]::text||'@siege-fixture.invalid','{"display_name":"Siege fixture","learning_level":"middle"}');
    update public.profiles set crystal_balance=1000 where user_id=owners[i];
    insert into public.game_characters(id,owner_user_id,player,name,class,avatar_variant,accent)
      values(heroes[i],owners[i],'Siege test','Hero '||i,'warrior','male','violet');
    perform set_config('request.jwt.claim.sub',owners[i]::text,true);
    kingdom_ids:=array_append(kingdom_ids,public.kingdom_save('Siege fixture '||i,array[heroes[i]]));
  end loop;
  assert (select count(*) from public.kingdoms where id=any(kingdom_ids) and plaza_id between 1 and 4)=4,'plaza defaults';
  assert not has_function_privilege('anon','public.kingdom_start_mode(uuid,text)','EXECUTE'),'guest RPC access';
  insert into public.story_character_vitals(character_id,hp,mp) values(heroes[2],1,0);
  update public.kingdoms set ore_balance=1000,ore_accrued_at=clock_timestamp() where id=any(kingdom_ids);
  perform set_config('request.jwt.claim.sub',owners[1]::text,true);
  begin
    perform public.kingdom_start_mode(kingdom_ids[2],'test');
  exception when raise_exception then denied:=sqlerrm='테스트 침략은 관리자만 할 수 있어요.';
  end;
  assert denied,'normal user test impersonation';
  update public.kingdoms set ore_balance=999 where id=kingdom_ids[1];
  denied:=false;
  begin
    perform public.kingdom_start_mode(kingdom_ids[2],'real');
  exception when raise_exception then denied:=sqlerrm='침략하려면 광석 1,000개가 필요해요.';
  end;
  assert denied and not exists(select 1 from public.kingdom_battles where attacker_id=owners[1]),'insufficient ore';
  update public.kingdoms set ore_balance=1000 where id=kingdom_ids[1];
  result:=public.kingdom_start_mode(kingdom_ids[2],'real');
  battle_id:=(result->>'id')::uuid;
  assert result->>'mode'='real' and result->>'state'='active','real battle starts';
  assert (select ore_balance from public.kingdoms where id=kingdom_ids[1])=0,'attacker charge';
  assert public.kingdom_start_mode(kingdom_ids[2],'real')->>'id'=battle_id::text,'start retry';
  update public.kingdom_battles set expires_at=clock_timestamp()-interval '1 millisecond' where id=battle_id;
  result:=public.kingdom_action(battle_id,0,'resume');
  assert result->>'state'='won' and (result->>'defender_recovered')::boolean,'win and defense recovery';
  assert (select ore_balance from public.kingdoms where id=kingdom_ids[2])=0,'defender charge';
  assert (select hp from public.story_character_vitals where character_id=heroes[2])=
    (public.kingdom_character(heroes[2],true)->>'hp')::integer,'defender health recovery';
  assert public.kingdom_action(battle_id,0,'resume')->>'state'='won','settlement retry';

  update public.profiles set role='admin' where user_id=owners[1];
  result:=public.kingdom_start_mode(kingdom_ids[2],'test');
  assert result->>'mode'='test' and result->>'id' is null,'admin test despite protection';
  insert into public.kingdom_battles(attacker_id,defender_id,defender_kingdom_id,defender_name,state,attacker,entry_team,defender,deck,question,reserved)
    select owners[1],owners[i],kingdom_ids[i],'Siege fixture','lost',team,team,team,'[]','{}',10
    from generate_series(3,4) i;
  result:=public.kingdom_start_mode(kingdom_ids[2],'real');
  assert result->>'mode'='test' and result->>'id' is null,'mandatory test after daily limit';
  assert (select count(*) from public.kingdom_battles where attacker_id=owners[1])=3,'test did not store history';
  assert (select ore_balance from public.kingdoms where id=kingdom_ids[1])=0,'test did not charge ore';
end $test$;
rollback;
