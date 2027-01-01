import { MONSTERS, levelFactor, type MonsterType } from '../data/monsters';
import { MIN_HURT_SHARE } from '../combat/damage';
import type { Stats } from '../data/stats';
import type { ZoneDef } from '../data/zones';
import { Monster } from '../monsters/Monster';
import type { CollisionMap } from './CollisionMap';
import type { FlowField } from './FlowField';
import { dist, type Vec2 } from './math';

/** 사냥터마다 저장하는 진행도 */
export interface ZoneProgress {
  /** 지금까지 잡은 몬스터 */
  kills: number;
  /** 지금까지 잡은 준보스와 보스 */
  bossKills: number;
  /** 사냥터의 주인이 나타날 때까지 쌓인 준보스 처치 수 */
  towardLord: number;
}
export const newProgress = (): ZoneProgress => ({ kills: 0, bossKills: 0, towardLord: 0 });

/** 나타나는 자리: 주인공에게서 걸어서 이만큼 떨어진 곳(칸) */
const SPAWN_PATH: [number, number] = [8, 13];
/** 싸우지 않은 채 이 시간이 지나면 모습을 감춘다(초) */
const LEAVE_AFTER = 90;
/** 주문서로 부른 보스는 준비하고 싸울 수 있게 더 오래 남고, 한 번 더 겨룰 수 있다 */
const SUMMONED = { leaveAfter: 240, winsToLeave: 3 };
/**
 * 주인공이 보스보다 이보다 더 낮은 레벨이면 나타나지 않는다. 막 들어온 사냥터에서 이길 수 없는 적을 만나지 않게 한다.
 * 레벨이 높을수록 한 레벨의 차이가 작고 오르는 데 오래 걸리므로 더 넓게 허락한다.
 */
const levelGapFor = (bossLevel: number): number => Math.max(30, Math.floor(bossLevel * 0.08));
/**
 * 레벨이 모자라도 장비와 무공으로 맞설 만하면 나타난다. 기본 공격만으로 버틸 수 있는지를 어림한다.
 * 이 시간(초) 안에 쓰러뜨릴 수 있고, 이만큼 맞고도 서 있을 수 있어야 한다.
 */
const WORTHY = { killSec: 150, hits: 3.5 };
function worthy(level: number, stats: Readonly<Stats>, type: MonsterType): boolean {
  const boss = MONSTERS[type], { dealt, taken } = levelFactor(level, boss.level);
  const perSec = Math.max(stats.attack * 0.1, stats.attack - boss.defense * (1 - stats.penetration)) * dealt * 1.6 * (1 + stats.attackSpeed) * (1 + stats.critChance * (stats.critDamage - 1));
  const hurt = Math.max(boss.attack * MIN_HURT_SHARE, boss.attack - stats.defense) * taken;
  return boss.maxHp / perSec <= WORTHY.killSec && stats.maxHp / hurt >= WORTHY.hits;
}
const meets = (type: MonsterType, level: number, stats?: Readonly<Stats>): boolean =>
  level >= MONSTERS[type].level - levelGapFor(MONSTERS[type].level) || (stats !== undefined && worthy(level, stats, type));
/** 지금 나타날 차례가 되면 누가 나타나는지. 주인공이 너무 약하면 null */
export function nextBoss({ midBoss, lord }: ZoneDef, progress: Readonly<ZoneProgress>, level: number, stats?: Readonly<Stats>): MonsterType | null {
  const type = progress.towardLord >= lord.midBossKills && meets(lord.type, level, stats) ? lord.type : midBoss.type;
  return meets(type, level, stats) ? type : null;
}
/** 주인공을 이만큼 쓰러뜨리면 스스로 떠난다 */
export const WINS_TO_LEAVE = 2;

/**
 * 준보스와 보스의 출현을 정한다. 시간이 아니라 사냥한 수로만 굴리므로 가만히 있으면 나타나지 않는다.
 * 한 사냥터에는 한 번에 한 마리만 있다.
 */
export class BossDirector {
  active: Monster | null = null;
  /** 마지막 출현 뒤 잡은 수 */
  private kills = 0;
  private cooldown = 0;
  private quietTime = 0;
  private lastHit = 0;
  private wins = 0;
  /** 지금 보스를 주문서로 불렀는지 */
  summoned = false;

  constructor(
    private readonly zone: ZoneDef,
    private readonly progress: ZoneProgress,
    private readonly rand: () => number,
  ) {}

  /** 몬스터가 죽을 때마다 부른다. 이번에 새로 나타날 보스의 종류를 돌려준다. lucky는 나타날 확률에 들었는지이며, 온라인에서는 서버가 정한다. */
  onKill(m: Monster, playerLevel: number, stats?: Readonly<Stats>, lucky?: boolean): MonsterType | null {
    const { midBoss } = this.zone;
    if (m.def.rank !== 'normal') {
      this.progress.bossKills++;
      if (m.def.rank === 'boss') this.progress.towardLord = 0;
      else this.progress.towardLord++;
      if (m === this.active) this.leave();
      return null;
    }
    this.progress.kills++;
    if (this.active || this.cooldown > 0) return null;
    this.kills++;
    if (this.kills < midBoss.minKills || !(lucky ?? this.rand() < midBoss.chance)) return null;
    return nextBoss(this.zone, this.progress, playerLevel, stats);
  }

  /** 주인공이 걸어서 닿는 빈자리에 세운다. 자리가 없으면 null이고 다음 처치 때 다시 굴린다. */
  summon(type: MonsterType, map: CollisionMap, reach: FlowField, byScroll = false): Monster | null {
    const spots: Vec2[] = [];
    for (let ty = 2; ty < map.height - 2; ty++) {
      for (let tx = 2; tx < map.width - 2; tx++) {
        const d = reach.distanceAt(tx, ty);
        if (d >= SPAWN_PATH[0] && d <= SPAWN_PATH[1] && [[1, 0], [0, 1], [-1, 0], [0, -1]].every(([dx, dy]) => map.isOpen(tx + dx, ty + dy))) spots.push({ x: tx + 0.5, y: ty + 0.5 });
      }
    }
    if (spots.length === 0) return null;
    this.active = new Monster(type, spots[Math.floor(this.rand() * spots.length)]);
    this.kills = 0;
    this.quietTime = 0;
    this.lastHit = 0;
    this.wins = 0;
    this.summoned = byScroll;
    return this.active;
  }

  omen(type: MonsterType): string {
    const { midBoss, lord } = this.zone;
    return lord.type === type ? lord.omen : midBoss.omen;
  }

  /** 오래 싸우지 않아 떠나야 하는 보스를 돌려준다. */
  update(dt: number, player: Vec2): Monster | null {
    this.cooldown = Math.max(0, this.cooldown - dt);
    const { active } = this;
    if (!active) return null;
    const fighting = active.hitSerial !== this.lastHit || (!active.resting && dist(active.pos, player) < active.def.detectRange);
    this.lastHit = active.hitSerial;
    this.quietTime = fighting ? 0 : this.quietTime + dt;
    if (this.quietTime < (this.summoned ? SUMMONED.leaveAfter : LEAVE_AFTER)) return null;
    this.leave();
    return active;
  }

  /** 주인공이 쓰러졌을 때 부른다. 보스가 이번에 떠나면 그 보스를 돌려준다. */
  onPlayerDeath(player: Vec2): Monster | null {
    const { active } = this;
    if (!active || dist(active.pos, player) > active.def.detectRange || ++this.wins < (this.summoned ? SUMMONED.winsToLeave : WINS_TO_LEAVE)) return null;
    this.leave();
    return active;
  }

  /** 주인공이 마을로 떠날 때 부른다. 있던 보스를 돌려준다. */
  abandon(): Monster | null {
    const { active } = this;
    if (active) this.leave();
    return active;
  }

  /** 서버가 인정하지 않은 보스를 치운다. 대기 시간은 생기지 않는다. */
  dismiss(): Monster | null {
    const { active } = this;
    this.active = null;
    return active;
  }

  private leave(): void {
    this.active = null;
    this.cooldown = this.zone.midBoss.cooldownSec;
  }
}
