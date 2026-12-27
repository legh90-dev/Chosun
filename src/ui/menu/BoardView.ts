import type { ItemStack } from '../../characters/Inventory';
import { BOARD_LABEL, BOARD_PAGE, BODY_MAX, PRICE_MAX, TITLE_MAX, TRADE_LABEL, type BoardId, type Post, type PostDraft, type PostLine, type PostList } from '../../data/board';
import { PREVIEW } from '../../data/features';
import { stackName } from '../../data/enhance';
import { GRADES, itemDef } from '../../data/items';
import { previewNotice } from '../previewBadge';
import { itemIcon } from '../icons';
import { h } from './dom';
import { codeOf, itemCell, plusMark, type TownHost } from './townHost';

type Section = BoardId | 'rank';
const SECTIONS: [Section, string][] = [['notice', '공지사항'], ['rank', '랭킹'], ['free', '자유게시판'], ['trade', '아이템 매매']];
const FAIL: Record<string, string> = {
  network: '연결이 끊겼습니다. 잠시 뒤에 다시 해 주세요', slow: '너무 잦습니다. 잠시 뒤에 다시 해 주세요', many: '올릴 수 있는 글의 수를 넘었습니다. 하루 30편, 판매 중인 글은 10편까지입니다', text: '제목과 내용을 확인해 주세요', item: '가방에 그만큼 가지고 있지 않습니다',
  missing: '지워졌거나 없는 글입니다', denied: '이 글을 바꿀 권한이 없습니다', closed: '이미 끝난 판매입니다', signed_out: '연결이 끊겼습니다. 다시 접속해 주세요',
};
const told = (e: unknown): string => FAIL[codeOf(e)] ?? '서버에서 처리하지 못했습니다. 잠시 뒤에 다시 해 주세요';
const when = (at: number): string => new Date(at).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false });
/** 쓰는 동안 입력 칸이 다시 만들어지면 글자가 끊기므로 한 번만 만들어 이어 쓴다 */
interface Form { post: Post | null; request: string; title: HTMLInputElement; body: HTMLTextAreaElement; price: HTMLInputElement; pinned: boolean; item: ItemStack | null; count: number }

/** 마을 게시판: 공지사항, 랭킹, 자유게시판, 아이템 매매. 쓸 수 있는지와 지울 수 있는지는 서버가 정한다. */
export class BoardView {
  private section: Section = 'notice';
  private page = 1;
  private onlyOpen = false;
  private list: PostList | null = null;
  private post: Post | null = null;
  private form: Form | null = null;
  private state: 'loading' | 'ready' | 'failed' = 'loading';
  private problem = '';
  private sending = false;
  /** 늦게 온 앞의 답을 버리기 위한 번호 */
  private ask = 0;
  private timer = 0;
  private readonly search: HTMLInputElement;

  constructor(private readonly host: TownHost) {
    this.search = host.search('board-search', '제목과 내용 검색', () => {
      clearTimeout(this.timer);
      this.timer = window.setTimeout(() => {
        this.page = 1;
        void this.load();
      }, 450);
    });
    this.search.placeholder = '제목, 내용 검색';
    this.search.maxLength = 40;
  }

  /** 쓰던 글이 있으면 그대로 이어 쓴다 */
  open(): void {
    if (!this.form) this.show(this.section);
    else this.host.render();
  }

  /** 시험판에서는 이 묶음에 든 소식만 읽는다. 글을 올리고 나누는 것은 서버가 하는 일이다 */
  private get shut(): boolean {
    return PREVIEW && this.section !== 'notice';
  }

  private show(section: Section): void {
    Object.assign(this, { section, page: 1, list: null, post: null, form: null, onlyOpen: false });
    this.search.value = '';
    if (this.shut) this.host.render();
    else if (section === 'rank') this.host.ranking?.show();
    else void this.load();
  }

  private get board(): BoardId {
    return this.section as BoardId;
  }

  private async load(): Promise<void> {
    const ask = ++this.ask;
    this.state = 'loading';
    this.draw();
    let next: PostList | null = null;
    try {
      next = await this.host.town.board.list({ board: this.board, page: this.page, search: this.search.value, onlyOpen: this.onlyOpen });
    } catch (e) {
      if (ask === this.ask) this.problem = told(e);
    }
    if (ask !== this.ask) return;
    this.state = next ? 'ready' : 'failed';
    if (next) this.list = next;
    // 마지막 쪽의 글이 지워져 쪽이 없어졌으면 앞으로 간다.
    if (next && next.rows.length === 0 && this.page > 1) {
      this.page = Math.max(1, Math.ceil(next.total / BOARD_PAGE));
      return this.load();
    }
    if (next && !this.post && !this.form && next.rows[0]) return this.read(next.rows[0].id);
    this.draw();
  }

  /** 검색하는 동안에는 글자를 치던 자리를 잃지 않게 목록만 다시 그린다 */
  private draw(): void {
    if (document.activeElement === this.search && this.box.isConnected && !this.form) {
      this.fill();
      return;
    }
    this.host.render();
  }

  private async read(id: number): Promise<void> {
    const ask = ++this.ask;
    this.form = null;
    try {
      const post = await this.host.town.board.read(id);
      if (ask !== this.ask) return;
      this.post = post;
    } catch (e) {
      if (ask !== this.ask) return;
      this.post = null;
      this.host.say(told(e));
      if (codeOf(e) === 'missing') return void this.reload();
    }
    this.draw();
  }

  private async reload(): Promise<void> {
    this.post = null;
    await this.load();
  }

  /** 쓰기, 고치기, 지우기처럼 바꾸는 일. 한 번에 하나만 한다 */
  private async change(act: () => Promise<number | void>, done: string): Promise<void> {
    if (this.sending) return;
    this.sending = true;
    this.host.render();
    try {
      const id = await act();
      this.host.say(done);
      this.form = null;
      this.sending = false;
      if (typeof id === 'number') {
        await this.load();
        await this.read(id);
      } else await this.reload();
    } catch (e) {
      this.sending = false;
      this.host.say(told(e));
      this.host.render();
    }
  }

  private write(post: Post | null): void {
    const quiet = <T extends HTMLElement>(el: T): T => {
      for (const type of ['keydown', 'keyup', 'keypress']) el.addEventListener(type, (e) => e.stopPropagation());
      return el;
    };
    const title = quiet(h('input', { id: 'post-title' }));
    Object.assign(title, { type: 'text', maxLength: TITLE_MAX, placeholder: '제목', autocomplete: 'off', value: post?.title ?? '' });
    const body = quiet(h('textarea', { id: 'post-body' }));
    Object.assign(body, { maxLength: BODY_MAX, placeholder: this.section === 'trade' ? '하고 싶은 말 (비워도 됩니다)' : '내용', value: post?.body ?? '' });
    const price = quiet(h('input', { id: 'post-price' }));
    Object.assign(price, { type: 'text', inputMode: 'numeric', maxLength: 16, placeholder: '희망 가격(냥)', autocomplete: 'off', value: post?.item ? `${post.item.price}` : '' });
    for (const [el, label] of [[title, '제목'], [body, '내용'], [price, '희망 가격']] as const) el.setAttribute('aria-label', label);
    this.form = { post, request: crypto.randomUUID(), title, body, price, pinned: post?.pinned ?? false, item: post?.item ? { uid: 0, ...post.item } : null, count: post?.item?.count ?? 1 };
    this.host.render();
  }

  private submit(form: Form): void {
    const { post, item, pinned } = form;
    const board = this.board;
    const title = form.title.value.trim();
    const body = form.body.value.trim();
    const price = Number(form.price.value.replace(/[,\s냥]/g, ''));
    if (board === 'trade' && !item) return this.host.say('팔고 싶은 아이템을 왼쪽에서 골라 주세요');
    if (board === 'trade' && (!Number.isSafeInteger(price) || price < 1 || price > PRICE_MAX)) return this.host.say('희망 가격을 숫자로 적어 주세요');
    if (!title) return this.host.say('제목을 적어 주세요');
    if (!body && board !== 'trade') return this.host.say('내용을 적어 주세요');
    const draft: PostDraft = { board, title, body, pinned, offer: item && board === 'trade' ? { itemId: item.itemId, enhancementLevel: item.enhancementLevel, count: form.count, price } : null };
    const api = this.host.town.board;
    void this.change(() => (post ? api.edit(post.id, draft).then(() => post.id) : api.write(draft, form.request)), post ? '글을 고쳤습니다' : '글을 올렸습니다');
  }

  view(): HTMLElement[] {
    const tabs = h('div', { class: 'tabs' }, ...SECTIONS.map(([id, label]) => h('button', { id: `board-${id}`, class: id === this.section ? 'on' : '', disabled: id === 'rank' && !this.host.ranking && !PREVIEW, onClick: () => this.show(id) }, label)));
    if (this.shut) return [tabs, previewNotice()];
    if (this.section === 'rank') return [tabs, ...(this.host.ranking?.view() ?? [])];
    if (this.form) return [tabs, this.formView(this.form)];
    const can = this.section !== 'notice' || this.list?.admin === true;
    this.fill();
    return [tabs,
      h('div', { class: 'filters' }, this.search,
        this.section === 'trade' && h('button', { id: 'board-open', class: this.onlyOpen ? 'on' : '', onClick: () => { this.onlyOpen = !this.onlyOpen; this.page = 1; void this.load(); } }, '판매 중만'),
        can && h('button', { id: 'board-write', class: 'main', onClick: () => this.write(null) }, this.section === 'trade' ? '판매 글 쓰기' : '글쓰기')),
      this.box];
  }

  private readonly box = h('div', { class: 'body' });
  /** 목록과 고른 글 */
  private fill(): void {
    const { list, state, page } = this;
    const pages = Math.max(1, Math.ceil((list?.total ?? 0) / BOARD_PAGE));
    const top = this.box.querySelector('.list')?.scrollTop ?? 0;
    const turn = (by: number) => () => {
      this.page += by;
      void this.load();
    };
    const note = state === 'failed' ? this.problem : !list ? '글을 불러오고 있습니다' : list.total === 0 ? (this.search.value.trim() || this.onlyOpen ? '찾는 글이 없습니다' : this.section === 'notice' ? '아직 올라온 공지가 없습니다' : '아직 글이 없습니다. 첫 글을 남겨 보세요') : '';
    const rows = h('div', { id: 'board-list', class: 'list' }, ...(list?.rows ?? []).map((p) => this.row(p)), note && h('p', { id: 'board-note', class: 'dim' }, note));
    this.box.replaceChildren(
      h('div', { class: 'side' }, rows, h('div', { class: 'pager' },
        h('button', { id: 'board-prev', disabled: page <= 1 || state === 'loading', onClick: turn(-1) }, '◀'), h('span', { id: 'board-page' }, `${page} / ${pages}쪽`), h('button', { id: 'board-next', disabled: page >= pages || state === 'loading', onClick: turn(1) }, '▶'),
        h('button', { id: 'board-again', onClick: () => void this.load() }, '새로고침'))),
      h('div', { class: 'info post' }, ...(this.post ? this.postView(this.post) : [h('p', { class: 'dim' }, list?.total ? '왼쪽에서 글을 고르세요' : '')])));
    rows.scrollTop = top;
  }

  private row(p: PostLine): HTMLElement {
    const { item } = p;
    const def = item && itemDef(item.itemId);
    return h('button', { id: `post-${p.id}`, class: `entry post-line${p.id === this.post?.id ? ' on' : ''}${p.pinned ? ' pinned' : ''}${item && item.status !== 'open' ? ' off' : ''}`, onClick: () => void this.read(p.id) },
      def && h('i', { class: 'thumb', style: `--grade:${GRADES[def.grade].color}` }, this.host.img(itemIcon(def)), plusMark(item.enhancementLevel)),
      h('span', {}, h('b', { class: 'title' }, p.pinned && h('small', { class: 'mark danger' }, '중요'), p.title),
        item && h('small', { class: 'price' }, `${item.price.toLocaleString()}냥 · ${TRADE_LABEL[item.status]}`),
        h('small', {}, `${p.author} · ${when(p.at)}`)));
  }

  private postView(p: Post): (HTMLElement | string)[] {
    const { item } = p;
    const def = item && itemDef(item.itemId);
    const api = this.host.town.board;
    const sure = (title: string, text: string, verb: string, act: () => Promise<void>, done: string, keep = false) => () => this.host.confirm(title, [h('p', {}, text)], verb, () => void this.change(() => act().then(() => (keep ? p.id : undefined)), done));
    const mine = p.canEdit && item?.status === 'open';
    return [
      h('h3', { id: 'post-head' }, p.pinned && h('small', { class: 'mark danger' }, '중요'), p.title),
      h('p', { id: 'post-by', class: 'dim' }, `${p.author} · ${when(p.at)}${p.editedAt ? ` (${when(p.editedAt)} 고침)` : ''}`),
      ...(item && def ? [
        h('div', { id: 'post-item', class: 'offer' }, h('i', { class: 'thumb', style: `--grade:${GRADES[def.grade].color}` }, this.host.img(itemIcon(def)), plusMark(item.enhancementLevel)),
          h('span', {}, h('small', { class: `mark ${item.status === 'open' ? 'here' : 'danger'}` }, TRADE_LABEL[item.status]), h('b', { style: `color:${GRADES[def.grade].color}` }, `${stackName(item)}${item.count > 1 ? ` ${item.count.toLocaleString()}개` : ''}`), h('small', { class: 'dim' }, `${GRADES[def.grade].name}${def.type === 'equipment' ? ` · 착용 레벨 ${def.level}` : ''}`), h('b', { class: 'price' }, `희망 가격 ${item.price.toLocaleString()}냥`))),
        ...this.host.details(def, { uid: 0, ...item }),
      ] : []),
      ...(p.body ? [h('p', { id: 'post-text', class: 'text' }, p.body)] : []),
      ...(item ? [h('p', { class: 'dim' }, '이 게시판은 글만 올립니다. 아이템과 골드를 주고받는 기능은 아직 없습니다.')] : []),
      h('div', { class: 'actions' },
        mine && h('div', { class: 'row' }, h('button', { id: 'post-sold', class: 'main', disabled: this.sending, onClick: sure('판매 완료로 바꿀까요?', '다시 판매 중으로 되돌릴 수 없습니다.', '판매 완료', () => api.finish(p.id, 'sold'), '판매 완료로 바꾸었습니다', true) }, '판매 완료'),
          h('button', { id: 'post-close', disabled: this.sending, onClick: sure('판매를 끝낼까요?', '팔지 않고 끝냅니다. 되돌릴 수 없습니다.', '판매 종료', () => api.finish(p.id, 'closed'), '판매를 끝냈습니다', true) }, '판매 종료')),
        (p.canEdit || p.canDelete) && h('div', { class: 'row' }, p.canEdit && h('button', { id: 'post-edit', disabled: this.sending, onClick: () => this.write(p) }, '고치기'),
          p.canDelete && h('button', { id: 'post-delete', disabled: this.sending, onClick: sure('글을 지울까요?', '지운 글은 되살릴 수 없습니다.', '지우기', () => api.remove(p.id), '글을 지웠습니다') }, '지우기'))),
    ];
  }

  private formView(form: Form): HTMLElement {
    const { post, item } = form;
    const trade = this.section === 'trade';
    const bag = this.host.world.player.inventory.items;
    const pick = (i: ItemStack) => () => {
      // 제목을 손대지 않았으면 고른 아이템에 맞춰 채운다.
      if (!form.title.value.trim() || (item && form.title.value === `${stackName(item)} 팝니다`)) form.title.value = `${stackName(i)} 팝니다`.slice(0, TITLE_MAX);
      Object.assign(form, { item: { ...i }, count: i.count });
      this.host.render();
    };
    const count = trade && !post && item && item.count > 1 ? this.host.counter(item.count, form.count, (n) => (form.count = n)).row : false;
    return h('div', { class: 'body' },
      trade && !post && h('div', { id: 'post-bag', class: 'list' }, h('h3', {}, '팔고 싶은 아이템'), bag.length ? h('div', { class: 'grid' }, ...bag.filter((i) => !i.bound).map((i) => itemCell(this.host, `sell-${i.itemId}`, i, i.uid === item?.uid, pick(i)))) : h('p', { class: 'dim' }, '가방이 비어 있습니다. 장착 중이거나 창고에 있는 것은 먼저 가방으로 옮기세요.')),
      h('div', { class: 'info form' }, h('h3', {}, `${trade ? '판매 글' : BOARD_LABEL[this.board]} ${post ? '고치기' : '쓰기'}`),
        trade && h('p', { id: 'post-picked', class: item ? '' : 'dim' }, item ? stackName(item) : '왼쪽에서 아이템을 고르세요'), count, trade && form.price, form.title, form.body,
        this.section === 'notice' && h('button', { id: 'post-pin', class: form.pinned ? 'on' : '', onClick: () => { form.pinned = !form.pinned; this.host.render(); } }, `중요 공지로 맨 위에 고정: ${form.pinned ? '켜짐' : '꺼짐'}`),
        h('div', { class: 'actions' }, h('div', { class: 'row' }, h('button', { id: 'post-cancel', disabled: this.sending, onClick: () => { this.form = null; this.host.render(); } }, '취소'), h('button', { id: 'post-send', class: 'main', disabled: this.sending, onClick: () => this.submit(form) }, this.sending ? '보내는 중' : post ? '고치기' : '올리기')))));
  }
}
