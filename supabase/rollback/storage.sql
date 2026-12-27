-- 20261226000007_storage.sql을 되돌린다. 캐릭터의 기록은 바꾸지 않는다. recovery.sql을 먼저 실행한다.
-- 창고에 물건이 남아 있으면 멈춘다. 먼저 이용자가 꺼내게 하거나 private.storage_items를 따로 보관한 뒤 지운다.
do $$ begin
  if exists (select 1 from private.storage_items) then raise exception '창고에 아이템이 남아 있어 멈춥니다'; end if;
end $$;
drop function public.storage_commit(uuid, uuid, uuid, int, int, bigint, jsonb, jsonb, int, uuid, jsonb);
drop function public.storage_load(uuid, uuid, uuid, uuid);
drop function private.tally(jsonb, uuid);
drop function private.storage_view(uuid);
drop function private.account_backup(uuid, text, int);
drop function private.account_state(uuid);
drop table private.account_backups;
drop table private.storage_moves;
drop table private.storage_items;
drop table private.storages;
