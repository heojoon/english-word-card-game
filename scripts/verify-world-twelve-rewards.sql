-- Run explicitly on the linked database. All fixtures and rewards roll back.
begin;
do $test$
declare
  u uuid:=gen_random_uuid(); c uuid:=gen_random_uuid(); r record; chest record;
  stage text:='스토리 12장 1 · 흰재 분지의 여섯 받침';
begin
  insert into auth.users(id,email,raw_user_meta_data)
    values(u,'world12-reward-'||u||'@example.invalid','{"display_name":"보상검증"}');
  update public.profiles set role='admin',learning_level='elementary' where user_id=u;
  insert into public.game_characters(id,player,name,class,owner_user_id)
    values(c,'보상검증','보상검증','warrior',u);
  perform set_config('request.jwt.claim.sub',u::text,true);
  -- A legacy client's ordinary-stage fever must not prevent the valid clear
  -- and pays its bounded mole bonus. 20 answers + 4 combos + 10 clear + 150 fever = 184.
  select * into r from public.award_game_result(c,stage,20,20,true,180000,0,150);
  if r.coins_earned<>184 then raise exception 'ordinary clear reward mismatch'; end if;
  if not exists(select 1 from public.coin_ledger where game_score_id=r.game_score_id and reason='fever_bonus' and amount=150) then
    raise exception 'ordinary mole fever missing';
  end if;
  select * into chest from public.claim_stage_treasure(c,r.game_score_id);
  if chest.reward not between 30 and 50 then raise exception 'ordinary chest unavailable'; end if;
  select * into chest from public.claim_story_item_treasure(c,r.game_score_id);
  if chest.potion_count<>1 then raise exception 'ordinary item chest unavailable'; end if;
  select * into r from public.award_game_result(c,stage,20,20,true,180000,0,150);
  if r.coins_earned<>0 then raise exception 'replay paid'; end if;
  select * into chest from public.claim_stage_treasure(c,r.game_score_id);
  if chest.reward<>0 then raise exception 'replay chest paid'; end if;
  select * into r from public.award_game_result(c,'스토리 12장 8 · 흰재 분지의 여섯 받침',20,20,true,180000,0,10);
  if r.coins_earned<>44 then raise exception 'elementary bonus lost'; end if;
  update public.profiles set learning_level='middle' where user_id=u;
  select * into r from public.award_game_result(c,'스토리 12장 2 · 흰재 분지의 여섯 받침',30,30,true,180000,0,150);
  if r.coins_earned<>196 then raise exception 'middle ordinary reward mismatch'; end if;
  select * into r from public.award_game_result(c,'스토리 12장 20 · 흰재 분지의 여섯 받침',30,30,true,180000,0,10);
  if r.coins_earned<>56 then raise exception 'middle mole bonus missing'; end if;
  begin
    perform public.award_game_result(c,'스토리 12장 12 · 흰재 분지의 여섯 받침',30,30,true,100000,0,0);
    raise exception 'generic boss clear accepted';
  exception when others then
    if sqlerrm<>'world twelve bosses require dedicated claim' then raise; end if;
  end;
  select * into r from public.claim_world_twelve_boss_result(c,'스토리 12장 44 · 흰재 분지의 여섯 받침',0,0,1000,0,'middle');
  if r.coins_earned<>260 or r.extra_reward<>250 then raise exception 'new final guardian reward mismatch'; end if;
  select * into r from public.claim_world_twelve_boss_result(c,'스토리 12장 44 · 흰재 분지의 여섯 받침',0,0,1000,0,'middle');
  if r.coins_earned<>0 then raise exception 'new final guardian replay paid'; end if;
  perform set_config('request.jwt.claim.sub',gen_random_uuid()::text,true);
  begin
    perform public.award_game_result(c,stage,30,30,true,180000,0,150);
    raise exception 'foreign owner accepted';
  exception when others then
    if sqlerrm<>'character not found' then raise; end if;
  end;
end $test$;
rollback;
