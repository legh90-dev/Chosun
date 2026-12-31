import type { Projectile } from '../combat/Projectile';
import { classDef, type ClassId } from '../data/classes';
import { itemDef, type Grade } from '../data/items';
import { SKILLS } from '../data/skills';
import type { SoundId } from '../data/sounds';
import { RISE_SOUND, riseOf } from '../data/mastery';
import { play, type PlayOptions } from '../systems/AudioManager';
import { dist } from '../systems/math';
import type { World, WorldEvent } from '../systems/World';

export type Cue = [id: SoundId, options?: PlayOptions];

const LOOT: Record<Grade, SoundId> = { common: 'item-common', uncommon: 'item-common', rare: 'item-rare', hero: 'item-epic', legend: 'item-legend', unique: 'item-legend', mythic: 'item-legend' };

/** 게임에서 일어난 일에 어떤 소리를 낼지. 소리만 정하고 게임의 규칙에는 아무것도 하지 않는다. summoned는 주문서로 부른 보스인지, chil은 칠지도를 들었는지 */
export function soundsFor(e: WorldEvent, classId: ClassId, summoned = false, chil = false): Cue[] {
  switch (e.type) {
    case 'slash':
      // 휘두르는 소리와 무공의 큰 소리는 휘두르기 시작할 때 이미 냈다. 닿은 순간에는 부딪힌 소리만 낸다.
      if (e.hits === 0 || (e.skill && aheadOfBlade(e.skill))) return [];
      if (!chil) return [[e.heavy ? 'swordsman-heavy' : 'swordsman-slash']];
      return e.heavy ? [['swordsman-heavy', { gain: 0.8 }], ['swordsman-chilhit', { gain: 0.8 }]] : [['swordsman-chilhit']];
    case 'skillUsed': {
      const { effect, skillType } = SKILLS[e.id];
      switch (effect.kind) {
        // 칼이 닿기까지의 시간이 소리의 앞부분과 같아 처음부터 틀면 맞는 순간에 터진다.
        case 'slash': return aheadOfBlade(e.id) ? [[skillType === 'area' ? 'swordsman-crescent' : 'swordsman-heavy', { skip: 0 }]] : [];
        case 'nova': return [['archer-fullmoon']];
        case 'shield': return [['common-guard']];
        case 'dash': return [['common-dash']];
        case 'heal': return [['common-heal']];
        // 화살과 무형검은 쏘는 순간에 따로 낸다.
        default: return [];
      }
    }
    case 'damage':
      if (e.target === 'player') return [['common-hurt']];
      if (classId === 'archer') return e.crit ? [['archer-hit'], ['monster-hit']] : [['archer-hit']];
      return [['monster-hit']];
    case 'orbHit': return [['swordsman-orbhit']];
    case 'weaponEffect': return [[e.id === 'flameBurst' ? 'weapon-flame' : 'weapon-spark']];
    case 'potion': return [['common-potion']];
    case 'areaStrike': return [[e.roar ? 'monster-roar' : 'monster-slam']];
    case 'blink': return [['monster-blink']];
    case 'monsterDeath': return [[e.monster.def.rank === 'normal' ? 'monster-die' : 'monster-bossdie']];
    case 'bossSpawn': return [[summoned ? 'monster-summon' : 'monster-boss']];
    case 'levelUp': return [['common-levelup']];
    // 무공의 경지가 올랐을 때도 몸에서 빛이 솟는다. 레벨이 오른 것보다는 작게 낸다.
    case 'mastery': return e.level === undefined ? [] : [['common-levelup', { gain: 0.7 }]];
    // 앞의 수련이 더 높아 모습이 바뀌지 않는 오름은 작은 소리로만 알린다.
    case 'artStage': return [[e.hidden ? 'common-artup' : RISE_SOUND[riseOf(e.stage)]]];
    case 'pickup': {
      if (e.kind !== 'item') return [];
      const { type, grade } = itemDef(e.itemId);
      // 보스를 부르는 주문서와 비법서는 등급이 낮아도 드문 것이다.
      const id = LOOT[grade];
      return [[id !== 'item-common' ? id : type === 'scroll' ? 'item-epic' : type === 'book' ? 'item-rare' : id]];
    }
    default: return [];
  }
}

/** 한 번 크게 베는 무공인지. 이어 베는 무공은 칼이 닿을 때마다 소리를 낸다 */
function aheadOfBlade(id: keyof typeof SKILLS): boolean {
  const { effect } = SKILLS[id];
  return effect.kind === 'slash' && effect.interval === 0;
}

/** 휘두르는 소리에서 바람이 가장 빠른 때(초). 칼이 닿는 순간에 맞춘다 */
const SWING_PEAK = 0.13;

/**
 * 칼을 휘두르기 시작하는 순간에 휘두름과 검풍의 소리를 낸다. 손으로 치든 자동사냥이든 같은 곳을 본다.
 * 새로 휘둘렀는지만 보며 게임에는 손대지 않는다.
 */
export class SwordSounds {
  private heard?: object;

  update(world: World, chil = false): void {
    const swing = world.melee.latest;
    if (!swing || swing === this.heard) return;
    this.heard = swing;
    // 한 번 크게 베는 무공과 비천보는 저마다의 소리가 따로 있다.
    if (swing.source !== 'basic' && (!swing.cast || aheadOfBlade(swing.cast.id))) return;
    // 공격이 빨라 칼이 일찍 닿으면 앞을 그만큼 건너뛴다.
    play(chil ? 'swordsman-chilswing' : 'swordsman-swing', { skip: Math.max(0, SWING_PEAK - swing.windup) });
  }
}

/** 활시위를 당기는 소리를 내는 거리(칸). 사거리보다 이만큼 먼 데서부터다 */
const NOCK_AHEAD = 2.5;

/** 화살을 쏘는 순간과 적에게 다가가며 시위를 먹이는 순간에 소리를 낸다. 화살이 새로 생겼는지만 보며 게임에는 손대지 않는다. */
export class BowSounds {
  private readonly heard = new WeakSet<Projectile>();

  update(world: World): void {
    for (const shot of world.playerShots) {
      if (this.heard.has(shot)) continue;
      this.heard.add(shot);
      if (shot.kind === 'arrow') play('archer-shoot');
      else if (shot.kind === 'piercingArrow') play('archer-power');
    }
    const { autoHunt, player } = world;
    const { attack } = classDef(player.classId);
    // 잇따라 쏘는 평타마다 내면 어지러우므로, 새 적에게 다가갈 때만 가끔 낸다(간격은 data/sounds.ts).
    if (autoHunt.state !== 'chase' || !autoHunt.target || world.playerShots.length > 0 || attack.kind !== 'shot') return;
    if (dist(player.pos, autoHunt.target.pos) < attack.range + NOCK_AHEAD) play('archer-draw');
  }
}
