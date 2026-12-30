import { describe, expect, it } from 'vitest';
import { createZoneMap } from '../../src/data/gameMap';
import { GRADES, ITEMS, itemDef, itemFor, usableBy, type EquipmentItem, type Grade } from '../../src/data/items';
import { gearPool, rollLoot } from '../../src/data/loot';
import { MONSTERS, type MonsterType } from '../../src/data/monsters';
import { pedlarGear } from '../../src/data/pedlar';
import { FIXED_GOODS, RANDOM_GOODS } from '../../src/data/shop';
import { Monster } from '../../src/monsters/Monster';
import { seededRandom } from '../../src/systems/math';
import { World, type PlayerIntent, type WorldEvent } from '../../src/systems/World';

const IDLE: PlayerIntent = { move: { x: 0, y: 0 }, attack: false, skill: false };
const royal = itemDef('taejoBow') as EquipmentItem;
const model = itemDef('bow6') as EquipmentItem;

describe('태조의 궁', () => {
  it('칠지도와 똑같은 밸런스 정책을 따른다: 등급, 레벨, 능력치, 값, 강화의 바탕이 같다', () => {
    const { id: _a, name: _b, description: _c, appearanceId: _d, kind: _e, ...bow } = royal;
    const { id: _f, name: _g, description: _h, appearanceId: _i, kind: _j, ...sword } = itemDef('chiljido') as EquipmentItem;
    expect(bow).toEqual(sword);
  });

  it('궁수만 드는 신화 무기이고, 겉모습 말고는 기존 신화 활과 같다', () => {
    expect(royal).toMatchObject({ grade: 'mythic', slot: 'weapon', kind: 'bow', appearanceId: 'taejoBow', weaponEffect: null, unique: true });
    expect([usableBy(royal, 'archer'), usableBy(royal, 'swordsman')]).toEqual([true, false]);
    const { id: _a, name: _b, description: _c, appearanceId: _d, unique: _e, ...rest } = royal;
    const { id: _f, name: _g, description: _h, appearanceId: _i, unique: _j, ...same } = model;
    expect(rest).toEqual(same);
    expect(royal.stats).not.toBe(model.stats);
    expect([model.appearanceId, model.unique]).toEqual(['legendBow', false]);
  });

  it('상점, 봇짐장수, 전리품 어디에서도 얻을 수 없다', () => {
    const goods = JSON.stringify([FIXED_GOODS, RANDOM_GOODS]);
    expect(goods).not.toContain('taejoBow');
    for (const g of Object.keys(GRADES) as Grade[]) expect(pedlarGear(g, 1, 1000).map((i) => i.id)).not.toContain('taejoBow');
    for (const id of ITEMS.keys()) if (id !== 'taejoBow') expect(itemFor(id, 'archer')).not.toBe('taejoBow');
    const rand = seededRandom(7);
    for (const t of Object.keys(MONSTERS) as MonsterType[]) {
      for (const g of Object.keys(GRADES) as Grade[]) expect(JSON.stringify(gearPool(t, g))).not.toContain('taejoBow');
      for (let i = 0; i < 200; i++) expect(rollLoot(t, rand)).not.toContain('taejoBow');
    }
  });

  /** 같은 난수로 같은 싸움을 하며 일어난 일과 화살의 자리를 모두 적는다 */
  function fight(bow: string, auto: boolean): { log: string[]; shots: number } {
    const w = new World(createZoneMap('forest'), seededRandom(5), () => 0, { classId: 'archer' });
    w.player.level = 300;
    w.player.inventory.add(bow);
    w.player.inventory.equip(w.player.inventory.items[0].uid);
    w.player.refreshStats();
    const { x, y } = w.player.pos;
    w.monsters = [[4, 0], [5, 1.5], [8, 2]].map(([dx, dy]) => Object.assign(new Monster('dhole', { x: x + dx, y: y + dy }), { hp: 1e7 }));
    if (auto) w.toggleAutoHunt();
    const log: string[] = [];
    let shots = 0;
    for (let t = 0; t < 1200; t++) {
      w.update(1 / 60, auto ? IDLE : { ...IDLE, attack: true });
      for (const e of w.drainEvents() as WorldEvent[]) {
        if (e.type === 'damage') shots++;
        if (e.type === 'damage' || e.type === 'miss' || e.type === 'weaponEffect') log.push(`${t} ${JSON.stringify(e)}`);
      }
      log.push(`${w.player.attackCooldown.toFixed(6)} ${w.player.pos.x.toFixed(4)} ${w.player.pos.y.toFixed(4)} ${w.playerShots.map((p) => `${p.kind} ${p.pos.x.toFixed(4)} ${p.pos.y.toFixed(4)}`).join(' ')}`);
    }
    return { log, shots };
  }
  it.each([['손으로 쏠 때', false], ['자동사냥', true]] as const)('%s: 피해, 사거리, 공격 속도, 쿨다운이 기존 신화 활과 한 치도 다르지 않다', (_, auto) => {
    const [a, b] = [fight('taejoBow', auto), fight('bow6', auto)];
    expect(a.shots).toBeGreaterThan(8);
    expect(a.log).toEqual(b.log);
  });
});
