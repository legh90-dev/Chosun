import type { Stats } from '../data/stats';
import { ARTS, artStage } from '../data/mastery';
import { SKILLS, SKILL_IDS, SKILL_SLOTS, DISCIPLINES, atMastery, fullDrill, masteryLevel, stageOf, type Scale, type SkillId } from '../data/skills';

export interface SkillState {
  isLearned: boolean;
  autoUseEnabled: boolean;
  /** 0~100(%) */
  mastery: number;
  /** DISCIPLINES의 무공만 쓴다. 쏜 횟수, 맞힌 횟수, 실전에서 쏘아 쌓인 수련 */
  uses: number;
  hits: number;
  drill: number;
  /** 열 단계 숙련(data/mastery.ts)에 드는 쓴 횟수. 위의 숙련도나 수련과는 따로 센다 */
  art: number;
  /** 남은 재사용 시간(초) */
  cooldownLeft: number;
}

/** 익힌 무공, 장착 칸, 숙련도. 무공의 효과는 combat/SkillSystem이 처리한다. */
export class SkillBook {
  readonly states = Object.fromEntries(
    SKILL_IDS.map((id): [SkillId, SkillState] => [id, { isLearned: false, autoUseEnabled: true, mastery: 0, uses: 0, hits: 0, drill: 0, art: 0, cooldownLeft: 0 }]),
  ) as Record<SkillId, SkillState>;
  /** 액티브 장착 칸 */
  readonly slots: (SkillId | null)[] = Array(SKILL_SLOTS).fill(null);
  readonly passiveSlots: (SkillId | null)[] = Array(SKILL_SLOTS).fill(null);

  /** 새로 익혔으면 true. 이미 익혔으면 아무것도 바꾸지 않는다. */
  learn(id: SkillId): boolean {
    const s = this.states[id];
    if (s.isLearned) return false;
    s.isLearned = true;
    return true;
  }

  /** 이 무공이 들어갈 수 있는 칸 */
  slotsFor(id: SkillId): (SkillId | null)[] {
    return SKILLS[id].mode === 'passive' ? this.passiveSlots : this.slots;
  }

  isEquipped(id: SkillId): boolean {
    return this.slotsFor(id).includes(id);
  }

  /** 칸에 있던 무공은 빠진다. 익히지 않았거나 이미 장착한 무공은 거절한다. */
  equip(id: SkillId, slot: number): boolean {
    const slots = this.slotsFor(id);
    if (!(slot in slots) || !this.states[id].isLearned || this.isEquipped(id)) return false;
    slots[slot] = id;
    return true;
  }

  unequip(id: SkillId): boolean {
    const slots = this.slotsFor(id);
    const slot = slots.indexOf(id);
    if (slot < 0) return false;
    slots[slot] = null;
    return true;
  }

  /** 장착한 패시브가 더해 주는 값(add)과 비율(rate) */
  passiveBonus(): { add: Partial<Stats>; rate: Partial<Stats> } {
    const bonus: { add: Partial<Stats>; rate: Partial<Stats> } = { add: {}, rate: {} };
    for (const id of this.passiveSlots) {
      const effect = id && SKILLS[id].effect;
      if (!effect || effect.kind !== 'passive') continue;
      for (const part of ['add', 'rate'] as const) {
        for (const [key, scale] of Object.entries(effect[part] ?? {}) as [keyof Stats, Scale][]) {
          bonus[part][key] = (bonus[part][key] ?? 0) + atMastery(scale, this.states[id].mastery);
        }
      }
    }
    return bonus;
  }

  /** 열 단계 숙련의 단계(0부터) */
  artLevel(id: SkillId): number {
    return artStage(id, this.states[id].art).index;
  }

  /** 열 단계 숙련이 곱하는 배율 */
  artRate(id: SkillId): number {
    return ARTS[id]?.rate[this.artLevel(id)] ?? 1;
  }

  /** 무공을 제대로 쓴 횟수를 더한다. 단계가 올랐으면 true */
  useArt(id: SkillId, count: number): boolean {
    const s = this.states[id];
    if (!ARTS[id] || !s.isLearned) return false;
    const before = this.artLevel(id);
    s.art += count;
    return this.artLevel(id) > before;
  }

  /** 단계 번호. 숙련도(%)의 여섯 단계이거나, 수련하는 무공의 열 단계. 수련하는 무공은 앞의 수련과 열 단계 숙련 가운데 높은 쪽이다 */
  masteryLevel(id: SkillId): number {
    const stages = DISCIPLINES[id];
    if (stages) return Math.max(stageOf(stages, this.states[id].drill).index, this.artLevel(id));
    return masteryLevel(this.states[id].mastery);
  }

  /** 수련하는 무공을 쓴 횟수를 더한다. */
  practice(id: SkillId, uses: number, hits: number, drill: number): void {
    const s = this.states[id];
    s.uses += uses;
    // 맞힌 횟수는 쏜 횟수를 넘을 수 없다.
    s.hits = Math.min(s.uses, s.hits + hits);
    s.drill = Math.min(fullDrill(DISCIPLINES[id]!), s.drill + drill);
  }

  /** 공격력에 곱하는 배율 */
  damageRate(id: SkillId): number {
    const { baseDamage, masterDamage } = SKILLS[id];
    return DISCIPLINES[id]?.[this.masteryLevel(id)].rate ?? atMastery([baseDamage, masterDamage], this.states[id].mastery) * this.artRate(id);
  }

  /** 실제로 오른 양을 돌려준다. 100%를 넘지 않는다. */
  train(id: SkillId, amount: number): number {
    const s = this.states[id];
    if (!s.isLearned || !(amount > 0)) return 0;
    const before = s.mastery;
    // 0.05처럼 이진수로 딱 떨어지지 않는 값을 더해도 오차가 쌓이지 않게 한다.
    s.mastery = Math.min(100, Math.round((before + amount) * 100) / 100);
    return s.mastery - before;
  }

  startCooldown(id: SkillId): void {
    this.states[id].cooldownLeft = SKILLS[id].cooldown;
  }

  update(dt: number): void {
    for (const id of SKILL_IDS) {
      const s = this.states[id];
      if (s.cooldownLeft > 0) s.cooldownLeft = Math.max(0, s.cooldownLeft - dt);
    }
  }
}
