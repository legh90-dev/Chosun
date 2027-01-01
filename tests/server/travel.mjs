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

  const sum = (await pool.query(readFileSync(new URL('../../tools/ops/rides.sql', import.meta.url), 'utf8'))).rows;
  check('이용 집계가 삯표 번호, 길, 횟수, 쓴 골드를 내고 누구인지는 내지 않는다', sum.length > 0 && sum.every((l) => l.rev === 1 && Number(l.rides) > 0 && Number(l.gold_spent) > 0 && Number(l.level) >= 1 && !JSON.stringify(l).includes('활잡이')), JSON.stringify(sum[0]));
  await enter(alice, blade);
  check('다른 캐릭터의 골드와 있는 곳은 그대로다', (await at(blade)).startsWith('forest') && (await at(other)).startsWith('forest'));
} catch (e) {
  check('시험을 끝까지 마쳤다', false, e.stack);
}
await end();
