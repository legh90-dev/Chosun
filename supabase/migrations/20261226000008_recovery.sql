-- v0.12.0: 창고를 쓴 뒤에도 아이템이 늘거나 사라지지 않게 되살린다. 있던 표와 캐릭터의 기록은 바꾸지 않는다.
-- 되돌리는 방법은 supabase/rollback/recovery.sql.
--
-- 캐릭터만 되살리기: 백업 때의 가방에, 그 뒤 창고와 주고받은 것을 더하고 뺀다. 주고받은 것은 창고와 다른 캐릭터에게 이미 일어난 일이기 때문이다.
-- 계정 되살리기: 모든 캐릭터와 창고를 같은 때로 되돌리고, 없던 일이 된 이동은 거꾸로 적는다.
-- 어느 쪽이든 '옮긴 기록을 모두 더하면 지금의 창고'가 지켜지므로, 여러 번 되살리거나 다시 무를 수 있다.

-- 가방에서 need개를 뺀 것과 빼지 못한 수. 장비는 고유 번호가 같은 것을, 없으면 아직 번호가 없는 같은 장비를 뺀다
create function private.take_out(inventory jsonb, item_id text, lvl int, is_bound boolean, gear uuid, need int) returns jsonb language plpgsql immutable set search_path = '' as $$
declare
  bag jsonb := inventory;
  rest jsonb;
  e jsonb;
  n int;
  by_id boolean;
begin
  foreach by_id in array array[true, false] loop
    rest := '[]';
    for e in select v from jsonb_array_elements(bag) with ordinality x (v, k) order by k loop
      if need > 0 and e ->> 'itemId' = item_id and coalesce((e ->> 'enhancementLevel')::int, 0) = lvl and coalesce((e ->> 'bound')::boolean, false) = is_bound
        and (case when by_id then (e ->> 'id')::uuid is not distinct from gear else e ->> 'id' is null end) then
        n := least(need, (e ->> 'count')::int);
        need := need - n;
        if (e ->> 'count')::int = n then continue; end if;
        e := e || jsonb_build_object('count', (e ->> 'count')::int - n);
      end if;
      rest := rest || jsonb_build_array(e);
    end loop;
    bag := rest;
  end loop;
  return jsonb_build_object('bag', bag, 'left', need);
end $$;

-- 관리자: 캐릭터 하나를 남겨 둔 기록으로 되돌린다. 지금 기록도 먼저 남기고, 지운 캐릭터는 되살린다.
-- 백업 뒤에 얻은 것을 창고에 넣었다면 창고에서 거둔다. 다른 캐릭터가 이미 가져가 거둘 수 없으면 storage_short로 멈춘다.
create or replace function public.admin_restore_character(backup_id bigint) returns void language plpgsql security definer set search_path = '' as $$
declare
  b public.character_backups;
  c public.characters;
  base int;
  m record;
  s private.storage_items;
  got jsonb;
  bag jsonb;
  worn jsonb;
  slot text;
  need int;
  n int;
  low int;
  k int := 0;
  request uuid := gen_random_uuid();
begin
  perform private.admin();
  select * into b from public.character_backups where id = backup_id;
  if b.id is null then raise exception 'missing'; end if;
  -- 잠그는 차례는 storage_commit과 같이 캐릭터 다음이 창고다.
  select * into c from public.characters where id = b.character_id for update;
  insert into private.storages (owner) values (c.owner) on conflict do nothing;
  select t.rev into base from private.storages t where t.owner = c.owner for update;
  perform private.backup(c, 'restore');
  perform private.account_backup(c.owner, 'restore', base);
  bag := b.state -> 'inventory';
  worn := b.state -> 'equipped';
  low := (select least(0, min((v ->> 'uid')::int)) from (select jsonb_array_elements(bag) v union all select v from jsonb_each(worn) w (key, v) where jsonb_typeof(v) = 'object') u);

  for m in
    select v.item_id, v.level, v.bound, v.item, sum(case v.kind when 'out' then v.count else -v.count end)::int as net, max(v.count) as most
    from private.storage_moves v where v.character_id = c.id and v.rev > b.rev group by 1, 2, 3, 4 having sum(case v.kind when 'out' then v.count else -v.count end) <> 0
  loop
    need := m.net;
    -- 꺼내 온 것을 더한다. 한 번에 옮긴 수는 한 칸을 넘지 않는다.
    while need > 0 loop
      n := least(need, m.most);
      low := low - 1;
      bag := bag || jsonb_build_array(jsonb_strip_nulls(jsonb_build_object('uid', low, 'itemId', m.item_id, 'count', n, 'enhancementLevel', m.level, 'bound', case when m.bound then true end, 'id', m.item)));
      need := need - n;
    end loop;
    if need = 0 then continue; end if;
    -- 넣은 것을 뺀다. 백업 때는 차고 있던 것일 수도 있다.
    got := private.take_out(bag, m.item_id, m.level, m.bound, m.item, -need);
    bag := got -> 'bag';
    need := (got ->> 'left')::int;
    for slot in select key from jsonb_each(worn) loop
      exit when need = 0;
      if jsonb_typeof(worn -> slot) <> 'object' then continue; end if;
      got := private.take_out(jsonb_build_array(worn -> slot), m.item_id, m.level, m.bound, m.item, need);
      if (got ->> 'left')::int < need then worn := worn || jsonb_build_object(slot, null); end if;
      need := (got ->> 'left')::int;
    end loop;
    if need = 0 then continue; end if;
    -- 백업 때는 없던 것이다. 그것을 얻은 일이 없던 일이 되므로 창고에서 거둔다.
    k := k + 1;
    insert into private.storage_moves (owner, request, n, character_id, kind, item_id, count, level, bound, item, rev, storage_rev)
      values (c.owner, request, k, c.id, 'out', m.item_id, need, m.level, m.bound, m.item, c.rev + 1, base + 1);
    for s in select * from private.storage_items i where i.owner = c.owner and i.status = 'stored' and i.item_id = m.item_id and i.level = m.level and i.bound = m.bound and (m.item is null or i.id = m.item) order by i.stored_at desc loop
      exit when need = 0;
      n := least(need, s.count);
      need := need - n;
      if n = s.count then delete from private.storage_items i where i.id = s.id; else update private.storage_items i set count = i.count - n where i.id = s.id; end if;
    end loop;
    if need > 0 then raise exception 'storage_short' using detail = concat_ws(' ', m.item_id, need); end if;
  end loop;

  if jsonb_array_length(bag) > 300 then raise exception 'bag_full'; end if;
  if k > 0 then update private.storages t set rev = base + 1 where t.owner = c.owner; end if;
  update public.characters set state = b.state || jsonb_build_object('name', c.name, 'inventory', bag, 'equipped', worn), level = (b.state ->> 'level')::int, gold = (b.state ->> 'gold')::bigint,
    rev = c.rev + 1, session = null, deleted_at = null, saved_at = now() where id = c.id;
exception when unique_violation then raise exception 'duplicate';
end $$;

-- 관리자: 계정의 캐릭터 모두와 창고를 백업한 때로 함께 되돌린다. 지금 것도 먼저 남긴다.
create function public.admin_restore_account(backup_id bigint) returns void language plpgsql security definer set search_path = '' as $$
declare
  b private.account_backups;
  c public.characters;
  base int;
  one jsonb;
  request uuid := gen_random_uuid();
begin
  perform private.admin();
  select * into b from private.account_backups where id = backup_id;
  if b.id is null then raise exception 'missing'; end if;
  perform 1 from public.characters x where x.owner = b.owner order by x.id for update;
  select t.rev into base from private.storages t where t.owner = b.owner for update;
  -- 그 뒤에 생긴 캐릭터가 창고를 썼으면, 창고만 되돌렸을 때 가진 것이 겹친다.
  if exists (select 1 from private.storage_moves m where m.owner = b.owner and m.storage_rev > b.storage_rev
    and m.character_id not in (select (x ->> 'id')::uuid from jsonb_array_elements(b.data -> 'characters') x)) then raise exception 'new_character'; end if;
  -- 장마당에 올린 것은 다른 계정과 얽혀 있을 수 있다.
  if exists (select 1 from private.storage_items i where i.owner = b.owner and i.status <> 'stored')
    or exists (select 1 from jsonb_array_elements(b.data -> 'items') x where x ->> 'status' <> 'stored') then raise exception 'listed'; end if;
  perform private.account_backup(b.owner, 'restore', base);

  insert into private.storage_moves (owner, request, n, character_id, kind, item_id, count, level, bound, item, rev, storage_rev)
    select b.owner, request, row_number() over (), t.id, case when t.net > 0 then 'out' else 'in' end, t.item_id, abs(t.net), t.level, t.bound, t.item, t.rev + 1, base + 1
    from (select x.id, x.rev, m.item_id, m.level, m.bound, m.item, sum(case m.kind when 'in' then m.count else -m.count end)::int as net
      from private.storage_moves m join public.characters x on x.id = m.character_id
      where m.owner = b.owner and m.storage_rev > b.storage_rev group by 1, 2, 3, 4, 5, 6) t where t.net <> 0;
  delete from private.storage_items i where i.owner = b.owner;
  insert into private.storage_items select r.* from jsonb_populate_recordset(null::private.storage_items, b.data -> 'items') r;
  update private.storages t set rev = base + 1 where t.owner = b.owner;

  for one in select * from jsonb_array_elements(b.data -> 'characters') loop
    select * into c from public.characters x where x.id = (one ->> 'id')::uuid;
    if c.id is null then raise exception 'missing'; end if;
    perform private.backup(c, 'restore');
    update public.characters x set state = (one -> 'state') || jsonb_build_object('name', c.name), level = (one #>> '{state,level}')::int, gold = (one #>> '{state,gold}')::bigint,
      rev = c.rev + 1, session = null, deleted_at = null, saved_at = now() where x.id = c.id;
  end loop;
exception when unique_violation then raise exception 'duplicate';
end $$;

revoke execute on function private.take_out, public.admin_restore_character, public.admin_restore_account from public, anon, authenticated;
grant execute on function public.admin_restore_character, public.admin_restore_account to authenticated;
