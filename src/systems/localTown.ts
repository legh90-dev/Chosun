import { BOARD_PAGE, type BoardApi, type BoardId, type Post, type PostLine } from '../data/board';
import { itemDef } from '../data/items';
import { PEDLAR_MS, checkPedlar, pedlarPeriod, rollRestock, type PedlarGood, type PedlarView } from '../data/pedlar';
import { NEWS } from '../data/town';
import type { ForgeAnswer, PedlarAnswer, PedlarBuy } from '../online/PlayLink';
import type { GrantAnswer } from './adminShop';
import { forge } from './forge';
import type { World } from './World';

/** 마을에서 하는 일. 온라인에서는 서버가, 혼자 하는 게임에서는 이 기기가 맡는다 */
export interface TownServices {
  /** 이 기기에만 있는지. 화면에 밝혀 둔다 */
  readonly local: boolean;
  forge(uid: number, level: number): Promise<ForgeAnswer>;
  pedlar(buy: PedlarBuy | null): Promise<PedlarAnswer>;
  readonly board: BoardApi;
  /** 관리자 상점. 온라인의 관리자 계정에만 있다 */
  readonly grant?: (itemId: string, count: number) => Promise<GrantAnswer>;
}
const KEY = 'chosun-rpg-town';
interface Saved { period: number; goods: PedlarGood[]; posts: (Post & { gone?: boolean })[]; nextId: number }

/** 혼자 하는 시험판의 마을. 같은 규칙을 쓰지만 다른 이용자와 나누지 않는다. */
export class LocalTown implements TownServices {
  readonly local = true;
  private readonly saved: Saved;

  constructor(private readonly world: World, private readonly store: Pick<Storage, 'getItem' | 'setItem'> | null, private readonly persist: () => void, private readonly rand: () => number = Math.random, private readonly now: () => number = Date.now) {
    const posts = NEWS.map((n, i): Post => ({ id: i + 1, board: 'notice', title: n.title, body: n.text, author: '운영자', staff: true, pinned: i === 0, at: now(), editedAt: null, canEdit: false, canDelete: false })).reverse();
    this.saved = { period: -1, goods: [], posts, nextId: posts.length + 1 };
    try {
      const old = JSON.parse(store?.getItem(KEY) ?? 'null') as Saved | null;
      if (old && Array.isArray(old.goods) && Array.isArray(old.posts)) Object.assign(this.saved, old);
    } catch {
      // 새로 시작한다.
    }
  }

  private keep(): void {
    try {
      this.store?.setItem(KEY, JSON.stringify(this.saved));
    } catch {
      // 창을 닫으면 사라질 뿐이다.
    }
    this.persist();
  }

  async forge(uid: number, level: number): Promise<ForgeAnswer> {
    const { result, done } = forge(this.world.player, uid, level, this.rand);
    if (done) this.keep();
    return { result, success: done?.success ?? false, broken: done?.broken ?? false, level: done?.to ?? level };
  }

  private shelf(): PedlarView {
    const now = this.now();
    const period = pedlarPeriod(now);
    if (this.saved.period !== period) {
      Object.assign(this.saved, { period, goods: rollRestock(this.rand).map((g): PedlarGood => ({ ...g, left: g.total, mine: 0 })) });
      this.keep();
    }
    return { period, now, next: (period + 1) * PEDLAR_MS, goods: this.saved.goods.map((g) => ({ ...g })) };
  }

  async pedlar(buy: PedlarBuy | null): Promise<PedlarAnswer> {
    const view = this.shelf();
    if (!buy) return { result: 'ok', pedlar: view };
    const { player } = this.world;
    const good = view.period === buy.period ? this.saved.goods.find((g) => g.slot === buy.slot) : undefined;
    const result = checkPedlar(player, good, buy.count, buy.price);
    if (result === 'ok') {
      player.gold -= good!.price * buy.count;
      player.inventory.add(good!.itemId, buy.count);
      good!.left -= buy.count;
      good!.mine += buy.count;
      this.keep();
    }
    return { result, pedlar: this.shelf() };
  }

  private post(id: number): Post {
    const post = this.saved.posts.find((p) => p.id === id && !p.gone);
    if (!post) throw Object.assign(new Error('missing'), { code: 'missing' });
    return post;
  }

  readonly board: BoardApi = {
    list: async ({ board, page, search, onlyOpen }) => {
      const word = search.trim().toLowerCase();
      const hits = this.saved.posts.filter((p) => p.board === board && !p.gone && (!onlyOpen || p.item?.status === 'open') && [p.title, p.body, p.item ? itemDef(p.item.itemId).name : ''].some((t) => t.toLowerCase().includes(word)))
        .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.id - a.id);
      return { admin: false, total: hits.length, rows: hits.slice((page - 1) * BOARD_PAGE, page * BOARD_PAGE).map(({ body: _, ...line }): PostLine => line) };
    },
    read: async (id) => ({ ...this.post(id) }),
    write: async ({ board, title, body, offer }) => {
      const id = this.saved.nextId++;
      this.saved.posts.push({ id, board: board as BoardId, title: title.trim(), body: body.trim(), author: this.world.player.name, staff: false, pinned: false, at: this.now(), editedAt: null, canEdit: true, canDelete: true, ...(offer ? { item: { ...offer, status: 'open' } } : {}) });
      this.keep();
      return id;
    },
    edit: async (id, { title, body, offer }) => {
      const post = this.post(id);
      Object.assign(post, { title: title.trim(), body: body.trim(), editedAt: this.now() });
      if (post.item && offer) post.item.price = offer.price;
      this.keep();
    },
    remove: async (id) => {
      (this.post(id) as Saved['posts'][number]).gone = true;
      this.keep();
    },
    finish: async (id, result) => {
      const post = this.post(id);
      if (post.item) post.item.status = result;
      post.canEdit = false;
      this.keep();
    },
  };
}
