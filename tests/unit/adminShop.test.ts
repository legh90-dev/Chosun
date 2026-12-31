import { describe, expect, it } from 'vitest';
import { Inventory } from '../../src/characters/Inventory';
import { createZoneMap } from '../../src/data/gameMap';
import { ITEMS } from '../../src/data/items';
import { cleanGrowth, growthOf, loadGrowth } from '../../src/online/growth';
import { applyMoves } from '../../src/online/storage';
import { discard, useItem } from '../../src/systems/actions';
import { MAX_GRANT, grantItem, levelFree, searchItems } from '../../src/systems/adminShop';
import { SellSelection } from '../../src/systems/SellSelection';
import { World } from '../../src/systems/World';

const world = () => new World(createZoneMap('forest'));
const none = { text: '', grade: null, type: null, slot: null };

describe('관리자 상점의 지급품', () => {
  it('모든 아이템을 찾을 수 있고, 이름과 부위로 거른다', () => {
    expect(searchItems(none)).toHaveLength(ITEMS.size);
    expect(searchItems({ ...none, text: '운철' }).map((i) => i.id)).toContain('starIron');
    expect(searchItems({ ...none, slot: 'ring' }).every((i) => i.type === 'equipment' && i.slot === 'ring')).toBe(true);
  });

  it('어떤 아이템이든 지급품으로 표시되어 들어가고, 이상한 요청은 받지 않는다', () => {
    for (const id of ITEMS.keys()) {
      const bag = new Inventory();
      expect(grantItem(bag, id, 1)).toBe('ok');
      expect(bag.items[0]).toMatchObject({ itemId: id, count: 1, enhancementLevel: 0, bound: true, granted: true });
    }
    const bag = new Inventory();
    for (const [id, n] of [['없음', 1], ['hide', 0], ['hide', -1], ['hide', 1.5], ['hide', MAX_GRANT + 1]] as const) expect(grantItem(bag, id, n)).toBe('invalid');
    expect(grantItem(bag, 'bow1', 301)).toBe('full');
    expect(bag.items).toEqual([]);
  });

  it('보통 물건과도, 귀속만 된 물건과도 겹치지 않으며 정리해도 섞이지 않는다', () => {
    const bag = new Inventory();
    bag.add('hide', 5);
    bag.put({ itemId: 'hide', count: 7, enhancementLevel: 0, bound: true });
    grantItem(bag, 'hide', 11);
    grantItem(bag, 'hide', 2);
    bag.sort();
    expect(bag.items.map((i) => [i.count, !!i.bound, !!i.granted]).sort((a, b) => Number(a[0]) - Number(b[0]))).toEqual([[5, false, false], [7, true, false], [13, true, true]]);
  });

  it('하나씩도, 여러 개로도 팔 수 없고 전체 선택에도 들지 않는다', () => {
    const { player, shop } = world();
    player.inventory.add('hide', 5);
    grantItem(player.inventory, 'hide', 5);
    const gift = player.inventory.items.find((i) => i.granted)!;
    const own = player.inventory.items.find((i) => !i.granted)!;
    expect(shop.sell(gift.uid, 1)).toBe(0);
    expect(shop.sellMany([{ uid: own.uid, count: 1 }, { uid: gift.uid, count: 1 }], true)).toBeNull();
    const pick = new SellSelection();
    pick.start();
    pick.setAllowPrecious(true, player.inventory.items);
    expect(pick.toggle(gift)).toBe('protected');
    pick.selectAll(player.inventory.items);
    expect(pick.summary(player.inventory.items).picks).toEqual([{ uid: own.uid, count: 5 }]);
    expect([player.gold, player.inventory.countOf('hide')]).toEqual([0, 10]);
  });

  it('창고에 넣을 수 없다. 귀속만 된 것은 전처럼 넣을 수 있다', () => {
    const bag = new Inventory();
    grantItem(bag, 'bow3', 1);
    bag.put({ itemId: 'bow3', count: 1, enhancementLevel: 0, bound: true });
    const [gift, own] = bag.items;
    expect(applyMoves(bag, [], [['in', gift.uid, 1]], 0, () => 'id').result).toBe('granted');
    expect(applyMoves(bag, [], [['in', own.uid, 1]], 0, () => 'id').result).toBe('ok');
  });

  it('차고 벗고 저장했다 불러와도 표시가 남는다', () => {
    const w = world();
    grantItem(w.player.inventory, 'bow1', 1);
    grantItem(w.player.inventory, 'starIron', 3);
    w.player.inventory.equip(w.player.inventory.items[0].uid);
    const saved = { ...growthOf(w, 'forest'), classId: 'archer' };
    const back = world();
    loadGrowth(back, cleanGrowth(JSON.parse(JSON.stringify(saved))));
    expect(back.player.inventory.equipped.weapon).toMatchObject({ itemId: 'bow1', granted: true });
    expect(back.player.inventory.items).toMatchObject([{ itemId: 'starIron', count: 3, granted: true }]);
  });

  it('지급받은 신화 무기 둘만 레벨과 상관없이 찬다. 직업은 지켜야 한다', () => {
    const { player } = world();
    const take = (itemId: string, granted: boolean) => {
      if (granted) grantItem(player.inventory, itemId, 1); else player.inventory.add(itemId, 1);
      return player.inventory.items.find((i) => i.itemId === itemId && !!i.granted === granted)!.uid;
    };
    expect(useItem(player, take('bow6', true))).toBe('level');
    expect(useItem(player, take('taejoBow', false))).toBe('level');
    expect(useItem(player, take('chiljido', true))).toBe('class');
    expect(useItem(player, take('taejoBow', true))).toBe('ok');
    expect([...ITEMS.keys()].filter((itemId) => levelFree({ itemId, granted: true }))).toEqual(['chiljido', 'taejoBow']);
    expect([...ITEMS.keys()].some((itemId) => levelFree({ itemId }))).toBe(false);
  });

  it('지급품만 버릴 수 있다', () => {
    const { player } = world();
    player.inventory.add('hide', 5);
    grantItem(player.inventory, 'hide', 5);
    const [own, gift] = player.inventory.items;
    expect([discard(player, own.uid, 1), discard(player, gift.uid, 6), discard(player, 999, 1), discard(player, gift.uid, 2)]).toEqual(['invalid', 'invalid', 'invalid', 'ok']);
    expect(player.inventory.countOf('hide')).toBe(8);
  });
});
