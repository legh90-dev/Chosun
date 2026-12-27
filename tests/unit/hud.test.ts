import { describe, expect, it } from 'vitest';
import { createZoneMap } from '../../src/data/gameMap';
import { TALK_RANGE, TOWN } from '../../src/data/town';
import { HUD_ITEM_IDS, actionSpots, commonSize, defaultHud, readHud } from '../../src/systems/hud';
import { dist, seededRandom } from '../../src/systems/math';
import { planScreen } from '../../src/systems/screenPlan';
import { World, type PlayerIntent, type WorldEvent } from '../../src/systems/World';

describe('HUD 설정', () => {
  it('기기의 종류는 돌려도 바뀌지 않고, 휴대폰, 태블릿, PC를 구분한다', () => {
    for (const [w, h, touch, device] of [[800, 360, true, 'phone'], [360, 800, true, 'phone'], [915, 412, true, 'phone'], [1280, 800, true, 'tablet'], [800, 1280, true, 'tablet'], [1366, 768, false, 'pc'], [1920, 1080, false, 'pc']] as const) {
      expect(planScreen(w, h, touch).device).toBe(device);
    }
  });
  it('저장된 값이 망가져 있으면 그 항목만 기본값으로 둔다', () => {
    expect(readHud(null, 'phone')).toEqual(defaultHud('phone'));
    expect(readHud('엉뚱한 값', 'tablet')).toEqual(defaultHud('tablet'));
    const read = readHud({ sizes: { attack: 'large', skill: 'huge', nothing: 'small' }, clear: 33, fold: 'yes' }, 'phone');
    expect(read).toEqual({ ...defaultHud('phone'), sizes: { ...defaultHud('phone').sizes, attack: 'large' } });
    expect(commonSize(read)).toBeNull();
    expect(commonSize(defaultHud('phone'))).toBe('normal');
  });
  it('태블릿과 PC의 기본값은 비치지 않고 메뉴를 접지 않는다', () => {
    for (const d of ['tablet', 'pc'] as const) expect(defaultHud(d)).toEqual({ sizes: Object.fromEntries(HUD_ITEM_IDS.map((i) => [i, 'normal'])), clear: 0, fold: false });
  });
  it('크기를 어떻게 섞어도 싸움 단추의 누르는 자리가 겹치거나 화면 밖으로 나가지 않는다', () => {
    const sizes = [26, 32, 40, 52, 66];
    for (const attack of [44, 54, 66, 76]) for (const skill of sizes) for (const slot of sizes) for (const auto of sizes) {
      for (const top of [Infinity, 200]) {
      const s = actionSpots({ attack, skill, slot, auto }, top);
      const all = [[s.attack, attack], [s.skill, skill], [s.auto, auto], ...s.slots.map((p) => [p, slot])] as [[number, number], number][];
      all.forEach(([a, ra], i) => {
        expect(a[1] - ra).toBeGreaterThanOrEqual(0);
        for (const [b, rb] of all.slice(i + 1)) expect(Math.hypot(a[0] - b[0], a[1] - b[1])).toBeGreaterThanOrEqual(ra + rb);
      });
      if (auto <= attack) expect(s.auto[0] - auto).toBeGreaterThanOrEqual(0);
      expect(s.slots[0][0]).toBeGreaterThan(s.slots[1][0]);
      expect(s.slots[1][0]).toBeGreaterThan(s.slots[2][0]);
      }
    }
  });
});

const IDLE: PlayerIntent = { move: { x: 0, y: 0 }, attack: false, skill: false };
function run(w: World, seconds: number, intent = IDLE): WorldEvent[] {
  const events: WorldEvent[] = [];
  for (let t = 0; t < seconds; t += 1 / 60) {
    w.update(1 / 60, intent);
    events.push(...w.drainEvents());
  }
  return events;
}
function inTown(): World {
  const w = new World(createZoneMap('forest'), seededRandom(5));
  w.goTown();
  w.drainEvents();
  return w;
}
const npc = (id: string) => TOWN.npcs.find((n) => n.id === id)!;

describe('주민에게 자동으로 가기', () => {
  it('마을 어디에서 출발해도 집과 개울을 돌아 여덟 주민에게 닿는다', () => {
    const w = inTown();
    const rand = seededRandom(11);
    const { collision, size } = w.map;
    for (let i = 0; i < 48; i++) {
      const to = TOWN.npcs[i % 8];
      let from = { x: 0, y: 0 };
      do {
        from = { x: Math.floor(rand() * size) + 0.5, y: Math.floor(rand() * size) + 0.5 };
        w.player.pos = { ...from };
      } while (!collision.isOpen(Math.floor(from.x), Math.floor(from.y)) || w.approach(to) === 'blocked');
      const ends: WorldEvent[] = [];
      for (let t = 0; t < 40 && !ends.length; t++) ends.push(...run(w, 1).filter((e) => e.type === 'talk' || e.type === 'errandFailed'));
      expect(ends, `${from.x},${from.y} → ${to.id}`).toEqual([{ type: 'talk', npc: to }]);
      expect(w.heading).toBeNull();
    }
  });
  it('이미 가까우면 걷지 않고 바로 말을 건다', () => {
    const w = inTown();
    const smith = npc('smith');
    w.player.pos = { x: smith.pos.x, y: smith.pos.y + TALK_RANGE - 0.1 };
    const at = { ...w.player.pos };
    expect(w.approach(smith)).toBe('near');
    expect(run(w, 0.2).filter((e) => e.type === 'talk')).toEqual([{ type: 'talk', npc: smith }]);
    expect(w.player.pos).toEqual(at);
  });
  it('가는 중에 다른 주민을 고르면 그쪽에게만 말을 건다', () => {
    const w = inTown();
    expect(w.approach(npc('keeper'))).toBe('going');
    run(w, 1);
    expect(w.approach(npc('inn'))).toBe('going');
    expect(w.heading).toBe(npc('inn'));
    expect(run(w, 20).filter((e) => e.type === 'talk').map((e) => e.type === 'talk' && e.npc.id)).toEqual(['inn']);
  });
  it('직접 움직이거나 그만두라고 하면 멈춘다', () => {
    const w = inTown();
    w.approach(npc('keeper'));
    run(w, 0.5);
    run(w, 0.1, { ...IDLE, move: { x: 1, y: 0 } });
    expect(w.heading).toBeNull();
    w.approach(npc('keeper'));
    run(w, 0.3);
    w.stay();
    const at = { ...w.player.pos };
    expect(run(w, 1).filter((e) => e.type === 'talk' || e.type === 'errandFailed')).toEqual([]);
    expect(dist(at, w.player.pos)).toBeLessThan(0.01);
  });
  it('길이 없으면 걷지 않고 알린다', () => {
    const w = inTown();
    const { collision } = w.map;
    const real = collision.isOpen.bind(collision);
    const [cx, cy] = [Math.floor(w.player.pos.x), Math.floor(w.player.pos.y)];
    collision.isOpen = (x, y) => Math.max(Math.abs(x - cx), Math.abs(y - cy)) !== 2 && real(x, y);
    expect(w.approach(npc('master'))).toBe('blocked');
    expect(w.heading).toBeNull();
  });
  it('걷다가 막히면 2.5초 뒤에 그만두고 한 번만 알린다', () => {
    const w = inTown();
    w.approach(npc('master'));
    run(w, 1);
    const at = { ...w.player.pos };
    const events: WorldEvent[] = [];
    for (let t = 0; t < 300; t++) {
      w.update(1 / 60, IDLE);
      Object.assign(w.player.pos, at);
      events.push(...w.drainEvents());
    }
    expect(events.filter((e) => e.type === 'errandFailed')).toHaveLength(1);
    expect(w.heading).toBeNull();
  });
  it('사냥터와 쓰러진 때에는 가지 않는다', () => {
    const w = new World(createZoneMap('forest'), seededRandom(5));
    expect(w.approach(npc('smith'))).toBe('refused');
    w.goTown();
    w.player.hp = 0;
    expect(w.approach(npc('smith'))).toBe('refused');
  });
});
