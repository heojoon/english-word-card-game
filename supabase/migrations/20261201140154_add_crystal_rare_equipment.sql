-- Crystal Rare / 3-star equipment: matching Infinity values x 1.2, rounded to integers.
-- Full set: six slots, sword OR staff; +50 HP is derived by combatStats.
insert into public.shop_items
  (code, name, category, price, icon, description, repeatable, active, slot, rarity, stars, stat_key, stat_value, art_path)
values
  ('crystal_sword', '크리스탈 검', 'avatar', 600, '◆', '은백색 금속과 보라·청록 수정이 공격을 강화합니다. 크리스탈 6부위 착용 시 체력 +50 (검·지팡이 중 하나).', false, true, 'weapon', 'rare', 3, 'atk', 24, 'assets/items/equipment/item_crystal_sword_rare.webp'),
  ('crystal_boots', '크리스탈 장화', 'avatar', 600, '◆', '은백색 금속과 보라·청록 수정이 공격을 강화합니다. 크리스탈 6부위 착용 시 체력 +50 (검·지팡이 중 하나).', false, true, 'feet', 'rare', 3, 'atk', 22, 'assets/items/equipment/item_crystal_boots_rare.webp'),
  ('crystal_helmet', '크리스탈 투구', 'avatar', 600, '◆', '은백색 금속과 보라·청록 수정이 공격을 강화합니다. 크리스탈 6부위 착용 시 체력 +50 (검·지팡이 중 하나).', false, true, 'head', 'rare', 3, 'atk', 19, 'assets/items/equipment/item_crystal_helmet_rare.webp'),
  ('crystal_cape', '크리스탈 망토', 'avatar', 600, '◆', '은백색 금속과 보라·청록 수정이 공격을 강화합니다. 크리스탈 6부위 착용 시 체력 +50 (검·지팡이 중 하나).', false, true, 'back', 'rare', 3, 'atk', 19, 'assets/items/equipment/item_crystal_cape_rare.webp'),
  ('crystal_ring', '크리스탈 반지', 'avatar', 600, '◆', '은백색 금속과 보라·청록 수정이 공격을 강화합니다. 크리스탈 6부위 착용 시 체력 +50 (검·지팡이 중 하나). 오라 슬롯에 장착합니다.', false, true, 'aura', 'rare', 3, 'atk', 19, 'assets/items/equipment/item_crystal_ring_rare.webp'),
  ('crystal_armor', '크리스탈 갑옷', 'avatar', 600, '◆', '은백색 금속과 보라·청록 수정이 공격을 강화합니다. 크리스탈 6부위 착용 시 체력 +50 (검·지팡이 중 하나).', false, true, 'body', 'rare', 3, 'atk', 19, 'assets/items/equipment/item_crystal_armor_rare.webp'),
  ('crystal_staff', '크리스탈 지팡이', 'avatar', 960, '◆', '은백색 금속과 보라·청록 수정이 공격을 강화합니다. 크리스탈 6부위 착용 시 체력 +50 (검·지팡이 중 하나).', false, true, 'weapon', 'rare', 3, 'atk', 29, 'assets/items/equipment/item_crystal_staff_rare.webp')
on conflict (code) do update set
  name = excluded.name,
  category = excluded.category,
  price = excluded.price,
  icon = excluded.icon,
  description = excluded.description,
  repeatable = excluded.repeatable,
  active = excluded.active,
  slot = excluded.slot,
  rarity = excluded.rarity,
  stars = excluded.stars,
  stat_key = excluded.stat_key,
  stat_value = excluded.stat_value,
  art_path = excluded.art_path;

-- Add only Crystal equipment to existing Unique chests; retain special-world caps and all claim guards.
create or replace function public.claim_story_item_treasure(p_character_id uuid,p_game_score_id bigint)
returns table(item_id bigint,item_name text,potion_count integer)
language plpgsql security definer set search_path = '' as $function$
declare v_owner uuid; v_stage text; v_stage_number integer; v_item_id bigint; v_item_name text; v_potions integer;
begin
  select c.owner_user_id into v_owner from public.game_characters c where c.id=p_character_id for update;
  if not found or (v_owner is not null and auth.uid() is distinct from v_owner)
    or (v_owner is null and auth.uid() is not null) then raise exception 'character not found'; end if;
  if v_owner is not null then perform 1 from public.profiles p where p.user_id=v_owner for update; end if;
  select s.stage into v_stage from public.game_scores s where s.id=p_game_score_id
    and s.character_id=p_character_id and s.cleared and s.treasure_claimed for update;
  if not found or v_stage not like '스토리 %' then raise exception 'story treasure unavailable'; end if;
  if exists(select 1 from public.story_item_rewards r where r.game_score_id=p_game_score_id)
    then raise exception 'story item already claimed'; end if;
  if exists(
    select 1 from public.game_scores s join public.game_characters c on c.id=s.character_id
    where s.stage=v_stage and s.cleared and s.id<>p_game_score_id
      and ((v_owner is not null and c.owner_user_id=v_owner)
        or (v_owner is null and c.id=p_character_id))
  ) then
    insert into public.story_item_rewards(game_score_id,character_id,item_id,potion_count)
      values(p_game_score_id,p_character_id,null,0);
    item_id:=null; item_name:=null; potion_count:=0; return next; return;
  end if;
  -- Current records include a chapter token (e.g. 스토리 4장 17 · ...).
  -- Match the guest rule by stage number, with the legacy format retained.
  v_stage_number:=substring(v_stage from '^스토리 [0-9]+[A-Z]?장 ([0-9]+)')::integer;
  v_potions:=case when v_stage_number is not null then greatest(1,least(3,v_stage_number-1))
    when v_stage like '스토리 4 %' or v_stage like '스토리 5 %' then 3
    when v_stage like '스토리 3 %' then 2 else 1 end;
  select i.id,i.name into v_item_id,v_item_name from public.shop_items i
    where i.active and i.category='avatar' and i.slot<>'skin'
      and (case when v_stage ~ '^스토리 (5장|6장|6A장) ' then i.rarity in ('normal','special')
        else (i.rarity=case when v_potions>=3 then 'unique' else 'normal' end
          or (v_potions>=3 and i.rarity='rare' and i.code in ('crystal_sword', 'crystal_boots', 'crystal_helmet', 'crystal_cape', 'crystal_ring', 'crystal_armor', 'crystal_staff'))) end)
    order by random() limit 1;
  if v_item_id is not null then
    insert into public.character_inventory(character_id,item_id) values(p_character_id,v_item_id);
  else
    v_item_name:='빨간 물약';
  end if;
  insert into public.story_item_rewards(game_score_id,character_id,item_id,potion_count)
    values(p_game_score_id,p_character_id,v_item_id,v_potions);
  insert into public.story_potion_inventory(character_id,red_potion_count)
    values(p_character_id,v_potions)
    on conflict (character_id) do update
      set red_potion_count=public.story_potion_inventory.red_potion_count+excluded.red_potion_count;
  item_id:=v_item_id; item_name:=v_item_name; potion_count:=v_potions; return next;
end $function$;

revoke all on function public.claim_story_item_treasure(uuid,bigint) from public;
grant execute on function public.claim_story_item_treasure(uuid,bigint) to anon,authenticated;
