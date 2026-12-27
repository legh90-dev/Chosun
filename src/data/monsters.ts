import { attributeBonus, earnedPoints, recommend } from './attributes';
import type { ClassId } from './classes';
import { MAX_LEVEL, fromOldLevel, monsterExp } from './levels';

export type MonsterType =
  // 작은 동물의 숲
  | 'rabbit' | 'hen' | 'rat' | 'pig' | 'goat' | 'fightingCock' | 'blackGoat'
  // 산짐승의 들판
  | 'dhole' | 'boar' | 'ram' | 'horse' | 'bull' | 'madBeast' | 'bullKing'
  // 중소형 맹수의 계곡
  | 'fox' | 'wildcat' | 'lynx' | 'leopard' | 'eagle' | 'eagleKing' | 'leopardLord'
  // 대형 맹수의 검은 숲
  | 'wolf' | 'panther' | 'bear' | 'tigerling' | 'whiteTiger' | 'alphaWolf' | 'sangun'
  // 산적과 도적의 산채
  | 'bandit' | 'thief' | 'banditArcher' | 'thiefAssassin' | 'campGuard' | 'banditChief' | 'banditKing'
  // 왜구와 해안의 침략자
  | 'wakoSoldier' | 'wakoArcher' | 'ninja' | 'armedAssassin' | 'wakoMonk' | 'samurai' | 'wakoCaptain' | 'wakoWarlord'
  // 원혼의 묘역
  | 'wraith' | 'eggGhost' | 'maidenGhost' | 'nightThief' | 'tombGuard' | 'wraithElder' | 'ruinGuardian'
  // 망령의 계곡
  | 'shade' | 'centipede' | 'tigerSlave' | 'mountainGhost' | 'geuseundae' | 'miasmaGhost' | 'imugi'
  // 귀곡의 숲
  | 'dokkaebi' | 'darkling' | 'gumiho' | 'demon' | 'dueoksini' | 'elderFox' | 'dokkaebiKing'
  // 지옥문과 사령의 전당
  | 'specter' | 'fiend' | 'reaper' | 'rakshasa' | 'guardian' | 'rakshasaKing' | 'wraithLord';
export type MonsterRank = 'normal' | 'midboss' | 'boss';
export const RANK_LABEL: Record<MonsterRank, string> = { normal: '일반', midboss: '준보스', boss: '보스' };

/** 맞은 뒤 sec초 동안 초마다 공격력의 rate만큼 피해를 준다. 방어력의 영향을 받지 않는다 */
export interface Poison {
  rate: number;
  sec: number;
}
/** 공격에 맞았을 때 걸리는 해로운 상태 */
export interface Ailments {
  poison?: Poison;
  /** sec초 동안 이동 속도가 rate만큼 준다 */
  slow?: { rate: number; sec: number };
  /** sec초 동안 주인공이 주는 피해가 rate만큼 준다 */
  curse?: { rate: number; sec: number };
}
/** 원거리 공격이 날리는 것 */
export type ShotLook = 'ghostFire' | 'venom' | 'enemyArrow' | 'shuriken' | 'soulFire';
/** 공격 한 가지. 예비 동작이 끝나는 순간에 판정한다 */
export type AttackMove = { range: number; windup: number; rate: number } & Ailments & (
  /** hits번 잇달아 친다 */
  | { kind: 'melee'; hits?: number }
  /** count발을 spread(라디안) 간격으로 날린다 */
  | { kind: 'shot'; speed: number; count: number; spread: number; look: ShotLook }
  /** 자신을 중심으로 radius 안을 친다. 예비 동작 동안 범위가 바닥에 보인다 */
  | { kind: 'area'; radius: number; roar?: boolean }
  /** 바라보는 쪽으로 speed(칸/초)로 달려들어 부딪힌 주인공을 친다 */
  | { kind: 'charge'; speed: number }
  /** 주인공의 등 뒤로 옮겨 가 곧바로 기본 공격을 준비한다 */
  | { kind: 'blink' }
);

export interface MonsterDef {
  name: string;
  rank: MonsterRank;
  level: number;
  maxHp: number;
  attack: number;
  defense: number;
  speed: number;
  radius: number;
  detectRange: number;
  /** 추격을 포기하는 거리(스폰 지점 기준) */
  leashRange: number;
  attackCooldown: number;
  basic: AttackMove;
  /** 기본 공격을 every번 할 때마다 대신 쓰는 공격. 여럿이면 앞의 것을 먼저 본다 */
  specials?: { every: number; move: AttackMove }[];
  /** 체력이 below 아래로 떨어지면 공격 간격이 cooldown배가 되고, 이동이 빨라진다 */
  enrage?: { below: number; cooldown: number };
  /** 다가오는 동안 모습이 흐려진다 */
  stealth?: boolean;
  /** 내려칠 때 땅이 울린다 */
  heavy?: boolean;
  /** 피격 시 밀려나는 거리 */
  knockback: number;
  /** 회피율. 심안이나 장비로 명중률을 올리면 상쇄된다 */
  evasion: number;
  exp: number;
  gold: [min: number, max: number];
}

/** 받는 위협이 이 배율까지 서서히 오른다. 옛 1레벨에서는 1배, full부터는 most배 */
const THREAT = { most: 2, full: 25 };
/** 몬스터의 세기를 맞출 때 기준으로 삼는 직업. 추천 비율로 투자했다고 본다 */
const REFERENCE: ClassId[] = ['archer', 'swordsman'];
/** 스텟을 투자한 캐릭터가 투자하지 않은 캐릭터보다 강한 정도. 몬스터를 그만큼 키워 균형을 맞춘다 */
function growth(level: number): { offense: number; defense: number; hp: number } {
  // 장비와 무공을 갖춘 캐릭터의 흔한 값: 치명타 30%, 공격속도 +20%, 피해의 35%가 무공
  const [crit, haste, skill] = [0.3, 0.2, 0.35];
  const sum = { offense: 0, defense: 0, hp: 0 };
  for (const id of REFERENCE) {
    const { rate, add } = attributeBonus(id, recommend(id, earnedPoints(level)));
    sum.offense += (1 + rate.attack) * (1 + add.comboChance * 0.6) * ((1 + haste + add.attackSpeed) / (1 + haste))
      * ((1 + (crit + add.critChance) * (0.6 + add.critDamage)) / (1 + crit * 0.6)) * (1 + skill * add.skillDamage);
    sum.defense += 1 + rate.defense;
    sum.hp += 1 + rate.maxHp;
  }
  const n = REFERENCE.length;
  return { offense: sum.offense / n, defense: sum.defense / n, hp: sum.hp / n };
}

/** 같은 레벨의 주인공과 겨룰 때를 기준으로 한 능력치. rate로 몬스터의 개성을 정한다. old는 옛 레벨이다 */
function power(old: number, rate: { hp?: number; attack?: number; defense?: number; reward?: number }) {
  const { hp = 1, attack = 1, defense = 1, reward = hp } = rate;
  const n = old - 1;
  const def = Math.max(0, old - 4) * 0.9;
  const heroAttack = 16 + 3.6 * n - def;
  const heroDefense = 2 + 1.3 * n;
  const heroHp = 100 + 20 * n;
  // 옛 한 레벨이 지금의 열 레벨이므로 그 가운데에 둔다.
  const level = Math.min(MAX_LEVEL, fromOldLevel(old) + 4);
  const grown = growth(level);
  const threat = 1 + (THREAT.most - 1) * Math.min(1, old / THREAT.full);
  const gold = (3 + old * 0.9) * reward;
  return {
    level,
    maxHp: Math.round(heroAttack * (2 + old * 0.055) * hp * grown.offense),
    attack: Math.round((heroDefense * grown.defense + heroHp * 0.055 * grown.hp) * attack * threat),
    defense: Math.round(def * defense * grown.offense),
    exp: Math.round(monsterExp(level) * reward),
    gold: [Math.round(gold * 0.65), Math.round(gold * 1.35)] as [number, number],
  };
}
const melee = (range: number, windup: number, more: Ailments & { hits?: number; rate?: number } = {}): AttackMove => ({ kind: 'melee', range, windup, rate: 1, ...more });
const shot = (range: number, windup: number, speed: number, look: ShotLook = 'ghostFire', more: Ailments & { count?: number; spread?: number; rate?: number } = {}): AttackMove =>
  ({ kind: 'shot', range, windup, rate: 1, speed, count: 1, spread: 0, look, ...more });
const charge = (range: number, windup: number, speed: number, rate = 1.4): AttackMove => ({ kind: 'charge', range, windup, speed, rate });
const area = (radius: number, windup: number, rate: number, more: Ailments & { roar?: boolean } = {}): AttackMove => ({ kind: 'area', range: radius * 0.85, radius, windup, rate, ...more });
const blink = (range: number, windup = 0.35): AttackMove => ({ kind: 'blink', range, windup, rate: 1 });
const every = (n: number, move: AttackMove) => ({ every: n, move });
const SLOW = { rate: 0.4, sec: 2 };
const CURSE = { rate: 0.25, sec: 5 };

/** 움직임의 유형. 몬스터마다 필요한 항목만 바꾼다 */
const SMALL = { rank: 'normal', speed: 2.7, radius: 0.24, detectRange: 4, leashRange: 10, attackCooldown: 1.4, basic: melee(0.85, 0.34), knockback: 0.3, evasion: 0.02 } as const;
const BEAST = { rank: 'normal', speed: 3.2, radius: 0.32, detectRange: 5.5, leashRange: 12, attackCooldown: 1.2, basic: melee(0.95, 0.32), knockback: 0.2, evasion: 0.04 } as const;
const BRUTE = { rank: 'normal', speed: 2.1, radius: 0.42, detectRange: 5.5, leashRange: 11, attackCooldown: 1.8, basic: melee(1.25, 0.7), knockback: 0.05, evasion: 0 } as const;
const HUMAN = { rank: 'normal', speed: 2.6, radius: 0.34, detectRange: 6, leashRange: 12, attackCooldown: 1.5, basic: melee(1.1, 0.48), knockback: 0.12, evasion: 0.03 } as const;
const ARCHER = { ...HUMAN, speed: 2.4, detectRange: 7.5, attackCooldown: 2, basic: shot(5.8, 0.62, 9, 'enemyArrow') } as const;
const SPIRIT = { rank: 'normal', speed: 1.9, radius: 0.3, detectRange: 7, leashRange: 11, attackCooldown: 2.2, basic: shot(5, 0.6, 5), knockback: 0.15, evasion: 0.08 } as const;
/** 준보스와 보스는 밀리지 않고, 더 멀리까지 쫓아온다 */
const BOSS = { rank: 'midboss', detectRange: 12, leashRange: 22, knockback: 0, evasion: 0.03 } as const;
const MID = { hp: 9, attack: 1.45, reward: 15 };
const LORD = { hp: 20, attack: 1.75, reward: 40 };
const FURY = { below: 0.4, cooldown: 0.65 };

export const MONSTERS: Record<MonsterType, MonsterDef> = {
  // 작은 동물의 숲: 작고 약하며 한 가지로만 공격한다
  rabbit: { ...SMALL, ...power(1, { hp: 0.75 }), name: '토끼', speed: 3 },
  hen: { ...SMALL, ...power(3, { hp: 0.8, attack: 0.9 }), name: '닭', speed: 2.5, attackCooldown: 1.1 },
  rat: { ...SMALL, ...power(5, { hp: 0.8 }), name: '들쥐', speed: 3.2, evasion: 0.05 },
  pig: { ...SMALL, ...power(7, { hp: 1.25 }), name: '돼지', speed: 2.3, radius: 0.32, knockback: 0.12 },
  goat: { ...SMALL, ...power(9, { hp: 1.1, attack: 1.05 }), name: '염소', speed: 2.8, radius: 0.3, basic: melee(0.95, 0.42) },
  fightingCock: {
    ...BOSS, ...power(9, { ...MID, hp: 7, attack: 1.25 }), name: '싸움닭 대장', speed: 3.6, radius: 0.42, attackCooldown: 1.1, basic: melee(1.2, 0.32, { hits: 2, rate: 0.6 }),
    specials: [every(4, charge(5, 0.6, 9, 1.2))],
  },
  blackGoat: {
    ...BOSS, ...power(12, { ...LORD, hp: 15, attack: 1.4 }), rank: 'boss', name: '숲의 우두머리 흑염소', speed: 3, radius: 0.5, attackCooldown: 1.4, basic: melee(1.4, 0.45),
    specials: [every(3, charge(6, 0.8, 9, 1.35)), every(5, area(2.4, 0.9, 1.2))], enrage: FURY,
  },
  // 산짐승의 들판: 체력과 공격력이 높고 돌진한다
  dhole: { ...BEAST, ...power(11, { hp: 0.95 }), name: '들개', speed: 3.4, radius: 0.3, basic: melee(0.95, 0.28), attackCooldown: 1.1, knockback: 0.22, evasion: 0.05 },
  boar: { ...BEAST, ...power(13, { hp: 1.3, attack: 1.05 }), name: '멧돼지', speed: 2.7, radius: 0.36, attackCooldown: 1.6, specials: [every(3, charge(4.5, 0.6, 8))] },
  ram: { ...BEAST, ...power(15, { hp: 1.15, attack: 1.1 }), name: '사나운 산양', speed: 2.9, basic: melee(1, 0.42), attackCooldown: 1.5, specials: [every(4, charge(4, 0.55, 8.5))] },
  horse: { ...BEAST, ...power(17, { hp: 1.35 }), name: '야생마', speed: 3.9, radius: 0.4, basic: melee(1.2, 0.5), attackCooldown: 1.7, knockback: 0.08, specials: [every(4, charge(5, 0.5, 10, 1.3))] },
  bull: { ...BEAST, ...power(19, { hp: 1.7, attack: 1.2 }), name: '황소', speed: 2.4, radius: 0.44, basic: melee(1.25, 0.6), attackCooldown: 1.9, knockback: 0, specials: [every(3, charge(5, 0.8, 8.5, 1.5))] },
  madBeast: {
    ...BOSS, ...power(19, { ...MID, hp: 9 }), name: '광폭한 멧돼지', speed: 3.6, radius: 0.5, attackCooldown: 1, basic: melee(1.35, 0.32),
    specials: [every(3, charge(6, 0.7, 10)), every(5, area(2.2, 0.8, 1.3))],
  },
  bullKing: {
    ...BOSS, ...power(22, LORD), rank: 'boss', name: '들판의 우왕', speed: 2.8, radius: 0.62, attackCooldown: 1.5, basic: melee(1.8, 0.6),
    specials: [every(3, charge(7, 0.9, 10, 1.6)), every(4, area(3.2, 1.1, 1.4, { slow: SLOW }))], enrage: FURY, heavy: true,
  },
  // 중소형 맹수의 계곡: 빠르고, 숨어 있다가 잇달아 공격한다
  fox: { ...BEAST, ...power(21, { hp: 0.9 }), name: '여우', speed: 3.9, radius: 0.28, evasion: 0.09, basic: melee(0.95, 0.26), attackCooldown: 1.1 },
  wildcat: { ...BEAST, ...power(23, { hp: 0.95, attack: 0.95 }), name: '삵', speed: 3.8, radius: 0.28, evasion: 0.08, basic: melee(0.95, 0.28, { hits: 2, rate: 0.62 }), stealth: true },
  lynx: { ...BEAST, ...power(25, { hp: 1.1 }), name: '시라소니', speed: 3.7, stealth: true, basic: melee(1, 0.3), specials: [every(3, charge(4, 0.35, 10, 1.3))] },
  leopard: { ...BEAST, ...power(27, { hp: 1.2, attack: 1.1 }), name: '표범', speed: 4, radius: 0.34, stealth: true, basic: melee(1.05, 0.3, { hits: 2, rate: 0.65 }), specials: [every(4, charge(4.5, 0.35, 11, 1.3))] },
  eagle: { ...BEAST, ...power(29, { hp: 1, attack: 1.15 }), name: '독수리', speed: 4.2, radius: 0.32, detectRange: 7.5, evasion: 0.12, basic: melee(1, 0.34), attackCooldown: 1.6, specials: [every(2, charge(5.5, 0.45, 12, 1.35))] },
  eagleKing: {
    ...BOSS, ...power(29, { ...MID, hp: 8 }), name: '검독수리 왕', speed: 4, radius: 0.5, attackCooldown: 1.3, evasion: 0.08, basic: melee(1.4, 0.34, { hits: 2, rate: 0.65 }),
    specials: [every(3, charge(7, 0.55, 13, 1.4))],
  },
  leopardLord: {
    ...BOSS, ...power(32, { ...LORD, hp: 18 }), rank: 'boss', name: '안개 표범의 군주', speed: 4.1, radius: 0.55, attackCooldown: 1.3, stealth: true, basic: melee(1.6, 0.34, { hits: 3, rate: 0.55 }),
    specials: [every(3, charge(7, 0.55, 12, 1.4)), every(4, blink(8))], enrage: FURY,
  },
  // 대형 맹수의 검은 숲: 포효로 발을 묶고 강하게 친다
  wolf: { ...BEAST, ...power(31, { hp: 1, attack: 1.05 }), name: '늑대', speed: 3.7, basic: melee(1, 0.3) },
  panther: { ...BEAST, ...power(33, { hp: 1.05, attack: 1.15 }), name: '흑표범', speed: 4, stealth: true, basic: melee(1.05, 0.3, { hits: 2, rate: 0.65 }) },
  bear: { ...BEAST, ...power(35, { hp: 1.8, attack: 1.25 }), name: '곰', speed: 2.6, radius: 0.46, knockback: 0, basic: melee(1.3, 0.6), attackCooldown: 1.8, specials: [every(4, area(2.4, 0.8, 0.8, { roar: true, slow: SLOW }))] },
  tigerling: { ...BEAST, ...power(37, { hp: 1.4, attack: 1.2 }), name: '호랑이', speed: 3.6, radius: 0.4, basic: melee(1.15, 0.4), specials: [every(3, charge(5, 0.5, 10))] },
  whiteTiger: { ...BEAST, ...power(39, { hp: 1.5, attack: 1.25 }), name: '백호', speed: 3.7, radius: 0.42, basic: melee(1.2, 0.4), specials: [every(3, charge(5, 0.5, 10)), every(5, area(2.6, 0.8, 0.8, { roar: true, slow: SLOW }))] },
  alphaWolf: {
    ...BOSS, ...power(39, { ...MID, hp: 9 }), name: '흑랑 우두머리', speed: 4, radius: 0.5, attackCooldown: 1.1, basic: melee(1.5, 0.34, { hits: 2, rate: 0.7 }),
    specials: [every(3, charge(6, 0.55, 11)), every(5, area(3.4, 0.9, 0.7, { roar: true, slow: SLOW }))],
  },
  sangun: {
    ...BOSS, ...power(42, LORD), rank: 'boss', name: '산군', speed: 3.6, radius: 0.55, attackCooldown: 1.5, basic: melee(1.7, 0.5),
    specials: [every(3, melee(2.2, 0.9, { rate: 1.5 })), every(4, area(4, 1, 0.9, { roar: true, slow: { rate: 0.5, sec: 2.5 } })), every(5, charge(7, 0.6, 12, 1.5))], enrage: FURY,
  },
  // 산적과 도적의 산채: 칼과 활이 섞여 있다
  bandit: { ...HUMAN, ...power(41, { hp: 1.15 }), name: '산적' },
  thief: { ...HUMAN, ...power(43, { hp: 0.95 }), name: '도적', speed: 3.3, evasion: 0.08, attackCooldown: 1.2, basic: melee(1, 0.34, { hits: 2, rate: 0.6 }) },
  banditArcher: { ...ARCHER, ...power(45, { hp: 0.9 }), name: '산적 궁수' },
  thiefAssassin: { ...HUMAN, ...power(47, { hp: 1, attack: 1.2 }), name: '도적 자객', speed: 3.5, stealth: true, evasion: 0.1, basic: melee(1, 0.32, { poison: { rate: 0.06, sec: 4 } }), specials: [every(3, blink(5))] },
  campGuard: { ...HUMAN, ...power(49, { hp: 1.6, attack: 1.15, defense: 1.3 }), name: '산채 무사', speed: 2.3, radius: 0.4, knockback: 0, basic: melee(1.5, 0.6), attackCooldown: 1.7 },
  banditChief: {
    ...BOSS, ...power(49, { ...MID, hp: 10 }), name: '산채 두목', speed: 2.9, radius: 0.48, attackCooldown: 1.4, basic: melee(1.6, 0.5),
    specials: [every(3, area(2.8, 0.9, 1.35)), every(4, charge(5.5, 0.7, 9))],
  },
  banditKing: {
    ...BOSS, ...power(52, LORD), rank: 'boss', name: '녹림 총두령', speed: 3, radius: 0.58, attackCooldown: 1.4, basic: melee(1.9, 0.5, { hits: 2, rate: 0.7 }),
    specials: [every(3, area(3.4, 1, 1.4)), every(4, shot(7, 0.8, 9, 'enemyArrow', { count: 5, spread: 0.2, rate: 0.8 })), every(5, charge(7, 0.7, 10))], enrage: FURY, heavy: true,
  },
  // 왜구와 해안의 침략자: 창, 활, 표창, 기습
  wakoSoldier: { ...HUMAN, ...power(51, { hp: 1.15 }), name: '왜구 병사', basic: melee(1.6, 0.5) },
  wakoArcher: { ...ARCHER, ...power(53, { hp: 0.9 }), name: '왜구 궁수' },
  ninja: { ...ARCHER, ...power(55, { hp: 0.9, attack: 0.95 }), name: '닌자', speed: 3.5, stealth: true, evasion: 0.12, attackCooldown: 1.7, basic: shot(5, 0.36, 10, 'shuriken', { count: 3, spread: 0.18, rate: 0.6 }), specials: [every(4, blink(6))] },
  armedAssassin: { ...HUMAN, ...power(56, { hp: 1.05, attack: 1.2 }), name: '무장 자객', speed: 3.6, stealth: true, evasion: 0.08, basic: melee(1.05, 0.32, { hits: 2, rate: 0.7 }) },
  wakoMonk: { ...HUMAN, ...power(58, { hp: 1.35, attack: 1.1 }), name: '일본 승려', speed: 2.4, basic: melee(1.6, 0.6), attackCooldown: 1.8, specials: [every(3, area(2.4, 0.8, 1.1))] },
  samurai: { ...HUMAN, ...power(59, { hp: 1.6, attack: 1.25, defense: 1.3 }), name: '일본 무사', radius: 0.4, knockback: 0, basic: melee(1.4, 0.5), specials: [every(3, charge(4.5, 0.6, 10))] },
  wakoCaptain: {
    ...BOSS, ...power(59, { ...MID, hp: 10 }), name: '왜구 대장', speed: 3, radius: 0.5, attackCooldown: 1.3, basic: melee(1.7, 0.45, { hits: 2, rate: 0.68 }),
    specials: [every(3, charge(6, 0.6, 11)), every(4, shot(7, 0.7, 9, 'enemyArrow', { count: 3, spread: 0.22, rate: 0.85 }))],
  },
  wakoWarlord: {
    ...BOSS, ...power(62, LORD), rank: 'boss', name: '침략군 적장', speed: 3.1, radius: 0.6, attackCooldown: 1.4, basic: melee(2, 0.48, { hits: 2, rate: 0.72 }),
    specials: [every(3, charge(7, 0.6, 12)), every(4, area(3.6, 1, 1.4)), every(5, shot(7.5, 0.8, 9, 'enemyArrow', { count: 7, spread: 0.2, rate: 0.75 }))], enrage: FURY, heavy: true,
  },
  // 원혼의 묘역
  wraith: { ...SPIRIT, ...power(61, { hp: 0.9 }), name: '원혼' },
  eggGhost: { ...SPIRIT, ...power(63, { hp: 1.1, attack: 1.05 }), name: '달걀귀신', speed: 2.6, basic: melee(1.1, 0.5, { curse: CURSE }), attackCooldown: 1.7, detectRange: 6, specials: [every(4, blink(6))] },
  maidenGhost: { ...SPIRIT, ...power(65, { hp: 1 }), name: '처녀귀신', speed: 2.2, basic: shot(5.2, 0.6, 5.5, 'ghostFire', { slow: SLOW }) },
  nightThief: { ...BRUTE, ...power(67, { hp: 1.05, attack: 1.05 }), name: '야광귀', speed: 3.6, radius: 0.32, evasion: 0.1, stealth: true, basic: melee(1, 0.32), attackCooldown: 1.2 },
  tombGuard: { ...BRUTE, ...power(69, { hp: 1.7, attack: 1.2, defense: 1.3 }), name: '무덤 호위', speed: 2.2, basic: melee(1.5, 0.65) },
  wraithElder: {
    ...BOSS, ...power(69, MID), name: '원혼의 우두머리', speed: 2.4, radius: 0.42, attackCooldown: 1.7, basic: shot(6, 0.55, 6),
    specials: [every(3, shot(6.5, 0.9, 5, 'ghostFire', { count: 5, spread: 0.32, rate: 0.9 })), every(4, blink(8))],
  },
  ruinGuardian: {
    ...BOSS, ...power(72, LORD), rank: 'boss', name: '묘역의 수호령', speed: 2.5, radius: 0.62, attackCooldown: 1.7, basic: melee(1.9, 0.65),
    specials: [every(3, area(4.2, 1.3, 1.6)), every(4, charge(6, 0.9, 9))], enrage: FURY, heavy: true,
  },
  // 망령의 계곡
  shade: { ...SPIRIT, ...power(71, { hp: 0.95 }), name: '망령', speed: 2.2, evasion: 0.12 },
  centipede: { ...BEAST, ...power(73, { attack: 0.9, hp: 1.1 }), name: '원념 지네', speed: 2.8, basic: melee(1.1, 0.4, { poison: { rate: 0.08, sec: 4 } }), attackCooldown: 1.6 },
  tigerSlave: { ...SPIRIT, ...power(75, { hp: 1.05, attack: 1.05 }), name: '창귀', speed: 2.8, basic: melee(1.1, 0.4, { curse: CURSE }), attackCooldown: 1.5, specials: [every(3, blink(6))] },
  mountainGhost: { ...BRUTE, ...power(77, { hp: 1.5, attack: 1.2 }), name: '산귀', speed: 2.5, basic: melee(1.3, 0.65, { poison: { rate: 0.06, sec: 4 } }) },
  geuseundae: { ...SPIRIT, ...power(79, { hp: 1.35, attack: 1.15 }), name: '그슨대', speed: 2, basic: shot(5.5, 0.7, 5, 'soulFire', { curse: CURSE }) },
  miasmaGhost: {
    ...BOSS, ...power(79, { ...MID, attack: 1.3 }), name: '독안개 산귀', speed: 2.7, radius: 0.5, attackCooldown: 1.6, basic: melee(1.5, 0.55, { poison: { rate: 0.1, sec: 5 } }),
    specials: [every(3, shot(6, 0.9, 4.5, 'venom', { count: 3, spread: 0.4, rate: 0.7, poison: { rate: 0.12, sec: 6 } }))],
  },
  imugi: {
    ...BOSS, ...power(82, LORD), rank: 'boss', name: '계곡의 이무기', speed: 3, radius: 0.6, attackCooldown: 1.5, basic: melee(1.8, 0.5, { poison: { rate: 0.08, sec: 4 } }),
    specials: [every(3, shot(7, 0.9, 5, 'venom', { count: 7, spread: 0.3, rate: 0.7, poison: { rate: 0.1, sec: 5 } })), every(4, charge(7, 0.7, 11)), every(5, area(4, 1.2, 1.4))], enrage: FURY,
  },
  // 귀곡의 숲
  dokkaebi: { ...BRUTE, ...power(81, { hp: 1.5, attack: 1.25 }), name: '도깨비', speed: 2.4, heavy: true },
  darkling: { ...SPIRIT, ...power(83, { hp: 1.15, attack: 1.1 }), name: '어둑시니', speed: 2.4, stealth: true, basic: melee(1.2, 0.5, { slow: SLOW }), attackCooldown: 1.6 },
  gumiho: { ...BEAST, ...power(85, { hp: 1.15, attack: 1.1 }), name: '구미호', speed: 3.8, evasion: 0.12, basic: shot(5, 0.45, 7, 'soulFire', { rate: 0.9 }), attackCooldown: 1.7, specials: [every(3, blink(7))] },
  demon: { ...BRUTE, ...power(87, { hp: 1.5, attack: 1.25 }), name: '악귀', speed: 2.7, basic: melee(1.3, 0.6, { curse: CURSE }) },
  dueoksini: { ...BRUTE, ...power(89, { hp: 1.9, attack: 1.35 }), name: '두억시니', speed: 2.3, radius: 0.48, knockback: 0, heavy: true, specials: [every(3, area(2.4, 0.9, 1.2, { slow: SLOW }))] },
  elderFox: {
    ...BOSS, ...power(89, { ...MID, hp: 9 }), name: '천년 구미호', speed: 3.9, radius: 0.48, attackCooldown: 1.4, evasion: 0.08, basic: shot(6, 0.45, 7.5, 'soulFire', { count: 3, spread: 0.25, rate: 0.8 }),
    specials: [every(3, blink(9)), every(4, shot(7, 0.9, 5, 'soulFire', { count: 9, spread: 0.7, rate: 0.8, curse: CURSE }))],
  },
  dokkaebiKing: {
    ...BOSS, ...power(92, LORD), rank: 'boss', name: '도깨비 대왕', speed: 2.8, radius: 0.64, attackCooldown: 1.5, basic: melee(2, 0.6),
    specials: [every(3, area(4.2, 1.2, 1.6, { slow: SLOW })), every(4, blink(9)), every(5, shot(7, 1, 5, 'ghostFire', { count: 10, spread: 0.63, rate: 0.85 }))], enrage: FURY, heavy: true,
  },
  // 지옥문과 사령의 전당
  specter: { ...SPIRIT, ...power(91, { hp: 1, attack: 1.05 }), name: '원귀', speed: 2.4, evasion: 0.1, basic: shot(5.4, 0.55, 5.5, 'soulFire') },
  fiend: { ...BEAST, ...power(93, { hp: 1.15, attack: 1.15 }), name: '지옥견', speed: 3.8, basic: melee(1.05, 0.3), specials: [every(3, charge(5, 0.4, 11))] },
  reaper: { ...SPIRIT, ...power(95, { hp: 1.25, attack: 1.2 }), name: '저승사자', speed: 2.6, basic: shot(5.6, 0.6, 6, 'soulFire', { curse: CURSE }), specials: [every(3, blink(7))] },
  rakshasa: { ...BRUTE, ...power(97, { hp: 1.55, attack: 1.3 }), name: '나찰', speed: 2.9, basic: melee(1.4, 0.55), specials: [every(4, charge(4.5, 0.6, 9))] },
  guardian: { ...BRUTE, ...power(99, { hp: 1.9, attack: 1.25, defense: 1.5 }), name: '명부 수호령', speed: 2, radius: 0.45, knockback: 0, heavy: true },
  rakshasaKing: {
    ...BOSS, ...power(99, { ...MID, hp: 10 }), name: '나찰왕', speed: 3, radius: 0.55, attackCooldown: 1.6, basic: melee(1.6, 0.55),
    specials: [every(3, area(3.4, 1.1, 1.4)), every(4, charge(6, 0.7, 10))],
  },
  wraithLord: {
    ...BOSS, ...power(102, LORD), rank: 'boss', name: '원귀의 군주', speed: 2.7, radius: 0.5, attackCooldown: 1.5, basic: shot(6.5, 0.5, 6.5, 'soulFire', { count: 3, spread: 0.22 }),
    specials: [every(3, shot(7, 1.1, 4.5, 'soulFire', { count: 12, spread: Math.PI / 6, rate: 0.9, curse: CURSE })), every(4, blink(9)), every(5, area(4.2, 1.2, 1.5, { slow: SLOW }))], enrage: FURY,
  },
};

/** 준보스와 보스를 상대할 때의 위험도. 레벨 차이로 정한다 */
export function dangerOf(playerLevel: number, type: MonsterType): { label: string; deadly: boolean } {
  const over = MONSTERS[type].level - playerLevel;
  const label = over <= -80 ? '낮음' : over <= -20 ? '보통' : over <= 40 ? '높음' : '매우 높음';
  return { label, deadly: over > -20 };
}

/** 스폰 지점이 주인공과 이보다 가까우면 재등장을 미룬다 */
export const RESPAWN_MIN_PLAYER_DISTANCE = 8;
/** 할 일이 없는 몬스터는 주인공이 이 거리(칸) 안에 있을 때만 움직인다 */
export const AWAKE_DISTANCE = 20;
export const MONSTER_RESPAWN_SEC = 14;

/** 레벨 차이가 이보다 크면 전투 효율이 달라진다 */
const GAP_OVER = 50;
const GAP_UNDER = 120;
/**
 * 레벨 차이에 따른 배율. 너무 강한 몬스터에게는 피해가 줄고 더 아프게 맞으며, 너무 약한 몬스터에게서는 경험치가 준다.
 * 사냥터에 들어가는 것은 막지 않는다.
 */
export function levelFactor(playerLevel: number, monsterLevel: number): { dealt: number; taken: number; exp: number } {
  const over = Math.max(0, monsterLevel - playerLevel - GAP_OVER);
  const under = Math.max(0, playerLevel - monsterLevel - GAP_UNDER);
  return { dealt: Math.max(0.3, 1 - over * 0.005), taken: Math.min(1.6, 1 + over * 0.004), exp: Math.max(0.1, 1 - under * 0.006) };
}
