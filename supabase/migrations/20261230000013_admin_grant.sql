-- 관리자 상점. 새 표 하나와 함수 셋만 더한다. 있던 표와 함수, 캐릭터와 창고의 기록은 바꾸지 않는다.
-- 무엇을 줄 수 있는지는 Edge Function `play`가 정하고, 여기서는 관리자인지 확인하고, 다시 견주고, 한 트랜잭션으로 저장하고 적는다.
-- 되돌리는 방법은 supabase/rollback/admin_grant.sql.

-- 줄 때마다 한 줄. (캐릭터, 요청 번호)는 한 번만 처리한다
create table private.grant_log (
  character_id uuid not null references public.characters (id) on delete cascade,
  request uuid not null,
  -- 받은 관리자. 언제나 그 캐릭터의 주인이다
  owner uuid not null references public.profiles (id) on delete cascade,
  at timestamptz not null default now(),
  item_id text not null,
  count int not null check (count between 1 and 9999),
  -- 저장한 뒤의 캐릭터 rev
  rev int not null,
  primary key (character_id, request)
);
create index on private.grant_log (owner, at desc);
alter table private.grant_log enable row level security;
revoke all on private.grant_log from public, anon, authenticated;

-- 지급품을 뺀 가방. 보통 물건이 함께 바뀌지 않았는지 견줄 때 쓴다
create function private.without_granted(state jsonb) returns jsonb language sql immutable set search_path = '' as $$
  select jsonb_build_object('equipped', state -> 'equipped', 'inventory',
    coalesce((select jsonb_agg(i order by n) from jsonb_array_elements(state -> 'inventory') with ordinality x (i, n) where not coalesce((i ->> 'granted')::boolean, false)), '[]'))
$$;

-- 관리자가 아니면 캐릭터를 읽지도 않고 denied만 알린다. done이면 이미 처리한 요청이다
create function public.grant_load(who uuid, character_id uuid, play_session uuid, request uuid) returns jsonb language plpgsql security definer set search_path = '' as $$
declare got jsonb;
begin
  perform private.member(who);
  if not exists (select 1 from public.profiles p where p.id = who and p.role = 'admin') then return jsonb_build_object('denied', true); end if;
  if not private.spend(who, 'grant', 20, 1) then raise exception 'slow'; end if;
  got := public.play_load(who, character_id, play_session);
  if got ? 'error' then return got; end if;
  return got || jsonb_build_object('done', exists (select 1 from private.grant_log g where g.character_id = grant_load.character_id and g.request = grant_load.request));
end $$;

create function public.grant_commit(who uuid, character_id uuid, play_session uuid, base_rev int, base_seq int, at_ms bigint, new_state jsonb, new_play jsonb, request uuid, item text, amount int) returns text language plpgsql security definer set search_path = '' as $$
declare
  old jsonb;
  saved text;
begin
  perform private.member(who);
  -- 읽은 뒤에 권한을 거두었으면 주지 않는다. 저장이 끝날 때까지 권한이 바뀌지 않게 잠근다.
  perform 1 from public.profiles p where p.id = who and p.role = 'admin' for share;
  if not found then return 'denied'; end if;
  if item is null or amount is null or amount not between 1 and 9999 then raise exception 'form'; end if;
  select c.state into old from public.characters c where c.id = character_id and c.owner = who for update;
  saved := public.play_commit(who, character_id, play_session, base_rev, base_seq, base_seq, at_ms, new_state, new_play, null, null);
  if saved <> 'ok' then return saved; end if;
  -- 늘어난 것은 그 아이템 그만큼뿐이고, 모두 지급품으로 표시되어 있어야 한다. 다른 것은 하나도 바뀌지 않아야 한다.
  if private.holdings(new_state) <> private.shift(private.holdings(old), item || '/0', amount) then raise exception 'unequal'; end if;
  if private.holdings(private.without_granted(new_state)) <> private.holdings(private.without_granted(old)) then raise exception 'unequal'; end if;
  if exists (select 1 from unnest(array['level', 'exp', 'gold', 'equipped', 'attributes', 'skills', 'slots', 'passiveSlots', 'zone']) k where new_state -> k is distinct from old -> k) then raise exception 'unequal'; end if;
  insert into private.grant_log (character_id, request, owner, item_id, count, rev) values (grant_commit.character_id, grant_commit.request, who, item, amount, base_rev + 1);
  return 'ok';
end $$;

revoke execute on function private.without_granted, public.grant_load, public.grant_commit from public, anon, authenticated;
grant execute on function public.grant_load, public.grant_commit to service_role;
