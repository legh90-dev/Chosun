-- v0.10.0 Phase 1: 계정, 초대 코드, 캐릭터.
-- 브라우저는 표를 직접 고칠 수 없다. 읽기는 RLS로 자기 것만, 쓰기는 아래의 함수로만 한다.
-- 오류는 짧은 낱말(예: duplicate)로 알리고, 사람이 읽을 문장은 화면이 정한다.

create schema if not exists private;
revoke all on schema private from public;

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  login_id text not null unique check (login_id ~ '^[a-z0-9_]{4,16}$'),
  role text not null default 'player' check (role in ('player', 'admin')),
  suspended boolean not null default false,
  created_at timestamptz not null default now()
);

-- 코드 원문은 저장하지 않는다. 만든 순간에만 볼 수 있다.
create table public.invites (
  id bigint generated always as identity primary key,
  code_hash text not null unique,
  role text not null default 'player' check (role in ('player', 'admin')),
  max_uses int not null default 1 check (max_uses between 1 and 50),
  uses int not null default 0,
  expires_at timestamptz not null,
  revoked_at timestamptz,
  note text not null default '',
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  check (uses between 0 and max_uses)
);
create table public.invite_uses (
  invite_id bigint not null references public.invites (id),
  user_id uuid not null references public.profiles (id) on delete cascade,
  used_at timestamptz not null default now(),
  primary key (invite_id, user_id)
);
create index on public.invite_uses (user_id);
create index on public.invites (created_by);
-- 코드를 마구 넣어 보는 것을 막는다.
create table private.signup_failures (at timestamptz not null default now());
create index on private.signup_failures (at);

-- 직업마다의 첫 기록. tests/unit/online.test.ts가 게임 코드와 같은지 확인한다.
create table private.starters (class_id text primary key, state jsonb not null);
insert into private.starters values
  ('archer', '{"version":5,"classId":"archer","level":1,"exp":0,"gold":0,"inventory":[{"itemId":"book_heavyShot","count":1,"enhancementLevel":0},{"itemId":"hpPotion","count":3,"enhancementLevel":0},{"itemId":"mpPotion","count":2,"enhancementLevel":0}],"equipped":{}}'),
  ('swordsman', '{"version":5,"classId":"swordsman","level":1,"exp":0,"gold":0,"inventory":[{"itemId":"book_flash","count":1,"enhancementLevel":0},{"itemId":"hpPotion","count":5,"enhancementLevel":0},{"itemId":"mpPotion","count":2,"enhancementLevel":0}],"equipped":{"weapon":{"itemId":"longsword1","count":1,"enhancementLevel":0}}}');

create table public.characters (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null references public.profiles (id) on delete cascade,
  name text not null check (name ~ '^[가-힣a-zA-Z0-9]{2,10}$'),
  class_id text not null references private.starters (class_id),
  level int not null default 1 check (level between 1 and 1000),
  gold bigint not null default 0 check (gold between 0 and 1000000000000),
  state jsonb not null check (octet_length(state::text) < 131072),
  -- 저장할 때마다 는다. 늦게 도착한 옛 기록이 새 기록을 덮지 못하게 한다.
  rev int not null default 1,
  -- 지금 플레이하는 기기. 다른 기기에서 들어오면 바뀌고, 앞의 기기는 저장할 수 없다.
  session uuid,
  saved_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  -- 지운 캐릭터도 기록은 남겨 관리자가 되살릴 수 있다.
  deleted_at timestamptz
);
create unique index characters_name on public.characters (lower(name)) where deleted_at is null;
create index characters_owner on public.characters (owner);

create table public.character_backups (
  id bigint generated always as identity primary key,
  character_id uuid not null references public.characters (id) on delete cascade,
  reason text not null,
  rev int not null,
  state jsonb not null,
  created_at timestamptz not null default now()
);
create index on public.character_backups (character_id, created_at desc);

-- --- 권한 ---
alter table public.profiles enable row level security;
alter table public.invites enable row level security;
alter table public.invite_uses enable row level security;
alter table public.characters enable row level security;
alter table public.character_backups enable row level security;
alter table private.signup_failures enable row level security;
alter table private.starters enable row level security;
revoke all on public.profiles, public.invites, public.invite_uses, public.characters, public.character_backups from anon, authenticated;
revoke all on all tables in schema private from anon, authenticated;
grant select on public.profiles, public.characters to authenticated;
create policy "자기 계정만" on public.profiles for select to authenticated using (id = (select auth.uid()));
create policy "자기 캐릭터만" on public.characters for select to authenticated using (owner = (select auth.uid()) and deleted_at is null);

-- 로그인했고, 초대를 받아 가입했으며, 정지되지 않은 사람
create function private.player() returns public.profiles language plpgsql stable security definer set search_path = '' as $$
declare me public.profiles;
begin
  select * into me from public.profiles where id = auth.uid();
  if me.id is null then raise exception 'not_member'; end if;
  if me.suspended then raise exception 'suspended'; end if;
  return me;
end $$;
create function private.admin() returns public.profiles language plpgsql stable security definer set search_path = '' as $$
declare me public.profiles := private.player();
begin
  if me.role <> 'admin' then raise exception 'denied'; end if;
  return me;
end $$;
create function private.hash_code(code text) returns text language sql immutable set search_path = '' as $$
  select encode(sha256(convert_to(regexp_replace(upper(code), '[^A-Z0-9]', '', 'g'), 'UTF8')), 'hex')
$$;
-- 내 캐릭터를 잠그고 돌려준다. 남의 것과 없는 것을 구별해 주지 않는다.
create function private.mine(who uuid, character_id uuid) returns public.characters language plpgsql security definer set search_path = '' as $$
declare c public.characters;
begin
  select * into c from public.characters where id = character_id and owner = who and deleted_at is null for update;
  if c.id is null then raise exception 'missing'; end if;
  return c;
end $$;
create function private.backup(c public.characters, why text) returns void language sql security definer set search_path = '' as $$
  insert into public.character_backups (character_id, reason, rev, state) values (c.id, why, c.rev, c.state)
$$;

-- --- 초대와 가입 ---
-- 헷갈리는 글자(0 O 1 I L)를 뺀 31자로 12자리. 원문은 여기서 한 번만 돌려준다.
create function private.new_invite(who uuid, for_role text, uses int, days int, memo text) returns text language plpgsql security definer set search_path = '' as $$
declare
  letters constant text := '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
  code text := '';
  b int;
begin
  if uses not between 1 and 50 or days not between 1 and 90 then raise exception 'invalid'; end if;
  while length(code) < 12 loop
    b := get_byte(uuid_send(gen_random_uuid()), 0);
    -- 31의 배수까지만 써서 모든 글자가 같은 확률로 나온다.
    if b < 248 then code := code || substr(letters, b % 31 + 1, 1); end if;
  end loop;
  insert into public.invites (code_hash, role, max_uses, expires_at, note, created_by)
    values (private.hash_code(code), for_role, uses, now() + make_interval(days => days), left(coalesce(memo, ''), 40), who);
  return substr(code, 1, 4) || '-' || substr(code, 5, 4) || '-' || substr(code, 9, 4);
end $$;

create function public.admin_create_invite(uses int default 1, days int default 14, memo text default '') returns text language plpgsql security definer set search_path = '' as $$
begin
  return private.new_invite((private.admin()).id, 'player', uses, days, memo);
end $$;
create function public.admin_invites() returns table (id bigint, note text, uses int, max_uses int, expires_at timestamptz, revoked boolean, used_by text[]) language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.admin();
  return query select i.id, i.note, i.uses, i.max_uses, i.expires_at, i.revoked_at is not null,
    array(select p.login_id from public.invite_uses u join public.profiles p on p.id = u.user_id where u.invite_id = i.id order by u.used_at)
    from public.invites i order by i.id desc;
end $$;
create function public.admin_revoke_invite(invite_id bigint) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.admin();
  update public.invites set revoked_at = now() where id = invite_id and revoked_at is null;
  if not found then raise exception 'missing'; end if;
end $$;

-- 아래 둘은 서버의 가입 함수(supabase/functions/signup)만 부를 수 있다.
-- 계정을 만들기 전에 코드와 아이디를 미리 본다.
create function public.signup_check(code text, new_login_id text) returns text language plpgsql security definer set search_path = '' as $$
begin
  delete from private.signup_failures where at < now() - interval '1 day';
  if (select count(*) from private.signup_failures where at > now() - interval '10 minutes') >= 30 then return 'busy'; end if;
  if not exists (select 1 from public.invites where code_hash = private.hash_code(code) and revoked_at is null and expires_at > now() and invites.uses < max_uses) then
    insert into private.signup_failures default values;
    return 'invite';
  end if;
  if exists (select 1 from public.profiles where login_id = new_login_id) then return 'taken'; end if;
  return 'ok';
end $$;
-- 코드를 쓰고 계정을 연다. 같은 코드를 동시에 써도 정한 횟수를 넘지 않는다.
create function public.signup_finish(code text, new_login_id text, new_user_id uuid) returns text language plpgsql security definer set search_path = '' as $$
declare i public.invites;
begin
  update public.invites set uses = invites.uses + 1
    where code_hash = private.hash_code(code) and revoked_at is null and expires_at > now() and invites.uses < max_uses returning * into i;
  if i.id is null then return 'invite'; end if;
  insert into public.profiles (id, login_id, role) values (new_user_id, new_login_id, i.role);
  insert into public.invite_uses (invite_id, user_id) values (i.id, new_user_id);
  return 'ok';
end $$;

-- --- 캐릭터 ---
create function public.create_character(new_name text, new_class text) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  me public.profiles := private.player();
  start jsonb;
  made uuid;
begin
  if new_name is null or new_name !~ '^[가-힣a-zA-Z0-9]{2,10}$' then raise exception 'name'; end if;
  select state into start from private.starters where class_id = new_class;
  if start is null then raise exception 'class'; end if;
  -- 두 창에서 동시에 만들어도 다섯을 넘지 않게 계정을 잠근다.
  perform 1 from public.profiles where id = me.id for update;
  if (select count(*) from public.characters where owner = me.id and deleted_at is null) >= 5 then raise exception 'full'; end if;
  insert into public.characters (owner, name, class_id, state) values (me.id, new_name, new_class, start || jsonb_build_object('name', new_name)) returning id into made;
  return made;
exception when unique_violation then raise exception 'duplicate';
end $$;

create function public.rename_character(character_id uuid, new_name text) returns void language plpgsql security definer set search_path = '' as $$
declare c public.characters := private.mine((private.player()).id, character_id);
begin
  if new_name is null or new_name !~ '^[가-힣a-zA-Z0-9]{2,10}$' then raise exception 'name'; end if;
  update public.characters set name = new_name, state = c.state || jsonb_build_object('name', new_name), rev = c.rev + 1 where id = c.id;
exception when unique_violation then raise exception 'duplicate';
end $$;

create function public.delete_character(character_id uuid) returns void language plpgsql security definer set search_path = '' as $$
declare c public.characters := private.mine((private.player()).id, character_id);
begin
  perform private.backup(c, 'delete');
  update public.characters set deleted_at = now(), session = null where id = c.id;
end $$;

-- 플레이를 시작한다. 앞서 들어와 있던 기기는 이때부터 저장할 수 없다.
create function public.enter_character(character_id uuid) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  c public.characters := private.mine((private.player()).id, character_id);
  token uuid := gen_random_uuid();
begin
  if not exists (select 1 from public.character_backups b where b.character_id = c.id and b.reason = 'daily' and b.created_at > now() - interval '20 hours') then
    perform private.backup(c, 'daily');
    -- 오래된 것은 지우되, 쉬었다 돌아온 사람의 마지막 기록은 남긴다.
    delete from public.character_backups b where b.character_id = c.id and b.reason = 'daily' and b.created_at < now() - interval '14 days'
      and b.id not in (select k.id from public.character_backups k where k.character_id = c.id and k.reason = 'daily' order by k.id desc limit 3);
  end if;
  update public.characters set session = token where id = c.id;
  return jsonb_build_object('session', token, 'rev', c.rev, 'state', c.state, 'saved_at', c.saved_at);
end $$;

-- 진행 상황을 저장한다.
-- 주의: Phase 1에서는 기기가 보낸 성장 기록을 형식만 확인하고 믿는다. Phase 2에서 서버가 보상을 정하면 이 함수는 설정만 받게 바꾼다.
create function public.save_character(character_id uuid, play_session uuid, new_rev int, new_state jsonb) returns int language plpgsql security definer set search_path = '' as $$
declare c public.characters := private.mine((private.player()).id, character_id);
begin
  if c.session is distinct from play_session then raise exception 'taken_over'; end if;
  -- 기기는 보낼 때마다 더 큰 번호를 붙인다. 답을 받지 못해 다시 보내도 되고, 뒤늦게 온 것은 버려진다.
  if new_rev is null or new_rev <= c.rev then raise exception 'stale'; end if;
  if jsonb_typeof(new_state) is distinct from 'object'
    or new_rev > 2000000000
    or new_state ->> 'version' is distinct from '5'
    or new_state ->> 'classId' is distinct from c.class_id
    or coalesce(new_state ->> 'level', '') !~ '^[0-9]{1,4}$'
    or coalesce(new_state ->> 'exp', '') !~ '^[0-9]{1,15}$'
    or coalesce(new_state ->> 'gold', '') !~ '^[0-9]{1,13}$'
    or jsonb_typeof(new_state -> 'inventory') is distinct from 'array'
    or jsonb_typeof(new_state -> 'equipped') is distinct from 'object' then raise exception 'invalid'; end if;
  if jsonb_array_length(new_state -> 'inventory') > 300 or octet_length(new_state::text) >= 131072
    or (new_state ->> 'level')::int not between 1 and 1000 or (new_state ->> 'gold')::bigint > 1000000000000 then raise exception 'invalid'; end if;
  -- 레벨은 내려가는 일이 없다. 내려갔다면 잘못된 기록이므로 멀쩡한 것을 덮지 않는다.
  if (new_state ->> 'level')::int < c.level then raise exception 'regress'; end if;
  update public.characters set state = new_state || jsonb_build_object('name', c.name), level = (new_state ->> 'level')::int, gold = (new_state ->> 'gold')::bigint,
    rev = new_rev, saved_at = now() where id = c.id;
  return new_rev;
end $$;

-- 관리자: 남겨 둔 기록으로 되돌린다. 지금 기록도 먼저 남기고, 지운 캐릭터는 되살린다.
create function public.admin_restore_character(backup_id bigint) returns void language plpgsql security definer set search_path = '' as $$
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

-- 새 함수는 기본으로 누구나 부를 수 있으므로 모두 거둔 뒤 필요한 것만 연다.
revoke execute on all functions in schema public from public, anon, authenticated;
revoke execute on all functions in schema private from public, anon, authenticated;
grant execute on function public.create_character, public.rename_character, public.delete_character, public.enter_character, public.save_character,
  public.admin_create_invite, public.admin_invites, public.admin_revoke_invite, public.admin_restore_character to authenticated;
grant execute on function public.signup_check, public.signup_finish to service_role;
