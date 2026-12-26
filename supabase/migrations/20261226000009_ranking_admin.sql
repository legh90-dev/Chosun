-- v0.12.1: 관리자 계정의 캐릭터를 랭킹에서 뺀다. 순위는 나머지끼리 매기며, 캐릭터의 기록은 바꾸지 않는다.
-- 관리자도 랭킹은 볼 수 있고, hidden으로 자기 캐릭터가 빠졌음을 안다. 되돌리기: supabase/rollback/ranking_admin.sql
create or replace function public.ranking(from_rank int default 1) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  who public.profiles := private.player();
  me uuid := who.id;
  start_at int := greatest(1, least(coalesce(from_rank, 1), 1000000));
  staff uuid[] := coalesce((select array_agg(p.id) from public.profiles p where p.role = 'admin'), '{}');
begin
  if not private.spend(me, 'ranking', 12, 0.4) then raise exception 'slow'; end if;
  return jsonb_build_object(
    'hidden', who.role = 'admin',
    'total', (select count(*) from public.characters c where c.deleted_at is null and c.owner <> all (staff)),
    'rows', coalesce((
      select jsonb_agg(jsonb_build_object('rank', r.rank, 'name', r.name, 'classId', r.class_id, 'level', r.level, 'mine', r.owner = me) order by r.rank)
      from (
        select start_at - 1 + row_number() over (order by p.level desc, p.exp desc, p.created_at, p.id) as rank, p.* from (
          select c.name, c.class_id, c.level, c.owner, c.created_at, c.id, coalesce((c.state ->> 'exp')::numeric, 0) as exp
          from public.characters c where c.deleted_at is null and c.owner <> all (staff)
          order by c.level desc, coalesce((c.state ->> 'exp')::numeric, 0) desc, c.created_at, c.id
          offset start_at - 1 limit 50
        ) p
      ) r
    ), '[]'),
    'mine', coalesce((
      select jsonb_agg(jsonb_build_object('rank', m.rank, 'name', m.name, 'classId', m.class_id, 'level', m.level, 'mine', true) order by m.rank)
      from (
        select c.name, c.class_id, c.level, 1 + (
          select count(*) from public.characters o where o.deleted_at is null and o.owner <> all (staff) and (
            o.level > c.level
            or (o.level = c.level and coalesce((o.state ->> 'exp')::numeric, 0) > coalesce((c.state ->> 'exp')::numeric, 0))
            or (o.level = c.level and coalesce((o.state ->> 'exp')::numeric, 0) = coalesce((c.state ->> 'exp')::numeric, 0) and (o.created_at, o.id) < (c.created_at, c.id)))
        ) as rank
        from public.characters c where c.owner = me and c.deleted_at is null and c.owner <> all (staff)
      ) m
    ), '[]'));
end $$;
