import { STEP_TEXT, type FirstSteps, type StepId } from '../systems/firstSteps';
import { h } from './menu/dom';
import './stepNote.css';

/** 단추로 바로 열 수 있는 일 */
const OPEN: Partial<Record<StepId, string>> = { art: '무공 열기', wear: '가방 열기', forge: '대장간 가기' };

/** 첫걸음 안내의 쪽지. 글 위를 눌러도 게임이 받고, 단추만 누름을 가져간다. */
export class StepNote {
  private readonly root = h('div');
  private shown: string | null = null;

  constructor(private readonly steps: FirstSteps, private readonly touch: boolean, private readonly go: (step: StepId) => void, private readonly onStop: () => void) {
    this.root.id = 'step-note';
    this.root.setAttribute('role', 'status');
    for (const type of ['mousedown', 'touchstart', 'pointerdown']) this.root.addEventListener(type, (e) => e.stopPropagation(), { passive: true });
    document.getElementById('game')!.append(this.root);
  }

  get isOpen(): boolean {
    return this.shown !== null;
  }

  /** 화면 점으로 나타낸 높이 */
  get height(): number {
    return this.root.offsetHeight;
  }

  /** 화면 점으로 나타낸 오른쪽 끝 */
  get right(): number {
    return this.root.offsetLeft + this.root.offsetWidth;
  }

  /** 보이는 일이 바뀌었으면 true */
  update(visible: boolean): boolean {
    const step = visible ? this.steps.current : null;
    if (step === this.shown) return false;
    this.shown = step;
    this.root.classList.toggle('open', step !== null);
    if (!step) {
      this.root.replaceChildren();
      return true;
    }
    const { title, text, keys } = STEP_TEXT[step];
    const press = (id: string, label: string, run: () => void, main = false) => h('button', {
      id, class: main ? 'main' : '',
      onClick: (e) => {
        // 키보드의 Space가 단추를 다시 누르지 않게 한다.
        (e.currentTarget as HTMLElement).blur();
        run();
      },
    }, label);
    const open = OPEN[step];
    this.root.replaceChildren(
      h('b', {}, h('small', {}, `첫걸음 ${this.steps.number}/${this.steps.list.length}`), title),
      h('p', {}, (!this.touch && keys) || text),
      h('div', {}, open && press('step-go', open, () => this.go(step), true), press('step-skip', '넘기기', () => this.skip(step)), press('step-stop', '그만 보기', () => this.onStop())),
    );
    return true;
  }

  /** x와 y는 화면 점 */
  place(x: number, y: number): void {
    Object.assign(this.root.style, { left: `${x}px`, top: `${y}px` });
  }

  destroy(): void {
    this.root.remove();
  }

  private skip(step: StepId): void {
    if (this.steps.mark(step)) this.onStop();
  }
}
