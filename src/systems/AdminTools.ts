import type { Authority } from './authority';
import type { SaveStorage } from './save';

export const EXP_RATES = [1, 5, 10, 100] as const;
export type ExpRate = (typeof EXP_RATES)[number];
export const ADMIN_KEY = 'chosun-rpg-admin';

/** 관리자 설정. 진행 기록과 따로 저장하고, 권한이 없으면 저장된 값과 상관없이 1배다. */
export class AdminTools {
  private rate: ExpRate = 1;

  constructor(
    private readonly authority: Authority,
    private readonly storage: SaveStorage | null,
  ) {
    try {
      const saved = JSON.parse(storage?.getItem(ADMIN_KEY) ?? '{}') as { expRate?: unknown } | null;
      this.rate = EXP_RATES.find((r) => r === saved?.expRate) ?? 1;
    } catch {
      // 1배로 둔다.
    }
  }

  get available(): boolean {
    return this.authority.can('expMultiplier');
  }

  /** 지금 경험치에 실제로 곱하는 값 */
  get expRate(): ExpRate {
    return this.available ? this.rate : 1;
  }

  /** 권한이 없거나 고를 수 없는 값이면 바꾸지 않고 false */
  setExpRate(rate: number): boolean {
    const found = EXP_RATES.find((r) => r === rate);
    if (!this.available || found === undefined) return false;
    this.rate = found;
    try {
      this.storage?.setItem(ADMIN_KEY, JSON.stringify({ expRate: found }));
    } catch {
      // 이번 접속에만 적용된다.
    }
    return true;
  }
}
