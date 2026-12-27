-- v0.14.0 4단계: 마을 게시판(공지사항, 자유게시판, 아이템 매매)과 직업별 랭킹. 새 표와 함수만 더한다.
-- 기기는 이 함수들만 부를 수 있고 표에는 닿지 못한다. 누구인지는 언제나 로그인 표(auth.uid())에서 읽는다.
-- 되돌리는 방법은 supabase/rollback/board.sql.

create table private.posts (
  id bigint generated always as identity primary key,
  board text not null check (board in ('notice', 'free', 'trade')),
  owner uuid not null references public.profiles (id) on delete cascade,
  -- 어느 캐릭터의 이름으로 썼는지. 이름을 바꾸면 새 이름으로 보인다
  character_id uuid references public.characters (id) on delete set null,
  -- 관리자가 쓴 글은 캐릭터 이름 대신 '운영자'로 보인다
  staff boolean not null default false,
  title text not null check (char_length(title) between 1 and 40),
  body text not null check (char_length(body) <= 1000),
  pinned boolean not null default false,
  -- 매매 글에만 있다. 글일 뿐이며 아이템을 묶거나 옮기지 않는다
  item_id text,
  item_level int,
  item_count int,
  price bigint,
  status text check (status in ('open', 'sold', 'closed')),
  -- 답을 잃고 다시 보낸 글이 두 편이 되지 않게 한다
  request uuid not null,
  created_at timestamptz not null default now(),
  edited_at timestamptz,
  deleted_at timestamptz,
  deleted_by uuid,
  unique (owner, request),
  check (pinned = false or board = 'notice'),
  check (case when board = 'trade' then item_id is not null and item_level between 0 and 10 and item_count between 1 and 9999 and price between 1 and 1000000000000 and status is not null
    else num_nonnulls(item_id, item_level, item_count, price, status) = 0 end)
);
create index on private.posts (board, id desc) where deleted_at is null;
create index on private.posts (owner, created_at);
alter table private.posts enable row level security;
revoke all on private.posts from public, anon, authenticated;

-- 목록과 상세에 함께 쓰는 모양. 계정과 로그인 아이디는 내보내지 않는다
create function private.post_view(p private.posts, me public.profiles, full_text boolean) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', p.id, 'board', p.board, 'title', p.title, 'staff', p.staff, 'pinned', p.pinned,
    'author', case when p.staff then '운영자' else coalesce((select c.name from public.characters c where c.id = p.character_id), '떠난 이') end,
    'at', floor(extract(epoch from p.created_at) * 1000), 'editedAt', floor(extract(epoch from p.edited_at) * 1000),
    'canEdit', case when p.board = 'notice' then me.role = 'admin' else p.owner = me.id and p.status is distinct from 'sold' and p.status is distinct from 'closed' end,
    'canDelete', me.role = 'admin' or (p.owner = me.id and p.board <> 'notice'))
    || case when p.board = 'trade' then jsonb_build_object('item', jsonb_build_object('itemId', p.item_id, 'enhancementLevel', p.item_level, 'count', p.item_count, 'price', p.price, 'status', p.status)) else '{}' end
    || case when full_text then jsonb_build_object('body', p.body) else '{}' end
$$;

-- 한 쪽에 열 편. 찾는 말은 제목과 내용에서, items는 이름이 맞는 아이템의 이름표로 매매 글에서 찾는다
create function public.board_list(board_name text, page int default 1, search text default '', items jsonb default '[]', only_open boolean default false) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  me public.profiles := private.player();
  start_at int := (greatest(1, least(coalesce(page, 1), 100000)) - 1) * 10;
  word text := btrim(left(coalesce(search, ''), 40));
  pattern text := '%' || replace(replace(replace(word, '\', '\\'), '%', '\%'), '_', '\_') || '%';
begin
  if not private.spend(me.id, 'board', 25, 1) then raise exception 'slow'; end if;
  if board_name is null or board_name not in ('notice', 'free', 'trade') or jsonb_typeof(items) <> 'array' or jsonb_array_length(items) > 1000 then raise exception 'form'; end if;
  return (
    with hits as (
      select p.* from private.posts p where p.board = board_name and p.deleted_at is null and (not only_open or p.status = 'open')
        and (word = '' or p.title ilike pattern or p.body ilike pattern or p.item_id in (select jsonb_array_elements_text(items)))
    ), shown as (select h.* from hits h order by h.pinned desc, h.id desc offset start_at limit 10)
    select jsonb_build_object('admin', me.role = 'admin', 'total', (select count(*) from hits),
      'rows', coalesce((select jsonb_agg(private.post_view(s::private.posts, me, false) order by s.pinned desc, s.id desc) from shown s), '[]')));
end $$;

create function private.post(post_id bigint) returns private.posts language plpgsql security definer set search_path = '' as $$
declare p private.posts;
begin
  select * into p from private.posts x where x.id = post_id and x.deleted_at is null for update;
  if p.id is null then raise exception 'missing'; end if;
  return p;
end $$;

create function public.board_read(post_id bigint) returns jsonb language plpgsql security definer set search_path = '' as $$
declare me public.profiles := private.player();
begin
  if not private.spend(me.id, 'board', 25, 1) then raise exception 'slow'; end if;
  return private.post_view(private.post(post_id), me, true);
end $$;

-- 앞뒤의 빈칸을 떼고, 글자가 아닌 조종 문자를 지운다. 내용에는 줄바꿈을 남긴다
create function private.clean_text(t text, lines boolean) returns text language sql immutable set search_path = '' as $$
  select btrim(regexp_replace(replace(coalesce(t, ''), E'\r', ''), case when lines then '[\x01-\x09\x0b-\x1f\x7f]' else '[\x01-\x1f\x7f]' end, ' ', 'g'), E' \n')
$$;

-- 새 글의 번호를 돌려준다. offer는 매매 글의 {itemId, enhancementLevel, count, price}
create function public.board_write(board_name text, character_id uuid, title text, body text, request uuid, pinned boolean default false, offer jsonb default null) returns bigint language plpgsql security definer set search_path = '' as $$
declare
  me public.profiles := private.player();
  c public.characters;
  head text := private.clean_text(title, false);
  words text := private.clean_text(body, true);
  made bigint;
  held bigint;
begin
  if board_name is null or board_name not in ('notice', 'free', 'trade') or request is null then raise exception 'form'; end if;
  if board_name = 'notice' then perform private.admin(); end if;
  c := private.mine(me.id, character_id);
  -- 같은 사람의 글은 한 편씩 차례로 처리된다(mine이 캐릭터를, spend가 그 사람의 한도를 잠근다).
  select p.id into made from private.posts p where p.owner = me.id and p.request = board_write.request;
  if made is not null then return made; end if;
  if char_length(head) not between 1 and 40 or char_length(words) > 1000 or (board_name <> 'trade' and words = '') then raise exception 'text'; end if;
  if not private.spend(me.id, 'board_write', 3, 0.05) then raise exception 'slow'; end if;
  if me.role <> 'admin' and (select count(*) from private.posts p where p.owner = me.id and p.created_at > now() - interval '1 day') >= 30 then raise exception 'many'; end if;
  if board_name = 'trade' then
    if jsonb_typeof(offer) is distinct from 'object' or (offer ->> 'price')::numeric not between 1 and 1000000000000 or (offer ->> 'count')::numeric not between 1 and 9999 then raise exception 'form'; end if;
    if (select count(*) from private.posts p where p.owner = me.id and p.status = 'open' and p.deleted_at is null) >= 10 then raise exception 'many'; end if;
    -- 가방에 정말 있는 것만 올릴 수 있다. 창고에 넣었거나 차고 있는 것은 먼저 가방으로 옮겨야 한다.
    select sum((i ->> 'count')::bigint) into held from jsonb_array_elements(c.state -> 'inventory') i
      where i ->> 'itemId' = offer ->> 'itemId' and coalesce(i ->> 'enhancementLevel', '0') = coalesce(offer ->> 'enhancementLevel', '0') and not coalesce((i ->> 'bound')::boolean, false);
    if coalesce(held, 0) < (offer ->> 'count')::int then raise exception 'item'; end if;
    insert into private.posts (board, owner, character_id, staff, title, body, request, item_id, item_level, item_count, price, status)
      values ('trade', me.id, c.id, me.role = 'admin', head, words, board_write.request, offer ->> 'itemId', coalesce((offer ->> 'enhancementLevel')::int, 0), (offer ->> 'count')::int, (offer ->> 'price')::bigint, 'open') returning id into made;
  else
    insert into private.posts (board, owner, character_id, staff, title, body, request, pinned)
      values (board_name, me.id, c.id, me.role = 'admin', head, words, board_write.request, board_name = 'notice' and coalesce(board_write.pinned, false)) returning id into made;
  end if;
  return made;
end $$;

-- 쓴 사람만 고친다. 공지는 관리자면 누구나 고친다. 매매 글은 값과 글만 바꿀 수 있다
create function public.board_edit(post_id bigint, title text, body text, pinned boolean default false, price bigint default null) returns void language plpgsql security definer set search_path = '' as $$
declare
  me public.profiles := private.player();
  p private.posts := private.post(post_id);
  head text := private.clean_text(title, false);
  words text := private.clean_text(body, true);
begin
  if (case when p.board = 'notice' then me.role <> 'admin' else p.owner <> me.id end) then raise exception 'denied'; end if;
  if p.status in ('sold', 'closed') then raise exception 'closed'; end if;
  if not private.spend(me.id, 'board', 25, 1) then raise exception 'slow'; end if;
  if char_length(head) not between 1 and 40 or char_length(words) > 1000 or (p.board <> 'trade' and words = '') then raise exception 'text'; end if;
  if p.board = 'trade' and (board_edit.price is null or board_edit.price not between 1 and 1000000000000) then raise exception 'form'; end if;
  update private.posts x set title = head, body = words, edited_at = now(), pinned = p.board = 'notice' and coalesce(board_edit.pinned, false),
    price = case when p.board = 'trade' then board_edit.price end where x.id = p.id;
end $$;

create function public.board_delete(post_id bigint) returns void language plpgsql security definer set search_path = '' as $$
declare
  me public.profiles := private.player();
  p private.posts := private.post(post_id);
begin
  if me.role <> 'admin' and (p.owner <> me.id or p.board = 'notice') then raise exception 'denied'; end if;
  update private.posts x set deleted_at = now(), deleted_by = me.id where x.id = p.id;
end $$;

-- 판매 중인 글을 판매 완료(sold)나 판매 종료(closed)로 끝낸다. 되돌릴 수 없다
create function public.board_finish(post_id bigint, result text) returns void language plpgsql security definer set search_path = '' as $$
declare
  me public.profiles := private.player();
  p private.posts := private.post(post_id);
begin
  if p.owner <> me.id then raise exception 'denied'; end if;
  if result is null or result not in ('sold', 'closed') or p.board <> 'trade' then raise exception 'form'; end if;
  if p.status <> 'open' then raise exception 'closed'; end if;
  update private.posts x set status = result where x.id = p.id;
end $$;

-- 직업별 랭킹. only_class가 null이면 전체다. 규칙과 답의 모양, 요청 한도는 ranking(int)과 같고, 관리자의 캐릭터는 여기서도 빠진다.
-- 새 직업이 생겨도 이 함수는 고칠 것이 없다. 운영 중인 ranking(int)은 건드리지 않는다
create function public.ranking_by(from_rank int default 1, only_class text default null) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  who public.profiles := private.player();
  start_at int := greatest(1, least(coalesce(from_rank, 1), 1000000));
begin
  if not private.spend(who.id, 'ranking', 12, 0.4) then raise exception 'slow'; end if;
  return (
    with ranked as (
      select c.owner, c.name, c.class_id, c.level, row_number() over (order by c.level desc, coalesce((c.state ->> 'exp')::numeric, 0) desc, c.created_at, c.id) as rank
      from public.characters c join public.profiles p on p.id = c.owner
      where c.deleted_at is null and p.role <> 'admin' and (only_class is null or c.class_id = only_class)
    ), seen as (
      select r.rank, r.owner, jsonb_build_object('rank', r.rank, 'name', r.name, 'classId', r.class_id, 'level', r.level, 'mine', r.owner = who.id) as line from ranked r
    )
    select jsonb_build_object('hidden', who.role = 'admin', 'total', (select count(*) from seen),
      'rows', coalesce((select jsonb_agg(s.line order by s.rank) from seen s where s.rank between start_at and start_at + 49), '[]'),
      'mine', coalesce((select jsonb_agg(s.line order by s.rank) from seen s where s.owner = who.id), '[]')));
end $$;

revoke execute on function private.post_view, private.post, private.clean_text, public.board_list, public.board_read, public.board_write, public.board_edit, public.board_delete, public.board_finish, public.ranking_by from public, anon, authenticated;
grant execute on function public.board_list, public.board_read, public.board_write, public.board_edit, public.board_delete, public.board_finish, public.ranking_by to authenticated;
