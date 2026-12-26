import { describe, expect, it } from 'vitest';
import { Player } from '../../src/characters/Player';
import { MIN_HURT_SHARE } from '../../src/combat/damage';
import { ATTRIBUTE_KEYS, SOFT_CAP, SPECIALTY, attributeBonus, earnedPoints, effectivePoints, noAttributes, recommend, spentPoints, validAttributes, type Attributes } from '../../src/data/attributes';
import { classDef, type ClassId } from '../../src/data/classes';
import { createZoneMap } from '../../src/data/gameMap';
import { EQUIP_SLOTS, ITEMS, RESET_ITEM, itemDef } from '../../src/data/items';
import { MAX_LEVEL, expToNext, fromOldLevel, monsterExp, toOldLevel } from '../../src/data/levels';
import { MONSTERS, type MonsterType } from '../../src/data/monsters';
import { SKILLS } from '../../src/data/skills';
import { ATTRIBUTE_LIMIT } from '../../src/data/stats';
import { ZONES } from '../../src/data/zones';
import { investAttributes, resetAttributes } from '../../src/systems/actions';
import { MemoryStorage, Roster, SaveGame, backupKey, charKey, originalKey } from '../../src/systems/roster';
import { SAVE_VERSION, convertLevel, restore, snapshot } from '../../src/systems/save';
import { World } from '../../src/systems/World';
import V08 from '../fixtures/save-0.8.0.json';
import { seeded } from '../helpers/archerTrace';

type Json = Record<string, any>;
/** v0.8.0의 코드가 실제로 저장한 궁수와 검객 */
const OLD = V08 as Record<string, string>;
const v080 = () => new MemoryStorage({ ...OLD });
const [ARCHER, SWORD] = ['legacy', 'cloyw55cw'];
const old = (id: string): Json => JSON.parse(OLD[charKey(id)]);
const now = (s: MemoryStorage, id: string): Json => JSON.parse(s.getItem(charKey(id))!);
const oldExp = (level: number) => Math.round(40 * 1.35 ** (Math.min(level, 12) - 1) * 1.13 ** Math.max(0, level - 12));
const KEPT = ['name', 'classId', 'gold', 'inventory', 'equipped', 'skills', 'slots', 'passiveSlots', 'zone', 'previousZone', 'unlocked', 'progress', 'auto', 'potions', 'shop', 'savedAt'];

describe('레벨과 경험치', () => {
  it('1부터 1,000까지 필요 경험치가 정수로 계속 늘고, 모두 더해도 안전한 정수 안이다', () => {
    let total = 0;
    for (let l = 1; l < MAX_LEVEL; l++) {
      expect(Number.isSafeInteger(expToNext(l))).toBe(true);
      if (l > 1) expect(expToNext(l), `${l}`).toBeGreaterThan(expToNext(l - 1));
      total += expToNext(l);
    }
    // 가장 높은 시험 배율(이벤트 5배 x 100배 x 100배)을 곱해도 넉넉하다.
    expect(Number.isSafeInteger(total * 5 * 100 * 100)).toBe(true);
    expect(expToNext(MAX_LEVEL)).toBe(0);
  });

  it('한 레벨씩 올려도, 한꺼번에 받아도 같은 곳에 이르고 1,000에서 멈춘다', () => {
    const [step, once] = [new Player({ x: 0, y: 0 }), new Player({ x: 0, y: 0 })];
    let total = 0;
    for (let l = 1; l < MAX_LEVEL; l++) {
      expect(step.gainExp(expToNext(l) - 1)).toBe(0);
      expect(step.gainExp(1)).toBe(1);
      expect([step.level, step.exp, step.pointsLeft]).toEqual([l + 1, 0, 3 * l]);
      total += expToNext(l);
    }
    expect(once.gainExp(total)).toBe(999);
    expect([once.level, once.exp, once.pointsLeft]).toEqual([1000, 0, 2997]);
    expect(once.gainExp(1e12)).toBe(0);
    expect([once.level, once.exp]).toEqual([1000, 0]);
  });

  it('소수가 나오는 배율에서도 들어온 경험치는 정수다', () => {
    const w = new World(createZoneMap('forest'), seeded(1), () => 1.7e12, { expEvents: [{ name: '시험', rate: 3 }] });
    (w as unknown as { collect(d: unknown): void }).collect({ kind: 'exp', amount: 7.4, itemId: '', source: null });
    expect(w.player.exp).toBe(22);
  });

  it('사냥터는 100레벨씩이고, 일반 몬스터와 장비, 무공의 레벨이 그 안에 맞는다', () => {
    ZONES.forEach((z, i) => {
      expect(z.level).toEqual([i * 100 + 1, i * 100 + 100]);
      for (const m of [...z.monsters.map((x) => x.type), z.midBoss.type, z.lord.type]) expect(MONSTERS[m].level, m).toBeLessThanOrEqual(MAX_LEVEL);
    });
    for (const i of ITEMS.values()) if (i.type === 'equipment') expect(i.level).toSatisfy((l: number) => l >= 1 && l <= MAX_LEVEL && l % 10 === 1);
    // 오래 갈고닦는 무형검만 100레벨부터다.
    for (const s of Object.values(SKILLS)) if (s.skillId !== 'muhyeong') expect(s.unlockCondition.level % 10, s.skillId).toBe(1);
    expect(SKILLS.muhyeong.unlockCondition.level).toBe(100);
    for (const t of Object.keys(MONSTERS) as MonsterType[]) if (MONSTERS[t].rank === 'normal') expect(MONSTERS[t].exp).toBeGreaterThan(monsterExp(MONSTERS[t].level) * 0.3);
  });
});

describe('레벨 변환 공식', () => {
  it('옛 67레벨 13.7%는 662레벨이 되고 1,983포인트를 받는다', () => {
    const { level, exp } = convertLevel(67, 123456);
    expect(level).toBe(662);
    expect(earnedPoints(level)).toBe(1983);
    expect(exp / expToNext(level)).toBeCloseTo((123456 / oldExp(67)) * 10 - 1, 3);
  });

  it('1~100의 모든 레벨과 진행률에서 순서와 진행도를 지키고, 능력치가 줄지 않는다', () => {
    let last = -1;
    for (let l = 1; l <= 100; l++) {
      for (const p of [0, 0.049, 0.1, 0.5, 0.95, 0.9999]) {
        const exp = Math.floor(oldExp(l) * p);
        const c = convertLevel(l, exp);
        expect(c.exp).toBeLessThan(Math.max(1, expToNext(c.level)));
        const at = c.level + (c.exp / expToNext(c.level) || 0);
        expect(at).toBeGreaterThanOrEqual(last);
        last = at;
        // 옛 레벨에서 끼던 것을 그대로 끼고, 새로 끼게 되는 것도 없다.
        expect(Math.floor(toOldLevel(c.level) + 1e-9)).toBe(l);
        if (l <= 100) expect(Math.ceil(c.level / 100)).toBe(Math.ceil(l / 10));
      }
    }
    expect(convertLevel(1, 0)).toEqual({ level: 1, exp: 0 });
    expect(convertLevel(100, 0)).toEqual({ level: 991, exp: 0 });
    expect(convertLevel(150, 5)).toEqual({ level: 1000, exp: 0 });
    for (const bad of [[NaN, NaN], ['x', null], [-3, -5], [1e9, 1e300]]) expect(convertLevel(bad[0], bad[1]).level).toSatisfy((l: number) => l >= 1 && l <= MAX_LEVEL);
  });
});

describe('0.8.0 저장 이전', () => {
  it('궁수와 검객의 레벨만 바뀌고 나머지는 글자 하나 바뀌지 않으며, 원본이 그대로 남는다', () => {
    const s = v080();
    const roster = new Roster(s);
    const done = roster.convertLevels();
    expect(done.map((c) => [c.id, c.result])).toEqual([[ARCHER, 'done'], [SWORD, 'done']]);
    for (const id of [ARCHER, SWORD]) {
      const [a, b] = [old(id), now(s, id)];
      expect(a.version).toBe(4);
      expect(b).toMatchObject({ version: 5, ...convertLevel(a.level, a.exp), attributes: noAttributes() });
      for (const key of KEPT) expect(b[key], `${id} ${key}`).toEqual(a[key]);
      expect(s.getItem(originalKey(id))).toBe(OLD[charKey(id)]);
    }
    expect(roster.list().map((c) => [c.classId, c.status, c.points === 3 * (c.level - 1), c.originalLevel])).toEqual([['archer', 'ok', true, old(ARCHER).level], ['swordsman', 'ok', true, old(SWORD).level]]);
    // 원본은 캐릭터로 세지 않는다.
    expect(new Roster(s).ids).toEqual([ARCHER, SWORD]);
  });

  it('게임에 들어가 저장해도 착용 장비, 가방, 무공이 그대로이고 능력치가 줄지 않는다', () => {
    for (const id of [ARCHER, SWORD]) {
      const s = v080();
      const roster = new Roster(s);
      roster.convertLevels();
      const a = old(id);
      const w = new World(createZoneMap('forest'), seeded(1), () => 1.7e12, { classId: a.classId as ClassId });
      const save = new SaveGame(w, roster, id);
      expect(save.load()).toBe('loaded');
      for (const slot of EQUIP_SLOTS) expect(w.player.inventory.equipped[slot]?.itemId ?? null, slot).toBe(a.equipped[slot]?.itemId ?? null);
      expect(save.save()).toBe(true);
      const b = now(s, id);
      for (const key of ['gold', 'inventory', 'equipped', 'slots', 'passiveSlots', 'progress', 'potions', 'auto']) expect(b[key], key).toEqual(a[key]);
      // 뒤에 생긴 무공은 익히지 않은 채로 더해지고, 있던 무공은 그대로다.
      const { muhyeong, ...known } = b.skills as Record<string, unknown>;
      expect(known).toEqual(a.skills);
      if (id === SWORD) expect(muhyeong).toMatchObject({ isLearned: false, mastery: 0 });
      else expect(muhyeong).toBeUndefined();
      const before = classDef(a.classId).stats(fromOldLevel(a.level));
      expect(w.player.baseStats.attack).toBeGreaterThanOrEqual(before.attack);
      expect(w.player.baseStats.maxHp).toBeGreaterThanOrEqual(before.maxHp);
    }
  });

  it('여러 번 실행하거나 이미 옮긴 기록을 읽어도 다시 변환하지 않는다', () => {
    const s = v080();
    new Roster(s).convertLevels();
    const text = s.getItem(charKey(ARCHER));
    for (let i = 0; i < 3; i++) expect(new Roster(s).convertLevels()).toEqual([]);
    expect(s.getItem(charKey(ARCHER))).toBe(text);
  });

  it('저장 공간이 모자라면 원본을 한 글자도 건드리지 않고, 공간이 생기면 다시 옮긴다', () => {
    for (const failing of [originalKey(ARCHER), charKey(ARCHER)]) {
      const s = v080();
      const write = s.setItem.bind(s);
      s.setItem = (k, v) => {
        if (k === failing && v !== OLD[charKey(ARCHER)] || k === failing && k !== charKey(ARCHER)) throw new Error('용량 초과');
        write(k, v);
      };
      const roster = new Roster(s);
      expect(roster.convertLevels().map((c) => c.result), failing).toEqual(['failed', 'done']);
      expect(s.getItem(charKey(ARCHER))).toBe(OLD[charKey(ARCHER)]);
      s.setItem = write;
      expect(roster.convertLevels().map((c) => c.result)).toEqual(['done']);
      expect(now(s, ARCHER).level).toBe(convertLevel(old(ARCHER).level, old(ARCHER).exp).level);
    }
  });

  it('원본을 남기지 못하면 게임에 들어가 저장하려 해도 옛 기록을 덮어쓰지 않는다', () => {
    const s = v080();
    const write = s.setItem.bind(s);
    s.setItem = (k, v) => {
      if (k === originalKey(SWORD)) throw new Error('용량 초과');
      write(k, v);
    };
    const roster = new Roster(s);
    const w = new World(createZoneMap('forest'), seeded(1), () => 1.7e12, { classId: 'swordsman' });
    const save = new SaveGame(w, roster, SWORD);
    expect(save.load()).toBe('loaded');
    expect(save.save()).toBe(false);
    expect(s.getItem(charKey(SWORD))).toBe(OLD[charKey(SWORD)]);
  });

  it('쓴 내용이 달라지면(잘림, 골드나 아이템의 손실) 원본을 되돌려 놓는다', () => {
    const spoil: ((v: string) => string)[] = [(v) => v.slice(0, 300), (v) => JSON.stringify({ ...JSON.parse(v), gold: 1 }), (v) => JSON.stringify({ ...JSON.parse(v), inventory: [] }), (v) => JSON.stringify({ ...JSON.parse(v), equipped: {} })];
    for (const f of spoil) {
      const s = v080();
      const write = s.setItem.bind(s);
      s.setItem = (k, v) => write(k, k === charKey(SWORD) && v !== OLD[k] ? f(v) : v);
      expect(new Roster(s).convertLevels().map((c) => c.result)).toEqual(['done', 'failed']);
      expect(s.getItem(charKey(SWORD))).toBe(OLD[charKey(SWORD)]);
    }
  });

  it('원본에서 되돌리면 변환한 직후와 같고, 원본과 그동안의 진행은 남는다', () => {
    const s = v080();
    const roster = new Roster(s);
    roster.convertLevels();
    const fresh = s.getItem(charKey(SWORD));
    s.setItem(charKey(SWORD), JSON.stringify({ ...now(s, SWORD), gold: 5, level: 999 }));
    const later = s.getItem(charKey(SWORD));
    expect(roster.revertToOriginal(SWORD)).toBe(true);
    expect(s.getItem(charKey(SWORD))).toBe(fresh);
    expect(s.getItem(backupKey(SWORD))).toBe(later);
    expect(s.getItem(originalKey(SWORD))).toBe(OLD[charKey(SWORD)]);
    expect(roster.revertToOriginal('없음')).toBe(false);
  });

  it('본 기록이 상해 바로 전 기록(버전 4)으로 이어도 원본을 남긴다', () => {
    const s = v080();
    s.setItem(backupKey(ARCHER), OLD[charKey(ARCHER)]);
    s.setItem(charKey(ARCHER), '{"level":');
    const roster = new Roster(s);
    const w = new World(createZoneMap('forest'), seeded(1), () => 1.7e12, { classId: 'archer' });
    const save = new SaveGame(w, roster, ARCHER);
    expect(save.load()).toBe('recovered');
    expect(w.player.level).toBe(convertLevel(old(ARCHER).level, old(ARCHER).exp).level);
    expect(save.save()).toBe(true);
    expect(s.getItem(originalKey(ARCHER))).toBe(OLD[charKey(ARCHER)]);
  });

  it('캐릭터를 지우면 원본도 함께 지워지고 다른 캐릭터의 것은 남는다', () => {
    const s = v080();
    const roster = new Roster(s);
    roster.convertLevels();
    expect(roster.remove(ARCHER)).toBe(true);
    expect(s.getItem(originalKey(ARCHER))).toBeNull();
    expect(s.getItem(originalKey(SWORD))).not.toBeNull();
  });
});

const hero = (classId: ClassId, level: number, a: Partial<Attributes> = {}): Player => {
  const p = new Player({ x: 0, y: 0 }, classId);
  p.level = level;
  p.attributes = { ...noAttributes(), ...a };
  p.refreshStats();
  p.hp = p.maxHp;
  return p;
};

describe('스텟', () => {
  it('구간별 효율과 특화 1.3배가 정한 순서로 적용된다', () => {
    expect([0, 200, 500, 900, 1400, 2997].map((n) => effectivePoints(n))).toEqual([0, 200, 440, 680, 880, 1199.4]);
    expect(effectivePoints(900, true)).toBeCloseTo(884);
    let step = Infinity;
    for (let n = 1; n <= 2997; n++) {
      const d = effectivePoints(n) - effectivePoints(n - 1);
      expect(d).toBeGreaterThan(0);
      expect(d).toBeLessThanOrEqual(step + 1e-9);
      step = d;
    }
    expect(SOFT_CAP.at(-1)!.upTo).toBe(Infinity);
  });

  it('스텟마다 정한 능력치만 오르고, 장비와 무공까지 더한 값에 곱해진다', () => {
    const base = hero('swordsman', 500).stats;
    const up = (k: keyof Attributes) => {
      const s = hero('swordsman', 500, { [k]: 200 }).stats;
      return Object.keys(s).filter((x) => s[x as 'attack'] > base[x as 'attack'] + 1e-9).sort();
    };
    expect(up('str')).toEqual(['attack', 'penetration']);
    expect(up('agi')).toEqual(['accuracy', 'attackSpeed', 'evasion']);
    expect(up('qi')).toEqual(['maxMp', 'mpRegen', 'skillDamage']);
    expect(up('wis')).toEqual(['defense', 'healing', 'resist']);
    expect(up('kill')).toEqual(['comboChance', 'critChance', 'critDamage']);
    expect(up('vit')).toEqual(['maxHp']);
    // 검객의 특화는 힘: 유효 260포인트, 공격력 +26% +13%
    expect(hero('swordsman', 500, { str: 200 }).stats.attack).toBeCloseTo(base.attack * 1.39);
    const p = hero('swordsman', 500, { str: 200 });
    p.inventory.add('longsword1');
    p.inventory.equip(p.inventory.items[0].uid);
    p.refreshStats();
    expect(p.stats.attack).toBeCloseTo((base.attack + (itemDef('longsword1') as { stats: { attack: number } }).stats.attack) * 1.39);
  });

  it('특화 스텟은 직업마다 다르고, 궁수의 민첩성은 공격력도 올린다', () => {
    expect(SPECIALTY).toEqual({ swordsman: 'str', archer: 'agi', taoist: 'qi', monk: 'wis', fighter: 'kill' });
    expect(attributeBonus('archer', { ...noAttributes(), agi: 200 }).rate.attack).toBeCloseTo(0.13);
    expect(attributeBonus('swordsman', { ...noAttributes(), agi: 200 }).rate.attack).toBe(0);
  });

  it('한 스텟에 모두 넣어도 확률은 상한을 넘지 않는다', () => {
    for (const k of ATTRIBUTE_KEYS) {
      const { stats } = hero('archer', 1000, { [k]: 2997 });
      expect(stats.critChance).toBeLessThanOrEqual(ATTRIBUTE_LIMIT.critChance);
      expect(stats.resist).toBeLessThanOrEqual(ATTRIBUTE_LIMIT.resist);
      expect(stats.comboChance).toBeLessThanOrEqual(ATTRIBUTE_LIMIT.comboChance);
      expect(stats.evasion).toBeLessThanOrEqual(0.4);
      expect(stats.penetration).toBeLessThanOrEqual(0.8);
      expect(Number.isInteger(stats.maxHp) && Number.isInteger(stats.maxMp)).toBe(true);
    }
  });

  it('추천 배분은 남은 포인트를 정확히 쓰고 비율에 가깝다', () => {
    for (const c of ['archer', 'swordsman'] as const) for (const n of [0, 1, 3, 100, 1983, 2997]) expect(spentPoints(recommend(c, n))).toBe(n);
    expect(recommend('swordsman', 1000)).toEqual({ str: 400, agi: 0, qi: 100, wis: 100, kill: 150, vit: 250 });
    const have = { ...noAttributes(), str: 400 };
    expect(recommend('swordsman', 600, have).str).toBe(0);
  });

  it('받은 포인트 안에서만 투자되고, 저장하지 못하면 되돌린다', () => {
    const p = hero('archer', 101);
    const plan = (a: Partial<Attributes>) => ({ ...noAttributes(), ...a });
    const ok = () => true;
    for (const bad of [{}, { str: 301 }, { str: -1, agi: 5 }, { str: 1.5, agi: 0.5 }, { str: NaN }]) expect(investAttributes(p, plan(bad), ok)).toBe('invalid');
    expect(investAttributes(p, plan({ agi: 200 }), () => false)).toBe('storage');
    expect(p.pointsLeft).toBe(300);
    expect(investAttributes(p, plan({ agi: 200, vit: 100 }), ok)).toBe('ok');
    expect(p.pointsLeft).toBe(0);
    expect(investAttributes(p, plan({ agi: 1 }), ok)).toBe('invalid');
  });

  it('초기화 약은 하나만 쓰고 모두 돌려주며, 실패하면 약도 투자도 그대로다', () => {
    const p = hero('archer', 101, { agi: 200, vit: 50 });
    p.inventory.add(RESET_ITEM, 2);
    const uid = p.inventory.items[0].uid;
    const stats = { ...p.stats };
    expect(resetAttributes(p, uid, () => false)).toBe('storage');
    expect([p.inventory.countOf(RESET_ITEM), p.pointsLeft, p.stats]).toEqual([2, 50, stats]);
    expect(resetAttributes(p, uid, () => true)).toBe('ok');
    expect([p.inventory.countOf(RESET_ITEM), p.pointsLeft]).toEqual([1, 300]);
    expect(resetAttributes(p, uid, () => true)).toBe('unspent');
    p.attributes.str = 5;
    // 마지막 한 알에서 실패해도 약이 되살아난다.
    expect(resetAttributes(p, uid, () => false)).toBe('storage');
    expect(p.inventory.countOf(RESET_ITEM)).toBe(1);
    expect(resetAttributes(p, uid, () => true)).toBe('ok');
    expect(p.inventory.countOf(RESET_ITEM)).toBe(0);
  });

  it('투자는 캐릭터마다 저장되고, 고쳐 넣은 값은 모두 돌려받는다', () => {
    const world = () => new World(createZoneMap('forest'), seeded(1), () => 1.7e12, { classId: 'archer' });
    const w = world();
    w.player.level = 101;
    w.player.attributes = { ...noAttributes(), agi: 250 };
    const saved = JSON.parse(JSON.stringify(snapshot(w))) as Json;
    expect(saved.version).toBe(SAVE_VERSION);
    const again = world();
    restore(again, saved);
    expect([again.player.attributes.agi, again.player.pointsLeft]).toEqual([250, 50]);
    for (const attributes of [{ ...saved.attributes, str: 51 }, { ...saved.attributes, str: -10 }, { ...saved.attributes, vit: 0.5 }, { agi: 3 }, null, 'x', { ...saved.attributes, vit: 1e308 }]) {
      const b = world();
      restore(b, { ...saved, attributes });
      expect(b.player.pointsLeft).toBe(300);
    }
    expect(validAttributes({ ...noAttributes(), str: 2998 }, 1000)).toBe(false);
  });
});

describe('몬스터의 위협', () => {
  const hurt = (p: Partial<Attributes>, type: MonsterType) => {
    const w = new World(createZoneMap('forest'), () => 0.5, () => 1.7e12, { classId: 'swordsman' });
    w.player.level = MONSTERS[type].level;
    w.player.attributes = { ...noAttributes(), ...p };
    w.player.refreshStats();
    w.player.hp = w.player.maxHp;
    (w as unknown as { damagePlayer(a: number): void }).damagePlayer(MONSTERS[type].attack);
    return w.drainEvents().flatMap((e) => (e.type === 'damage' ? [e.amount] : [])).reduce((a, b) => a + b, 0);
  };
  it('방어에 모두 투자해도 공격력의 15%는 받고, 투자하지 않은 것보다는 훨씬 덜 받는다', () => {
    for (const type of ZONES.slice(2).flatMap((z) => z.monsters.map((m) => m.type))) {
      const { attack, level } = MONSTERS[type];
      const all = earnedPoints(level);
      expect(hurt({ wis: all }, type), type).toBeGreaterThanOrEqual(Math.round(attack * MIN_HURT_SHARE));
      expect(hurt({ wis: all }, type), type).toBeLessThan(hurt({}, type) * 0.75);
    }
  });

  it('저항은 독과 둔화를 줄이고, 치유 보너스는 회복량을 늘린다', () => {
    const [plain, wise] = [hero('archer', 500), hero('archer', 500, { wis: 1000 })];
    expect(wise.stats.resist).toBeGreaterThan(0.3);
    for (const p of [plain, wise]) p.hp = p.maxHp / 4;
    expect(wise.restore('hp', 0.1)).toBeGreaterThan(plain.restore('hp', 0.1) * 1.5);
  });
});
