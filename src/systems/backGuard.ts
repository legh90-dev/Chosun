/**
 * 게임을 하는 동안 휴대폰의 뒤로가기가 페이지를 떠나는 대신 게임에 알려지게 한다.
 *
 * 켤 때 같은 주소의 방문 기록을 STEPS칸 쌓아 두고, 뒤로가기로 한 칸 물러날 때마다 onBack을 부른다.
 * 크롬은 사람이 화면을 누르지 않은 채 쌓은 기록을 뒤로가기에서 건너뛴다. 그래서 물러난 직후가 아니라 다음에 화면을 누를 때 다시 채운다.
 * 채우면 앞쪽 기록이 새것으로 바뀌므로, 몇 번을 되풀이해도 쌓인 칸은 STEPS를 넘지 않는다.
 * 누르지 않고 STEPS번보다 많이 물러나면 브라우저가 페이지를 떠난다. 이것은 막을 수 없고, 그때는 브라우저의 이탈 경고가 마지막 안내다.
 */
export const STEPS = 2;
const REFILL = ['pointerup', 'touchend', 'click', 'keydown'] as const;

type Page = Pick<Window, 'history' | 'addEventListener' | 'removeEventListener'>;

export class BackGuard {
  private onBack: (() => void) | null = null;
  /** 마지막으로 서 있던 칸. 0은 게임을 켜기 전의 자리 */
  private last = 0;
  /** 쌓은 칸을 되돌리는 중. 끝났다는 소식(popstate)은 뒤로가기가 아니다 */
  private returning = false;

  constructor(private readonly page: Page) {
    page.addEventListener('popstate', this.moved);
    // 게임을 하다가 새로 고치면 쌓은 칸이 남아 있다. 첫 화면에서는 뒤로가기가 평소대로 움직여야 하므로 바로 되돌린다.
    this.unwind();
  }

  get armed(): boolean {
    return this.onBack !== null;
  }

  arm(onBack: () => void): void {
    if (!this.armed) {
      this.page.addEventListener('beforeunload', this.warn);
      for (const type of REFILL) this.page.addEventListener(type, this.fill, { capture: true, passive: true });
    }
    this.onBack = onBack;
    this.fill();
  }

  /** 뒤로가기와 새로 고침을 평소대로 돌려놓는다 */
  disarm(): void {
    if (!this.armed) return;
    this.onBack = null;
    this.page.removeEventListener('beforeunload', this.warn);
    for (const type of REFILL) this.page.removeEventListener(type, this.fill, { capture: true });
    this.unwind();
  }

  private get at(): number {
    const step = (this.page.history.state as { guard?: unknown } | null)?.guard;
    return typeof step === 'number' ? step : 0;
  }

  private readonly fill = (): void => {
    if (!this.armed || this.returning) return;
    try {
      for (let step = this.at + 1; step <= STEPS; step++) this.page.history.pushState({ guard: step }, '');
    } catch {
      // 기록을 쌓지 못하게 하는 자리(일부 액자 안)에서는 뒤로가기를 막지 못할 뿐 게임은 그대로 된다.
    }
    this.last = this.at;
  };

  private unwind(): void {
    this.last = 0;
    if (this.returning || this.at === 0) return;
    this.returning = true;
    this.page.history.go(-this.at);
  }

  private readonly moved = (): void => {
    const [from, to] = [this.last, this.at];
    this.last = to;
    if (this.returning) {
      this.returning = false;
      if (!this.armed) this.unwind();
      return;
    }
    // 게임을 나온 뒤에 앞으로가기를 누르면 빈 칸으로 들어온다. 제자리로 돌려보낸다.
    if (!this.armed) this.unwind();
    else if (to < from) this.onBack!();
  };

  /** 새로 고침과 탭 닫기의 경고. 문구는 브라우저가 정하고, 휴대폰에서는 뜨지 않을 수 있다 */
  private readonly warn = (e: BeforeUnloadEvent): void => {
    e.preventDefault();
    // 119판보다 앞선 크롬과 그 계열은 이 값을 본다.
    e.returnValue = true;
  };
}

let shared: BackGuard | null = null;
/** 페이지에 하나뿐인 것. 방문 기록이 페이지마다 하나이기 때문이다 */
export const backGuard = (): BackGuard => (shared ??= new BackGuard(window));
