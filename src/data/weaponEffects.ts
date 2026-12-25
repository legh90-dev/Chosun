/** 무기에 깃든 특수 효과. 기본 공격이 맞았을 때만 일어나고, 효과가 준 피해로는 다시 일어나지 않는다 */
export type WeaponEffectId = 'flameBurst' | 'tigerFang';
export interface WeaponEffect {
  name: string;
  description: string;
  /** 일어날 확률 */
  chance: number;
  /** 다시 일어날 수 있을 때까지의 시간(초) */
  cooldown: number;
  effect:
    /** 맞은 자리에서 터져 radius 안의 적에게 공격력의 rate만큼 피해를 준다. 맞은 적은 제외한다 */
    | { kind: 'explosion'; radius: number; rate: number; maxTargets: number }
    /** 치명타로 맞았을 때 같은 적에게 공격력의 rate만큼 피해를 더 준다 */
    | { kind: 'critStrike'; rate: number };
}

/** 새 효과는 되도록 위의 유형에서 수치만 정하고, 새 유형이 필요하면 combat/WeaponEffects.ts에 처리를 더한다. */
export const WEAPON_EFFECTS: Record<WeaponEffectId, WeaponEffect> = {
  flameBurst: {
    name: '화염 폭발', description: '맞은 자리에서 불길이 터져 주위의 적까지 태운다.', chance: 0.25, cooldown: 0.8,
    effect: { kind: 'explosion', radius: 2.4, rate: 0.7, maxTargets: 6 },
  },
  tigerFang: {
    name: '범의 송곳니', description: '치명타가 터지면 범이 한 번 더 물어뜯는다.', chance: 0.6, cooldown: 0.5,
    effect: { kind: 'critStrike', rate: 0.8 },
  },
};
