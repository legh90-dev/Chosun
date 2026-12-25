import { SKILLS, SKILL_IDS, SKILL_SLOTS, masteryLevel, type SkillId } from '../data/skills';

export interface SkillState {
  isLearned: boolean;
  autoUseEnabled: boolean;
  /** 0~100(%) */
  mastery: number;
  /** 남은 재사용 시간(초) */
  cooldownLeft: number;
}

/** 익힌 무공, 장착 칸, 숙련도. 무공의 효과는 combat/SkillSystem이 처리한다. */
export class SkillBook {
  readonly states = Object.fromEntries(
    SKILL_IDS.map((id): [SkillId, SkillState] => [id, { isLearned: false, autoUseEnabled: true, mastery: 0, cooldownLeft: 0 }]),
  ) as Record<SkillId, SkillState>;
  readonly slots: (SkillId | null)[] = Array(SKILL_SLOTS).fill(null);

  /** 새로 익혔으면 true. 이미 익혔으면 아무것도 바꾸지 않는다. */
  learn(id: SkillId): boolean {
    const s = this.states[id];
    if (s.isLearned) return false;
    s.isLearned = true;
    return true;
  }

  isEquipped(id: SkillId): boolean {
    return this.slots.includes(id);
  }

  /** 칸에 있던 무공은 빠진다. 익히지 않았거나 이미 장착한 무공은 거절한다. */
  equip(id: SkillId, slot: number): boolean {
    if (!(slot in this.slots) || !this.states[id].isLearned || this.isEquipped(id)) return false;
    this.slots[slot] = id;
    return true;
  }

  unequip(id: SkillId): boolean {
    const slot = this.slots.indexOf(id);
    if (slot < 0) return false;
    this.slots[slot] = null;
    return true;
  }

  masteryLevel(id: SkillId): number {
    return masteryLevel(this.states[id].mastery);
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
