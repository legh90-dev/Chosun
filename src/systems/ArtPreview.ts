import { artUsesAt } from '../data/mastery';
import { SKILLS, atMastery, type SkillId } from '../data/skills';
import { Monster } from '../monsters/Monster';
import { CollisionMap } from './CollisionMap';
import type { Player } from '../characters/Player';
import type { Vec2 } from './math';
import { World, type WorldEvent } from './World';

const IDLE = { move: { x: 0, y: 0 }, attack: false, skill: false };
const SIZE = 80;
/** 몸을 옮기는 무공을 쓴 뒤 제자리로 돌아오기까지(초) */
const RETURN_AFTER = 1.3;

/**
 * 무공 미리 보기의 시험용 세계. 진짜 게임과 같은 무공 코드를 쓰지만 진짜 캐릭터, 몬스터, 저장, 서버와는 이어지지 않는다.
 * 서 있는 자리와 능력치만 베껴 오고, 허수아비에게 고른 단계의 무공을 써 본다.
 */
export class ArtPreview {
  readonly world: World;
  skill: SkillId | null = null;
  stage = 1;
  private time = 0;
  private readonly from: Vec2;
  private readonly facing: Vec2;

  constructor(private readonly real: Player) {
    this.from = { ...real.pos };
    this.facing = { ...real.facing };
    this.world = new World({ size: SIZE, ground: [], props: [], decor: [], spawns: [], playerStart: { ...real.pos }, collision: new CollisionMap(SIZE, SIZE) }, () => 0.5, () => 0, { classId: real.classId });
    this.world.player.autoAttack = false;
  }

  /** 고른 단계로 무공을 한 번 쓴다. 숙련도(%)는 내 것을, 익히지 않았으면 100%를 쓴다. stage는 1부터. cast가 false이면 그 단계로 서 있기만 한다 */
  play(id: SkillId, stage: number, cast = true): void {
    const { world, real } = this;
    const { player } = world;
    Object.assign(this, { skill: id, stage, time: 0 });
    world.playerShots = [];
    world.drops = [];
    world.skills.reset();
    world.melee.reset();
    player.moveTo({ ...this.from }, { ...this.facing });
    player.level = real.level;
    player.attributes = { ...real.attributes };
    player.shield = null;
    player.castLock = player.attackCooldown = 0;
    const { skills } = player;
    skills.slots.fill(null);
    skills.learn(id);
    skills.equip(id, 0);
    const mine = real.skills.states[id];
    // 무형검은 앞의 수련이 높으면 그 모습이 나오므로, 여기서는 고른 단계만 보이게 수련을 비운다.
    Object.assign(skills.states[id], { mastery: mine.isLearned ? mine.mastery : 100, uses: 0, hits: 0, drill: 0, art: artUsesAt(id, stage - 1), cooldownLeft: 0 });
    player.refreshStats();
    player.mp = player.stats.maxMp;
    player.hp = SKILLS[id].effect.kind === 'heal' ? player.maxHp * 0.3 : player.maxHp;
    world.monsters = this.dummies(id, skills.states[id].mastery);
    world.drainEvents();
    if (cast) world.skills.useSlot(0);
  }

  /** 무공이 닿을 만한 자리에 세운 허수아비. 맞아도 쓰러지거나 움직이지 않는다 */
  private dummies(id: SkillId, mastery: number): Monster[] {
    const { effect, range } = SKILLS[id];
    const { x: fx, y: fy } = this.facing;
    const at = (ahead: number, side: number): Vec2 => ({ x: this.from.x + fx * ahead - fy * side, y: this.from.y + fy * ahead + fx * side });
    const far = effect.kind === 'shot' ? Math.min(4.2, range * 0.6) : 1.4;
    const spots = effect.kind === 'nova' ? Array.from({ length: 5 }, (_, i) => { const r = atMastery(effect.radius, mastery) * 0.6; const a = (i / 5) * Math.PI * 2; return at(Math.cos(a) * r, Math.sin(a) * r); })
      : effect.kind === 'slash' ? [at(far, 0), at(far * 0.8, 1), at(far * 0.8, -1)] : [at(far, 0)];
    return spots.map((pos) => {
      const m = new Monster('rabbit', pos);
      m.hp = 1e12;
      m.update = () => undefined;
      return m;
    });
  }

  update(dt: number): WorldEvent[] {
    this.world.update(dt, IDLE);
    const { player } = this.world;
    this.time += dt;
    // 나무나 막대 뒤로 날아간 채 있으면 다음에 볼 것이 보이지 않는다.
    if (this.time > RETURN_AFTER && (player.pos.x !== this.from.x || player.pos.y !== this.from.y)) player.moveTo({ ...this.from }, { ...this.facing });
    return this.world.drainEvents();
  }
}
