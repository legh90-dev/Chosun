import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { ClassId } from '../../src/data/classes';
import { createZoneMap } from '../../src/data/gameMap';
import { ARTS, ART_NEED, ART_OPEN, ART_NEED_OF, ART_STAGES, artStage, artUsesAt } from '../../src/data/mastery';
import { DISCIPLINES, SKILLS, SKILL_IDS, atMastery, mastered, trainPerSec, type SkillId } from '../../src/data/skills';
import { carryOver, newPlay, outdated } from '../../src/online/growth';
import { restore, snapshot } from '../../src/systems/save';
import { World, type PlayerIntent, type WorldEvent } from '../../src/systems/World';
import { seeded } from '../helpers/archerTrace';
import { FakeServer } from '../helpers/ledger';

const ids = Object.keys(ARTS) as SkillId[];
const OPEN = [...ART_OPEN];
// 규칙은 열 무공 모두에서 확인한다. 지금 열려 있는 것은 맨 아래의 '검객부터 연다'에서 본다.
beforeAll(() => ids.forEach((id) => ART_OPEN.add(id)));
afterAll(() => { ART_OPEN.clear(); OPEN.forEach((id) => ART_OPEN.add(id)); });

const IDLE: PlayerIntent = { move: { x: 0, y: 0 }, attack: false, skill: false };
/** 무공 하나를 첫 칸에 낀 캐릭터와, 움직이지 않는 적 near마리 */
function world(id: SkillId, near = 1, away = 1.5): World {
  const w = new World(createZoneMap('forest'), seeded(1), () => 1.7e12, { classId: SKILLS[id].category as ClassId });
  const { player } = w;
  player.level = 300;
  player.refreshStats();
  player.autoAttack = false;
  player.skills.learn(id);
  player.skills.equip(id, 0);
  player.mp = player.stats.maxMp;
  player.facing = { x: 0, y: -1 };
  (w as unknown as { spawner: { update(): unknown[] } }).spawner.update = () => [];
  w.monsters.splice(near);
  w.monsters.forEach((m, i) => {
    m.pos = { x: player.pos.x + (i - (near - 1) / 2) * 0.4, y: player.pos.y - away };
    m.hp = 1e9;
    m.update = () => undefined;
  });
  return w;
}
function run(w: World, sec: number, first: Partial<PlayerIntent> = {}): WorldEvent[] {
  const out: WorldEvent[] = [];
  for (let i = 0; i < sec * 60; i++) {
    w.update(1 / 60, { ...IDLE, ...(i === 0 ? first : {}) });
    out.push(...w.drainEvents());
  }
  return out;
}
const art = (w: World, id: SkillId) => w.player.skills.states[id].art;

describe('액티브 무공의 열 단계 숙련', () => {
  it('액티브 열 가지에만 있고 패시브에는 없다', () => {
    expect([...ids].sort()).toEqual(SKILL_IDS.filter((id) => SKILLS[id].mode === 'active').sort());
    expect(ids).toHaveLength(10);
    for (const id of SKILL_IDS.filter((i) => SKILLS[i].mode === 'passive')) expect(trainPerSec(id, 'art')).toBe(0);
  });

  it('정한 횟수에서 정확히 오르고, 1단계는 아무것도 바꾸지 않으며 갈수록 세진다', () => {
    expect(ART_NEED).toEqual([100, 200, 400, 800, 3200, 12_800, 51_200, 204_800, 819_200]);
    for (const list of [ART_NEED, ...Object.values(ART_NEED_OF)]) expect(list).toHaveLength(ART_STAGES - 1);
    const at = [0, 100, 300, 700, 1500, 4700, 17_500, 68_700, 273_500, 1_092_700];
    at.forEach((uses, i) => {
      expect([artUsesAt('flash', i), artStage('flash', uses).index, artStage('flash', uses).gained]).toEqual([uses, i, 0]);
      if (i) expect(artStage('flash', uses - 1).index).toBe(i - 1);
    });
    expect(artStage('flash', 5e6)).toMatchObject({ index: 9, need: 0 });
    for (const id of ids) {
      const { rate } = ARTS[id]!;
      expect([rate.length, rate[0]]).toEqual([ART_STAGES, 1]);
      rate.forEach((r, i) => i && expect(r).toBeGreaterThanOrEqual(rate[i - 1]));
      expect(rate[9]).toBeLessThanOrEqual(1.3);
    }
  });

  it('무형검은 앞의 수련과 새 숙련 가운데 높은 단계 하나만 세며, 어느 쪽으로도 약해지거나 400%를 넘지 않는다', () => {
    const { skills, classId } = world('muhyeong').player;
    const s = skills.states.muhyeong;
    const stages = DISCIPLINES.muhyeong!;
    const drills = stages.map((_, i) => stages.slice(0, i).reduce((n, x) => n + x.need, 0));
    drills.forEach((drill, old) => {
      for (let now = 0; now < 10; now++) {
        s.drill = drill;
        s.art = artUsesAt('muhyeong', now);
        expect(skills.damageRate('muhyeong')).toBe(stages[Math.max(old, now)].rate);
        expect(skills.damageRate('muhyeong')).toBeGreaterThanOrEqual(stages[old].rate);
        expect(s.drill).toBe(drill);
        expect(mastered(classId, skills).length).toBe(old === 9 || now === 9 ? 1 : 0);
      }
    });
  });

  it('다른 무공은 숙련도(%)의 위력에 단계의 배율을 한 번만 곱하고 숙련도는 건드리지 않는다', () => {
    for (const id of ids.filter((i) => ARTS[i]!.power === 'damage')) {
      const { skills } = world(id).player;
      for (const mastery of [0, 37.5, 100]) for (let i = 0; i < 10; i++) {
        Object.assign(skills.states[id], { mastery, art: artUsesAt(id, i) });
        expect(skills.damageRate(id)).toBeCloseTo(atMastery([SKILLS[id].baseDamage, SKILLS[id].masterDamage], mastery) * ARTS[id]!.rate[i], 10);
        expect(skills.states[id].mastery).toBe(mastery);
      }
    }
  });
});

describe('숙련을 세는 때', () => {
  it.each(ids)('%s: 적에게 한 번 쓰면 한 번만 센다. 여럿을 맞히거나 이어 쳐도 같다', (id) => {
    const w = world(id, 5);
    w.player.skills.states[id].mastery = 100;
    w.player.hp = w.player.maxHp * 0.3;
    const events = run(w, 3, { slot: 0 });
    expect(events.filter((e) => e.type === 'skillUsed')).toHaveLength(1);
    expect(art(w, id)).toBe(1);
  });

  it.each(ids.filter((i) => i !== 'calmMind'))('%s: 적이 없는 곳에 쓴 것은 세지 않는다', (id) => {
    const w = world(id, 1, 40);
    expect(run(w, 2, { slot: 0 }).some((e) => e.type === 'skillUsed')).toBe(true);
    expect(art(w, id)).toBe(0);
  });

  it('쿨타임이나 MP가 모자라 나가지 않은 것, 채울 것이 없는 도심경은 세지 않는다', () => {
    const w = world('flash');
    run(w, 0.5, { slot: 0 });
    for (let i = 0; i < 5; i++) run(w, 0.2, { slot: 0 });
    expect(art(w, 'flash')).toBe(1);
    const poor = world('flash');
    poor.player.mp = 0;
    run(poor, 0.1, { slot: 0 });
    const calm = world('calmMind');
    calm.player.hp = calm.player.maxHp;
    calm.player.mp = calm.player.stats.maxMp;
    run(calm, 0.1, { slot: 0 });
    expect([art(poor, 'flash'), art(calm, 'calmMind')]).toEqual([0, 0]);
  });

  it('자동 사냥도 똑같이 세고, 단계가 오르는 순간 한 번 알린다', () => {
    const w = world('flash');
    w.player.skills.states.flash.art = 99;
    w.toggleAutoHunt();
    const events = run(w, 10);
    const used = events.filter((e) => e.type === 'skillUsed').length;
    expect(used).toBeGreaterThan(0);
    expect(art(w, 'flash')).toBe(99 + used);
    expect(events.filter((e) => e.type === 'artStage')).toEqual([{ type: 'artStage', id: 'flash', stage: 2 }]);
  });

  it('무형검은 앞의 수련이 같거나 더 높으면 모습이 그대로라고 함께 알리고, 수련 자체의 오름은 알리지 않는다', () => {
    const rises = (drill: number, uses = 99) => {
      const w = world('muhyeong');
      Object.assign(w.player.skills.states.muhyeong, { art: uses, drill });
      return run(w, 3, { slot: 0 }).filter((e) => e.type === 'artStage');
    };
    expect(rises(0)).toEqual([{ type: 'artStage', id: 'muhyeong', stage: 2 }]);
    for (const drill of [500, 15_000]) expect(rises(drill)).toEqual([{ type: 'artStage', id: 'muhyeong', stage: 2, hidden: true }]);
    expect(rises(499, 5)).toEqual([]);
  });

  it.each(ids)('%s: 10단계여도 재사용 시간, 닿는 거리, 대상과 타격의 수는 1단계와 같다', (id) => {
    const shape = (uses: number) => {
      const w = world(id, 5);
      const s = w.player.skills.states[id];
      Object.assign(s, { mastery: 100, art: uses });
      w.player.hp = w.player.maxHp * 0.3;
      const events = run(w, 3, { slot: 0 });
      return {
        hits: events.filter((e) => e.type === 'damage' && e.target !== 'player').length, at: { ...w.player.pos }, cool: Math.round(s.cooldownLeft * 1000), mp: Math.round(w.player.mp),
        swings: events.flatMap((e) => (e.type === 'slash' ? [[e.reach, e.arc, e.hits]] : [])), radius: events.flatMap((e) => (e.type === 'skillUsed' ? [e.radius] : [])),
      };
    };
    // 도심경은 MP를 채울 수도 있어 MP는 다른 무공에서만 견준다.
    const [one, ten] = [shape(0), shape(artUsesAt(id, 9))];
    expect(id === 'calmMind' ? { ...ten, mp: 0 } : ten).toEqual(id === 'calmMind' ? { ...one, mp: 0 } : one);
  });
});

describe('저장과 서버의 확인', () => {
  const state = (id: SkillId, more: object = {}) => {
    const w = world(id);
    Object.assign(w.player.skills.states[id], { mastery: 62.5, ...more });
    return snapshot(w);
  };
  const saved = (s: FakeServer) => (s.state.arts ?? {}) as Partial<Record<SkillId, number>>;

  it('옛 기록에는 아무것도 더하지 않고, 센 뒤에도 앞의 무공 기록은 그대로다', () => {
    const before = state('muhyeong', { mastery: 0, uses: 310, hits: 300, drill: 305 });
    expect(before).not.toHaveProperty('arts');
    const s = new FakeServer(before);
    const skills = JSON.stringify(s.state.skills);
    s.report([]);
    expect(s.state).not.toHaveProperty('arts');
    s.report([['art', 'muhyeong', 3]]);
    expect(saved(s)).toEqual({ muhyeong: 3 });
    expect(JSON.stringify(s.state.skills)).toBe(skills);
    const back = world('muhyeong');
    restore(back, JSON.parse(JSON.stringify({ ...before, arts: { muhyeong: 250 } })));
    expect(back.player.skills.states.muhyeong).toMatchObject({ uses: 310, hits: 300, drill: 305, art: 250 });
    expect(snapshot(back).arts).toEqual({ muhyeong: 250 });
  });

  it('망가진 값은 버리고, 다른 직업이나 익히지 않은 무공, 패시브의 값은 읽지 않는다', () => {
    const w = world('flash');
    const base = snapshot(w);
    for (const [value, want] of [[-5, 0], ['9', 0], [NaN, 0], [12.7, 12], [null, 0]] as const) {
      restore(w, { ...base, arts: { flash: value, volley: 50, crescent: 70, ironWall: 90 } });
      expect(w.player.skills.states.flash.art).toBe(want);
      expect([art(w, 'volley'), art(w, 'crescent'), art(w, 'ironWall')]).toEqual([0, 0, 0]);
    }
  });

  it('재사용 시간보다 잦은 횟수, 익히거나 끼지 않은 무공, 이상한 값은 거절하고 단계를 직접 정할 수 없다', () => {
    const s = new FakeServer(state('flash'));
    const before = JSON.stringify(s.state.skills);
    s.now += 30_000;
    const { rejects } = s.report([['art', 'flash', 40], ['art', 'crescent', 1], ['art', 'ironWall', 1], ['art', 'volley', 1], ['art', 'flash', -1], ['art', 'flash', 0], ['art', 'flash', 1.5], ['art', 'flash', 1e12], ['art', '__proto__', 1], ['arts', { flash: 1e9 }]]);
    expect(rejects.map(([why]) => why)).toEqual(['fast', 'unlearned', 'form', 'unlearned', 'form', 'form', 'form', 'fast', 'form', 'form']);
    expect([saved(s), JSON.stringify(s.state.skills)]).toEqual([{}, before]);
  });

  it('잡은 것 없이 쓰기만 하면 60번까지만 세고, 무공마다 따로 센다', () => {
    const w = world('flash');
    for (const [i, id] of (['chainBlade', 'crescent'] as const).entries()) { w.player.skills.learn(id); w.player.skills.equip(id, i + 1); }
    const s = new FakeServer(snapshot(w));
    for (let i = 0; i < 20; i++) {
      s.now += 60_000;
      expect(s.report([['art', 'flash', 10], ['art', 'chainBlade', 8]]).rejects).toEqual([]);
    }
    expect(saved(s)).toEqual({ flash: 60, chainBlade: 60 });
    s.now += 60_000;
    s.report([['kill', 'rabbit', 1, 0], ['kill', 'rabbit', 2, 1], ['art', 'flash', 10], ['art', 'crescent', 7]]);
    expect(saved(s)).toEqual({ flash: 70, chainBlade: 60, crescent: 7 });
  });

  it('드나들어도 한도를 새로 받지 못하고, 옛 화면은 새로 열어야 한다', () => {
    const s = new FakeServer(state('flash'));
    s.now += 1000;
    s.report([['art', 'flash', 4]]);
    const again = newPlay('b');
    carryOver(s.play, again, s.now);
    expect(again.proofs).toEqual({ flash: 56 });
    s.play = again;
    s.now += 1000;
    expect(s.report([['art', 'flash', 3]]).rejects.map(([w]) => w)).toEqual(['fast']);
    expect([outdated('archer', 14), outdated('swordsman', 14), outdated('archer', 15)]).toEqual([true, true, false]);
  });
});

describe('검객부터 연다', () => {
  beforeAll(() => { ART_OPEN.clear(); OPEN.forEach((id) => ART_OPEN.add(id)); });
  const cast = (id: SkillId) => {
    const w = world(id);
    const sent: unknown[] = [];
    w.player.record = (e) => { if (e[0] === 'art') sent.push(e); };
    if (SKILLS[id].effect.kind === 'heal') w.player.hp = 1;
    const used = run(w, 1.5, { slot: 0 }).filter((e) => e.type === 'skillUsed').length;
    return { used, count: art(w, id), sent: sent.length };
  };
  it('열린 것은 검객의 액티브 넷이다', () => {
    expect([...OPEN].sort()).toEqual(ids.filter((id) => SKILLS[id].category === 'swordsman').sort());
  });
  it.each(ids)('%s: 검객의 것만 횟수가 쌓이고, 궁수의 것은 쌓이지도 서버에 보내지도 않는다', (id) => {
    const open = SKILLS[id].category === 'swordsman' ? 1 : 0;
    expect(cast(id)).toEqual({ used: 1, count: open, sent: open });
  });
  it('서버도 궁수의 횟수를 받지 않고, 검객의 것은 받는다', () => {
    const bow = new FakeServer(snapshot(world('volley')));
    expect(bow.report([['art', 'volley', 1]]).rejects.map(([w]) => w)).toEqual(['form']);
    expect(bow.state).not.toHaveProperty('arts');
    expect(new FakeServer(snapshot(world('flash'))).report([['art', 'flash', 1]]).rejects).toEqual([]);
  });
});
