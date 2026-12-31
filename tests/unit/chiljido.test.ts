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
const seven = itemDef('chiljido') as EquipmentItem;
const model = itemDef('sword6') as EquipmentItem;

describe('칠지도', () => {
  it('검객만 드는 신화 무기이고, 겉모습 말고는 기존 신화 검과 같다', () => {
    expect(seven).toMatchObject({ grade: 'mythic', slot: 'weapon', kind: 'sword', appearanceId: 'chiljido', weaponEffect: null, unique: true });
    expect([usableBy(seven, 'swordsman'), usableBy(seven, 'archer')]).toEqual([true, false]);
    const { id: _a, name: _b, description: _c, appearanceId: _d, unique: _e, ...rest } = seven;
    const { id: _f, name: _g, description: _h, appearanceId: _i, unique: _j, ...same } = model;
    expect(rest).toEqual(same);
    expect(seven.stats).not.toBe(model.stats);
    expect([model.appearanceId, model.unique]).toEqual(['legendSword', false]);
  });

  it('상점, 봇짐장수, 전리품 어디에서도 얻을 수 없다', () => {
    const goods = JSON.stringify([FIXED_GOODS, RANDOM_GOODS]);
    expect(goods).not.toContain('chiljido');
    for (const g of Object.keys(GRADES) as Grade[]) expect(pedlarGear(g, 1, 1000).map((i) => i.id)).not.toContain('chiljido');
    for (const id of ITEMS.keys()) if (id !== 'chiljido') expect(itemFor(id, 'swordsman')).not.toBe('chiljido');
    const rand = seededRandom(7);
    for (const t of Object.keys(MONSTERS) as MonsterType[]) {
      for (const g of Object.keys(GRADES) as Grade[]) expect(JSON.stringify(gearPool(t, g))).not.toContain('chiljido');
      for (let i = 0; i < 200; i++) expect(rollLoot(t, rand)).not.toContain('chiljido');
    }
  });

  /** 같은 난수로 같은 싸움을 하며 일어난 일을 모두 적는다 */
  function fight(sword: string, auto: boolean): { log: string[]; slashes: number } {
    const w = new World(createZoneMap('forest'), seededRandom(5), () => 0, { classId: 'swordsman' });
    w.player.level = 300;
    w.player.inventory.add(sword);
    w.player.inventory.equip(w.player.inventory.items[0].uid);
    w.player.refreshStats();
    const { x, y } = w.player.pos;
    w.monsters = [[1.4, 0], [1.6, 0.8], [6, 2]].map(([dx, dy]) => Object.assign(new Monster('dhole', { x: x + dx, y: y + dy }), { hp: 1e7 }));
    if (auto) w.toggleAutoHunt();
    const log: string[] = [];
    let slashes = 0;
    for (let t = 0; t < 1200; t++) {
      w.update(1 / 60, auto ? IDLE : { ...IDLE, attack: true });
      for (const e of w.drainEvents() as WorldEvent[]) {
        if (e.type === 'slash') slashes++;
        if (e.type === 'slash' || e.type === 'damage' || e.type === 'miss' || e.type === 'weaponEffect') log.push(`${t} ${JSON.stringify(e)}`);
      }
      log.push(`${w.player.attackCooldown.toFixed(6)} ${w.player.pos.x.toFixed(4)} ${w.player.pos.y.toFixed(4)}`);
    }
    return { log, slashes };
  }
  it.each([['손으로 칠 때', false], ['자동사냥', true]] as const)('%s: 피해, 사거리, 공격 속도, 쿨다운이 기존 신화 검과 한 치도 다르지 않다', (_, auto) => {
    const [a, b] = [fight('chiljido', auto), fight('sword6', auto)];
    expect(a.slashes).toBeGreaterThan(8);
    expect(a.log).toEqual(b.log);
  });
});
