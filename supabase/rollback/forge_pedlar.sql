-- 20261227000010_forge_pedlar.sql을 되돌린다. 캐릭터의 기록은 바꾸지 않는다. 이미 강화한 장비와 산 물건은 그대로 남는다.
-- 먼저 서버 함수 play를 앞의 판으로 돌려놓는다. 강화와 구매의 기록은 사라지므로 필요하면 private.forge_log와 private.pedlar_buys를 따로 보관한다.
drop function public.pedlar_commit(uuid, uuid, uuid, int, int, bigint, jsonb, jsonb, uuid, bigint, int, int);
drop function public.pedlar_load(uuid, uuid, uuid, uuid);
drop function public.pedlar_open(uuid, bigint, jsonb);
drop function public.pedlar_view(uuid);
drop function private.pedlar_view(uuid);
drop function public.forge_commit(uuid, uuid, uuid, int, int, bigint, jsonb, jsonb, uuid, jsonb);
drop function public.forge_load(uuid, uuid, uuid, uuid);
drop function private.same_but(jsonb, jsonb, jsonb, bigint);
drop function private.shift(jsonb, text, bigint);
drop function private.holdings(jsonb);
drop table private.pedlar_buys;
drop table private.pedlar_goods;
drop table private.pedlar_visits;
drop table private.forge_log;
