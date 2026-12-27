import type { ItemStack } from '../../characters/Inventory';
import { equipmentStats } from '../../characters/Inventory';
import { SKILLS, atMastery, type SkillId } from '../../data/skills';
import { STAT_KEYS, STAT_LABEL, formatStat, type Stats } from '../../data/stats';

const percent = (v: number) => `${Math.round(v * 100)}%`;
const digit = (v: number) => `${Math.round(v * 10) / 10}`;

/** 숙련도에 따라 달라지는 무공의 효과를 [항목, 값]으로 풀어 쓴다. */
export function skillLines(id: SkillId, mastery: number): [label: string, value: string][] {
  const s = SKILLS[id];
  const e = s.effect;
  const damage = (): [string, string] => ['피해', `공격력의 ${percent(atMastery([s.baseDamage, s.masterDamage], mastery))}`];
  switch (e.kind) {
    case 'shot': {
      if (e.charge) return [damage(), ['대상', '한 명'], ['사거리', `${digit(s.range)}칸`], ['기 모으기', `${e.charge.windup}초`]];
      const arrows = Math.round(atMastery(e.arrows, mastery));
      return [damage(), ...(e.interval > 0 ? [['화살', `${arrows}발`] as [string, string]] : [['꿰뚫는 적', `${Math.round(atMastery(e.targets, mastery))}명`] as [string, string]])];
    }
    case 'slash': {
      const hits = Math.round(atMastery(e.hits, mastery));
      return [
        [hits > 1 ? '한 번의 피해' : '피해', damage()[1]], ...(e.hits[1] > 1 ? [['검격', `${hits}번`] as [string, string]] : []),
        ['닿는 거리', `${digit(atMastery(e.reach, mastery))}칸`], ['최대 대상', `${Math.round(atMastery(e.targets, mastery))}명`],
      ];
    }
    case 'nova':
      return [damage(), ['범위', `${digit(atMastery(e.radius, mastery))}칸`], ['최대 대상', `${Math.round(atMastery(e.targets, mastery))}명`]];
    case 'passive':
      return [
        ...Object.entries(e.add ?? {}).map(([k, v]): [string, string] => [STAT_LABEL[k as keyof Stats], `+${digit(atMastery(v, mastery) * 100)}%p`]),
        ...Object.entries(e.rate ?? {}).map(([k, v]): [string, string] => [STAT_LABEL[k as keyof Stats], `+${percent(atMastery(v, mastery))}`]),
      ];
    case 'shield':
      return [['흡수량', `최대 HP의 ${percent(atMastery(e.absorb, mastery))}`], ['지속', `${e.duration}초`]];
    case 'dash':
      return [['거리', `${digit(atMastery(e.distance, mastery))}칸`], ['무적', `${Math.round(atMastery(e.evade, mastery) * 100) / 100}초`]];
    case 'heal':
      return [['HP 회복', percent(atMastery(e.hp, mastery))], ['또는 MP 회복', percent(atMastery(e.mp, mastery))]];
  }
}

/** 장비 능력치와, 지금 낀 장비와의 차이 */
export function gearLines(stack: ItemStack, current: ItemStack | null): { label: string; value: string; diff: number; diffText: string }[] {
  const next = equipmentStats(stack);
  const now = current ? equipmentStats(current) : {};
  return STAT_KEYS.filter((k) => next[k] || now[k]).map((k) => {
    const diff = (next[k] ?? 0) - (now[k] ?? 0);
    return { label: STAT_LABEL[k], value: formatStat(k, next[k] ?? 0), diff, diffText: `${diff > 0 ? '+' : '-'}${formatStat(k, Math.abs(diff))}` };
  });
}
