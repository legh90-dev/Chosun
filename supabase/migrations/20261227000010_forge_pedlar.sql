-- v0.14.0 4단계: 장비 강화와 보따리상 공통 상점. 새 표와 함수만 더하며, 있던 표와 캐릭터의 기록은 바꾸지 않는다.
-- 확률과 상품은 Edge Function `play`가 게임과 같은 규칙으로 정하고, 이 함수들은 잠그고, 다시 견주고, 한 트랜잭션으로 저장한다.
-- 되돌리는 방법은 supabase/rollback/forge_pedlar.sql.

-- 강화를 한 번 두드릴 때마다 한 줄. (캐릭터, 요청 번호)는 한 번만 처리한다
create table private.forge_log (
  character_id uuid not null references public.characters (id) on delete cascade,
  request uuid not null,
  owner uuid not null references public.profiles (id) on delete cascade,
  at timestamptz not null default now(),
  item_id text not null,
  from_level int not null check (from_level between 0 and 9),
  to_level int not null,
  success boolean not null,
  chance real not null,
  -- 뽑은 수. chance보다 작으면 성공이다
  roll real not null,
  gold bigint not null check (gold > 0),
  iron int not null check (iron > 0),
  -- 저장한 뒤의 캐릭터 rev
  rev int not null,
  check (to_level = from_level + (case when success then 1 else 0 end)),
  primary key (character_id, request)
);
create index on private.forge_log (character_id, at desc);
create index on private.forge_log (owner);

-- 입고 한 번. 처음 본 사람의 요청이 한 줄을 넣고, 그 뒤로는 모두 같은 것을 본다
create table private.pedlar_visits (
  period bigint primary key,
  opened_at timestamptz not null default now()
);
create table private.pedlar_goods (
  period bigint not null references private.pedlar_visits (period) on delete cascade,
  slot int not null check (slot between 1 and 20),
  item_id text not null,
  price bigint not null check (price > 0),
  total int not null check (total between 1 and 999),
  -- 어떤 경우에도 있는 것보다 많이 팔 수 없다
  sold int not null default 0 check (sold between 0 and total),
  each_limit int not null check (each_limit between 1 and 999),
  primary key (period, slot)
);
-- 산 기록. (캐릭터, 요청 번호)는 한 번만 처리한다
create table private.pedlar_buys (
  character_id uuid not null references public.characters (id) on delete cascade,
  request uuid not null,
  owner uuid not null references public.profiles (id) on delete cascade,
  at timestamptz not null default now(),
  period bigint not null,
  slot int not null,
  item_id text not null,
  count int not null check (count > 0),
  price bigint not null,
  rev int not null,
  primary key (character_id, request),
  foreign key (period, slot) references private.pedlar_goods (period, slot)
);
create index on private.pedlar_buys (period, slot, owner);
create index on private.pedlar_buys (owner);

alter table private.forge_log enable row level security;
alter table private.pedlar_visits enable row level security;
alter table private.pedlar_goods enable row level security;
alter table private.pedlar_buys enable row level security;
revoke all on private.forge_log, private.pedlar_visits, private.pedlar_goods, private.pedlar_buys from public, anon, authenticated;

-- 가방과 장착 칸에 가진 것을 종류와 강화 단계마다 더한 수
create function private.holdings(state jsonb) returns jsonb language sql immutable set search_path = '' as $$
  select coalesce(jsonb_object_agg(t.k, t.n), '{}') from (
    select concat_ws('/', i ->> 'itemId', coalesce(i ->> 'enhancementLevel', '0')) as k, sum((i ->> 'count')::bigint) as n from (
      select v as i from jsonb_array_elements(state -> 'inventory') x (v)
      union all
      select v from jsonb_each(state -> 'equipped') w (s, v) where jsonb_typeof(v) = 'object'
    ) a group by 1) t
$$;
-- 가진 수에 by를 더한다. 0이 되면 지우고, 모자라면 멈춘다
create function private.shift(held jsonb, k text, by bigint) returns jsonb language plpgsql immutable set search_path = '' as $$
declare n bigint := coalesce((held ->> k)::bigint, 0) + by;
begin
  if n < 0 then raise exception 'unequal'; end if;
  return case when n = 0 then held - k else held || jsonb_build_object(k, n) end;
end $$;
-- 골드와 want에 적은 것 말고는 바뀌지 않았어야 한다. 서버 함수의 셈이 틀리면 저장하지 않는다
create function private.same_but(old jsonb, new jsonb, want jsonb, paid bigint) returns void language plpgsql immutable set search_path = '' as $$
begin
  if paid <= 0 or (new ->> 'gold')::bigint <> (old ->> 'gold')::bigint - paid or (new ->> 'gold')::bigint < 0 then raise exception 'unequal'; end if;
  if private.holdings(new) <> want then raise exception 'unequal'; end if;
  if exists (select 1 from unnest(array['level', 'exp', 'attributes', 'skills', 'slots', 'passiveSlots', 'zone']) k where new -> k is distinct from old -> k) then raise exception 'unequal'; end if;
end $$;

-- --- 강화 ---
-- done이 있으면 이미 처리한 요청의 결과다
create function public.forge_load(who uuid, character_id uuid, play_session uuid, request uuid) returns jsonb language plpgsql security definer set search_path = '' as $$
declare got jsonb := public.play_load(who, character_id, play_session);
begin
  if got ? 'error' then return got; end if;
  return got || jsonb_build_object('done', (select jsonb_build_object('itemId', f.item_id, 'from', f.from_level, 'to', f.to_level, 'success', f.success)
    from private.forge_log f where f.character_id = forge_load.character_id and f.request = forge_load.request));
end $$;

-- attempt는 src/systems/forge.ts의 ForgeTry
create function public.forge_commit(who uuid, character_id uuid, play_session uuid, base_rev int, base_seq int, at_ms bigint, new_state jsonb, new_play jsonb, request uuid, attempt jsonb) returns text language plpgsql security definer set search_path = '' as $$
declare
  old jsonb;
  want jsonb;
  item text := attempt ->> 'itemId';
  won boolean := (attempt ->> 'success')::boolean;
  saved text;
begin
  perform private.member(who);
  select c.state into old from public.characters c where c.id = character_id and c.owner = who for update;
  saved := public.play_commit(who, character_id, play_session, base_rev, base_seq, base_seq, at_ms, new_state, new_play, null, null);
  if saved <> 'ok' then return saved; end if;
  if won <> ((attempt ->> 'roll')::float8 < (attempt ->> 'chance')::float8) then raise exception 'unequal'; end if;
  want := private.shift(private.holdings(old), 'starIron/0', -(attempt ->> 'iron')::int);
  if won then want := private.shift(private.shift(want, concat_ws('/', item, attempt ->> 'from'), -1), concat_ws('/', item, attempt ->> 'to'), 1); end if;
  perform private.same_but(old, new_state, want, (attempt ->> 'gold')::bigint);
  insert into private.forge_log (character_id, request, owner, item_id, from_level, to_level, success, chance, roll, gold, iron, rev)
    values (forge_commit.character_id, forge_commit.request, who, item, (attempt ->> 'from')::int, (attempt ->> 'to')::int, won, (attempt ->> 'chance')::real, (attempt ->> 'roll')::real, (attempt ->> 'gold')::bigint, (attempt ->> 'iron')::int, base_rev + 1);
  return 'ok';
end $$;

-- --- 보따리상 ---
create function private.pedlar_view(who uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  with t as (select floor(extract(epoch from now()) * 1000)::bigint as ms, floor(extract(epoch from now()) / 21600)::bigint as period)
  select jsonb_build_object('period', t.period, 'now', t.ms, 'next', (t.period + 1) * 21600000,
    'goods', (select case when count(*) > 0 then jsonb_agg(jsonb_build_object('slot', g.slot, 'itemId', g.item_id, 'price', g.price, 'total', g.total, 'left', g.total - g.sold, 'each', g.each_limit,
      'mine', coalesce((select sum(b.count) from private.pedlar_buys b where b.period = g.period and b.slot = g.slot and b.owner = who), 0)) order by g.slot) end
      from private.pedlar_goods g where g.period = t.period))
  from t
$$;
-- goods가 null이면 이번 입고를 아직 아무도 열지 않은 것이다
create function public.pedlar_view(who uuid) returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform private.member(who);
  if not private.spend(who, 'pedlar', 15, 0.5) then raise exception 'slow'; end if;
  return private.pedlar_view(who);
end $$;
-- 이번 입고의 상품을 적는다. 여럿이 함께 열어도 먼저 적힌 것만 남고, 적힌 뒤에는 바뀌지 않는다
create function public.pedlar_open(who uuid, new_period bigint, goods jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform private.member(who);
  if new_period = floor(extract(epoch from now()) / 21600)::bigint then
    insert into private.pedlar_visits (period) values (new_period) on conflict do nothing;
    if found then
      insert into private.pedlar_goods (period, slot, item_id, price, total, each_limit)
        select new_period, (g ->> 'slot')::int, g ->> 'itemId', (g ->> 'price')::bigint, (g ->> 'total')::int, (g ->> 'each')::int from jsonb_array_elements(goods) g;
    end if;
  end if;
  return private.pedlar_view(who);
end $$;

create function public.pedlar_load(who uuid, character_id uuid, play_session uuid, request uuid) returns jsonb language plpgsql security definer set search_path = '' as $$
declare got jsonb := public.play_load(who, character_id, play_session);
begin
  if got ? 'error' then return got; end if;
  return got || jsonb_build_object('pedlar', private.pedlar_view(who),
    'done', exists (select 1 from private.pedlar_buys b where b.character_id = pedlar_load.character_id and b.request = pedlar_load.request));
end $$;

-- 상품의 줄을 잠그고 남은 수를 다시 본 뒤 판다. 여럿이 함께 사도 한 사람씩 차례로 처리된다
create function public.pedlar_commit(who uuid, character_id uuid, play_session uuid, base_rev int, base_seq int, at_ms bigint, new_state jsonb, new_play jsonb, request uuid, buy_period bigint, buy_slot int, buy_count int) returns text language plpgsql security definer set search_path = '' as $$
declare
  old jsonb;
  g private.pedlar_goods;
  saved text;
begin
  perform private.member(who);
  if buy_count is null or buy_count < 1 then raise exception 'form'; end if;
  -- 잠그는 차례는 늘 캐릭터 다음이 상품이다.
  select c.state into old from public.characters c where c.id = character_id and c.owner = who for update;
  -- 같은 요청이 겹쳐 와 먼저 온 것이 끝났으면, 다시 읽어 그 결과를 알리게 한다.
  if exists (select 1 from private.pedlar_buys b where b.character_id = pedlar_commit.character_id and b.request = pedlar_commit.request) then return 'conflict'; end if;
  select * into g from private.pedlar_goods x where x.period = buy_period and x.slot = buy_slot for update;
  if g.item_id is null or buy_period <> floor(extract(epoch from now()) / 21600)::bigint then return 'closed'; end if;
  if g.sold + buy_count > g.total then return 'sold_out'; end if;
  if buy_count + coalesce((select sum(b.count) from private.pedlar_buys b where b.period = buy_period and b.slot = buy_slot and b.owner = who), 0) > g.each_limit then return 'limit'; end if;
  saved := public.play_commit(who, character_id, play_session, base_rev, base_seq, base_seq, at_ms, new_state, new_play, null, null);
  if saved <> 'ok' then return saved; end if;
  perform private.same_but(old, new_state, private.shift(private.holdings(old), g.item_id || '/0', buy_count), g.price * buy_count);
  update private.pedlar_goods x set sold = x.sold + buy_count where x.period = buy_period and x.slot = buy_slot;
  insert into private.pedlar_buys (character_id, request, owner, period, slot, item_id, count, price, rev)
    values (pedlar_commit.character_id, pedlar_commit.request, who, buy_period, buy_slot, g.item_id, buy_count, g.price, base_rev + 1);
  return 'ok';
end $$;

revoke execute on function private.holdings, private.shift, private.same_but, private.pedlar_view, public.forge_load, public.forge_commit, public.pedlar_view, public.pedlar_open, public.pedlar_load, public.pedlar_commit from public, anon, authenticated;
grant execute on function public.forge_load, public.forge_commit, public.pedlar_view, public.pedlar_open, public.pedlar_load, public.pedlar_commit to service_role;
