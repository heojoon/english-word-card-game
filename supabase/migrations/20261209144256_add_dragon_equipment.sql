-- Dragon Rare equipment; Crystal price and ATK x 1.1, nearest integer.
-- Pants share the aura slot. Six equipped items activate client Story time stop.
insert into public.shop_items
  (code, name, category, price, icon, description, repeatable, active, slot, rarity, stars, stat_key, stat_value, art_path)
values
  ('dragon_sword', '드래곤 용턱 대검', 'avatar', 660, '◆', '적갈색 비늘과 구리빛 장식의 드래곤 장비입니다. 드래곤 6종 착용 시 Story 정답 공격 접촉마다 10% 확률로 3초 시간 정지 (중첩 없음).', false, true, 'weapon', 'rare', 3, 'atk', 26, 'assets/items/equipment/item_dragon_sword_rare.webp'),
  ('dragon_boots', '드래곤 장화', 'avatar', 660, '◆', '적갈색 비늘과 구리빛 장식의 드래곤 장비입니다. 드래곤 6종 착용 시 Story 정답 공격 접촉마다 10% 확률로 3초 시간 정지 (중첩 없음).', false, true, 'feet', 'rare', 3, 'atk', 24, 'assets/items/equipment/item_dragon_boots_rare.webp'),
  ('dragon_helmet', '드래곤 투구', 'avatar', 660, '◆', '적갈색 비늘과 구리빛 장식의 드래곤 장비입니다. 드래곤 6종 착용 시 Story 정답 공격 접촉마다 10% 확률로 3초 시간 정지 (중첩 없음).', false, true, 'head', 'rare', 3, 'atk', 21, 'assets/items/equipment/item_dragon_helmet_rare.webp'),
  ('dragon_cape', '드래곤 양팔 날개', 'avatar', 660, '◆', '적갈색 비늘과 구리빛 장식의 드래곤 장비입니다. 드래곤 6종 착용 시 Story 정답 공격 접촉마다 10% 확률로 3초 시간 정지 (중첩 없음).', false, true, 'back', 'rare', 3, 'atk', 21, 'assets/items/equipment/item_dragon_cape_rare.webp'),
  ('dragon_armor', '드래곤 갑옷', 'avatar', 660, '◆', '적갈색 비늘과 구리빛 장식의 드래곤 장비입니다. 드래곤 6종 착용 시 Story 정답 공격 접촉마다 10% 확률로 3초 시간 정지 (중첩 없음).', false, true, 'body', 'rare', 3, 'atk', 21, 'assets/items/equipment/item_dragon_armor_rare.webp'),
  ('dragon_pants', '드래곤 바지', 'avatar', 660, '◆', '적갈색 비늘과 구리빛 장식의 드래곤 장비입니다. 드래곤 6종 착용 시 Story 정답 공격 접촉마다 10% 확률로 3초 시간 정지 (중첩 없음). 오라 슬롯에 장착하며 기존 오라와 함께 착용할 수 없습니다.', false, true, 'aura', 'rare', 3, 'atk', 21, 'assets/items/equipment/item_dragon_pants_rare.webp')
on conflict (code) do update set
  name=excluded.name, category=excluded.category, price=excluded.price, icon=excluded.icon,
  description=excluded.description, repeatable=excluded.repeatable, active=excluded.active,
  slot=excluded.slot, rarity=excluded.rarity, stars=excluded.stars,
  stat_key=excluded.stat_key, stat_value=excluded.stat_value, art_path=excluded.art_path;
