-- v0.10.0 Phase 2: 기기가 보낸 기록을 통째로 저장하던 길을 없앤다.
-- 게임은 이제 Edge Function `play`만 부른다. 저장된 캐릭터와 백업은 건드리지 않는다.
drop function public.save_character(uuid, uuid, int, jsonb);
drop function public.enter_character(uuid);
