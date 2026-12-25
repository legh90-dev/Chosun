import type { SpawnArea, SpawnPlacement } from '../data/gameMap';
import { MONSTER_RESPAWN_SEC, RESPAWN_MIN_PLAYER_DISTANCE } from '../data/monsters';
import { dist, pickWeighted, type Vec2 } from '../systems/math';
import { Monster } from './Monster';

interface Slot {
  placement: SpawnPlacement;
  /** 지금 속한 무리. 주인공 곁으로 옮겨 온 자리는 그대로 남아, 한곳에서 오래 사냥해도 몬스터가 줄지 않는다 */
  area: SpawnArea | undefined;
  monster: Monster;
  timer: number;
}

/** 주인공 둘레의 마릿수를 세고, 새로 채울 자리를 찾는 거리(칸) */
export const NEAR_DISTANCE = 14;
/** 둘레가 비었을 때 다시 나타나는 시간에 곱하는 배율 */
const HURRY = 0.45;
/** 준보스나 보스가 있는 동안 그 둘레에는 일반 몬스터를 채우지 않는다. 싸움터가 붐비지 않게 한다 */
const BOSS_CLEARANCE = 11;
/** 무리가 뭉쳐 나타나지 않게 살아 있는 몬스터와 띄우는 거리 */
const SPAWN_GAP = 1.4;

/** 한 무리에 몰리지 않게, 이 거리 안에 원래 마릿수보다 이만큼 더 있으면 다른 무리를 찾는다 */
const CROWD_DISTANCE = 5;
const CROWD_EXTRA = 2;

/**
 * 자리마다 몬스터 한 마리를 유지하고, 죽으면 일정 시간 뒤 다시 채운다. 전체 수는 처음보다 늘지 않는다.
 * 주인공 둘레의 몬스터가 near보다 적으면 죽은 자리를 가까운 무리로 옮겨 더 빨리 채운다.
 */
export class MonsterSpawner {
  private readonly slots: Slot[];
  /** 무리와 그 무리의 원래 마릿수 */
  private readonly areas = new Map<SpawnArea, number>();

  constructor(
    placements: readonly SpawnPlacement[],
    private readonly rand: () => number = Math.random,
    private readonly respawnSec = MONSTER_RESPAWN_SEC,
    private readonly near = 0,
  ) {
    this.slots = placements.map((placement) => ({
      placement,
      area: placement.area,
      monster: new Monster(placement.type, placement.pos),
      timer: 0,
    }));
    for (const { area } of placements) if (area) this.areas.set(area, (this.areas.get(area) ?? 0) + 1);
  }

  /** 시작 시점의 몬스터 전체 */
  initial(): Monster[] {
    return this.slots.map((s) => s.monster);
  }

  /**
   * 이번 스텝에 새로 등장한 몬스터. boss는 지금 나와 있는 준보스나 보스의 자리.
   * huntable은 주인공이 사냥하러 가는 자리인지 알려 준다. 자동사냥 범위 밖에 채우면 그 자리는 잡히지 않고 계속 묶이기 때문이다.
   */
  update(dt: number, playerPos: Vec2, boss: Vec2 | null = null, huntable: (p: Vec2) => boolean = () => true): Monster[] {
    const spawned: Monster[] = [];
    let nearby = -1;
    for (const slot of this.slots) {
      if (slot.monster.alive) continue;
      slot.timer += dt;
      if (slot.timer < this.respawnSec * HURRY) continue;
      if (nearby < 0) nearby = this.slots.filter((s) => s.monster.alive && dist(s.monster.pos, playerPos) < NEAR_DISTANCE && huntable(s.monster.pos)).length;
      const empty = !boss && nearby < this.near;
      if (!empty && slot.timer < this.respawnSec) continue;
      const { type, pos } = slot.placement;
      const area = (empty && this.areaNear(playerPos, slot.area, huntable)) || slot.area;
      const at = area ? area.spots[Math.floor(this.rand() * area.spots.length)] : pos;
      if (dist(at, playerPos) < RESPAWN_MIN_PLAYER_DISTANCE || (boss && dist(at, boss) < BOSS_CLEARANCE)) continue;
      if (area && this.slots.some((s) => s.monster.alive && dist(s.monster.pos, at) < SPAWN_GAP)) continue;
      slot.timer = 0;
      slot.area = area;
      slot.monster = new Monster(area ? pickWeighted(area.pool, this.rand()).type : type, at);
      if (dist(at, playerPos) < NEAR_DISTANCE) nearby++;
      spawned.push(slot.monster);
    }
    return spawned;
  }

  /** 주인공 둘레에 자리가 있는 무리 하나 */
  private areaNear(p: Vec2, own: SpawnArea | undefined, huntable: (p: Vec2) => boolean): SpawnArea | null {
    const list = [...this.areas].filter(([{ center }, size]) => {
      const d = dist(center, p);
      if (d <= RESPAWN_MIN_PLAYER_DISTANCE || d >= NEAR_DISTANCE || !huntable(center)) return false;
      return this.slots.filter((s) => s.monster.alive && dist(s.monster.pos, center) < CROWD_DISTANCE).length < size + CROWD_EXTRA;
    }).map(([area]) => area);
    if (own && list.includes(own)) return own;
    return list[Math.floor(this.rand() * list.length)] ?? null;
  }
}
