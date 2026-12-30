-- 관리자의 무공 시험. 새 표 둘과 함수 셋만 더한다. 있던 표와 함수, 캐릭터의 기록은 바꾸지 않는다.
-- **아직 운영에 적용하지 않았다.** 파일과 시험용 DB에만 있다. 되돌리는 방법은 supabase/rollback/admin_arts.sql.
-- 무엇을 어떻게 바꿀지는 Edge Function `play`가 정하고, 여기서는 관리자인지, 시험 캐릭터인지, 그 무공만 바뀌었는지 다시 확인한다.

-- 시험 캐릭터. kept는 시험을 시작할 때 떠 둔 무공 기록이고, 시험을 끝내면 그대로 되돌린다
create table private.art_tests (
  character_id uuid primary key references public.characters (id) on delete cascade,
  owner uuid not null references public.profiles (id) on delete cascade,
  at timestamptz not null default now(),
  kept jsonb not null
);
-- 바꿀 때마다 한 줄. (캐릭터, 요청 번호)는 한 번만 처리한다. before는 바꾸기 전의 무공 기록이다
create table private.art_log (
  character_id uuid not null references public.characters (id) on delete cascade,
  request uuid not null,
  owner uuid not null references public.profiles (id) on delete cascade,
  at timestamptz not null default clock_timestamp(),
  action text not null check (action in ('begin', 'end', 'learn', 'forget', 'stage')),
  skill text,
  from_stage int not null check (from_stage between 0 and 10),
  to_stage int not null check (to_stage between 0 and 10),
  before jsonb not null,
  rev int not null,
  primary key (character_id, request)
);
create index on private.art_log (character_id, at desc);
create index on private.art_log (owner);
create index on private.art_tests (owner);
alter table private.art_tests enable row level security;
alter table private.art_log enable row level security;
revoke all on private.art_tests, private.art_log from public, anon, authenticated;

-- 기록에서 무공에 딸린 것만. src/systems/artsAdmin.ts의 ART_KEYS와 같아야 한다
create function private.art_part(state jsonb) returns jsonb language sql immutable set search_path = '' as $$
  select coalesce(jsonb_object_agg(k, state -> k) filter (where state ? k), '{}') from unnest(array['skills', 'slots', 'passiveSlots', 'arts']) k
$$;

-- 관리자가 아니면 캐릭터를 읽지도 않고 denied만 알린다. done이면 이미 처리한 요청이다
create function public.arts_load(who uuid, character_id uuid, play_session uuid, request uuid) returns jsonb language plpgsql security definer set search_path = '' as $$
declare got jsonb;
begin
  perform private.member(who);
  if not exists (select 1 from public.profiles p where p.id = who and p.role = 'admin') then return jsonb_build_object('denied', true); end if;
  if not private.spend(who, 'arts', 20, 1) then raise exception 'slow'; end if;
  got := public.play_load(who, character_id, play_session);
  if got ? 'error' then return got; end if;
  return got || jsonb_build_object(
    'done', exists (select 1 from private.art_log l where l.character_id = arts_load.character_id and l.request = arts_load.request),
    'test', (select jsonb_build_object('at', floor(extract(epoch from t.at) * 1000), 'kept', t.kept) from private.art_tests t where t.character_id = arts_load.character_id),
    'log', (select coalesce(jsonb_agg(jsonb_build_object('at', floor(extract(epoch from x.at) * 1000), 'action', x.action, 'skill', x.skill, 'from', x.from_stage, 'to', x.to_stage) order by x.at desc), '[]')
      from (select * from private.art_log l where l.character_id = arts_load.character_id order by l.at desc limit 30) x));
end $$;

create function public.arts_commit(who uuid, character_id uuid, play_session uuid, base_rev int, base_seq int, at_ms bigint, new_state jsonb, new_play jsonb, request uuid, act text, art text, from_stage int, to_stage int) returns text language plpgsql security definer set search_path = '' as $$
declare
  old jsonb;
  held jsonb;
  saved text;
  was jsonb;
  will jsonb;
begin
  perform private.member(who);
  -- 읽은 뒤에 권한을 거두었으면 바꾸지 않는다. 저장이 끝날 때까지 권한이 바뀌지 않게 잠근다.
  perform 1 from public.profiles p where p.id = who and p.role = 'admin' for share;
  if not found then return 'denied'; end if;
  if act is null or act not in ('begin', 'end', 'learn', 'forget', 'stage') or (act in ('learn', 'forget', 'stage')) <> (art is not null) then raise exception 'form'; end if;
  -- 남의 캐릭터는 읽히지 않고, 아래의 play_commit도 받지 않는다.
  select c.state into old from public.characters c where c.id = character_id and c.owner = who for update;
  select t.kept into held from private.art_tests t where t.character_id = arts_commit.character_id for update;
  saved := public.play_commit(who, character_id, play_session, base_rev, base_seq, base_seq, at_ms, new_state, new_play, null, null);
  if saved <> 'ok' then return saved; end if;
  -- 시험 캐릭터가 아니면 시작 말고는 아무것도 할 수 없다.
  if (act = 'begin') <> (held is null) then raise exception 'form'; end if;
  was := private.art_part(old);
  will := private.art_part(new_state);
  -- 무공이 아닌 것은 하나도 바뀌지 않아야 한다.
  if (new_state - array['skills', 'slots', 'passiveSlots', 'arts']) is distinct from (old - array['skills', 'slots', 'passiveSlots', 'arts']) then raise exception 'unequal'; end if;
  if act = 'begin' then
    if will <> was then raise exception 'unequal'; end if;
    insert into private.art_tests (character_id, owner, kept) values (arts_commit.character_id, who, was);
  elsif act = 'end' then
    if will <> held then raise exception 'unequal'; end if;
    delete from private.art_tests t where t.character_id = arts_commit.character_id;
  else
    -- 고른 무공 하나만 바뀌어야 한다.
    if ((will -> 'skills') - art) is distinct from ((was -> 'skills') - art) or (coalesce(will -> 'arts', '{}') - art) <> (coalesce(was -> 'arts', '{}') - art)
      or (will -> 'passiveSlots') is distinct from (was -> 'passiveSlots') then raise exception 'unequal'; end if;
    if act <> 'forget' and (will -> 'slots') is distinct from (was -> 'slots') then raise exception 'unequal'; end if;
    if act = 'stage' and (will -> 'skills') is distinct from (was -> 'skills') then raise exception 'unequal'; end if;
  end if;
  insert into private.art_log (character_id, request, owner, action, skill, from_stage, to_stage, before, rev)
    values (arts_commit.character_id, arts_commit.request, who, act, art, arts_commit.from_stage, arts_commit.to_stage, was, base_rev + 1);
  return 'ok';
end $$;

revoke execute on function private.art_part, public.arts_load, public.arts_commit from public, anon, authenticated;
grant execute on function public.arts_load, public.arts_commit to service_role;
