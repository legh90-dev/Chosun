import type { SpawnPlacement } from '../data/gameMap';
import { MONSTER_RESPAWN_SEC, RESPAWN_MIN_PLAYER_DISTANCE } from '../data/monsters';
import { dist, pickWeighted, type Vec2 } from '../systems/math';
import { Monster } from './Monster';

interface Slot {
  placement: SpawnPlacement;
  monster: Monster;
  timer: number;
}

/** 자리마다 몬스터 한 마리를 유지하고, 죽으면 일정 시간 뒤 다시 채운다. 전체 수는 처음보다 늘지 않는다. */
export class MonsterSpawner {
  private readonly slots: Slot[];

  constructor(
    placements: readonly SpawnPlacement[],
    private readonly rand: () => number = Math.random,
    private readonly respawnSec = MONSTER_RESPAWN_SEC,
  ) {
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
      if (slot.timer < this.respawnSec) continue;
      const { type, pos, area } = slot.placement;
      const at = area ? area.spots[Math.floor(this.rand() * area.spots.length)] : pos;
      if (dist(at, playerPos) < RESPAWN_MIN_PLAYER_DISTANCE) continue;
      slot.timer = 0;
      slot.monster = new Monster(area ? pickWeighted(area.pool, this.rand()).type : type, at);
      spawned.push(slot.monster);
    }
    return spawned;
  }
}
