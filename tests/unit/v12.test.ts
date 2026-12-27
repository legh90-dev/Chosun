import { describe, expect, it } from 'vitest';
import { Inventory } from '../../src/characters/Inventory';
import { Player } from '../../src/characters/Player';
import { createZoneMap } from '../../src/data/gameMap';
import { BAG_SIZE, itemDef } from '../../src/data/items';
import { DISCIPLINES, SKILLS, SKILL_IDS, fullDrill, mastered, stageOf, trainPerSec } from '../../src/data/skills';
import { carryOver, growthMark, loadGrowth, newPlay } from '../../src/online/growth';
import { STORAGE_SIZE, applyMoves, readMoves, storageChange, type StorageMove, type StoredItem } from '../../src/online/storage';
import { ORB_LOOKS } from '../../src/scenes/orbLooks';
import { restore, restorePlayer, snapshot } from '../../src/systems/save';
import { World, type PlayerIntent, type WorldEvent } from '../../src/systems/World';
import { seeded } from '../helpers/archerTrace';
import { FakeServer, playOnline, strong } from '../helpers/ledger';

const stages = DISCIPLINES.muhyeong!;
const IDLE: PlayerIntent = { move: { x: 0, y: 0 }, attack: false, skill: false };
function world(level = 200): World {
  const w = new World(createZoneMap('forest'), seeded(1), () => 1.7e12, { classId: 'swordsman' });
  const { player } = w;
  player.level = level;
  player.refreshStats();
  player.autoAttack = false;
  player.skills.learn('muhyeong');
  player.skills.equip('muhyeong', 0);
  player.mp = player.stats.maxMp;
  player.facing = { x: 0, y: -1 };
  (w as unknown as { spawner: { update(): unknown[] } }).spawner.update = () => [];
  w.monsters.splice(1);
  const m = w.monsters[0];
  m.pos = { x: player.pos.x, y: player.pos.y - 4 };
  m.hp = 1e9;
  m.update = () => undefined;
  return w;
}
function cast(w: World): WorldEvent[] {
  const out: WorldEvent[] = [];
  w.player.skills.states.muhyeong.cooldownLeft = 0;
  w.player.mp = w.player.stats.maxMp;
  for (let i = 0; i < 90; i++) {
    w.update(1 / 60, { ...IDLE, ...(i === 0 ? { slot: 0 } : {}) });
    out.push(...w.drainEvents());
  }
  return out;
}
const counts = (w: World) => (({ uses, hits, drill }) => [uses, hits, drill])(w.player.skills.states.muhyeong);

describe('무형검 열 단계', () => {
  it('단계는 열이고 배율은 정한 대로이며, 필요한 수련은 갈수록 는다', () => {
    expect(stages.map((s) => s.name)).toEqual(['입문', '초식', '숙련', '정교', '완성', '심화', '고수', '절정', '극의', '대성']);
    expect(stages.map((s) => s.rate)).toEqual([2.5, 2.6, 2.7, 2.85, 3, 3.15, 3.3, 3.5, 3.7, 4]);
    expect([stages[0].rate, stages[9].rate]).toEqual([SKILLS.muhyeong.baseDamage, SKILLS.muhyeong.masterDamage]);
    for (let i = 1; i < 9; i++) expect(stages[i].need).toBeGreaterThan(stages[i - 1].need);
    const total = fullDrill(stages);
    // 다섯째 단계까지는 전체의 2%도 안 되고, 마지막 한 단계가 3분의 1을 넘는다
    expect(stages.slice(0, 4).reduce((n, s) => n + s.need, 0) / total).toBeLessThan(0.02);
    expect(stages[8].need / total).toBeGreaterThan(0.33);
    // 잰 자동사냥 1분에 약 11번으로 하루 여덟 시간씩 여섯 달(1,440시간) 안팎
    expect(total / 11 / 60).toBeGreaterThan(1300);
    expect(total / 11 / 60).toBeLessThan(1600);
  });

  it('쌓인 수련으로 단계를 정하고 경계에서 정확히 오른다', () => {
    let sum = 0;
    stages.forEach((s, i) => {
      expect(stageOf(stages, sum)).toEqual({ index: i, gained: 0 });
      if (i > 0) expect(stageOf(stages, sum - 1)).toEqual({ index: i - 1, gained: stages[i - 1].need - 1 });
      sum += s.need;
    });
    const p = new Player({ x: 0, y: 0 }, 'swordsman');
    p.skills.learn('muhyeong');
    p.skills.practice('muhyeong', 2e6, 2e6, 2e6);
    expect(p.skills.states.muhyeong.drill).toBe(fullDrill(stages));
    expect(p.skills.damageRate('muhyeong')).toBe(4);
    expect(mastered('swordsman', p.skills)).toEqual(['muhyeong']);
    expect(SKILL_IDS.filter((id) => DISCIPLINES[id])).toEqual(['muhyeong']);
  });

  it('맞히면 사용, 명중, 수련이 하나씩 늘고, 허공에 쏘면 사용만 늘며 화면에는 알리지 않는다', () => {
    const w = world();
    const events = cast(w);
    expect(counts(w)).toEqual([1, 1, 1]);
    expect(events.some((e) => e.type === 'mastery')).toBe(false);
    w.monsters = [];
    expect(cast(w).some((e) => e.type === 'mastery')).toBe(false);
    expect(counts(w)).toEqual([2, 1, 1]);
    // MP가 모자라면 쏘지 못하고 세지도 않는다
    w.player.skills.states.muhyeong.cooldownLeft = 0;
    w.player.mp = 29;
    w.player.stats.mpRegen = 0;
    w.update(1 / 60, { ...IDLE, slot: 0 });
    for (let i = 0; i < 60; i++) w.update(1 / 60, IDLE);
    expect(counts(w)).toEqual([2, 1, 1]);
  });

  it('단계가 오르면 그 배율로 때리고, 캐릭터의 레벨은 상관없다', () => {
    const p = new Player({ x: 0, y: 0 }, 'swordsman');
    p.skills.learn('muhyeong');
    let sum = 0;
    for (const s of stages) {
      p.skills.states.muhyeong.drill = sum;
      for (const level of [100, 1000]) {
        p.level = level;
        expect(p.skills.damageRate('muhyeong')).toBe(s.rate);
      }
      sum += s.need;
    }
  });

  it('저장했다 읽어도 그대로이고, 옛 기록은 0에서 시작하며, 다른 무공의 기록에는 섞이지 않는다', () => {
    const w = world();
    Object.assign(w.player.skills.states.muhyeong, { uses: 1234, hits: 1000, drill: 1100 });
    const saved = JSON.parse(JSON.stringify(snapshot(w))) as { skills: Record<string, object> };
    const again = new World(createZoneMap('forest'), seeded(1), () => 1.7e12, { classId: 'swordsman' });
    expect(restore(again, saved)).toBe(true);
    expect(counts(again)).toEqual([1234, 1000, 1100]);
    expect(saved.skills.flash).not.toHaveProperty('uses');
    saved.skills.muhyeong = { isLearned: true, autoUseEnabled: true, mastery: 55 };
    restore(again, saved);
    expect([...counts(again), again.player.skills.states.muhyeong.mastery]).toEqual([0, 0, 0, 0]);
    saved.skills.muhyeong = { isLearned: true, uses: 10, hits: 99, drill: 1e9 };
    restore(again, saved);
    expect(counts(again)).toEqual([10, 10, 10]);
  });

  it('열 단계의 모습이 모두 다르고, 크기만이 아니라 다른 것도 함께 바뀐다', () => {
    expect(ORB_LOOKS).toHaveLength(stages.length);
    for (let i = 1; i < ORB_LOOKS.length; i++) {
      const [a, b] = [ORB_LOOKS[i - 1], ORB_LOOKS[i]];
      expect([b.size > a.size, b.spin > a.spin], `${i + 1}단계`).toEqual([true, true]);
      const changed = (Object.keys(b) as (keyof typeof b)[]).filter((k) => !['size', 'spin', 'rays', 'shards', 'rings', 'quake', 'shake'].includes(k) && a[k] !== b[k]);
      expect(changed.length, `${i + 1}단계 ${changed.join()}`).toBeGreaterThan(0);
    }
    expect(ORB_LOOKS.map((l) => l.gold)).toEqual([...Array(8).fill(false), true, true]);
    expect(ORB_LOOKS.map((l) => l.runes)).toEqual([...Array(9).fill(false), true]);
  });
});

describe('무형검 수련의 서버 확인', () => {
  const ready = () => {
    const state = strong('swordsman', 200);
    const skills = state.skills as Record<string, object>;
    skills.muhyeong = { isLearned: true, autoUseEnabled: true, mastery: 0 };
    (state as { slots: unknown[] }).slots = ['flash', 'chainBlade', 'muhyeong'];
    return state;
  };
  const skill = (s: FakeServer) => (s.state.skills as Record<string, { uses: number; hits: number; drill: number }>).muhyeong;

  it('실제 자동사냥의 수련이 서버에 그대로 쌓이고 거절되는 것이 없다', () => {
    const { server, world: w, run } = playOnline(ready(), 3);
    w.toggleAutoHunt();
    run(300);
    expect(server.rejects).toEqual([]);
    expect(skill(server).drill).toBeGreaterThan(30);
    expect(counts(w)).toEqual([skill(server).uses, skill(server).hits, skill(server).drill]);
    expect(growthMark(w, w.zone!.id)).toBe(server.last.mark);
  });

  it('재사용 시간보다 잦은 사용과, 사용보다 많은 수련은 거절한다', () => {
    const s = new FakeServer(ready());
    expect(s.report([['train', 'muhyeong', 500, 500, 0, 500]]).rejects[0][0]).toBe('fast');
    expect(s.report([['train', 'muhyeong', 1, 1, 0, 2]]).rejects[0][0]).toBe('form');
    expect(s.report([['train', 'muhyeong', 0, 0, 1, 0]]).rejects[0][0]).not.toBeUndefined();
    expect(skill(s)).toMatchObject({ uses: 0, hits: 0, drill: 0 });
    // 다른 직업의 무공은 셀 수 없다
    expect(new FakeServer(strong('archer', 200)).report([['train', 'muhyeong', 1, 1, 0, 1]]).rejects).toHaveLength(1);
  });

  it('잡는 것 없이 쏘기만 하면 사용 횟수만 늘고 수련은 곧 멈춘다', () => {
    const s = new FakeServer(ready());
    for (let i = 0; i < 60; i++) {
      s.now += 20_000;
      expect(s.report([['train', 'muhyeong', 4, 4, 0, 4]]).rejects).toEqual([]);
    }
    expect(skill(s)).toMatchObject({ uses: 240, drill: 60 });
    // 한 마리를 잡으면 그만큼 다시 쌓인다
    const type = Object.keys(s.tickets())[0];
    s.now += 20_000;
    expect(s.report([['kill', type, 1, 0], ['train', 'muhyeong', 4, 4, 0, 4]]).rejects).toEqual([]);
    expect(skill(s).drill).toBe(64);
  });

  it('드나들기를 되풀이해도 수련의 한도를 새로 받지 못한다', () => {
    const old = newPlay('a');
    old.train = { 'muhyeong/use': 0.4, 'flash/use': 0.1 };
    old.proof = 3;
    const next = newPlay('a');
    carryOver(old, next, 0);
    expect(next.train).toEqual({ 'muhyeong/use': 0.4, 'flash/use': 0.1 });
    expect(next.proof).toBe(3);
    expect(trainPerSec('muhyeong', 'use')).toBe(1 / SKILLS.muhyeong.cooldown);
  });
});

describe('계정 공유 창고의 규칙', () => {
  let made = 0;
  const id = () => `id-${++made}`;
  const move = (bag: Inventory, stored: StoredItem[], ...moves: StorageMove[]) => applyMoves(bag, stored, moves, 1000, id);
  const total = (bag: Inventory, stored: readonly StoredItem[]) => [...bag.items, ...stored].reduce<Record<string, number>>((sum, i) => ({ ...sum, [i.itemId]: (sum[i.itemId] ?? 0) + i.count }), {});

  it('장비는 등급, 강화, 귀속, 고유 번호를 지킨 채 다른 캐릭터에게 간다. 직업 제한은 막지 않는다', () => {
    const archer = new Inventory();
    archer.put({ itemId: 'longsword1', count: 1, enhancementLevel: 3, bound: true });
    const { result, stored } = move(archer, [], ['in', archer.items[0].uid, 1]);
    expect([result, archer.items.length]).toEqual(['ok', 0]);
    expect(stored[0]).toMatchObject({ itemId: 'longsword1', enhancementLevel: 3, bound: true });
    const sword = new Inventory();
    const out = move(sword, stored, ['out', stored[0].id, 1]);
    expect(out.stored).toEqual([]);
    expect(sword.items[0]).toMatchObject({ itemId: 'longsword1', count: 1, enhancementLevel: 3, bound: true, id: stored[0].id });
    // 다시 넣어도 같은 번호다
    expect(move(sword, [], ['in', sword.items[0].uid, 1]).stored[0].id).toBe(stored[0].id);
  });

  it('겹치는 것은 합치고, 귀속된 것과는 섞지 않으며, 나눠 옮겨도 수가 맞는다', () => {
    const bag = new Inventory();
    bag.add('hide', 500);
    bag.put({ itemId: 'hide', count: 40, enhancementLevel: 0, bound: true });
    expect(bag.items).toHaveLength(2);
    const before = total(bag, []);
    const one = move(bag, [], ['in', bag.items[0].uid, 200]);
    const two = move(bag, one.stored, ['in', bag.items[0].uid, 100], ['in', bag.items[1].uid, 40]);
    expect(two.stored.map((i) => [i.count, i.bound])).toEqual([[300, false], [40, true]]);
    expect(total(bag, two.stored)).toEqual(before);
    const three = move(bag, two.stored, ['out', two.stored[0].id, 50], ['out', two.stored[1].id, 40]);
    expect([three.stored.length, three.stored[0].count, total(bag, three.stored)]).toEqual([1, 250, before]);
    expect(storageChange(two.stored, three.stored)).toEqual({ gone: [two.stored[1].id], kept: [three.stored[0]] });
  });

  it('창고 100칸, 가방 300칸이 차면 거절하고, 수량과 대상을 확인한다', () => {
    const bag = new Inventory();
    for (let i = 0; i < 101; i++) bag.add('longsword1');
    const moves = bag.items.map((i): StorageMove => ['in', i.uid, 1]);
    const { result, stored } = move(bag, [], ...moves.slice(0, 100));
    expect([result, stored.length]).toEqual(['ok', STORAGE_SIZE]);
    expect(move(bag, stored, ['in', bag.items[0].uid, 1]).result).toBe('storage_full');
    const full = new Inventory();
    for (let i = 0; i < BAG_SIZE; i++) full.add('longsword1');
    expect(move(full, stored, ['out', stored[0].id, 1]).result).toBe('bag_full');
    const b = new Inventory();
    b.add('hide', 5);
    b.add('longsword1');
    b.equip(b.items[1].uid);
    expect(move(b, [], ['in', b.equipped.weapon!.uid, 1]).result).toBe('worn');
    expect(move(b, [], ['in', 999, 1]).result).toBe('missing');
    for (const n of [0, -3, 6]) expect(move(b, [], ['in', b.items[0].uid, n]).result).toBe('count');
    expect(move(b, stored, ['out', 'none', 1]).result).toBe('missing');
    expect(move(b, [{ ...stored[0], listed: true }], ['out', stored[0].id, 1]).result).toBe('listed');
  });

  it('요청의 꼴이 아니면 받지 않는다', () => {
    expect(readMoves([['in', 1, 1], ['out', 'x', 2]])).toHaveLength(2);
    for (const bad of [null, {}, [['in', 'x', 1]], [['out', 3, 1]], [['in', 1, 1.5]], [['in', 1]], [['steal', 1, 1]], Array(101).fill(['in', 1, 1])]) expect(readMoves(bad)).toBeNull();
  });

  it('꺼낸 것의 번호는 그사이 주운 것과 겹치지 않고, 모든 종류를 보관할 수 있다', () => {
    const bag = new Inventory();
    bag.nextUid = 50;
    const kinds = ['longsword1', 'book_muhyeong', 'hpPotion', 'hide', 'ring1'].filter((k) => { try { return !!itemDef(k); } catch { return false; } });
    for (const k of kinds) bag.add(k);
    const { stored } = move(bag, [], ...bag.items.map((i): StorageMove => ['in', i.uid, i.count]));
    expect(stored).toHaveLength(kinds.length);
    move(bag, stored, ...stored.map((s): StorageMove => ['out', s.id, s.count]));
    expect(bag.items.every((i) => i.uid < 0)).toBe(true);
    expect(new Set(bag.items.map((i) => i.uid)).size).toBe(kinds.length);
    expect(bag.nextUid).toBe(50 + kinds.length);
  });

  it('귀속과 고유 번호는 서버의 기록과 기기를 오가도 남는다', () => {
    const s = new FakeServer(strong('swordsman', 200));
    (s.state.inventory as object[]).push({ uid: -7, itemId: 'longsword1', count: 1, enhancementLevel: 2, id: 'abc', bound: true });
    const w = new World(createZoneMap('forest'), seeded(1), () => 1.7e12, { classId: 'swordsman' });
    loadGrowth(w, s.state);
    s.report([['sort']]);
    w.player.inventory.sort();
    expect(w.player.inventory.find(-7)).toMatchObject({ id: 'abc', bound: true });
    expect(growthMark(w, s.last.zone)).toBe(s.last.mark);
  });
});

describe('다른 이용자에게 보일 외형', () => {
  it('서버에 저장된 남의 기록에서 직업과 무공만 받아도 단계와 대성, 검기의 모습이 정해진다', () => {
    let sum = 0;
    stages.forEach((s, i) => {
      // 전투력, 골드, 가방처럼 알리지 않아야 할 것은 필요하지 않다
      const saved = JSON.parse(JSON.stringify({ classId: 'swordsman', skills: { muhyeong: { isLearned: true, drill: sum, uses: sum, hits: 0 } } }));
      const other = new Player({ x: 0, y: 0 }, saved.classId);
      restorePlayer(other, saved);
      expect(other.skills.masteryLevel('muhyeong')).toBe(i);
      expect(ORB_LOOKS[other.skills.masteryLevel('muhyeong')]).toBe(ORB_LOOKS[i]);
      expect(mastered(other.classId, other.skills)).toEqual(i === 9 ? ['muhyeong'] : []);
      sum += s.need;
    });
  });
});
