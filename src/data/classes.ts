import type { ActorSheetKey, GearKey, PartKey } from '../assets/manifest';
import type { UiKey } from '../assets/manifest/ui';
import { toOldLevel } from './levels';
import { PLAYER, statsForLevel } from './player';
import type { Stats } from './stats';

/** 직업. 저장 기록에 그대로 적히므로 이름을 바꾸지 않는다 */
export type ClassId = 'archer' | 'swordsman' | 'taoist' | 'monk' | 'fighter';

/** 무기와 보조 장비의 갈래. 갈래가 없는 장비는 누구나 착용한다 */
export type GearKind = 'bow' | 'quiver' | 'sword' | 'scabbard';

/** 기본 공격 방식. 새 직업이 다른 방식을 쓰면 여기에 더하고 World.basicAttack에서 처리한다 */
export type AttackStyle =
  /** 화살 한 발이 날아가 처음 닿은 적을 맞힌다 */
  | { kind: 'shot'; range: number; cooldown: number; speed: number; radius: number }
  /** 칼이 지나는 부채꼴 안의 적을 벤다. 화살과 달리 날아가는 것이 없고, 휘두르는 순간의 자리에서 판정한다 */
  | {
    kind: 'slash'; cooldown: number;
    /** 몸의 중심에서 적의 몸 가장자리까지 닿는 거리(칸) */
    reach: number;
    /** 부채꼴의 전체 각도(라디안) */
    arc: number;
    /** 동작을 시작한 뒤 칼날이 닿기까지의 시간(초) */
    windup: number;
    /** 겨눈 적 말고 함께 베이는 적의 수와, 그 적들이 받는 피해의 비율 */
    splash: { targets: number; rate: number };
    /** 이어 벨 때마다의 피해 배율. 마지막 것은 크게 휘두르는 마무리다 */
    combo: readonly number[];
    /** 이 시간 안에 다시 베지 않으면 처음부터 센다(초) */
    comboReset: number;
  };

/** 무공을 익히지 않아도 쓸 수 있는 직업 기술 */
export interface BasicSkill {
  name: string;
  mpCost: number;
  cooldown: number;
  damageRate: number;
  /** 대상을 찾는 거리(칸) */
  range: number;
  icon: UiKey;
  effect:
    | { kind: 'shot'; speed: number; radius: number }
    /** 적 앞까지 달려들며 벤다 */
    | { kind: 'lunge'; reach: number; arc: number; targets: number; evade: number };
}

export interface PlayableClass {
  id: ClassId;
  name: string;
  playable: true;
  title: string;
  description: string;
  /** 레벨마다의 기본 능력치 */
  stats: (level: number) => Stats;
  /** 무기 칸과 보조 칸에 찰 수 있는 갈래, 그리고 그 칸의 이름 */
  gear: { weapon: GearKind; quiver: GearKind };
  slotLabel: { weapon: string; quiver: string };
  attack: AttackStyle;
  /** 공격 동작의 길이(초) */
  attackTime: number;
  /** 공격하면서 움직일 때의 속도 배율 */
  attackMoveRate: number;
  basicSkill: BasicSkill;
  starter: { items: readonly (readonly [id: string, count: number])[]; wear?: string };
  look: {
    sheet: ActorSheetKey;
    /** 움직이며 공격할 때 따로 그리는 윗몸과 다리 */
    upper: PartKey;
    legs: PartKey;
    gear: GearKey;
    portrait: UiKey;
    attackIcon: UiKey;
    weaponIcon: UiKey;
    offhandIcon: UiKey;
    /** 선택 화면의 전신 그림 */
    figure: UiKey;
    /** 직업 이름을 적는 색 */
    color: string;
  };
}
/** 이름만 정해 둔 직업. 고르거나 만들 수 없다 */
export interface PlannedClass {
  id: ClassId;
  name: string;
  playable: false;
  title: string;
  description: string;
}

const swordsmanStats = (level: number): Stats => {
  const n = toOldLevel(level) - 1;
  return {
    ...statsForLevel(level),
    maxHp: 135 + 25 * n, maxMp: 34 + 4 * n, attack: 17 + 3.5 * n, defense: 5 + 1.6 * n, evasion: 0.03,
  };
};

export const CLASSES: Record<ClassId, PlayableClass | PlannedClass> = {
  archer: {
    id: 'archer', name: '궁수', playable: true, title: '먼 거리의 명사수',
    description: '멀리서 화살을 쏘아 다가오기 전에 쓰러뜨린다. 몸이 약하므로 거리를 지켜야 한다.',
    stats: statsForLevel,
    gear: { weapon: 'bow', quiver: 'quiver' }, slotLabel: { weapon: '활', quiver: '화살통' },
    attack: { kind: 'shot', range: PLAYER.attackRange, cooldown: PLAYER.attackCooldown, speed: PLAYER.arrowSpeed, radius: PLAYER.arrowRadius },
    attackTime: PLAYER.attackAnimTime, attackMoveRate: PLAYER.shootingSpeedRate,
    basicSkill: { name: '관통', mpCost: 12, cooldown: 4, damageRate: 2.2, range: 9, icon: 'uiSkill', effect: { kind: 'shot', speed: 19, radius: 0.3 } },
    starter: { items: [['book_heavyShot', 1], ['hpPotion', 3], ['mpPotion', 2]] },
    look: { sheet: 'archer', upper: 'archerUpper', legs: 'archerLegs', gear: 'hornBow', portrait: 'uiPortrait', attackIcon: 'uiAttack', weaponIcon: 'itWeapon', offhandIcon: 'itQuiver', figure: 'uiFigureArcher', color: '#7fb0ff' },
  },
  swordsman: {
    id: 'swordsman', name: '검객', playable: true, title: '한 걸음 안의 칼',
    description: '적의 코앞에서 칼을 휘두른다. 닿는 거리가 짧은 대신 한 번의 피해가 크고 잘 버틴다.',
    stats: swordsmanStats,
    gear: { weapon: 'sword', quiver: 'scabbard' }, slotLabel: { weapon: '검', quiver: '칼집' },
    attack: { kind: 'slash', cooldown: 0.6, reach: 1.7, arc: 2.1, windup: 0.13, splash: { targets: 2, rate: 0.45 }, combo: [1, 1, 1.55], comboReset: 1.4 },
    attackTime: 0.36, attackMoveRate: 0.5,
    basicSkill: { name: '돌진베기', mpCost: 10, cooldown: 4, damageRate: 2, range: 5, icon: 'uiLunge', effect: { kind: 'lunge', reach: 1.9, arc: 2.2, targets: 3, evade: 0.25 } },
    starter: { items: [['longsword1', 1], ['book_flash', 1], ['hpPotion', 5], ['mpPotion', 2]], wear: 'longsword1' },
    look: { sheet: 'swordsman', upper: 'swordsmanUpper', legs: 'swordsmanLegs', gear: 'ironSword', portrait: 'uiPortraitSword', attackIcon: 'uiAttackSword', weaponIcon: 'itSword', offhandIcon: 'itScabbard', figure: 'uiFigureSword', color: '#ff9c86' },
  },
  taoist: { id: 'taoist', name: '도사', playable: false, title: '부적과 술법', description: '부적으로 귀신을 다스린다. 준비 중인 직업이다.' },
  monk: { id: 'monk', name: '승려', playable: false, title: '염불과 치유', description: '불력으로 몸을 지키고 상처를 낫게 한다. 준비 중인 직업이다.' },
  fighter: { id: 'fighter', name: '격투가', playable: false, title: '맨주먹의 달인', description: '주먹과 발로 쉴 새 없이 몰아친다. 준비 중인 직업이다.' },
};
export const CLASS_IDS = Object.keys(CLASSES) as ClassId[];
export const isPlayable = (id: unknown): id is ClassId => typeof id === 'string' && id in CLASSES && CLASSES[id as ClassId].playable;
/** 플레이할 수 있는 직업의 정보. 준비 중인 직업을 넣으면 오류를 낸다 */
export function classDef(id: ClassId): PlayableClass {
  const def = CLASSES[id];
  if (!def.playable) throw new Error(`아직 플레이할 수 없는 직업: ${def.name}`);
  return def;
}
/** 기본 공격이 닿는 거리. 칼은 적의 몸 크기만큼 더 멀리서도 닿는다 */
export const attackReach = ({ attack }: PlayableClass, targetRadius: number): number => (attack.kind === 'shot' ? attack.range : attack.reach + targetRadius);
