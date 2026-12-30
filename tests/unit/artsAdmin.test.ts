import { describe, expect, it } from 'vitest';
import { ARTS, artUsesAt } from '../../src/data/mastery';
import type { ClassId } from '../../src/data/classes';
import { skillsOf } from '../../src/data/skills';
import { ORB_LOOKS } from '../../src/scenes/orbLooks';
import { ArtPreview } from '../../src/systems/ArtPreview';
import { artsOfClass, changeArt, readArtAsk, withArts } from '../../src/systems/artsAdmin';
import { LocalTown } from '../../src/systems/localTown';
import { snapshot } from '../../src/systems/save';
import { World } from '../../src/systems/World';
import { createZoneMap } from '../../src/data/gameMap';

const worldOf = (classId: ClassId) => {
  const world = new World(createZoneMap('forest'), () => 0.5, () => 0, { classId });
  world.player.level = 200;
  world.player.refreshStats();
  return world;
};
const memory = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) }; };
const CLASS_IDS: ClassId[] = ['swordsman', 'archer'];
const serialize = (w: World) => snapshot(w);

describe('관리자의 무공 시험 규칙', () => {
  it('두 직업의 액티브 무공은 모두 열 가지다', () => {
    expect(CLASS_IDS.flatMap(artsOfClass).sort()).toEqual(Object.keys(ARTS).sort());
  });
  it('자기 직업의 액티브 무공과 1~10단계만 받는다', () => {
    const passive = skillsOf('swordsman').find((id) => !ARTS[id])!;
    for (const bad of [{}, { action: 'x' }, { action: 'learn' }, { action: 'learn', skill: '__proto__' }, { action: 'learn', skill: passive }, { action: 'learn', skill: artsOfClass('archer')[0] },
      ...[0, 11, 1.5, '3', null, undefined].map((stage) => ({ action: 'stage', skill: 'flash', stage }))]) expect(readArtAsk(bad, 'swordsman'), JSON.stringify(bad)).toBeNull();
    expect(readArtAsk({ action: 'stage', skill: 'flash', stage: 10, gold: 5 } as object, 'swordsman')).toEqual({ action: 'stage', skill: 'flash', stage: 10 });
  });
  for (const classId of CLASS_IDS) for (const id of artsOfClass(classId)) {
    it(`${id}: 익히고, 1~10단계로 올리고 내리고, 초기화한다`, () => {
      const { player } = worldOf(classId);
      const { skills } = player;
      if (skills.states[id].isLearned) changeArt(player, { action: 'forget', skill: id });
      expect(changeArt(player, { action: 'stage', skill: id, stage: 3 }).result).toBe('invalid');
      expect(changeArt(player, { action: 'learn', skill: id })).toEqual({ result: 'ok', from: 0, to: 1 });
      expect(changeArt(player, { action: 'learn', skill: id }).result).toBe('same');
      for (const stage of [2, 3, 4, 5, 6, 7, 8, 9, 10, 1]) {
        expect(changeArt(player, { action: 'stage', skill: id, stage }).to).toBe(stage);
        expect(skills.states[id].art).toBe(artUsesAt(id, stage - 1));
        expect(skills.masteryLevel(id)).toBe(id === 'muhyeong' ? stage - 1 : skills.masteryLevel(id));
      }
      skills.equip(id, 0);
      expect(changeArt(player, { action: 'forget', skill: id }).to).toBe(0);
      expect(skills.isEquipped(id)).toBe(false);
      expect(skills.states[id]).toMatchObject({ isLearned: false, mastery: 0, uses: 0, hits: 0, drill: 0, art: 0 });
    });
  }
  it('되돌리면 무공만 바뀌고 없던 칸은 사라진다', () => {
    expect(withArts({ gold: 5, skills: 1, slots: 2, arts: 3 }, { skills: 9, slots: 8 })).toEqual({ gold: 5, skills: 9, slots: 8 });
  });
});

describe('서버 없는 시험판의 무공 시험', () => {
  it('시험 캐릭터만 바꾸고, 끝내면 시험 전과 똑같다', async () => {
    const world = worldOf('swordsman');
    const { player } = world;
    player.skills.learn('flash');
    player.skills.equip('flash', 2);
    player.skills.useArt('flash', 7);
    Object.assign(player.skills.states.flash, { mastery: 42.5 });
    const before = JSON.stringify(serialize(world));
    Object.defineProperty(world.devShop, 'available', { value: true });
    let saved = 0;
    const town = new LocalTown(world, memory() as unknown as Storage, () => void saved++, () => 0.5, () => 1000);
    expect(await town.arts({ action: 'look' })).toMatchObject({ result: 'ok', testing: null, log: [] });
    expect((await town.arts({ action: 'learn', skill: 'muhyeong' })).result).toBe('idle');
    expect((await town.arts({ action: 'end' })).result).toBe('idle');
    expect(JSON.stringify(serialize(world))).toBe(before);
    expect((await town.arts({ action: 'begin' })).testing).toBe(1000);
    expect((await town.arts({ action: 'begin' })).result).toBe('same');
    await town.arts({ action: 'learn', skill: 'muhyeong' });
    await town.arts({ action: 'stage', skill: 'muhyeong', stage: 10 });
    await town.arts({ action: 'forget', skill: 'flash' });
    expect(player.skills.masteryLevel('muhyeong')).toBe(9);
    const end = await town.arts({ action: 'end' });
    expect(end.testing).toBeNull();
    expect(end.log.map((l) => [l.action, l.skill, l.from, l.to])).toEqual([['end', null, 0, 0], ['forget', 'flash', 1, 0], ['stage', 'muhyeong', 1, 10], ['learn', 'muhyeong', 0, 1], ['begin', null, 0, 0]]);
    expect(JSON.stringify(serialize(world))).toBe(before);
    expect(saved).toBeGreaterThan(4);
  });
  it('개발자 상점을 쓸 수 없으면 아무것도 하지 않는다', async () => {
    const world = worldOf('archer');
    Object.defineProperty(world.devShop, 'available', { get: () => false });
    expect((await new LocalTown(world, memory() as unknown as Storage, () => undefined).arts({ action: 'begin' })).result).toBe('denied');
  });
});

describe('무공 미리 보기', () => {
  for (const classId of CLASS_IDS) for (const id of artsOfClass(classId)) {
    it(`${id}: 열 단계를 모두 보여 주고 진짜 캐릭터는 그대로다`, () => {
      const world = worldOf(classId);
      const { player } = world;
      const records: unknown[] = [];
      player.record = (e) => void records.push(e);
      const before = JSON.stringify(serialize(world)) + JSON.stringify([player.pos, player.hp, player.mp, player.facing]);
      const show = new ArtPreview(player);
      const damage: number[] = [];
      for (let stage = 1; stage <= 10; stage++) {
        show.play(id, stage);
        const events = show.update(0);
        for (let i = 0; i < 120; i++) events.push(...show.update(1 / 60));
        expect(events.filter((e) => e.type === 'skillUsed'), `${id} ${stage}`).toHaveLength(1);
        expect(show.world.player.skills.artLevel(id)).toBe(stage - 1);
        expect(show.world.player.pos).toEqual(player.pos);
        const hits = events.filter((e) => e.type === 'damage' && e.target === 'monster');
        damage.push(hits.reduce((n, e) => n + (e.type === 'damage' ? e.amount : 0), 0));
        if (ARTS[id]!.power === 'damage') expect(hits.length).toBeGreaterThan(0);
        if (id === 'muhyeong') expect(events.filter((e) => e.type === 'orbHit').map((e) => (e.type === 'orbHit' ? e.tier : -1))[0]).toBe(stage - 1);
        expect(events.some((e) => e.type === 'monsterDeath')).toBe(false);
      }
      if (ARTS[id]!.power === 'damage') expect(damage[9]).toBeGreaterThan(damage[0]);
      expect(JSON.stringify(serialize(world)) + JSON.stringify([player.pos, player.hp, player.mp, player.facing])).toBe(before);
      expect(records).toEqual([]);
    });
  }
  it('무형검은 열 단계의 모습 자료가 모두 다르다', () => {
    expect(new Set(ORB_LOOKS.map((l) => JSON.stringify(l))).size).toBe(10);
  });
});
