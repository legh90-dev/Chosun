-- 20270102000015_market.sql을 되돌린다. 캐릭터의 기록은 바꾸지 않는다.
-- 맡아 둔 아이템과 찾아가지 않은 대금이 사라지므로, 모두 찾아간 뒤에만 되돌린다. 남은 것이 있으면 멈춘다.
-- 먼저 사이트와 서버 함수 play를 앞의 판으로 돌려놓는다. 거래 기록이 필요하면 private.listings와 private.market_log를 따로 보관한다.
-- 한 트랜잭션으로 실행한다.
begin;
lock table private.listings, private.posts in access exclusive mode;
do $$ begin
  if exists (select 1 from private.listings l where l.collected_at is null) then raise exception '맡아 둔 것이 남아 있다'; end if;
end $$;
drop function public.admin_restore_character(bigint);
drop function public.admin_restore_account(bigint);
alter function private.admin_restore_character(bigint) set schema public;
alter function private.admin_restore_account(bigint) set schema public;
grant execute on function public.admin_restore_character, public.admin_restore_account to authenticated;
drop function public.market_collect(uuid, uuid, uuid, int, int, bigint, jsonb, jsonb, uuid, bigint);
drop function public.market_buy(uuid, uuid, uuid, int, int, bigint, jsonb, jsonb, uuid, bigint, bigint);
drop function public.market_list(uuid, uuid, uuid, int, int, bigint, jsonb, jsonb, uuid, text, text, jsonb);
drop function private.only_traded(jsonb, jsonb, jsonb, bigint);
drop function public.market_load(uuid, uuid, uuid, uuid, bigint);
drop function public.market_box();
create or replace function private.post_view(p private.posts, me public.profiles, full_text boolean) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', p.id, 'board', p.board, 'title', p.title, 'staff', p.staff, 'pinned', p.pinned,
    'author', case when p.staff then '운영자' else coalesce((select c.name from public.characters c where c.id = p.character_id), '떠난 이') end,
    'at', floor(extract(epoch from p.created_at) * 1000), 'editedAt', floor(extract(epoch from p.edited_at) * 1000),
    'canEdit', case when p.board = 'notice' then me.role = 'admin' else p.owner = me.id and p.status is distinct from 'sold' and p.status is distinct from 'closed' end,
    'canDelete', me.role = 'admin' or (p.owner = me.id and p.board <> 'notice'))
    || case when p.board = 'trade' then jsonb_build_object('item', jsonb_build_object('itemId', p.item_id, 'enhancementLevel', p.item_level, 'count', p.item_count, 'price', p.price, 'status', p.status)) else '{}' end
    || case when full_text then jsonb_build_object('body', p.body) else '{}' end
$$;

create or replace function public.board_write(board_name text, character_id uuid, title text, body text, request uuid, pinned boolean default false, offer jsonb default null) returns bigint language plpgsql security definer set search_path = '' as $$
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

create or replace function public.board_delete(post_id bigint) returns void language plpgsql security definer set search_path = '' as $$
declare
  me public.profiles := private.player();
  p private.posts := private.post(post_id);
begin
  if me.role <> 'admin' and (p.owner <> me.id or p.board = 'notice') then raise exception 'denied'; end if;
  update private.posts x set deleted_at = now(), deleted_by = me.id where x.id = p.id;
end $$;

create or replace function public.board_finish(post_id bigint, result text) returns void language plpgsql security definer set search_path = '' as $$
declare
  me public.profiles := private.player();
  p private.posts := private.post(post_id);
begin
  if p.owner <> me.id then raise exception 'denied'; end if;
  if result is null or result not in ('sold', 'closed') or p.board <> 'trade' then raise exception 'form'; end if;
  if p.status <> 'open' then raise exception 'closed'; end if;
  update private.posts x set status = result where x.id = p.id;
end $$;

drop function private.held(bigint);
drop table private.market_log;
drop table private.listings;
commit;
