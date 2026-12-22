-- Production-linked, rollback-only fixtures. No real account or wallet is changed.
begin;
do $test$
declare
  owner_a uuid:=gen_random_uuid(); owner_b uuid:=gen_random_uuid();
  hero_a uuid:=gen_random_uuid(); hero_b uuid:=gen_random_uuid();
  result jsonb; again jsonb; anchor timestamptz; wallet integer; rejected boolean:=false;
begin
  insert into auth.users(id,email,raw_user_meta_data) values
    (owner_a,owner_a::text||'@kingdom-ore-test.invalid','{"display_name":"Ore test","learning_level":"middle"}'),
    (owner_b,owner_b::text||'@kingdom-ore-test.invalid','{"display_name":"Ore test","learning_level":"middle"}');
  insert into public.game_characters(id,owner_user_id,player,name,class,avatar_variant,accent) values
    (hero_a,owner_a,'Ore test','Ore hero A','warrior','male','violet'),
    (hero_b,owner_b,'Ore test','Ore hero B','ranger','female','violet');
  perform set_config('request.jwt.claim.sub',owner_a::text,true);
  result:=public.kingdom_collect_ore();
  assert not (result->>'established')::boolean,'ore accrued without a kingdom';
  perform public.kingdom_save('Ore test A',array[hero_a]);
  select crystal_balance into wallet from public.profiles where user_id=owner_a;
  update public.kingdoms set ore_balance=0,ore_accrued_at=clock_timestamp()-interval '9 seconds' where owner_user_id=owner_a;
  result:=public.kingdom_collect_ore();
  assert (result->>'balance')::bigint=0,'ore accrued before ten seconds';
  update public.kingdoms set ore_accrued_at=clock_timestamp()-interval '10.1 seconds' where owner_user_id=owner_a;
  result:=public.kingdom_collect_ore();
  assert (result->>'balance')::bigint=1,'ten-second tick missing';
  again:=public.kingdom_collect_ore();
  assert again->>'balance'=result->>'balance','repeated request duplicated ore';
  update public.kingdoms set ore_balance=3,ore_accrued_at=clock_timestamp()-interval '25.2 seconds' where owner_user_id=owner_a;
  result:=public.kingdom_collect_ore();
  assert (result->>'balance')::bigint=5,'offline whole ticks not accrued';
  assert extract(epoch from((result->>'server_now')::timestamptz-(result->>'accrued_at')::timestamptz)) between 5 and 6,'partial tick was discarded';
  select ore_accrued_at into anchor from public.kingdoms where owner_user_id=owner_a;
  perform public.kingdom_save('Renamed kingdom',array[hero_a]);
  assert (select ore_balance=5 and ore_accrued_at=anchor from public.kingdoms where owner_user_id=owner_a),'team save reset production';
  again:=public.kingdom_status();
  assert again->'ore'->>'balance'='5','status omitted authoritative ore';
  assert (select crystal_balance=wallet from public.profiles where user_id=owner_a),'ore changed the crystal wallet';
  update public.kingdoms set ore_balance=0,ore_accrued_at=clock_timestamp()-interval '3 days 4 seconds' where owner_user_id=owner_a;
  result:=public.kingdom_collect_ore();
  assert (result->>'balance')::bigint=25920,'three offline days not accrued';
  update public.kingdoms set ore_accrued_at=clock_timestamp()+interval '1 minute' where owner_user_id=owner_a;
  result:=public.kingdom_collect_ore();
  assert (result->>'balance')::bigint=25920,'future anchor reduced the balance';
  perform set_config('request.jwt.claim.sub',owner_b::text,true);
  result:=public.kingdom_collect_ore();assert not (result->>'established')::boolean,'another account kingdom leaked';
  perform public.kingdom_save('Ore test B',array[hero_b]);
  result:=public.kingdom_collect_ore();assert (result->>'balance')::bigint=0,'another account collected owner A ore';
  assert (select ore_balance=25920 from public.kingdoms where owner_user_id=owner_a),'cross-account collection mutated owner A';
  assert not has_table_privilege('authenticated','public.kingdoms','update'),'direct balance writes exposed';
  assert not has_function_privilege('anon','public.kingdom_collect_ore()','execute'),'guest production exposed';
  perform set_config('request.jwt.claim.sub','',true);
  begin perform public.kingdom_collect_ore(); exception when others then rejected:=true; end;
  assert rejected,'production without authentication accepted';
end $test$;
rollback;
select 'kingdom ore regression passed; all fixtures rolled back' as result;
