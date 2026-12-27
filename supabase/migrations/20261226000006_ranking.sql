-- v0.11.0 캐릭터 랭킹. 서버에 저장된 레벨과 경험치를 읽기만 한다.
-- 표는 바꾸지 않고 찾기용 색인과 함수 하나만 더한다. 되돌리기: supabase/rollback/ranking.sql

-- 순위 순서 그대로의 색인. 레벨, 그 레벨에서 모은 경험치, 만든 때
create index characters_ranking on public.characters (level desc, (coalesce((state ->> 'exp')::numeric, 0)) desc, created_at, id) where deleted_at is null;

-- from_rank위부터 쉰 명과, 부른 사람의 캐릭터 모두의 순위. 게임과 같이 로그인한 회원만 부를 수 있다.
-- 내보내는 것은 순위, 이름, 직업, 레벨, 내 것인지뿐이다.
create function public.ranking(from_rank int default 1) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (private.player()).id;
  start_at int := greatest(1, least(coalesce(from_rank, 1), 1000000));
begin
  if not private.spend(me, 'ranking', 12, 0.4) then raise exception 'slow'; end if;
  return jsonb_build_object(
    'total', (select count(*) from public.characters c where c.deleted_at is null),
    'rows', coalesce((
      select jsonb_agg(jsonb_build_object('rank', r.rank, 'name', r.name, 'classId', r.class_id, 'level', r.level, 'mine', r.owner = me) order by r.rank)
      from (
        select start_at - 1 + row_number() over (order by p.level desc, p.exp desc, p.created_at, p.id) as rank, p.* from (
          select c.name, c.class_id, c.level, c.owner, c.created_at, c.id, coalesce((c.state ->> 'exp')::numeric, 0) as exp
          from public.characters c where c.deleted_at is null
          order by c.level desc, coalesce((c.state ->> 'exp')::numeric, 0) desc, c.created_at, c.id
          offset start_at - 1 limit 50
        ) p
      ) r
    ), '[]'),
    'mine', coalesce((
      select jsonb_agg(jsonb_build_object('rank', m.rank, 'name', m.name, 'classId', m.class_id, 'level', m.level, 'mine', true) order by m.rank)
      from (
        select c.name, c.class_id, c.level, 1 + (
          select count(*) from public.characters o where o.deleted_at is null and (
            o.level > c.level
            or (o.level = c.level and coalesce((o.state ->> 'exp')::numeric, 0) > coalesce((c.state ->> 'exp')::numeric, 0))
            or (o.level = c.level and coalesce((o.state ->> 'exp')::numeric, 0) = coalesce((c.state ->> 'exp')::numeric, 0) and (o.created_at, o.id) < (c.created_at, c.id)))
        ) as rank
        from public.characters c where c.owner = me and c.deleted_at is null
      ) m
    ), '[]'));
end $$;
revoke execute on function public.ranking from public, anon;
grant execute on function public.ranking to authenticated;
