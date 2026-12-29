-- 20261230000013_admin_grant.sql을 되돌린다. 캐릭터의 기록은 바꾸지 않는다. 이미 받은 지급품은 가방에 그대로 남는다.
-- 먼저 서버 함수 play를 앞의 판으로 돌려놓는다. 지급 기록은 사라지므로 필요하면 private.grant_log를 따로 보관한다.
-- 주의: 앞의 판의 play는 지급품 표시(granted)를 모른다. 그 판으로 저장하면 표시가 지워져 보통의 귀속 아이템처럼 팔거나 창고에 넣을 수 있게 된다.
-- 그러므로 관리자의 캐릭터에서 지급품을 먼저 버리고 되돌린다.
drop function public.grant_commit(uuid, uuid, uuid, int, int, bigint, jsonb, jsonb, uuid, text, int);
drop function public.grant_load(uuid, uuid, uuid, uuid);
drop function private.without_granted(jsonb);
drop table private.grant_log;
