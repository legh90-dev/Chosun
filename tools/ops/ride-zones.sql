-- 도착한 사냥터마다 삯이 알맞은지 본다. 읽기만 하며, 누구인지는 내지 않는다.
-- walks는 삯 없이 걸어서 들어온 횟수, heavy는 가진 골드의 절반 넘게 낸 이동의 비율이다.
-- hint는 어디를 먼저 볼지 알려 주는 표시일 뿐이다. 이동이 30번보다 적으면 판단하지 않는다.
with ride as (
  select (r ->> 'rev')::int as rev, r ->> 'to' as zone, r ->> 'by' as way, l.character_id, (r ->> 'fare')::numeric as fare, (r ->> 'level')::numeric as level,
         (r ->> 'fare')::numeric / greatest((r ->> 'gold')::numeric, 1) as share
  from private.play_log l, jsonb_array_elements(l.changes -> 'rides') r where l.changes ? 'rides'
), walk as (
  select split_part(w.key, '>', 2) as zone, sum(w.value::bigint) as walks
  from private.play_log l, jsonb_each_text(l.changes -> 'walks') w where l.changes ? 'walks' group by 1
), sums as (
  select rev, zone, count(*) as rides, count(distinct character_id) as characters, round(avg(fare)) as fare_avg,
         percentile_cont(0.5) within group (order by level) as level,
         round((percentile_cont(0.5) within group (order by share))::numeric, 4) as share_mid, round((percentile_cont(0.9) within group (order by share))::numeric, 4) as share_high,
         round(avg((share > 0.5)::int), 4) as heavy,
         count(*) filter (where way = 'map') as by_map, count(*) filter (where way = 'menu') as by_menu, count(*) filter (where way = 'station') as by_station, count(*) filter (where way = 'ferry') as by_ferry
  from ride group by rev, zone
)
select s.*, coalesce(w.walks, 0) as walks,
       case when rides < 30 then '표본 부족' when share_mid > 0.3 or heavy > 0.2 then '비싼지 볼 것' when share_high < 0.005 then '싼지 볼 것' else '보통' end as hint
from sums s left join walk w using (zone)
order by rev, share_mid desc, zone;
