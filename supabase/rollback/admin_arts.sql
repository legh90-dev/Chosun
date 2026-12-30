-- 20261231000014_admin_arts.sql을 되돌린다. 먼저 서버 함수 play를 앞의 판으로 돌려놓는다.
-- 시험 중인 캐릭터가 있으면 무공을 시험 전으로 되돌린 뒤 지운다. 다른 캐릭터와 다른 기록은 바꾸지 않는다.
-- 작업 이력은 사라지므로 필요하면 private.art_log를 따로 보관한다.
begin;
update public.characters c set state = (c.state - array['skills', 'slots', 'passiveSlots', 'arts']) || t.kept, rev = c.rev + 1 from private.art_tests t where t.character_id = c.id;
drop function public.arts_commit(uuid, uuid, uuid, int, int, bigint, jsonb, jsonb, uuid, text, text, int, int);
drop function public.arts_load(uuid, uuid, uuid, uuid);
drop function private.art_part(jsonb);
drop table private.art_log;
drop table private.art_tests;
commit;
