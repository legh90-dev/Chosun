/**
 * 이동 비용판을 올리고 되돌릴 때 생기는 일을 지금의 운영판 서버 함수와 견주어 본다. 운영에는 닿지 않는다.
 * 운영판은 저장소의 커밋에서 꺼내고, DB는 시험용 PostgreSQL이다. 사용법: npm run test:rollout
 */
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { kit } from '../server/town-kit.mjs';

const LIVE = '4b29f9d38ca0864cdbe627d37a51e141842bf724';
const { check, db, person, make, row, play: next, fill, rested, end } = await kit('rollout', 25465);
try {
  const file = join(mkdtempSync(join(tmpdir(), 'chosun-live-')), 'bundle.mjs');
  writeFileSync(file, execFileSync('git', ['show', `${LIVE}:supabase/functions/play/bundle.js`], { maxBuffer: 1 << 26 }));
  const { play } = await import(pathToFileURL(file).href);
  const live = (who, body) => play(who, JSON.parse(JSON.stringify(body)), { rand: Math.random, rpc: (name, args) => db.rpc('service_role', null, name, args) });
  const alice = await person('alice');
  for (const [cls, name] of [['archer', '활잡이'], ['swordsman', '칼잡이']]) {
    const id = await make(alice, name, cls);
    const weapon = cls === 'archer' ? 'bow3' : 't5_sword_rare';
    const keep = (s) => JSON.stringify([s.level, s.exp, s.inventory, s.equipped, s.skills, s.attributes]);
    const enter = (to, v) => to(alice, { op: 'enter', v, character: id });
    const report = (to, v, session, events, n = 1) => to(alice, { op: 'report', v, character: id, session, known: 0, batches: [{ n, events }] });
    const ride = (to, v, session, zone, price) => to(alice, { op: 'travel', v, character: id, session, request: randomUUID(), to: zone, price, by: 'map' });
    await enter(live, 15);
    await fill(id, [{ itemId: weapon, enhancementLevel: 7 }, { itemId: 'starIron', count: 9 }], 5000, { zone: 'forest', level: 40 });
    const before = (await row(id)).state;

    // 화면만 먼저 올렸을 때: 새 화면과 지금의 서버
    const early = await enter(live, 16);
    const refused = await ride(live, 16, early.session, 'coast', 1000).catch((e) => ({ error: e.message }));
    check(`${name}: 화면만 새것이면 들어와 사냥할 수 있고, 삯을 내는 이동만 되지 않으며 골드는 그대로다`, !!early.session && !!refused.error && (await row(id)).state.gold === 5000 && (await row(id)).state.zone === 'forest', JSON.stringify(refused));

    // 서버만 먼저 올렸을 때: 옛 화면과 새 서버
    const old = await enter(live, 15);
    await rested();
    const saved = await report(next, 15, old.session, [['zone', 'field']]);
    const shut = await enter(next, 15);
    check(`${name}: 서버가 새것이면 옛 화면은 새로 열라는 안내를 받고, 보낸 것은 저장된다`, saved.error === 'update' && shut.error === 'update' && (await row(id)).state.zone === 'field' && keep((await row(id)).state) === keep(before), `${JSON.stringify(saved)} ${JSON.stringify(shut)}`);

    // 둘 다 새것
    await rested();
    const on = await enter(next, 16);
    const went = await ride(next, 16, on.session, 'coast', 500);
    const there = (await row(id)).state;
    check(`${name}: 둘 다 새것이면 삯을 내고 떠난다. 장비와 성장은 그대로다`, went.result === 'ok' && there.zone === 'coast' && there.gold === 4500 && keep(there) === keep(before));

    // 되돌리기: 새 서버가 적은 기록을 지금의 운영판이 읽는다
    await rested();
    const back = await enter(live, 15);
    const walked = await report(live, 15, back.session, [['zone', 'graves']]);
    const after = (await row(id)).state;
    check(`${name}: 앞의 판으로 되돌려도 떠난 곳과 골드, 장비가 그대로 읽히고 이어서 저장된다`, !back.error && walked.refused !== true && !walked.error && after.zone === 'graves' && after.gold === 4500 && keep(after) === keep(before), JSON.stringify(walked).slice(0, 120));
    await rested();
    const again = await enter(next, 16);
    const home = await ride(next, 16, again.session, 'coast', 1500);
    check(`${name}: 다시 올려도 이어진다`, home.result === 'ok' && keep((await row(id)).state) === keep(before) && (await row(id)).state.gold === 3000, `${home.result ?? home.error}`);
  }
} catch (e) {
  check('시험을 끝까지 마쳤다', false, e.stack);
}
await end();
