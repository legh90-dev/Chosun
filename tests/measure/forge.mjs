/**
 * 게임 화면 없이 서버에 바로 요청을 보내 얼마나 부풀릴 수 있는지 잰다. 임시 PostgreSQL만 쓴다.
 * 사용법: node --experimental-strip-types --no-warnings tests/measure/forge.mjs [초=60]
 */
import { startDb } from '../server/db.mjs';
import { playWith } from '../server/playkit.mjs';

const SEC = Number(process.argv[2] ?? 60);
const db = await startDb(25449);
const { pool, rpc } = db;
const call = playWith(db);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const person = async (login) => {
  const { rows: [{ id: who }] } = await pool.query('insert into auth.users (email) values ($1) returning id', [login]);
  await pool.query('insert into public.profiles (id, login_id) values ($1, $2)', [who, login]);
  const character = await rpc('authenticated', who, 'create_character', { new_name: login.replace('_', '').slice(0, 8), new_class: 'archer' });
  const play = (body) => call(who, { v: 16, character, ...body });
  const row = async () => (await pool.query('select level, gold::int, state from public.characters where id = $1', [character])).rows[0];
  return { who, character, play, row };
};
/** 표를 쓰며 잡고 모두 줍는다. 받은 표의 번호를 이어서 쓴다 */
const bot = (p) => {
  let s, no, n, tickets, zone;
  const hunt = async (count) => {
    const events = [];
    // 닿을 수 있는 가장 앞의 표부터 쓴다. 실제 기기가 받는 표와 같다.
    for (const [type, list] of Object.entries(tickets)) for (const t of list) if (events.length < count * 5) {
      no++;
      events.push(['kill', type, no, t.id], ['pick', no, 0], ['pick', no, 1], ...t.items.map((_, i) => ['pick', no, 2 + i]));
    }
    const got = await p.play({ op: 'report', session: s, known: n, mark: 0, settings: null, batches: [{ n: ++n, events }] });
    if (got.full) { tickets = got.full.tickets; no = Math.max(no, got.full.no); }
    return got;
  };
  return {
    enter: async () => { const e = await p.play({ op: 'enter' }); if (e.error) return e.error; ({ session: s, tickets } = e); [no, n] = [0, 0]; return null; },
    hunt, travel: async (to) => p.play({ op: 'report', session: s, known: n, mark: 0, settings: null, batches: [{ n: ++n, events: [['zone', to]] }] }).then((g) => { if (g.full) tickets = g.full.tickets; return g; }),
  };
};
const kills = (r) => Object.values(r.state.progress).reduce((a, z) => a + z.kills, 0);
const xp = async (p) => { const r = await p.row(); return { level: r.level, kills: kills(r), gold: r.gold }; };

// 1. 한 번 들어가 서버가 인정하는 가장 빠른 속도로 잡는다.
const a = await person('steady_bot');
const A = bot(a);
await A.enter();
// 2. 들어가기를 되풀이하며, 들어갈 때마다 주는 처음의 인정 시간을 받는다.
const b = await person('enter_bot');
const B = bot(b);
const end = Date.now() + SEC * 1000;
let entered = 0, refused = 0;
await Promise.all([
  (async () => { while (Date.now() < end) { await A.hunt(40); await wait(5000); } })(),
  (async () => { while (Date.now() < end) { const why = await B.enter(); if (why) refused++; else { entered++; await B.hunt(40); } await wait(5000); if (!why) await B.hunt(40); } })(),
]);
console.log(JSON.stringify({ sec: SEC, steady: await xp(a), reenter: { ...(await xp(b)), entered, refused } }));

// 3. 레벨에 맞지 않는 높은 사냥터로 바로 간다.
const c = await person('jump_bot');
const C = bot(c);
await C.enter();
// 걸어서는 이웃한 사냥터로만, 걷는 시간만큼만 갈 수 있다.
for (const to of ['field', 'valley', 'blackwood', 'stronghold', 'coast', 'graves', 'wraithvale', 'ghostwood', 'hellgate']) {
  await pool.query(`update private.play_sessions set last_at = last_at - interval '1 minute' where character_id = $1`, [c.character]);
  await C.travel(to);
}
await pool.query(`update private.play_sessions set last_at = last_at - interval '10 minutes' where character_id = $1`, [c.character]);
await C.hunt(40);
const { rows: why } = await pool.query('select why, count(*)::int as n from private.play_rejects where character_id = $1 group by 1', [c.character]);
console.log(JSON.stringify({ jump: { zone: (await c.row()).state.zone, ...(await xp(c)), why } }));

// 4. 결과를 꾸며 보낸다.
const d = await person('liar_bot');
const before = await d.row();
const e = await d.play({ op: 'enter' });
const lies = [
  ['gold', 1e9], ['level', 999], ['item', 'bow3'], ['pick', 1, 0], ['kill', 'rabbit', 1, 9999], ['kill', 'jiokLord', 2, -1], ['boss', 'fightingCockLord'],
  ['buy', 'hpPotion', -5, null, 1], ['buy', 'hpPotion', 0, null, 99], ['sell', 1, 9999], ['sell', 1, -5], ['invest', { str: 9999 }], ['invest', { str: -50, agi: 50 }], ['use', 999], ['skill', 'volley', 0], ['reset', 999],
];
const lied = await d.play({ op: 'report', session: e.session, known: 0, mark: 0, level: 999, gold: 1e9, settings: { gold: 1e9, level: 999 }, batches: lies.map((x, i) => ({ n: i + 1, events: [x] })) });
const after = await d.row();
const { rows: lieWhy } = await pool.query('select why, detail from private.play_rejects where character_id = $1 order by id', [d.character]);
console.log(JSON.stringify({ lies: lies.length, refused: lied.refused, rejects: lieWhy.length, passed: lies.filter((x) => !lieWhy.some((r) => r.detail === JSON.stringify(x))), before: [before.level, before.gold, before.state.inventory.length], after: [after.level, after.gold, after.state.inventory.length] }));
// 5. 남의 캐릭터에 보내기, 직접 고치기
const steal = await call(d.who, { v: 16, op: 'report', character: a.character, session: e.session, known: 0, mark: 0, settings: null, batches: [] });
const direct = [];
for (const sql of [`update public.characters set gold = 1`, `insert into public.characters (owner, name, class_id, state) values ('${d.who}', 'x', 'archer', '{}')`, `delete from public.characters`, `select * from private.play_log`, `select * from public.character_backups`, `select public.play_commit('${d.who}', '${d.character}', null, 0, 0, 0, 0, '{}', '{}', null, null)`]) direct.push(await db.as('authenticated', d.who, sql).then(() => '됨', (x) => x.code));
const seen = await db.as('authenticated', d.who, 'select id from public.characters');
console.log(JSON.stringify({ steal, direct, seenOnlyMine: seen.length === 1 && seen[0].id === d.character }));
await db.stop();
process.exit(0);
