import type Phaser from 'phaser';
import type { UiKey } from '../assets/manifest/ui';
import { CLASSES, CLASS_IDS, isPlayable, type ClassId } from '../data/classes';
import { PREVIEW, PREVIEW_NOTE } from '../data/features';
import { STAT_LABEL, combatPower, formatStat, type Stats } from '../data/stats';
import { zoneDef } from '../data/zones';
import { MAX_CHARACTERS, type CharacterInfo, type Conversion, type CharacterActions, type CreateResult, type ImportResult, type Roster } from '../systems/roster';
import { iconUrl } from './icons';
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
const SHOWN_STATS: (keyof Stats)[] = ['maxHp', 'maxMp', 'attack', 'defense', 'critChance', 'evasion'];
const BAD_STATUS = {
  missing: '기록이 없습니다', broken: '기록이 상해 읽을 수 없습니다. 기록은 지우지 않고 그대로 두었습니다',
  newer: '더 새로운 버전의 게임에서 저장한 기록입니다. 게임을 새로 고쳐 주세요',
} as const;

/** 보유 캐릭터의 목록과 만들기, 이름 바꾸기, 삭제. 규칙은 모두 Roster가 정하고 여기서는 보여 주기만 한다. */
export class CharacterSelect {
  private readonly root = h('div');
  private readonly stage = h('div', { class: 'stage' });
  private list: CharacterInfo[] = [];
  private picked: string | null;
  /** 만들기 화면이면 고른 직업 */
  private making: ClassId | null = null;
  private typed = '';
  private warning = '';
  private dialog: HTMLElement | null = null;
  private started = false;
  /** 서버의 답을 기다리는 중. 두 번 눌러도 한 번만 보낸다 */
  private working = false;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly roster: Roster,
    private readonly news: { imported: ImportResult; converted: Conversion[]; notice?: string },
    private readonly onStart: (id: string) => void,
    private readonly actions: CharacterActions = roster,
    /** 온라인에서 제목 줄에 보일 계정과 로그아웃 */
    private readonly account: { loginId: string; signOut: () => void } | null = null,
  ) {
    this.root.id = 'select';
    this.root.append(this.stage);
    // 게임이 글자를 단축키로 받거나 누름을 가져가지 않게 한다.
    for (const type of ['keydown', 'keyup', 'keypress', 'mousedown', 'touchstart', 'pointerdown']) this.root.addEventListener(type, (e) => e.stopPropagation(), { passive: true });
    document.getElementById('game')!.append(this.root);
    this.picked = roster.last;
    this.layout();
    this.refresh();
    if (this.list.length === 0 && !this.canRestore) this.startMaking();
    this.root.querySelector<HTMLElement>('[data-id="start"]')?.focus({ preventScroll: true });
  }

  destroy(): void {
    this.root.remove();
  }

  /** 작은 화면에서도 글자와 단추가 너무 작아지지 않게 배율에 아래쪽 한계를 둔다. */
  layout(): void {
    const { clientWidth: w, clientHeight: height } = this.root.parentElement!;
    const tall = w < height;
    const k = tall ? Math.min(1.5, Math.max(0.78, w / 520)) : Math.min(1.8, Math.max(0.78, Math.min(height / 720, w / 1100)));
    this.stage.classList.toggle('narrow', tall);
    this.stage.style.width = `${w / k}px`;
    this.stage.style.height = `${height / k}px`;
    this.stage.style.transform = `scale(${k})`;
    this.stage.classList.toggle('short', height / k < 600);
  }

  private get canRestore(): boolean {
    return this.news.imported === 'failed' || this.roster.canRestoreLegacy;
  }

  private refresh(): void {
    this.list = this.roster.list();
    if (!this.list.some((c) => c.id === this.picked)) this.picked = this.list[0]?.id ?? null;
    this.render();
  }

  private img(key: UiKey): HTMLImageElement {
    const img = h('img');
    img.src = iconUrl(this.scene, key);
    img.alt = '';
    img.draggable = false;
    return img;
  }

  private render(): void {
    const scroll = this.stage.querySelector('.list')?.scrollTop ?? 0;
    this.stage.replaceChildren(
      h('h1', {}, this.making ? '새 캐릭터' : '캐릭터 선택', h('small', { id: 'slots' }, `${this.list.length} / ${MAX_CHARACTERS}`),
        this.account && h('span', { class: 'account' }, this.account.loginId, h('button', { id: 'sign-out', onClick: this.account.signOut }, '로그아웃')),
        PREVIEW && h('span', { class: 'account' }, h('button', { id: 'preview-login', onClick: () => this.tell('로그인 · 회원가입', PREVIEW_NOTE) }, '로그인 · 회원가입'))),
      ...this.notices(),
      h('div', { class: 'cols' }, ...(this.making ? this.makeView(this.making) : this.listView())),
    );
    if (this.dialog) this.stage.append(this.dialog);
    this.stage.querySelector('.list')!.scrollTop = scroll;
  }

  private notices(): HTMLElement[] {
    const { roster, news } = this;
    const out: HTMLElement[] = [];
    const add = (id: string, text: string, good = false, button: HTMLElement | null = null) => out.push(h('div', { id, class: `notice${good ? ' good' : ''}` }, h('span', {}, text), button));
    if (PREVIEW) add('preview', `${PREVIEW_NOTE} 여기서 만든 캐릭터는 이 브라우저에만 남으며 실제 계정과 관계없습니다.`);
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

  private listView(): HTMLElement[] {
    const { last } = this.roster;
    const entries = this.list.map((c) => {
      const cls = c.classId && CLASSES[c.classId];
      return h('button', { id: `char-${c.id}`, class: `entry${c.id === this.picked ? ' on' : ''}`, onClick: () => { this.picked = c.id; this.render(); } },
        cls?.playable && this.img(cls.look.portrait),
        h('span', {}, h('b', {}, c.name), h('small', {}, cls ? `Lv.${c.level} ${cls.name}, ${zoneDef(c.zone).name}` : BAD_STATUS[c.status as keyof typeof BAD_STATUS])),
        c.id === last && h('em', {}, '최근'));
    });
    const add = h('button', { id: 'new', class: 'entry new', disabled: this.roster.full, onClick: () => this.startMaking() }, this.roster.full ? '빈 슬롯이 없습니다' : '+ 새 캐릭터 만들기');
    const picked = this.list.find((c) => c.id === this.picked);
    return [h('div', { class: 'list' }, ...entries, add), picked ? this.detail(picked) : h('div', { class: 'card' }, h('div', { class: 'detail' }, h('p', { class: 'dim' }, '아직 캐릭터가 없습니다.')))];
  }

  private detail(c: CharacterInfo): HTMLElement {
    const cls = c.classId && CLASSES[c.classId];
    const remove = h('button', { id: 'delete', class: 'danger', onClick: () => this.askDelete(c) }, '삭제');
    const revert = c.originalLevel !== null && h('button', { id: 'revert', onClick: () => this.askRevert(c) }, '옮기기 전으로');
    if (!cls?.playable || !c.stats) {
      return h('div', { class: 'card' }, h('div', { class: 'detail' }, h('div', { class: 'facts' }, h('h2', {}, c.name), h('p', { class: 'warn' }, BAD_STATUS[c.status as keyof typeof BAD_STATUS]))), h('div', { class: 'actions' }, remove, revert));
    }
    const { stats } = c;
    return h('div', { class: 'card' },
      h('div', { class: 'detail' }, h('div', { class: 'figure' }, this.img(cls.look.figure)),
        h('div', { class: 'facts' },
          h('h2', { id: 'picked-name' }, c.name), h('p', { style: `color:${cls.look.color}` }, `Lv.${c.level} ${cls.name}`),
          c.status === 'recovered' && h('p', { class: 'warn' }, '마지막 기록이 상해 바로 전 기록으로 시작합니다'),
          this.statList(stats, [['전투력', combatPower(stats).toLocaleString()], ['골드', `${c.gold.toLocaleString()}냥`], ...(c.points > 0 ? [['남은 스텟 포인트', c.points.toLocaleString()] as [string, string]] : [])]),
          h('p', { class: 'dim' }, `있는 곳  ${zoneDef(c.zone).name}`),
          c.savedAt > 0 && h('p', { class: 'dim' }, `마지막 저장  ${new Date(c.savedAt).toLocaleString('ko-KR', { dateStyle: 'medium', timeStyle: 'short' })}`))),
      h('div', { class: 'actions' }, remove, revert, h('button', { id: 'rename', onClick: () => this.askName(c) }, '이름 바꾸기'), h('button', { id: 'start', class: 'main', onClick: () => this.start(c.id) }, '게임 시작')));
  }

  private statList(stats: Stats, extra: [string, string][] = []): HTMLElement {
    const rows = [...extra, ...SHOWN_STATS.map((k): [string, string] => [STAT_LABEL[k], formatStat(k, stats[k])])];
    return h('dl', {}, ...rows.map(([label, value]) => h('div', {}, h('dt', {}, label), h('dd', {}, value))));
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

  private makeView(id: ClassId): HTMLElement[] {
    const entries = CLASS_IDS.map((each) => {
      const cls = CLASSES[each];
      return h('button', { id: `class-${each}`, class: `entry${each === id ? ' on' : ''}`, disabled: !isPlayable(each), onClick: () => { this.making = each; this.render(); } },
        cls.playable && this.img(cls.look.portrait), h('span', {}, h('b', {}, cls.name), h('small', {}, cls.title)), !cls.playable && h('em', { class: 'lock' }, '준비 중'));
    });
    const cls = CLASSES[id];
    if (!cls.playable) return entries;
    const input = h('input', { id: 'name' });
    Object.assign(input, { type: 'text', value: this.typed, maxLength: 10, placeholder: '이름 (2~10자)', autocomplete: 'off', spellcheck: false });
    input.setAttribute('aria-label', '캐릭터 이름');
    input.addEventListener('input', () => (this.typed = input.value));
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.isComposing) this.make(id);
    });
    return [h('div', { class: 'list' }, ...entries),
      h('div', { class: 'card' },
        h('div', { class: 'detail' }, h('div', { class: 'figure' }, this.img(cls.look.figure)),
          h('div', { class: 'facts' }, h('h2', { style: `color:${cls.look.color}` }, cls.name), h('p', { class: 'dim' }, cls.description), h('h3', {}, '처음 능력치'), this.statList(cls.stats(1)), input, h('p', { id: 'name-warn', class: 'warn' }, this.warning))),
        h('div', { class: 'actions' }, this.list.length > 0 && h('button', { id: 'cancel', onClick: () => { this.making = null; this.render(); } }, '돌아가기'), h('button', { id: 'make', class: 'main', onClick: () => this.make(id) }, '만들기')))];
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
    const cancel = h('button', { id: 'dialog-cancel', onClick: () => this.closeDialog() }, '취소');
    cancel.type = 'button';
    const ok = h('button', { id: 'dialog-ok', class: 'main' }, verb);
    ok.type = 'submit';
    const form = h('form', {}, h('h2', {}, title), ...body, input, warn, h('div', { class: 'row' }, cancel, ok));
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
    this.dialog = h('div', { id: 'dialog', class: 'dialog' }, form);
    this.stage.append(this.dialog);
    input.focus();
  }

  /** 읽고 닫기만 하는 창 */
  private tell(title: string, text: string): void {
    const ok = h('button', { id: 'dialog-ok', class: 'main', onClick: () => this.closeDialog() }, '확인');
    ok.type = 'button';
    this.dialog = h('div', { id: 'dialog', class: 'dialog' }, h('form', {}, h('h2', {}, title), h('p', { id: 'dialog-text' }, text), h('div', { class: 'row' }, ok)));
    this.stage.append(this.dialog);
    ok.focus();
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
