import { describe, expect, it } from 'vitest';
import { Player } from '../../src/characters/Player';
import { MAX_LEVEL, baseExpToNext, expBand, expToNext, monsterExp } from '../../src/data/levels';
import { MONSTERS, levelFactor, type MonsterType } from '../../src/data/monsters';
import { ZONES, expShare, huntExp, tooEasy, zoneAdvice, zoneDef } from '../../src/data/zones';
import { Ledger, SeededTickets, cleanGrowth, growthOf, lootOf, newPlay } from '../../src/online/growth';
import { starterState } from '../../src/systems/roster';
import { restorePlayer, type Raw } from '../../src/systems/save';
import { World } from '../../src/systems/World';
import { createZoneMap } from '../../src/data/gameMap';

/** 배율을 넣기 전(v0.15.8, 지금의 운영)의 필요 경험치. 게임 코드와 따로 적어 둔다 */
const before = (l: number) => Math.round((4 + 1.1 * l ** 1.25) * (9 + 1650 * (l / 1000) ** 1.6));

describe('필요 경험치의 구간별 배율', () => {
  it('구간의 처음과 끝에서 정한 배율이 그대로 곱해진다', () => {
    const times: [number, number, number][] = [[1, 499, 1], [500, 599, 2], [600, 699, 3], [700, 799, 5], [800, 899, 8], [900, 999, 12]];
    for (const [from, to, k] of times) for (let l = from; l <= to; l++) {
      expect(expBand(l)).toBe(k);
      expect(baseExpToNext(l)).toBe(before(l));
      expect(expToNext(l)).toBe(before(l) * k);
    }
    expect(MAX_LEVEL).toBe(1000);
    expect(expToNext(MAX_LEVEL)).toBe(0);
  });

  it('경험치를 한꺼번에 받아 여러 구간을 넘어도 하나씩 받은 것과 같고, 레벨이 내려가지 않는다', () => {
    const [once, step] = [new Player({ x: 0, y: 0 }), new Player({ x: 0, y: 0 })];
    once.level = step.level = 497;
    const total = Array.from({ length: 105 }, (_, i) => expToNext(497 + i)).reduce((a, b) => a + b, 0) + 777;
    once.gainExp(total);
    let last = 497;
    for (let left = total; left > 0; left -= 250_000) {
      step.gainExp(Math.min(left, 250_000));
      expect(step.level).toBeGreaterThanOrEqual(last);
      last = step.level;
    }
    expect([once.level, once.exp]).toEqual([602, 777]);
    expect([step.level, step.exp]).toEqual([602, 777]);
  });
});

describe('사냥터 적합도', () => {
  const normals = (id: Parameters<typeof zoneDef>[0]) => zoneDef(id).monsters.map((m) => m.type);

  it('400레벨은 200레벨대 사냥터의 어느 몬스터에게서도 정확히 절반을 받는다', () => {
    const zone = zoneDef('valley');
    expect(zone.level).toEqual([201, 300]);
    for (const t of [...normals('valley'), zone.midBoss.type, zone.lord.type]) {
      expect(expShare(zone, 400, t)).toBe(0.5);
      expect(huntExp(zone, 400, t)).toBe(Math.round(MONSTERS[t].exp * 0.5));
    }
  });

  it('알맞은 사냥터와 바로 아래 사냥터의 끝자락까지는 모두 받는다', () => {
    for (const z of ZONES) for (const level of z.level) for (const { type } of z.monsters) expect(expShare(z, level, type), `${z.id} ${level}`).toBe(1);
    expect([tooEasy(zoneDef('valley'), 399), tooEasy(zoneDef('valley'), 400)]).toEqual([false, true]);
  });

  it('레벨이 모자란 상위 사냥터에서는 새 페널티가 없고 전투의 어려움도 그대로다', () => {
    for (const z of ZONES) for (const { type } of z.monsters) expect(expShare(z, Math.max(1, z.level[0] - 200), type)).toBe(1);
    expect(levelFactor(100, 250)).toEqual({ dealt: 0.5, taken: 1.4, exp: 1 });
  });

  it('전부터 있던 레벨 차이의 감소와 겹쳐 깎지 않고, 전보다 더 주지도 않는다', () => {
    for (const z of ZONES) for (const { type } of z.monsters) for (let level = 1; level < 1000; level += 7) {
      const old = levelFactor(level, MONSTERS[type].level).exp;
      const now = expShare(z, level, type);
      expect(now).toBeLessThanOrEqual(old);
      expect(now).toBe(tooEasy(z, level) ? Math.min(old, 0.5) : old);
    }
  });

  it('몬스터마다의 경험치 차이는 그대로 남는다', () => {
    for (const z of ZONES) for (const level of [z.level[0], z.level[1], z.level[1] + 100]) {
      const all = z.monsters.map((m) => m.type).sort((a, b) => MONSTERS[a].exp - MONSTERS[b].exp);
      const gains = all.map((t) => huntExp(z, level, t));
      if (level <= 1000) expect(gains, z.id).toEqual([...gains].sort((a, b) => a - b));
      expect(new Set(gains).size).toBeGreaterThan(1);
    }
    expect(MONSTERS.rabbit.exp).toBe(MONSTERS.rabbit.exp | 0);
    for (const t of Object.keys(MONSTERS) as MonsterType[]) if (MONSTERS[t].rank === 'normal') expect(MONSTERS[t].exp).toBeGreaterThan(monsterExp(MONSTERS[t].level) * 0.3);
  });

  it('사냥터를 고르는 창이 절반으로 준다고 알려 준다', () => {
    expect(zoneAdvice(zoneDef('valley'), 400)).toMatchObject({ danger: false, text: expect.stringContaining('50%') });
    expect(zoneAdvice(zoneDef('valley'), 350)!.text).not.toContain('50%');
  });
});

const state = (level: number, exp: number, zone = 'valley'): Raw => cleanGrowth({ ...starterState('시험', 'archer'), level, exp, zone, unlocked: ZONES.map((z) => z.id) });
function server(s: Raw) {
  const play = newPlay('seed');
  play.credit = 180;
  let ledger: Ledger;
  const tickets = new SeededTickets(play, 'archer', () => zoneDef(ledger.zone), () => 0.5);
  ledger = new Ledger(s, play, { now: 1.7e12, before: 1.7e12, rate: 1, tickets, rand: () => 0.5, strict: true });
  return ledger;
}

describe('서버와 기기', () => {
  it('서버의 장부와 혼자 하는 게임이 같은 경험치를 준다', () => {
    for (const [level, zone] of [[400, 'valley'], [250, 'valley'], [150, 'valley'], [850, 'forest'], [999, 'hellgate']] as const) {
      const type = zoneDef(zone).monsters[0].type;
      const ledger = server(state(level, 0, zone));
      expect(ledger.apply(['kill', type, 1, 0])).toBeNull();
      expect(ledger.apply(['pick', 1, 0])).toBeNull();
      const w = new World(createZoneMap(zone), () => 0.5, () => 1.7e12);
      w.startIn(zone);
      w.player.level = level;
      const m = w.monsters.find((x) => x.type === type)!;
      (w as unknown as { onMonsterDeath(m: unknown): void }).onMonsterDeath(m);
      const drop = w.drops.find((d) => d.kind === 'exp')!;
      expect(drop.amount).toBe(huntExp(zoneDef(zone), level, type));
      expect(ledger.changes.exp).toBe(drop.amount);
      expect(ledger.player.exp).toBe(drop.amount);
      expect(lootOf(type, level, zoneDef(zone), { id: 0, gold: 1, items: [], boss: false })[0]).toEqual(['exp', drop.amount]);
    }
  });

  it('같은 처치와 같은 줍기를 다시 보내도 경험치를 두 번 주지 않는다', () => {
    const type = zoneDef('valley').monsters[0].type;
    const ledger = server(state(400, 5));
    expect([ledger.apply(['kill', type, 1, 0]), ledger.apply(['pick', 1, 0])]).toEqual([null, null]);
    const got = ledger.player.exp;
    expect([ledger.apply(['pick', 1, 0]), ledger.apply(['kill', type, 1, 0]), ledger.apply(['kill', type, 1, 1])]).toEqual(['pick', 'repeat', 'repeat']);
    expect(ledger.player.exp).toBe(got);
    expect(got).toBe(5 + huntExp(zoneDef('valley'), 400, type));
  });
});

describe('이미 있던 캐릭터', () => {
  it('어느 레벨에서 어느 만큼 쌓았든 레벨과 경험치의 수가 그대로다', () => {
    for (let level = 1; level <= 1000; level++) for (const part of [0, 0.5, 1]) {
      const exp = level === 1000 ? 0 : Math.max(0, Math.floor(before(level) * part) - (part === 1 ? 1 : 0));
      const p = new Player({ x: 0, y: 0 });
      restorePlayer(p, { ...starterState('시험', 'archer'), level, exp });
      expect([p.level, p.exp]).toEqual([level, exp]);
      if (level < 1000) expect(p.exp).toBeLessThan(expToNext(level));
      // 1만 더 받아도 레벨이 내려가거나 건너뛰지 않는다.
      p.gainExp(1);
      expect([level, level + 1]).toContain(p.level);
    }
  });

  it('스텟, 장비, 가방, 골드, 무공과 숙련도까지 서버의 장부를 거쳐도 달라지지 않는다', () => {
    const p = new Player({ x: 0, y: 0 }, 'swordsman');
    p.level = 777;
    p.exp = before(777) - 1;
    p.gold = 123_456_789;
    p.attributes = { ...p.attributes, str: 500, vit: 300 };
    p.inventory.add('hpPotion', 57);
    p.inventory.add('starIron', 1234);
    p.inventory.add('t6_sword_hero', 1, 7);
    p.skills.learn('flash');
    p.skills.states.flash.mastery = 63.25;
    p.skills.equip('flash', 0);
    const base = server(state(1, 0));
    const saved = cleanGrowth({ ...starterState('시험', 'swordsman'), ...growthOf({ player: p, shop: base.shop, progress: base.progress, previousZone: null, unlocked: new Set(ZONES.map((z) => z.id)) }, 'wraithvale') });
    const kept = structuredClone(saved);
    const after = server(saved).result();
    for (const key of ['level', 'exp', 'gold', 'attributes', 'inventory', 'equipped', 'slots', 'passiveSlots', 'zone', 'unlocked', 'progress']) expect(after[key], key).toEqual(kept[key]);
    expect((after.skills as Record<string, { mastery: number }>).flash.mastery).toBe(63.25);
  });

  it('되돌리면: 새 공식으로 옛 필요량보다 많이 쌓은 사람은 레벨은 지키고, 넘은 경험치만 옛 상한으로 줄어든다', () => {
    // 되돌리는 방법을 정할 때 알아야 할 사실을 적어 둔 시험이다. 옛 규칙은 읽을 때 (필요량 - 1)까지만 받는다.
    const exp = expToNext(950) - 1;
    expect(Math.min(exp, before(950) - 1)).toBe(before(950) - 1);
    expect(exp).toBeGreaterThan(before(950));
  });
});
