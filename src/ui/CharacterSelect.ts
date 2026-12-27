import { CLASSES, CLASS_IDS, isPlayable, type ClassId } from '../data/classes';
import { PREVIEW, PREVIEW_NOTE } from '../data/features';
import { STAT_LABEL, combatPower, formatStat, type Stats } from '../data/stats';
import { zoneDef } from '../data/zones';
import { MAX_CHARACTERS, type CharacterInfo, type Conversion, type CharacterActions, type CreateResult, type ImportResult, type Roster } from '../systems/roster';
import { AuthScreen } from './AuthScreen';
import { CLASS_ART, HANYANG, figureImage, preloadFigures } from './classic/art';
import { applyFit, fitTo, followKeyboard } from './classic/fit';
import { characterInfoPanel, characterSlot, gameBackground, gameButton, gamePanel, gamePlaque, paint, type Bar } from './classic/parts';
import { statFill } from './classic/statFill';
import { h } from './menu/dom';
import './select.css';

const NAME_FAIL: Record<Exclude<CreateResult, { ok: true }>['reason'], string> = {
  name: '이름은 한글, 영문, 숫자로 2~10자여야 합니다', duplicate: '이미 쓰고 있는 이름입니다', full: '빈 슬롯이 없습니다',
  class: '아직 고를 수 없는 직업입니다', server: '서버에 저장하지 못했습니다. 인터넷 연결을 확인하고 다시 해 주세요', storage: '저장하지 못했습니다. 브라우저의 저장 공간을 확인해 주세요',
};
/** 지우기 전에 직접 입력해야 하는 말 */
const DELETE_WORD = '삭제';
const REVERT_WORD = '되돌리기';
/** 새 체계의 끝에 해당하는 옛 레벨. 이보다 높던 캐릭터만 기본 능력치가 준다 */
const OLD_TOP_LEVEL = 100;
/** 막대로 보이는 능력치와, 글자로만 보이는 능력치 */
const BAR_STATS = ['attack', 'defense', 'maxHp', 'maxMp'] as const;
const TEXT_STATS = ['critChance', 'evasion'] as const;
const BAD_STATUS = {
  missing: '기록이 없습니다', broken: '기록이 상해 읽을 수 없습니다. 기록은 지우지 않고 그대로 두었습니다',
  newer: '더 새로운 버전의 게임에서 저장한 기록입니다. 게임을 새로 고쳐 주세요',
} as const;

/** 보유 캐릭터의 목록과 만들기, 이름 바꾸기, 삭제. 규칙은 모두 Roster가 정하고 여기서는 보여 주기만 한다. */
export class CharacterSelect {
  private readonly root = h('div', { class: 'classic' });
  private readonly back = gameBackground(HANYANG);
  private readonly stage = h('div', { class: 'stage' });
  private list: CharacterInfo[] = [];
  private picked: string | null;
  /** 만들기 화면이면 고른 직업 */
  private making: ClassId | null = null;
  private typed = '';
  private warning = '';
  private dialog: HTMLElement | null = null;
  private started = false;
  /** 시험판에서 모양만 보는 로그인 화면 */
  private trial: AuthScreen | null = null;
  private readonly unfollow: () => void;
  /** 서버의 답을 기다리는 중. 두 번 눌러도 한 번만 보낸다 */
  private working = false;

  constructor(
    private readonly roster: Roster,
    private readonly news: { imported: ImportResult; converted: Conversion[]; notice?: string; farewell?: boolean },
    private readonly onStart: (id: string) => void,
    private readonly actions: CharacterActions = roster,
    /** 온라인에서 제목 줄에 보일 계정과 로그아웃 */
    private readonly account: { loginId: string; signOut: () => void } | null = null,
  ) {
    this.root.id = 'select';
    this.root.append(this.back, this.stage);
    // 게임이 글자를 단축키로 받거나 누름을 가져가지 않게 한다.
    for (const type of ['keydown', 'keyup', 'keypress', 'mousedown', 'touchstart', 'pointerdown']) this.root.addEventListener(type, (e) => e.stopPropagation(), { passive: true });
    document.getElementById('game')!.append(this.root);
    preloadFigures();
    this.picked = roster.last;
    this.unfollow = followKeyboard(this.root, () => this.layout());
    this.layout();
    this.refresh();
    if (this.list.length === 0 && !this.canRestore) this.startMaking();
    this.root.querySelector<HTMLElement>('[data-id="start"]')?.focus({ preventScroll: true });
  }

  destroy(): void {
    this.unfollow();
    this.trial?.destroy();
    this.root.remove();
  }

  /** 작은 화면에서도 글자와 단추가 너무 작아지지 않게 배율에 아래쪽 한계를 둔다. */
  layout(): void {
    applyFit(this.stage, fitTo(this.root.clientWidth, this.root.clientHeight, { min: 0.78, max: 1.8 }));
  }

  private get canRestore(): boolean {
    return this.news.imported === 'failed' || this.roster.canRestoreLegacy;
  }

  private refresh(): void {
    this.list = this.roster.list();
    if (!this.list.some((c) => c.id === this.picked)) this.picked = this.list[0]?.id ?? null;
    this.render();
  }

  private render(): void {
    const { making, account } = this;
    const scroll = this.stage.querySelector('.list')?.scrollTop ?? 0;
    const picked = this.list.find((c) => c.id === this.picked);
    const classId = making ?? picked?.classId ?? null;
    paint(this.back, (classId && CLASS_ART[classId]?.yard) ?? HANYANG);
    const figure = classId && figureImage(classId);
    this.stage.replaceChildren(
      h('header', {},
        h('span', { class: 'count' }, '보유 캐릭터 ', h('b', { id: 'slots' }, `${this.list.length} / ${MAX_CHARACTERS}`)),
        gamePlaque(making ? '새 캐릭터' : '캐릭터 선택'),
        h('span', { class: 'account' }, account && h('span', {}, account.loginId), account && gameButton({ id: 'sign-out', kind: 'small', onClick: account.signOut }, '로그아웃'),
          PREVIEW && gameButton({ id: 'preview-login', kind: 'small', onClick: () => this.showTrial() }, '로그인 · 회원가입'))),
      h('div', { class: 'notices' }, ...this.notices()),
      h('div', { class: 'cols' },
        h('div', { class: 'list' }, ...(making ? this.classSlots(making) : this.characterSlots())),
        h('div', { class: 'figure' }, figure),
        making ? this.classPanel(making) : picked ? this.characterPanel(picked) : gamePanel({ class: 'gc-info card' }, h('div', { class: 'detail' }, h('p', { class: 'dim' }, '아직 캐릭터가 없습니다.')))),
      h('div', { class: 'actions' }, ...(making ? this.makeActions(making) : this.listActions(picked))),
    );
    if (this.dialog) this.stage.append(this.dialog);
    this.stage.querySelector('.list')!.scrollTop = scroll;
  }

  /** 시험판에는 서버가 없다. 로그인과 가입 화면의 모양만 보여 주고, 눌러도 안내만 나온다 */
  private showTrial(): void {
    const onClose = () => {
      this.trial?.destroy();
      this.trial = null;
      this.root.querySelector<HTMLElement>('[data-id="preview-login"]')?.focus();
    };
    this.trial = new AuthScreen(this.root.parentElement!, { trial: { note: PREVIEW_NOTE, onClose }, onSubmit: async () => ({ text: PREVIEW_NOTE }) });
  }

  private notices(): HTMLElement[] {
    const { roster, news } = this;
    const out: HTMLElement[] = [];
    const add = (id: string, text: string, good = false, button: HTMLElement | null = null) => out.push(h('div', { id, class: `notice${good ? ' good' : ''}` }, h('span', {}, text), button));
    if (PREVIEW) add('preview', `${PREVIEW_NOTE} 여기서 만든 캐릭터는 이 브라우저에만 남으며 실제 계정과 관계없습니다.`);
    if (news.farewell) add('farewell', '저장되었습니다. 안전하게 게임을 종료할 수 있습니다. 브라우저 탭은 직접 닫아 주세요.', true);
    if (news.notice) add('notice', news.notice);
    if (news.imported === 'done') add('imported', '이전 버전의 궁수를 첫 번째 캐릭터로 옮겼습니다. 원래 기록도 그대로 보관합니다.', true);
    if (news.imported === 'partial') add('imported', '이전 버전의 궁수를 옮겼지만 이번 버전이 모르는 항목은 옮기지 못했습니다. 원래 기록은 그대로 보관합니다.');
    if (news.imported === 'failed') {
      add('import-failed', '이전 버전의 궁수를 옮기지 못했습니다. 원래 기록은 그대로 있습니다.', false, h('button', { id: 'retry', onClick: () => { news.imported = roster.importLegacy(); this.refresh(); } }, '다시 옮기기'));
    } else if (roster.canRestoreLegacy) {
      add('restorable', '이전 버전의 궁수 기록이 남아 있어 되살릴 수 있습니다.', false, h('button', { id: 'restore', onClick: () => { news.imported = roster.restoreLegacy(); this.picked = roster.last; this.making = null; this.refresh(); } }, '궁수 되살리기'));
    }
    const done = news.converted.filter((c) => c.result === 'done');
    const failed = news.converted.filter((c) => c.result === 'failed');
    if (done.length > 0) {
      add('converted', `최고 레벨이 1,000으로 늘어 레벨을 새 기준으로 옮겼습니다: ${done.map((c) => `${c.name} ${c.from} → ${c.to}`).join(', ')}. 장비와 소지품은 그대로이며, 레벨만큼의 스텟 포인트를 캐릭터 창에서 투자할 수 있습니다. 옮기기 전의 기록도 보관합니다.`, true);
    }
    const capped = done.filter((c) => c.from > OLD_TOP_LEVEL);
    if (capped.length > 0) add('capped', `${capped.map((c) => c.name).join(', ')}: 새 최고 레벨을 넘는 기록이라 1,000레벨로 맞췄습니다. 기본 능력치가 줄었습니다.`);
    if (failed.length > 0) {
      add('convert-failed', `${failed.map((c) => c.name).join(', ')}: 새 레벨로 옮기지 못했습니다. 원래 기록은 그대로 있습니다. 브라우저의 저장 공간을 확인해 주세요.`, false,
        h('button', { id: 'convert-retry', onClick: () => { news.converted = roster.convertLevels(); this.refresh(); } }, '다시 옮기기'));
    }
    if (!roster.persistent) add('volatile', '이 브라우저가 저장을 막고 있어, 게임을 닫으면 캐릭터와 진행 상황이 사라집니다.');
    return out;
  }

  // --- 목록 ---

  private characterSlots(): HTMLElement[] {
    const { last } = this.roster;
    const used = this.list.map((c) => {
      const cls = c.classId && CLASSES[c.classId];
      return characterSlot({
        id: `char-${c.id}`, classId: c.classId, letter: '?', name: c.name, mark: c.id === last && '최근', picked: c.id === this.picked,
        detail: cls ? `Lv.${c.level} ${cls.name}, ${zoneDef(c.zone).name}` : BAD_STATUS[c.status as keyof typeof BAD_STATUS], onClick: () => { this.picked = c.id; this.render(); },
      });
    });
    const free = Array.from({ length: Math.max(0, MAX_CHARACTERS - this.list.length) }, (_, i) =>
      characterSlot({ id: `empty-${i + 1}`, classId: null, letter: '+', name: '빈 슬롯', detail: '눌러서 캐릭터 생성', empty: true, onClick: () => this.startMaking() }));
    return [...used, ...free];
  }

  private bars(level: number, stats: Stats): Bar[] {
    return BAR_STATS.map((key) => ({ label: STAT_LABEL[key], value: Number(formatStat(key, stats[key])).toLocaleString(), fill: statFill(key, stats[key], level) }));
  }

  private characterPanel(c: CharacterInfo): HTMLElement {
    const cls = c.classId && CLASSES[c.classId];
    const revert = c.originalLevel !== null && gameButton({ id: 'revert', kind: 'small', onClick: () => this.askRevert(c) }, '옮기기 전으로');
    if (!cls?.playable || !c.stats) return characterInfoPanel({ heading: h('h2', {}, c.name) }, h('p', { class: 'warn' }, BAD_STATUS[c.status as keyof typeof BAD_STATUS]), revert);
    const { stats } = c;
    const facts: [string, string][] = [
      ['전투력', combatPower(stats).toLocaleString()], ['골드', `${c.gold.toLocaleString()}냥`], ...(c.points > 0 ? [['남은 스텟 포인트', c.points.toLocaleString()] as [string, string]] : []),
      ...TEXT_STATS.map((k): [string, string] => [STAT_LABEL[k], formatStat(k, stats[k])]), ['있는 곳', zoneDef(c.zone).name],
      ...(c.savedAt > 0 ? [['마지막 저장', new Date(c.savedAt).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit' })] as [string, string]] : []),
    ];
    const heading = h('div', { class: 'who' }, h('h2', { id: 'picked-name' }, c.name), h('p', { style: `color:${cls.look.color}` }, `Lv.${c.level} ${cls.name}`),
      c.status === 'recovered' && h('p', { class: 'warn' }, '마지막 기록이 상해 바로 전 기록으로 시작합니다'));
    return characterInfoPanel({ heading, description: cls.description, bars: this.bars(c.level, stats), facts },
      h('div', { class: 'more' }, gameButton({ id: 'rename', kind: 'small', onClick: () => this.askName(c) }, '이름 바꾸기'), revert));
  }

  private listActions(c: CharacterInfo | undefined): HTMLElement[] {
    const { full } = this.roster;
    // 캐릭터가 없으면 만드는 단추만 둔다.
    if (!c) return [gameButton({ id: 'new', kind: 'main', onClick: () => this.startMaking() }, '캐릭터 생성')];
    const start = gameButton({ id: 'start', kind: 'main', disabled: !c.stats, onClick: () => this.start(c.id) }, '게임 시작');
    return [gameButton({ id: 'delete', kind: 'danger', onClick: () => this.askDelete(c) }, '캐릭터 삭제'), start,
      gameButton({ id: 'new', disabled: full, onClick: () => this.startMaking() }, full ? '빈 슬롯 없음' : '캐릭터 생성')];
  }

  private start(id: string): void {
    if (this.started) return;
    this.started = true;
    this.onStart(id);
  }

  // --- 만들기 ---

  private startMaking(): void {
    this.making = 'swordsman';
    if (this.list.length === 0) this.making = 'archer';
    this.typed = '';
    this.warning = '';
    this.render();
  }

  private classSlots(id: ClassId): HTMLElement[] {
    return CLASS_IDS.map((each) => {
      const cls = CLASSES[each];
      return characterSlot({ id: `class-${each}`, classId: each, name: cls.name, detail: cls.title, mark: !cls.playable && '준비 중', picked: each === id, disabled: !isPlayable(each), onClick: () => { this.making = each; this.render(); } });
    });
  }

  private classPanel(id: ClassId): HTMLElement {
    const cls = CLASSES[id];
    if (!cls.playable) return characterInfoPanel({ heading: h('h2', {}, cls.name), description: cls.description });
    const input = h('input', { id: 'name' });
    Object.assign(input, { type: 'text', value: this.typed, maxLength: 10, placeholder: '이름 (2~10자)', autocomplete: 'off', spellcheck: false });
    input.setAttribute('aria-label', '캐릭터 이름');
    input.addEventListener('input', () => (this.typed = input.value));
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.isComposing) void this.make(id);
    });
    const first = cls.stats(1);
    return characterInfoPanel({ heading: h('h2', { style: `color:${cls.look.color}` }, cls.name), description: cls.description, bars: this.bars(1, first), facts: TEXT_STATS.map((k) => [STAT_LABEL[k], formatStat(k, first[k])]) },
      h('div', { class: 'naming' }, input, h('p', { id: 'name-warn', class: 'warn' }, this.warning)));
  }

  private makeActions(id: ClassId): HTMLElement[] {
    const back = this.list.length > 0 && gameButton({ id: 'cancel', onClick: () => { this.making = null; this.render(); } }, '돌아가기');
    return [...(back ? [back] : []), gameButton({ id: 'make', kind: 'main', onClick: () => void this.make(id) }, '만들기')];
  }

  private async make(classId: ClassId): Promise<void> {
    if (this.working) return;
    this.working = true;
    const answer = this.actions.create(this.typed, classId);
    // 기기에 저장할 때는 기다리지 않고 바로 이어 간다.
    const result = answer instanceof Promise ? await answer : answer;
    this.working = false;
    if (!result.ok) {
      this.warning = NAME_FAIL[result.reason];
      this.render();
      this.stage.querySelector<HTMLInputElement>('[data-id="name"]')?.focus();
      return;
    }
    this.making = null;
    this.picked = result.id;
    this.refresh();
  }

  // --- 확인 창 ---

  /** 글자를 입력받는 창. act가 문장을 돌려주면 그 문장을 보여 주고 닫지 않는다. */
  private prompt(title: string, body: HTMLElement[], value: string, verb: string, act: (text: string) => string | null | Promise<string | null>): void {
    const input = h('input', { id: 'answer' });
    Object.assign(input, { type: 'text', value, maxLength: 10, autocomplete: 'off', spellcheck: false });
    input.setAttribute('aria-label', title);
    const warn = h('p', { id: 'dialog-warn', class: 'warn' });
    const cancel = gameButton({ id: 'dialog-cancel', onClick: () => this.closeDialog() }, '취소');
    const ok = gameButton({ id: 'dialog-ok', kind: 'main', submit: true }, verb);
    const form = h('form', {}, h('h2', { class: 'gc-title' }, title), ...body, input, warn, h('div', { class: 'row' }, cancel, ok));
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (this.working) return;
      this.working = true;
      const answer = act(input.value.trim());
      const failed = answer instanceof Promise ? await answer : answer;
      this.working = false;
      if (failed !== null) {
        warn.textContent = failed;
        return;
      }
      this.dialog = null;
      this.refresh();
    });
    this.dialog = h('div', { id: 'dialog', class: 'dialog' }, gamePanel({}, form));
    this.stage.append(this.dialog);
    input.focus();
  }

  private closeDialog(): void {
    this.dialog?.remove();
    this.dialog = null;
  }

  private askName(c: CharacterInfo): void {
    this.prompt('이름 바꾸기', [h('p', { class: 'dim' }, '한글, 영문, 숫자로 2~10자')], c.name, '바꾸기', async (text) => {
      const result = await this.actions.rename(c.id, text);
      return result === 'ok' ? null : NAME_FAIL[result];
    });
  }

  private askRevert(c: CharacterInfo): void {
    this.prompt('레벨을 옮기기 전으로 되돌리기', [
      h('p', {}, `보관해 둔 옛 ${c.originalLevel}레벨의 기록에서 다시 옮깁니다.`), h('p', { class: 'warn' }, '레벨을 옮긴 뒤에 얻은 경험치, 아이템, 골드, 스텟 투자는 사라집니다.'), h('p', { class: 'dim' }, `되돌리려면 아래에 '${REVERT_WORD}'라고 입력하세요.`),
    ], '', '되돌리기', (text) => {
      if (text !== REVERT_WORD) return `'${REVERT_WORD}'라고 정확히 입력해야 합니다`;
      return this.roster.revertToOriginal(c.id) ? null : NAME_FAIL.storage;
    });
  }

  private askDelete(c: CharacterInfo): void {
    const who = c.classId ? `${c.name} (Lv.${c.level} ${CLASSES[c.classId].name})` : c.name;
    this.prompt('캐릭터 삭제', [
      h('p', {}, who), h('p', { class: 'warn' }, '레벨, 장비, 아이템, 골드, 무공이 모두 사라지며 되돌릴 수 없습니다.'), h('p', { class: 'dim' }, `지우려면 아래에 '${DELETE_WORD}'라고 입력하세요.`),
    ], '', '삭제', async (text) => {
      if (text !== DELETE_WORD) return `'${DELETE_WORD}'라고 정확히 입력해야 지워집니다`;
      return (await this.actions.remove(c.id)) ? null : this.actions === this.roster ? NAME_FAIL.storage : NAME_FAIL.server;
    });
  }
}
