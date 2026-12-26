import { describe, expect, it } from 'vitest';
import { MONSTERS } from '../../src/data/monsters';
import { ZONES } from '../../src/data/zones';
import { MAX_CREDIT, TICKETS, type LedgerEvent } from '../../src/online/growth';
import { FakeServer, playOnline, starter, strong } from '../helpers/ledger';

/** 서버가 연 첫 표로 토끼를 잡는다 */
const rabbit = (no: number, ticket = no - 1): LedgerEvent => ['kill', 'rabbit', no, ticket];

describe('경험치 장부', () => {
  it('잡고 주우면 서버가 정한 만큼 오르고 레벨도 서버가 올린다', () => {
    const s = new FakeServer(starter());
    s.now += 20_000;
    const kills = Array.from({ length: 12 }, (_, i) => [rabbit(i + 1), ['pick', i + 1, 0] as LedgerEvent]).flat();
    expect(s.report(kills).rejects).toEqual([]);
    expect(s.last.changes.exp).toBe(12 * Math.round(MONSTERS.rabbit.exp));
    expect(s.state.level).toBeGreaterThan(1);
  });
  it('같은 처치와 같은 전리품은 두 번 세지 않는다', () => {
    const s = new FakeServer(starter());
    s.now += 20_000;
    expect(s.report([rabbit(1), ['pick', 1, 0], ['pick', 1, 0], rabbit(1, 1), rabbit(2, 0)]).rejects.map((r) => r[0])).toEqual(['pick', 'repeat', 'ticket']);
    const { exp } = s.state;
    s.report([['pick', 1, 0]]);
    expect(s.state.exp).toBe(exp);
  });
  it('꾸며 낸 것은 받지 않는다', () => {
    const s = new FakeServer(starter());
    s.now += 20_000;
    const before = JSON.stringify(s.state);
    const bad: unknown[] = [null, 'x', [], ['exp', 999], ['constructor'], ['__proto__'], ['kill'], ['kill', '__proto__', 1, 0], ['kill', 'imugi', 1, -1], ['kill', 'demon', 1, 0], ['kill', 'rabbit', 1.5, 0], ['kill', 'rabbit', 1, TICKETS],
      ['kill', 'fightingCock', 1, -1], ['boss', 'fightingCock'], ['boss', 'rabbit'], ['pick', 1, 0], ['pick', null, null], ['zone', 'nowhere'], ['zone', 'forest']];
    expect(s.report(bad).rejects).toHaveLength(bad.length);
    expect(JSON.stringify(s.state)).toBe(before);
  });
  it('기기가 보낸 시간이 아니라 서버 시계로 잡을 수 있는 만큼만 인정한다', () => {
    const s = new FakeServer(starter());
    const flood = (from: number) => Array.from({ length: TICKETS }, (_, i) => rabbit(from + i, -1));
    const accepted = () => s.last.changes.kills.rabbit ?? 0;
    s.report(flood(1));
    const burst = accepted();
    expect(burst).toBeLessThan(20);
    s.report(flood(1000));
    expect(accepted()).toBe(0);
    s.now += 3600_000;
    s.report(Array.from({ length: 2000 }, (_, i) => rabbit(5000 + i, -1)));
    expect(accepted()).toBeLessThanOrEqual(MAX_CREDIT / 0.6);
  });
  it('보스는 조건을 채워 나타난 것만, 한 번만 잡을 수 있다', () => {
    const s = new FakeServer(strong('archer', 60, 'forest'));
    const { midBoss } = ZONES[0];
    let no = 0;
    const hunt = (n: number) => { s.now += n * 2000; return s.report(Array.from({ length: n }, () => ['kill', 'rabbit', ++no, s.play.used.rabbit?.[0] === undefined ? no - 1 : s.play.used.rabbit[0] + ((no - 1) % n)])); };
    // 표 가운데 준보스가 나타날 차례인 것에서 멈춘다.
    const lucky = () => s.play.boss.due;
    for (let i = 0; i < 2000 && !(lucky() && s.play.boss.kills >= midBoss.minKills); i++) hunt(1);
    expect(lucky()).toBe(true);
    s.now += 60_000;
    expect(s.report([['boss', midBoss.type], ['kill', midBoss.type, ++no, -1], ['kill', midBoss.type, ++no, -1]]).rejects.map((r) => r[0])).toEqual(['boss']);
    expect(s.state.progress).toMatchObject({ forest: { bossKills: 1, towardLord: 1 } });
    // 대기 시간이 지나기 전에는 조건을 채워도 나타나지 않는다.
    s.play.boss.due = true;
    s.play.boss.kills = 99;
    s.now += 30_000;
    expect(s.report([['boss', midBoss.type]]).rejects[0][0]).toBe('soon');
  });
});

describe('실제 사냥과 서버의 장부', () => {
  const cases = [['archer', 1], ['swordsman', 1], ['archer', 300], ['swordsman', 700], ['archer', 990], ['swordsman', 990]] as const;
  it.each(cases)('%s %i레벨: 정상 사냥은 하나도 거절되지 않고 기록이 같다', (cls, level) => {
    const g = playOnline(level === 1 ? starter(cls) : strong(cls, level), level);
    g.world.toggleAutoHunt();
    g.run(300);
    expect(g.server.rejects).toEqual([]);
    expect(g.server.state).toMatchObject({ level: g.world.player.level, exp: g.world.player.exp, progress: g.world.progress });
    expect(g.server.play.no).toBeGreaterThan(30);
  }, 60_000);
  it('강한 캐릭터가 약한 사냥터를 휩쓸어도 거절되지 않는다', () => {
    for (const cls of ['archer', 'swordsman'] as const) {
      const g = playOnline(strong(cls, 990, 'forest'), 3);
      g.world.toggleAutoHunt();
      let low = Infinity;
      g.run(300, 10, () => (low = Math.min(low, g.server.play.credit)));
      expect(g.server.rejects).toEqual([]);
      expect(low).toBeGreaterThan(5);
    }
  }, 60_000);
});
