-- v0.16.0: 강화의 끝을 +7로 두고, +4부터는 실패하면 장비가 부서진다.
-- 캐릭터, 창고, 앞의 강화 기록은 바꾸지 않는다. 이미 있는 +8 이상의 장비도 그대로다. 강화 기록에 칸 하나를 더하고 함수 둘을 바꿀 뿐이다.
-- 규칙은 Edge Function `play`가 정하고, 여기서는 같은 규칙을 다시 견주어 어긋나면 저장하지 않는다.
-- 이 변경을 먼저 적용하고 곧바로 서버 함수를 올린다. 그 사이의 강화는 실패하면 저장되지 않을 뿐 골드와 장비를 잃지 않는다.
-- 되돌리는 방법은 supabase/rollback/forge_break.sql.

-- 부서졌는지. 앞의 기록은 모두 부서지지 않은 것이다
alter table private.forge_log add column broken boolean not null default false check (not (broken and success));

create or replace function public.forge_load(who uuid, character_id uuid, play_session uuid, request uuid) returns jsonb language plpgsql security definer set search_path = '' as $$
declare got jsonb := public.play_load(who, character_id, play_session);
begin
  if got ? 'error' then return got; end if;
  return got || jsonb_build_object('done', (select jsonb_build_object('itemId', f.item_id, 'from', f.from_level, 'to', f.to_level, 'success', f.success, 'broken', f.broken)
    from private.forge_log f where f.character_id = forge_load.character_id and f.request = forge_load.request));
end $$;

-- attempt는 src/systems/forge.ts의 ForgeTry
create or replace function public.forge_commit(who uuid, character_id uuid, play_session uuid, base_rev int, base_seq int, at_ms bigint, new_state jsonb, new_play jsonb, request uuid, attempt jsonb) returns text language plpgsql security definer set search_path = '' as $$
declare
  old jsonb;
  want jsonb;
  item text := attempt ->> 'itemId';
  lvl int := (attempt ->> 'from')::int;
  won boolean := (attempt ->> 'success')::boolean;
  broke boolean := coalesce((attempt ->> 'broken')::boolean, false);
  saved text;
begin
  perform private.member(who);
  select c.state into old from public.characters c where c.id = character_id and c.owner = who for update;
  saved := public.play_commit(who, character_id, play_session, base_rev, base_seq, base_seq, at_ms, new_state, new_play, null, null);
  if saved <> 'ok' then return saved; end if;
  if won is null or won <> ((attempt ->> 'roll')::float8 < (attempt ->> 'chance')::float8) then raise exception 'unequal'; end if;
  -- src/data/enhance.ts와 같은 한도: +7이 끝이고, +3까지는 실패가 없으며, +4부터의 실패는 언제나 부서진다.
  if lvl is null or lvl not between 0 and 6 or (lvl < 3 and not won) or broke <> (lvl >= 3 and not won) then raise exception 'unequal'; end if;
  want := private.shift(private.holdings(old), 'starIron/0', -(attempt ->> 'iron')::int);
  if won or broke then want := private.shift(want, concat_ws('/', item, lvl), -1); end if;
  if won then want := private.shift(want, concat_ws('/', item, attempt ->> 'to'), 1); end if;
  perform private.same_but(old, new_state, want, (attempt ->> 'gold')::bigint);
  insert into private.forge_log (character_id, request, owner, item_id, from_level, to_level, success, broken, chance, roll, gold, iron, rev)
    values (forge_commit.character_id, forge_commit.request, who, item, lvl, (attempt ->> 'to')::int, won, broke, (attempt ->> 'chance')::real, (attempt ->> 'roll')::real, (attempt ->> 'gold')::bigint, (attempt ->> 'iron')::int, base_rev + 1);
  return 'ok';
end $$;
