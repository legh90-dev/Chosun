import SQL from '../../supabase/migrations/20261226000001_accounts.sql?raw';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { noteServerTime, serverTimes, serverTimeText } from '../../src/systems/perf';
import { signup, type SignupDeps } from '../../supabase/functions/signup/signup';
import * as server from '../../supabase/functions/signup/signup';
import { CLASS_IDS, isPlayable } from '../../src/data/classes';
import { Api, emailOf } from '../../src/online/api';
import { OnlineGame } from '../../src/online/OnlineGame';
import { MemoryStorage, SaveGame, starterState } from '../../src/systems/roster';
import { SAVE_VERSION, type Raw } from '../../src/systems/save';
import type { ClassId } from '../../src/data/classes';
import { createZoneMap } from '../../src/data/gameMap';
import { withSettings } from '../../src/online/growth';
import { World } from '../../src/systems/World';
import { seeded } from '../helpers/archerTrace';
import { strong } from '../helpers/ledger';
import { fareOf } from '../../src/data/fares';
import { MemoryDb } from '../helpers/playServer';
import { type Report, type ReportStore } from '../../src/online/Outbox';
import { EVERY, PAUSE_AFTER } from '../../src/online/PlayLink';
import { MAX_CREDIT } from '../../src/online/growth';

const ID = '11111111-1111-1111-1111-111111111111';

/** 기기에 남는 저장소. 게임이 갑자기 끝나도 여기 적힌 것만 남는다 */
function memoryStore() {
  const rows = new Map<string, Report>();
  const store = {
    rows, broken: false,
    list: async () => structuredClone([...rows.values()]),
    write: async (puts: readonly Report[], drops: readonly string[]) => {
      if (store.broken) throw new Error('쓸 수 없음');
      for (const id of drops) rows.delete(id);
      for (const r of puts) rows.set(r.id, structuredClone(r));
    },
  };
  return store satisfies ReportStore;
}


describe('서버와 게임의 약속', () => {
  it('첫 기록, 가방 크기, 저장 구조 버전이 같다', () => {
    const starters = Object.fromEntries([...SQL.matchAll(/^ {2}\('(\w+)', '(.+)'\)[,;]?$/gm)].map(([, id, json]) => [id, JSON.parse(json)]));
    expect(Object.keys(starters)).toEqual(CLASS_IDS.filter(isPlayable));
    for (const id of CLASS_IDS.filter(isPlayable)) {
      const { name: _, ...state } = starterState('이름', id);
      expect(starters[id]).toEqual(state);
    }
    expect(Object.values(starters).every((s) => s.version === SAVE_VERSION)).toBe(true);
    expect(emailOf('abcd')).toBe(server.emailOf('abcd'));
  });
});

describe('가입', () => {
  const deps = (over: Partial<SignupDeps> = {}) => ({ check: vi.fn(async () => 'ok'), open: vi.fn(async () => 'ok'), createUser: vi.fn(async () => ({ id: 'u1' })), deleteUser: vi.fn(async () => undefined), ...over });
  const good = { loginId: 'hong_1', password: 'password1' };
  it('초대 코드 없이 가입되고, 더 보낸 값은 서버로 넘기지 않는다', async () => {
    const d = deps();
    expect(await signup({ ...good, role: 'admin', code: 'ABCD', userId: 'u9' }, d)).toBe('ok');
    expect(d.check).toHaveBeenCalledWith('hong_1', server.emailOf('hong_1'));
    expect(d.open).toHaveBeenCalledWith('hong_1', 'u1');
  });
  it('횟수를 넘었거나 있는 아이디면 계정을 만들지 않는다', async () => {
    for (const why of ['busy', 'later', 'taken']) {
      const d = deps({ check: async () => why });
      expect(await signup(good, d)).toBe(why);
      expect(d.createUser).not.toHaveBeenCalled();
    }
  });
  it('형식이 틀린 것은 묻지도 않는다', async () => {
    const d = deps();
    expect(await signup(null, d)).toBe('id');
    expect(await signup({ ...good, loginId: 'Hong' }, d)).toBe('id');
    expect(await signup({ ...good, password: 'short' }, d)).toBe('password');
    expect(await signup({ ...good, password: '가'.repeat(25) }, d)).toBe('password');
    expect(await signup({ loginId: 'hong_1234', password: 'Hong_1234' }, d)).toBe('same');
    expect(d.check).not.toHaveBeenCalled();
  });
  it('끝맺지 못했으면 만든 계정을 거둔다', async () => {
    const lost = deps({ open: async () => 'taken' });
    expect(await signup(good, lost)).toBe('taken');
    expect(lost.deleteUser).toHaveBeenCalledWith('u1');
    const broken = deps({ open: async () => { throw new Error('x'); } });
    expect(await signup(good, broken)).toBe('server');
    expect(broken.deleteUser).toHaveBeenCalledWith('u1');
  });
  it('로그인 서버가 거절한 까닭을 그대로 알린다', async () => {
    expect(await signup(good, deps({ createUser: async () => 'taken' as const }))).toBe('taken');
    expect(await signup(good, deps({ createUser: async () => 'password' as const }))).toBe('password');
  });
  it('IPv6는 한 집을 한 곳으로 본다', () => {
    expect(server.placeOf('203.0.113.7')).toBe('203.0.113.7');
    expect(server.placeOf('2001:DB8:0:1:aaaa::1')).toBe(server.placeOf('2001:db8::1:1:2:3:4'));
    expect(server.placeOf('2001:db8::1')).toBe('2001:db8:0:0');
  });
});

describe('서버 응답 시간', () => {
  it('실패는 시간에 섞지 않고 따로 센다', () => {
    serverTimes.all.length = 0;
    serverTimes.failed = 0;
    expect(serverTimeText()).toBe('기록 없음  (실패 0번)');
    for (const ms of [300, 100, 200]) noteServerTime(ms, true);
    noteServerTime(15000, false);
    expect(serverTimeText()).toBe('200ms  (3번 중간 200ms, 최대 300ms, 실패 1번)');
    for (let i = 0; i < 300; i++) noteServerTime(50, true);
    expect(serverTimes.all.length).toBe(200);
  });
});

describe('로그인 표', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('오래 쉬었다 돌아온 직후 화면을 떠나도 로그아웃되지 않고, 다음 요청에서 표를 바꿔 잇는다', async () => {
    let now = 1.8e12, token = 'a1', renewed = 0;
    vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
      const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
      if (url.includes('/token')) {
        if (url.includes('refresh_token')) { renewed++; token = 'a2'; }
        return reply({ access_token: token, refresh_token: 'r', expires_in: 3600 });
      }
      return (init.headers as Record<string, string>).Authorization === `Bearer ${token}` && now < 1.8e12 + (token === 'a1' ? 3600e3 : 1e9) ? reply({ ok: true }) : reply({ message: 'JWT expired' }, 401);
    });
    const api = new Api({ url: 'https://x', key: 'k' }, new MemoryStorage(), () => now);
    await api.signIn('hong', 'password1');
    now += 2 * 3600e3;
    // 창을 닫는 순간의 요청은 표를 바꿀 틈이 없다. 끝난 로그인이 아니라 보내지 못한 것으로 본다.
    await expect(api.play({ op: 'report' }, true)).rejects.toMatchObject({ code: 'network' });
    expect([api.signedIn, renewed]).toEqual([true, 0]);
    expect(await api.play({ op: 'report' })).toEqual({ ok: true });
    expect(renewed).toBe(1);
  });
});

describe('이용 한도에 닿은 서버(402)', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('로그인, 가입, 목록 어디에서 막혀도 로그인을 지우지 않고 한도 때문이라고 구분한다', async () => {
    let blocked = false;
    vi.stubGlobal('fetch', async () => blocked ? new Response('<html>402</html>', { status: 402 }) : new Response(JSON.stringify({ access_token: 'a', refresh_token: 'r', expires_in: 1 })));
    const api = new Api({ url: 'https://x', key: 'k' }, new MemoryStorage());
    await api.signIn('hong', 'password1');
    blocked = true;
    const limited = { code: 'network', limited: true };
    // 표가 끝났으므로 이 요청은 표를 바꾸려다 막힌다.
    await expect(api.select('profiles')).rejects.toMatchObject(limited);
    await expect(api.signIn('hong', 'password1')).rejects.toMatchObject(limited);
    await expect(api.signUp('hong', 'password1')).rejects.toMatchObject(limited);
    expect(api.signedIn).toBe(true);
  });
});

describe('플레이와 서버의 기록', () => {
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });
  type Mode = 'ok' | 'down' | 'lost_answer' | 'limited' | 'gone';
  async function setup(state: Raw = starterState('홍길동', 'archer')) {
    vi.useFakeTimers({ now: 1.8e12 });
    const db = new MemoryDb(state, () => Date.now());
    const sent: { at: number; session: string; batches: { n: number; events: unknown[] }[] }[] = [];
    const reports = memoryStore();
    /** 끊긴 동안 보내려고 한 때 */
    const tries: number[] = [];
    let mode: Mode = 'ok';
    /** 보고를 이만큼 더 처리하면 then으로 바뀐다 */
    let change: { left: number; then: Mode } | null = null;
    const who = { id: 'hong' };
    const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
    vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
      if (url.includes('/token')) return reply({ access_token: 'a', refresh_token: 'r', expires_in: 360000 });
      if (url.includes('/profiles')) return reply([{ login_id: who.id, role: 'player', suspended: false }]);
      if (url.includes('/characters')) return reply([{ id: ID, state, rev: 1, saved_at: '2026-12-26T00:00:00Z' }]);
      if (!url.includes('/functions/v1/play?')) return reply({}, 404);
      if (mode === 'down') { tries.push(Date.now()); throw new TypeError('offline'); }
      if (mode === 'limited') { tries.push(Date.now()); return new Response('quota exceeded', { status: 402 }); }
      if (mode === 'gone') { tries.push(Date.now()); return reply({ code: 'NOT_FOUND', message: 'Requested function was not found' }, 404); }
      const body = JSON.parse(init.body as string);
      if (body.op === 'report') sent.push({ ...body, at: Date.now() });
      const answer = await db.handle(body).catch(() => null);
      if (!answer) return reply({ error: 'server' }, 500);
      const lost = mode === 'lost_answer';
      if (body.op === 'report' && change && --change.left === 0) [mode, change] = [change.then, null];
      if (lost) throw new TypeError('offline');
      return reply(answer);
    });
    const api = new Api({ url: 'https://x', key: 'k' }, new MemoryStorage());
    await api.signIn('hong', 'password1');
    const device = async () => {
      const game = await OnlineGame.start(api, new MemoryStorage(), undefined, reports);
      const opening = game.open(ID);
      opening.catch(() => undefined);
      // 되살리다 끊기면 몇 초에 걸쳐 다시 해 본다.
      await vi.advanceTimersByTimeAsync(20_000);
      await opening;
      const world = new World(createZoneMap('forest'), seeded(3), game.serverNow, { classId: state.classId as ClassId });
      const save = new SaveGame(world, game.roster, ID);
      expect(save.load()).toBe('loaded');
      game.attach(world);
      save.save();
      const seen = { refused: 0, connection: [] as string[], lost: '' };
      game.onRefused = () => seen.refused++;
      game.onConnection = (c) => seen.connection.push(c);
      game.onLost = (why) => (seen.lost = why);
      /** 화면이 도는 것처럼 1초씩 나아간다 */
      const run = async (sec: number, each: () => void = () => undefined) => {
        for (let t = 0; t < sec; t++) {
          if (!game.paused) for (let i = 0; i < 30; i++) world.update(1 / 30, { move: { x: 0, y: 0 }, attack: false, skill: false });
          if (!world.player.alive) { world.revivePlayer(); world.toggleAutoHunt(); }
          world.drainEvents();
          each();
          if (t % 5 === 0) save.save();
          await vi.advanceTimersByTimeAsync(1000);
        }
      };
      const same = () => {
        const { level, exp, gold, skills } = db.state as { level: number; exp: number; gold: number; skills: Record<string, { mastery: number }> };
        const p = world.player;
        expect([level, exp, gold, db.state.inventory, db.state.equipped]).toEqual([p.level, p.exp, p.gold, p.inventory.items, p.inventory.equipped]);
        for (const [id, s] of Object.entries(skills)) expect(s.mastery).toBe(p.skills.states[id as 'volley'].mastery);
      };
      return { game, world, seen, run, same, save };
    };
    return { db, sent, tries, reports, who, device, set: (m: Mode) => (mode = m), after: (left: number, then: Mode) => (change = { left, then }) };
  }

  it('사냥한 것을 모아 보내고, 나갈 때 서버와 기기의 기록이 같다', async () => {
    const { db, sent, device } = await setup();
    const { game, world, run, same, seen } = await device();
    world.toggleAutoHunt();
    await run(120);
    expect(await game.roster.flush()).toBe(true);
    same();
    expect(world.player.level).toBeGreaterThan(3);
    expect([db.rejects, seen.refused, seen.lost]).toEqual([[], 0, '']);
    // 1분마다 하나꼴이다. 준보스와 표가 모자랄 때는 더 보낸다.
    expect(sent.length).toBeLessThan(8);
    expect(sent.every((b) => !JSON.stringify(b).includes('level'))).toBe(true);
  }, 30000);

  it('끊긴 동안의 일도 다시 이어지면 한 번씩만 처리된다', async () => {
    const { db, device, set } = await setup();
    const { game, world, run, same, seen } = await device();
    world.toggleAutoHunt();
    await run(30);
    set('down');
    await run(60);
    set('ok');
    await run(10);
    set('lost_answer');
    await run(45);
    set('ok');
    await run(30);
    expect(await game.roster.flush()).toBe(true);
    same();
    expect([db.rejects, seen.refused]).toEqual([[], 0]);
    expect(seen.connection).toContain('waiting');
    expect(seen.connection.at(-1)).toBe('ok');
    expect(new Set(db.log.map((l) => l.seq)).size).toBe(db.log.length);
  }, 30000);

  it('오래 끊기면 사냥을 멈추고, 이어지면 잃는 것 없이 계속한다', async () => {
    const { db, device, set } = await setup();
    const { game, world, run, same, seen } = await device();
    world.toggleAutoHunt();
    await run(20);
    set('down');
    await run(400);
    expect(game.paused).toBe(true);
    expect(await game.roster.flush()).toBe(false);
    set('ok');
    await run(30);
    expect(game.paused).toBe(false);
    expect(await game.roster.flush()).toBe(true);
    same();
    expect([db.rejects, seen.refused]).toEqual([[], 0]);
  }, 30000);

  // 오래 끊겼으면 다시 보낼 때까지 1분이 걸릴 수 있다.
  describe('한 번에 보낼 수 있는 것보다 많이 밀렸을 때', () => {
    /** 끊긴 채로 한 마리씩 count번 잡아 묶음을 그만큼 쌓는다. 줍는 일이 끼면 수가 달라지므로 줍지 않는다 */
    async function piled(count: number) {
      const t = await setup();
      const d = await t.device();
      await d.run(30);
      t.set('down');
      for (let i = 0; i < count; i++) {
        d.world.ledger!.kill('rabbit', d.world.player.pos);
        d.world.progress.forest.kills++;
        d.game.roster.hurry?.();
        await vi.advanceTimersByTimeAsync(700);
      }
      t.sent.length = 0;
      return { ...t, ...d };
    }
    const killed = (db: MemoryDb) => (db.state.progress as { forest: { kills: number } }).forest.kills;
    const gone = (sent: { batches: { n: number }[] }[]) => sent.flatMap((r) => r.batches.map((b) => b.n));

    it.each([[50, 1], [51, 2], [100, 2], [150, 3]])('묶음 %i개는 요청 %i번으로 나뉘어 한 번씩만 처리된다', async (count, calls) => {
      const { db, sent, set, game, run, same, seen } = await piled(count);
      set('ok');
      await run(70);
      expect(sent.slice(0, calls).map((r) => r.batches.length)).toEqual(Array.from({ length: calls }, (_, i) => Math.min(50, count - 50 * i)));
      expect(killed(db)).toBe(count);
      expect(await game.roster.flush()).toBe(true);
      expect([killed(db), db.rejects, seen.refused, seen.lost]).toEqual([count, [], 0, '']);
      // 성공한 묶음은 다시 보내지 않는다.
      expect(new Set(gone(sent)).size).toBe(gone(sent).length);
      same();
    }, 30000);

    it('나누어 보내는 중이라는 표시를 모르는 옛 서버 함수와도 잃거나 겹치지 않는다', async () => {
      const { db, set, game, run, same, seen } = await piled(150);
      const { handle } = db;
      db.handle = (body) => { delete (body as { more?: boolean }).more; return handle.call(db, body); };
      set('ok');
      await run(70);
      expect(await game.roster.flush()).toBe(true);
      expect([killed(db), db.rejects.filter(([why]) => why !== 'differs'), seen.refused, seen.lost]).toEqual([150, [], 0, '']);
      same();
    }, 30000);

    it('나누어 보내다 다시 끊겨도 처리된 것은 다시 보내지 않고 나머지를 이어 보낸다', async () => {
      const { db, sent, set, game, run, same, seen, after } = await piled(150);
      set('ok');
      after(1, 'down');
      await run(20);
      expect([killed(db), game.paused || seen.lost]).toEqual([50, game.paused || '']);
      expect(sent.length).toBe(1);
      set('ok');
      await run(70);
      expect(await game.roster.flush()).toBe(true);
      expect([killed(db), db.rejects, seen.refused, seen.lost]).toEqual([150, [], 0, '']);
      expect(new Set(gone(sent)).size).toBe(gone(sent).length);
      same();
    }, 30000);

    it('처리한 답을 잃어 같은 묶음을 다시 보내도 두 번 주지 않는다', async () => {
      const { db, sent, set, game, run, same, seen, after } = await piled(100);
      set('lost_answer');
      after(1, 'down');
      await run(70);
      expect(killed(db)).toBe(50);
      set('ok');
      await run(70);
      expect(await game.roster.flush()).toBe(true);
      expect(gone(sent).filter((n) => n === sent[0].batches[0].n).length).toBe(2);
      expect([killed(db), db.rejects, seen.refused, seen.lost]).toEqual([100, [], 0, '']);
      same();
    }, 30000);

    it('일부만 처리된 뒤 다시 들어오면 나머지까지 한 번씩만 처리된다', async () => {
      const { db, set, run, after, device } = await piled(120);
      set('ok');
      after(1, 'down');
      await run(70);
      set('ok');
      expect(killed(db)).toBe(50);
      const next = await device();
      expect(killed(db)).toBe(120);
      expect(await next.game.roster.flush()).toBe(true);
      expect([killed(db), db.rejects]).toEqual([120, []]);
      next.same();
    }, 30000);

    it('밀린 것을 보내는 동안 산 것과 화면을 떠나는 순간의 보고가 겹쳐도 어긋나지 않는다', async () => {
      const { db, set, game, world, run, same, seen } = await piled(130);
      set('ok');
      game.roster.hurry?.();
      world.toggleAutoHunt();
      game.roster.hurry?.();
      await run(30);
      expect(await game.roster.flush()).toBe(true);
      expect([killed(db) >= 130, db.rejects, seen.refused, seen.lost]).toEqual([true, [], 0, '']);
      expect(new Set(db.log.map((l) => l.seq)).size).toBe(db.log.length);
      same();
    }, 30000);
  });

  it.each([['archer', 1], ['swordsman', 1], ['archer', 990], ['swordsman', 990]] as const)('%s %i레벨: 10초마다 다시 들어와도 정상 사냥은 거절되지 않는다', async (cls, level) => {
    const { db, device } = await setup(level === 1 ? starterState('홍길동', cls) : { ...starterState('홍길동', cls), ...strong(cls, level, 'forest') });
    for (let i = 0; i < 12; i++) {
      const { game, world, run, seen, same } = await device();
      world.toggleAutoHunt();
      await run(10);
      expect(await game.roster.flush()).toBe(true);
      same();
      expect([db.rejects, seen.refused, seen.lost]).toEqual([[], 0, '']);
    }
  }, 60000);

  describe('갑자기 끝난 뒤', () => {
    const killed = (db: MemoryDb) => Object.values(db.state.progress as Record<string, { kills: number }>).reduce((n, z) => n + z.kills, 0);
    const total = (world: World) => Object.values(world.progress).reduce((n, z) => n + z.kills, 0);
    /** 저장하지도 보내지도 못하고 사라진다. 기기에 적는 간격(0.2초)만 지나게 한다 */
    const crash = async (d: { game: OnlineGame }) => {
      await vi.advanceTimersByTimeAsync(400);
      (d.game as unknown as { link: { stop(): void } }).link.stop();
    };

    it.each([['archer', 1], ['swordsman', 300], ['archer', 990]] as const)('%s %i레벨: 보내지 못한 사냥이 다음에 들어올 때 모두 되살아난다', async (cls, level) => {
      const t = await setup(level === 1 ? starterState('홍길동', cls) : { ...starterState('홍길동', cls), ...strong(cls, level, 'forest') });
      const a = await t.device();
      a.world.toggleAutoHunt();
      await a.run(100);
      await crash(a);
      const { player } = a.world;
      const [kills, before] = [total(a.world), killed(t.db)];
      expect(kills).toBeGreaterThan(before);
      const b = await t.device();
      expect(killed(t.db)).toBe(kills);
      expect(b.game.rescued).toMatchObject({ lost: 0, why: '' });
      // 떨어진 채 줍지 못한 것은 들어올 때 챙겨 주므로 더 많을 수는 있어도 적지는 않다.
      expect(b.world.player.level).toBeGreaterThanOrEqual(player.level);
      expect(b.world.player.gold).toBeGreaterThanOrEqual(player.gold);
      for (const i of player.inventory.items) expect(b.world.player.inventory.countOf(i.itemId)).toBeGreaterThanOrEqual(player.inventory.countOf(i.itemId));
      expect(t.db.rejects).toEqual([]);
      expect(new Set(t.db.log.map((l) => l.seq)).size).toBeGreaterThan(0);
      await vi.advanceTimersByTimeAsync(400);
      expect(t.reports.rows.size).toBe(0);
      b.same();
    }, 30000);

    it.each([30, 60, 120, 300])('%i초 끊긴 채 끝나도 끊긴 동안의 사냥까지 되살아난다', async (sec) => {
      const t = await setup();
      const a = await t.device();
      a.world.toggleAutoHunt();
      await a.run(50);
      t.set('down');
      await a.run(sec);
      await crash(a);
      const kills = total(a.world);
      // 이어지지 않은 채로는 들어가지 않고 기록을 남겨 둔다.
      await expect(t.device()).rejects.toMatchObject({ code: 'network' });
      expect(t.reports.rows.size).toBeGreaterThan(0);
      t.set('ok');
      await vi.advanceTimersByTimeAsync(3600_000);
      await t.device();
      expect(killed(t.db)).toBe(kills);
      expect(t.db.rejects).toEqual([]);
    }, 30000);

    it.each([['limited', true], ['gone', false]] as const)('게임 함수만 막혀 있어도(%s) 기록을 버리지 않고, 풀리면 모두 되살아난다', async (mode, limited) => {
      const t = await setup();
      const a = await t.device();
      a.world.toggleAutoHunt();
      await a.run(50);
      await crash(a);
      const kills = total(a.world);
      expect(kills).toBeGreaterThan(killed(t.db));
      t.set(mode);
      for (let i = 0; i < 3; i++) {
        const before = t.tries.length;
        await expect(t.device()).rejects.toMatchObject({ code: 'network', limited });
        // 한도에 닿은 서버는 거듭 부르지 않는다.
        if (limited) expect(t.tries.length - before).toBe(1);
        await vi.advanceTimersByTimeAsync(400);
        expect([...t.reports.rows.values()].every((r) => r.status !== 'refused')).toBe(true);
      }
      t.set('ok');
      const b = await t.device();
      expect(b.game.rescued).toMatchObject({ kills, lost: 0 });
      expect([killed(t.db), t.db.rejects]).toEqual([kills, []]);
    }, 30000);

    it('사냥하다 한도에 닿으면 끝내지 않고 뜸하게 다시 물으며, 풀리면 하던 것까지 모두 저장된다', async () => {
      const t = await setup();
      const { game, world, run, same, seen } = await t.device();
      const told: [string, boolean][] = [];
      game.onConnection = (state, limited = false) => void told.push([state, limited]);
      world.toggleAutoHunt();
      await run(70);
      t.set('limited');
      await run(400);
      expect([seen.lost, seen.refused]).toEqual(['', 0]);
      expect(told).toContainEqual(['waiting', true]);
      expect(told).toContainEqual(['paused', true]);
      expect(t.tries.length).toBeGreaterThan(2);
      expect(t.tries.length).toBeLessThanOrEqual(8);
      t.set('ok');
      await run(70);
      expect(await game.roster.flush()).toBe(true);
      same();
      expect(told.at(-1)).toEqual(['ok', false]);
      expect(t.db.rejects).toEqual([]);
    }, 30000);

    it('서버가 처리했는데 답을 잃은 채 끝나면 다시 보내도 한 번만 센다', async () => {
      const t = await setup();
      const a = await t.device();
      a.world.toggleAutoHunt();
      await a.run(55);
      t.set('lost_answer');
      await a.run(20);
      await crash(a);
      const kills = total(a.world);
      expect(killed(t.db)).toBeGreaterThan(0);
      t.set('ok');
      await t.device();
      expect(killed(t.db)).toBe(kills);
      const once = structuredClone(t.db.state);
      const c = await t.device();
      expect(t.db.state.gold).toBe(once.gold);
      expect([killed(t.db), t.db.rejects]).toEqual([kills, []]);
      expect(c.game.rescued).toBeNull();
    }, 30000);

    it.each([2, 5])('같은 보고를 %i번 보내도 보상은 한 번이다', async (times) => {
      const t = await setup();
      const a = await t.device();
      a.world.toggleAutoHunt();
      await a.run(65);
      await a.game.roster.flush();
      const last = t.sent.at(-1)!;
      const [state, seq] = [structuredClone(t.db.state), t.db.seq];
      for (let i = 1; i < times; i++) await t.db.handle(last);
      expect([t.db.state, t.db.seq, t.db.rejects]).toEqual([state, seq, []]);
    }, 30000);

    it('다른 기기가 먼저 들어갔으면 반영하지 못했다고 알리고 기록은 지우지 않는다', async () => {
      const t = await setup();
      const a = await t.device();
      a.world.toggleAutoHunt();
      await a.run(100);
      await crash(a);
      const before = killed(t.db);
      await t.db.handle({ op: 'enter', v: 16, character: ID });
      const b = await t.device();
      expect(killed(t.db)).toBe(before);
      expect(b.game.rescued).toMatchObject({ kills: 0, why: 'taken_over' });
      expect(b.game.rescued!.lost).toBeGreaterThan(0);
      await vi.advanceTimersByTimeAsync(400);
      expect([...t.reports.rows.values()].every((r) => r.status === 'refused' && r.why === 'taken_over')).toBe(true);
      expect(t.reports.rows.size).toBeGreaterThan(0);
      // 한 번 받지 않은 것을 되풀이해 보내지 않는다.
      const { length } = t.sent;
      const c = await t.device();
      expect([t.sent.length, c.game.rescued]).toEqual([length, null]);
      // 두 주가 지나면 치운다.
      await vi.advanceTimersByTimeAsync(15 * 86_400_000);
      await t.device();
      await vi.advanceTimersByTimeAsync(400);
      expect(t.reports.rows.size).toBe(0);
    }, 30000);

    it('플레이하다 다른 기기에 넘어가면 못 보낸 것을 까닭과 함께 남긴다', async () => {
      const t = await setup();
      const a = await t.device();
      a.world.toggleAutoHunt();
      await a.run(20);
      await t.db.handle({ op: 'enter', v: 16, character: ID });
      await a.run(70);
      expect(a.seen.lost).toBe('taken_over');
      expect([...t.reports.rows.values()].map((r) => [r.status, r.why])).toContainEqual(['refused', 'taken_over']);
      expect([...t.reports.rows.values()].every((r) => r.status === 'refused')).toBe(true);
    }, 30000);

    it('다른 계정과 다른 캐릭터의 기록은 보내지도 지우지도 않는다', async () => {
      const t = await setup();
      const a = await t.device();
      a.world.toggleAutoHunt();
      await a.run(30);
      await crash(a);
      const mine = [...t.reports.rows.values()];
      const other = mine.map((r) => ({ ...r, id: `x${r.id}`, character: '22222222-2222-2222-2222-222222222222' }));
      await t.reports.write(other, []);
      t.who.id = 'kim';
      const { length } = t.sent;
      await expect(t.device()).resolves.toBeTruthy();
      expect(t.sent.slice(length).every((r) => !mine.some((m) => m.session === r.session))).toBe(true);
      await vi.advanceTimersByTimeAsync(400);
      for (const r of [...mine, ...other]) expect(t.reports.rows.get(r.id)?.status).toBe(r.status);
    }, 30000);

    it('서버가 그 기록만 처리하지 못하면 다섯 번째에는 접어 두고 들어간다', async () => {
      const t = await setup();
      const a = await t.device();
      a.world.toggleAutoHunt();
      await a.run(30);
      await crash(a);
      const { handle } = t.db;
      t.db.handle = async (body) => { if ((body as { op: string }).op === 'report') throw new Error('처리하지 못함'); return handle.call(t.db, body); };
      for (let i = 0; i < 4; i++) {
        await expect(t.device()).rejects.toMatchObject({ code: 'network' });
        await vi.advanceTimersByTimeAsync(400);
        expect([...t.reports.rows.values()].every((r) => r.status !== 'refused')).toBe(true);
      }
      const b = await t.device();
      expect(b.game.rescued).toMatchObject({ kills: 0, why: 'broken' });
      await vi.advanceTimersByTimeAsync(400);
      expect([...t.reports.rows.values()].every((r) => r.why === 'broken')).toBe(true);
    }, 30000);

    it('이 기기에 적을 수 없어도 게임과 저장은 그대로 된다', async () => {
      const t = await setup();
      t.reports.broken = true;
      const { game, world, run, same, seen } = await t.device();
      world.toggleAutoHunt();
      await run(100);
      expect(await game.roster.flush()).toBe(true);
      same();
      expect([t.db.rejects, seen.refused, seen.lost, t.reports.rows.size]).toEqual([[], 0, '', 0]);
    }, 30000);

    it('정상 사냥 중에는 답을 받은 것을 지워 쌓이지 않고, 갖출 것을 모두 적는다', async () => {
      const t = await setup();
      const { world, run, game } = await t.device();
      world.toggleAutoHunt();
      let most = 0;
      await run(600, () => { most = Math.max(most, t.reports.rows.size); });
      expect(most).toBeLessThanOrEqual(2);
      await run(5);
      expect(t.reports.rows.size).toBe(1);
      const [one] = t.reports.rows.values();
      expect(one.status).toBe('collecting');
      expect(one).toMatchObject({ account: 'hong', character: ID, session: t.db.session, id: `${t.db.session}:${one.n}`, status: 'collecting', tries: 0 });
      expect([one.at > 0, one.events.length > 0]).toEqual([true, true]);
      await game.roster.flush();
      await vi.advanceTimersByTimeAsync(400);
      expect(t.reports.rows.size).toBe(0);
    }, 30000);
  });

  describe('보내는 간격', () => {
    it('모으는 시간과 멈추기까지의 시간을 더해도 서버가 인정하는 시간을 넘지 않는다', () => {
      expect(EVERY).toBe(60_000);
      expect(EVERY + PAUSE_AFTER + 15_000).toBeLessThan(MAX_CREDIT * 1000);
    });

    it('구매와 장비 변경은 60초를 기다리지 않고, 앞의 답이 늦어도 묻히지 않는다', async () => {
      const t = await setup({ ...starterState('홍길동', 'archer'), gold: 100000 });
      const { world, run } = await t.device();
      await run(10);
      const { handle } = t.db;
      // 답이 5초 걸린다.
      t.db.handle = async (body) => { await new Promise((r) => setTimeout(r, 5000)); return handle.call(t.db, body); };
      const potion = world.shop.offers('goods').fixed[0];
      const gold = world.player.gold;
      expect(world.shop.buy(potion, 1)).toBe('ok');
      await run(3);
      expect(world.shop.buy(potion, 1)).toBe('ok');
      await run(12);
      expect(t.db.state.gold).toBe(world.player.gold);
      expect(world.player.gold).toBeLessThan(gold);
    }, 30000);

    it('끊기면 다시 보내는 간격을 5초부터 1분까지 늘리고, 사냥이 급해도 앞당기지 않는다', async () => {
      const t = await setup();
      const { world, run, game } = await t.device();
      world.toggleAutoHunt();
      await run(61);
      t.set('down');
      await run(600);
      const gaps = t.tries.slice(1).map((at, i) => at - t.tries[i]);
      expect(gaps.slice(0, 4).map((g) => Math.round(g / 1000))).toEqual([5, 10, 20, 40]);
      expect(gaps.slice(4).every((g) => g >= 59_000)).toBe(true);
      expect(t.tries.length).toBeLessThan(16);
      // 연결이 돌아왔다는 신호가 오면 기다리지 않는다.
      t.set('ok');
      const { length } = t.sent;
      game.wake();
      await run(3);
      expect(t.sent.length).toBeGreaterThan(length);
      expect(await game.roster.flush()).toBe(true);
      expect(t.db.rejects).toEqual([]);
    }, 30000);

    it('서버가 표를 주지 않아 처치마다 급해져도 보고가 몰리지 않고 잃지도 않는다', async () => {
      const t = await setup(strong('archer', 210, 'field'));
      const { handle } = t.db;
      t.db.handle = async (body) => { const a = await handle.call(t.db, body) as { tickets?: object }; if (a.tickets) a.tickets = {}; return a; };
      const { world, run, same, game } = await t.device();
      if (!world.autoHunt.enabled) world.toggleAutoHunt();
      await run(600);
      // 운영에서 일어난 급증은 10분에 약 500번이었다.
      expect(t.sent.length).toBeLessThanOrEqual(20 + 600 / 15 + 1);
      expect(t.sent.length).toBeGreaterThan(20);
      expect(await game.roster.flush()).toBe(true);
      same();
      expect(t.db.rejects).toEqual([]);
    }, 60000);

    it('화면이 가려질 때와 창을 떠날 때가 잇따라 와도 같은 것을 두 번 보내지 않는다', async () => {
      const t = await setup();
      const { world, run, game } = await t.device();
      world.toggleAutoHunt();
      await run(20);
      const { length } = t.sent;
      game.roster.hurry();
      game.roster.hurry();
      await vi.advanceTimersByTimeAsync(10);
      expect(t.sent.length).toBe(length + 1);
    }, 30000);
  });

  it('기기에서 고친 골드, 레벨, 아이템은 서버의 기록으로 되돌아간다', async () => {
    const { db, device } = await setup();
    const { game, world, run, same } = await device();
    world.player.gold = 1e9;
    world.player.level = 1000;
    world.player.inventory.add('hpPotion', 99);
    expect(world.shop.buy(world.shop.offers('goods').fixed[0], 1)).toBe('ok');
    await run(5);
    expect([db.state.gold, db.state.level, world.player.gold, world.player.level]).toEqual([0, 1, 0, 1]);
    expect(await game.roster.flush()).toBe(true);
    same();
  });

  it('서버가 거절하면 알리고, 그 뒤에 한 일은 살린다', async () => {
    const { device } = await setup({ ...starterState('홍길동', 'archer'), gold: 100 });
    const { game, world, run, same, seen } = await device();
    const potion = world.shop.offers('goods').fixed[0];
    world.player.gold = 1e6;
    world.shop.buy(potion, 50);
    await run(1);
    world.potions.toggle('hp');
    world.player.hp = 1;
    expect(world.potions.drink('hp')).toBe('ok');
    await run(5);
    expect(seen.refused).toBe(1);
    expect(world.player.gold).toBe(100);
    expect(world.player.inventory.countOf('hpPotion')).toBe(2);
    expect(await game.roster.flush()).toBe(true);
    same();
  });

  it('보스의 전리품은 답이 온 뒤 떨어지고, 사냥터를 옮겨 다녀도 기록이 같다', async () => {
    const { db, device } = await setup(strong('swordsman', 700, 'forest'));
    const { game, world, run, same, seen } = await device();
    world.toggleAutoHunt();
    let bosses = 0;
    await run(150, () => { bosses = world.progress.forest.bossKills; });
    expect(bosses).toBeGreaterThan(0);
    for (const to of ['field', 'forest', 'field', 'valley'] as const) {
      world.travel(to);
      if (!world.autoHunt.enabled) world.toggleAutoHunt();
      await run(25);
    }
    expect(await game.roster.flush()).toBe(true);
    same();
    expect([db.rejects, seen.refused]).toEqual([[], 0]);
    expect(db.state.zone).toBe('valley');
  }, 60000);

  it('서버의 기록으로 맞춘 뒤 전에 갔던 사냥터로 돌아가도 전리품 표를 다시 받아 뜸하게 보고한다', async () => {
    const { db, sent, device, set } = await setup(strong('archer', 40, 'forest'));
    const { game, world, run, same, seen } = await device();
    const hunt = async (to: 'forest' | 'field', sec: number) => {
      if (world.zone!.id !== to) world.travel(to);
      if (!world.autoHunt.enabled) world.toggleAutoHunt();
      await run(sec);
    };
    await hunt('forest', 60);
    await hunt('field', 30);
    // 답을 하나 잃으면 서버가 기록 전체를 보내 준다. 이때 다른 사냥터의 표는 버려진다.
    set('lost_answer');
    await run(25);
    set('ok');
    await run(30);
    const before = sent.length;
    await hunt('forest', 120);
    expect(sent.length - before).toBeLessThan(15);
    expect(await game.roster.flush()).toBe(true);
    same();
    expect([db.rejects, seen.refused]).toEqual([[], 0]);
  }, 60000);

  it.each([1, 2, 3, 4])('끊김, 답을 잃음, 이동, 물건 사기가 뒤섞여도 잃거나 두 번 세는 것이 없다 (%i)', async (seed) => {
    const { db, device, set } = await setup({ ...strong(seed % 2 ? 'archer' : 'swordsman', 300, 'forest'), gold: 100000 });
    const { game, world, run, same, seen } = await device();
    const rand = seeded(seed);
    const potion = world.shop.offers('goods').fixed[0];
    for (let i = 0; i < 14; i++) {
      const dice = rand();
      set(dice < 0.2 ? 'down' : dice < 0.45 ? 'lost_answer' : 'ok');
      // 걸어서는 이웃한 사냥터로만 넘어간다.
      if (rand() < 0.4) world.travel(world.zone!.id === 'field' ? (rand() < 0.5 ? 'forest' : 'valley') : 'field');
      if (rand() < 0.3) world.shop.buy(potion, 1 + Math.floor(rand() * 5));
      if (rand() < 0.2) game.roster.hurry();
      if (!world.autoHunt.enabled) world.toggleAutoHunt();
      await run(4 + Math.floor(rand() * 22));
    }
    set('ok');
    await run(10);
    expect(await game.roster.flush()).toBe(true);
    same();
    expect([db.rejects, seen.refused, seen.lost]).toEqual([[], 0, '']);
    // 다시 들어와도 그대로다.
    const { level, gold } = world.player;
    const again = await device();
    again.same();
    expect(again.world.player.level).toBeGreaterThanOrEqual(level);
    expect(again.world.player.gold).toBeGreaterThanOrEqual(gold);
  }, 60000);

  it('보스를 잡자마자 마을로 가도 늦게 온 전리품이 발밑에 떨어져 모두 줍는다', async () => {
    const { db, device } = await setup(strong('swordsman', 700, 'forest'));
    const { game, world, run, same } = await device();
    world.toggleAutoHunt();
    let bosses = 0;
    for (let i = 0; i < 200 && bosses === 0; i++) {
      world.update(1 / 30, { move: { x: 0, y: 0 }, attack: false, skill: false });
      await run(1, () => undefined);
      const boss = world.monsters.find((m) => m.def.rank !== 'normal' && m.alive);
      if (!boss) continue;
      // 답이 오기 전에 떠난다.
      while (boss.alive && world.player.alive) world.update(1 / 30, { move: { x: 0, y: 0 }, attack: false, skill: false });
      bosses = world.progress.forest.bossKills;
    }
    expect(bosses).toBe(1);
    expect(world.goTown()).toBe('ok');
    await run(3);
    expect(world.drops.every((d) => Math.hypot(d.pos.x - world.player.pos.x, d.pos.y - world.player.pos.y) < 6)).toBe(true);
    await run(20);
    expect(world.drops).toEqual([]);
    expect(await game.roster.flush()).toBe(true);
    same();
    expect(db.rejects).toEqual([]);
  }, 60000);

  it('다른 기기로 들어가면 같은 기록이 나오고 앞의 기기는 끝난다', async () => {
    const { device, sent } = await setup();
    const a = await device();
    a.world.toggleAutoHunt();
    await a.run(45);
    await a.game.roster.flush();
    const b = await device();
    b.same();
    // 줍기 전이던 것을 챙겨 주므로 앞의 기기보다 적을 수는 없다.
    const total = (p: { level: number; exp: number }) => p.level * 1e6 + p.exp;
    expect(total(b.world.player)).toBeGreaterThanOrEqual(total(a.world.player));
    await a.run(65);
    expect(a.seen.lost).toBe('taken_over');
    const { length } = sent;
    await a.run(60);
    expect(sent.length).toBe(length);
    b.same();
  }, 30000);

  it('설정만 바꿔도 서버에 남고, 이상한 설정은 버린다', async () => {
    const { db, device } = await setup();
    const { game, world, save } = await device();
    world.autoHunt.config.bossRetreat = !world.autoHunt.config.bossRetreat;
    world.player.skills.states.volley.autoUseEnabled = false;
    save.save();
    expect(await game.roster.flush()).toBe(true);
    expect(db.state).toMatchObject({ auto: { bossRetreat: world.autoHunt.config.bossRetreat }, skills: { volley: { autoUseEnabled: false } } });
    const state = starterState('홍길동', 'archer');
    expect(withSettings(state, { auto: { huntingRadius: 1e9, bossPriority: 'x', level: 5 }, potions: { hp: { on: true, item: 'gold' }, mp: 3 }, autoUse: { volley: 1 }, gold: 5 })).toEqual({ ...state, auto: {}, potions: {}, skills: {} });
    expect(withSettings(state, 'x')).toBe(state);
  });

  describe('지도에서 삯을 내고 바로 떠날 때', () => {
    const fare = fareOf('forest', 'coast');
    const rich = { ...starterState('홍길동', 'archer'), gold: 5000 };
    /** 답이 올 때까지 기기의 시계를 돌린다 */
    const ride = async (game: OnlineGame, to: 'coast' | 'field' = 'coast', price = fareOf('forest', to)) => {
      const asked = game.town!.ride(to, price).then((a) => a.result, (e: { code: string }) => e.code);
      await vi.advanceTimersByTimeAsync(90_000);
      return asked;
    };
    /** 기록에 옮겨 적은 이동과 아직 접속 기억에 있는 이동 */
    const spent = (db: MemoryDb) => [...db.log.flatMap((l) => (l.changes.rides as unknown[] | undefined) ?? []), ...(db.play?.rides ?? [])].length;

    it('사냥하다 떠나도 서버와 기기의 곳과 골드가 같고, 바닥에 남은 것 말고는 잃지 않는다', async () => {
      const { db, device } = await setup(rich);
      const { game, world, run, same, seen } = await device();
      world.toggleAutoHunt();
      await run(40);
      world.packUp();
      const { gold } = world.player;
      expect(await ride(game)).toBe('ok');
      expect([world.zone!.id, db.state.zone, world.player.gold]).toEqual(['coast', 'coast', gold - fare]);
      // 걸어서 넘어갈 때와 같이 자동사냥은 새 사냥터에서 이어지고, 기준점은 도착한 곳이다.
      expect([world.autoHunt.enabled, world.autoHunt.anchor]).toEqual([true, world.player.pos]);
      await run(30);
      expect(await game.roster.flush()).toBe(true);
      same();
      expect([db.rejects, seen.refused, seen.lost, spent(db)]).toEqual([[], 0, '', 1]);
    }, 30000);

    it('끊겨 있으면 떠나지 않고 골드도 그대로이며, 이어지면 다시 떠날 수 있다', async () => {
      const { db, device, set } = await setup(rich);
      const { game, world, run, same, seen } = await device();
      world.toggleAutoHunt();
      await run(20);
      set('down');
      expect(await ride(game)).toBe('network');
      expect([world.zone!.id, db.state.zone, spent(db), seen.lost]).toEqual(['forest', 'forest', 0, '']);
      set('ok');
      await run(90);
      expect(await ride(game)).toBe('ok');
      await run(5);
      expect(await game.roster.flush()).toBe(true);
      same();
      expect([db.state.zone, spent(db), db.rejects]).toEqual(['coast', 1, []]);
    }, 30000);

    it('떠난 뒤 답을 잃어도 같은 번호로 다시 물어 삯을 한 번만 낸다', async () => {
      const { db, device, set } = await setup(rich);
      const { game, world, run, same } = await device();
      await game.roster.flush();
      set('lost_answer');
      const asked = game.town!.ride('coast', fare);
      await vi.advanceTimersByTimeAsync(4000);
      expect(db.state.zone).toBe('coast');
      expect(world.zone!.id).toBe('forest');
      set('ok');
      await vi.advanceTimersByTimeAsync(20_000);
      expect((await asked).result).toBe('ok');
      await run(5);
      await game.roster.flush();
      same();
      expect([world.zone!.id, db.state.gold, spent(db)]).toEqual(['coast', 5000 - fare, 1]);
    }, 30000);

    it('끝내 답을 모르면 접속을 끝내고, 다시 들어오면 서버에 저장된 곳에서 이어 간다', async () => {
      const { db, device, set } = await setup(rich);
      const { game, seen } = await device();
      await game.roster.flush();
      set('lost_answer');
      expect(await ride(game)).toBe('network');
      expect(seen.lost).toBe('unsettled');
      set('ok');
      const again = await device();
      expect([again.world.zone!.id, again.world.player.gold, spent(db)]).toEqual(['coast', 5000 - fare, 1]);
      again.same();
    }, 30000);

    it('두 번 눌러도 한 번만 떠나고, 기기가 골드나 삯을 속여도 서버는 자기 기록으로 정한다', async () => {
      const { db, device } = await setup({ ...rich, gold: fare * 2 });
      const { game, world, seen } = await device();
      const both = Promise.all([game.town!.ride('coast', fare), game.town!.ride('coast', fare)]);
      await vi.advanceTimersByTimeAsync(20_000);
      expect((await both).map((a) => a.result)).toEqual(['ok', 'same']);
      expect([db.state.gold, spent(db)]).toEqual([fare, 1]);
      world.player.gold = 1e9;
      expect(await ride(game, 'field', 0)).toBe('changed');
      expect(await ride(game, 'field', fareOf('coast', 'field'))).toBe(fareOf('coast', 'field') > fare ? 'gold' : 'ok');
      expect(seen.lost).toBe('');
      expect(world.player.gold).toBe(db.state.gold);
    }, 30000);
  });
});
