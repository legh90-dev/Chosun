/**
 * 서버와의 연결이 끊겼다 이어질 때 기록이 살아남는지 잰다. 임시 PostgreSQL만 쓴다.
 * 사용법: node --experimental-strip-types --no-warnings tests/measure/outage.mjs [끊긴 초=90] [사람 수=10]
 */
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { build } from 'vite';
import { startDb } from '../server/db.mjs';
import { startHttp } from '../server/http.mjs';

const [down, people] = [Number(process.argv[2] ?? 90), Number(process.argv[3] ?? 10)];
const port = 25300 + (down % 97);
const out = mkdtempSync(join(tmpdir(), 'chosun-out-'));
await build({ configFile: false, logLevel: 'error', build: { outDir: out, target: 'es2022', minify: false, copyPublicDir: false, lib: { entry: resolve('tests/measure/client.ts'), formats: ['es'], fileName: () => 'client.mjs' } } });
process.argv.length = 2;
const { client, strong } = await import(join(out, 'client.mjs'));
const db = await startDb(port - 100);
const http = await startHttp(db, port);
const real = globalThis.fetch;
globalThis.fetch = (url, init) => real(url, { ...init, keepalive: false });
const LEVELS = [1, 20, 60, 120, 200, 300, 450, 600, 800, 950];
const list = [];
for (let i = 0; i < people; i++) {
  const [login, cls, level] = [`tester_${i}`, i % 2 ? 'swordsman' : 'archer', LEVELS[i % LEVELS.length]];
  const { rows: [{ id: who }] } = await db.pool.query(`insert into auth.users (email, password) values ($1, 'password1') returning id`, [`${login}@players.chosun-rpg.invalid`]);
  await db.pool.query('insert into public.profiles (id, login_id) values ($1, $2)', [who, login]);
  const id = await db.rpc('authenticated', who, 'create_character', { new_name: `단절시험${i}`, new_class: cls });
  if (level > 1) await db.pool.query('update public.characters set state = state || $2::jsonb, level = $3, gold = ($2::jsonb ->> \'gold\')::bigint, rev = rev + 1 where id = $1', [id, JSON.stringify(strong(cls, level)), level]);
  list.push({ id, level, game: await client(`http://127.0.0.1:${port}`, login, id) });
}
const wait = (sec) => new Promise((r) => setTimeout(r, sec * 1000));
await wait(45);
const before = list.map((p) => p.game.kills());
http.control.down = true;
await wait(down);
const mid = list.map((p) => ({ kills: p.game.kills(), queue: p.game.online.link.queue.length, bytes: JSON.stringify(p.game.online.link.queue).length, paused: p.game.online.paused }));
http.control.down = false;
await wait(35);
for (const [i, p] of list.entries()) {
  const lost = p.game.tally.lost;
  const saved = lost ? false : await p.game.stop();
  const { rows: [{ state }] } = await db.pool.query('select state from public.characters where id = $1', [p.id]);
  const kept = Object.values(state.progress).reduce((n, z) => n + z.kills, 0);
  console.log(JSON.stringify({ down, from: p.level, before: before[i], whenBack: mid[i], lost, saved, refused: p.game.tally.refused, kept, lostKills: p.game.kills() - kept }));
}
const { rows } = await db.pool.query('select why, count(*)::int as n, min(detail) as one from private.play_rejects group by 1');
console.log(JSON.stringify({ rejects: rows }));
await http.stop();
await db.stop();
process.exit(0);
