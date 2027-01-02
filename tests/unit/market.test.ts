import { describe, expect, it } from 'vitest';
import { Inventory } from '../../src/characters/Inventory';
import { PRICE_MAX } from '../../src/data/board';
import { BAG_SIZE } from '../../src/data/items';
import { buySale, collectSale, consign, type Sale } from '../../src/systems/market';
import { MAX_GOLD } from '../../src/systems/save';

const purse = (gold = 1000) => ({ gold, inventory: new Inventory() });
const sale = (more: Partial<Sale> = {}): Sale => ({ itemId: 'bow3', enhancementLevel: 5, count: 1, price: 700, status: 'open', own: false, gone: false, held: true, id: 'gear', collected: false, ...more });

describe('거래 게시판', () => {
  it('맡긴 만큼만 가방에서 빠지고 장비의 고유 번호가 따라간다', () => {
    const p = purse();
    p.inventory.add('hide', 30);
    p.inventory.put({ itemId: 'bow3', count: 1, enhancementLevel: 5, id: 'gear' });
    const [hide, bow] = p.inventory.items;
    expect(consign(p, hide.uid, { itemId: 'hide', enhancementLevel: 0, count: 10, price: 5 }).result).toBe('ok');
    expect(p.inventory.countOf('hide')).toBe(20);
    expect(consign(p, bow.uid, { itemId: 'bow3', enhancementLevel: 5, count: 1, price: PRICE_MAX })).toEqual({ result: 'ok', id: 'gear' });
    expect(p.inventory.countOf('bow3')).toBe(0);
  });
  it('귀속품과 지급품, 다르게 적은 것은 맡지 않는다', () => {
    const p = purse();
    p.inventory.put({ itemId: 'bow3', count: 1, enhancementLevel: 0, bound: true });
    p.inventory.put({ itemId: 'bow4', count: 1, enhancementLevel: 0, granted: true });
    p.inventory.add('bow2');
    const ask = (i: number, more = {}) => { const s = p.inventory.items[i]; return consign(p, s.uid, { itemId: s.itemId, enhancementLevel: 0, count: 1, price: 5, ...more }).result; };
    expect([ask(0), ask(1), ask(2, { enhancementLevel: 3 }), ask(2, { itemId: 'bow6' }), ask(2, { count: 2 }), ask(2, { count: 0 }), ask(2, { price: 0 }), ask(2, { price: PRICE_MAX + 1 })]).toEqual(['bound', 'bound', 'item', 'item', 'item', 'item', 'form', 'form']);
    expect(p.inventory.items).toHaveLength(3);
  });
  it('살 수 없으면 골드도 가방도 그대로다', () => {
    const p = purse();
    const why = [null, sale({ gone: true }), sale({ held: false }), sale({ own: true }), sale({ status: 'sold' }), sale({ price: 800 }), sale({ status: 'closed' })].map((s) => buySale(p, s, 700));
    expect(why).toEqual(['missing', 'missing', 'old', 'own', 'closed', 'price', 'closed']);
    expect(buySale(p, sale({ price: 1001 }), 1001)).toBe('gold');
    for (let i = 0; i < BAG_SIZE; i++) p.inventory.add('bow1');
    expect(buySale(p, sale(), 700)).toBe('full');
    expect([p.gold, p.inventory.items.length]).toEqual([1000, BAG_SIZE]);
  });
  it('사면 값을 내고 단계와 고유 번호 그대로 받는다', () => {
    const p = purse();
    expect(buySale(p, sale(), 700)).toBe('ok');
    expect(p.gold).toBe(300);
    expect(p.inventory.items[0]).toMatchObject({ itemId: 'bow3', enhancementLevel: 5, count: 1, id: 'gear' });
  });
  it('수령함은 올린 사람에게 대금이나 아이템 가운데 하나만 준다', () => {
    const p = purse();
    expect([null, sale({ status: 'sold' }), sale({ own: true }), sale({ own: true, status: 'sold', collected: true }), sale({ own: true, status: 'sold', held: false })].map((s) => collectSale(p, s))).toEqual(Array(5).fill('missing'));
    expect(collectSale(p, sale({ own: true, status: 'sold' }))).toBe('ok');
    expect([p.gold, p.inventory.items.length]).toEqual([1700, 0]);
    expect(collectSale(p, sale({ own: true, status: 'closed' }))).toBe('ok');
    expect([p.gold, p.inventory.items.length]).toEqual([1700, 1]);
    expect(collectSale(purse(MAX_GOLD), sale({ own: true, status: 'sold' }))).toBe('rich');
  });
});
