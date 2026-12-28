/**
 * 여러 계정이 한꺼번에 놀고, 서버가 요청을 402로 막거나 처리한 뒤 답을 잃는 일이 뒤섞일 때 아이템과 골드가 늘거나 사라지지 않는지 본다.
 * 임시 PostgreSQL만 쓴다. 사용법: node --experimental-strip-types --no-warnings tests/measure/together.mjs [사람 수=10] [막히는 초=100]
 */
import { randomUUID } from 'node:crypto';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { build } from 'vite';
import { startDb } from '../server/db.mjs';
import { startHttp } from '../server/http.mjs';

const [people, hard] = [Number(process.argv[2] ?? 10), Number(process.argv[3] ?? 100)];
const PORT = 25280;
const out = mkdtempSync(join(tmpdir(), 'chosun-together-'));
await build({ configFile: false, logLevel: 'error', build: { outDir: out, target: 'es2022', minify: false, copyPublicDir: false, lib: { entry: resolve('tests/measure/client.ts'), formats: ['es'], fileName: () => 'client.mjs' } } });
process.argv.length = 2;
const { client, strong } = await import(join(out, 'client.mjs'));
const db = await startDb(25180);
const { pool, rpc } = db;
const http = await startHttp(db, PORT);
let failed = 0;
const check = (name, ok, detail = '') => { if (!ok) failed++; console.log(`${ok ? 'PASS' : 'FAIL'}  [together] ${name}${detail ? `  (${detail})` : ''}`); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const one = async (sql, args) => (await pool.query(sql, args)).rows[0];

/** 0이면 정상. 402는 서버에 닿기 전에, 504와 끊김은 서버가 처리한 뒤에 답만 잃는다 */
let mix = null;
const seen = { sent: 0, 402: 0, lost: 0, gateway: 0 };
const real = globalThis.fetch;
globalThis.fetch = async (url, init) => {
  if (!mix || !String(url).includes('/play')) return real(url, { ...init, keepalive: false });
  seen.sent++;
  const r = Math.random();
  if (r < mix.capped) { seen[402]++; return new Response('quota exceeded', { status: 402 }); }
  const res = await real(url, { ...init, keepalive: false });
  if (r < mix.capped + mix.lost) { seen.lost++; await res.arrayBuffer(); throw new TypeError('Failed to fetch'); }
  if (r < mix.capped + mix.lost + mix.gateway) { seen.gateway++; await res.arrayBuffer(); return new Response('<html>', { status: 504 }); }
  return res;
};

const LEVELS = [20, 60, 120, 200, 300, 450, 600, 800, 950, 1];
const base = `http://127.0.0.1:${PORT}`;
const players = [];
for (let i = 0; i < people; i++) {
  const [login, cls, level] = [`many_${i}`, i % 2 ? 'swordsman' : 'archer', LEVELS[i % LEVELS.length]];
  const { id: who } = await one(`insert into auth.users (email, password) values ($1, 'password1') returning id`, [`${login}@players.chosun-rpg.invalid`]);
  await pool.query('insert into public.profiles (id, login_id) values ($1, $2)', [who, login]);
  const id = await rpc('authenticated', who, 'create_character', { new_name: `여럿${i}`, new_class: cls });
  if (level > 1) await pool.query(`update public.characters set state = state || $2::jsonb, level = $3, gold = ($2::jsonb ->> 'gold')::bigint, rev = rev + 1 where id = $1`, [id, JSON.stringify(strong(cls, level)), level]);
  players.push({ who, login, id, level });
}
const names = await Promise.allSettled(players.map((p) => rpc('authenticated', p.who, 'create_character', { new_name: '같은이름', new_class: 'archer' })));
check('여러 계정이 같은 이름을 동시에 만들면 한 명만 만든다', names.filter((r) => r.status === 'fulfilled').length === 1);

const games = await Promise.all(players.map((p) => client(base, p.login, p.id)));
const kills = async (p) => Object.values((await one('select state from public.characters where id = $1', [p.id])).state.progress).reduce((n, z) => n + (z.kills ?? 0), 0);
const same = async () => {
  const bad = [];
  for (const [i, p] of players.entries()) {
    const s = await one('select level, gold, state from public.characters where id = $1', [p.id]);
    const w = games[i].world.player;
    const bag = (items) => { const sum = {}; for (const v of items) { const k = `${v.itemId}/${v.enhancementLevel ?? 0}`; sum[k] = (sum[k] ?? 0) + v.count; } return JSON.stringify(Object.entries(sum).sort()); };
    const diff = [s.level === w.level, Number(s.gold) === w.gold, s.state.exp === w.exp, bag(s.state.inventory) === bag(w.inventory.items), (await kills(p)) === games[i].kills()];
    if (diff.includes(false)) bad.push(`${p.login}:${diff.map(Number).join('')}`);
  }
  return bad;
};
await wait(20_000);
// 요청의 셋 중 하나는 402, 여섯 중 하나씩은 처리된 뒤 끊기거나 504가 된다.
mix = { capped: 0.33, lost: 0.17, gateway: 0.17 };
for (const g of games) g.shopping();
for (let t = 0; t < hard; t += 20) { await wait(20_000); for (const g of games) g.shopping(); }
const waiting = games.filter((g) => g.online.limited).length;
mix = null;
await wait(65_000);
for (const g of games) g.saved = await g.stop();
await wait(1000);
const bad = await same();
check(`${people}명이 사냥하고 물건을 사는 동안 402, 끊김, 504가 뒤섞여도 레벨, 골드, 경험치, 가방, 처치 수가 서버와 같다`, bad.length === 0, bad.join(' ') || JSON.stringify({ ...seen, waiting }));
check('끝난 뒤 모든 기록이 서버에 있다', games.every((g) => g.saved));
check('도중에 막힌 요청이 실제로 섞였다', seen[402] > 5 && seen.lost + seen.gateway > 5, JSON.stringify(seen));
const twice = await one('select count(*)::int as n from (select session, seq from private.play_log group by 1, 2 having count(*) > 1) x');
check('같은 보고가 두 번 저장되지 않았다', twice.n === 0, String(twice.n));
const no = (await pool.query('select why, detail from private.play_rejects')).rows;
check('서버가 거절하거나 어긋난 기록이 없다', no.length === 0, JSON.stringify(no).slice(0, 300));
check('게임이 끊겨 끝난 사람이 없다', games.every((g) => !g.tally.lost && !g.tally.refused), games.map((g) => g.tally.lost).join());

// 강화: 답을 잃고 같은 요청을 다시 보내도 한 번만 처리한다. 402는 서버에 아무것도 남기지 않는다.
const { playWith } = await import('../server/playkit.mjs');
const call = playWith(db);
const smith = players[0];
const { session } = await call(smith.who, { op: 'enter', v: 13, character: smith.id });
await pool.query(`update public.characters set gold = 1000000, state = state || '{"gold":1000000,"nextUid":900,"inventory":[{"uid":800,"itemId":"bow3","count":1,"enhancementLevel":0},{"uid":801,"itemId":"starIron","count":200,"enhancementLevel":0}]}', rev = rev + 1 where id = $1`, [smith.id]);
await pool.query('delete from private.throttle');
const pick = await one('select state from public.characters where id = $1', [smith.id]);
const want = { op: 'forge', v: 13, character: smith.id, session, request: randomUUID(), uid: 800, level: pick.state.inventory[0].enhancementLevel };
const burst = await Promise.all(Array.from({ length: 10 }, () => call(smith.who, want)));
const later = await call(smith.who, want);
const log = await one('select count(*)::int as n, coalesce(sum(gold), 0)::int as gold, coalesce(sum(iron), 0)::int as iron from private.forge_log where character_id = $1', [smith.id]);
const after = await one('select gold::int, state from public.characters where id = $1', [smith.id]);
const iron = after.state.inventory.find((i) => i.itemId === 'starIron')?.count ?? 0;
check('같은 강화 요청이 열 번 겹쳐 오고 나중에 또 와도 한 번만 처리하고 한 번만 받는다', log.n === 1 && after.gold === 1_000_000 - log.gold && iron === 200 - log.iron, JSON.stringify([log, after.gold, iron, later.error ?? later.result ?? later.forge ?? 'ok', burst.map((b) => b.error ?? b.result ?? 'ok').join()]).slice(0, 300));
await http.stop();
await db.stop();
process.exit(failed ? 1 : 0);
