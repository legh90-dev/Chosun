-- market.sql을 먼저 되돌린 뒤에 실행한다.
-- 20261226000008_recovery.sql을 되돌린다. storage.sql보다 먼저 실행한다.
-- 주의: 처음의 복원 함수는 창고를 모른다. 창고에 물건이 오간 뒤에 이것으로 되살리면 아이템이 늘거나 사라질 수 있다.
drop function public.admin_restore_account(bigint);
create or replace function public.admin_restore_character(backup_id bigint) returns void language plpgsql security definer set search_path = '' as $$
declare
  b public.character_backups;
  c public.characters;
begin
  perform private.admin();
  select * into b from public.character_backups where id = backup_id;
  if b.id is null then raise exception 'missing'; end if;
  select * into c from public.characters where id = b.character_id for update;
  perform private.backup(c, 'restore');
  update public.characters set state = b.state || jsonb_build_object('name', c.name), level = (b.state ->> 'level')::int, gold = (b.state ->> 'gold')::bigint,
    rev = c.rev + 1, session = null, deleted_at = null, saved_at = now() where id = c.id;
exception when unique_violation then raise exception 'duplicate';
end $$;
drop function private.take_out(jsonb, text, int, boolean, uuid, int);
