import { DASH_TIME, Player } from '../characters/Player';
import { AutoHunt } from '../combat/AutoHunt';
import { MIN_HURT_SHARE, rollDamage } from '../combat/damage';
import { Melee, type SlashEvent } from '../combat/Melee';
import { aim, tryBasicAttack, trySkill } from '../combat/PlayerCombat';
import { SkillSystem, type Cast, type CastResult, type SkillEvent } from '../combat/SkillSystem';
import type { Projectile } from '../combat/Projectile';
import { WeaponEffects, type WeaponEffectEvent } from '../combat/WeaponEffects';
import { attackReach, classDef, type ClassId } from '../data/classes';
import { PLAYER } from '../data/player';
import { createTownMap, createZoneMap, type GameMap } from '../data/gameMap';
import { itemDef, scrollId, type EquipmentItem } from '../data/items';
import { GROUND_ITEM_SEC, rollLoot, scrollChance } from '../data/loot';
import { AWAKE_DISTANCE, levelFactor, type Ailments, type MonsterType } from '../data/monsters';
import { TALK_RANGE, TOWN_ID, townDef, wayTo, type NpcDef, type PlaceId, type TownId } from '../data/town';
import { ZONES, huntExp, openZones, type ZoneDef, type ZoneId } from '../data/zones';
import type { ExpEvent } from '../data/events';
import type { Monster, MonsterContext } from '../monsters/Monster';
import { MonsterSpawner } from '../monsters/MonsterSpawner';
import { AdminTools } from './AdminTools';
import { AutoPotion, type PotionEvent } from './AutoPotion';
import { DevShop } from './DevShop';
import { ExpRates } from './ExpRates';
import { GUEST, type Authority } from './authority';
import { BossDirector, newProgress, type ZoneProgress } from './BossDirector';
import { Drop, type DropKind } from './Drop';
import { Shop } from './Shop';
import { FlowField } from './FlowField';
import { dist, normalize, type Vec2 } from './math';
import { loadShop, type SaveStorage } from './save';
import type { LedgerEvent, Loot } from '../online/growth';

/** 한 스텝 동안의 조작. move는 지면 기준 방향. */
export interface PlayerIntent {
  move: Vec2;
  attack: boolean;
  skill: boolean;
  /** 이번에 누른 무공 칸(0~2) */
  slot?: number | null;
}

/** 화면 연출(숫자, 흔들림, 알림)을 위해 Scene에 전달하는 사건 */
export type WorldEvent =
  | { type: 'damage'; target: 'monster' | 'player'; pos: Vec2; amount: number; crit: boolean; dir: Vec2 }
  | { type: 'monsterDeath'; monster: Monster }
  | { type: 'miss'; target: 'monster' | 'player'; pos: Vec2 }
  | { type: 'absorb'; amount: number }
  /** from은 떨어뜨린 몬스터 */
  | { type: 'pickup'; kind: DropKind; amount: number; itemId: string; from: MonsterType | null }
  | { type: 'bagFull' }
  | { type: 'levelUp'; level: number }
  | { type: 'skillFailed'; reason: Exclude<CastResult, 'ok'> }
  | SkillEvent
  | WeaponEffectEvent
  | SlashEvent
  | PotionEvent
  /** 둥근 검기가 적에게 맞았다. tier는 숙련도 단계 */
  | { type: 'orbHit'; pos: Vec2; dir: Vec2; tier: number }
  | { type: 'areaStrike'; pos: Vec2; radius: number; roar: boolean }
  /** 몬스터가 순간이동했다 */
  | { type: 'blink'; from: Vec2; to: Vec2 }
  | { type: 'poisonTick'; amount: number }
  | { type: 'bossSpawn'; monster: Monster; omen: string }
  /** 레벨이 올라 새로 들어갈 수 있게 된 사냥터 */
  | { type: 'zoneUnlocked'; zone: ZoneId }
  | { type: 'bossLeave'; monster: Monster }
  /** 사냥터의 끝에 서 있다. 옮길지는 화면 쪽에서 정한다 */
  | { type: 'portal'; to: PlaceId }
  /** 말을 걸려고 걸어간 주민 앞에 닿았다 */
  | { type: 'talk'; npc: NpcDef }
  /** 주민에게 가다가 길이 막혀 멈췄다 */
  | { type: 'errandFailed'; name: string }
  | { type: 'zoneChanged'; from: ZoneId | null; to: ZoneId }
  | { type: 'playerDeath' };

/** 주문서를 쓸 수 없는 까닭: 다른 사냥터의 것, 이미 보스가 있음, 보스가 설 자리가 없음 */
export type ScrollResult = 'ok' | 'zone' | 'busy' | 'noRoom' | 'dead' | 'invalid';
export type TravelResult = 'ok' | 'same' | 'dead';
/** 주민에게 가라는 말의 결과: 걸어간다, 이미 앞에 있어 바로 말을 건다, 길이 없다, 갈 수 없는 때다 */
export type ApproachResult = 'going' | 'near' | 'blocked' | 'refused';
/** 이 시간(초) 동안 조금도 가까워지지 못하면 길이 막힌 것으로 본다 */
const STUCK_SEC = 2.5;
/** 이웃 사냥터로 넘어가려면 이 거리 안에 이 시간 동안 서 있어야 한다 */
const PORTAL_RADIUS = 1.2;
const PORTAL_SEC = 0.6;
/** 다른 구역으로 갈 때 문의 가운데에 이만큼 다가서면 멈춘다 */
const GATE_STEP = 0.5;

/** 방어력과 상관없이 몬스터에게 들어가는 공격력의 비율 */
const MIN_DAMAGE_SHARE = 0.1;

/** 칼로 싸울 때는 닿는 거리보다 조금 더 다가선다. 물러나는 적을 헛치지 않기 위해서다 */
const MELEE_APPROACH = 0.82;
/** 돌진이 끝나는 자리가 적의 몸 가장자리에서 떨어진 거리(칸) */
const LUNGE_GAP = 0.45;

const MAX_STEP = 1 / 30;
const MAX_FRAME = 0.25;

/** 온라인에서 한 일을 받아 적어 서버로 보내는 것. 전리품도 서버가 정한 것을 여기서 받는다 */
export interface WorldLedger {
  record(e: LedgerEvent): void;
  /** loot이 null이면 서버의 답이 온 뒤 dropLoot로 떨어진다. lucky는 준보스가 나타날 확률에 들었는지 */
  kill(type: MonsterType, pos: Vec2): { no: number; loot: Loot[] | null; lucky: boolean };
}

/** 게임 규칙 전체를 진행하는 시뮬레이션. Phaser에 의존하지 않아 단독 테스트가 가능하다. */
export class World {
  readonly player: Player;
  readonly autoHunt: AutoHunt;
  readonly skills: SkillSystem;
  readonly melee: Melee;
  readonly potions: AutoPotion;
  readonly shop: Shop;
  readonly admin: AdminTools;
  readonly devShop: DevShop;
  readonly expRates: ExpRates;
  /** 추천 레벨에 이르렀거나 가 본 사냥터. 알림을 한 번만 보내려고 기억하며, 입장과는 상관없다 */
  readonly unlocked = new Set<ZoneId>();
  map: GameMap;
  /** 지금 사냥터의 준보스를 맡는다. 사냥터 정보가 없는 맵에는 없다 */
  bosses: BossDirector | null = null;
  readonly progress = Object.fromEntries(ZONES.map((z) => [z.id, newProgress()])) as Record<ZoneId, ZoneProgress>;
  /** 바로 전에 있던 사냥터 */
  previousZone: ZoneId | null = null;
  monsters: Monster[];
  playerShots: Projectile[] = [];
  monsterShots: Projectile[] = [];
  drops: Drop[] = [];
  /** 온라인에서만 있다 */
  ledger: WorldLedger | null = null;
  private events: WorldEvent[] = [];
  /** 가방이 가득 찼다는 알림은 자리가 날 때까지 한 번만 보낸다 */
  private bagWarned = false;
  private spawner!: MonsterSpawner;
  private flow!: FlowField;
  private readonly weaponEffects: WeaponEffects;
  private portalTime = 0;
  private bossZone: ZoneDef | null = null;
  private wasInTown = false;
  /** 말을 걸러 가는 주민이나 다른 구역으로 난 문과, 그쪽으로 가는 길 */
  private errand: { npc: NpcDef | null; name: string; pos: Vec2; flow: FlowField; best: number; stuck: number } | null = null;
  /** 여러 구역을 지나 걸어가는 중이면 마지막에 닿을 구역 */
  private trip: TownId | null = null;
  private readonly monsterContext: MonsterContext;

  constructor(
    map: GameMap,
    private readonly rand: () => number = Math.random,
    now: () => number = Date.now,
    { classId = 'archer', authority = GUEST, storage = null, expEvents }: { classId?: ClassId; authority?: Authority; storage?: SaveStorage | null; expEvents?: readonly ExpEvent[] } = {},
  ) {
    this.map = map;
    this.player = new Player(map.playerStart, classId);
    this.monsters = this.setField(map);
    this.autoHunt = new AutoHunt(map.collision, this.flow, rand, (m) => {
      const cls = classDef(classId);
      return attackReach(cls, m.radius) * (cls.attack.kind === 'slash' ? MELEE_APPROACH : 1);
    });
    this.shop = new Shop(this.player, rand, now);
    this.admin = new AdminTools(authority, storage);
    this.devShop = new DevShop(authority, this.player);
    this.expRates = new ExpRates(authority, storage, this.admin, now, expEvents);
    this.unlockZones();
    const emit = (e: WorldEvent) => this.events.push(e);
    this.potions = new AutoPotion(this.player, emit);
    this.melee = new Melee({
      player: this.player,
      map: () => this.map.collision,
      monsters: () => this.monsters,
      // 무기의 특수 효과는 화살과 같이 겨눈 적에게서만 일어난다.
      strike: (m, attack, dir, { source, cast }, main) => this.damageMonster(m, attack, dir, source === 'basic' && main ? 'basic' : 'skill', cast),
      emit,
    });
    this.skills = new SkillSystem({
      player: this.player,
      map: () => this.map.collision,
      monsters: () => this.monsters,
      shoot: (shot) => this.playerShots.push(shot),
      swing: (swing) => this.melee.add(swing),
      strike: (m, attack, dir, cast) => this.damageMonster(m, attack, dir, 'skill', cast),
      emit,
    });
    this.weaponEffects = new WeaponEffects({
      equipped: () => {
        const weapon = this.player.inventory.equipped.weapon;
        return weapon && (itemDef(weapon.itemId) as EquipmentItem).weaponEffect;
      },
      attack: () => this.player.stats.attack,
      map: () => this.map.collision,
      monsters: () => this.monsters,
      rand,
      strike: (m, attack, dir) => this.damageMonster(m, attack, dir, 'effect'),
      emit,
    });
    const world = this;
    this.monsterContext = {
      player: this.player,
      get map() { return world.map.collision; },
      get flow() { return world.flow; },
      rand,
      hitPlayer: (attack, by, ailments) => this.damagePlayer(attack, by, ailments),
      areaStrike: (m, radius) => emit({ type: 'areaStrike', pos: { ...m.pos }, radius, roar: m.move.kind === 'area' && m.move.roar === true }),
      blinked: (m, from) => emit({ type: 'blink', from: { ...from }, to: { ...m.pos } }),
      spawnProjectile: (p) => this.monsterShots.push(p),
    };
  }

  get inTown(): boolean {
    return this.map.town !== undefined;
  }

  /** 지금 있는 사냥터. 마을에서는 떠나온 사냥터이며, 저장과 서버의 기록이 이것을 따른다 */
  get zone(): ZoneDef | null {
    return this.map.zone ?? null;
  }

  /** 맵에 딸린 것을 새로 만들고 처음 몬스터를 돌려준다. */
  private setField(map: GameMap): Monster[] {
    this.map = map;
    this.flow = new FlowField(map.collision);
    this.spawner = new MonsterSpawner(map.spawns, this.rand, map.zone?.spawn.respawnSec, map.zone?.spawn.near);
    // 마을에 다녀와도 준보스의 대기 시간과 처치 수가 이어진다. 서버도 사냥터를 떠난 적이 없는 것으로 센다.
    if (!map.town && !(this.wasInTown && this.bossZone === map.zone)) this.bosses = map.zone ? new BossDirector(map.zone, this.progress[map.zone.id], this.rand) : null;
    if (!map.town) this.bossZone = map.zone ?? null;
    this.wasInTown = map.town !== undefined;
    this.stay();
    this.portalTime = 0;
    return this.spawner.initial();
  }

  /** 모든 사냥터와 마을은 레벨과 상관없이 들어갈 수 있다 */
  canTravel(to: PlaceId): TravelResult {
    if (!this.player.alive) return 'dead';
    if ((this.map.town?.id ?? this.zone?.id) === to) return 'same';
    return 'ok';
  }

  /** 레벨에 알맞게 된 사냥터를 적어 둔다. 이번에 새로 알맞아진 것만 돌려준다. */
  unlockZones(): ZoneId[] {
    const fresh = openZones(this.player.level).map((z) => z.id).filter((id) => !this.unlocked.has(id));
    for (const id of fresh) this.unlocked.add(id);
    return fresh;
  }

  /** 사냥터를 옮긴다. 성장과 소지품은 그대로 두고 몬스터, 화살, 바닥의 아이템만 바뀐다. */
  travel(to: ZoneId): TravelResult {
    const result = this.canTravel(to);
    if (result !== 'ok') return result;
    this.gatherDrops();
    // 마을에서 떠나온 사냥터로 돌아가는 것은 사냥터를 옮긴 것이 아니다.
    if (this.inTown && this.zone?.id === to) {
      this.startIn(to);
      return 'ok';
    }
    this.cross(to);
    this.ledger?.record(['zone', to]);
    return 'ok';
  }

  /** 줍지 않은 것 가운데 가방에 들어가는 것을 챙긴다. 삯을 내고 떠나기 전에 부르며, 떠나지 못하면 나머지는 바닥에 그대로 있다. */
  packUp(): void {
    this.drops = this.drops.filter((drop) => {
      if (drop.kind === 'item' && !this.player.inventory.canAdd(drop.itemId)) return true;
      this.collect(drop);
      return false;
    });
  }

  /** 삯을 낸 사냥터에 닿는다. 삯과 떠난 사실은 서버(혼자 하는 게임에서는 LocalTown)가 이미 적었으므로 다시 알리지 않는다. */
  arrive(to: ZoneId): void {
    for (const drop of this.drops) this.lose(drop);
    this.cross(to);
  }

  private cross(to: ZoneId): void {
    const from = this.zone?.id ?? null;
    const map = createZoneMap(to);
    // 걸어서 되돌아온 것처럼, 다음 사냥터에서 오면 출구 쪽에 선다.
    const back = !this.inTown && from !== null && ZONES.findIndex((z) => z.id === from) === ZONES.findIndex((z) => z.id === to) + 1;
    const at = back ? map.exitStart! : map.playerStart;
    this.previousZone = from;
    this.unlocked.add(to);
    this.enter(map, at, back ? { x: 0, y: 1 } : { x: 0, y: -1 });
    this.events.push({ type: 'zoneChanged', from, to });
  }

  /** 마을로 간다. 사냥터의 기록은 그대로 두므로 서버에 알릴 것이 없다. */
  goTown(id: TownId = TOWN_ID): TravelResult {
    const result = this.canTravel(id);
    if (result !== 'ok') return result;
    this.gatherDrops();
    if (!this.inTown) this.removeBoss(this.bosses?.abandon());
    this.autoHunt.stop();
    const map = createTownMap(this.zone!.id, id);
    // 다른 구역에서 왔으면 그쪽으로 이어지는 문 앞에 선다.
    const from = this.map.town && wayTo(id, this.map.town.id)[0];
    const door = map.town!.gates.find((g) => from && g.to === from);
    const { trip } = this;
    const onWay = trip !== null && this.errand?.npc === null && wayTo(this.map.town!.id, trip)[0] === id;
    // 문을 등지고 구역 안쪽을 본다.
    if (door?.arrive) this.enter(map, { ...door.arrive }, normalize({ x: door.arrive.x - door.pos.x, y: door.arrive.y - door.pos.y }));
    else this.enter(map, map.playerStart, { x: 0, y: -1 });
    if (onWay && trip !== id) this.journey(trip);
    return 'ok';
  }

  /** 여관에서 쉰다. */
  rest(): void {
    const { player } = this;
    if (!this.inTown || !player.alive) return;
    player.hp = player.maxHp;
    player.mp = player.stats.maxMp;
  }

  /** 바닥에 남은 전리품은 잃지 않도록 챙겨 간다. */
  private gatherDrops(): void {
    for (const drop of this.drops) {
      if (drop.kind !== 'item' || this.player.inventory.canAdd(drop.itemId)) this.collect(drop);
      else this.lose(drop);
    }
    this.drops = [];
  }

  /** 말을 걸 만큼 가까운 주민 */
  get nearNpc(): NpcDef | null {
    if (!this.inTown) return null;
    const { pos } = this.player;
    let best: NpcDef | null = null;
    for (const n of this.map.town!.npcs) if (dist(n.pos, pos) <= Math.min(TALK_RANGE, best ? dist(best.pos, pos) : Infinity)) best = n;
    return best;
  }

  /** 주민에게 걸어가 말을 건다. 닿으면 talk 이벤트가 나온다. 직접 움직이면 그만두고, 다른 주민을 고르면 그쪽으로 바꾼다. */
  approach(npc: NpcDef): ApproachResult {
    const { pos } = this.player;
    this.stay();
    if (!this.inTown || !this.player.alive) return 'refused';
    if (dist(pos, npc.pos) <= TALK_RANGE) {
      this.events.push({ type: 'talk', npc });
      return 'near';
    }
    const flow = new FlowField(this.map.collision);
    flow.update(npc.pos);
    if (!flow.next(pos)) return 'blocked';
    this.errand = { npc, name: npc.role, pos: npc.pos, flow, best: Infinity, stuck: 0 };
    return 'going';
  }

  /** 다른 구역까지 문을 지나 걸어간다. 문마다 portal 이벤트가 나오고, 구역이 바뀌면 다음 문으로 이어 걷는다. */
  journey(to: TownId): ApproachResult {
    this.stay();
    const { town } = this.map;
    if (!town || !this.player.alive) return 'refused';
    if (town.id === to) return 'near';
    const [next] = wayTo(town.id, to);
    const gate = next && town.gates.find((g) => g.to === next);
    if (!gate) return 'blocked';
    const flow = new FlowField(this.map.collision);
    flow.update(gate.pos);
    if (!flow.next(this.player.pos)) return 'blocked';
    this.trip = to;
    this.errand = { npc: null, name: townDef(to).name, pos: gate.pos, flow, best: Infinity, stuck: 0 };
    return 'going';
  }

  /** 지금 자리에서 주민 앞까지 걸어갈 길. 닿을 수 없으면 비어 있다 */
  routeTo(npc: NpcDef): Vec2[] {
    const flow = new FlowField(this.map.collision);
    flow.update(npc.pos);
    const route = [{ ...this.player.pos }];
    for (let p = flow.next(this.player.pos); p; p = dist(p, npc.pos) <= TALK_RANGE * 0.7 ? null : flow.next(p)) route.push(p);
    return dist(route[route.length - 1], npc.pos) <= TALK_RANGE ? route : [];
  }

  /** 저절로 걷던 것을 그만둔다. */
  stay(): void {
    this.errand = null;
    this.trip = null;
  }

  /** 지금 말을 걸러 가고 있는 주민 */
  get heading(): NpcDef | null {
    return this.errand?.npc ?? null;
  }

  /** 걸어서 가고 있는 다른 구역 */
  get bound(): TownId | null {
    return this.trip;
  }

  /** 저절로 걸어가는 곳의 이름과, 이 구역에서 닿을 자리 */
  get goal(): { name: string; pos: Vec2 } | null {
    return this.errand;
  }

  private errandMove(dt: number): Vec2 {
    const still = { x: 0, y: 0 };
    const { errand } = this;
    if (!errand) return still;
    const { npc, name, flow } = errand;
    const { pos } = this.player;
    const next = flow.next(pos);
    const far = dist(pos, errand.pos);
    if (far > (npc ? TALK_RANGE * 0.7 : GATE_STEP) && next) {
      // 남은 길이 줄지 않으면 무언가에 막힌 것이다. 제자리에서 계속 걷지 않게 한다.
      const left = flow.distanceAt(Math.floor(next.x), Math.floor(next.y)) + dist(pos, next);
      if (left < errand.best - 0.05) Object.assign(errand, { best: left, stuck: 0 });
      else errand.stuck += dt;
      if (errand.stuck < STUCK_SEC) return normalize({ x: next.x - pos.x, y: next.y - pos.y });
    }
    // 문에 닿으면 구역이 바뀔 때까지 서서 기다린다.
    if (!npc && far <= PORTAL_RADIUS) return still;
    this.stay();
    this.events.push(npc && far <= TALK_RANGE ? { type: 'talk', npc } : { type: 'errandFailed', name });
    return still;
  }

  /** 저장된 사냥터의 입구에서 시작한다. */
  startIn(zone: ZoneId): void {
    const map = createZoneMap(zone);
    this.enter(map, map.playerStart, { x: 0, y: -1 });
  }

  private enter(map: GameMap, at: Vec2, facing: Vec2): void {
    this.monsters = this.setField(map);
    this.drops = [];
    this.playerShots = [];
    this.monsterShots = [];
    this.skills.reset();
    this.melee.reset();
    this.player.moveTo(at, facing);
    this.autoHunt.changeField(map.collision, this.flow, at);
  }

  /** 프레임 시간을 작은 스텝으로 나눠 진행해, 저사양 기기에서도 판정이 같게 한다. */
  update(frameSec: number, intent: PlayerIntent): void {
    let remaining = Math.min(frameSec, MAX_FRAME);
    let { skill, slot = null } = intent;
    while (remaining > 1e-6) {
      const dt = Math.min(remaining, MAX_STEP);
      this.step(dt, { ...intent, skill, slot });
      skill = false;
      slot = null;
      remaining -= dt;
    }
  }

  drainEvents(): WorldEvent[] {
    const out = this.events;
    this.events = [];
    return out;
  }

  revivePlayer(): void {
    if (this.player.alive) return;
    this.monsterShots = [];
    this.player.revive(this.map.playerStart);
  }

  /** 켜는 순간의 위치가 사냥 기준점이 된다. */
  toggleAutoHunt(): void {
    if (this.autoHunt.enabled) this.autoHunt.stop();
    else if (this.player.alive && !this.inTown) this.autoHunt.start(this.player.pos);
  }

  private step(dt: number, intent: PlayerIntent): void {
    const { player } = this;
    const { collision } = this.map;

    const manualMove = intent.move.x !== 0 || intent.move.y !== 0;
    this.flow.update(player.pos);
    const huntMove = this.autoHunt.update(dt, player, this.monsters, manualMove);
    player.update(dt, manualMove ? intent.move : this.inTown ? this.errandMove(dt) : huntMove, collision);
    this.flow.update(player.pos);
    this.skills.update(dt);
    this.melee.update(dt);
    this.weaponEffects.update(dt);
    if (manualMove) this.stay();
    if (!this.inTown) this.handlePlayerAttack(intent, manualMove);

    // 멀리서 쉬고 있는 몬스터는 움직이지 않으므로 계산하지 않는다.
    const awake = this.monsters.filter((m) => !m.resting || dist(m.pos, player.pos) < AWAKE_DISTANCE);
    for (const m of awake) m.update(dt, this.monsterContext);
    this.separateMonsters(awake);
    this.monsters = this.monsters.filter((m) => !m.finished);
    this.monsters.push(...this.spawner.update(dt, player.pos, this.bosses?.active?.pos, (p) => this.autoHunt.covers(p)));
    this.updateBoss(dt);
    this.updatePoison(dt);
    this.potions.update(dt);
    this.updatePortals(dt);

    this.updateShots(dt);
    this.updateDrops(dt);
  }

  private updateBoss(dt: number): void {
    this.removeBoss(this.bosses?.update(dt, this.player.pos));
  }

  private removeBoss(gone: Monster | null | undefined): void {
    if (!gone) return;
    this.monsters = this.monsters.filter((m) => m !== gone);
    this.ledger?.record(['gone']);
    this.events.push({ type: 'bossLeave', monster: gone });
  }

  /** 준보스를 불러낸다. 이미 있거나 설 자리가 없으면 아무 일도 없다. */
  summonBoss(type: MonsterType, byScroll = false): boolean {
    const { bosses } = this;
    if (!bosses || bosses.active) return false;
    this.flow.update(this.player.pos);
    const monster = bosses.summon(type, this.map.collision, this.flow, byScroll);
    if (!monster) return false;
    this.monsters.push(monster);
    this.events.push({ type: 'bossSpawn', monster, omen: bosses.omen(type) });
    return true;
  }

  /** 주문서를 지금 쓸 수 있는지. 화면의 단추와 실제 사용이 같은 규칙을 쓴다. */
  checkScroll(uid: number): ScrollResult {
    const { player } = this;
    const stack = player.inventory.find(uid);
    const def = stack && itemDef(stack.itemId);
    if (def?.type !== 'scroll') return 'invalid';
    if (!player.alive) return 'dead';
    if (this.inTown || this.zone?.id !== def.zone) return 'zone';
    return this.bosses?.active ? 'busy' : 'ok';
  }

  /** 주문서를 펼쳐 이 사냥터의 보스를 불러낸다. 보스가 실제로 나타났을 때만 한 장이 사라진다. */
  useScroll(uid: number): ScrollResult {
    const result = this.checkScroll(uid);
    if (result !== 'ok') return result;
    if (!this.summonBoss(this.zone!.lord.type, true)) return 'noRoom';
    this.player.inventory.remove(uid);
    this.ledger?.record(['scroll', uid]);
    return 'ok';
  }

  private updatePoison(dt: number): void {
    const amount = this.player.updatePoison(dt);
    if (amount <= 0) return;
    this.events.push({ type: 'poisonTick', amount });
    if (!this.player.alive) this.onPlayerDeath();
  }

  private updatePortals(dt: number): void {
    const { player, map } = this;
    const portal = map.portals?.find((p) => dist(p.pos, player.pos) < PORTAL_RADIUS);
    // 자동사냥이나 주민에게 가던 걸음이 우연히 밟아 넘어가지 않게, 직접 움직일 때와 그 문으로 가던 때만 센다.
    const passing = this.errand !== null && portal?.pos !== undefined && dist(this.errand.pos, portal.pos) > 0;
    if (!portal || !player.alive || this.autoHunt.enabled || passing) {
      this.portalTime = 0;
      return;
    }
    const before = this.portalTime;
    this.portalTime += dt;
    if (before < PORTAL_SEC && this.portalTime >= PORTAL_SEC) this.events.push({ type: 'portal', to: portal.to });
  }

  private onPlayerDeath(): void {
    const boss = this.bosses?.active;
    if (boss && dist(boss.pos, this.player.pos) < boss.def.detectRange) this.autoHunt.giveUp(boss);
    this.removeBoss(this.bosses?.onPlayerDeath(this.player.pos));
    this.autoHunt.stop();
    this.events.push({ type: 'playerDeath' });
  }

  private handlePlayerAttack(intent: PlayerIntent, manualMove: boolean): void {
    const { player, monsters } = this;
    if (!player.alive) return;
    if (intent.skill) {
      const result = trySkill(player, monsters, this.map.collision, (target) => this.lunge(target));
      if (result.ok) {
        if (result.arrow) this.playerShots.push(result.arrow);
      } else this.events.push({ type: 'skillFailed', reason: result.reason });
    }
    const { autoHunt, skills } = this;
    const { slot = null } = intent;
    if (slot !== null) {
      const result = skills.useSlot(slot);
      if (result !== 'ok') this.events.push({ type: 'skillFailed', reason: result });
    }
    // 직접 공격하거나 무공을 누른 순간에는 자동 사용이 끼어들지 않는다.
    if (autoHunt.enabled && !intent.attack && !intent.skill && slot === null) skills.autoUse(autoHunt, manualMove);
    // 자동사냥 중에는 고른 대상을 쏠 자리에 섰을 때만 쏜다.
    const targets = autoHunt.enabled && !intent.attack ? (autoHunt.target && autoHunt.state === 'attack' ? [autoHunt.target] : []) : monsters;
    this.basicAttack(targets, intent.attack, autoHunt.enabled || player.autoAttack);
  }

  /** 직업의 공격 방식에 따라 화살을 쏘거나 칼을 휘두른다. */
  private basicAttack(targets: readonly Monster[], manual: boolean, auto: boolean): void {
    const { player } = this;
    if (classDef(player.classId).attack.kind === 'slash') {
      this.melee.tryBasic(targets, manual, auto);
      return;
    }
    const arrow = tryBasicAttack(player, targets, this.map.collision, manual, auto);
    if (arrow) this.playerShots.push(arrow);
  }

  /** 적의 코앞까지 달려들며 벤다. 적이 없으면 바라보는 쪽으로 짧게 달려든다. */
  private lunge(target: Monster | null): void {
    const { player } = this;
    const { effect, damageRate } = classDef(player.classId).basicSkill;
    if (effect.kind !== 'lunge') return;
    const dir = aim(player, target);
    const distance = target ? Math.max(0, dist(player.pos, target.pos) - target.radius - player.radius - LUNGE_GAP) : 1.5;
    player.beginDash(dir, distance, effect.evade, { ...dir });
    player.beginAttack(dir, true);
    this.melee.add({ source: 'skill', dir, reach: effect.reach, arc: effect.arc, attack: player.stats.attack * damageRate * (1 + player.stats.skillDamage), maxTargets: effect.targets, splashRate: 0.7, windup: DASH_TIME, heavy: true });
  }

  private updateShots(dt: number): void {
    const { collision } = this.map;
    for (const shot of this.playerShots) {
      for (const m of shot.update(dt, collision, this.monsters)) {
        const landed = this.damageMonster(m, shot.attack, shot.dir, shot.cast || shot.kind !== 'arrow' ? 'skill' : 'basic', shot.cast);
        if (landed && shot.kind === 'swordOrb') this.events.push({ type: 'orbHit', pos: { ...m.pos }, dir: shot.dir, tier: shot.tier });
      }
    }
    for (const shot of this.monsterShots) {
      if (shot.update(dt, collision, [this.player]).length > 0) this.damagePlayer(shot.attack, shot.source, shot.ailments);
    }
    this.playerShots = this.playerShots.filter((s) => s.alive);
    this.monsterShots = this.monsterShots.filter((s) => s.alive);
  }

  /** source가 basic일 때만 무기의 특수 효과가 일어난다. 효과가 준 피해는 빗나가지 않고 다른 효과를 부르지 않는다. 맞았으면 true */
  private damageMonster(m: Monster, attack: number, dir: Vec2, source: 'basic' | 'skill' | 'effect', cast?: Cast): boolean {
    if (!m.alive) return false;
    const { accuracy, critChance, critDamage, comboChance, penetration } = this.player.stats;
    if (source !== 'effect' && this.misses(accuracy - m.def.evasion)) {
      this.events.push({ type: 'miss', target: 'monster', pos: { ...m.pos } });
      return false;
    }
    const crit = source !== 'effect' && this.rand() < critChance;
    // 저주에 걸렸거나 상대가 훨씬 강하면 피해가 준다.
    const weaken = (1 - (this.player.curse?.rate ?? 0)) * levelFactor(this.player.level, m.def.level).dealt;
    const power = attack * (crit ? critDamage : 1);
    // 방어가 아무리 두꺼워도 공격력의 일부는 들어간다. 레벨이 모자란다고 전혀 싸울 수 없는 적은 없다
    const amount = Math.max(1, Math.round(Math.max(power * MIN_DAMAGE_SHARE, rollDamage(power, m.def.defense * (1 - penetration), this.rand)) * weaken));
    const died = m.takeDamage(amount, dir, this.map.collision);
    this.events.push({ type: 'damage', target: 'monster', pos: { ...m.pos }, amount, crit, dir });
    if (source !== 'effect') {
      this.skills.practice('hit');
      if (crit) this.skills.practice('crit');
      if (m.def.defense > 0) this.skills.practice('pierce');
    }
    if (cast) this.skills.onHit(cast, m);
    if (died) this.onMonsterDeath(m);
    // 연속 공격은 이미 맞은 적을 한 번 더 친다. 이어서 또 일어나지는 않는다.
    else if (source !== 'effect' && comboChance > 0 && this.rand() < comboChance) this.damageMonster(m, attack * PLAYER.comboRate, dir, 'effect');
    if (source === 'basic') this.weaponEffects.onBasicHit(m, crit, dir);
    return true;
  }

  private onMonsterDeath(m: Monster): void {
    this.events.push({ type: 'monsterDeath', monster: m });
    if (this.ledger) return this.onlineDeath(m, this.ledger);
    const [min, max] = m.def.gold;
    const gold = min + Math.floor(this.rand() * (max - min + 1));
    // 보스의 골드는 여러 닢으로 나눠 쏟아진다. 합은 같다.
    const coins = m.def.rank === 'normal' ? 1 : 8;
    this.drops.push(this.makeDrop('exp', huntExp(this.zone, this.player.level, m.type), m));
    for (let i = 0; i < coins; i++) this.drops.push(this.makeDrop('gold', Math.floor(gold / coins) + (i < gold % coins ? 1 : 0), m));
    for (const item of rollLoot(m.type, this.rand, this.player.classId)) this.drops.push(this.makeDrop('item', 1, m, item));
    if (m.def.rank === 'midboss' && this.zone && this.rand() < scrollChance(this.zone)) this.drops.push(this.makeDrop('item', 1, m, scrollId(this.zone.id)));
    const next = this.bosses?.onKill(m, this.player.level, this.player.stats);
    if (next) this.summonBoss(next);
  }

  /** 무엇이 나올지는 서버가 정해 둔 것을 따른다. */
  private onlineDeath(m: Monster, ledger: WorldLedger): void {
    const { no, loot, lucky } = ledger.kill(m.type, m.pos);
    if (loot) this.dropLoot(m, no, loot);
    const next = this.bosses?.onKill(m, this.player.level, this.player.stats, lucky);
    if (next && this.summonBoss(next)) ledger.record(['boss', next]);
  }

  /** 온라인의 전리품을 바닥에 떨어뜨린다. from은 떨어지는 자리 */
  dropLoot(from: Pick<Monster, 'type' | 'pos' | 'def'>, no: number, loot: readonly (Loot | null)[]): void {
    loot.forEach((l, i) => {
      if (l) this.drops.push(this.makeDrop(l[0], l[0] === 'item' ? 1 : l[1], from, l[0] === 'item' ? l[1] : undefined, [no, i]));
    });
  }

  /** 바닥의 것을 서버의 기록에 맞춘다. 서버에 없는 것은 없앤다. */
  keepDrops(find: (no: number, index: number) => Loot | null): void {
    this.drops = this.drops.filter((d) => {
      const loot = d.ref && find(...d.ref);
      if (loot && loot[0] !== 'item') d.amount = loot[1];
      return loot !== null;
    });
  }

  /** 서버가 인정하지 않은 보스를 거둔다. */
  dismissBoss(): void {
    const boss = this.bosses?.dismiss();
    if (boss) this.monsters = this.monsters.filter((m) => m !== boss);
  }

  loadShop(data: Record<string, unknown>): void {
    loadShop(this.shop, data);
  }

  /** 맞을 확률이 100% 이상이면 굴리지 않는다. */
  private misses(hitChance: number): boolean {
    return hitChance < 1 && this.rand() >= hitChance;
  }

  private makeDrop(kind: DropKind, amount: number, m: Pick<Monster, 'type' | 'pos' | 'def'>, itemId?: string, ref: Drop['ref'] = null): Drop {
    const angle = this.rand() * Math.PI * 2;
    const far = m.def.rank === 'normal' ? 0.6 : 0.8 + this.rand();
    return new Drop(kind, amount, m.pos, { x: Math.cos(angle) * far, y: Math.sin(angle) * far }, itemId, m.type, ref);
  }

  private damagePlayer(attack: number, by?: Monster, ailments: Ailments = {}): void {
    const { player } = this;
    if (!player.vulnerable) return;
    if (this.misses(1 - player.stats.evasion)) {
      this.events.push({ type: 'miss', target: 'player', pos: { ...player.pos } });
      return;
    }
    const full = Math.round(Math.max(attack * MIN_HURT_SHARE, rollDamage(attack, player.stats.defense, this.rand)) * (by ? levelFactor(player.level, by.def.level).taken : 1));
    const absorbed = player.absorb(full);
    if (absorbed > 0) this.events.push({ type: 'absorb', amount: absorbed });
    const amount = full - absorbed;
    if (amount <= 0 || !player.takeDamage(amount)) return;
    this.events.push({ type: 'damage', target: 'player', pos: { ...player.pos }, amount, crit: false, dir: { x: 0, y: 0 } });
    this.skills.practice('hurt');
    if (player.alive) player.afflict(attack, ailments);
    if (!player.alive) this.onPlayerDeath();
  }

  private updateDrops(dt: number): void {
    const { player } = this;
    for (const drop of this.drops) {
      const fits = drop.kind !== 'item' || player.inventory.canAdd(drop.itemId);
      drop.update(dt, player.alive && fits ? player.pos : null);
      if (!drop.collected) {
        if (!fits && !this.bagWarned) {
          this.bagWarned = true;
          this.events.push({ type: 'bagFull' });
        }
        continue;
      }
      this.collect(drop);
    }
    this.drops = this.drops.filter((d) => {
      if (d.collected) return false;
      const gone = d.kind === 'item' && d.age >= GROUND_ITEM_SEC;
      if (gone) this.lose(d);
      return !gone;
    });
  }

  private lose({ ref }: Drop): void {
    if (ref) this.ledger?.record(['lost', ...ref]);
  }

  private collect(drop: Drop): void {
    const { player } = this;
    if (drop.ref) this.ledger?.record(['pick', ...drop.ref]);
    // 모든 전투 경험치는 여기로 들어오므로 배율도 여기서 한 번만 곱한다.
    const amount = drop.kind === 'exp' ? Math.round(drop.amount * this.expRates.final) : drop.amount;
    this.events.push({ type: 'pickup', kind: drop.kind, amount, itemId: drop.itemId, from: drop.source });
    if (drop.kind === 'item') {
      player.inventory.add(drop.itemId, drop.amount);
      this.bagWarned = false;
    } else if (drop.kind === 'gold') player.gold += drop.amount;
    else if (player.gainExp(amount) > 0) {
      this.events.push({ type: 'levelUp', level: player.level });
      for (const zone of this.unlockZones()) this.events.push({ type: 'zoneUnlocked', zone });
    }
  }

  /** 몬스터끼리 한 점에 겹치지 않도록 서로 밀어낸다. */
  private separateMonsters(list: readonly Monster[]): void {
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i];
        const b = list[j];
        if (!a.alive || !b.alive) continue;
        const min = a.radius + b.radius;
        const dx = b.pos.x - a.pos.x;
        const dy = b.pos.y - a.pos.y;
        const d = Math.hypot(dx, dy);
        if (d >= min) continue;
        const nx = d > 1e-6 ? dx / d : 1;
        const ny = d > 1e-6 ? dy / d : 0;
        const push = (min - d) / 2;
        a.pos.x -= nx * push;
        a.pos.y -= ny * push;
        b.pos.x += nx * push;
        b.pos.y += ny * push;
        this.map.collision.resolve(a.pos, a.radius);
        this.map.collision.resolve(b.pos, b.radius);
      }
    }
  }
}
