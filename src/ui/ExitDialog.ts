import { gameButton, gamePanel } from './classic/parts';
import { h } from './menu/dom';
import './exitDialog.css';

/** left는 저장을 확인하고 나간 것, busy는 다른 저장이나 이동이 끝나지 않은 것, volatile은 저장할 수 없는 브라우저 */
export type ExitResult = 'left' | 'failed' | 'busy' | 'volatile';

/** 뒤로가기를 눌렀을 때의 종료 확인 창. 저장이 확인되어야만 게임을 떠난다. */
export class ExitDialog {
  private root: HTMLElement | null = null;
  private saving = false;

  constructor(
    /** 저장하고 나간다. 저장이 확인될 때까지 끝나지 않는다 */
    private readonly leave: () => Promise<ExitResult>,
    /** 창이 열려 있는 동안 게임을 멈춘다 */
    private readonly onToggle: (open: boolean) => void,
    private readonly remote: boolean,
  ) {}

  get isOpen(): boolean {
    return this.root !== null;
  }

  open(): void {
    if (this.root) return;
    this.root = h('div', { class: 'classic' });
    this.root.id = 'exit-dialog';
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-modal', 'true');
    // 뒤의 게임이 누름을 가져가지 않게 한다.
    for (const type of ['mousedown', 'touchstart', 'pointerdown']) this.root.addEventListener(type, (e) => e.stopPropagation(), { passive: true });
    window.addEventListener('keydown', this.keys, { capture: true });
    document.getElementById('game')!.append(this.root);
    this.onToggle(true);
    this.render();
  }

  close(): void {
    if (this.saving) return;
    if (!this.root) return;
    this.remove();
    this.onToggle(false);
  }

  destroy(): void {
    this.remove();
  }

  private remove(): void {
    window.removeEventListener('keydown', this.keys, { capture: true });
    this.root?.remove();
    this.root = null;
  }

  /** 열려 있는 동안에는 게임의 단축키가 듣지 않는다. Tab과 Enter로 단추를 고르는 것은 브라우저가 맡으므로 그대로 된다 */
  private readonly keys = (e: KeyboardEvent): void => {
    e.stopPropagation();
    if (e.key === 'Escape') this.close();
  };

  private render(warning = ''): void {
    const { saving, remote } = this;
    const stay = gameButton({ id: 'exit-stay', disabled: saving, onClick: () => this.close() }, '계속하기');
    this.root!.replaceChildren(gamePanel({},
      h('h2', { class: 'gc-title' }, '게임을 종료할까요?'),
      h('p', { id: 'exit-text' }, saving ? `${remote ? '서버에 ' : ''}저장하고 있습니다. 창을 닫지 마세요.` : '저장한 뒤 캐릭터 선택 화면으로 나갑니다.'),
      h('p', { id: 'exit-warn', class: 'warn' }, warning),
      h('div', { class: 'row' }, stay, gameButton({ id: 'exit-save', kind: 'main', disabled: saving, onClick: () => void this.save() }, saving ? '저장 중' : '저장하고 종료')),
    ));
    this.root!.querySelector('[data-id="exit-warn"]')!.setAttribute('role', 'alert');
    if (!saving) stay.focus({ preventScroll: true });
  }

  private async save(): Promise<void> {
    if (this.saving) return;
    this.saving = true;
    this.render();
    const result = await this.leave().catch((e: unknown): ExitResult => {
      console.error(e);
      return 'failed';
    });
    this.saving = false;
    // 나갔으면 화면과 함께 이미 치워졌다.
    if (result === 'left' || !this.root) return;
    this.render({
      failed: this.remote ? '서버에 저장하지 못해 종료하지 않았습니다. 인터넷 연결을 확인하고 다시 눌러 주세요.' : '저장하지 못해 종료하지 않았습니다. 브라우저의 저장 공간을 확인해 주세요.',
      busy: '다른 저장이나 이동이 끝나지 않아 종료하지 않았습니다. 잠시 뒤에 다시 눌러 주세요.',
      volatile: '이 브라우저가 저장을 막고 있어 종료하지 않았습니다. 창을 닫으면 진행 상황이 사라집니다.',
    }[result]);
  }
}
