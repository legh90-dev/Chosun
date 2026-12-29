-- 20261229000012_forge_break.sql을 되돌린다. 캐릭터의 기록은 바꾸지 않는다. 부서진 장비가 돌아오지는 않는다.
-- 먼저 서버 함수 play를 앞의 판으로 돌려놓는다. 어느 기록이 부서진 것인지는 사라지므로 필요하면 private.forge_log를 따로 보관한다.
-- done이 있으면 이미 처리한 요청의 결과다
create or replace function public.forge_load(who uuid, character_id uuid, play_session uuid, request uuid) returns jsonb language plpgsql security definer set search_path = '' as $$
declare got jsonb := public.play_load(who, character_id, play_session);
begin
  if got ? 'error' then return got; end if;
  return got || jsonb_build_object('done', (select jsonb_build_object('itemId', f.item_id, 'from', f.from_level, 'to', f.to_level, 'success', f.success)
    from private.forge_log f where f.character_id = forge_load.character_id and f.request = forge_load.request));
end $$;

-- attempt는 src/systems/forge.ts의 ForgeTry
create or replace function public.forge_commit(who uuid, character_id uuid, play_session uuid, base_rev int, base_seq int, at_ms bigint, new_state jsonb, new_play jsonb, request uuid, attempt jsonb) returns text language plpgsql security definer set search_path = '' as $$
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

alter table private.forge_log drop column broken;
