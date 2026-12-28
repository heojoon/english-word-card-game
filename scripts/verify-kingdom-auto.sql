-- Production-linked verification. All fixture changes are rolled back.
begin;
do $test$
declare
  owners uuid[]:=array[gen_random_uuid(),gen_random_uuid(),gen_random_uuid(),gen_random_uuid()];
  heroes uuid[]:=array[gen_random_uuid(),gen_random_uuid(),gen_random_uuid(),gen_random_uuid()];
  kingdom_ids uuid[]:='{}'; result jsonb; battle_id uuid; denied boolean:=false;
  simulation jsonb; team jsonb; unit jsonb; journal jsonb; damaged jsonb;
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
    kingdom_ids:=array_append(kingdom_ids,public.kingdom_save('Siege fixture '||i,array[heroes[i]],i));
  end loop;
  assert (select count(*) from public.kingdoms where id=any(kingdom_ids) and plaza_id between 1 and 4)=4,'plaza defaults';
  assert not has_function_privilege('anon','public.kingdom_start_mode(uuid,text)','EXECUTE'),'guest RPC access';
  assert not has_function_privilege('authenticated','public.kingdom_start_mode_internal(uuid,text)','EXECUTE'),'internal start is private';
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
  assert result @> '{"attacker_name":"Siege fixture 1","defender_name":"Siege fixture 2","attacker_flag_id":1,"defender_flag_id":2}','real battle labels';
  assert (select ore_balance from public.kingdoms where id=kingdom_ids[1])=0,'attacker charge';
  update public.kingdom_battles set expires_at=clock_timestamp()+interval '1 minute' where id=battle_id;
  result:=public.kingdom_start_mode(kingdom_ids[3],'real');
  assert result->>'id'=battle_id::text and result->>'defender_flag_id'='2','start retry uses the stored defender';
  assert public.kingdom_status()->'battle' @> '{"attacker_flag_id":1,"defender_flag_id":2}','resumed battle labels';
  update public.kingdom_battles set expires_at=clock_timestamp()-interval '1 millisecond' where id=battle_id;
  result:=public.kingdom_action(battle_id,0,'resume');
  assert result->>'state'='won' and (result->>'defender_recovered')::boolean,'win and defense recovery';
  assert (select ore_balance from public.kingdoms where id=kingdom_ids[2])=0,'defender charge';
  assert (select hp from public.story_character_vitals where character_id=heroes[2])=
    (public.kingdom_character(heroes[2],true)->>'hp')::integer,'defender health recovery';
  assert public.kingdom_action(battle_id,0,'resume')->>'state'='won','settlement retry';

  update public.kingdoms set name='Updated attacker',flag_id=30 where id=kingdom_ids[1];
  journal:=public.kingdom_status()->'history'->0;
  assert journal @> '{"attacking":true,"attacker_name":"Siege fixture 1","attacker_flag_id":1,"defender_flag_id":2,"state":"won"}',
    'journal preserves battle-time team identity';
  assert journal->'attacker'->0='{"name":"Hero 1","class":"warrior","avatar_variant":"male","level":1}'::jsonb,
    'journal exposes only public roster details';
  assert journal->'defender'->0->>'name'='Hero 2' and (journal->>'duration_ms')::integer between 1 and 30000,
    'journal includes defenders and actual duration';
  perform set_config('request.jwt.claim.sub',owners[2]::text,true);
  assert public.kingdom_status()->'history'->0=journal||'{"attacking":false,"opponent":"Siege fixture 1"}'::jsonb,
    'defender sees the same battle in attack-to-defense order';
  perform set_config('request.jwt.claim.sub',owners[3]::text,true);
  assert public.kingdom_status()->'history'='[]'::jsonb,'unrelated kingdoms cannot read journal entries';
  update public.kingdoms set name='Siege fixture 1',flag_id=1 where id=kingdom_ids[1];
  perform set_config('request.jwt.claim.sub',owners[1]::text,true);

  update public.profiles set role='admin' where user_id=owners[1];
  result:=public.kingdom_start_mode(kingdom_ids[2],'test');
  assert result->>'mode'='test' and result->>'id' is null,'admin test despite protection';
  assert result @> '{"attacker_name":"Siege fixture 1","defender_name":"Siege fixture 2","attacker_flag_id":1,"defender_flag_id":2}','test battle labels';
  insert into public.kingdom_battles(attacker_id,defender_id,defender_kingdom_id,defender_name,state,attacker,entry_team,defender,deck,question,reserved)
    select owners[1],owners[i],kingdom_ids[i],'Siege fixture','lost',team,team,team,'[]','{}',10
    from generate_series(3,4) i;
  result:=public.kingdom_start_mode(kingdom_ids[2],'real');
  assert result->>'mode'='test' and result->>'id' is null,'mandatory test after daily limit';
  assert (select count(*) from public.kingdom_battles where attacker_id=owners[1])=3,'test did not store history';
  assert (select ore_balance from public.kingdoms where id=kingdom_ids[1])=0,'test did not charge ore';

  assert not has_function_privilege('anon','public.kingdom_recover_team()','EXECUTE'),'guest recovery access';
  assert not has_function_privilege('anon','public.kingdom_exchange_ore()','EXECUTE'),'guest exchange access';
  assert not has_function_privilege('authenticated','public.kingdom_spend_ore(uuid,timestamptz,bigint)','EXECUTE'),'ore debit is private';
  team:='[{"id":"a","hp":2,"hp_max":4,"mp":2,"mp_max":2},
    {"id":"b","hp":4,"hp_max":4,"mp":2,"mp_max":2},
    {"id":"c","hp":4,"hp_max":4,"mp":2,"mp_max":2}]';
  damaged:=jsonb_set(jsonb_set(team,'{1,mp}','1'),'{2,hp}','0');
  update public.kingdoms set ore_balance=1500,ore_accrued_at=clock_timestamp() where id=kingdom_ids[1];
  result:=public.kingdom_auto_recover(kingdom_ids[1],clock_timestamp(),team,damaged);
  assert result->>'count'='1' and result->'team'->0=team->0 and result->'team'->1=team->1
    and result->'team'->2=damaged->2,'partial automatic recovery charges only reduced members in lineup order';
  assert (select ore_balance from public.kingdoms where id=kingdom_ids[1])=500,'per-member debit';

  update public.story_character_vitals set hp=0,mp=0 where character_id=heroes[1];
  update public.kingdoms set ore_balance=13000,ore_accrued_at=clock_timestamp() where id=kingdom_ids[1];
  result:=public.kingdom_recover_team();
  assert result->>'recovered'='true' and result->'ore'->>'balance'='10000','team recovery costs exactly 3000 ore';
  assert (result->'roster'->0->>'hp')=(result->'roster'->0->>'hp_max') and
    (result->'roster'->0->>'mp')=(result->'roster'->0->>'mp_max'),'team HP and MP restored';
  result:=public.kingdom_recover_team();
  assert result->>'recovered'='false' and result->'ore'->>'balance'='10000','a fully healed team is free';
  update public.profiles set crystal_balance=1000 where user_id=owners[1];
  result:=public.kingdom_exchange_ore();
  assert result->>'balance'='1200' and result->'ore'->>'balance'='0','exchange debits ore and credits the account';
  denied:=false;
  begin
    perform public.kingdom_exchange_ore();
  exception when raise_exception then denied:=sqlerrm='교환에는 광석 10,000개가 필요해요.';
  end;
  assert denied and (select crystal_balance from public.profiles where user_id=owners[1])=1200,'insufficient ore leaves wallet unchanged';
end $test$;
rollback;
