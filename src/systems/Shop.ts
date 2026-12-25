import type { Player } from '../characters/Player';
import { itemDef, sellPrice } from '../data/items';
import { FIXED_GOODS, RANDOM_GOODS, type ShopTab } from '../data/shop';

export interface RandomOffer {
  tab: ShopTab;
  itemId: string;
  price: number;
  sold: boolean;
}
export interface Offer {
  itemId: string;
  price: number;
  /** 랜덤 상품이면 random 목록의 번호, 고정 상품이면 null */
  index: number | null;
  sold: boolean;
}
export type BuyResult = 'ok' | 'gold' | 'full' | 'level' | 'learned' | 'sold' | 'invalid';

/** 상점. 가격과 진열 규칙은 data/shop.ts에 있다. */
export class Shop {
  random: RandomOffer[] = [];
  /** 다음 갱신 시각(ms). 0이면 아직 진열한 적이 없다 */
  nextRefresh = 0;

  constructor(
    private readonly player: Player,
    private readonly rand: () => number,
    private readonly now: () => number = Date.now,
  ) {}

  /** 시간이 됐을 때만 상품을 바꾼다. 바꿨으면 true. */
  refresh(): boolean {
    const t = this.now();
    // 기기 시계가 과거로 바뀌었더라도 한 주기보다 오래 기다리지 않게 한다.
    this.nextRefresh = Math.min(this.nextRefresh, t + RANDOM_GOODS.refreshMs);
    if (t < this.nextRefresh) return false;
    this.nextRefresh = t + RANDOM_GOODS.refreshMs;
    this.random = (Object.keys(RANDOM_GOODS.pool) as ShopTab[]).flatMap((tab) => this.pick(tab));
    return true;
  }

  private pick(tab: ShopTab): RandomOffer[] {
    const pool = [...RANDOM_GOODS.pool[tab]];
    const [low, high] = RANDOM_GOODS.priceRate;
    const out: RandomOffer[] = [];
    while (out.length < RANDOM_GOODS.count[tab] && pool.length > 0) {
      let roll = this.rand() * pool.reduce((n, p) => n + p.weight, 0);
      const found = pool.findIndex((p) => (roll -= p.weight) < 0);
      const [{ item }] = pool.splice(found < 0 ? pool.length - 1 : found, 1);
      out.push({ tab, itemId: item, price: Math.round(itemDef(item).price * (low + this.rand() * (high - low))), sold: false });
    }
    return out;
  }

  offers(tab: ShopTab): { fixed: Offer[]; random: Offer[] } {
    return {
      fixed: FIXED_GOODS[tab].map((itemId) => ({ itemId, price: itemDef(itemId).price, index: null, sold: false })),
      random: this.random.flatMap((r, index) => (r.tab === tab ? [{ itemId: r.itemId, price: r.price, index, sold: r.sold }] : [])),
    };
  }

  /** 지금 살 수 있는지. 화면의 단추 상태와 실제 구매가 같은 규칙을 쓴다. */
  check(offer: Offer, count = 1): BuyResult {
    const { player } = this;
    if (!Number.isInteger(count) || count < 1) return 'invalid';
    // 화면이 들고 있던 상품이 그사이 바뀌었을 수 있으므로 지금 진열된 것과 비교한다.
    if (offer.index === null) {
      if (!Object.values(FIXED_GOODS).some((list) => list.includes(offer.itemId))) return 'invalid';
    } else {
      const live = this.random[offer.index];
      if (!live || live.itemId !== offer.itemId || live.price !== offer.price || count !== 1) return 'invalid';
      if (live.sold) return 'sold';
    }
    const def = itemDef(offer.itemId);
    const price = offer.index === null ? def.price : offer.price;
    if (player.level < def.level) return 'level';
    if (def.type === 'book' && player.skills.states[def.skill].isLearned) return 'learned';
    if (player.gold < price * count) return 'gold';
    return player.inventory.canAdd(offer.itemId, count) ? 'ok' : 'full';
  }

  buy(offer: Offer, count = 1): BuyResult {
    const result = this.check(offer, count);
    if (result !== 'ok') return result;
    const price = offer.index === null ? itemDef(offer.itemId).price : offer.price;
    this.player.inventory.add(offer.itemId, count);
    this.player.gold -= price * count;
    if (offer.index !== null) this.random[offer.index].sold = true;
    return 'ok';
  }

  /** 가방의 아이템을 판다. 장착 중인 장비는 가방에 없으므로 팔 수 없다. 받은 골드를 돌려준다. */
  sell(uid: number, count = 1): number {
    const stack = this.player.inventory.find(uid);
    if (!stack) return 0;
    const earned = sellPrice(itemDef(stack.itemId)) * count;
    if (!this.player.inventory.remove(uid, count)) return 0;
    this.player.gold += earned;
    return earned;
  }
}
