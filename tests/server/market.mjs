/** 거래 게시판의 맡기기, 구매, 수령함을 진짜 PostgreSQL에서 확인한다. 사용법: npm run test:market */
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { kit } from './town-kit.mjs';
import { bundleIsFresh, playWith } from './playkit.mjs';

const { check, db, pool, rpc, person, make, row, play, session, enter, fill, rested, have, send, reason, end } = await kit('market', 25448);
try {
  check('서버에 올리는 묶음이 지금 코드와 같다', bundleIsFresh);
  const people = {};
  for (const [name, cls] of [['seller', 'archer'], ['buyer', 'swordsman'], ['rival', 'archer'], ['chief', 'archer']]) {
    const who = await person(`${name}_login`, name === 'chief' ? 'admin' : 'player');
    people[name] = { who, id: await make(who, `캐릭${name}`, cls) };
    await enter(who, people[name].id);
  }
  const { seller, buyer, rival, chief } = people;
  const state = async (p) => (await row(p.id)).state;
  const gold = async (p) => Number((await row(p.id)).gold);
  const ask = async (p, body, o) => { await rested(); return send(p.who, p.id, 'market', body, o); };
  const sell = async (p, itemId, more = {}, o) => {
    const i = (await state(p)).inventory.find((x) => x.itemId === itemId) ?? { uid: 9999, enhancementLevel: 0 };
    return ask(p, { action: 'sell', uid: i.uid, item: itemId, level: i.enhancementLevel, count: 1, price: 1000, title: `${itemId} 팝니다`, text: '', ...more }, o);
  };
  const buy = (p, post, price = 1000, o) => ask(p, { action: 'buy', post, price }, o);
  const collect = (p, post, o) => ask(p, { action: 'collect', post }, o);
  const call = async (p, name, args = {}) => { await rested(); return rpc('authenticated', p.who, name, args); };
  const box = (p) => call(p, 'market_box');
  const read = async (p, id) => (await call(p, 'board_read', { post_id: id })).item;
  const count = async (sql) => (await pool.query(`select count(*)::int as n from ${sql}`)).rows[0].n;
  const gear = randomUUID();
  /** 골드와 아이템은 사람이나 게시판 어딘가에 꼭 한 번만 있다 */
  const total = async (item) => {
    let n = 0;
    for (const p of Object.values(people)) n += have(await state(p), item);
    return n + Number((await pool.query(`select coalesce(sum(p.item_count), 0) as n from private.posts p join private.listings l on l.post_id = p.id where p.item_id = $1 and (p.status = 'open' or (p.status = 'closed' and l.collected_at is null))`, [item])).rows[0].n);
  };
  const allGold = async () => {
    let n = 0;
    for (const p of Object.values(people)) n += await gold(p);
    return n + Number((await pool.query(`select coalesce(sum(p.price), 0) as n from private.posts p join private.listings l on l.post_id = p.id where p.status = 'sold' and l.collected_at is null`)).rows[0].n);
  };

  // --- 맡기기 ---
  await fill(seller.id, [{ itemId: 'bow3', enhancementLevel: 5, id: gear }, { itemId: 'hide', count: 100 }, { itemId: 'armor3', bound: true }, { itemId: 'bow4', bound: true, granted: true }, { itemId: 'bow2' }], 500);
  for (const p of [buyer, rival, chief]) await fill(p.id, [], 10_000);
  const [hides, coins] = [await total('hide'), await allGold()];
  const put = await sell(seller, 'bow3');
  check('올리면 아이템이 가방에서 빠지고 사고팔 수 있는 글이 된다', put.result === 'ok' && have(await state(seller), 'bow3') === 0 && have(put.full.state, 'bow3') === 0 && (await read(buyer, put.post)).held && !(await read(buyer, put.post)).own && (await read(seller, put.post)).own, JSON.stringify(put.result));
  const refuse = [await sell(seller, 'armor3'), await sell(seller, 'bow4'), await sell(seller, 'bow6'), await sell(seller, 'hide', { count: 101 }), await sell(seller, 'hide', { count: 0 }), await sell(seller, 'bow2', { level: 7 }), await sell(seller, 'hide', { item: 'starIron' }), await sell(seller, 'hide', { price: 0 }), await sell(seller, 'hide', { price: 2e12 }), await sell(seller, 'hide', { title: ' ' })].map((r) => r.result);
  check('귀속품, 지급품, 없는 것, 속인 단계와 종류, 이상한 값은 받지 않는다', refuse.join() === 'bound,bound,item,item,item,item,item,form,form,text', refuse.join());
  check('모양이 틀린 요청은 거절한다', (await ask(seller, { action: 'sell' })).error === 'form' && (await ask(seller, { action: 'steal', post: 1 })).error === 'form' && (await buy(buyer, '1')).error === 'form' && (await buy(buyer, put.post, 1.5)).error === 'form');
  const worn = { uid: 77, itemId: 'bow1', count: 1, enhancementLevel: 0 };
  await pool.query(`update public.characters set rev = rev + 1, state = jsonb_set(state, '{equipped,weapon}', $2::jsonb) where id = $1`, [seller.id, JSON.stringify(worn)]);
  check('차고 있는 것은 올릴 수 없다', (await ask(seller, { action: 'sell', uid: worn.uid, item: worn.itemId, level: 0, count: 1, price: 10, title: 'x', text: '' })).result === 'item' && (await state(seller)).equipped.weapon.itemId === 'bow1');
  const same = randomUUID();
  const twice = [await sell(seller, 'hide', { count: 10 }, { request: same }), await sell(seller, 'hide', { count: 10 }, { request: same })];
  check('답을 잃어 같은 번호로 다시 올려도 한 편만 생기고 한 번만 빠진다', twice[0].post === twice[1].post && have(await state(seller), 'hide') === 90);
  const many = randomUUID();
  await rested();
  const burst = await Promise.all(Array.from({ length: 5 }, async () => { const i = (await state(seller)).inventory.find((x) => x.itemId === 'hide'); return send(seller.who, seller.id, 'market', { action: 'sell', uid: i.uid, item: 'hide', level: 0, count: 5, price: 50, title: '한꺼번에', text: '' }, { request: many }); }));
  check('같은 번호가 겹쳐 와도 한 편만 생긴다', new Set(burst.filter((b) => b.result === 'ok').map((b) => b.post)).size === 1 && have(await state(seller), 'hide') === 85 && (await total('hide')) === hides, JSON.stringify(burst.map((b) => b.result ?? b.error)));

  // --- 구매 ---
  const poor = await buy(buyer, put.post, 999);
  check('본 값과 다르면 팔지 않는다', poor.result === 'price' && (await gold(buyer)) === 10_000);
  check('내가 올린 것은 살 수 없다', (await buy(seller, put.post)).result === 'own');
  const second = { who: seller.who, id: await make(seller.who, '부캐', 'archer') };
  await enter(second.who, second.id);
  check('같은 계정의 다른 캐릭터로도 살 수 없다', (await buy(second, put.post)).result === 'own');
  await call(seller, 'board_edit', { post_id: put.post, title: '값 올림', body: '', price: 20_000 });
  check('값이 바뀌면 옛 값으로 살 수 없고, 골드가 모자라도 살 수 없다', (await buy(buyer, put.post)).result === 'price' && (await buy(buyer, put.post, 20_000)).result === 'gold');
  await call(seller, 'board_edit', { post_id: put.post, title: '값 내림', body: '', price: 3000 });
  const full = Array.from({ length: 300 }, () => ({ itemId: 'bow1' }));
  await fill(rival.id, full, 10_000);
  check('가방이 가득 차면 살 수 없고 골드도 그대로다', (await buy(rival, put.post, 3000)).result === 'full' && (await gold(rival)) === 10_000);
  await fill(rival.id, [], 10_000);
  const once = randomUUID();
  const got = await buy(buyer, put.post, 3000, { request: once });
  const bag = (await state(buyer)).inventory;
  check('사면 골드를 내고 강화 단계와 고유 번호 그대로 받는다', got.result === 'ok' && (await gold(buyer)) === 7000 && bag.length === 1 && bag[0].itemId === 'bow3' && bag[0].enhancementLevel === 5 && bag[0].id === gear && !bag[0].bound, JSON.stringify(bag));
  check('답을 잃어 같은 번호로 다시 물어도 한 번만 산다', (await buy(buyer, put.post, 3000, { request: once })).result === 'ok' && (await gold(buyer)) === 7000 && (await state(buyer)).inventory.length === 1);
  check('팔린 것은 다시 살 수 없고 글은 판매 완료가 된다', (await buy(rival, put.post, 3000)).result === 'closed' && (await read(rival, put.post)).status === 'sold');
  check('판 사람의 골드는 찾아가기 전에는 그대로다', (await gold(seller)) === 500 && (await allGold()) === coins);

  // --- 수령함 ---
  const waiting = await box(seller);
  check('판 대금이 수령함에 보이고 남에게는 보이지 않는다', waiting.length === 1 && waiting[0].sold && waiting[0].price === 3000 && waiting[0].id === put.post && (await box(buyer)).length === 0);
  check('남의 대금은 받을 수 없고, 팔리지 않은 것도 받을 수 없다', (await collect(buyer, put.post)).result === 'missing' && (await collect(seller, twice[0].post)).result === 'missing');
  await rested();
  const grabs = await Promise.all(Array.from({ length: 6 }, () => send(seller.who, seller.id, 'market', { action: 'collect', post: put.post })));
  check('여섯 번 함께 눌러도 대금은 한 번만 받는다', grabs.filter((g) => g.result === 'ok').length === 1 && (await gold(seller)) === 3500 && (await box(seller)).length === 0, grabs.map((g) => g.result ?? g.error).join());
  check('골드의 합은 처음과 같다(수수료가 없다)', (await allGold()) === coins);
  const big = await sell(seller, 'bow2', { price: 5000 });
  await buy(buyer, big.post, 5000);
  await pool.query(`update public.characters set gold = 999999999999, state = state || '{"gold": 999999999999}' where id = $1`, [seller.id]);
  check('골드의 한도를 넘으면 받지 않고 수령함에 남긴다', (await collect(seller, big.post)).result === 'rich' && (await box(seller)).length === 1);
  check('같은 계정의 다른 캐릭터로 받을 수 있다', (await collect(second, big.post)).result === 'ok' && (await gold(second)) === 5000 && (await box(seller)).length === 0);
  await pool.query(`update public.characters set gold = 0, state = state || '{"gold": 0}' where id = $1`, [seller.id]);

  // --- 취소와 지우기 ---
  await call(seller, 'board_finish', { post_id: twice[0].post, result: 'closed' });
  check('판매를 끝내면 살 수 없고 아이템이 수령함에 들어온다', (await buy(buyer, twice[0].post)).result === 'closed' && (await box(seller)).some((b) => b.id === twice[0].post && !b.sold && b.count === 10));
  await fill(seller.id, full, 0);
  check('가방이 가득 차면 아이템은 수령함에 남는다', (await collect(seller, twice[0].post)).result === 'full' && (await box(seller)).length === 1);
  await fill(seller.id, [{ itemId: 'hide', count: 85 }], 0);
  const back = [await collect(seller, twice[0].post), await collect(seller, twice[0].post)];
  check('돌려받으면 겹쳐 담기고 두 번 받지 못한다', back.map((b) => b.result).join() === 'ok,missing' && have(await state(seller), 'hide') === 95);
  const [lot] = (await pool.query(`select id from private.posts where title = '한꺼번에'`)).rows;
  await call(chief, 'board_delete', { post_id: lot.id });
  check('관리자가 지운 글의 아이템도 판 사람이 돌려받는다', (await buy(buyer, Number(lot.id), 50)).result === 'missing' && (await collect(chief, Number(lot.id))).result === 'missing' && (await collect(seller, Number(lot.id))).result === 'ok' && have(await state(seller), 'hide') === 100 && (await total('hide')) === hides);
  const gone = await sell(seller, 'hide', { count: 20, price: 100 });
  await buy(buyer, gone.post, 100);
  await call(seller, 'board_delete', { post_id: gone.post });
  check('팔린 글을 지워도 대금은 남는다', (await box(seller)).some((b) => b.id === gone.post && b.sold) && (await collect(seller, gone.post)).result === 'ok' && (await gold(seller)) === 100);

  // --- 겹칠 때 ---
  let odd = 0;
  for (let i = 0; i < 12; i++) {
    await fill(buyer.id, [], 10_000);
    await fill(rival.id, [], 10_000);
    const p = await sell(seller, 'hide', { price: 700 });
    await rested();
    const both = await Promise.all([buyer, rival].map((x) => send(x.who, x.id, 'market', { action: 'buy', post: p.post, price: 700 })));
    const owned = [await state(buyer), await state(rival)].map((s) => have(s, 'hide'));
    if (both.filter((r) => r.result === 'ok').length !== 1 || both.filter((r) => r.result === 'closed').length !== 1 || owned[0] + owned[1] !== 1 || (await gold(buyer)) + (await gold(rival)) !== 19_300) odd++;
    await collect(seller, p.post);
  }
  check('둘이 함께 사면 늘 한 사람만 사고 그 사람만 낸다', odd === 0 && (await gold(seller)) === 100 + 12 * 700, `어긋남 ${odd}`);
  odd = 0;
  for (let i = 0; i < 12; i++) {
    await fill(buyer.id, [], 10_000);
    const had = await gold(seller);
    const p = await sell(seller, 'hide', { price: 700 });
    await rested();
    const [r] = await Promise.all([send(buyer.who, buyer.id, 'market', { action: 'buy', post: p.post, price: 700 }),
      reason(i % 3 === 0 ? rpc('authenticated', seller.who, 'board_finish', { post_id: p.post, result: 'closed' }) : i % 3 === 1 ? rpc('authenticated', seller.who, 'board_delete', { post_id: p.post }) : rpc('authenticated', seller.who, 'board_edit', { post_id: p.post, title: '바꿈', body: '', price: 900 }))]);
    const won = r.result === 'ok';
    if (!won && i % 3 === 2) await call(seller, 'board_finish', { post_id: p.post, result: 'closed' });
    await collect(seller, p.post);
    if ((await gold(buyer)) !== (won ? 9300 : 10_000) || have(await state(buyer), 'hide') !== (won ? 1 : 0) || (await gold(seller)) !== had + (won ? 700 : 0)) odd++;
  }
  check('사는 것과 취소, 지우기, 값 바꾸기가 겹쳐도 한쪽만 이루어진다', odd === 0, `어긋남 ${odd}`);
  // 답을 잃은 뒤 저장이 끊긴 경우: 저장 함수가 실패하면 아무것도 바뀌지 않는다.
  const p1 = await sell(seller, 'hide', { price: 700 });
  const cut = { rpc: async (role, who, name, args) => { if (name === 'market_buy') throw Object.assign(new Error('끊김'), { code: '08006' }); return db.rpc(role, who, name, args); } };
  const before = JSON.stringify(await state(buyer));
  check('저장하지 못하면 골드도 아이템도 바뀌지 않는다', (await reason(buy(buyer, p1.post, 700, { deps: playWith(cut) }))) === '끊김' && JSON.stringify(await state(buyer)) === before && (await read(buyer, p1.post)).status === 'open');

  // --- 저장 함수에 거짓을 보내도 ---
  const now = await row(buyer.id);
  const { rows: [mem] } = await pool.query('select * from private.play_sessions where character_id = $1', [buyer.id]);
  const forge = (change) => ({ who: buyer.who, character_id: buyer.id, play_session: session[buyer.id], base_rev: now.rev, base_seq: mem.seq, at_ms: Date.now(), new_play: mem.play, request: randomUUID(), post: p1.post, paid: 700, new_state: { ...now.state, ...change } });
  const paid = { gold: now.state.gold - 700, inventory: [...now.state.inventory, { uid: -50, itemId: 'hide', count: 1, enhancementLevel: 0 }] };
  const lies = [forge({ inventory: paid.inventory }), forge({ gold: paid.gold }), forge({ ...paid, gold: paid.gold + 1 }), forge({ ...paid, inventory: [...paid.inventory, { uid: -51, itemId: 'bow6', count: 1, enhancementLevel: 0 }] }), forge({ ...paid, exp: 999 })];
  const told = [];
  for (const l of lies) told.push(await reason(rpc('service_role', null, 'market_buy', l)));
  check('셈이 맞지 않는 저장은 모두 취소된다', told.every((t) => t === 'unequal') && (await read(buyer, p1.post)).status === 'open' && JSON.stringify(await state(buyer)) === before, told.join());
  const args = lies[0];
  const names = [['market_load', { who: buyer.who, character_id: buyer.id, play_session: args.play_session, request: randomUUID() }], ['market_buy', args], ['market_collect', (({ paid: _, ...a }) => a)(args)], ['market_list', (({ paid: _, post: __, ...a }) => ({ ...a, title: 'x', body: '', offer: {} }))(args)]];
  const denied = await Promise.all(['anon', 'authenticated'].flatMap((role) => names.map(([n, a]) => reason(rpc(role, buyer.who, n, a)))));
  check('기기가 저장 함수를 바로 부를 수 없다', denied.every((m) => /permission denied/.test(m ?? '')), denied.join('|'));
  const tables = await Promise.all(['anon', 'authenticated'].flatMap((role) => ['select * from private.listings', 'delete from private.market_log', 'update private.listings set collected_at = null'].map((q) => reason(db.as(role, buyer.who, q)))));
  check('기기가 표에 바로 닿을 수 없고 로그인해야 수령함을 본다', tables.every((m) => /permission denied/.test(m ?? '')) && /permission denied/.test(await reason(rpc('anon', null, 'market_box'))) && (await pool.query(`select bool_and(relrowsecurity) as on from pg_class where relname in ('listings', 'market_log')`)).rows[0].on);

  // --- 한도와 정지 ---
  await rested();
  const open = await count(`private.posts where owner = '${seller.who}' and status = 'open' and deleted_at is null`);
  for (let i = open; i < 10; i++) await sell(seller, 'hide', { price: 10 });
  const held = have(await state(seller), 'hide');
  check('판매 중인 글은 열 편까지이고, 넘으면 아이템이 빠지지 않는다', (await sell(seller, 'hide', { price: 10 })).result === 'many' && have(await state(seller), 'hide') === held);
  await pool.query('update public.profiles set suspended = true where id = $1', [rival.who]);
  check('정지된 계정은 사거나 찾을 수 없다', (await buy(rival, p1.post, 700)).error === 'suspended' && (await reason(box(rival))) === 'suspended');
  await pool.query('update public.profiles set suspended = false where id = $1', [rival.who]);

  // --- 되살리기 ---
  const old = (await pool.query('insert into public.character_backups (character_id, reason, rev, state) select id, $2, rev, state from public.characters where id = $1 returning id', [buyer.id, 'manual'])).rows[0].id;
  check('거래하지 않았으면 전처럼 되살릴 수 있다', (await reason(call(chief, 'admin_restore_character', { backup_id: old }))) === null);
  await enter(buyer.who, buyer.id);
  check('되살린 뒤에도 살 수 있다', (await buy(buyer, p1.post, 700)).result === 'ok');
  check('거래한 뒤에는 그 전으로 되살려 골드나 아이템을 늘릴 수 없다', (await reason(call(chief, 'admin_restore_character', { backup_id: old }))) === 'traded' && (await reason(call(buyer, 'admin_restore_character', { backup_id: old }))) === 'denied');
  const { rows: [whole] } = await pool.query('select id from private.account_backups where owner = $1 order by id limit 1', [buyer.who]);
  check('계정 되살리기도 거래 전으로는 막힌다', !!whole && (await reason(call(chief, 'admin_restore_account', { backup_id: whole.id }))) === 'traded', String(whole?.id));
  check('주고받은 기록이 모두 남는다', (await count(`private.market_log where kind = 'buy'`)) === (await count(`private.posts where status = 'sold'`)) && (await count(`private.market_log where kind = 'list'`)) === (await count('private.listings')));

  // --- 되돌리기 ---
  const undo = readFileSync('supabase/rollback/market.sql', 'utf8');
  check('맡아 둔 것이 남아 있으면 되돌리지 않는다', /남아 있다/.test(await reason(pool.query(undo))) );
  for (const { id, status } of (await pool.query(`select p.id, p.status from private.posts p join private.listings l on l.post_id = p.id where l.collected_at is null`)).rows) {
    if (status === 'open') await call(seller, 'board_finish', { post_id: id, result: 'closed' });
    await collect(seller, Number(id));
  }
  const bodies = async () => Object.fromEntries((await pool.query(`select proname, prosrc from pg_proc where proname in ('post_view', 'board_write', 'board_delete', 'board_finish', 'admin_restore_character', 'admin_restore_account')`)).rows.map((r) => [r.proname, r.prosrc]));
  const people1 = JSON.stringify(await Promise.all(Object.values(people).map(state)));
  await pool.query(undo);
  const sources = ['20261227000011_board', '20261226000008_recovery'].map((f) => readFileSync(`supabase/migrations/${f}.sql`, 'utf8')).join('');
  const now1 = await bodies();
  check('모두 찾아간 뒤 되돌리면 함수가 앞의 것과 똑같아지고 캐릭터는 그대로다', Object.keys(now1).length === 6 && Object.values(now1).every((b) => sources.includes(b)) && JSON.stringify(await Promise.all(Object.values(people).map(state))) === people1);
  await pool.query(`update private.posts set created_at = now() - interval '2 days'`);
  check('되돌린 뒤 게시판과 되살리기가 전처럼 돌아간다', Number(await call(seller, 'board_write', { board_name: 'trade', character_id: seller.id, title: '옛 방식', body: '', request: randomUUID(), offer: { itemId: 'hide', enhancementLevel: 0, count: 1, price: 10 } })) > 0 && (await reason(call(buyer, 'admin_restore_character', { backup_id: old }))) === 'denied');
  await pool.query(readFileSync('supabase/migrations/20270102000015_market.sql', 'utf8'));
  const [legacy] = (await pool.query(`select id from private.posts where title = '옛 방식'`)).rows;
  check('이미 있던 매매 글은 그대로 남되 살 수 없다', (await read(buyer, legacy.id)).held === false && (await buy(buyer, Number(legacy.id), 10)).result === 'old');
  check('서버가 어긋난 기록을 남기지 않았다', (await count(`private.play_rejects where why <> 'form'`)) === 0);
} catch (e) {
  check('끝까지 실행한다', false, String(e.stack ?? e).slice(0, 900));
}
await end();
