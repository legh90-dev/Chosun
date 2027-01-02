-- 거래 게시판의 구매. 새 표 둘과 함수를 더하고, 게시판 함수 넷과 되살리기 함수 둘을 고친다. 있던 캐릭터와 글의 기록은 바꾸지 않는다.
-- 판매 글을 올리면 아이템이 가방에서 빠져 여기에 맡겨진다. 팔리면 대금이, 거두면 아이템이 수령함에 남는다.
-- 무엇이 오가는지는 Edge Function `play`가 정하고, 여기서는 잠그고, 다시 견주고, 한 트랜잭션으로 저장한다.
-- 되돌리는 방법은 supabase/rollback/market.sql.

-- 맡아 둔 것. 아이템의 종류와 수, 값은 글(private.posts)에 있다. 이 표에 없는 매매 글은 전에 올린 것이라 살 수 없다
create table private.listings (
  post_id bigint primary key references private.posts (id) on delete cascade,
  -- 창고를 거친 장비의 고유 번호. 산 사람에게 그대로 넘어간다
  item uuid,
  buyer uuid references public.profiles (id) on delete set null,
  buyer_character uuid references public.characters (id) on delete set null,
  sold_at timestamptz,
  -- 판 사람이 대금이나 아이템을 찾아간 때
  collected_at timestamptz
);
create index on private.listings (buyer);
create index on private.listings (buyer_character);

-- 가방과 골드가 바뀔 때마다 한 줄. (캐릭터, 요청 번호)는 한 번만 처리한다
create table private.market_log (
  character_id uuid not null references public.characters (id) on delete cascade,
  request uuid not null,
  owner uuid not null references public.profiles (id) on delete cascade,
  at timestamptz not null default now(),
  kind text not null check (kind in ('list', 'buy', 'gold', 'back')),
  post_id bigint not null references private.posts (id) on delete cascade,
  -- 캐릭터가 받은 것. 내준 것은 0보다 작다
  gold bigint not null,
  item_id text not null,
  item_level int not null,
  count int not null,
  -- 저장한 뒤의 캐릭터 rev
  rev int not null,
  primary key (character_id, request)
);
create index on private.market_log (owner, at desc);
create index on private.market_log (post_id);
alter table private.listings enable row level security;
alter table private.market_log enable row level security;
revoke all on private.listings, private.market_log from public, anon, authenticated;

create function private.held(post_id bigint) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.listings l where l.post_id = held.post_id)
$$;

-- --- 게시판 ---
-- held는 살 수 있는 글인지, own은 내가 올린 것인지
create or replace function private.post_view(p private.posts, me public.profiles, full_text boolean) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', p.id, 'board', p.board, 'title', p.title, 'staff', p.staff, 'pinned', p.pinned,
    'author', case when p.staff then '운영자' else coalesce((select c.name from public.characters c where c.id = p.character_id), '떠난 이') end,
    'at', floor(extract(epoch from p.created_at) * 1000), 'editedAt', floor(extract(epoch from p.edited_at) * 1000),
    'canEdit', case when p.board = 'notice' then me.role = 'admin' else p.owner = me.id and p.status is distinct from 'sold' and p.status is distinct from 'closed' end,
    'canDelete', me.role = 'admin' or (p.owner = me.id and p.board <> 'notice'))
    || case when p.board = 'trade' then jsonb_build_object('item', jsonb_build_object('itemId', p.item_id, 'enhancementLevel', p.item_level, 'count', p.item_count, 'price', p.price, 'status', p.status, 'held', private.held(p.id), 'own', p.owner = me.id)) else '{}' end
    || case when full_text then jsonb_build_object('body', p.body) else '{}' end
$$;

create or replace function public.board_write(board_name text, character_id uuid, title text, body text, request uuid, pinned boolean default false, offer jsonb default null) returns bigint language plpgsql security definer set search_path = '' as $$
declare
  me public.profiles := private.player();
  c public.characters;
  head text := private.clean_text(title, false);
  words text := private.clean_text(body, true);
  made bigint;
begin
  if board_name is null or board_name not in ('notice', 'free', 'trade') or request is null then raise exception 'form'; end if;
  -- 매매 글은 아이템을 맡기며 올려야 하므로 market_list로만 쓴다. 옛 화면은 새로 고쳐야 한다
  if board_name = 'trade' then raise exception 'update'; end if;
  if board_name = 'notice' then perform private.admin(); end if;
  c := private.mine(me.id, character_id);
  -- 같은 사람의 글은 한 편씩 차례로 처리된다(mine이 캐릭터를, spend가 그 사람의 한도를 잠근다).
  select p.id into made from private.posts p where p.owner = me.id and p.request = board_write.request;
  if made is not null then return made; end if;
  if char_length(head) not between 1 and 40 or char_length(words) > 1000 or words = '' then raise exception 'text'; end if;
  if not private.spend(me.id, 'board_write', 3, 0.05) then raise exception 'slow'; end if;
  if me.role <> 'admin' and (select count(*) from private.posts p where p.owner = me.id and p.created_at > now() - interval '1 day') >= 30 then raise exception 'many'; end if;
  insert into private.posts (board, owner, character_id, staff, title, body, request, pinned)
    values (board_name, me.id, c.id, me.role = 'admin', head, words, board_write.request, board_name = 'notice' and coalesce(board_write.pinned, false)) returning id into made;
  return made;
end $$;

create or replace function public.board_delete(post_id bigint) returns void language plpgsql security definer set search_path = '' as $$
declare
  me public.profiles := private.player();
  p private.posts := private.post(post_id);
begin
  if me.role <> 'admin' and (p.owner <> me.id or p.board = 'notice') then raise exception 'denied'; end if;
  -- 아이템을 맡고 있으면 판매를 끝낸 것으로 하여 수령함에서 찾아가게 한다.
  update private.posts x set deleted_at = now(), deleted_by = me.id, status = case when x.status = 'open' and private.held(x.id) then 'closed' else x.status end where x.id = p.id;
end $$;

create or replace function public.board_finish(post_id bigint, result text) returns void language plpgsql security definer set search_path = '' as $$
declare
  me public.profiles := private.player();
  p private.posts := private.post(post_id);
begin
  if p.owner <> me.id then raise exception 'denied'; end if;
  if result is null or result not in ('sold', 'closed') or p.board <> 'trade' then raise exception 'form'; end if;
  if p.status <> 'open' then raise exception 'closed'; end if;
  -- 맡긴 것은 사는 사람이 있어야만 판매 완료가 된다.
  if result = 'sold' and private.held(p.id) then raise exception 'form'; end if;
  update private.posts x set status = result where x.id = p.id;
end $$;

-- 수령함. 판 대금과 팔지 못한 아이템 가운데 아직 찾아가지 않은 것. 글을 지웠어도 나온다
create function public.market_box() returns jsonb language plpgsql security definer set search_path = '' as $$
declare me public.profiles := private.player();
begin
  if not private.spend(me.id, 'board', 25, 1) then raise exception 'slow'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'itemId', p.item_id, 'enhancementLevel', p.item_level, 'count', p.item_count, 'price', p.price, 'sold', p.status = 'sold') order by p.id), '[]')
    from private.posts p join private.listings l on l.post_id = p.id where p.owner = me.id and l.collected_at is null and p.status in ('sold', 'closed'));
end $$;

-- --- 맡기고, 사고, 찾기 ---
-- done은 이미 처리한 요청이면 그 글의 번호, sale은 사거나 찾으려는 글
create function public.market_load(who uuid, character_id uuid, play_session uuid, request uuid, post bigint default null) returns jsonb language plpgsql security definer set search_path = '' as $$
declare got jsonb;
begin
  perform private.member(who);
  if not private.spend(who, 'market', 20, 1) then raise exception 'slow'; end if;
  got := public.play_load(who, character_id, play_session);
  if got ? 'error' then return got; end if;
  return got || jsonb_build_object(
    'done', (select m.post_id from private.market_log m where m.character_id = market_load.character_id and m.request = market_load.request),
    'sale', (select jsonb_build_object('itemId', p.item_id, 'enhancementLevel', p.item_level, 'count', p.item_count, 'price', p.price, 'status', p.status, 'own', p.owner = who, 'gone', p.deleted_at is not null,
        'held', l.post_id is not null, 'id', l.item, 'collected', l.collected_at is not null)
      from private.posts p left join private.listings l on l.post_id = p.id where p.id = market_load.post and p.board = 'trade'));
end $$;

-- 골드와 want에 적은 것 말고는 바뀌지 않았어야 한다
create function private.only_traded(old jsonb, new jsonb, want jsonb, paid bigint) returns void language plpgsql immutable set search_path = '' as $$
begin
  if (new ->> 'gold')::bigint <> (old ->> 'gold')::bigint + paid or (new ->> 'gold')::bigint not between 0 and 1000000000000 then raise exception 'unequal'; end if;
  if private.holdings(new) <> want then raise exception 'unequal'; end if;
  -- 지급품은 사고팔 수 없다.
  if private.holdings(jsonb_build_object('equipped', '{}'::jsonb, 'inventory', (select coalesce(jsonb_agg(i), '[]') from jsonb_array_elements(new -> 'inventory') i where coalesce((i ->> 'bound')::boolean, false) or coalesce((i ->> 'granted')::boolean, false))))
    <> private.holdings(jsonb_build_object('equipped', '{}'::jsonb, 'inventory', (select coalesce(jsonb_agg(i), '[]') from jsonb_array_elements(old -> 'inventory') i where coalesce((i ->> 'bound')::boolean, false) or coalesce((i ->> 'granted')::boolean, false)))) then raise exception 'unequal'; end if;
  if exists (select 1 from unnest(array['level', 'exp', 'equipped', 'attributes', 'skills', 'slots', 'passiveSlots', 'zone']) k where new -> k is distinct from old -> k) then raise exception 'unequal'; end if;
end $$;

-- 아이템을 맡기고 글을 올린다. offer는 {itemId, enhancementLevel, count, price, id}. ok면 글의 번호도 돌려준다
create function public.market_list(who uuid, character_id uuid, play_session uuid, base_rev int, base_seq int, at_ms bigint, new_state jsonb, new_play jsonb, request uuid, title text, body text, offer jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  old jsonb;
  head text := private.clean_text(title, false);
  words text := private.clean_text(body, true);
  boss boolean;
  n int := (offer ->> 'count')::int;
  saved text;
  made bigint;
begin
  perform private.member(who);
  select p.role = 'admin' into boss from public.profiles p where p.id = who;
  -- 계정의 캐릭터 둘이 함께 올려도 열 편을 넘지 못하게 계정마다 차례로 처리한다.
  perform pg_advisory_xact_lock(hashtextextended('market:' || who, 0));
  select c.state into old from public.characters c where c.id = character_id and c.owner = who for update;
  if exists (select 1 from private.market_log m where m.character_id = market_list.character_id and m.request = market_list.request) then return jsonb_build_object('result', 'conflict'); end if;
  if char_length(head) not between 1 and 40 or char_length(words) > 1000 then return jsonb_build_object('result', 'text'); end if;
  if not boss and (select count(*) from private.posts p where p.owner = who and p.created_at > now() - interval '1 day') >= 30 then return jsonb_build_object('result', 'many'); end if;
  if (select count(*) from private.posts p where p.owner = who and p.status = 'open' and p.deleted_at is null) >= 10 then return jsonb_build_object('result', 'many'); end if;
  if not private.spend(who, 'board_write', 3, 0.05) then return jsonb_build_object('result', 'slow'); end if;
  saved := public.play_commit(who, character_id, play_session, base_rev, base_seq, base_seq, at_ms, new_state, new_play, null, null);
  if saved <> 'ok' then return jsonb_build_object('result', saved); end if;
  if n is null or n < 1 then raise exception 'form'; end if;
  perform private.only_traded(old, new_state, private.shift(private.holdings(old), concat_ws('/', offer ->> 'itemId', offer ->> 'enhancementLevel'), -n), 0);
  insert into private.posts (board, owner, character_id, staff, title, body, request, item_id, item_level, item_count, price, status)
    values ('trade', who, market_list.character_id, boss, head, words, market_list.request, offer ->> 'itemId', (offer ->> 'enhancementLevel')::int, n, (offer ->> 'price')::bigint, 'open') returning id into made;
  insert into private.listings (post_id, item) values (made, (offer ->> 'id')::uuid);
  insert into private.market_log (character_id, request, owner, kind, post_id, gold, item_id, item_level, count, rev)
    values (market_list.character_id, market_list.request, who, 'list', made, 0, offer ->> 'itemId', (offer ->> 'enhancementLevel')::int, -n, base_rev + 1);
  return jsonb_build_object('result', 'ok', 'post', made);
end $$;

-- 글을 잠그고 아직 팔리지 않았는지 다시 본 뒤 판다. 여럿이 함께 사도 한 사람만 산다
create function public.market_buy(who uuid, character_id uuid, play_session uuid, base_rev int, base_seq int, at_ms bigint, new_state jsonb, new_play jsonb, request uuid, post bigint, paid bigint) returns text language plpgsql security definer set search_path = '' as $$
declare
  old jsonb;
  p private.posts;
  saved text;
begin
  perform private.member(who);
  -- 잠그는 차례는 늘 캐릭터 다음이 글이다.
  select c.state into old from public.characters c where c.id = character_id and c.owner = who for update;
  if exists (select 1 from private.market_log m where m.character_id = market_buy.character_id and m.request = market_buy.request) then return 'conflict'; end if;
  select * into p from private.posts x where x.id = post and x.board = 'trade' for update;
  if p.id is null or p.deleted_at is not null then return 'missing'; end if;
  if not private.held(p.id) then return 'old'; end if;
  if p.owner = who then return 'own'; end if;
  if p.status <> 'open' then return 'closed'; end if;
  if p.price is distinct from paid then return 'price'; end if;
  saved := public.play_commit(who, character_id, play_session, base_rev, base_seq, base_seq, at_ms, new_state, new_play, null, null);
  if saved <> 'ok' then return saved; end if;
  perform private.only_traded(old, new_state, private.shift(private.holdings(old), concat_ws('/', p.item_id, p.item_level), p.item_count), -p.price);
  update private.posts x set status = 'sold' where x.id = p.id;
  update private.listings l set buyer = who, buyer_character = market_buy.character_id, sold_at = now() where l.post_id = p.id;
  insert into private.market_log (character_id, request, owner, kind, post_id, gold, item_id, item_level, count, rev)
    values (market_buy.character_id, market_buy.request, who, 'buy', p.id, -p.price, p.item_id, p.item_level, p.item_count, base_rev + 1);
  return 'ok';
end $$;

-- 팔렸으면 대금을, 거두었으면 아이템을 올린 계정의 캐릭터에게 한 번만 준다
create function public.market_collect(who uuid, character_id uuid, play_session uuid, base_rev int, base_seq int, at_ms bigint, new_state jsonb, new_play jsonb, request uuid, post bigint) returns text language plpgsql security definer set search_path = '' as $$
declare
  old jsonb;
  p private.posts;
  won boolean;
  saved text;
begin
  perform private.member(who);
  select c.state into old from public.characters c where c.id = character_id and c.owner = who for update;
  if exists (select 1 from private.market_log m where m.character_id = market_collect.character_id and m.request = market_collect.request) then return 'conflict'; end if;
  select * into p from private.posts x where x.id = post and x.owner = who and x.status in ('sold', 'closed') for update;
  if p.id is null or not exists (select 1 from private.listings l where l.post_id = p.id and l.collected_at is null) then return 'missing'; end if;
  won := p.status = 'sold';
  saved := public.play_commit(who, character_id, play_session, base_rev, base_seq, base_seq, at_ms, new_state, new_play, null, null);
  if saved <> 'ok' then return saved; end if;
  perform private.only_traded(old, new_state, case when won then private.holdings(old) else private.shift(private.holdings(old), concat_ws('/', p.item_id, p.item_level), p.item_count) end, case when won then p.price else 0 end);
  update private.listings l set collected_at = now() where l.post_id = p.id;
  insert into private.market_log (character_id, request, owner, kind, post_id, gold, item_id, item_level, count, rev)
    values (market_collect.character_id, market_collect.request, who, case when won then 'gold' else 'back' end, p.id, case when won then p.price else 0 end, p.item_id, p.item_level, case when won then 0 else p.item_count end, base_rev + 1);
  return 'ok';
end $$;

-- --- 되살리기 ---
-- 거래한 뒤에 그 전으로 되살리면 넘긴 아이템이나 낸 골드가 다시 생긴다. 상대가 있는 일이라 거꾸로 되돌릴 수 없으므로 멈춘다.
alter function public.admin_restore_character(bigint) set schema private;
alter function public.admin_restore_account(bigint) set schema private;
revoke execute on function private.admin_restore_character, private.admin_restore_account from public, anon, authenticated;
create function public.admin_restore_character(backup_id bigint) returns void language plpgsql security definer set search_path = '' as $$
declare b public.character_backups;
begin
  perform private.admin();
  select * into b from public.character_backups x where x.id = backup_id;
  perform 1 from public.characters c where c.id = b.character_id for update;
  if exists (select 1 from private.market_log m where m.character_id = b.character_id and m.rev > b.rev) then raise exception 'traded'; end if;
  perform private.admin_restore_character(backup_id);
end $$;
create function public.admin_restore_account(backup_id bigint) returns void language plpgsql security definer set search_path = '' as $$
declare b private.account_backups;
begin
  perform private.admin();
  select * into b from private.account_backups x where x.id = backup_id;
  perform 1 from public.characters c where c.owner = b.owner order by c.id for update;
  if exists (select 1 from private.market_log m where m.owner = b.owner and m.rev > coalesce((select (x ->> 'rev')::int from jsonb_array_elements(b.data -> 'characters') x where (x ->> 'id')::uuid = m.character_id), 0)) then raise exception 'traded'; end if;
  perform private.admin_restore_account(backup_id);
end $$;

revoke execute on function private.held, private.only_traded, public.market_box, public.market_load, public.market_list, public.market_buy, public.market_collect, public.admin_restore_character, public.admin_restore_account from public, anon, authenticated;
grant execute on function public.market_box, public.admin_restore_character, public.admin_restore_account to authenticated;
grant execute on function public.market_load, public.market_list, public.market_buy, public.market_collect to service_role;
