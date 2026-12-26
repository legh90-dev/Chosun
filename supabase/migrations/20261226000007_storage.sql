-- v0.12.0: 계정 공유 창고. 새 표와 함수만 더하며, 있던 표와 캐릭터의 기록은 바꾸지 않는다.
-- 되돌리는 방법은 supabase/rollback/storage.sql.

-- 계정마다 하나. rev는 바뀔 때마다 오르며, 두 캐릭터가 함께 옮기는 것을 가려낸다
create table private.storages (
  owner uuid primary key references public.profiles (id) on delete cascade,
  rev int not null default 0
);

-- 한 줄이 한 칸이다. 주인은 캐릭터가 아니라 계정이다.
-- 뒤에 만들 장마당은 status를 listed로 바꾸어 묶어 두고, 팔리면 owner를 바꾸면 된다. 묶인 칸도 100칸에 들어가므로 판매를 거두면 늘 제자리로 돌아온다
create table private.storage_items (
  -- 장비는 가방으로 나갔다 돌아와도 같은 번호를 쓴다. 같은 번호가 둘일 수 없으므로 복제된 장비는 들어오지 못한다
  id uuid primary key,
  owner uuid not null references private.storages (owner) on delete cascade,
  item_id text not null,
  count int not null check (count between 1 and 9999),
  level int not null default 0 check (level >= 0),
  bound boolean not null default false,
  status text not null default 'stored' check (status in ('stored', 'listed')),
  stored_at timestamptz not null default now()
);
create index on private.storage_items (owner);

-- 옮긴 기록. (계정, 요청 번호)는 한 번만 처리한다
create table private.storage_moves (
  owner uuid not null references public.profiles (id) on delete cascade,
  request uuid not null,
  n int not null,
  at timestamptz not null default now(),
  character_id uuid not null references public.characters (id) on delete cascade,
  kind text not null check (kind in ('in', 'out')),
  item_id text not null,
  count int not null,
  level int not null default 0,
  bound boolean not null default false,
  -- 장비의 고유 번호
  item uuid,
  -- 옮긴 뒤의 캐릭터 rev와 창고 rev. 어느 백업보다 뒤에 옮긴 것인지 가려낸다(20261226000008_recovery.sql)
  rev int not null,
  storage_rev int not null,
  primary key (owner, request, n)
);
create index on private.storage_moves (owner, item_id, at desc);
create index on private.storage_moves (character_id, rev);

-- 계정의 캐릭터 모두와 창고를 같은 때에 떠 둔 것. 창고는 캐릭터 백업(character_backups)에 들어가지 않으므로 따로 둔다
create table private.account_backups (
  id bigint generated always as identity primary key,
  owner uuid not null references public.profiles (id) on delete cascade,
  reason text not null,
  storage_rev int not null,
  -- {characters: [{id, rev, state}], items: [storage_items의 줄]}
  data jsonb not null,
  created_at timestamptz not null default now()
);
create index on private.account_backups (owner, created_at desc);

alter table private.storages enable row level security;
alter table private.storage_items enable row level security;
alter table private.storage_moves enable row level security;
alter table private.account_backups enable row level security;
revoke all on private.storages, private.storage_items, private.storage_moves, private.account_backups from public, anon, authenticated;

-- 한 문장으로 읽으므로 잠그지 않아도 모두 같은 때의 것이다. 옮기는 도중의 모습은 섞이지 않는다
create function private.account_state(who uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'characters', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'rev', c.rev, 'state', c.state) order by c.id) from public.characters c where c.owner = who and c.deleted_at is null), '[]'),
    'items', coalesce((select jsonb_agg(to_jsonb(i) order by i.stored_at, i.id) from private.storage_items i where i.owner = who), '[]'))
$$;
create function private.account_backup(who uuid, why text, at_rev int) returns void language sql security definer set search_path = '' as $$
  insert into private.account_backups (owner, reason, storage_rev, data) values (who, why, at_rev, private.account_state(who))
$$;

create function private.storage_view(who uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'itemId', i.item_id, 'count', i.count, 'enhancementLevel', i.level, 'bound', i.bound, 'listed', i.status = 'listed',
    'inAt', floor(extract(epoch from i.stored_at) * 1000),
    'outAt', coalesce((select floor(extract(epoch from m.at) * 1000) from private.storage_moves m where m.owner = who and m.item_id = i.item_id and m.kind = 'out' order by m.at desc limit 1), 0)
  ) order by i.stored_at, i.id), '[]') from private.storage_items i where i.owner = who
$$;

-- 가방과 창고에 있는 것을 종류마다 더한 수
create function private.tally(state jsonb, who uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_object_agg(t.k, t.n), '{}') from (
    select a.k, sum(a.n) as n from (
      select concat_ws('/', i ->> 'itemId', i ->> 'enhancementLevel', coalesce((i ->> 'bound')::boolean, false)) as k, (i ->> 'count')::bigint as n from jsonb_array_elements(state -> 'inventory') i
      union all
      select concat_ws('/', s.item_id, s.level, s.bound), s.count from private.storage_items s where s.owner = who
    ) a group by a.k) t
$$;

-- 플레이 중인 캐릭터와 그 계정의 창고. done이면 이미 처리한 요청이다
create function public.storage_load(who uuid, character_id uuid, play_session uuid, request uuid) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  got jsonb := public.play_load(who, character_id, play_session);
  base int;
begin
  if got ? 'error' then return got; end if;
  insert into private.storages (owner) values (who) on conflict do nothing;
  -- 여기서 읽는 rev와 목록이 서로 맞도록 잠근다.
  select s.rev into base from private.storages s where s.owner = who for update;
  return got || jsonb_build_object('storage_rev', base, 'storage', private.storage_view(who),
    'done', exists (select 1 from private.storage_moves m where m.owner = who and m.request = storage_load.request));
end $$;

-- 옮긴 결과를 캐릭터와 창고에 한꺼번에 저장한다. 하나라도 어긋나면 모두 없던 일이 된다.
-- change는 {gone: [번호], kept: [칸], moves: [옮긴 것]}
create function public.storage_commit(who uuid, character_id uuid, play_session uuid, base_rev int, base_seq int, at_ms bigint, new_state jsonb, new_play jsonb, storage_rev int, request uuid, change jsonb) returns text language plpgsql security definer set search_path = '' as $$
declare
  old jsonb;
  before jsonb;
  base int;
  saved text;
  r jsonb;
  hit int;
begin
  perform private.member(who);
  if jsonb_array_length(change -> 'moves') = 0 then raise exception 'form'; end if;
  -- 잠그는 차례는 storage_load와 같이 늘 캐릭터 다음이 창고다. 엇갈리면 두 캐릭터가 서로를 기다리다 함께 실패한다.
  select c.state into old from public.characters c where c.id = character_id and c.owner = who for update;
  select s.rev into base from private.storages s where s.owner = who for update;
  if base is distinct from storage_rev then return 'conflict'; end if;
  -- 그날 처음 옮기기 직전에 계정 전체를 백업한다. 오래된 것은 지우되 마지막 셋은 남긴다.
  if not exists (select 1 from private.account_backups b where b.owner = who and b.reason = 'daily' and b.created_at > now() - interval '20 hours') then
    perform private.account_backup(who, 'daily', base);
    delete from private.account_backups b where b.owner = who and b.reason = 'daily' and b.created_at < now() - interval '14 days'
      and b.id not in (select k.id from private.account_backups k where k.owner = who and k.reason = 'daily' order by k.id desc limit 3);
  end if;
  before := private.tally(old, who);
  saved := public.play_commit(who, character_id, play_session, base_rev, base_seq, base_seq, at_ms, new_state, new_play, null, null);
  if saved <> 'ok' then return saved; end if;

  for r in select * from jsonb_array_elements(change -> 'gone') loop
    delete from private.storage_items i where i.id = (r #>> '{}')::uuid and i.owner = who and i.status = 'stored';
    if not found then raise exception 'unequal'; end if;
  end loop;
  for r in select * from jsonb_array_elements(change -> 'kept') loop
    insert into private.storage_items as i (id, owner, item_id, count, level, bound, stored_at)
      values ((r ->> 'id')::uuid, who, r ->> 'itemId', (r ->> 'count')::int, (r ->> 'enhancementLevel')::int, (r ->> 'bound')::boolean, to_timestamp((r ->> 'inAt')::bigint / 1000.0))
      on conflict on constraint storage_items_pkey do update set count = excluded.count, stored_at = excluded.stored_at
        where i.owner = who and i.status = 'stored' and i.item_id = excluded.item_id and i.level = excluded.level and i.bound = excluded.bound;
    get diagnostics hit = row_count;
    if hit <> 1 then raise exception 'unequal'; end if;
  end loop;

  -- 옮기기만 했으므로 가방과 창고를 더한 수는 그대로여야 하고, 다른 성장도 바뀌지 않아야 한다.
  if private.tally(new_state, who) <> before then raise exception 'unequal'; end if;
  if exists (select 1 from unnest(array['level', 'exp', 'gold', 'equipped', 'attributes']) k where new_state -> k is distinct from old -> k) then raise exception 'unequal'; end if;
  if (select count(*) from private.storage_items i where i.owner = who) > 100 then raise exception 'storage_full'; end if;

  insert into private.storage_moves (owner, request, n, character_id, kind, item_id, count, level, bound, item, rev, storage_rev)
    select who, storage_commit.request, m.n, storage_commit.character_id, m.v ->> 'kind', m.v ->> 'itemId', (m.v ->> 'count')::int, (m.v ->> 'enhancementLevel')::int, (m.v ->> 'bound')::boolean, (m.v ->> 'item')::uuid, base_rev + 1, base + 1
    from jsonb_array_elements(change -> 'moves') with ordinality m (v, n);
  update private.storages s set rev = base + 1 where s.owner = who;
  return 'ok';
end $$;

revoke execute on function private.account_state, private.account_backup, private.storage_view, private.tally, public.storage_load, public.storage_commit from public, anon, authenticated;
grant execute on function public.storage_load, public.storage_commit to service_role;
