import SQL from '../../supabase/migrations/20261226000001_accounts.sql?raw';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { signup, type SignupDeps } from '../../supabase/functions/signup/signup';
import * as server from '../../supabase/functions/signup/signup';
import { CLASS_IDS, isPlayable } from '../../src/data/classes';
import { BAG_SIZE } from '../../src/data/items';
import { Api, emailOf } from '../../src/online/api';
import { OnlineGame } from '../../src/online/OnlineGame';
import { MemoryStorage, starterState } from '../../src/systems/roster';
import { SAVE_VERSION } from '../../src/systems/save';


describe('서버와 게임의 약속', () => {
  it('첫 기록, 가방 크기, 저장 구조 버전이 같다', () => {
    const starters = Object.fromEntries([...SQL.matchAll(/^ {2}\('(\w+)', '(.+)'\)[,;]?$/gm)].map(([, id, json]) => [id, JSON.parse(json)]));
    expect(Object.keys(starters)).toEqual(CLASS_IDS.filter(isPlayable));
    for (const id of CLASS_IDS.filter(isPlayable)) {
      const { name: _, ...state } = starterState('이름', id);
      expect(starters[id]).toEqual(state);
    }
    expect(SQL).toContain(`(new_state -> 'inventory') > ${BAG_SIZE}`);
    expect(SQL).toContain(`'version' is distinct from '${SAVE_VERSION}'`);
    expect(emailOf('abcd')).toBe(server.emailOf('abcd'));
  });
});

describe('가입', () => {
  const deps = (over: Partial<SignupDeps> = {}) => ({ check: vi.fn(async () => 'ok'), finish: vi.fn(async () => 'ok'), createUser: vi.fn(async () => 'u1'), deleteUser: vi.fn(async () => undefined), ...over });
  const good = { loginId: 'hong_1', password: 'password1', code: 'ABCD' };
  it('초대 코드가 틀리면 계정을 만들지 않는다', async () => {
    const d = deps({ check: async () => 'invite' });
    expect(await signup(good, d)).toBe('invite');
    expect(d.createUser).not.toHaveBeenCalled();
  });
  it('형식이 틀린 것은 묻지도 않는다', async () => {
    const d = deps();
    expect(await signup(null, d)).toBe('id');
    expect(await signup({ ...good, loginId: 'Hong' }, d)).toBe('id');
    expect(await signup({ ...good, password: 'short' }, d)).toBe('password');
    expect(await signup({ ...good, code: 3 }, d)).toBe('invite');
    expect(d.check).not.toHaveBeenCalled();
  });
  it('코드를 쓰지 못했으면 만든 계정을 거둔다', async () => {
    const lost = deps({ finish: async () => 'invite' });
    expect(await signup(good, lost)).toBe('invite');
    expect(lost.deleteUser).toHaveBeenCalledWith('u1');
    const broken = deps({ finish: async () => { throw new Error('x'); } });
    expect(await signup(good, broken)).toBe('server');
    expect(broken.deleteUser).toHaveBeenCalledWith('u1');
  });
});

describe('서버 저장', () => {
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });
  const state = { ...starterState('홍길동', 'archer') };
  /** fetch를 흉내 낸 서버. saves에 받은 기록이 쌓인다 */
  async function setup() {
    vi.useFakeTimers();
    const saves: { new_rev: number; new_state: { gold: number } }[] = [];
    let mode: 'ok' | 'down' | 'taken_over' | 'lost_answer' = 'ok';
    const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
    vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
      if (url.includes('/token')) return reply({ access_token: 'a', refresh_token: 'r', expires_in: 3600 });
      if (url.includes('/profiles')) return reply([{ login_id: 'hong', role: 'player', suspended: false }]);
      if (url.includes('/characters')) return reply([{ id: 'c1', state, rev: 1, saved_at: '2026-12-26T00:00:00Z' }]);
      if (url.includes('enter_character')) return reply({ session: 's', rev: 1, state, saved_at: '2026-12-26T00:00:00Z' });
      if (mode === 'down') throw new TypeError('offline');
      if (mode === 'taken_over') return reply({ code: 'P0001', message: 'taken_over' }, 400);
      saves.push(JSON.parse(init.body as string));
      if (mode === 'lost_answer') throw new TypeError('offline');
      return reply(2);
    });
    const api = new Api({ url: 'https://x', key: 'k' }, new MemoryStorage());
    await api.signIn('hong', 'password1');
    const game = await OnlineGame.start(api, new MemoryStorage());
    await game.open('c1');
    const write = (gold: number) => game.roster.write('c1', { ...state, gold });
    return { game, saves, write, set: (m: typeof mode) => (mode = m) };
  }
  it('사냥 중의 저장은 모아서 마지막 것만 보낸다', async () => {
    const { saves, write } = await setup();
    write(1);
    write(2);
    await vi.advanceTimersByTimeAsync(4000);
    write(3);
    expect(saves).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(7000);
    expect(saves.map((s) => s.new_state.gold)).toEqual([3]);
  });
  it('끊기면 알리고, 이어지면 최신 기록을 다시 보낸다', async () => {
    const { game, saves, write, set } = await setup();
    const seen: boolean[] = [];
    game.onConnection = (ok) => seen.push(ok);
    set('down');
    write(5);
    expect(await game.roster.flush()).toBe(false);
    write(6);
    set('ok');
    await vi.advanceTimersByTimeAsync(20000);
    expect(saves.at(-1)!.new_state.gold).toBe(6);
    expect(seen).toEqual([false, true]);
    expect(await game.roster.flush()).toBe(true);
  });
  it('저장은 됐는데 답만 잃었으면 더 큰 번호로 다시 보낸다', async () => {
    const { game, saves, write, set } = await setup();
    set('lost_answer');
    write(7);
    expect(await game.roster.flush()).toBe(false);
    set('ok');
    expect(await game.roster.flush()).toBe(true);
    expect(saves.map((s) => s.new_rev)).toEqual([2, 3]);
  });
  it('다른 기기가 들어오면 더 보내지 않고 끝난다', async () => {
    const { game, write, set, saves } = await setup();
    const lost = vi.fn();
    game.onLost = lost;
    set('taken_over');
    write(8);
    expect(await game.roster.flush()).toBe(false);
    expect(lost).toHaveBeenCalledWith('taken_over');
    set('ok');
    write(9);
    await vi.advanceTimersByTimeAsync(60000);
    expect(saves).toHaveLength(0);
  });
});
