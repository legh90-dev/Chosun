import { describe, expect, it } from 'vitest';
import { SKILLS, skillsOf } from '../../src/data/skills';
import { isSlashArt, SLASH_LOOKS, type SlashArt, type SlashLook } from '../../src/scenes/slashLooks';
import { STAGED_LOOKS } from '../../src/systems/artsAdmin';

const IDS = Object.keys(SLASH_LOOKS) as SlashArt[];
/** 이 값들은 단계가 오르며 줄지 않는다 */
const GROWING: (keyof SlashLook)[] = ['ghosts', 'edge', 'twin', 'outer', 'motif', 'sparks', 'cuts', 'cutSize', 'shards', 'ring', 'quake', 'aura', 'pillar', 'shake'];
const lum = (c: number) => (c >> 16) + ((c >> 8) & 255) + (c & 255);

describe('검객 무공의 단계별 모습', () => {
  it('베는 무공 셋에 열 가지씩 있고, 검객의 액티브는 모두 단계마다 모습이 다르다', () => {
    for (const id of IDS) expect(SLASH_LOOKS[id]).toHaveLength(10);
    const actives = skillsOf('swordsman').filter((id) => SKILLS[id].effect.kind !== 'passive');
    expect([...STAGED_LOOKS].sort()).toEqual([...actives].sort());
    expect(actives.filter((id) => SKILLS[id].effect.kind === 'slash').sort()).toEqual([...IDS].sort());
    expect(actives.filter(isSlashArt).sort()).toEqual([...IDS].sort());
    expect(isSlashArt(null)).toBe(false);
  });
  it('1단계는 전부터 있던 검기뿐이고 색도 그대로다', () => {
    const before = { flash: 0xfff0d0, chainBlade: 0xffc890, crescent: 0xa8d0ff };
    for (const id of IDS) {
      const look = SLASH_LOOKS[id][0];
      expect(look.tints).toEqual([before[id]]);
      for (const k of GROWING) if (k !== 'cutSize') expect(look[k], `${id} ${k}`).toBe(0);
      expect(look.crack || look.runes || look.gold).toBe(false);
    }
  });
  it.each(IDS)('%s: 열 단계가 모두 다르고, 오를수록 더해질 뿐 줄지 않는다', (id) => {
    const looks = SLASH_LOOKS[id];
    expect(new Set(looks.map((l) => JSON.stringify(l))).size).toBe(10);
    for (let i = 1; i < 10; i++) {
      for (const k of GROWING) expect(looks[i][k] as number, `${i + 1}단계 ${k}`).toBeGreaterThanOrEqual(looks[i - 1][k] as number);
      // 색만 바뀌고 마는 단계가 없다
      expect(GROWING.some((k) => (looks[i][k] as number) > (looks[i - 1][k] as number)), `${i + 1}단계`).toBe(true);
    }
  });
  it('5단계에서 크게 바뀌고, 6~8단계는 색이, 9~10단계는 금빛이 된다', () => {
    for (const id of IDS) {
      const l = SLASH_LOOKS[id];
      const added = (i: number) => GROWING.filter((k) => l[i][k] && !l[i - 1][k]).length;
      expect(added(4)).toBeGreaterThanOrEqual(4);
      expect(added(4)).toBeGreaterThan(Math.max(added(1), added(3), added(5)));
      expect(new Set([4, 5, 6, 7, 8].map((i) => l[i].tints[0])).size).toBe(5);
      for (const i of [5, 6, 7]) expect(l[i].aura && l[i].outer).toBeTruthy();
      expect(l.map((x) => x.gold)).toEqual([...Array(8).fill(false), true, true]);
      expect(l.map((x) => x.runes).lastIndexOf(false)).toBe(8);
    }
  });
  it('닿는 곳보다 넓게 번지는 것은 1.2배를 넘지 않고, 얇은 칼날은 늘 검기보다 밝다', () => {
    for (const id of IDS) for (const l of SLASH_LOOKS[id]) {
      expect(l.outer).toBeLessThanOrEqual(1.2);
      if (l.edge) expect(lum(l.inner)).toBeGreaterThanOrEqual(lum(l.tints[0]) - 60);
      expect(l.shake).toBeLessThanOrEqual(0.004);
    }
  });
});
