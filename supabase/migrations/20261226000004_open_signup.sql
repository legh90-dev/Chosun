-- v0.10.0 공개 회원가입: 초대 코드 없이 누구나 일반 회원으로 가입한다.
-- 더하기만 한다. 기존 계정, 캐릭터, 초대 기록은 건드리지 않는다. 되돌리기: supabase/rollback/open_signup.sql

-- 가입 시도. 접속한 곳은 원래 주소를 알 수 없게 바꾼 값만 두고 하루 뒤에 지운다.
create table private.signup_tries (
  at timestamptz not null default now(),
  source text not null,
  passed boolean not null
);
create index on private.signup_tries (at);
create index on private.signup_tries (source, at);
alter table private.signup_tries enable row level security;
revoke all on private.signup_tries from public, anon, authenticated;

-- 계정을 만들기 전에 횟수와 아이디를 본다. ok, taken, busy(10분 뒤), later(나중에) 가운데 하나
-- 집이나 통신사에서는 여러 사람이 한 주소를 함께 쓰므로 한 곳에 넉넉히 준다.
create function public.signup_open_check(new_login_id text, new_email text, source text) returns text language plpgsql security definer set search_path = '' as $$
declare free boolean;
begin
  -- 동시에 여럿이 와도 정확히 세도록 한 줄로 세운다.
  perform pg_advisory_xact_lock(hashtext('signup_open_check'));
  delete from private.signup_tries where at < now() - interval '1 day';
  if (select count(*) from private.signup_tries t where t.source = signup_open_check.source and at > now() - interval '10 minutes') >= 30
    or (select count(*) from private.signup_tries where at > now() - interval '10 minutes') >= 300 then return 'busy'; end if;
  if (select count(*) from private.signup_tries t where t.source = signup_open_check.source and passed and at > now() - interval '1 hour') >= 10
    or (select count(*) from private.signup_tries where passed) >= 300 then return 'later'; end if;
  free := not exists (select 1 from public.profiles where login_id = new_login_id);
  insert into private.signup_tries (source, passed) values (source, free);
  if not free then return 'taken'; end if;
  -- 가입이 도중에 끊겼거나 다른 길로 만들어져 회원 정보가 없는 계정은 아이디만 차지하므로 치운다. 회원은 지우지 않는다.
  delete from auth.users u where u.email = new_email and u.created_at < now() - interval '10 minutes' and not exists (select 1 from public.profiles p where p.id = u.id);
  return 'ok';
end $$;

-- 만든 계정을 회원으로 연다. 역할은 받지 않으며 언제나 player다.
create function public.signup_open(new_login_id text, new_user_id uuid) returns text language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, login_id, role) values (new_user_id, new_login_id, 'player');
  return 'ok';
exception when unique_violation then return 'taken';
end $$;

revoke execute on function public.signup_open_check, public.signup_open from public, anon, authenticated;
grant execute on function public.signup_open_check, public.signup_open to service_role;
