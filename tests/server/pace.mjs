/**
 * 사냥으로 인정받는 양이 서버의 시계를 넘지 못하는지 진짜 PostgreSQL에서 확인한다. 사용법: npm run test:pace
 * 시간은 기다리지 않고, 서버가 적어 둔 시각을 뒤로 옮겨 흐른 것처럼 한다.
 */
import { startDb } from './db.mjs';
import { playWith } from './playkit.mjs';

let failed = 0;
const check = (name, ok, detail = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  [pace] ${name}${detail !== '' ? `  (${detail})` : ''}`);
};
/** 1레벨 궁수가 토끼 한 마리에 드는 것으로 치는 가장 짧은 시간(초)과 처음에 받는 시간(초). growth.ts의 값이다 */
const [FASTEST, START] = [0.6, 10];
const db = await startDb(25456);
try {
  const { pool, rpc } = db;
  const call = playWith(db);
  let made = 0;
  async function hunter() {
    const login = `pace_${++made}`;
    const { rows: [{ id: who }] } = await pool.query('insert into auth.users (email) values ($1) returning id', [login]);
    await pool.query('insert into public.profiles (id, login_id) values ($1, $2)', [who, login]);
    const character = await rpc('authenticated', who, 'create_character', { new_name: `시험${made}`, new_class: 'archer' });
    const t = { session: '', n: 0, no: 0, tickets: {}, zone: 'forest', started: Date.now(), moved: 0 };
    const play = (body) => call(who, { v: 14, character, ...body });
    const enter = async () => {
      // 빈도 제한에 기대지 않고 확인한다.
      await pool.query('delete from private.throttle');
      const got = await play({ op: 'enter' });
      if (got.session) Object.assign(t, { session: got.session, tickets: got.tickets, n: 0, no: 0 });
      return got;
    };
    const events = (count) => Array.from({ length: count }, () => { const no = ++t.no; const type = t.zone === 'forest' ? 'rabbit' : null; return [['kill', type, no, -1]]; }).flat();
    const report = async (batches, extra = {}) => {
      await pool.query('delete from private.throttle');
      return play({ op: 'report', session: t.session, known: 0, mark: 0, settings: null, batches, ...extra });
    };
    const hunt = (count, extra) => report([{ n: ++t.n, events: events(count) }], extra);
    const kills = async () => Object.values((await pool.query('select state from public.characters where id = $1', [character])).rows[0].state.progress ?? {}).reduce((n, z) => n + z.kills, 0);
    const later = async (sec) => {
      t.moved += sec;
      await pool.query(`update private.play_sessions set last_at = last_at - make_interval(secs => $2), play = case when play ? 'at' then jsonb_set(play, '{at}', to_jsonb((play ->> 'at')::numeric - $2 * 1000)) else play end where character_id = $1`, [character, sec]);
    };
    /** 처음부터 지금까지 인정받을 수 있는 가장 많은 처치 */
    const most = () => Math.floor((START + t.moved + (Date.now() - t.started) / 1000 + 1) / FASTEST);
    const why = async () => (await pool.query('select why, count(*)::int as n from private.play_rejects where character_id = $1 group by 1 order by 1', [character])).rows.filter((r) => r.why !== 'differs').map((r) => `${r.why} ${r.n}`).join();
    return { t, who, character, play, enter, report, hunt, events, kills, later, most, why };
  }

  // --- 정상 사냥 ---
  const a = await hunter();
  await a.enter();
  for (let i = 0; i < 9; i++) { await a.later(20); await a.hunt(12); }
  check('정상 사냥(1분에 36마리)은 하나도 거절되지 않는다', (await a.kills()) === 108 && (await a.why()) === '', `${await a.kills()}/108`);
  for (let i = 0; i < 4; i++) { await a.enter(); await a.later(20); await a.hunt(12); }
  check('이따금 다시 들어와도 사냥이 그대로 인정된다', (await a.kills()) === 156 && (await a.why()) === '', `${await a.kills()}/156`);

  // --- 되풀이해 들어가기 ---
  const b = await hunter();
  for (let i = 0; i < 20; i++) { await b.enter(); await b.hunt(40); }
  check('쉬지 않고 20번 들어가도 처음의 시간은 한 번만 받는다', (await b.kills()) <= b.most(), `${await b.kills()}마리, 고치기 전이면 약 ${20 * Math.floor(START / FASTEST)}`);
  const c = await hunter();
  for (let i = 0; i < 18; i++) { await c.enter(); await c.hunt(40); await c.later(5); await c.hunt(40); }
  check('5초마다 들어가도 흐른 시간만큼만 인정된다', (await c.kills()) <= c.most(), `90초에 ${await c.kills()}마리, 한도 ${c.most()}`);
  const both = await hunter();
  await both.enter();
  await both.hunt(40);
  const before = await both.kills();
  await pool.query('delete from private.throttle');
  await Promise.all(Array.from({ length: 6 }, () => both.play({ op: 'enter' })));
  await both.enter();
  await both.hunt(40);
  check('여러 번 동시에 들어가도 시간을 새로 받지 못한다', (await both.kills()) <= both.most() && (await both.kills()) - before <= 3, `${before} → ${await both.kills()}`);

  const s = await hunter();
  await s.enter();
  await pool.query(`update public.characters set state = jsonb_set(jsonb_set(state, '{skills,heavyShot,isLearned}', 'true'), '{slots,0}', '"heavyShot"') where id = $1`, [s.character]);
  const mastery = async () => (await pool.query('select state from public.characters where id = $1', [s.character])).rows[0].state.skills.heavyShot.mastery;
  const drill = async () => { await s.enter(); await s.report([{ n: ++s.t.n, events: Array.from({ length: 10 }, () => ['train', 'heavyShot', 1, 0, 0, 0]) }]); return mastery(); };
  const once = await drill();
  for (let i = 0; i < 10; i++) await drill();
  check('되풀이해 들어가도 무공의 숙련 한도를 새로 받지 못한다', once > 0 && (await mastery()) === once, `${once} → ${await mastery()}`);

  // --- 나가 있던 시간 ---
  const d = await hunter();
  await d.enter();
  await d.hunt(40);
  const spent = await d.kills();
  await d.later(3600);
  await d.enter();
  await d.hunt(60);
  check('한 시간 뒤에 들어와도 처음 들어온 만큼만 받는다', (await d.kills()) - spent >= 16 && (await d.kills()) - spent <= 18, `${(await d.kills()) - spent}마리`);

  // --- 사냥터를 되풀이해 옮기기 ---
  const e = await hunter();
  await e.enter();
  for (let i = 0; i < 20; i++) await e.report([{ n: ++e.t.n, events: [...e.events(40), ['zone', 'field'], ['zone', 'forest']] }]);
  check('사냥터를 20번 드나들어도 시간을 새로 받지 못한다', (await e.kills()) <= e.most(), `${await e.kills()}마리, 한도 ${e.most()}`);

  // --- 시간을 꾸미기 ---
  const f = await hunter();
  await f.enter();
  const lie = { now: Date.now() + 1e9, at: 0, last: 0, before: 0, elapsed: 1e6, credit: 1e6, play: { credit: 1e6, at: 0 }, kills: 1e6 };
  await f.hunt(100, lie);
  await f.play({ op: 'enter', ...lie });
  await f.enter();
  await f.hunt(100, lie);
  check('요청에 적은 시간, 인정 시간, 처치 수는 쓰지 않는다', (await f.kills()) <= f.most(), `${await f.kills()}마리, 한도 ${f.most()}`);
  const { rows: [{ play: mem, last_at: last }] } = await pool.query('select play, last_at from private.play_sessions where character_id = $1', [f.character]);
  check('시각은 서버의 시계로 남는다', Math.abs(mem.at - Date.now()) < 60_000 && Math.abs(mem.at - last.getTime()) <= 1);

  // --- 지난 요청 ---
  const g = await hunter();
  await g.enter();
  await g.later(60);
  const old = [{ n: 1, events: g.events(10) }];
  const first = g.t.session;
  await g.report(old);
  for (let i = 0; i < 5; i++) await g.report(old);
  check('처리한 보고를 다시 보내도 더 주지 않는다', (await g.kills()) === 10);
  await g.enter();
  const again = await g.report(old, { session: first });
  check('지난 접속의 보고는 받지 않는다', again.error === 'taken_over' && (await g.kills()) === 10, again.error);

  // --- 동시에 ---
  const h = await hunter();
  await h.enter();
  const [one, two] = [h.events(40), h.events(40)];
  await pool.query('delete from private.throttle');
  const many = await Promise.all([one, two, one, two, one, two, one, two].map((x) => h.play({ op: 'report', session: h.t.session, known: 0, mark: 0, settings: null, batches: [{ n: 1, events: x }] })));
  const { rows: [{ n: logged }] } = await pool.query('select count(*)::int as n from private.play_log where character_id = $1 and seq = 1', [h.character]);
  check('같은 번호로 다른 내용을 동시에 보내도 하나만 처리한다', logged === 1 && (await h.kills()) <= h.most(), `${await h.kills()}마리, ${many.map((m) => m.error ?? 'ok').join()}`);

  // --- 끊겼다 이어진 정상 기기 ---
  const k = await hunter();
  await k.enter();
  await k.later(20);
  await k.hunt(12);
  await k.later(115);
  const batches = Array.from({ length: 75 }, () => ({ n: ++k.t.n, events: k.events(1) }));
  const part = await k.report(batches.slice(0, 50), { known: 1, more: true });
  const rest = await k.report(batches.slice(50), { known: 51 });
  check('115초 끊긴 동안의 75마리를 50개와 25개로 나누어 보내면 모두 인정된다', (await k.kills()) === 87 && (await k.why()) === '' && part.seq === 51 && rest.seq === 76, `${await k.kills()}/87`);
  check('나누어 보내는 중에는 맞추기를 미루고, 마지막에 맞춘다', !part.full && !!rest.full);
  const over = await k.report(Array.from({ length: 51 }, () => ({ n: ++k.t.n, events: [] })));
  check('요청 하나에 51개를 담으면 여전히 받지 않는다', over.error === 'form' && (await k.kills()) === 87);

  // --- 고치기 전의 기록 ---
  const m = await hunter();
  await m.enter();
  await m.hunt(5);
  await pool.query(`update private.play_sessions set play = play - 'at' where character_id = $1`, [m.character]);
  const entered = await m.enter();
  await m.later(20);
  await m.hunt(10);
  check('시각을 적지 않던 때의 접속 기록도 그대로 이어진다', !!entered.session && (await m.kills()) === 15 && (await m.why()) === '');
} finally {
  await db.stop();
}
console.log(failed ? `${failed}개 실패` : '모두 통과');
process.exit(failed ? 1 : 0);
