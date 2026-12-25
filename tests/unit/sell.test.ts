import { describe, expect, it } from 'vitest';
import { bulkSellKind, itemDef, sellPrice } from '../../src/data/items';
import { createZoneMap } from '../../src/data/gameMap';
import { useItem } from '../../src/systems/actions';
import { restore, snapshot } from '../../src/systems/save';
import { SellSelection } from '../../src/systems/SellSelection';
import { World } from '../../src/systems/World';

const make = (...items: [string, number][]) => {
  const w = new World(createZoneMap('forest'));
  for (const [id, n] of items) w.player.inventory.add(id, n);
  return w;
};
const at = (w: World, id: string) => w.player.inventory.items.find((i) => i.itemId === id)!;

describe('여러 개 팔기', () => {
  it('일반과 고급은 한꺼번에 팔리고, 골드와 가방이 정확히 바뀐다', () => {
    const w = make(['hide', 30], ['horn', 7], ['bow1', 2], ['bow3', 1]);
    const { inventory } = w.player;
    const pick = new SellSelection();
    pick.start();
    pick.selectAll(inventory.items);
    const { picks, gold, count, precious } = pick.summary(inventory.items);
    expect([picks.length, count, precious.length]).toEqual([4, 39, 0]);
    const want = 30 * sellPrice(itemDef('hide')) + 7 * sellPrice(itemDef('horn')) + 2 * sellPrice(itemDef('bow1'));
    expect(gold).toBe(want);
    expect(w.shop.sellMany(picks)).toEqual({ gold: want, count: 39 });
    expect(w.player.gold).toBe(want);
    expect(inventory.items.map((i) => i.itemId)).toEqual(['bow3']);
    // 같은 목록을 다시 보내도 두 번 팔리지 않는다.
    expect(w.shop.sellMany(picks)).toBeNull();
    expect(w.player.gold).toBe(want);
  });

  it('고르고 빼기, 범위 고르기, 모두 빼기가 된다', () => {
    const w = make(['hide', 1], ['horn', 1], ['bow3', 1], ['banditTag', 1]);
    const { items } = w.player.inventory;
    const pick = new SellSelection();
    pick.start();
    expect(pick.toggle(items[0])).toBe('ok');
    expect(pick.has(items[0].uid)).toBe(true);
    pick.toggle(items[0]);
    expect(pick.has(items[0].uid)).toBe(false);
    pick.toggle(items[0]);
    pick.extend(items, items[3]);
    expect(items.map((i) => pick.has(i.uid))).toEqual([true, true, false, true]);
    pick.clear();
    expect(pick.summary(items).picks).toEqual([]);
  });

  it('희귀 이상과 비법서는 허용해야 고를 수 있고, 허용하지 않은 판매는 통째로 거절된다', () => {
    const w = make(['hide', 5], ['bow4', 1], ['book_arhat', 1]);
    const { inventory } = w.player;
    const pick = new SellSelection();
    pick.start();
    expect(pick.toggle(at(w, 'bow4'))).toBe('locked');
    expect(pick.toggle(at(w, 'book_arhat'))).toBe('locked');
    pick.setAllowPrecious(true, inventory.items);
    expect(pick.toggle(at(w, 'bow4'))).toBe('ok');
    pick.selectAll(inventory.items);
    const { picks, precious } = pick.summary(inventory.items);
    expect(picks).toHaveLength(2);
    expect(precious.map((i) => i.itemId)).toEqual(['bow4']);
    expect(w.shop.sellMany(picks)).toBeNull();
    expect(inventory.items).toHaveLength(3);
    expect(w.player.gold).toBe(0);
    expect(w.shop.sellMany(picks, true)).not.toBeNull();
    expect(inventory.items.map((i) => i.itemId)).toEqual(['book_arhat']);
    // 허용을 끄면 이미 고른 귀한 것도 빠지고, 모드를 새로 시작하면 다시 잠긴다.
    pick.toggle(at(w, 'book_arhat'));
    pick.setAllowPrecious(false, inventory.items);
    expect(pick.summary(inventory.items).picks).toEqual([]);
    pick.setAllowPrecious(true, inventory.items);
    pick.start();
    expect(pick.allowPrecious).toBe(false);
  });

  it('주요 재료는 어떤 방법으로도 팔 수 없다', () => {
    const w = make(['starIron', 5], ['hide', 1]);
    const iron = at(w, 'starIron');
    const pick = new SellSelection();
    pick.start();
    pick.setAllowPrecious(true, w.player.inventory.items);
    expect(bulkSellKind(itemDef('starIron'))).toBe('never');
    expect(pick.toggle(iron)).toBe('protected');
    expect(w.shop.sell(iron.uid)).toBe(0);
    expect(w.shop.sellMany([{ uid: iron.uid, count: 5 }, { uid: at(w, 'hide').uid, count: 1 }], true)).toBeNull();
    expect(w.player.inventory.countOf('starIron')).toBe(5);
    expect(w.player.gold).toBe(0);
  });

  it('장착 중인 장비는 팔 수 없고, 고른 뒤에 장착해도 판매에서 빠진다', () => {
    const w = make(['bow1', 1], ['hide', 2]);
    const { inventory } = w.player;
    const pick = new SellSelection();
    pick.start();
    pick.selectAll(inventory.items);
    const old = pick.summary(inventory.items).picks;
    const { uid } = at(w, 'bow1');
    expect(useItem(w.player, uid)).toBe('ok');
    expect(w.shop.sellMany(old)).toBeNull();
    expect(pick.summary(inventory.items).picks).toEqual([{ uid: at(w, 'hide').uid, count: 2 }]);
    expect(inventory.equipped.weapon?.uid).toBe(uid);
  });

  it('잘못된 수량이나 겹친 항목은 거절한다', () => {
    const w = make(['hide', 3]);
    const { uid } = at(w, 'hide');
    for (const picks of [[{ uid, count: 4 }], [{ uid, count: 0 }], [{ uid, count: 1.5 }], [{ uid, count: 1 }, { uid, count: 1 }], [{ uid: 999, count: 1 }], []]) expect(w.shop.sellMany(picks)).toBeNull();
    expect(w.player.inventory.countOf('hide')).toBe(3);
  });

  it('고르는 중에 저장하고 다시 불러와도 아이템이 늘거나 줄지 않는다', () => {
    const w = make(['hide', 30], ['bow1', 1], ['bow4', 1]);
    const pick = new SellSelection();
    pick.start();
    pick.selectAll(w.player.inventory.items);
    const again = make();
    restore(again, JSON.parse(JSON.stringify(snapshot(w))));
    expect(again.player.inventory.items.map((i) => [i.itemId, i.count])).toEqual(w.player.inventory.items.map((i) => [i.itemId, i.count]));
  });
});
