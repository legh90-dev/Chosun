-- v0.10.0 Phase 2: 성장 기록을 서버가 정한다.
-- 계산은 Edge Function `play`가 게임과 같은 규칙으로 하고, 이 함수들은 잠그고, 확인하고, 한 트랜잭션으로 저장한다.
-- 모두 서버 전용 키로만 부를 수 있다. who는 play가 로그인 표에서 확인한 사람이다.

-- 접속하는 동안의 서버 기억. 캐릭터마다 하나
create table private.play_sessions (
  character_id uuid primary key references public.characters (id) on delete cascade,
  session uuid not null,
  -- 마지막으로 처리한 보고의 번호. 같은 번호는 다시 처리하지 않는다
  seq int not null default 0,
  play jsonb not null check (octet_length(play::text) < 131072),
  last_at timestamptz not null default now()
);

-- 보고마다 무엇이 얼마나 바뀌었는지. (캐릭터, 접속, 번호)가 요청 ID이며 한 번만 들어간다
create table private.play_log (
  id bigint generated always as identity primary key,
  character_id uuid not null references public.characters (id) on delete cascade,
  session uuid not null,
  seq int not null,
  at timestamptz not null default now(),
  before jsonb not null,
  after jsonb not null,
  changes jsonb not null,
  unique (character_id, session, seq)
);
create index on private.play_log (at);

-- 받지 않은 것과 까닭
create table private.play_rejects (
  id bigint generated always as identity primary key,
  who uuid not null,
  character_id uuid,
  session uuid,
  seq int,
  at timestamptz not null default now(),
  why text not null,
  detail text not null default ''
);
create index on private.play_rejects (at);
create index on private.play_rejects (who, at);

-- 요청 빈도 제한
create table private.throttle (
  who uuid not null,
  name text not null,
  tokens real not null,
  at timestamptz not null default now(),
  primary key (who, name)
);
alter table private.play_sessions enable row level security;
alter table private.play_log enable row level security;
alter table private.play_rejects enable row level security;
alter table private.throttle enable row level security;
revoke all on private.play_sessions, private.play_log, private.play_rejects, private.throttle from public, anon, authenticated;

create function private.member(who uuid) returns void language plpgsql stable security definer set search_path = '' as $$
declare off boolean;
begin
  select suspended into off from public.profiles where id = who;
  if off is null then raise exception 'not_member'; end if;
  if off then raise exception 'suspended'; end if;
end $$;

-- 한꺼번에 burst번까지, 그 뒤로는 초마다 per_sec번. 넘으면 false
create function private.spend(person uuid, what text, burst real, per_sec real) returns boolean language plpgsql security definer set search_path = '' as $$
declare left_now real;
begin
  insert into private.throttle (who, name, tokens) values (person, what, burst) on conflict do nothing;
  select least(burst, t.tokens + per_sec * extract(epoch from now() - t.at)::real) into left_now from private.throttle t where t.who = person and t.name = what for update;
  update private.throttle t set tokens = left_now - (case when left_now >= 1 then 1 else 0 end), at = now() where t.who = person and t.name = what;
  return left_now >= 1;
end $$;

-- 캐릭터에 들어간다. 하루 한 번 백업하고 새 접속 번호를 준다. 앞의 기기는 이때부터 보고할 수 없다.
create function public.play_enter(who uuid, character_id uuid) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  c public.characters;
  p private.play_sessions;
  token uuid := gen_random_uuid();
begin
  perform private.member(who);
  if not private.spend(who, 'enter', 6, 0.2) then return jsonb_build_object('error', 'slow'); end if;
  c := private.mine(who, character_id);
  if not exists (select 1 from public.character_backups b where b.character_id = c.id and b.reason = 'daily' and b.created_at > now() - interval '20 hours') then
    perform private.backup(c, 'daily');
    delete from public.character_backups b where b.character_id = c.id and b.reason = 'daily' and b.created_at < now() - interval '14 days'
      and b.id not in (select k.id from public.character_backups k where k.character_id = c.id and k.reason = 'daily' order by k.id desc limit 3);
    delete from private.play_log where at < now() - interval '14 days';
    delete from private.play_rejects where at < now() - interval '30 days';
  end if;
  update public.characters set session = token where id = c.id;
  select * into p from private.play_sessions s where s.character_id = c.id;
  return jsonb_build_object('session', token, 'rev', c.rev, 'state', c.state, 'play', p.play, 'now', floor(extract(epoch from now()) * 1000));
end $$;

-- 보고를 처리하기 전의 기록
create function public.play_load(who uuid, character_id uuid, play_session uuid) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  c public.characters;
  p private.play_sessions;
begin
  perform private.member(who);
  if not private.spend(who, 'report', 20, 1) then return jsonb_build_object('error', 'slow'); end if;
  c := private.mine(who, character_id);
  select * into p from private.play_sessions s where s.character_id = c.id;
  if c.session is distinct from play_session or p.session is distinct from play_session then return jsonb_build_object('error', 'taken_over'); end if;
  return jsonb_build_object('rev', c.rev, 'state', c.state, 'seq', p.seq, 'play', p.play,
    'last', floor(extract(epoch from p.last_at) * 1000), 'now', floor(extract(epoch from now()) * 1000));
end $$;

-- 처리한 결과를 저장한다. 읽은 뒤에 다른 요청이 먼저 저장했으면 conflict이고 아무것도 바뀌지 않는다.
-- new_seq가 0이면 들어온 직후의 첫 저장이다.
create function public.play_commit(who uuid, character_id uuid, play_session uuid, base_rev int, base_seq int, new_seq int, at_ms bigint, new_state jsonb, new_play jsonb, log jsonb, rejects jsonb) returns text language plpgsql security definer set search_path = '' as $$
declare
  c public.characters;
  p private.play_sessions;
begin
  perform private.member(who);
  c := private.mine(who, character_id);
  if c.session is distinct from play_session then return 'taken_over'; end if;
  if c.rev <> base_rev then return 'conflict'; end if;
  if (new_state ->> 'level')::int < c.level or new_state ->> 'classId' is distinct from c.class_id then raise exception 'regress'; end if;
  if new_seq = 0 then
    insert into private.play_sessions (character_id, session, seq, play, last_at) values (c.id, play_session, 0, new_play, to_timestamp(at_ms / 1000.0))
      on conflict on constraint play_sessions_pkey do update set session = excluded.session, seq = 0, play = excluded.play, last_at = excluded.last_at;
  else
    select * into p from private.play_sessions s where s.character_id = c.id for update;
    if p.session is distinct from play_session then return 'taken_over'; end if;
    if p.seq <> base_seq or new_seq < base_seq then return 'conflict'; end if;
    update private.play_sessions s set seq = new_seq, play = new_play, last_at = to_timestamp(at_ms / 1000.0) where s.character_id = c.id;
  end if;
  update public.characters set state = new_state || jsonb_build_object('name', c.name), level = (new_state ->> 'level')::int, gold = (new_state ->> 'gold')::bigint,
    rev = c.rev + 1, saved_at = now() where id = c.id;
  if log is not null then
    insert into private.play_log (character_id, session, seq, before, after, changes) values (c.id, play_session, new_seq, log -> 'before', log -> 'after', log -> 'changes');
  end if;
  insert into private.play_rejects (who, character_id, session, seq, why, detail)
    select who, c.id, play_session, new_seq, left(r ->> 0, 20), left(r ->> 1, 300) from jsonb_array_elements(coalesce(rejects, '[]')) r limit 20;
  return 'ok';
end $$;

-- 처리하지도 못한 요청을 적는다
create function public.play_reject(who uuid, character_id uuid, why text, detail text) returns void language sql security definer set search_path = '' as $$
  insert into private.play_rejects (who, character_id, why, detail) values (who, character_id, left(why, 20), left(detail, 300))
$$;

revoke execute on function private.member, private.spend, public.play_enter, public.play_load, public.play_commit, public.play_reject from public, anon, authenticated;
grant execute on function public.play_enter, public.play_load, public.play_commit, public.play_reject to service_role;
