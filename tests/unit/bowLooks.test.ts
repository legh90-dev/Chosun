import { describe, expect, it } from 'vitest';
import { SKILLS, skillsOf } from '../../src/data/skills';
import { BOW_LOOKS, isBowArt, type BowArt, type BowLook } from '../../src/scenes/bowLooks';

const IDS = Object.keys(BOW_LOOKS) as BowArt[];
/** 이 값들은 단계가 오르며 줄지 않는다 */
const GROWING: (keyof BowLook)[] = ['trail', 'halo', 'motif', 'sparks', 'shards', 'ring', 'quake', 'outer', 'aura', 'pillar', 'shake'];

describe('궁수 무공의 단계별 모습', () => {
  it('궁수의 액티브 여섯에 모두 열 가지씩 있다', () => {
    const actives = skillsOf('archer').filter((id) => SKILLS[id].effect.kind !== 'passive');
    expect([...actives].sort()).toEqual([...IDS].sort());
    expect(actives.every(isBowArt)).toBe(true);
    for (const id of IDS) expect(BOW_LOOKS[id]).toHaveLength(10);
    expect(isBowArt(null) || isBowArt('flash')).toBe(false);
  });
  it('1단계는 전부터 있던 모습뿐이고 색도 그대로다', () => {
    const before: Record<BowArt, number> = { heavyShot: 0xff9a5a, volley: 0xffd070, waterGuard: 0x7fd4ff, fullMoon: 0xfff0b8, skyStep: 0xa8f0d8, calmMind: 0xb8f29a };
    for (const id of IDS) {
      const look = BOW_LOOKS[id][0];
      expect(look.tints).toEqual([before[id]]);
      for (const k of GROWING) expect(look[k], `${id} ${k}`).toBe(0);
      expect(look.crack || look.runes || look.gold).toBe(false);
    }
  });
  it.each(IDS)('%s: 열 단계가 모두 다르고, 오를수록 더해질 뿐 줄지 않는다', (id) => {
    const looks = BOW_LOOKS[id];
    expect(new Set(looks.map((l) => JSON.stringify(l))).size).toBe(10);
    for (let i = 1; i < 10; i++) {
      for (const k of GROWING) expect(looks[i][k] as number, `${i + 1}단계 ${k}`).toBeGreaterThanOrEqual(looks[i - 1][k] as number);
      // 색만 바뀌고 마는 단계가 없다
      expect(GROWING.some((k) => (looks[i][k] as number) > (looks[i - 1][k] as number)), `${i + 1}단계`).toBe(true);
    }
  });
  it('5단계에서 크게 바뀌고, 6~8단계는 색이, 9~10단계는 금빛이 된다', () => {
    for (const id of IDS) {
      const l = BOW_LOOKS[id];
      const added = (i: number) => GROWING.filter((k) => l[i][k] && !l[i - 1][k]).length;
      expect(added(4)).toBeGreaterThanOrEqual(3);
      expect(added(4)).toBeGreaterThan(Math.max(added(1), added(2), added(3), added(5)));
      expect(new Set([4, 5, 6, 7, 8].map((i) => l[i].tints[0])).size).toBe(5);
      expect(l.map((x) => x.gold)).toEqual([...Array(8).fill(false), true, true]);
      expect(l.map((x) => x.runes).lastIndexOf(false)).toBe(8);
    }
  });
  it('때리지 않는 무공은 땅을 가르거나 화면을 흔들지 않고, 넓은 잔상은 만월경에만 1.2배까지 있다', () => {
    for (const id of IDS) for (const l of BOW_LOOKS[id]) {
      if (['shield', 'heal', 'dash'].includes(SKILLS[id].effect.kind)) expect(l.crack || l.shake > 0).toBe(false);
      expect(l.outer).toBeLessThanOrEqual(id === 'fullMoon' ? 1.2 : 0);
      expect(l.shake).toBeLessThanOrEqual(0.004);
    }
  });
});
