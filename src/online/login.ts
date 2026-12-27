import type Phaser from 'phaser';
import { h } from '../ui/menu/dom';
import '../ui/select.css';
import { Api, ApiError, type ApiConfig } from './api';
import { OnlineGame } from './OnlineGame';
import type { LostReason } from './PlayLink';

const FAIL: Record<string, string> = {
  wrong: '아이디나 비밀번호가 맞지 않습니다', busy: '시도가 너무 많습니다. 10분쯤 뒤에 다시 해 주세요', network: '서버에 연결하지 못했습니다. 인터넷 연결을 확인해 주세요',
  not_member: '가입이 끝나지 않은 계정입니다. 10분 뒤에 같은 아이디로 다시 가입해 주세요', suspended: '이용이 정지된 계정입니다. 게임 운영자에게 문의해 주세요', signed_out: '다시 로그인해 주세요',
  id: '아이디는 영문 소문자, 숫자, 밑줄로 4~16자여야 합니다', password: '비밀번호는 8자 이상이어야 합니다. 너무 길거나 흔한 것은 쓸 수 없습니다', same: '아이디와 같은 비밀번호는 쓸 수 없습니다', later: '지금은 새로 가입하는 사람이 많습니다. 한 시간쯤 뒤에 다시 해 주세요',
  taken: '이미 쓰고 있는 아이디입니다. 다른 아이디를 정해 주세요', server: '서버에 문제가 생겼습니다. 잠시 뒤에 다시 해 주세요',
};
const failText = (e: unknown): string => FAIL[e instanceof ApiError ? e.code : 'server'] ?? FAIL.server;
const LOST: Record<LostReason, string> = {
  taken_over: '다른 기기나 창에서 이 캐릭터로 접속했습니다.', signed_out: '로그인이 끝났습니다. 다시 로그인해 주세요.', suspended: '이용이 정지된 계정입니다.',
  update: '게임이 새로워졌습니다. 진행은 저장했습니다. 다시 열면 새 버전으로 이어집니다.',
  missing: '이 캐릭터를 찾을 수 없습니다.', rejected: '서버가 진행 기록을 받지 않았습니다. 마지막으로 저장된 곳에서 다시 시작합니다.',
};
/** 저장이 이만큼 밀리면 알린다(ms). 잠깐 끊긴 것은 알리지 않는다 */
const WARN_AFTER = 8000;

/** 로그인 화면을 보여 주고, 로그인해 캐릭터를 불러올 때까지 기다린다. 지난 로그인이 살아 있으면 화면 없이 넘어간다. */
export async function login(game: Phaser.Game, config: ApiConfig, storage: Storage | null): Promise<OnlineGame> {
  const api = new Api(config, storage);
  let notice = '';
  if (api.signedIn) {
    try {
      return watch(game, await OnlineGame.start(api, storage));
    } catch (e) {
      if (e instanceof ApiError && e.code !== 'signed_out') notice = failText(e);
    }
  }
  return new Promise((resolve) => new LoginScreen(api, storage, notice, (online) => resolve(watch(game, online))));
}

/** 저장이 막히면 플레이하는 사람에게 알린다. */
function watch(game: Phaser.Game, online: OnlineGame): OnlineGame {
  const parent = document.getElementById('game')!;
  const wait = h('div', {}, '서버와 연결이 끊겨 저장을 기다리고 있습니다');
  wait.id = 'online-wait';
  let timer = 0;
  online.onConnection = (state) => {
    wait.textContent = state === 'paused' ? '서버와 연결이 끊겨 사냥을 멈췄습니다. 이어지면 저장하고 계속합니다' : '서버와 연결이 끊겨 저장을 기다리고 있습니다';
    if (state !== 'ok') timer ||= window.setTimeout(() => parent.append(wait), WARN_AFTER);
    else {
      clearTimeout(timer);
      timer = 0;
      wait.remove();
    }
  };
  online.onLost = (reason) => {
    game.loop.sleep();
    const box = h('div', {}, h('div', {}, h('div', {}, LOST[reason]), h('button', { id: 'reload', onClick: () => location.reload() }, '처음 화면으로')));
    box.id = 'online-lost';
    parent.append(box);
  };
  return online;
}

class LoginScreen {
  private readonly root = h('div');
  private readonly stage = h('div', { class: 'stage' });
  private joining: boolean;
  private busy = false;
  /** 화면을 바꿔도 적은 것이 남는다 */
  private readonly typed = { id: '', password: '', again: '' };
  private readonly onResize = () => this.layout();

  constructor(private readonly api: Api, private readonly storage: Storage | null, private notice: string, private readonly done: (online: OnlineGame) => void) {
    // 전에 보낸 초대 링크(#invite=코드)로 열면 바로 가입 화면을 보여 준다. 코드는 쓰지 않는다.
    this.joining = new URLSearchParams(location.hash.slice(1)).has('invite');
    this.root.id = 'login';
    this.root.append(this.stage);
    for (const type of ['keydown', 'keyup', 'keypress', 'mousedown', 'touchstart', 'pointerdown']) this.root.addEventListener(type, (e) => e.stopPropagation(), { passive: true });
    document.getElementById('game')!.append(this.root);
    window.addEventListener('resize', this.onResize);
    this.layout();
    this.render();
  }

  private layout(): void {
    const { clientWidth: w, clientHeight: height } = this.root.parentElement!;
    // 글자판이 올라와 화면이 낮아져도 글자가 작아지지 않게 하고, 넘치면 밀어서 본다.
    const k = Math.min(1.6, Math.max(1, Math.min(height / 720, w / 1100)));
    Object.assign(this.stage.style, { width: `${w / k}px`, height: `${height / k}px`, transform: `scale(${k})` });
    this.stage.classList.toggle('narrow', w < height);
    this.stage.classList.toggle('short', height / k < 600);
  }

  private field(key: keyof LoginScreen['typed'], label: string, attributes: Partial<HTMLInputElement>): HTMLElement {
    const input = h('input', { id: `login-${key}` });
    Object.assign(input, { type: 'text', spellcheck: false, value: this.typed[key], name: key, ...attributes });
    input.setAttribute('autocapitalize', 'none');
    input.addEventListener('input', () => (this.typed[key] = input.value));
    return h('label', {}, label, input);
  }

  private render(): void {
    const { joining } = this;
    const warn = h('p', { id: 'login-warn', class: 'warn' }, this.notice);
    const ok = h('button', { id: 'login-ok', class: 'main', disabled: this.busy }, this.busy ? '확인하고 있습니다' : joining ? '가입하고 시작' : '로그인');
    ok.type = 'submit';
    const other = h('button', { id: 'login-other', disabled: this.busy, onClick: () => { this.joining = !joining; this.notice = ''; this.render(); } }, joining ? '로그인으로' : '가입하기');
    other.type = 'button';
    const form = h('form', { class: joining ? 'wide' : '' },
      h('h2', {}, joining ? '가입' : '로그인'),
      joining && h('p', { class: 'dim' }, '누구나 무료로 가입할 수 있습니다. 아이디와 비밀번호만 정하면 됩니다.'),
      this.field('id', joining ? '아이디 (영문 소문자, 숫자 4~16자)' : '아이디', { autocomplete: 'username', maxLength: 16 }),
      this.field('password', joining ? '비밀번호 (8자 이상)' : '비밀번호', { type: 'password', autocomplete: joining ? 'new-password' : 'current-password', maxLength: 64 }),
      joining && this.field('again', '비밀번호 확인', { type: 'password', autocomplete: 'new-password', maxLength: 64 }),
      joining && h('p', { class: 'dim' }, '비밀번호를 잊으면 스스로 찾을 수 없으니 꼭 기억해 두세요. 다른 곳에서 쓰는 비밀번호는 쓰지 마세요.'),
      warn, h('div', { class: 'row' }, other, ok));
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!this.busy) void this.submit();
    });
    this.stage.replaceChildren(h('h1', {}, 'PROJECT CHOSUN'), form);
  }

  private async submit(): Promise<void> {
    const { password, again } = this.typed;
    const id = this.typed.id.trim().toLowerCase();
    const fail = (text: string) => {
      this.notice = text;
      this.busy = false;
      this.render();
    };
    if (this.joining && password !== again) return fail('두 비밀번호가 서로 다릅니다');
    this.busy = true;
    this.notice = '';
    this.render();
    try {
      if (this.joining) {
        const result = await this.api.signUp(id, password);
        if (result !== 'ok') return fail(FAIL[result] ?? FAIL.server);
        // 가입은 끝났으므로, 뒤이은 로그인이 끊겨도 가입 화면으로 돌아가지 않는다.
        this.joining = false;
      }
      await this.api.signIn(id, password);
      const online = await OnlineGame.start(this.api, this.storage);
      if (location.hash) history.replaceState(null, '', location.pathname + location.search);
      window.removeEventListener('resize', this.onResize);
      this.root.remove();
      this.done(online);
    } catch (e) {
      fail(failText(e));
    }
  }
}
