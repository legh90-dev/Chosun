/** 캐릭터가 이를 수 있는 가장 높은 레벨 */
export const MAX_LEVEL = 1000;

/**
 * v0.8.0까지의 레벨("옛 레벨") 하나가 지금의 몇 레벨인지.
 * 기본 능력치, 장비, 몬스터의 공식은 옛 레벨로 적혀 있고 표시하는 레벨만 바꾼다. 근거는 docs/level-1000.md에 있다.
 */
export const LEVEL_STEP = 10;
/** 옛 레벨의 시작을 지금의 레벨로 */
export const fromOldLevel = (old: number): number => (old - 1) * LEVEL_STEP + 1;
/** 지금 레벨을 옛 레벨로. 소수가 나올 수 있다 */
export const toOldLevel = (level: number): number => 1 + (level - 1) / LEVEL_STEP;

/** 몬스터가 주는 경험치의 바탕. 그 레벨의 일반 몬스터 한 마리에 해당한다 */
export const monsterExp = (level: number): number => 4 + 1.1 * Math.pow(level, 1.25);
/** 레벨마다 잡아야 하는 마릿수: 처음에는 few, 뒤로 갈수록 many까지 늘어난다 */
const KILLS = { few: 9, many: 1650, curve: 1.6 };
/** 이 레벨부터 필요 경험치에 곱하는 배율. 499까지는 1배다. 근거와 걸리는 시간은 docs/v0.16.0-sound-leveling.md에 있다 */
export const EXP_BANDS: readonly (readonly [from: number, times: number])[] = [[1, 1], [500, 2], [600, 3], [700, 5], [800, 8], [900, 12]];
export const expBand = (level: number): number => EXP_BANDS.reduce((times, [from, t]) => (level >= from ? t : times), 1);
/** 배율을 곱하기 전의 필요 경험치 */
export const baseExpToNext = (level: number): number => Math.round(monsterExp(level) * (KILLS.few + KILLS.many * Math.pow(level / 1000, KILLS.curve)));
/** 현재 레벨에서 다음 레벨까지 필요한 경험치. 언제나 정수이며, 가장 높은 레벨에서는 더 오르지 않으므로 0이다 */
export const expToNext = (level: number): number => (level >= MAX_LEVEL ? 0 : baseExpToNext(level) * expBand(level));
