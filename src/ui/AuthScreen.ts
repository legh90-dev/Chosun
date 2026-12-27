import { AUTH_TEXT, goodId, goodPassword, problemOf, type AuthValues } from './authRules';
import { CLASS_ART, HANYANG, figureImage } from './classic/art';
import { applyFit, fitTo, followKeyboard } from './classic/fit';
import { gameBackground, gameButton, gameInput, gameLogo, gamePanel, gamePlaque } from './classic/parts';
import { h } from './menu/dom';
import './auth.css';

/** 가입할 때 보여 주는 안내. 게임이 실제로 하는 것만 적는다. 법률 검토를 거친 약관이 아니다 */
const TERMS: readonly [string, string][] = [
  ['이용 안내', '지인끼리 시험하며 만드는 무료 게임입니다. 점검이나 오류로 멈출 수 있고 내용과 수치가 바뀔 수 있습니다. 프로그램으로 게임을 조작하거나 남에게 피해를 주면 이용이 정지될 수 있습니다.'],
  ['개인정보 안내', '아이디와, 되돌려 읽을 수 없게 바꾼 비밀번호를 저장합니다. 캐릭터와 진행 기록, 게시판과 거래에 남긴 내용도 저장합니다. 가입이 한곳에서 몰리는 것을 막으려고 접속한 곳을 알아볼 수 없는 값으로 바꾸어 씁니다. 이름, 이메일, 전화번호는 받지 않습니다.'],
];

export interface AuthOptions {
  joining?: boolean;
  notice?: string;
  /** 보낸 뒤 실패했으면 까닭을 돌려준다. toLogin이면 로그인 화면으로 바꾼다. 성공했으면 null을 돌려주고 destroy를 부른다 */
  onSubmit: (values: AuthValues, joining: boolean) => Promise<{ text: string; toLogin?: boolean } | null>;
  /** 서버가 없는 시험판에서 화면만 살펴볼 때. 닫을 수 있고, 진짜 인증이 아님을 늘 밝힌다 */
  trial?: { note: string; onClose: () => void };
}

/** 로그인과 가입 화면. 보여 주고 입력받기만 하며, 인증은 onSubmit을 준 쪽이 한다. 이 파일은 서버를 모른다. */
export class AuthScreen {
  private readonly root = h('div', { class: 'classic' });
  private readonly stage = h('div', { class: 'stage' });
  private joining: boolean;
  private busy = false;
  private agreed = false;
  private notice: string;
  /** 화면을 바꿔도 적은 것이 남는다 */
  private readonly typed: AuthValues = { id: '', password: '', again: '' };
  private readonly unfollow: () => void;

  constructor(parent: HTMLElement, private readonly options: AuthOptions) {
    this.joining = options.joining ?? false;
    this.notice = options.notice ?? '';
    this.root.id = 'login';
    this.root.append(gameBackground(HANYANG), this.stage);
    for (const type of ['keydown', 'keyup', 'keypress', 'mousedown', 'touchstart', 'pointerdown']) this.root.addEventListener(type, (e) => e.stopPropagation(), { passive: true });
    parent.append(this.root);
    this.unfollow = followKeyboard(this.root, () => this.layout());
    this.layout();
    this.render();
  }

  destroy(): void {
    this.unfollow();
    this.root.remove();
  }

  private layout(): void {
    applyFit(this.stage, fitTo(this.root.clientWidth, this.root.clientHeight, { min: 1, max: 1.6 }));
  }

  private input(key: keyof AuthValues, label: string, hint: string | null, attributes: Partial<HTMLInputElement>, good?: () => boolean): HTMLElement {
    const tip = hint ? h('span', { class: 'gc-hint' }, hint) : null;
    const mark = () => tip && good && tip.classList.toggle('ok', good());
    const field = gameInput({
      id: `login-${key}`, label, icon: key === 'id' ? 'person' : 'lock', hint: tip,
      attributes: { value: this.typed[key], name: key, disabled: this.busy, ...attributes },
      onInput: (value) => {
        this.typed[key] = value;
        this.root.querySelectorAll('[aria-invalid]').forEach((e) => e.removeAttribute('aria-invalid'));
        mark();
        this.markAgain?.();
      },
    });
    mark();
    return field;
  }
  /** 비밀번호를 고치면 확인 칸의 표시도 바꾼다 */
  private markAgain: (() => void) | null = null;

  private render(): void {
    const { joining, busy, typed } = this;
    const turn = () => {
      this.joining = !joining;
      this.notice = '';
      this.render();
    };
    const title = joining ? '회원가입' : '로그인';
    const warn = h('p', { id: 'login-warn', class: 'warn' }, this.notice);
    warn.setAttribute('role', 'alert');
    const ok = gameButton({ id: 'login-ok', kind: 'main', submit: true, disabled: busy }, busy ? '확인하고 있습니다' : joining ? '가입하기' : '로그인');
    this.markAgain = null;
    const rows: (HTMLElement | false)[] = [];
    if (joining) {
      const again = this.input('again', '비밀번호 확인', '같은 비밀번호를 한 번 더', { type: 'password', autocomplete: 'new-password', maxLength: 64 }, () => typed.again !== '' && typed.again === typed.password);
      this.markAgain = () => again.querySelector('.gc-hint')!.classList.toggle('ok', typed.again !== '' && typed.again === typed.password);
      rows.push(
        h('p', { class: 'dim lead' }, '누구나 무료로 가입할 수 있습니다. 아이디와 비밀번호만 정하면 됩니다.'),
        this.input('id', '아이디', '영문 소문자, 숫자, 밑줄로 4~16자', { autocomplete: 'username', maxLength: 16 }, () => goodId(typed.id)),
        this.input('password', '비밀번호', '8자 이상, 아이디와 다르게', { type: 'password', autocomplete: 'new-password', maxLength: 64 }, () => goodPassword(typed.password)),
        again, this.consent(), h('p', { class: 'dim lose' }, '비밀번호를 잊으면 스스로 찾을 수 없으니 꼭 기억해 두세요. 다른 곳에서 쓰는 비밀번호는 쓰지 마세요.'),
        warn, h('div', { class: 'row' }, gameButton({ id: 'login-other', disabled: busy, onClick: turn }, '취소'), ok), h('p', { class: 'dim swap' }, '이미 계정이 있으면 취소를 눌러 로그인하세요.'));
    } else {
      const other = h('button', { id: 'login-other', class: 'gc-link', disabled: busy, onClick: turn }, '회원가입');
      other.type = 'button';
      rows.push(
        this.input('id', '아이디', null, { autocomplete: 'username', maxLength: 16 }),
        this.input('password', '비밀번호', null, { type: 'password', autocomplete: 'current-password', maxLength: 64 }),
        warn, ok, h('p', { class: 'swap' }, '처음 오셨나요? ', other), h('p', { class: 'dim lose' }, '비밀번호 찾기는 아직 없습니다. 꼭 기억해 두세요.'));
    }
    const form = h('form', {}, ...rows);
    form.noValidate = true;
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      void this.submit();
    });
    const panel = gamePanel({ class: joining ? 'auth join' : 'auth', tone: joining ? 'paper' : 'dark' }, gamePlaque(title, 'h2'), form);
    const figure = joining && CLASS_ART.archer ? h('div', { class: 'guest' }, figureImage('archer')) : null;
    this.stage.classList.toggle('joining', joining);
    this.stage.replaceChildren(...[this.trialBar(), h('div', { class: 'middle' }, h('h1', { class: 'brand' }, gameLogo()), figure, panel)].filter((e) => e !== null));
  }

  private consent(): HTMLElement {
    const box = h('button', { id: 'login-agree', class: 'gc-check', disabled: this.busy }, h('i'), h('span', {}, '이용 안내와 개인정보 안내에 동의합니다'));
    box.type = 'button';
    box.setAttribute('role', 'checkbox');
    box.setAttribute('aria-checked', String(this.agreed));
    box.addEventListener('click', () => {
      this.agreed = !this.agreed;
      box.setAttribute('aria-checked', String(this.agreed));
    });
    const read = h('button', { id: 'login-terms', class: 'gc-link', onClick: () => this.showTerms() }, '안내 읽기');
    read.type = 'button';
    return h('div', { class: 'consent' }, box, read);
  }

  private showTerms(): void {
    const close = () => {
      dialog.remove();
      this.root.querySelector<HTMLElement>('[data-id="login-terms"]')?.focus();
    };
    const ok = gameButton({ id: 'terms-close', kind: 'main', onClick: close }, '확인');
    const dialog = h('div', { id: 'terms', class: 'terms' }, gamePanel({ tone: 'paper' }, h('div', { class: 'text' }, ...TERMS.flatMap(([title, text]) => [h('h3', {}, title), h('p', {}, text)])), ok));
    this.stage.append(dialog);
    ok.focus();
  }

  /** 시험판에서만 보이는 줄. 확인 중과 오류의 모양을 눌러 볼 수 있다 */
  private trialBar(): HTMLElement | null {
    const { trial } = this.options;
    if (!trial) return null;
    const show = (id: string, text: string, act: () => void) => {
      const button = h('button', { id, onClick: () => { act(); this.render(); } }, text);
      button.type = 'button';
      return button;
    };
    return h('div', { id: 'trial', class: 'trial' }, h('p', { id: 'trial-note' }, `${trial.note} 화면 모양만 확인하는 곳이며 적은 내용은 어디에도 보내거나 저장하지 않습니다.`),
      h('div', {}, h('span', {}, '모양 보기'),
        show('trial-idle', '기본', () => { this.busy = false; this.notice = ''; }), show('trial-busy', '확인 중', () => { this.busy = true; this.notice = ''; }), show('trial-error', '오류', () => { this.busy = false; this.notice = '오류가 나면 이 자리에 까닭이 보입니다 (예시)'; }),
        h('button', { id: 'trial-close', onClick: trial.onClose }, '닫기')));
  }

  private async submit(): Promise<void> {
    if (this.busy) return;
    const problem = problemOf(this.typed, this.joining, this.agreed);
    if (problem) return this.fail(AUTH_TEXT[problem], problem === 'same' ? 'password' : problem === 'empty' ? (this.typed.id.trim() ? 'password' : 'id') : problem);
    this.busy = true;
    this.notice = '';
    this.render();
    const failed = await this.options.onSubmit({ ...this.typed }, this.joining);
    if (!failed) return;
    if (failed.toLogin) this.joining = false;
    this.busy = false;
    this.fail(failed.text);
  }

  private fail(text: string, key?: string): void {
    this.notice = text;
    this.render();
    const field = key && this.root.querySelector<HTMLElement>(`[data-id="login-${key}"]`);
    if (!field) return;
    if (field instanceof HTMLInputElement) field.setAttribute('aria-invalid', 'true');
    field.focus({ preventScroll: true });
  }
}
