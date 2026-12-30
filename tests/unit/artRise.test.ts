import { describe, expect, it } from 'vitest';
import { ARTS, ART_STAGES, RISE_SOUND, riseOf, riseText } from '../../src/data/mastery';
import { SKILLS, type SkillId } from '../../src/data/skills';
import { SOUNDS } from '../../src/data/sounds';
import { BOW_LOOKS, type BowArt } from '../../src/scenes/bowLooks';
import { soundsFor } from '../../src/scenes/combatSounds';
import { soften } from '../../src/scenes/effectLevel';
import { SLASH_LOOKS, type SlashArt } from '../../src/scenes/slashLooks';

const stages = Array.from({ length: ART_STAGES }, (_, i) => i + 1);
const looks = [...(Object.keys(SLASH_LOOKS) as SlashArt[]).map((id) => [id, SLASH_LOOKS[id]] as const), ...(Object.keys(BOW_LOOKS) as BowArt[]).map((id) => [id, BOW_LOOKS[id]] as const)];

describe('무공 이펙트의 세기', () => {
  it.each(looks)('%s: 화려하게는 그대로이고, 보통과 간단히로 갈수록 꾸밈이 줄거나 같다', (_, table) => {
    for (const look of table) {
      expect(soften(look, 'high')).toBe(look);
      const [mid, low] = [soften(look, 'medium'), soften(look, 'low')];
      for (const key of ['motif', 'sparks', 'shards', 'outer', 'aura', 'pillar', 'quake', 'shake'] as const) {
        expect(mid[key], key).toBeLessThanOrEqual(look[key]);
        expect(low[key], key).toBeLessThanOrEqual(mid[key]);
      }
      expect([mid.outer, low.outer, low.pillar, low.shake, low.crack]).toEqual([0, 0, 0, 0, false]);
    }
  });

  it.each(looks)('%s: 색과 가운데 빛은 어느 세기에서나 같아 단계를 알아볼 수 있고, 있던 무늬가 아주 사라지지 않는다', (_, table) => {
    for (const look of table) for (const level of ['medium', 'low'] as const) {
      const soft = soften(look, level);
      expect([soft.tints, soft.inner, soft.gold, 'halo' in soft && soft.halo]).toEqual([look.tints, look.inner, look.gold, 'halo' in look && look.halo]);
      for (const key of ['motif', 'sparks', 'shards'] as const) expect(soft[key] > 0, key).toBe(look[key] > 0);
    }
  });
});

describe('단계가 오르는 연출', () => {
  it('5단계는 첫 진화, 9단계와 10단계는 전설의 경지, 나머지는 보통의 오름이고 소리가 저마다 다르다', () => {
    expect(stages.map(riseOf)).toEqual(['step', 'step', 'step', 'step', 'evolve', 'step', 'step', 'step', 'legend', 'legend']);
    expect(new Set(Object.values(RISE_SOUND)).size).toBe(3);
    for (const id of Object.values(RISE_SOUND)) expect(SOUNDS[id]).toBeDefined();
  });

  it('오른 단계에 맞는 소리를 내고, 모습이 그대로인 오름은 작은 소리로만 알린다', () => {
    const heard = (stage: number, hidden?: true) => soundsFor({ type: 'artStage', id: 'muhyeong', stage, ...(hidden && { hidden }) }, 'swordsman', false).map(([id]) => id);
    expect([2, 5, 8, 9, 10].map((s) => heard(s)[0])).toEqual(['common-artup', 'common-artevolve', 'common-artup', 'common-artlegend', 'common-artlegend']);
    expect(heard(9, true)).toEqual(['common-artup']);
  });

  it('알리는 말의 숫자는 실제로 더해지는 위력과 같다', () => {
    for (const id of Object.keys(ARTS) as SkillId[]) for (const stage of stages.slice(1)) {
      const { title, note } = riseText(SKILLS[id].skillName, id, stage);
      const { power, rate } = ARTS[id]!;
      expect(title).toContain(SKILLS[id].skillName);
      if (power) expect(note).toContain(`+${Math.round((rate[stage - 1] - 1) * 1000) / 10}%`);
      else expect(note).not.toContain('%');
    }
  });
});
