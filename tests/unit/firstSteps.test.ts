import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ZONES } from '../../src/data/zones';
import { createZoneMap } from '../../src/data/gameMap';
import { useItem } from '../../src/systems/actions';
import { FirstSteps, STEP_IDS, stepsFor } from '../../src/systems/firstSteps';
import { starterState } from '../../src/systems/roster';
import { restore, snapshot } from '../../src/systems/save';
import { World } from '../../src/systems/World';
import type { ClassId } from '../../src/data/classes';

const KEY = 'chosun-rpg-steps';
let box: Map<string, string>;
beforeEach(() => {
  box = new Map();
  vi.stubGlobal('localStorage', { getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => void box.set(k, v) });
});
function world(classId: ClassId = 'archer', town = true): World {
  const w = new World(createZoneMap(ZONES[0].id), () => 0.5, undefined, { classId });
  restore(w, starterState('길손', classId));
  if (town) w.goTown();
  return w;
}
const walk = (w: World, s: FirstSteps, n: number) => { for (let i = 0; i < n * 10; i++) { w.player.pos.x += 0.1; s.watch(); } };

describe('첫걸음 안내', () => {
  it('갓 만든 캐릭터에게만 저절로 나온다', () => {
    expect(new FirstSteps('a', world(), true).current).toBe('move');
    for (const change of [(w: World) => { w.player.level = 2; }, (w: World) => { w.player.exp = 1; }, (w: World) => { w.player.gold = 5; }]) {
      const w = world();
      change(w);
      expect(new FirstSteps('b', w, true).current).toBeNull();
    }
  });
  it('걸어야 넘어가고, 지역을 옮긴 것은 걸은 것으로 치지 않는다', () => {
    const w = world(), s = new FirstSteps('a', w, true);
    s.watch();
    w.player.pos.x += 9;
    s.watch();
    expect(s.current).toBe('move');
    walk(w, s, 4);
    expect(s.current).toBe('out');
  });
  it.each(['archer', 'swordsman'] as const)('%s: 처음 받은 것으로는 장비를 끼운 것이 되지 않고, 비법서로 무공까지 마칠 수 있다', (classId) => {
    const w = world(classId), s = new FirstSteps('a', w, true);
    walk(w, s, 4);
    w.travel(ZONES[0].id);
    s.watch();
    expect(s.current).toBe('hunt');
    s.mark('hunt');
    s.watch();
    expect(s.current).toBe('art');
    const book = w.player.inventory.items.find((i) => i?.itemId.startsWith('book_'))!;
    expect(useItem(w.player, book.uid)).toBe('ok');
    s.watch();
    expect(s.current).toBe('art');
    const id = Object.entries(w.player.skills.states).find(([, v]) => v.isLearned)![0];
    w.player.skills.slots[0] = id as never;
    s.watch();
    expect(s.current).toBe('wear');
    w.player.inventory.equipped.armor = { uid: 999, itemId: 'zz', count: 1, enhancementLevel: 0 } as never;
    s.watch();
    expect(s.current).toBe('forge');
    expect(s.mark('forge')).toBe(true);
    expect(s.finished).toBe(true);
    expect(s.current).toBeNull();
  });
  it('차례와 상관없이 먼저 한 일도 적는다', () => {
    const s = new FirstSteps('a', world(), true);
    s.mark('forge');
    for (const id of STEP_IDS.slice(0, -2)) expect(s.mark(id)).toBe(false);
    expect(s.current).toBe('wear');
    expect(s.mark('wear')).toBe(true);
  });
  it('캐릭터마다 이어지고, 그만 보면 다시 나오지 않으며, 다시 켤 수 있다', () => {
    const w = world();
    new FirstSteps('a', w, true).mark('move');
    expect(new FirstSteps('a', w, true).current).toBe('out');
    expect(new FirstSteps('b', w, true).current).toBe('move');
    new FirstSteps('a', w, true).stop();
    const again = new FirstSteps('a', w, true);
    expect(again.current).toBeNull();
    again.start();
    expect(new FirstSteps('a', w, true).current).toBe('move');
  });
  it('마을이 없으면 마을에서 하는 일을 묻지 않는다', () => {
    expect(stepsFor(false)).toEqual(['move', 'hunt', 'art', 'wear']);
    const s = new FirstSteps('a', world('archer', false), false);
    expect(s.mark('forge')).toBe(false);
    expect(s.list).toHaveLength(4);
  });
  it('상한 기록이나 쓸 수 없는 저장소에서도 멈추지 않는다', () => {
    for (const bad of ['{', '{}', 'null', '[1,null,{"id":"a"}]', '[{"id":"a","done":["없는 일","move"]}]']) {
      box.set(KEY, bad);
      const s = new FirstSteps('a', world(), true);
      expect(() => s.watch()).not.toThrow();
    }
    vi.stubGlobal('localStorage', { getItem: () => { throw new Error('막힘'); }, setItem: () => { throw new Error('막힘'); } });
    const s = new FirstSteps('a', world(), true);
    expect(s.current).toBeNull();
    s.start();
    expect(s.current).toBe('move');
  });
  it('캐릭터의 저장 기록은 바꾸지 않는다', () => {
    const w = world(), before = snapshot(w);
    const s = new FirstSteps('a', w, true);
    for (const id of STEP_IDS) s.mark(id);
    expect(snapshot(w)).toEqual(before);
  });
});
