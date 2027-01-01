-- 사냥터로 바로 떠난 이용을 길과 수단별로 모은다. 읽기만 하며, 누구인지는 내지 않는다.
-- way는 떠난 화면이다: map(팔도 지도), menu(사냥터 메뉴), station(역참), ferry(나루). 기기가 알려 준 값이라 참고로만 본다.
-- level, gold_before, gold_after, gold_share는 가운데 값이다. gold_share는 떠나기 전에 가진 골드에서 삯이 차지한 비율이다.
select (r ->> 'rev')::int as rev, r ->> 'from' as from_zone, r ->> 'to' as to_zone, coalesce(r ->> 'by', 'unknown') as way,
       count(*) as rides, count(distinct l.character_id) as characters,
       max((r ->> 'fare')::bigint) as fare, sum((r ->> 'fare')::bigint) as gold_spent,
       percentile_cont(0.5) within group (order by (r ->> 'level')::numeric) as level,
       percentile_cont(0.5) within group (order by (r ->> 'gold')::numeric) as gold_before,
       percentile_cont(0.5) within group (order by (r ->> 'gold')::numeric - (r ->> 'fare')::numeric) as gold_after,
       round((percentile_cont(0.5) within group (order by (r ->> 'fare')::numeric / greatest((r ->> 'gold')::numeric, 1)))::numeric, 4) as gold_share
from private.play_log l, jsonb_array_elements(l.changes -> 'rides') r
where l.changes ? 'rides'
group by 1, 2, 3, 4
order by rides desc, 1, 2, 3, 4;
