/** 무공의 열 단계 숙련이 DB에 어떻게 남는지 진짜 PostgreSQL에서 확인한다. DB 변경은 없다. 사용법: npm run test:mastery-server */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { kit } from './town-kit.mjs';

/** 운영에 올라가 있는 판의 서버 함수 */
const old = join(mkdtempSync(join(tmpdir(), 'chosun-live-')), 'bundle.mjs');
writeFileSync(old, execFileSync('git', ['show', 'd224bd2:supabase/functions/play/bundle.js'], { maxBuffer: 1 << 28 }));
const { play: livePlay } = await import(pathToFileURL(old).href);
const { check, pool, rpc, person, make, row, play, session, enter, fill, rested, send, end } = await kit('mastery', 25458);
try {
  const alice = await person('alice');
  const [sword, twin] = [await make(alice, '숙련검객', 'swordsman'), await make(alice, '쌍둥이검객', 'swordsman')];
  const learned = (more = {}) => ({ isLearned: true, autoUseEnabled: true, mastery: 100, ...more });
  const skills = { flash: learned(), chainBlade: learned({ mastery: 42.5, autoUseEnabled: false }), muhyeong: learned({ mastery: 0, uses: 310, hits: 300, drill: 305 }), swordAura: learned({ mastery: 66 }) };
  for (const id of [sword, twin]) {
    await enter(alice, id);
    await pool.query(`update public.characters set level = 150, rev = rev + 1, state = state || $2::jsonb || jsonb_build_object('skills', state -> 'skills' || $3::jsonb) where id = $1`, [id, JSON.stringify({ level: 150, gold: 1e8, slots: ['flash', 'chainBlade', 'muhyeong'], passiveSlots: ['swordAura', null, null] }), JSON.stringify(skills)]);
  }
  const before = (await row(sword)).state;
  const inn = await enter(alice, sword);
  await enter(alice, twin);
  const now = async (id = sword) => (await row(id)).state;
  check('들어가기만 해서는 무공 기록이 달라지지 않고 새 숙련은 1단계(기록 없음)다', JSON.stringify((await now()).skills) === JSON.stringify(before.skills) && !('arts' in (await now())) && inn !== null);

  let n = 0;
  const later = (sec, id = sword) => pool.query('update private.play_sessions set last_at = last_at - make_interval(secs => $2) where character_id = $1', [id, sec]);
  const report = (events, { v = 15, deps = play, no = ++n } = {}) => deps(alice, { op: 'report', v, character: sword, session: session[sword], known: no - 1, batches: [{ n: no, events }], mark: 0, settings: null });
  await later(100);
  const first = await report([['art', 'flash', 7], ['art', 'muhyeong', 5], ['train', 'muhyeong', 5, 5, 0, 5]]);
  let s = await now();
  check('쓴 횟수가 무공마다 따로 저장되고 무형검의 앞 기록도 전처럼 자란다', !first.error && JSON.stringify(s.arts) === '{"flash":7,"muhyeong":5}' && JSON.stringify([s.skills.muhyeong.uses, s.skills.muhyeong.hits, s.skills.muhyeong.drill]) === '[315,305,310]', JSON.stringify(s.arts));
  check('다른 무공의 숙련도와 자동 사용은 그대로다', ['flash', 'chainBlade', 'swordAura'].every((id) => JSON.stringify(s.skills[id]) === JSON.stringify(before.skills[id])));
  check('같은 계정의 다른 캐릭터에게는 옮겨지지 않는다', !('arts' in (await now(twin))));

  await later(60);
  await rested();
  const no = ++n;
  const burst = await Promise.all(Array.from({ length: 6 }, () => report([['art', 'flash', 3]], { no })));
  check('같은 보고 여섯 개가 한꺼번에 와도 한 번만 센다', (await now()).arts.flash === 10, burst.map((b) => b.error ?? 'ok').join());

  await rested();
  const { rows: [{ c: rejects }] } = await pool.query('select count(*)::int c from private.play_rejects');
  await report([['art', 'flash', 5000], ['art', 'crescent', 1], ['art', 'swordAura', 1], ['arts', { flash: 1e6 }]]);
  check('꾸며 낸 횟수는 저장되지 않고 까닭이 남는다', JSON.stringify((await now()).arts) === '{"flash":10,"muhyeong":5}' && (await pool.query('select count(*)::int c from private.play_rejects')).rows[0].c > rejects);
  check('화면이 보낸 설정이나 기록으로 단계를 바꿀 수 없다', await (async () => { const at = ++n; await play(alice, { op: 'report', v: 15, character: sword, session: session[sword], known: at - 1, batches: [{ n: at, events: [] }], mark: 0, settings: { arts: { flash: 1e6 }, skills: { flash: { art: 1e6 } } }, state: { arts: { flash: 1e6 } } }); return (await now()).arts.flash === 10; })());
  check('옛 화면은 새로 열라는 답을 받는다', (await play(alice, { op: 'enter', v: 14, character: sword })).error === 'update');

  // --- 다른 기능과 함께 ---
  await fill(sword, [{ itemId: 'sword1', uid: 1 }, { itemId: 'starIron', count: 50, uid: 2 }], 1e8);
  await enter(alice, sword);
  const bag = (await now()).inventory;
  const uid = bag.find((i) => i.itemId !== 'starIron')?.uid;
  await rested();
  const forged = await send(alice, sword, 'forge', { uid, level: 0 });
  const stored = await send(alice, sword, 'storage', { moves: [['in', (await now()).inventory.find((i) => i.itemId === 'starIron').uid, 5]] });
  check('강화와 창고를 써도 숙련이 그대로다', forged.result === 'ok' && stored.result === 'ok' && JSON.stringify((await now()).arts) === '{"flash":10,"muhyeong":5}', `${forged.result ?? forged.error} ${stored.result ?? stored.error}`);
  await pool.query(`select private.backup(c, 'release') from public.characters c where id = $1`, [sword]);
  const { rows: [b] } = await pool.query('select state from public.character_backups where character_id = $1 order by id desc limit 1', [sword]);
  check('백업에도 숙련이 들어 있다', JSON.stringify(b.state.arts) === '{"flash":10,"muhyeong":5}');

  // --- 운영에 있는 판으로 되돌렸을 때 ---
  const live = (who, body) => livePlay(who, JSON.parse(JSON.stringify(body)), { rand: Math.random, rpc: (name, args) => rpc('service_role', null, name, args) });
  await rested();
  const back = await live(alice, { op: 'enter', v: 14, character: sword });
  session[sword] = back.session;
  n = 0;
  await later(60);
  const played = await report([['train', 'chainBlade', 2, 2, 0, 0], ['train', 'muhyeong', 2, 2, 0, 2]], { v: 14, deps: live });
  s = await now();
  check('서버를 앞의 판으로 되돌려도 놀 수 있고, 새 숙련은 지워지지 않고 남는다', !!back.session && !played.error && JSON.stringify(s.arts) === '{"flash":10,"muhyeong":5}' && s.skills.muhyeong.drill === 312 && s.skills.chainBlade.mastery > 42.5, `${played.error ?? 'ok'} ${JSON.stringify(s.arts)}`);
  await rested();
  await enter(alice, sword);
  n = 0;
  await later(60);
  await report([['art', 'flash', 2]]);
  check('다시 새 판으로 오면 이어서 자란다', (await now()).arts.flash === 12);
} catch (e) {
  check('끝까지 실행한다', false, String(e.stack ?? e).slice(0, 600));
}
await end();
