/** 서버가 성장을 정하는 길(play)을 진짜 PostgreSQL에서 확인한다. 사용법: npm run test:play */
import { startDb } from './db.mjs';
import { bundleIsFresh, playWith } from './playkit.mjs';

let failed = 0;
const check = (name, ok, detail = '') => {
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  [play] ${name}${detail ? `  (${detail})` : ''}`);
};
const reason = (promise) => promise.then(() => null, (e) => e.message);
const db = await startDb(25435);
try {
  const { pool, as, rpc } = db;
  check('올릴 규칙 묶음이 지금 코드와 같다(아니면 npm run build:play)', bundleIsFresh);
  const asIs = playWith(db);
  /** 지금 화면이 보내는 규칙 번호를 붙인다. 옛 화면은 v를 따로 적는다 */
  const play = (who, body) => asIs(who, { v: 15, ...body });
  const person = async (login) => {
    const { rows: [{ id }] } = await pool.query('insert into auth.users (email) values ($1) returning id', [login]);
    await pool.query('insert into public.profiles (id, login_id) values ($1, $2)', [id, login]);
    return id;
  };
  const make = (who, name, cls = 'archer') => rpc('authenticated', who, 'create_character', { new_name: name, new_class: cls });
  const row = async (id) => (await pool.query('select * from public.characters where id = $1', [id])).rows[0];
  const [alice, bob] = [await person('alice'), await person('bobby')];
  const id = await make(alice, '홍길동');
  /** 서버 시계를 돌린 것처럼 마지막 보고를 sec초 전으로 옮긴다 */
  const later = (sec, who = id) => pool.query(`update private.play_sessions set last_at = last_at - make_interval(secs => $2) where character_id = $1`, [who, sec]);
  const rested = () => pool.query('delete from private.throttle');
  const kills = (from, count, ticket = from - 1) => Array.from({ length: count }, (_, i) => [['kill', 'rabbit', from + i, ticket + i], ['pick', from + i, 0]]).flat();

  // --- 들어가기 ---
  const first = await play(alice, { op: 'enter', character: id });
  check('들어가면 접속 번호, 1레벨 기록, 전리품 표를 받는다', !!first.session && first.state.level === 1 && first.tickets.rabbit.length === 40 && first.state.inventory.every((i) => i.uid > 0));
  check('비밀 값은 답에 들어 있지 않다', !JSON.stringify(first).includes((await pool.query('select play from private.play_sessions')).rows[0].play.seed));
  check('남의 캐릭터에는 들어갈 수 없다', (await play(bob, { op: 'enter', character: id })).error === 'missing');
  const send = (batches, extra = {}) => play(alice, { op: 'report', character: id, session: first.session, known: batches[0].n - 1, batches, ...extra });

  // --- 경험치 ---
  await later(20);
  const one = await send([{ n: 1, events: kills(1, 12) }]);
  const grown = await row(id);
  check('처치를 보고하면 서버가 경험치를 정해 저장한다', one.seq === 1 && one.full.state.level === grown.level && grown.level > 1 && grown.state.exp === one.full.state.exp, `레벨 ${grown.level}`);
  const again = await send([{ n: 1, events: kills(1, 12) }]);
  check('같은 보고를 다시 보내면 더 주지 않고 지금 기록을 돌려준다', again.full.state.exp === grown.state.exp && again.full.state.level === grown.level && (await row(id)).rev === grown.rev);
  await later(20);
  const both = await Promise.all(Array.from({ length: 8 }, () => send([{ n: 2, events: kills(13, 5) }])));
  const { rows: [{ n: logged }] } = await pool.query('select count(*)::int as n from private.play_log where character_id = $1 and seq = 2', [id]);
  const after = await row(id);
  check('같은 보고가 여덟 번 동시에 와도 한 번만 처리한다', logged === 1 && after.state.progress.forest.kills === 17 && both.filter((b) => b.error).every((b) => b.error === 'busy'), both.map((b) => b.error ?? 'ok').join());
  check('건너뛴 번호는 받지 않는다', (await send([{ n: 9, events: [] }])).error === 'order');
  await later(20);
  const joined = await send([{ n: 2, events: kills(13, 5) }, { n: 3, events: kills(18, 3) }]);
  check('답을 잃어 앞의 것까지 다시 보내면 새것만 처리한다', joined.seq === 3 && (await row(id)).state.progress.forest.kills === 20);

  // --- 꾸며 낸 것 ---
  await rested();
  const clean = await row(id);
  const forged = await send([{ n: 4, events: [['exp', 1e9], ['kill', 'imugi', 21, -1], ['pick', 1, 0], { level: 1000 }] }], { level: 1000, gold: 1e9, state: { level: 1000 } });
  const kept = await row(id);
  check('꾸며 낸 일과 덧붙인 레벨, 골드는 아무 효과가 없다', forged.refused === true && kept.level === clean.level && kept.state.exp === clean.state.exp && Number(kept.gold) === Number(clean.gold));
  const { rows: why } = await pool.query('select why from private.play_rejects where character_id = $1 order by id', [id]);
  check('거절한 까닭이 남는다', ['form', 'boss', 'pick'].every((w) => why.some((r) => r.why === w)), why.map((r) => r.why).join());
  const flood = await send([{ n: 5, events: kills(100, 300, -400) }]);
  check('시간에 견주어 너무 많은 처치는 거절한다', (await row(id)).state.progress.forest.kills - kept.state.progress.forest.kills < 30 && flood.refused);
  for (const [name, body] of [['번호가 글자', { batches: [{ n: 'x', events: [] }] }], ['일이 없음', { batches: [{ n: 6 }] }], ['너무 많음', { batches: [{ n: 6, events: Array(5000).fill(0) }] }], ['접속 번호 없음', { session: null, batches: [] }]]) {
    check(`형식이 틀린 보고를 거절한다: ${name}`, (await send([{ n: 6, events: [] }], body)).error === 'form');
  }

  // --- 골드 ---
  const gold = async () => Number((await row(id)).gold);
  await rested();
  await pool.query(`update public.characters set gold = 1000, state = state || '{"gold": 1000}' where id = $1`, [id]);
  const price = 1;
  const buy = (n, count) => send([{ n, events: [['buy', 'hpPotion', price, null, count]] }]);
  const bag = async (item) => (await row(id)).state.inventory.filter((i) => i.itemId === item).reduce((n, i) => n + i.count, 0);
  const potions = await bag('hpPotion');
  await buy(6, 2);
  const paid = 1000 - (await gold());
  check('물건을 사면 서버가 정한 값이 빠지고 물건이 들어온다', paid > 2 && (await bag('hpPotion')) === potions + 2, `${paid}냥`);
  await Promise.all(Array.from({ length: 6 }, () => buy(7, 1)));
  check('같은 구매가 여섯 번 동시에 와도 한 번만 산다', (await gold()) === 1000 - paid * 1.5 && (await bag('hpPotion')) === potions + 3);
  await buy(8, 90);
  check('골드가 모자라면 골드도 물건도 그대로다', (await gold()) === 1000 - paid * 1.5 && (await bag('hpPotion')) === potions + 3);
  // 저장이 도중에 실패하면 골드 차감과 물건 지급이 모두 없던 일이 되어야 한다.
  await pool.query(`create function private.boom() returns trigger language plpgsql as $$ begin raise exception 'boom' using errcode = 'XX000'; end $$;
    create trigger boom before insert on private.play_log for each row execute function private.boom()`);
  const boom = await reason(buy(9, 1));
  await pool.query('drop trigger boom on private.play_log; drop function private.boom()');
  check('기록까지 모두 되거나 모두 되지 않는다', boom === 'boom' && (await gold()) === 1000 - paid * 1.5 && (await bag('hpPotion')) === potions + 3);
  await buy(9, 1);
  check('실패한 뒤 같은 번호로 다시 보내면 이어진다', (await gold()) === 1000 - paid * 2);
  const { rows: [entry] } = await pool.query('select * from private.play_log where character_id = $1 and seq = 9', [id]);
  check('골드와 아이템의 증감이 기록에 남는다', entry.changes.gold.buy === -paid / 2 && entry.changes.gained.hpPotion === 1 && entry.before.gold - entry.after.gold === paid / 2);
  check('상품은 들어올 때 서버가 진열한다', first.state.shop.random.length > 0 && first.state.shop.nextRefresh > first.now);

  // --- 아이템 ---
  const drinkable = (await row(id)).state.inventory.find((i) => i.itemId === 'hpPotion');
  const drinks = await send([{ n: 10, events: Array.from({ length: drinkable.count + 3 }, () => ['drink', drinkable.uid]) }]);
  check('물약은 가진 만큼만 마셔지고 나머지는 거절한다', (await bag('hpPotion')) === 0 && drinks.refused);
  const { rows: [{ n: kept3 }] } = await pool.query(`select count(*)::int as n from private.play_rejects where character_id = $1 and seq = 10 and why = 'item'`, [id]);
  check('거절한 물약 사용이 기록에 남는다', kept3 === 3);
  const uids = (await row(id)).state.inventory.map((i) => i.uid);
  check('가방의 번호가 겹치지 않는다', new Set(uids).size === uids.length);
  await pool.query(`update private.play_sessions set play = jsonb_set(play, '{ground}', '[[9999, [["item", "gloves1"], ["gold", 7]]]]') where character_id = $1`, [id]);
  const had = await gold();

  // --- 능력치 ---
  const { state: { level: lv } } = await row(id);
  const points = 3 * (lv - 1);
  const plan = (agi) => ({ str: 0, agi, qi: 0, wis: 0, kill: 0, vit: 0 });
  await send([{ n: 11, events: [['invest', plan(points + 1)], ['invest', { ...plan(points + 5), vit: -5 }]] }]);
  check('받은 것보다 많은 포인트와 음수 투자는 거절한다', (await row(id)).state.attributes.agi === 0);
  await Promise.all(Array.from({ length: 5 }, () => send([{ n: 12, events: [['invest', plan(1)]] }])));
  check('같은 투자가 다섯 번 동시에 와도 한 번만 된다', (await row(id)).state.attributes.agi === 1, `받은 포인트 ${points}`);

  // --- 무공 ---
  await rested();
  const skills = async () => (await row(id)).state.skills.heavyShot;
  const book = (await row(id)).state.inventory.find((i) => i.itemId === 'book_heavyShot').uid;
  await send([{ n: 13, events: [['train', 'heavyShot', 1, 0, 0, 0]] }]);
  check('익히지 않은 무공의 숙련은 거절한다', (await skills()).mastery === 0 && !(await skills()).isLearned);
  await rested();
  await Promise.all(Array.from({ length: 4 }, () => send([{ n: 14, events: [['use', book], ['skill', 'heavyShot', 0], ['train', 'heavyShot', 1, 1, 0, 0]] }])));
  check('비법서로 익혀 장착하고 쓴 만큼 숙련도가 한 번만 오른다', (await skills()).isLearned && (await skills()).mastery === 0.35 && (await row(id)).state.slots[0] === 'heavyShot');
  await send([{ n: 15, events: [['train', 'heavyShot', 500, 500, 500, 0]] }]);
  check('재사용 시간으로 불가능한 숙련은 거절한다', (await skills()).mastery === 0.35);

  // --- 다른 기기, 정지, 빈도 ---
  await rested();
  const second = await play(alice, { op: 'enter', character: id });
  check('다른 기기로 들어가면 같은 기록을 받고 앞의 기기는 끝난다', second.state.level === (await row(id)).level && (await send([{ n: 16, events: [] }])).error === 'taken_over');
  check('줍기 전에 끊긴 전리품은 다시 들어올 때 한 번 챙겨 준다', (await bag('gloves1')) === 1 && (await gold()) === had + 7);
  check('다시 들어가도 이미 본 표가 새로 뽑히지 않는다', JSON.stringify(second.tickets.rabbit[0]) === JSON.stringify(flood.full.tickets.rabbit[0]));
  await rested();
  const rush = await Promise.all(Array.from({ length: 40 }, () => play(alice, { op: 'report', character: id, session: second.session, known: 0, batches: [] })));
  check('짧은 동안 너무 자주 보내면 늦춘다', rush.some((r) => r.error === 'slow') && rush.some((r) => !r.error), `${rush.filter((r) => r.error === 'slow').length}/40`);
  await rested();
  const entering = await Promise.all(Array.from({ length: 12 }, () => play(alice, { op: 'enter', character: id })));
  check('들어가기도 되풀이하면 늦춘다', entering.some((r) => r.error === 'slow'));
  await pool.query('update public.profiles set suspended = true where id = $1', [bob]);
  const { rows: [{ id: stranger }] } = await pool.query(`insert into auth.users (email) values ('stranger@example.invalid') returning id`);
  check('초대 없이 만든 계정은 들어가기도 보고도 캐릭터 만들기도 할 수 없다', (await play(stranger, { op: 'enter', character: id })).error === 'not_member'
    && (await play(stranger, { op: 'report', character: id, session: second.session, known: 0, batches: [] })).error === 'not_member' && (await reason(make(stranger, '낯선이'))) === 'not_member');
  check('정지된 계정은 들어갈 수 없다', (await play(bob, { op: 'enter', character: id })).error === 'suspended');

  // --- Phase 1에 저장된 기록의 보존과 복구 ---
  await pool.query('update public.profiles set suspended = false where id = $1', [bob]);
  const old = await make(bob, '옛검객', 'swordsman');
  const stack = (itemId, count = 1) => ({ itemId, count, enhancementLevel: 0 });
  const learned = { isLearned: true, autoUseEnabled: false, mastery: 41.25 };
  const phase1 = {
    version: 5, name: '옛검객', classId: 'swordsman', level: 40, exp: 77, gold: 12345, attributes: { str: 100, agi: 5, qi: 0, wis: 0, kill: 0, vit: 12 },
    inventory: [stack('hpPotion', 42), stack('hpPotion', 7), stack('shoes1'), stack('book_chainBlade')], equipped: { weapon: stack('longsword1') },
    skills: { flash: learned }, slots: [null, 'flash', null], passiveSlots: [null, null, null], zone: 'field', previousZone: 'forest', unlocked: ['forest', 'field'],
    progress: { forest: { kills: 321, bossKills: 4, towardLord: 1 } }, auto: { huntingRadius: 10, bossRetreat: false }, potions: { hp: { on: true, item: 'hpPotion' } }, shop: { nextRefresh: 0, random: [] },
  };
  await pool.query('update public.characters set state = $2::jsonb, level = 40, gold = 12345 where id = $1', [old, phase1]);
  const { rows: [{ state: exact }] } = await pool.query('select state from public.characters where id = $1', [old]);
  const asOld = await play(bob, { op: 'enter', v: 11, character: old });
  check('새 무공을 모르는 옛 화면의 검객은 기록을 건드리지 않고 다시 열게 한다', asOld.error === 'update' && JSON.stringify((await row(old)).state) === JSON.stringify(exact));
  const moved = await play(bob, { op: 'enter', v: 15, character: old });
  const now = (await row(old)).state;
  const totals = (s) => JSON.stringify(Object.entries(s.inventory.reduce((t, i) => ({ ...t, [i.itemId]: (t[i.itemId] ?? 0) + i.count }), {})).sort());
  const same = ['name', 'classId', 'level', 'exp', 'gold', 'zone', 'previousZone'].every((k) => now[k] === phase1[k]) && totals(now) === totals(phase1) && now.equipped.weapon.itemId === 'longsword1'
    && now.attributes.str === 100 && now.attributes.vit === 12 && now.skills.flash.mastery === 41.25 && now.skills.flash.autoUseEnabled === false && now.slots[1] === 'flash' && now.progress.forest.kills === 321 && now.auto.bossRetreat === false && now.potions.hp.on === true;
  check('Phase 1에 저장된 캐릭터가 하나도 잃지 않고 새 구조로 이어진다', same && !!moved.session);
  const { rows: [kept1] } = await pool.query(`select id, state from public.character_backups where character_id = $1 and reason = 'daily' order by id limit 1`, [old]);
  check('새 구조로 바꾸기 전의 원본이 백업에 그대로 남는다', JSON.stringify(kept1.state) === JSON.stringify(exact));
  const late = await play(bob, { op: 'report', v: 11, character: old, session: moved.session, known: 0, batches: [{ n: 1, events: [['sells', [[now.inventory[0].uid, 5]], false], ['invest', { str: 0, agi: 0, qi: 0, wis: 0, kill: 0, vit: 0 }]] }] });
  check('백업 뒤의 진행은 따로 이어진다', Number((await row(old)).gold) > 12345);
  check('옛 화면이 하던 일은 저장한 뒤에 다시 열게 한다', late.error === 'update');
  check('옛 검객의 기록에 무형검이 익히지 않은 채로 더해진다', now.skills.muhyeong.isLearned === false && now.skills.flash.mastery === 41.25);
  const chief = await person('chief');
  await pool.query(`update public.profiles set role = 'admin' where id = $1`, [chief]);
  await rpc('authenticated', chief, 'admin_restore_character', { backup_id: kept1.id });
  await rested();
  const stale = await play(bob, { op: 'report', character: old, session: moved.session, known: 1, batches: [{ n: 2, events: [] }] });
  const again1 = await play(bob, { op: 'enter', v: 15, character: old });
  check('관리자가 되살리면 원본으로 돌아가고, 하던 접속은 끝나며, 다시 들어가 이어 할 수 있다', stale.error === 'taken_over' && again1.state.gold === 12345 && totals(again1.state) === totals(phase1));

  // --- 무형검의 수련이 DB에 남는지 ---
  const [adept, novice] = [await rpc('authenticated', bob, 'create_character', { new_name: '무형수련', new_class: 'swordsman' }), await rpc('authenticated', bob, 'create_character', { new_name: '갓난검객', new_class: 'swordsman' })];
  await rested();
  for (const one of [adept, novice]) await play(bob, { op: 'enter', v: 15, character: one });
  await pool.query(`update public.characters set level = 100, rev = rev + 1, state = state || '{"level": 100, "slots": ["muhyeong", null, null]}' || jsonb_build_object('skills', state -> 'skills' || '{"muhyeong": {"isLearned": true, "autoUseEnabled": true, "mastery": 0, "uses": 499, "hits": 480, "drill": 498}}') where id = $1`, [adept]);
  const on = await play(bob, { op: 'enter', v: 15, character: adept });
  const trained = await play(bob, { op: 'report', v: 15, character: adept, session: on.session, known: 0, batches: [{ n: 1, events: [['train', 'muhyeong', 3, 1, 0, 2]] }] });
  const kept2 = (await row(adept)).state.skills.muhyeong;
  const seen = (await play(bob, { op: 'enter', v: 15, character: adept })).state.skills.muhyeong;
  check('무형검의 사용, 명중, 수련이 DB에 저장되고 다시 들어와도 그대로다', !trained.error && [kept2.uses, kept2.hits, kept2.drill].join() === '502,481,500' && JSON.stringify([seen.uses, seen.hits, seen.drill]) === '[502,481,500]', JSON.stringify(kept2));
  check('같은 계정의 다른 검객에게는 수련이 옮겨지지 않는다', !(await row(novice)).state.skills.muhyeong.drill);
  const others = await as('authenticated', alice, 'select id from public.characters where id = $1', [adept]);
  check('다른 회원은 남의 캐릭터 기록을 직접 읽을 수 없다', others.length === 0);

  // --- 필요 경험치의 배율과 사냥터 적합도 ---
  {
    const carol = await person('carol');
    const hunter = await make(carol, '오래된활');
    await play(carol, { op: 'enter', character: hunter });
    /** 운영의 옛 공식으로 거의 다 채운 기록 */
    const need = (l) => Math.round((4 + 1.1 * l ** 1.25) * (9 + 1650 * (l / 1000) ** 1.6));
    const set = async (level, exp, zone) => {
      await rested();
      await pool.query(`update public.characters set level = $2::int, gold = 1234567, rev = rev + 1, state = state || jsonb_build_object('level', $2::int, 'exp', $3::bigint, 'gold', 1234567, 'zone', $4::text) where id = $1`, [hunter, level, exp, zone]);
      return row(hunter);
    };
    const moved2 = [];
    for (const level of [300, 499, 500, 599, 750, 899, 999]) {
      const was = await set(level, need(level) - 1, 'valley');
      const got = await play(carol, { op: 'enter', character: hunter });
      const now = await row(hunter);
      if (now.level !== level || now.state.exp !== need(level) - 1 || got.state.exp !== need(level) - 1 || Number(now.gold) !== Number(was.gold) || ['inventory', 'equipped', 'skills', 'slots', 'attributes', 'gold'].some((k) => JSON.stringify(now.state[k]) !== JSON.stringify(was.state[k]))) moved2.push(level);
    }
    check('옛 공식으로 쌓은 캐릭터가 새 서버에 들어와도 레벨, 경험치, 골드, 가방, 장비, 무공이 그대로다', moved2.length === 0, moved2.join());
    const gain = async (level) => {
      await set(level, 0, 'valley');
      const { session, tickets } = await play(carol, { op: 'enter', character: hunter });
      await later(30, hunter);
      const [type] = Object.keys(tickets);
      const batch = { op: 'report', character: hunter, session, known: 0, batches: [{ n: 1, events: [['kill', type, 1, tickets[type][0].id], ['pick', 1, 0]] }] };
      await play(carol, batch);
      const once = (await row(hunter)).state;
      await play(carol, batch);
      const twice = (await row(hunter)).state;
      return { level: once.level, exp: once.exp, kept: twice.exp === once.exp && twice.level === once.level };
    };
    const [fit, edge, over] = [await gain(300), await gain(399), await gain(400)];
    check('같은 몬스터에게서 300레벨은 모두, 400레벨은 절반을 서버가 준다', fit.exp > 0 && over.exp === Math.round(fit.exp / 2) && edge.exp > over.exp && fit.level === 300 && over.level === 400, JSON.stringify([fit, edge, over]));
    check('그 보고를 다시 보내도 경험치가 두 번 들어가지 않는다', fit.kept && edge.kept && over.kept);
    await rested();
    const older = await play(carol, { op: 'enter', v: 13, character: hunter });
    check('셈이 다른 옛 화면(13)은 새로 열게 한다', older.error === 'update', JSON.stringify(older).slice(0, 80));
  }

  // --- 권한 ---
  const names = ['play_enter', 'play_load', 'play_commit', 'play_reject'];
  const { rows: open } = await pool.query(`select p.proname, r.rolname from pg_proc p join pg_namespace n on n.oid = p.pronamespace cross join (values ('anon'), ('authenticated')) r(rolname)
    where (p.proname = any($1) or p.proname in ('member', 'spend')) and has_function_privilege(r.rolname, p.oid, 'execute')`, [names]);
  check('새 서버 함수는 회원도 손님도 직접 부를 수 없다', open.length === 0, open.map((o) => o.proname).join());
  const peeks = await Promise.all(['play_sessions', 'play_log', 'play_rejects', 'throttle'].map((t) => reason(as('authenticated', alice, `select * from private.${t}`))));
  check('회원은 접속 기억과 기록을 볼 수 없다', peeks.every((p) => /permission denied/.test(p ?? '')));
} finally {
  await db.stop();
}
console.log(failed ? `${failed}개 실패` : '모두 통과');
process.exit(failed ? 1 : 0);
