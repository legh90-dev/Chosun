/** 고를 수 있는 이벤트 배율 */
export const EVENT_RATES = [1, 2, 3, 5] as const;
export type EventRate = (typeof EVENT_RATES)[number];

export interface ExpEvent {
  name: string;
  rate: EventRate;
  /** 시작과 끝. '2027-01-01T00:00:00+09:00'처럼 적고, 비우면 그쪽으로는 기한이 없다 */
  start?: string;
  end?: string;
}

/**
 * 모든 플레이어에게 적용되는 경험치 이벤트. 비어 있으면 1배다.
 * 예: { name: '설맞이 경험치 이벤트', rate: 2, start: '2027-02-06T00:00:00+09:00', end: '2027-02-09T00:00:00+09:00' }
 */
export const EXP_EVENTS: readonly ExpEvent[] = [];

/** 지금 열린 이벤트. 겹치면 배율을 곱하지 않고 가장 높은 하나만 쓴다 */
export function currentEvent(now: number, events: readonly ExpEvent[] = EXP_EVENTS): ExpEvent | null {
  const open = events.filter((e) => EVENT_RATES.includes(e.rate) && !(e.start && now < Date.parse(e.start)) && !(e.end && now >= Date.parse(e.end)));
  return open.reduce<ExpEvent | null>((best, e) => (best && best.rate >= e.rate ? best : e), null);
}
