import { describe, expect, it } from 'vitest';
import type { AccountHash } from '../../src/data/accounts';
import { ACCOUNTS } from '../../src/data/accounts';
import { createZoneMap } from '../../src/data/gameMap';
import { MONSTERS, type MonsterType } from '../../src/data/monsters';
import { ADMIN_KEY, AdminTools, EXP_RATES } from '../../src/systems/AdminTools';
import { ACCOUNT_KEY, Account, GUEST, LocalAccounts, hashCode, type Role } from '../../src/systems/authority';
import { restore, snapshot, type SaveStorage } from '../../src/systems/save';
import { World } from '../../src/systems/World';
import { Monster } from '../../src/monsters/Monster';

const memory = (init: Record<string, string> = {}): SaveStorage & { data: Record<string, string> } => {
  const data = { ...init };
  return { data, getItem: (k) => data[k] ?? null, setItem: (k, v) => void (data[k] = v) };
};
// 시험용 코드. 실제 코드는 저장소에 없다.
const CODE = { admin: 'TESTA-DMINC-ODE22', developer: 'TESTD-EVELO-PER22' };
const accounts: AccountHash[] = await Promise.all((['admin', 'developer'] as Role[]).map(async (role) => ({ role, salt: `s-${role}`, iterations: 1000, hash: await hashCode(CODE[role], `s-${role}`, 1000) })));
const provider = new LocalAccounts(accounts);

describe('계정 권한', () => {
  it('코드가 맞아야만 권한이 생기고, 관리자와 개발자는 서로의 기능을 쓸 수 없다', async () => {
    const account = new Account(provider, memory());
    expect([account.can('expMultiplier'), account.can('devShop')]).toEqual([false, false]);
    for (const bad of ['', 'admin', 'TESTA-DMINC-ODE23']) expect(await account.signIn(bad)).toBe('wrong');
    expect(account.roles).toEqual([]);
    expect(await account.signIn('testa dminc ode22')).toBe('ok');
    expect([account.can('expMultiplier'), account.can('devShop')]).toEqual([true, false]);
    account.signOut();
    expect(await account.signIn(CODE.developer)).toBe('ok');
    expect([account.can('expMultiplier'), account.can('devShop')]).toEqual([false, true]);
  });

  it('저장소에 권한 이름을 적어 넣어도 권한이 생기지 않고, 맞는 코드만 다시 확인된다', async () => {
    const forged = [{ roles: ['admin', 'developer'], codes: ['admin', 'developer'] }, { codes: { admin: true } }, { codes: accounts.map((a) => a.hash) }, null, 5];
    for (const value of forged) {
      const account = new Account(provider, memory({ [ACCOUNT_KEY]: JSON.stringify(value) }));
      await account.restore();
      expect(account.roles).toEqual([]);
    }
    const storage = memory();
    await new Account(provider, storage).signIn(CODE.admin);
    const again = new Account(provider, storage);
    await again.restore();
    expect(again.roles).toEqual(['admin']);
  });

  it('게임에 들어 있는 계정은 역할마다 하나이고 해시만 있다', () => {
    expect(ACCOUNTS.map((a) => a.role)).toEqual(['admin', 'developer']);
    for (const a of ACCOUNTS) {
      expect(a.hash).toMatch(/^[0-9a-f]{64}$/);
      expect(a.iterations).toBeGreaterThanOrEqual(100000);
    }
  });

  it('진행 기록에는 권한과 배율이 들어 있지 않고, 기록을 고쳐 넣어도 소용이 없다', () => {
    const w = new World(createZoneMap('forest'), Math.random, Date.now, { authority: { can: () => true }, storage: memory() });
    w.admin.setExpRate(100);
    const save = JSON.stringify(snapshot(w));
    expect(save).not.toMatch(/admin|role|expRate|code/i);
    const plain = new World(createZoneMap('forest'));
    restore(plain, { ...JSON.parse(save), admin: true, roles: ['admin'], expRate: 100 });
    expect(plain.admin.expRate).toBe(1);
  });
});

describe('경험치 배율', () => {
  const hunt = (rate: number | null, type: MonsterType) => {
    const w = new World(createZoneMap('forest'), () => 0.5, Date.now, { authority: rate === null ? GUEST : { can: (p) => p === 'expMultiplier' }, storage: memory({ [ADMIN_KEY]: '{"expRate":100}' }) });
    if (rate !== null) expect(w.admin.setExpRate(rate)).toBe(true);
    const { player } = w;
    player.level = 990;
    player.refreshStats();
    const m = new Monster(type, { x: player.pos.x + 1, y: player.pos.y });
    w.monsters = [m];
    m.takeDamage(1e9, { x: 0, y: 0 }, w.map.collision);
    (w as unknown as { onMonsterDeath(m: Monster): void }).onMonsterDeath(m);
    let shown = 0;
    for (let i = 0; i < 60; i++) {
      w.update(1 / 30, { move: { x: 0, y: 0 }, attack: false, skill: false });
      for (const e of w.drainEvents()) if (e.type === 'pickup' && e.kind === 'exp') shown += e.amount;
    }
    return { gained: player.exp, shown };
  };
  const byRank = (rank: string) => (Object.keys(MONSTERS) as MonsterType[]).find((t) => MONSTERS[t].rank === rank)!;

  it.each(['normal', 'midboss', 'boss'])('%s 몬스터의 경험치에 1, 5, 10, 100배가 그대로 곱해진다', (rank) => {
    const type = byRank(rank);
    const base = hunt(1, type).gained;
    expect(base).toBeGreaterThan(0);
    for (const rate of EXP_RATES) expect(hunt(rate, type)).toEqual({ gained: base * rate, shown: base * rate });
    // 권한이 없으면 저장소에 100배가 적혀 있어도 1배다.
    expect(hunt(null, type).gained).toBe(base);
  });

  it('기본은 1배이고, 고른 값은 저장되며, 정해진 값 말고는 고를 수 없다', () => {
    const storage = memory();
    const admin = { can: () => true };
    const tools = new AdminTools(admin, storage);
    expect(tools.expRate).toBe(1);
    for (const bad of [0, 2, -1, 1000, NaN]) expect(tools.setExpRate(bad)).toBe(false);
    expect(tools.setExpRate(10)).toBe(true);
    expect(new AdminTools(admin, storage).expRate).toBe(10);
    expect(new AdminTools(GUEST, storage).expRate).toBe(1);
    expect(new AdminTools(GUEST, storage).setExpRate(5)).toBe(false);
    for (const text of ['{"expRate":7}', 'null', '{', '{"expRate":"100"}']) expect(new AdminTools(admin, memory({ [ADMIN_KEY]: text })).expRate).toBe(1);
  });

  it('바꾼 뒤에 얻는 경험치에만 적용되고 이미 얻은 것은 그대로다', () => {
    const w = new World(createZoneMap('forest'), () => 0.5, Date.now, { authority: { can: () => true }, storage: memory() });
    w.player.exp = 7;
    w.admin.setExpRate(100);
    expect(w.player.exp).toBe(7);
  });
});
