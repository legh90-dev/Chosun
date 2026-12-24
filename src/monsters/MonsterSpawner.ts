import type { SpawnPlacement } from '../data/forestMap';
import { MONSTER_RESPAWN_SEC, RESPAWN_MIN_PLAYER_DISTANCE } from '../data/monsters';
import { dist, type Vec2 } from '../systems/math';
import { Monster } from './Monster';

interface Slot {
  placement: SpawnPlacement;
  monster: Monster;
  timer: number;
}

/** 스폰 지점마다 몬스터 한 마리를 유지하고, 죽으면 일정 시간 뒤 다시 채운다. */
export class MonsterSpawner {
  private readonly slots: Slot[];

  constructor(placements: readonly SpawnPlacement[]) {
    this.slots = placements.map((placement) => ({
      placement,
      monster: new Monster(placement.type, placement.pos),
      timer: 0,
    }));
  }

  /** 시작 시점의 몬스터 전체 */
  initial(): Monster[] {
    return this.slots.map((s) => s.monster);
  }

  /** 이번 스텝에 새로 등장한 몬스터 */
  update(dt: number, playerPos: Vec2): Monster[] {
    const spawned: Monster[] = [];
    for (const slot of this.slots) {
      if (slot.monster.alive) continue;
      slot.timer += dt;
      if (slot.timer < MONSTER_RESPAWN_SEC) continue;
      if (dist(slot.placement.pos, playerPos) < RESPAWN_MIN_PLAYER_DISTANCE) continue;
      slot.timer = 0;
      slot.monster = new Monster(slot.placement.type, slot.placement.pos);
      spawned.push(slot.monster);
    }
    return spawned;
  }
}
