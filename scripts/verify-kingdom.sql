-- Linked production DB only. All fixture users, currency and records are rolled back.
begin;
do $test$
declare
  owners uuid[]:=array[gen_random_uuid(),gen_random_uuid(),gen_random_uuid(),gen_random_uuid(),gen_random_uuid()];
  heroes uuid[]:=array[gen_random_uuid(),gen_random_uuid(),gen_random_uuid()];
  enemy uuid; targets uuid[]:='{}'; result jsonb; again jsonb; b public.kingdom_battles;
  i integer; n integer; rejected boolean; baseline bigint; before_turn integer; after_hp integer;
begin
  for i in 1..5 loop
    insert into auth.users(id,email,raw_user_meta_data)
      values(owners[i],owners[i]::text||'@kingdom-test.invalid',jsonb_build_object('display_name','Kingdom test','learning_level','middle'));
    update public.profiles set crystal_balance=1000 where user_id=owners[i];
    if i=1 then
      for n in 1..3 loop
        insert into public.game_characters(id,owner_user_id,player,name,class,avatar_variant,accent)
          values(heroes[n],owners[i],'Kingdom test','Hero '||n,'warrior','male','violet');
      end loop;
    else
      enemy:=gen_random_uuid();
      insert into public.game_characters(id,owner_user_id,player,name,class,avatar_variant,accent)
        values(enemy,owners[i],'Kingdom test','Defender','warrior','male','violet');
      perform set_config('request.jwt.claim.sub',owners[i]::text,true);
      targets:=array_append(targets,public.kingdom_save('Test kingdom '||i,array[enemy]));
    end if;
  end loop;
  perform set_config('request.jwt.claim.sub',owners[1]::text,true);
  rejected:=false;
  begin perform public.kingdom_save('Invalid',array[heroes[1],heroes[1]]); exception when others then rejected:=true; end;
  assert rejected,'duplicate team member accepted';
  rejected:=false;
  begin perform public.kingdom_save('Invalid',heroes||array[enemy]); exception when others then rejected:=true; end;
  assert rejected,'more than three members accepted';
  rejected:=false;
  begin perform public.kingdom_save('Invalid',array[enemy]); exception when others then rejected:=true; end;
  assert rejected,'foreign character accepted';
  perform public.kingdom_save('Test attackers',heroes);
  assert not has_function_privilege('authenticated','public.kingdom_settle(uuid,boolean)','execute'),'settlement helper exposed';
  assert not has_function_privilege('anon','public.kingdom_start(uuid)','execute'),'guest invasion exposed';
  assert not has_table_privilege('authenticated','public.kingdom_battles','select'),'private battle answers exposed';
  assert not has_table_privilege('authenticated','public.kingdom_vocabulary','select'),'server question pool exposed';
  select sum(crystal_balance) into baseline from public.profiles where user_id=any(owners);
  result:=public.kingdom_start(targets[1]);
  assert result->>'state'='active','invasion did not start';
  assert not (result->'question')?'answer','answer leaked to client';
  assert jsonb_array_length(result->'question'->'choices')=4,'not four choices';
  again:=public.kingdom_start(targets[1]);
  assert result->>'id'=again->>'id','ambiguous start consumed two attempts';
  assert (public.kingdom_status()->>'remaining')::integer=2,'incorrect daily attempt count';
  select * into b from public.kingdom_battles where id=(result->>'id')::uuid;
  assert (select sum(crystal_balance) from public.profiles where user_id=any(owners))=baseline-b.reserved,'escrow not reserved';
  rejected:=false;
  begin insert into public.story_character_vitals(character_id,hp,mp) values(heroes[1],99,99);
  exception when others then rejected:=true; end;
  assert rejected,'energy overwritten during invasion';
  rejected:=false;
  begin update public.game_characters set equipped_items='{}' where id=heroes[1]; exception when others then rejected:=true; end;
  assert rejected,'equipment changed during invasion';
  perform set_config('request.jwt.claim.sub',owners[3]::text,true);
  rejected:=false;
  begin perform public.kingdom_action(b.id,b.turn,'resume',0); exception when others then rejected:=true; end;
  assert rejected,'another owner read battle';
  perform set_config('request.jwt.claim.sub',owners[1]::text,true);
  for i in 1..30 loop
    select * into b from public.kingdom_battles where id=b.id;
    exit when b.state<>'active';
    update public.kingdom_battles set last_action_at=now()-interval '2 seconds' where id=b.id;
    before_turn:=b.turn;
    result:=public.kingdom_action(b.id,b.turn,'answer',(b.question->>'answer')::integer);
    again:=public.kingdom_action(b.id,before_turn,'answer',0);
    assert result->>'answered'=again->>'answered','replayed answer advanced next question';
  end loop;
  assert result->>'state'='won','correct answers did not win';
  assert (result->>'loot')::integer=300,'perfect fast victory cannot earn maximum loot';
  assert (result->>'loot')::integer between 10 and 300,'loot out of range';
  assert (select sum(crystal_balance) from public.profiles where user_id=any(owners))=baseline,'currency not conserved';
  assert not exists(select 1 from jsonb_array_elements(result->'attacker') x where x->>'hp'<>x->>'hp_max' or x->>'mp'<>x->>'mp_max'),'winner not fully recovered';
  again:=public.kingdom_action(b.id,before_turn,'forfeit',0);
  assert again->>'loot'=result->>'loot','terminal replay changed reward';
  assert (select sum(crystal_balance) from public.profiles where user_id=any(owners))=baseline,'terminal replay moved currency';
  assert (select shield_until>now() from public.kingdoms where id=targets[1]),'no defender shield';
  update public.kingdoms set shield_until=null where id=targets[1];
  rejected:=false;
  begin perform public.kingdom_start(targets[1]); exception when others then rejected:=true; end;
  assert rejected,'same target accepted twice in one day';
  result:=public.kingdom_start(targets[2]);
  result:=public.kingdom_action((result->>'id')::uuid,(result->>'turn')::integer,'skill',0);
  assert (result->'attacker'->0->>'mp')::integer=0,'skill did not consume MP';
  result:=public.kingdom_action((result->>'id')::uuid,(result->>'turn')::integer,'forfeit',0);
  assert result->>'state'='lost','forfeit did not lose';
  assert (select hp=2 and mp=0 from public.story_character_vitals where character_id=heroes[1]),'failure did not halve entry energy';
  assert (select sum(crystal_balance) from public.profiles where user_id=any(owners))=baseline,'failed invasion retained escrow';
  result:=public.kingdom_start(targets[3]);
  update public.kingdom_battles set expires_at=now()-interval '1 second' where id=(result->>'id')::uuid;
  result:=public.kingdom_action((result->>'id')::uuid,(result->>'turn')::integer,'resume',0);
  assert result->>'state'='lost','expired battle did not fail';
  assert (select hp=1 from public.story_character_vitals where character_id=heroes[1]),'second failure not halved';
  rejected:=false;
  begin perform public.kingdom_start(targets[4]); exception when others then rejected:=true; end;
  assert rejected,'fourth daily invasion accepted';
  assert (public.kingdom_status()->>'remaining')::integer=0,'daily limit display wrong';
  -- New Seoul calendar day gives three fresh attempts, without resetting the team.
  update public.kingdom_battles set attack_day=attack_day-1 where attacker_id=owners[1];
  assert (public.kingdom_status()->>'remaining')::integer=3,'Seoul-day reset failed';
  result:=public.kingdom_start(targets[4]);
  result:=public.kingdom_action((result->>'id')::uuid,(result->>'turn')::integer,'forfeit',0);
  assert (select hp=1 from public.story_character_vitals where character_id=heroes[1]),'failure reduced HP below one';
  -- Zero-wallet targets must never produce a promised minimum reward or consume an attempt.
  perform set_config('request.jwt.claim.sub',owners[5]::text,true);
  update public.profiles set crystal_balance=9 where user_id=owners[1];
  select id into enemy from public.kingdoms where owner_user_id=owners[1];
  rejected:=false;
  begin perform public.kingdom_start(enemy); exception when others then rejected:=true; end;
  assert rejected,'insufficient defender wallet accepted';
  -- A real wrong-answer defeat also uses the ENTRY snapshot, not the final zero HP.
  update public.profiles set crystal_balance=1000 where user_id=owners[1];
  result:=public.kingdom_start(enemy);
  for i in 1..30 loop
    select * into b from public.kingdom_battles where id=(result->>'id')::uuid;
    exit when b.state<>'active';
    update public.kingdom_battles set last_action_at=now()-interval '2 seconds' where id=b.id;
    result:=public.kingdom_action(b.id,b.turn,'answer',((b.question->>'answer')::integer+1)%4);
  end loop;
  assert result->>'state'='lost','wrong answers did not defeat the attacking team';
  assert (select hp=2 from public.story_character_vitals where character_id in (select (x->>'id')::uuid from jsonb_array_elements(b.entry_team) x) limit 1),'defeated character did not restore half entry HP';
  perform set_config('request.jwt.claim.sub','',true);
  rejected:=false;
  begin perform public.kingdom_status(); exception when others then rejected:=true; end;
  assert rejected,'unauthenticated status accepted';
end $test$;
rollback;
select 'kingdom regression passed; all fixtures rolled back' as result;
