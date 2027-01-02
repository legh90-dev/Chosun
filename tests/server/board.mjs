/** 게시판과 직업별 랭킹을 진짜 PostgreSQL에서 확인한다. 사용법: npm run test:board */
import { randomUUID } from 'node:crypto';
import { kit } from './town-kit.mjs';

const { check, db, pool, rpc, person, make, fill, rested, reason, enter, send, end } = await kit('board', 25453);
try {
  const [alice, bob, chief] = [await person('alice_login'), await person('bobby_login'), await person('chief_login', 'admin')];
  const [bow, sword, king] = [await make(alice, '활잡이'), await make(bob, '칼잡이', 'swordsman'), await make(chief, '관리캐릭')];
  const mine = { [alice]: bow, [bob]: sword, [chief]: king };
  const call = async (who, name, args) => { await rested(); return rpc('authenticated', who, name, args); };
  // 매매 글은 아이템을 맡기며 올리므로 서버 함수 play를 거친다.
  const sell = async (who, title, body, { offer }) => {
    await rested();
    const { rows: [{ state }] } = await pool.query('select state from public.characters where id = $1', [mine[who]]);
    const o = offer ?? {};
    const uid = state.inventory.find((i) => i.itemId === o.itemId)?.uid ?? 0;
    const got = await send(who, mine[who], 'market', { action: 'sell', uid, item: o.itemId, level: o.enhancementLevel, count: o.count, price: o.price, title, text: body });
    if (got.error || got.result !== 'ok') throw new Error(got.error ?? got.result);
    return got.post;
  };
  const write = (who, board, title, body = '내용입니다', more = {}) => board === 'trade' ? sell(who, title, body, more) : call(who, 'board_write', { board_name: board, character_id: mine[who], title, body, request: randomUUID(), ...more });
  const list = (who, board, more = {}) => call(who, 'board_list', { board_name: board, ...more });
  const read = (who, id) => call(who, 'board_read', { post_id: id });
  const edit = (who, id, title, body = '고친 내용', more = {}) => call(who, 'board_edit', { post_id: id, title, body, ...more });
  const titles = (l) => l.rows.map((r) => r.title).join();

  // --- 자유게시판 ---
  const p1 = await write(alice, 'free', '  첫 글  ', '안녕하세요\r\n둘째 줄');
  const got = await read(bob, p1);
  check('글을 쓰면 다른 사람이 작성자와 시각, 내용을 읽는다', got.title === '첫 글' && got.body === '안녕하세요\n둘째 줄' && got.author === '활잡이' && Math.abs(got.at - Date.now()) < 60_000 && got.editedAt === null && !got.canEdit && !got.canDelete);
  const own = await read(alice, p1);
  check('쓴 사람에게는 고치기와 지우기가 열린다', own.canEdit && own.canDelete);
  await edit(alice, p1, '고친 제목');
  check('쓴 사람이 고치면 바뀌고 고친 때가 남는다', (await read(bob, p1)).title === '고친 제목' && (await read(bob, p1)).editedAt >= got.at);
  check('남의 글은 고치거나 지울 수 없다', (await reason(edit(bob, p1, '가로채기'))) === 'denied' && (await reason(call(bob, 'board_delete', { post_id: p1 }))) === 'denied' && (await reason(edit(chief, p1, '운영자가 고침'))) === 'denied' && (await read(bob, p1)).title === '고친 제목');
  const texts = JSON.stringify([await list(bob, 'free'), await read(bob, p1)]);
  check('계정 번호와 로그인 아이디가 나가지 않는다', ![alice, bob, chief, bow, 'login'].some((v) => texts.includes(v)));
  await call(alice, 'rename_character', { character_id: bow, new_name: '새이름' });
  check('캐릭터의 이름을 바꾸면 새 이름으로 보인다', (await read(bob, p1)).author === '새이름');
  const xss = await write(bob, 'free', '<img src=x onerror=alert(1)>', "'); drop table private.posts; --");
  check('태그와 따옴표는 글자 그대로 남는다', (await read(alice, xss)).title === '<img src=x onerror=alert(1)>' && (await read(alice, xss)).body === "'); drop table private.posts; --");
  const why = [];
  for (const [title, body] of [['', '내용'], ['가'.repeat(41), '내용'], ['제목', ''], ['제목', '가'.repeat(1001)], [' \n ', '내용']]) why.push(await reason(write(alice, 'free', title, body)));
  check('빈 글과 너무 긴 글은 받지 않는다', why.every((w) => w === 'text'), why.join());
  check('없는 게시판과 남의 캐릭터로는 쓸 수 없다', (await reason(write(alice, 'secret', '제목'))) === 'form' && (await reason(call(alice, 'board_write', { board_name: 'free', character_id: sword, title: '사칭', body: '내용', request: randomUUID() }))) === 'missing');
  const same = randomUUID();
  const args = { board_name: 'free', character_id: sword, title: '한 번만', body: '내용', request: same };
  await rested();
  const ids = await Promise.all(Array.from({ length: 6 }, () => rpc('authenticated', bob, 'board_write', args)));
  check('같은 글을 여섯 번 보내도 한 편만 생긴다', new Set(ids.map(String)).size === 1 && (await list(alice, 'free', { search: '한 번만' })).total === 1);

  // --- 목록 ---
  for (let i = 1; i <= 23; i++) await write(i % 2 ? alice : bob, 'free', `모음 ${i}`, i === 7 ? '숨은 보물 100%' : '평범');
  const pages = [await list(alice, 'free', { search: '모음', page: 1 }), await list(alice, 'free', { search: '모음', page: 2 }), await list(alice, 'free', { search: '모음', page: 3 }), await list(alice, 'free', { search: '모음', page: 4 })];
  check('열 편씩 새 글부터 쪽을 나눈다', pages.map((p) => p.rows.length).join() === '10,10,3,0' && pages.every((p) => p.total === 23) && titles(pages[0]).startsWith('모음 23,모음 22') && titles(pages[2]) === '모음 3,모음 2,모음 1');
  check('목록에는 내용이 들어 있지 않다', pages[0].rows.every((r) => !('body' in r)));
  check('제목과 내용에서 찾는다', titles(await list(bob, 'free', { search: '숨은 보물' })) === '모음 7' && titles(await list(bob, 'free', { search: '고친 제목' })) === '고친 제목');
  check('찾는 말의 %와 _는 글자로 본다', titles(await list(bob, 'free', { search: '100%' })) === '모음 7' && (await list(bob, 'free', { search: '_' })).total === 0 && (await list(bob, 'free', { search: '%' })).total === 1 && (await list(bob, 'free', { search: '\\' })).total === 0);
  await call(alice, 'board_delete', { post_id: p1 });
  check('지운 글은 목록과 상세에서 사라진다', (await reason(read(alice, p1))) === 'missing' && (await list(alice, 'free', { search: '고친 제목' })).total === 0 && (await reason(edit(alice, p1, '되살리기'))) === 'missing');
  await call(chief, 'board_delete', { post_id: xss });
  const { rows: [gone] } = await pool.query('select deleted_by, title from private.posts where id = $1', [xss]);
  check('관리자는 남의 글을 지울 수 있고 누가 지웠는지 남는다', (await reason(read(bob, xss))) === 'missing' && gone.deleted_by === chief && gone.title.startsWith('<img'));

  // --- 공지 ---
  check('회원은 공지를 쓸 수 없다', (await reason(write(alice, 'notice', '가짜 공지'))) === 'denied');
  const n1 = await write(chief, 'notice', '중요 안내', '점검합니다', { pinned: true });
  const n2 = await write(chief, 'notice', '보통 소식');
  const notices = await list(alice, 'notice');
  check('관리자가 쓰면 운영자로 보이고 중요 공지가 맨 위에 온다', titles(notices) === '중요 안내,보통 소식' && notices.rows[0].pinned && notices.rows.every((r) => r.author === '운영자' && r.staff) && !notices.admin && (await list(chief, 'notice')).admin);
  check('회원은 공지를 고치거나 지울 수 없다', !(await read(alice, n1)).canEdit && (await reason(edit(alice, n1, '바꿈'))) === 'denied' && (await reason(call(alice, 'board_delete', { post_id: n1 }))) === 'denied');
  const chief2 = await person('chief2', 'admin');
  await edit(chief2, n1, '중요 안내 해제', '끝났습니다', { pinned: false });
  check('다른 관리자도 공지를 고치고 고정을 풀 수 있다', titles(await list(bob, 'notice')) === '보통 소식,중요 안내 해제');
  const plain = await write(alice, 'free', '고정 시도', '내용', { pinned: true });
  check('자유게시판의 글은 고정되지 않는다', !(await read(alice, plain)).pinned);
  await call(chief, 'board_delete', { post_id: n2 });

  // --- 매매 ---
  await enter(alice, bow);
  await fill(bow, [{ itemId: 'bow3', enhancementLevel: 5 }, { itemId: 'hide', count: 30 }, { itemId: 'armor3', bound: true }], 0);
  const offer = (o) => ({ offer: { itemId: 'bow3', enhancementLevel: 5, count: 1, price: 50_000, ...o } });
  const t1 = await write(alice, 'trade', '각궁 팝니다', '', offer());
  const sale = await read(bob, t1);
  check('가방의 아이템을 희망 가격과 함께 올린다', (sale.item.held && !sale.item.own && sale.item.price === 50_000 && sale.item.itemId === 'bow3' && sale.item.enhancementLevel === 5 && sale.item.count === 1 && sale.item.status === 'open'));
  const lies = [offer({ itemId: 'bow6' }), offer({ enhancementLevel: 9 }), offer({ count: 2 }), offer({ itemId: 'armor3', enhancementLevel: 0 })];
  const told = [];
  for (const l of lies) told.push(await reason(write(alice, 'trade', '거짓', '', l)));
  check('가지지 않은 것, 단계나 수량이 다른 것, 귀속된 것은 올릴 수 없다', told.join() === 'item,item,item,bound', told.join());
  check('아이템을 맡기지 않는 옛 방법으로는 매매 글을 올릴 수 없다', (await reason(call(alice, 'board_write', { board_name: 'trade', character_id: bow, title: '옛 글', body: '', request: randomUUID(), offer: { itemId: 'hide', enhancementLevel: 0, count: 1, price: 10 } }))) === 'update');
  const odd = [];
  for (const l of [offer({ price: 0 }), offer({ price: -1 }), offer({ price: 2e12 }), { offer: null }, {}]) odd.push(await reason(write(alice, 'trade', '이상함', '', l)));
  check('값이 없거나 이상하면 받지 않는다', odd.every((o) => o === 'form'), odd.join());
  const t2 = await write(alice, 'trade', '가죽 급처', '싸게', { offer: { itemId: 'hide', enhancementLevel: 0, count: 30, price: 300 } });
  check('제목과 아이템 이름표로 찾는다', titles(await list(bob, 'trade', { search: '급처' })) === '가죽 급처' && titles(await list(bob, 'trade', { search: '백전노장', items: ['bow3', 'sword3'] })) === '각궁 팝니다');
  await edit(alice, t1, '각궁 값 내림', '', { price: 40_000 });
  check('값을 고칠 수 있고 아이템은 그대로다', (await read(bob, t1)).item.price === 40_000 && (await read(bob, t1)).item.itemId === 'bow3' && (await reason(edit(alice, t1, '값 없음', ''))) === 'form');
  check('남의 판매를 끝낼 수 없다', (await reason(call(bob, 'board_finish', { post_id: t1, result: 'sold' }))) === 'denied' && (await reason(call(alice, 'board_finish', { post_id: t1, result: 'open' }))) === 'form');
  check('맡긴 것은 판 사람이 판매 완료로 바꿀 수 없다', (await reason(call(alice, 'board_finish', { post_id: t1, result: 'sold' }))) === 'form');
  // 구매 기능이 생기기 전의 글처럼 맡긴 것이 없게 한다.
  await pool.query('delete from private.listings where post_id = $1', [t1]);
  check('전에 올린 글은 살 수 없는 글로 보인다', (await read(bob, t1)).item.held === false);
  await call(alice, 'board_finish', { post_id: t1, result: 'sold' });
  await call(alice, 'board_finish', { post_id: t2, result: 'closed' });
  const ended = await read(alice, t1);
  check('판매 완료와 종료로 끝내면 더 고치거나 되돌릴 수 없다', ended.item.status === 'sold' && !ended.canEdit && ended.canDelete && (await read(alice, t2)).item.status === 'closed' && (await reason(edit(alice, t1, '다시', '', { price: 1 }))) === 'closed' && (await reason(call(alice, 'board_finish', { post_id: t1, result: 'closed' }))) === 'closed');
  check('판매 중인 글만 볼 수 있다', (await list(bob, 'trade', { only_open: true })).total === 0 && (await list(bob, 'trade')).total === 2);
  const { rows: [{ state }] } = await pool.query('select state from public.characters where id = $1', [bow]);
  check('맡긴 아이템은 가방에서 빠지고 골드는 그대로다', state.inventory.map((i) => i.itemId).join() === 'armor3' && state.gold === 0);
  await fill(bow, [{ itemId: 'hide', count: 30 }], 0);
  for (let i = 0; i < 10; i++) await write(alice, 'trade', `가죽 ${i}`, '', { offer: { itemId: 'hide', enhancementLevel: 0, count: 1, price: 10 } });
  check('판매 중인 글은 계정마다 열 편까지다', (await reason(write(alice, 'trade', '열한 번째', '', { offer: { itemId: 'hide', enhancementLevel: 0, count: 1, price: 10 } }))) === 'many');

  // --- 권한과 한도 ---
  await rested();
  const fast = [];
  for (let i = 0; i < 4; i++) fast.push(await reason(rpc('authenticated', bob, 'board_write', { board_name: 'free', character_id: sword, title: `빨리 ${i}`, body: '내용', request: randomUUID() })));
  check('잇달아 세 편을 넘게 쓸 수 없다', fast.join() === ',,,slow', fast.join());
  await rested();
  const reads = [];
  for (let i = 0; i < 30; i++) reads.push(await reason(rpc('authenticated', bob, 'board_list', { board_name: 'free' })));
  check('지나치게 자주 물으면 막는다', reads.includes('slow') && reads.slice(0, 25).every((r) => r === null));
  await pool.query(`update private.posts set created_at = now() where owner = $1`, [bob]);
  for (let i = 0; i < 20; i++) await reason(write(bob, 'free', `많이 ${i}`));
  check('하루에 서른 편까지다', (await reason(write(bob, 'free', '서른한 번째'))) === 'many' && (await pool.query('select count(*)::int as n from private.posts where owner = $1', [bob])).rows[0].n === 30);
  const anon = await Promise.all([['board_list', { board_name: 'free' }], ['board_read', { post_id: 1 }], ['board_write', args], ['board_edit', { post_id: 1, title: 'x', body: 'x' }], ['board_delete', { post_id: 1 }], ['board_finish', { post_id: 1, result: 'sold' }], ['ranking_by', {}]].map(([n, a]) => reason(rpc('anon', null, n, a))));
  check('로그인하지 않으면 아무것도 할 수 없다', anon.every((m) => /permission denied/.test(m ?? '')), anon.join('|'));
  const direct = await Promise.all(['select * from private.posts', `update private.posts set title = 'x'`, 'delete from private.posts'].map((q) => reason(db.as('authenticated', alice, q))));
  check('회원이 글의 표에 바로 닿을 수 없다', direct.every((m) => /permission denied/.test(m ?? '')));
  await pool.query('update public.profiles set suspended = true where id = $1', [bob]);
  check('정지된 계정은 읽거나 쓸 수 없다', (await reason(list(bob, 'free'))) === 'suspended' && (await reason(write(bob, 'free', '정지'))) === 'suspended');
  await pool.query('update public.profiles set suspended = false where id = $1', [bob]);

  // --- 직업별 랭킹 ---
  const grow = (id, level) => pool.query(`update public.characters set level = $2::int, state = state || jsonb_build_object('level', $2::int) where id = $1`, [id, level]);
  const extra = await make(alice, '셋째', 'swordsman');
  for (const [id, level] of [[bow, 50], [sword, 70], [king, 900], [extra, 60]]) await grow(id, level);
  const rank = (who, cls, from = 1) => call(who, 'ranking_by', { from_rank: from, only_class: cls });
  const names = (r) => r.rows.map((x) => `${x.rank}${x.name}`).join();
  check('직업을 고르면 그 직업끼리 순위를 매긴다', names(await rank(alice, 'swordsman')) === '1칼잡이,2셋째' && names(await rank(alice, 'archer')) === '1새이름' && (await rank(alice, 'swordsman')).mine.map((m) => m.rank).join() === '2');
  await rested();
  const whole = await rpc('authenticated', alice, 'ranking', { from_rank: 1 });
  check('직업을 고르지 않으면 지금의 전체 랭킹과 똑같다', JSON.stringify(await rank(alice, null)) === JSON.stringify(whole));
  check('관리자의 캐릭터는 직업별 랭킹에도 나오지 않는다', !JSON.stringify(await rank(alice, 'archer')).includes('관리캐릭') && (await rank(chief, 'archer')).hidden && (await rank(chief, 'archer')).mine.length === 0);
  check('없는 직업이면 비어 있다', (await rank(alice, 'nobody')).total === 0 && (await rank(alice, 'archer', 51)).rows.length === 0);
} catch (e) {
  check('끝까지 실행한다', false, String(e.stack ?? e).slice(0, 600));
}
await end();
