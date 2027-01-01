-- 사냥터로 바로 떠난 이용의 집계. 읽기만 하며, 누구인지는 내지 않는다. 삯을 고칠 때 본다.
-- gold_share는 떠나기 전에 가진 골드에서 삯이 차지한 비율의 가운데 값이다.
select (r ->> 'rev')::int as rev, r ->> 'from' as from_zone, r ->> 'to' as to_zone,
       count(*) as rides, count(distinct l.character_id) as characters, sum((r ->> 'fare')::bigint) as gold_spent,
       percentile_cont(0.5) within group (order by (r ->> 'level')::numeric) as level,
       round((percentile_cont(0.5) within group (order by (r ->> 'fare')::numeric / greatest((r ->> 'gold')::numeric, 1)))::numeric, 4) as gold_share
from private.play_log l, jsonb_array_elements(l.changes -> 'rides') r
where l.changes ? 'rides'
group by 1, 2, 3
order by rides desc, 1, 2, 3;
