/** 관리자의 무공 시험을 진짜 PostgreSQL에서 확인한다. 기록은 모두 지어낸 것이다. 사용법: npm run test:arts */
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import { kit } from './town-kit.mjs';

const { check, db, pool, rpc, person, make, row, play, session, enter, fill, rested, send, reason, end } = await kit('arts', 25459, '20261231000014');
try {
  const [boss, chief, user] = [await person('boss', 'admin'), await person('chief', 'admin'), await person('user')];
  const sword = await make(boss, '시험검객', 'swordsman');
  const bow = await make(boss, '시험궁수', 'archer');
  const plain = await make(boss, '보통검객', 'swordsman');
  const theirs = await make(chief, '다른관리자', 'swordsman');
  const other = await make(user, '이용자검객', 'swordsman');
  for (const [who, id] of [[boss, sword], [boss, bow], [boss, plain], [chief, theirs], [user, other]]) await enter(who, id);
  const learned = (more = {}) => ({ isLearned: true, autoUseEnabled: false, mastery: 42.5, ...more });
  const { state: raw } = await row(sword);
  for (const id of [sword, plain, other]) {
    await fill(id, [{ itemId: 'hide', count: 3 }], 777, { skills: { ...raw.skills, flash: learned(), muhyeong: learned({ mastery: 0, uses: 60, hits: 60, drill: 60 }) }, arts: { flash: 120 }, slots: ['flash', null, 'muhyeong', ...raw.slots.slice(3)] });
    await enter(id === other ? user : boss, id);
  }
  const prints = async () => (await pool.query('select * from public.characters order by id')).rows;
  const flat = (v) => JSON.stringify(v);
  /** 칸의 순서는 보지 않는다 */
  const equal = (a, b) => isDeepStrictEqual(a, b);
  const all = async () => flat((await prints()).map(({ id, rev, state }) => [id, rev, state]));
  const before = await all();
  await db.migrate('20261231000014', '20261231000015');
  check('DB 변경은 있던 캐릭터의 기록을 바꾸지 않는다', (await all()) === before);
  const { rows: open } = await pool.query(`select relname from pg_class where relname in ('art_tests', 'art_log') and relrowsecurity and not has_table_privilege('authenticated', oid, 'select') and not has_table_privilege('anon', oid, 'select')`);
  check('새 표 둘은 RLS가 켜져 있고 회원이 읽을 수 없다', open.length === 2);

  const ask = async (who, id, action, more = {}, o = {}) => { await rested(); return send(who, id, 'arts', { action, ...more }, o); };
  const logs = async () => (await pool.query('select * from private.art_log order by at')).rows;
  const rejects = async () => (await pool.query(`select count(*)::int n from private.play_rejects where why = 'denied'`)).rows[0].n;

  // --- 권한 ---
  const tries = [];
  for (const [action, more] of [['look'], ['begin'], ['end'], ['learn', { skill: 'flash' }], ['forget', { skill: 'flash' }], ['stage', { skill: 'flash', stage: 10 }]]) tries.push(await ask(user, other, action, { ...more, role: 'admin', admin: true }));
  check('일반 회원은 여섯 가지 요청이 모두 막히고 시도가 적힌다', tries.every((t) => t.result === 'denied' && !t.full && t.log.length === 0) && (await rejects()) === 6 && (await all()) === before);
  check('관리자도 다른 회원과 다른 관리자의 캐릭터는 고를 수 없다', (await ask(boss, other, 'begin')).error === 'missing' && (await ask(boss, theirs, 'begin')).error === 'missing' && (await all()) === before);
  const at = { character_id: sword, play_session: session[sword] };
  const direct = await Promise.all(['anon', 'authenticated'].flatMap((r) => [
    reason(rpc(r, boss, 'arts_load', { who: boss, ...at, request: randomUUID() })),
    reason(rpc(r, boss, 'arts_commit', { who: boss, ...at, base_rev: 1, base_seq: 0, at_ms: 1, new_state: {}, new_play: {}, request: randomUUID(), act: 'begin', art: null, from_stage: 0, to_stage: 0 })),
    reason(db.as(r, boss, 'select * from private.art_log')), reason(db.as(r, boss, 'delete from private.art_tests'))]));
  check('기기가 함수와 표를 바로 쓸 수 없다', direct.every((m) => /permission denied/.test(m ?? '')), direct.join('|').slice(0, 200));

  // --- 시험 캐릭터 구분 ---
  const idle = [];
  for (const [action, more] of [['end'], ['learn', { skill: 'chainBlade' }], ['forget', { skill: 'flash' }], ['stage', { skill: 'flash', stage: 10 }]]) idle.push((await ask(boss, sword, action, more)).result);
  check('시험 캐릭터로 지정하기 전에는 관리자도 바꿀 수 없다', idle.every((r) => r === 'idle') && (await all()) === before && (await logs()).length === 0, idle.join());
  const looked = await ask(boss, sword, 'look');
  check('보기만 하면 아무것도 저장하지 않는다', looked.result === 'ok' && looked.testing === null && !looked.full && (await all()) === before);
  const origin = (await row(sword)).state;
  const begun = await ask(boss, sword, 'begin');
  check('지정하면 무공 기록을 떠 두고 캐릭터는 그대로다', begun.result === 'ok' && begun.testing > 0 && flat((await row(sword)).state) === flat(origin) && flat((await pool.query('select kept from private.art_tests')).rows[0].kept.arts) === flat(origin.arts));
  check('두 번 지정할 수 없다', (await ask(boss, sword, 'begin')).result === 'same');
  check('지정은 그 캐릭터만이다', (await ask(boss, plain, 'stage', { skill: 'flash', stage: 9 })).result === 'idle' && (await ask(boss, plain, 'look')).testing === null);

  // --- 잘못된 요청 ---
  const held = await all();
  const bad = [];
  for (const [action, skill, stage] of [['x'], ['learn'], ['learn', 'nope'], ['learn', '__proto__'], ['learn', 'constructor'], ['stage', 'flash', 0], ['stage', 'flash', 11], ['stage', 'flash', 1.5], ['stage', 'flash', '5'], ['stage', 'flash'], ['learn', Object.keys((await row(bow)).state.skills)[0]], ['stage', 'chainBlade', 3]]) bad.push((await ask(boss, sword, action, { skill, stage })).result);
  check('없는 무공, 다른 직업의 무공, 1~10이 아닌 단계, 익히지 않은 무공의 단계는 거절한다', bad.every((r) => r === 'invalid') && (await all()) === held, bad.join());

  // --- 두 직업의 모든 무공을 1~10단계로 ---
  await ask(boss, bow, 'begin');
  const { ARTS, artUsesAt, SKILLS, ART_STAGES } = await rules();
  for (const [id, cls, name, many] of [[sword, 'swordsman', '검객', 4], [bow, 'archer', '궁수', 6]]) {
    const start = (await row(id)).state;
    const wrong = [];
    const arts = Object.keys(ARTS).filter((s) => SKILLS[s].classRequirement === cls || s in start.skills);
    for (const skill of arts) {
      if (start.skills[skill].isLearned) await ask(boss, id, 'forget', { skill });
      const zero = (await row(id)).state;
      if (zero.skills[skill].isLearned || zero.arts?.[skill] || zero.slots.includes(skill)) wrong.push(`${skill} 초기화`);
      if ((await ask(boss, id, 'learn', { skill })).log[0].to !== 1) wrong.push(`${skill} 익히기`);
      for (let stage = 2; stage <= ART_STAGES; stage++) {
        const a = await ask(boss, id, 'stage', { skill, stage });
        const s = (await row(id)).state;
        if (a.result !== 'ok' || a.log[0].from !== stage - 1 || a.log[0].to !== stage || s.arts[skill] !== artUsesAt(skill, stage - 1) || a.full.state.arts[skill] !== s.arts[skill]) wrong.push(`${skill} ${stage}`);
      }
      const down = await ask(boss, id, 'stage', { skill, stage: 1 });
      if (down.result !== 'ok' || (await row(id)).state.arts?.[skill]) wrong.push(`${skill} 내리기`);
      await ask(boss, id, 'stage', { skill, stage: 5 });
    }
    const s = (await row(id)).state;
    const rest = ({ skills, slots, passiveSlots, arts: _, ...v }) => flat(v);
    check(`${name}의 무공 ${many}가지를 하나씩 초기화하고, 익히고, 1~10단계로 바꾼다`, arts.length === many && wrong.length === 0, `${arts.join()} ${wrong.join()}`);
    check(`${name}의 레벨, 골드, 가방, 장비, 위치는 그대로다`, rest(s) === rest(start));
  }
  const now = Object.fromEntries((await prints()).map((c) => [c.id, flat([c.rev, c.state])]));
  const then = Object.fromEntries(JSON.parse(before).map(([id, rev, state]) => [id, flat([rev, state])]));
  check('지정하지 않은 캐릭터와 다른 사람의 캐릭터는 한 글자도 바뀌지 않았다', [plain, theirs, other].every((id) => now[id] === then[id]));

  // --- 이력, 다시 보내기 ---
  let log = await logs();
  check('바꿀 때마다 누가 언제 어느 캐릭터의 무엇을 몇 단계에서 몇 단계로 바꿨는지 남는다', log.length > 100 && log.every((l) => l.owner === boss && [sword, bow].includes(l.character_id) && Math.abs(Date.now() - l.at) < 300_000 && l.before.skills) && log.at(-1).action === 'stage' && log.at(-1).to_stage === 5, `${log.length}줄`);
  const request = randomUUID();
  const one = await ask(boss, sword, 'stage', { skill: 'flash', stage: 8 }, { request });
  const { rev } = await row(sword);
  const two = await ask(boss, sword, 'stage', { skill: 'flash', stage: 8 }, { request });
  check('같은 요청을 다시 보내면 한 번만 처리하고 같은 상태를 알린다', one.result === 'ok' && two.result === 'ok' && (await row(sword)).rev === rev && (await logs()).length === log.length + 1 && equal(two.full.state.arts, one.full.state.arts));
  const { playWith } = await import('./playkit.mjs');
  const during = (sql, args) => playWith({ ...db, rpc: async (r, u, name, a) => { const out = await rpc(r, u, name, a); if (name === 'arts_load') await pool.query(sql, args); return out; } });
  const late = await ask(boss, sword, 'stage', { skill: 'flash', stage: 2 }, { deps: during(`update public.profiles set role = 'player' where id = $1`, [boss]) });
  check('바꾸는 도중에 권한을 거두면 바뀌지 않고, 그 뒤로는 보는 것도 막힌다', late.result === 'denied' && (await row(sword)).rev === rev && (await ask(boss, sword, 'look')).result === 'denied');
  await pool.query(`update public.profiles set role = 'admin' where id = $1`, [boss]);

  // --- DB의 마지막 확인 ---
  const { state } = await row(sword);
  const { rows: [{ seq }] } = await pool.query('select seq from private.play_sessions where character_id = $1', [sword]);
  const commit = (next, more = {}) => rpc('service_role', null, 'arts_commit', { who: boss, character_id: sword, play_session: session[sword], base_rev: rev, base_seq: seq, at_ms: Date.now(), new_state: next, new_play: {}, request: randomUUID(), act: 'stage', art: 'flash', from_stage: 8, to_stage: 3, ...more });
  const arts = (more) => ({ ...state, arts: { ...state.arts, ...more } });
  const why = [];
  for (const [next, more] of [
    [{ ...arts({ flash: 0 }), gold: state.gold + 1 }], [{ ...arts({ flash: 0 }), level: 999 }], [{ ...arts({ flash: 0 }), inventory: [] }], [arts({ chainBlade: 1 })],
    [{ ...state, skills: { ...state.skills, flash: learned({ mastery: 100 }) } }], [{ ...state, skills: { ...state.skills, chainBlade: learned({ mastery: 100 }) } }, { act: 'learn' }],
    [{ ...state, slots: ['flash', ...state.slots.slice(1)] }, { act: 'learn' }], [arts({ flash: 5 }), { act: 'end', art: null }], [{ ...state, passiveSlots: ['x'] }, { act: 'forget' }]]) why.push(await reason(commit(next, more)));
  check('셈이 틀리면(골드, 레벨, 가방, 다른 무공, 되돌림이 다름) DB가 저장하지 않는다', why.every((w) => w === 'unequal') && (await row(sword)).rev === rev, why.join());
  const p = await row(plain);
  const form = await Promise.all([commit(state, { act: 'begin', art: null }), commit(state, { act: 'grant' }), commit(state, { art: null }), commit(state, { act: 'end' }),
    rpc('service_role', null, 'arts_commit', { who: boss, character_id: plain, play_session: session[plain], base_rev: p.rev, base_seq: 0, at_ms: Date.now(), new_state: { ...p.state, arts: { flash: 9 } }, new_play: {}, request: randomUUID(), act: 'stage', art: 'flash', from_stage: 1, to_stage: 1 })].map(reason));
  check('시험 캐릭터가 아니거나 모양이 틀린 요청은 DB도 받지 않는다', form.every((w) => w === 'form') && flat([p.rev, p.state]) === then[plain], form.join());
  const strange = await reason(rpc('service_role', null, 'arts_commit', { who: boss, character_id: other, play_session: session[other], base_rev: 1, base_seq: 0, at_ms: 1, new_state: {}, new_play: {}, request: randomUUID(), act: 'begin', art: null, from_stage: 0, to_stage: 0 }).then((r) => { if (r !== 'ok') throw new Error(r); }));
  check('서버 함수가 잘못 불러도 남의 캐릭터는 저장되지 않는다', strange !== null && flat([(await row(other)).rev, (await row(other)).state]) === then[other], strange);

  // --- 시험 중에 논 것, 끝내기 ---
  await enter(boss, sword);
  check('다시 접속해도 시험 중이고 바꾼 단계가 남는다', Math.abs((await ask(boss, sword, 'look')).testing - begun.testing) < 5000 && flat((await row(sword)).state.arts) === flat(state.arts));
  await pool.query(`update public.characters set state = state || '{"gold": 900}', gold = 900, rev = rev + 1 where id = $1`, [sword]);
  await enter(boss, sword);
  const mid = (await row(sword)).state;
  const ended = await ask(boss, sword, 'end');
  const done = (await row(sword)).state;
  const same = ['skills', 'slots', 'passiveSlots', 'arts'].every((k) => flat(done[k]) === flat(origin[k]));
  check('끝내면 무공이 시험 전과 똑같아진다', ended.result === 'ok' && ended.testing === null && same && flat(ended.full.state.skills) === flat(origin.skills));
  check('시험하는 동안 번 골드와 다른 기록은 남는다', done.gold === 900 && flat({ ...done, skills: 0, slots: 0, passiveSlots: 0, arts: 0 }) === flat({ ...mid, skills: 0, slots: 0, passiveSlots: 0, arts: 0 }));
  check('끝낸 뒤에는 다시 지정해야 바꿀 수 있고 이력은 남는다', (await ask(boss, sword, 'stage', { skill: 'flash', stage: 2 })).result === 'idle' && ended.log[0].action === 'end' && ended.log.length === 30);

  // --- 앞의 화면과 서버, 되돌리기 ---
  check('막힌 시도 말고는 거절된 기록이 없다', (await pool.query(`select count(*)::int n from private.play_rejects where why <> 'denied'`)).rows[0].n === 0);
  const kept = (await pool.query('select kept from private.art_tests where character_id = $1', [bow])).rows[0].kept;
  const others = async () => flat((await prints()).filter((c) => c.id !== bow).map((c) => [c.id, c.rev, c.state]));
  const quiet = await others();
  const mine = (await row(bow)).state;
  await pool.query(readFileSync('supabase/rollback/admin_arts.sql', 'utf8'));
  const back = (await row(bow)).state;
  check('되돌리면 시험 중이던 캐릭터의 무공은 시험 전으로, 나머지는 그대로다', flat(back.skills) === flat(kept.skills) && flat(back.slots) === flat(kept.slots) && !('arts' in back) === !('arts' in kept) && back.gold === mine.gold && (await others()) === quiet && (await pool.query(`select to_regclass('private.art_log') as t`)).rows[0].t === null);
  check('표가 없는 앞의 DB에서도 들어가고 놀 수 있다', !!(await enter(boss, bow)) && !!(await play(user, { op: 'enter', v: 15, character: other })).session);
  await db.migrate('20261231000014', '20261231000015');
  check('다시 적용하면 이어서 쓸 수 있다', (await ask(boss, bow, 'begin')).result === 'ok');
} catch (e) {
  check('끝까지 실행한다', false, String(e.stack ?? e).slice(0, 900));
}
await end();

/** 화면과 서버가 함께 쓰는 무공 자료 */
async function rules() {
  const { build } = await import('vite');
  const { mkdtempSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const { pathToFileURL } = await import('node:url');
  const outDir = mkdtempSync(join(tmpdir(), 'chosun-arts-'));
  await build({ configFile: false, logLevel: 'error', publicDir: false, build: { ssr: 'src/data/mastery.ts', outDir, rollupOptions: { output: { entryFileNames: 'm.mjs' } } } });
  await build({ configFile: false, logLevel: 'error', publicDir: false, build: { ssr: 'src/data/skills.ts', outDir, emptyOutDir: false, rollupOptions: { output: { entryFileNames: 's.mjs' } } } });
  return { ...(await import(pathToFileURL(join(outDir, 'm.mjs')).href)), ...(await import(pathToFileURL(join(outDir, 's.mjs')).href)) };
}
