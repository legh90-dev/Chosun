/** 지도에서 삯을 내고 바로 떠나는 일을 진짜 PostgreSQL에서 확인한다. DB의 표와 함수는 바꾸지 않았다. 사용법: npm run test:travel */
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { kit } from './town-kit.mjs';
import { bundleIsFresh, playWith } from './playkit.mjs';

const { check, db, pool, person, make, row, play, session, enter, fill, rested, have, send, end } = await kit('travel', 25460);
try {
  const [alice, bob] = [await person('alice'), await person('bobby')];
  const [bow, blade, other] = [await make(alice, '활잡이'), await make(alice, '칼잡이', 'swordsman'), await make(bob, '남의것')];
  check('서버에 올릴 묶음이 지금 코드와 같다', bundleIsFresh);
  await enter(alice, bow);
  await enter(bob, other);
  const KEEP = [{ itemId: 'bow3', enhancementLevel: 10 }, { itemId: 'armor3', enhancementLevel: 8 }, { itemId: 'starIron', count: 12 }];
  const go = (to, price, o) => send(alice, bow, 'travel', { to, price }, o);
  const at = async (id = bow) => { const r = await row(id); return `${r.state.zone} ${r.gold} ${r.state.gold}`; };
  const logs = async () => (await pool.query(`select seq, r from private.play_log l, jsonb_array_elements(l.changes -> 'rides') r where character_id = $1 order by id`, [bow])).rows;
  // 숲(서울)에서 해안(대구)은 237km라 500냥의 두 배다.
  const FARE = 1000;
  const growth = (s) => JSON.stringify([s.level, s.exp, s.skills, s.inventory, s.equipped, s.attributes]);

  await fill(bow, KEEP, FARE - 1, { zone: 'forest' });
  const before = await row(bow);
  const short = await go('coast', FARE);
  check('한 냥이 모자라면 떠나지 않고 골드도 기록도 그대로다', short.result === 'gold' && (await at()) === `forest ${FARE - 1} ${FARE - 1}` && (await row(bow)).rev === before.rev, await at());
  check('거절할 때도 서버의 지금 기록을 돌려준다', short.full?.state.gold === FARE - 1 && short.full.state.zone === 'forest');

  await fill(bow, KEEP, 5000, { zone: 'forest' });
  const mine = await row(bow);
  const wrong = [];
  for (const [to, price] of [['coast', 0], ['coast', -5000], ['coast', FARE - 1], ['coast', 1e15], ['coast', FARE + 0.5], ['forest', 0], ['jeju', 0], ['cheongun', 0], ['__proto__', 0]]) { const a = await go(to, price); wrong.push(a.error ?? a.result); }
  await rested();
  for (const [to, price] of [['coast', '1000'], ['coast', null], [null, FARE], [['coast'], FARE], [{}, 0]]) { const a = await go(to, price); wrong.push(a.error ?? a.result); }
  check('삯을 속이거나 없는 곳, 잠긴 곳, 지금 있는 곳을 대면 떠나지 않는다', wrong.every((w) => ['changed', 'same', 'closed', 'form'].includes(w)) && (await row(bow)).rev === mine.rev, wrong.join());

  await rested();
  const one = randomUUID();
  const ok = await go('coast', FARE, { request: one });
  check('떠나면 골드와 있는 곳이 함께 바뀌고 두 골드 기록이 같다', ok.result === 'ok' && (await at()) === 'coast 4000 4000' && ok.full.state.zone === 'coast', await at());
  check('장비(+8, +10), 가방, 레벨, 무공 숙련은 그대로다', growth((await row(bow)).state) === growth(mine.state) && have((await row(bow)).state, 'bow3', 10) === 1);
  const again = [await go('coast', FARE, { request: one }), await go('field', 300, { request: one })];
  check('같은 번호로 다시 물으면 처음의 결과만 알려 주고 삯을 또 받지 않는다', again.every((a) => a.result === 'ok' && a.full.state.zone === 'coast') && (await at()) === 'coast 4000 4000', await at());
  check('새 번호로 다시 보내면 이미 그곳이라 삯을 받지 않는다', (await go('coast', FARE)).result === 'same' && (await at()) === 'coast 4000 4000');
  const hunted = () => play(alice, { op: 'report', v: 16, character: bow, session: session[bow], known: 0, batches: [{ n: 1, events: [['sort']] }] });
  await hunted();
  const noted = await logs();
  check('이동은 다음 보고와 함께 기록에 한 번만 남는다', noted.length === 1 && noted[0].r.from === 'forest' && noted[0].r.to === 'coast' && noted[0].r.fare === FARE && noted[0].r.at > 0, JSON.stringify(noted));

  await rested();
  await fill(bow, KEEP, 5000, { zone: 'forest' });
  const burst = await Promise.all(Array.from({ length: 10 }, () => go('coast', FARE)));
  check('열 번을 한꺼번에 눌러도 한 번만 떠나고 삯도 한 번만 낸다', burst.filter((b) => b.result === 'ok').length === 1 && burst.every((b) => b.result || b.error === 'busy') && (await at()) === 'coast 4000 4000', burst.map((b) => b.result ?? b.error).join());
  await rested();
  await fill(bow, KEEP, 5000, { zone: 'forest' });
  const same = randomUUID();
  const echo = await Promise.all(Array.from({ length: 8 }, () => go('coast', FARE, { request: same })));
  check('같은 번호가 겹쳐 와도 삯은 한 번만 낸다', echo.every((b) => b.result === 'ok' || b.error === 'busy') && (await at()) === 'coast 4000 4000', echo.map((b) => b.result ?? b.error).join());

  // 저장하지 못했을 때와, 저장한 뒤 답이 끊겼을 때
  await rested();
  await fill(bow, KEEP, 5000, { zone: 'forest' });
  const breaking = (when) => playWith({ ...db, rpc: async (role, who, name, args) => {
    if (name === 'play_commit' && when === 'before') throw new Error('끊김');
    const r = await db.rpc(role, who, name, args);
    if (name === 'play_commit' && when === 'after') throw new Error('끊김');
    return r;
  } });
  const req = randomUUID();
  const failed = await go('coast', FARE, { request: req, deps: breaking('before') }).catch((e) => e.message);
  check('저장하지 못하면 떠나지도 않고 골드도 줄지 않는다', failed === '끊김' && (await at()) === 'forest 5000 5000', await at());
  const lost = await go('coast', FARE, { request: req, deps: breaking('after') }).catch((e) => e.message);
  const mid = await at();
  const healed = await go('coast', FARE, { request: req });
  check('저장한 뒤 답이 끊겨도 같은 번호로 다시 물으면 한 번만 낸 채로 이어진다', lost === '끊김' && mid === 'coast 4000 4000' && healed.result === 'ok' && (await at()) === mid, `${mid} / ${await at()}`);

  // 권한
  await rested();
  const theirs = await send(bob, bow, 'travel', { to: 'forest', price: 60 }, {}).catch((e) => ({ error: e.message }));
  const stale = session[bow];
  await enter(alice, bow);
  const old = await play(alice, { op: 'travel', v: 16, character: bow, session: stale, request: randomUUID(), to: 'forest', price: 60 });
  const bad = await go('forest', 60, { request: '1' });
  check('남의 캐릭터, 지난 접속, 엉터리 번호로는 떠날 수 없다', !!theirs.error && old.error === 'taken_over' && bad.error === 'form' && (await at()) === 'coast 4000 4000', [theirs.error, old.error, bad.error].join());

  // 떠난 뒤의 보고가 이어지는지
  await rested();
  const report = await play(alice, { op: 'report', v: 16, character: bow, session: session[bow], known: 0, batches: [{ n: 1, events: [['zone', 'graves']] }] });
  const all = await logs();
  check('보고하지 못한 채 다시 들어와도 앞서 한 이동이 빠짐없이 기록된다', all.length === 4 && new Set(all.map((l) => l.r.at)).size === 4, `${all.length}건`);
  const back = await go('coast', 1000 / 2 * 3);
  check('떠난 뒤에도 걸어서 넘은 일이 이어서 저장되고, 거기서 다시 떠날 수 있다', report.seq === 1 && back.result === 'ok' && (await at()) === 'coast 2500 2500', `${JSON.stringify(report).slice(0, 80)} ${back.result ?? back.error} ${await at()}`);

  // 걸어서 넘었다는 보고로 삯을 피하려는 것
  await rested();
  const walks = async (from, hops) => {
    await fill(bow, KEEP, 5000, { zone: from });
    await enter(alice, bow);
    // 들어온 지 20초가 지난 것으로 한다.
    await pool.query(`update private.play_sessions set last_at = last_at - interval '20 seconds', play = case when play ? 'at' then jsonb_set(play, '{at}', to_jsonb((play ->> 'at')::numeric - 20000)) else play end where character_id = $1`, [bow]);
    const a = await play(alice, { op: 'report', v: 16, character: bow, session: session[bow], known: 0, batches: [{ n: 1, events: hops.map((z) => ['zone', z]) }] });
    return `${a.refused === true} ${await at()}`;
  };
  check('이웃하지 않은 사냥터로 걸어갔다고 꾸미면 옮겨지지 않는다', (await walks('forest', ['hellgate'])) === 'true forest 5000 5000' && (await walks('hellgate', ['forest'])) === 'true hellgate 5000 5000');
  check('이웃 사냥터로 걸어서 넘는 것은 삯 없이 그대로 된다', (await walks('field', ['forest'])) === 'false forest 5000 5000' && (await walks('field', ['valley'])) === 'false valley 5000 5000');
  // 쌓아 둔 20초와 방금 지난 20초로는 다섯 곳(한 곳에 8초 남짓)을 넘지 못한다.
  const chain = await walks('forest', ['field', 'valley', 'blackwood', 'stronghold', 'coast', 'graves', 'wraithvale', 'ghostwood', 'hellgate']);
  check('이웃을 한꺼번에 잇따라 대어도 걸을 수 있는 만큼만 간다', /^true (forest|field|valley|blackwood|stronghold|coast) 5000 5000$/.test(chain), chain);
  const here = await at();
  const oldPage = await play(alice, { op: 'travel', v: 15, character: bow, session: session[bow], request: randomUUID(), to: 'forest', price: 0 });
  check('무료 이동이 남아 있는 옛 화면은 새로 열게 한다', oldPage.error === 'update' && (await at()) === here, JSON.stringify(oldPage));

  // 이미 처리한 옛 요청이 길에서 늦어져 뒤늦게 온다
  await rested();
  await fill(bow, KEEP, 5000, { zone: 'forest' });
  await enter(alice, bow);
  const lateOne = randomUUID();
  const first = await go('coast', FARE, { request: lateOne });
  const second = await go('forest', 60);
  const replay = await go('coast', FARE, { request: lateOne });
  check('다른 곳으로 떠난 뒤에 옛 요청이 다시 와도 삯을 또 받거나 되돌려 보내지 않는다', [first, second, replay].every((a) => a.result === 'ok') && replay.full.state.zone === 'forest' && (await at()) === 'forest 3940 3940', await at());

  // 서로 다른 곳으로 한꺼번에 떠난다. 먼저 저장된 하나만 그 값에 가고, 나머지는 있는 곳이 바뀌어 다시 셈한다
  await rested();
  await fill(bow, KEEP, 5000, { zone: 'forest' });
  await enter(alice, bow);
  const { rows: [{ n: had }] } = await pool.query(`select count(*)::int as n from private.play_log l, jsonb_array_elements(l.changes -> 'rides') r where character_id = $1`, [bow]);
  const many = await Promise.all([['coast', 1000], ['field', 300], ['valley', 200], ['graves', 1100], ['hellgate', 800]].map(([to, price]) => go(to, price)));
  await enter(alice, bow);
  const { rows: went } = await pool.query(`select r from private.play_log l, jsonb_array_elements(l.changes -> 'rides') r where character_id = $1 order by l.id, (r ->> 'at')::bigint offset $2`, [bow, had]);
  const trail = went.map((l) => l.r);
  const end = (await row(bow)).state;
  check('다섯 곳으로 한꺼번에 떠나도 성공한 만큼만, 이어진 길로 한 번씩만 낸다', trail.length === many.filter((a) => a.result === 'ok').length && trail.length >= 1 && end.gold === 5000 - trail.reduce((n, l) => n + l.fare, 0) && end.zone === trail.at(-1).to && trail.every((l, i) => l.from === (i ? trail[i - 1].to : 'forest')), `${many.map((a) => a.result ?? a.error)} ${end.gold}`);

  // 기기가 시간과 자리를 꾸민다. 서버는 자기 시계와 자기가 적어 둔 것만 본다
  await rested();
  const lie = async (events, more = {}) => {
    await fill(bow, KEEP, 5000, { zone: 'forest' });
    await enter(alice, bow);
    // 걷는 시간을 다 쓴 것으로 한다.
    await pool.query(`update private.play_sessions set play = jsonb_set(play, '{walk}', '{"left":0,"top":false}') where character_id = $1`, [bow]);
    const a = await play(alice, { op: 'report', v: 16, character: bow, session: session[bow], known: 0, batches: [{ n: 1, events, ...(more.batch ?? {}) }], ...more });
    return `${a.refused === true} ${(await at()).split(' ')[0]}`;
  };
  const far = Date.now() + 3600_000;
  const lies = [
    await lie([['zone', 'field', far]]), await lie([['zone', 'field', { at: far, sec: 999 }]]), await lie([['zone', 'field']], { now: far, at: far, sec: 999, elapsed: 999 }),
    await lie([['zone', 'field']], { batch: { at: far, sec: 999 } }), await lie([['zone', 'field']], { settings: { walk: { left: 999 }, zone: 'valley' } }), await lie([['zone', 'field']], { play: { walk: { left: 999 } }, state: { zone: 'valley' } }),
  ];
  check('기기가 걸은 시간, 끝난 때, 자리를 무엇이라고 보내든 걷는 시간으로 치지 않는다', lies.every((l) => l === 'true forest'), lies.join(' / '));
  await rested();
  await fill(bow, KEEP, 5000, { zone: 'forest' });
  for (let i = 0; i < 12; i++) { await enter(alice, bow); if (i === 0) await pool.query(`update private.play_sessions set play = jsonb_set(play, '{walk}', '{"left":0,"top":false}') where character_id = $1`, [bow]); await rested(); }
  const { rows: [{ left }] } = await pool.query(`select (play -> 'walk' ->> 'left')::float as left from private.play_sessions where character_id = $1`, [bow]);
  check('열두 번 드나들어도 걷는 시간은 실제로 흐른 만큼만 쌓인다', left < 7, `${left.toFixed(1)}초`);
  const direct = [];
  for (const role of ['anon', 'authenticated']) for (const q of [`update public.characters set state = jsonb_set(state, '{zone}', '"hellgate"')`, `update private.play_sessions set play = '{}'`, `select * from private.play_log`]) direct.push(await db.as(role, alice, q).then(() => '됨', (e) => e.message));
  check('로그인한 기기가 있는 곳, 걷는 시간, 이동 기록에 바로 닿을 수 없다', direct.every((m) => /permission denied/.test(m)), direct.map((m) => m.slice(0, 24)).join('|'));

  // 쓰러진 채로 떠나기. 지금 서버는 이것을 알 길이 없다(docs/v0.17.0-dev15-stability.md). 이 시험이 달라지면 문서도 고쳐야 한다
  await rested();
  await fill(bow, KEEP, 5000, { zone: 'forest' });
  await enter(alice, bow);
  const dying = await play(alice, { op: 'report', v: 16, character: bow, session: session[bow], known: 0, hp: 0, dead: true, batches: [{ n: 1, events: [['die'], ['dead', 1], ['revive']] }], settings: { hp: 0, dead: true } });
  const down = (await row(bow)).state;
  check('[한계] 서버는 쓰러졌다는 말을 모르는 일로 거절하고, 생명을 저장하지 않는다', dying.refused === true && !('hp' in down) && !('dead' in down));
  const ghost = await go('coast', FARE);
  check('[한계] 그래서 쓰러진 채 떠나는 것을 막지 못하지만, 삯은 그대로 내고 얻는 것이 없다', ghost.result === 'ok' && (await at()) === 'coast 4000 4000' && growth((await row(bow)).state) === growth(down), await at());

  // 이동 기록과 집계를 따로 셈한 것과 견준다
  await pool.query(`delete from private.play_log`);
  await pool.query(`update private.play_sessions set play = play - 'rides'`);
  const DAY = [ // [누구, 캐릭터, 떠난 곳, 갈 곳, 삯, 가진 골드, 레벨, 기기가 댄 화면, 적힐 화면]
    [alice, bow, 'forest', 'coast', 1000, 1500, 40, 'map', 'map'], [alice, bow, 'forest', 'coast', 1000, 9000, 60, 'map', 'map'], [alice, blade, 'forest', 'coast', 1000, 4000, 50, 'map', 'map'],
    [alice, blade, 'forest', 'field', 300, 1000, 50, 'menu', 'menu'], [bob, other, 'coast', 'forest', 60, 80, 3, 'station', 'station'], [bob, other, 'forest', 'valley', 200, 250, 3, 'ferry', 'ferry'],
    [bob, other, 'forest', 'valley', 200, 250, 3, '훔친 값', 'unknown'], [bob, other, 'forest', 'valley', 200, 250, 3, undefined, 'unknown'], [bob, other, 'forest', 'valley', 200, 250, 3, { a: 1 }, 'unknown'],
  ];
  // 한 번도 접속하지 않은 캐릭터는 첫 접속에서 기록이 다듬어진다. 채우기 전에 들어간다.
  await enter(alice, blade);
  for (const [who, id, from, to, price, gold, level, by] of DAY) {
    await rested();
    await fill(id, KEEP, gold, { zone: from, level });
    await pool.query('update public.characters set level = $2 where id = $1', [id, level]);
    await enter(who, id);
    const a = await send(who, id, 'travel', { to, price, by });
    if (a.result !== 'ok') throw new Error(`집계 준비: ${from}>${to} ${JSON.stringify(a).slice(0, 120)}`);
    // 적지 않은 이동은 다음에 들어올 때나 보고할 때 기록표로 간다.
    await enter(who, id);
  }
  // 걸어서 두 번 넘는다.
  await rested();
  await fill(bow, KEEP, 100, { zone: 'field' });
  await enter(alice, bow);
  // 앞에서 걷는 시간을 다 쓴 것으로 해 두었으므로, 충분히 걸은 것으로 되돌린다.
  await pool.query(`update private.play_sessions set play = jsonb_set(play, '{walk}', '{"left":20,"top":false}') where character_id = $1`, [bow]);
  const walked = await play(alice, { op: 'report', v: 16, character: bow, session: session[bow], known: 0, batches: [{ n: 1, events: [['zone', 'forest'], ['zone', 'field']] }] });
  const sql = async (name) => (await pool.query(readFileSync(new URL(`../../tools/ops/${name}.sql`, import.meta.url), 'utf8'))).rows;
  const median = (l) => { const s = [...l].sort((a, b) => a - b); return (s[(s.length - 1) >> 1] + s[s.length >> 1]) / 2; };
  const group = (key) => Object.values(DAY.reduce((o, d) => { (o[key(d)] ??= []).push(d); return o; }, {}));
  const want = group((d) => [d[2], d[3], d[8]].join()).map((l) => [1, l[0][2], l[0][3], l[0][8], l.length, new Set(l.map((d) => d[1])).size, l[0][4], l.reduce((n, d) => n + d[4], 0), median(l.map((d) => d[6])), median(l.map((d) => d[5])), median(l.map((d) => d[5] - d[4])), Number(median(l.map((d) => d[4] / d[5])).toFixed(4))].join()).sort();
  const got = (await sql('rides')).map((l) => [l.rev, l.from_zone, l.to_zone, l.way, l.rides, l.characters, l.fare, l.gold_spent, l.level, l.gold_before, l.gold_after, l.gold_share].map((v, i) => (i < 1 || i > 3 ? Number(v) : v)).join()).sort();
  check('집계(rides.sql)의 삯, 출발과 도착, 수단, 레벨, 앞뒤 골드, 횟수가 따로 셈한 것과 모두 같다', got.join('|') === want.join('|') && got.length === 5, got.join(' | '));
  const zones = await sql('ride-zones');
  const wantZones = group((d) => d[3]).map((l) => [l[0][3], l.length, Math.round(l.reduce((n, d) => n + d[4], 0) / l.length), ...['map', 'menu', 'station', 'ferry'].map((w) => l.filter((d) => d[8] === w).length), { field: 1, forest: 1 }[l[0][3]] ?? 0, Number((l.filter((d) => d[4] / d[5] > 0.5).length / l.length).toFixed(4))].join()).sort();
  const gotZones = zones.map((z) => [z.zone, ...[z.rides, z.fare_avg, z.by_map, z.by_menu, z.by_station, z.by_ferry, z.walks, z.heavy].map(Number)].join()).sort();
  check('사냥터별 집계(ride-zones.sql)도 같고, 걸어서 넘은 횟수가 함께 나온다', walked.refused === false && gotZones.join('|') === wantZones.join('|') && zones.every((z) => z.hint === '표본 부족'), gotZones.join(' | '));
  check('집계는 누구인지를 내지 않는다', !/활잡이|칼잡이|남의것|[0-9a-f]{8}-/.test(JSON.stringify([await sql('rides'), zones])));
  await pool.query(`insert into private.play_log (character_id, session, seq, before, after, changes) select character_id, gen_random_uuid(), 1, before, after, jsonb_build_object('rides', jsonb_build_array(jsonb_build_object('at', 1, 'from', 'forest', 'to', z.to, 'fare', z.fare, 'rev', 1, 'level', 50, 'gold', z.gold, 'by', 'map'))) from (select * from private.play_log limit 1) l, (values ('blackwood', 700, 1400), ('stronghold', 900, 500000), ('graves', 1100, 20000)) as z("to", fare, gold), generate_series(1, 30)`);
  const hints = Object.fromEntries((await sql('ride-zones')).filter((z) => Number(z.rides) >= 30).map((z) => [z.zone, z.hint]));
  check('가진 골드에 견주어 비싼 곳과 싼 곳을 가려 준다', hints.blackwood === '비싼지 볼 것' && hints.stronghold === '싼지 볼 것' && hints.graves === '보통', JSON.stringify(hints));
  await pool.query(`update public.characters set state = state || '{"zone":"forest"}' where id = any($1)`, [[blade, other]]);
  await enter(alice, blade);
  check('다른 캐릭터의 골드와 있는 곳은 그대로다', (await at(blade)).startsWith('forest') && (await at(other)).startsWith('forest'));
} catch (e) {
  check('시험을 끝까지 마쳤다', false, e.stack);
}
await end();
