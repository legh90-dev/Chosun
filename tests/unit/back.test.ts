import { describe, expect, it } from 'vitest';
import { BackGuard, STEPS } from '../../src/systems/backGuard';

/** 브라우저의 방문 기록과 창의 이벤트를 흉내 낸 것. 옮기는 일은 진짜처럼 조금 뒤(settle)에 끝난다 */
function browser(entries: unknown[] = [null], at = 0) {
  const events = new EventTarget();
  const moves: number[] = [];
  const page = {
    entries, at, left: false,
    history: {
      get state() { return page.entries[page.at]; },
      pushState: (state: unknown) => { page.entries = [...page.entries.slice(0, page.at + 1), state]; page.at++; },
      go: (by: number) => void moves.push(by),
    },
    addEventListener: events.addEventListener.bind(events), removeEventListener: events.removeEventListener.bind(events),
    settle: () => { for (const by of moves.splice(0)) page.press(by); },
    press: (by = -1) => {
      if (page.at + by < 0) return void (page.left = true);
      if (page.at + by >= page.entries.length) return;
      page.at += by;
      events.dispatchEvent(new Event('popstate'));
      page.settle();
    },
    tap: () => events.dispatchEvent(new Event('pointerup')),
    /** 새로 고침이나 탭 닫기를 막는지 */
    warns: () => !events.dispatchEvent(new Event('beforeunload', { cancelable: true })),
  };
  return page;
}
const start = (page = browser()) => {
  let backs = 0;
  const guard = new BackGuard(page as unknown as Window);
  return { page, guard, arm: () => guard.arm(() => backs++), backs: () => backs };
};

describe('뒤로가기', () => {
  it('첫 화면에서는 기록을 쌓지 않고 뒤로가기와 새로 고침을 막지 않는다', () => {
    const { page, backs } = start();
    expect([page.entries.length, page.warns()]).toEqual([1, false]);
    page.press();
    expect([page.left, backs()]).toEqual([true, 0]);
  });
  it('게임 중에는 떠나지 않고 한 번에 한 번씩 알린다', () => {
    const { page, arm, backs } = start();
    arm();
    for (let i = 1; i <= 50; i++) {
      page.press();
      page.tap();
      expect([page.left, backs(), page.entries.length]).toEqual([false, i, 1 + STEPS]);
    }
  });
  it('누르지 않으면 다시 쌓지 않는다. 크롬이 그런 기록을 건너뛰기 때문이다', () => {
    const { page, arm, backs } = start();
    arm();
    for (let i = 0; i < STEPS; i++) page.press();
    expect([page.at, page.left, backs()]).toEqual([0, false, STEPS]);
    page.press();
    expect(page.left).toBe(true);
  });
  it('앞으로가기는 뒤로가기로 세지 않는다', () => {
    const { page, arm, backs } = start();
    arm();
    page.press();
    page.press(1);
    expect(backs()).toBe(1);
  });
  it('나가면 처음 자리로 돌아가 뒤로가기 한 번에 떠나고, 앞으로가기로 빈 칸에 갇히지 않는다', () => {
    const { page, guard, arm, backs } = start();
    arm();
    guard.disarm();
    page.settle();
    expect([page.at, backs(), page.warns()]).toEqual([0, 0, false]);
    page.press(1);
    expect(page.at).toBe(0);
    page.press();
    expect(page.left).toBe(true);
  });
  it('들어갔다 나오기를 되풀이해도 기록이 늘지 않는다', () => {
    const { page, guard, arm, backs } = start();
    for (let i = 0; i < 20; i++) {
      arm();
      page.press();
      page.tap();
      guard.disarm();
      page.settle();
    }
    expect([page.entries.length, page.at, backs()]).toEqual([1 + STEPS, 0, 20]);
  });
  it('되돌아가는 도중에 다시 켜도 뒤로가기로 잘못 알리지 않는다', () => {
    const { page, guard, arm, backs } = start();
    arm();
    guard.disarm();
    arm();
    page.tap();
    page.settle();
    expect(backs()).toBe(0);
    page.tap();
    page.press();
    expect([backs(), page.left]).toEqual([1, false]);
  });
  it('게임 중에 새로 고쳐 남은 기록은 첫 화면에서 되돌린다', () => {
    const { page, backs } = start(browser(['앞 페이지', null, { guard: 1 }, { guard: 2 }], 3));
    page.settle();
    expect([page.at, backs()]).toEqual([1, 0]);
  });
  it('게임 중에는 새로 고침과 탭 닫기를 묻는다', () => {
    const { page, guard, arm } = start();
    arm();
    expect(page.warns()).toBe(true);
    guard.disarm();
    expect(page.warns()).toBe(false);
  });
  it('기록을 쌓을 수 없는 자리에서도 멈추지 않는다', () => {
    const { page, arm } = start();
    page.history.pushState = () => { throw new DOMException('막힘', 'SecurityError'); };
    expect(arm).not.toThrow();
  });
});
