import { EVENT_RATES, EXP_EVENTS, currentEvent, type EventRate, type ExpEvent } from '../data/events';
import { EXP_RATES, type AdminTools, type ExpRate } from './AdminTools';
import type { Authority } from './authority';
import type { SaveStorage } from './save';

/** 이벤트 배율과 개발자 배율은 서로 다른 칸에 저장한다. 진행 기록에는 들어가지 않는다 */
export const EVENT_KEY = 'chosun-rpg-exp-event';
export const DEV_EXP_KEY = 'chosun-rpg-dev-exp';

const find = <T extends number>(list: readonly T[], value: unknown): T | undefined => list.find((r) => r === value);

/**
 * 경험치에 곱하는 값을 한곳에서 정한다.
 *   일반: 기본 배율 × 이벤트 배율 / 개발자 테스트 모드: 개발자 배율 × 이벤트 배율
 * 기본 배율은 1배이고, 관리자로 확인된 동안에는 관리자가 고른 값(AdminTools)이다.
 * 개발자가 1보다 큰 배율을 고르면 테스트 모드가 되어 기본 배율 자리를 대신한다. 두 값을 겹쳐 곱하지 않는다.
 */
export class ExpRates {
  /** 온라인에서만 있다. 서버가 정한 배율이며 다른 것은 모두 무시한다 */
  server: number | null = null;
  private eventRate: EventRate = 1;
  private devRate: ExpRate = 1;

  constructor(
    private readonly authority: Authority,
    private readonly storage: SaveStorage | null,
    private readonly admin: AdminTools,
    private readonly now: () => number,
    private readonly events: readonly ExpEvent[] = EXP_EVENTS,
  ) {
    this.eventRate = find(EVENT_RATES, this.read(EVENT_KEY)) ?? 1;
    this.devRate = find(EXP_RATES, this.read(DEV_EXP_KEY)) ?? 1;
  }

  get base(): number {
    return this.admin.expRate;
  }

  /** 관리자가 따로 정한 값이 있으면 그것을, 없으면 일정표의 이벤트를 따른다 */
  get event(): number {
    return this.eventChoice > 1 ? this.eventChoice : currentEvent(this.now(), this.events)?.rate ?? 1;
  }

  get dev(): ExpRate {
    return this.canTest ? this.devRate : 1;
  }

  /** 모든 전투 경험치에 실제로 한 번 곱하는 값 */
  get final(): number {
    if (this.server !== null) return this.server;
    return (this.dev > 1 ? this.dev : this.base) * this.event;
  }

  get canTest(): boolean {
    return this.authority.can('testExp');
  }

  get canSetEvent(): boolean {
    return this.authority.can('expEvent');
  }

  /** 관리자가 이 기기에서 켠 이벤트 배율 */
  get eventChoice(): EventRate {
    return this.canSetEvent ? this.eventRate : 1;
  }

  /** 권한이 없거나 고를 수 없는 값이면 바꾸지 않고 false */
  setEvent(rate: number): boolean {
    const found = find(EVENT_RATES, rate);
    if (!this.canSetEvent || found === undefined) return false;
    this.eventRate = found;
    this.write(EVENT_KEY, found);
    return true;
  }

  setDev(rate: number): boolean {
    const found = find(EXP_RATES, rate);
    if (!this.canTest || found === undefined) return false;
    this.devRate = found;
    this.write(DEV_EXP_KEY, found);
    return true;
  }

  private read(key: string): unknown {
    try {
      return (JSON.parse(this.storage?.getItem(key) ?? '{}') as { rate?: unknown } | null)?.rate;
    } catch {
      return undefined;
    }
  }

  private write(key: string, rate: number): void {
    try {
      this.storage?.setItem(key, JSON.stringify({ rate }));
    } catch {
      // 이번 접속에만 적용된다.
    }
  }
}
