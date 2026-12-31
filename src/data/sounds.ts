import { MAX_ENHANCE } from './enhance';
import type { PlaceId } from './town';

/** 효과음 47종. 이름은 src/assets/audio/sfx의 파일 이름과 같다. 출처와 권리는 docs/AUDIO_CREDITS.md에 있다 */
export interface SoundDef {
  /** 파일의 수. 계속 나는 소리일수록 여럿을 돌려 쓴다 */
  variants: number;
  /** 소리 낼 자리가 모자랄 때 남기는 차례. 3: 보상과 보스, 2: 무공, 1: 평타와 처치, 0: 자잘한 것 */
  rank: 0 | 1 | 2 | 3;
  /** 같은 소리를 다시 낼 수 있을 때까지의 시간(초) */
  gap: number;
  /** 같은 소리가 한꺼번에 나는 최대 수 */
  most: number;
  /** 파일 앞에서 건너뛰는 시간(초). 이미 맞은 순간에 트는 소리는 타격이 늦지 않게 앞의 바람 소리를 줄인다 */
  skip: number;
  gain: number;
}
const def = (variants: number, rank: SoundDef['rank'], gap: number, most: number, skip = 0, gain = 1): SoundDef => ({ variants, rank, gap, most, skip, gain });

export const SOUNDS = {
  // 휘두름은 칼을 들 때, 적중은 닿을 때 따로 낸다. 휘두름의 앞을 얼마나 건너뛸지는 공격 속도에 맞춰 combatSounds.ts가 정한다
  'swordsman-swing': def(4, 1, 0.1, 2, 0, 0.9),
  'swordsman-slash': def(4, 1, 0.09, 3),
  'swordsman-chilswing': def(3, 1, 0.1, 2, 0, 0.9),
  'swordsman-chilhit': def(4, 1, 0.09, 3),
  'swordsman-heavy': def(3, 2, 0.45, 2, 0.07),
  'swordsman-crescent': def(2, 2, 0.4, 2),
  'swordsman-charge': def(1, 2, 0.5, 1),
  'swordsman-orb': def(2, 2, 0.4, 2),
  'swordsman-orbhit': def(2, 2, 0.12, 2),
  'archer-shoot': def(4, 1, 0.07, 3),
  'archer-hit': def(3, 1, 0.07, 3, 0.015),
  'archer-power': def(2, 2, 0.3, 2, 0.045),
  'archer-fullmoon': def(1, 2, 0.5, 1, 0.1),
  'archer-draw': def(2, 0, 4, 1),
  // 잇따라 오를 때 앞의 울림이 끝난 다음에만 다시 난다
  'common-levelup': def(1, 3, 1.9, 1),
  'common-artup': def(1, 2, 0.4, 1),
  'common-artevolve': def(1, 3, 1.5, 1),
  'common-artlegend': def(1, 3, 1.5, 1),
  'common-guard': def(1, 2, 0.5, 1, 0.1),
  'common-hurt': def(2, 1, 0.25, 2),
  'common-heal': def(1, 2, 0.5, 1),
  'common-travel': def(1, 2, 1, 1),
  'common-dash': def(1, 2, 0.3, 1, 0.04),
  'common-potion': def(1, 1, 0.4, 1, 0.04),
  'monster-hit': def(3, 0, 0.08, 3),
  'monster-die': def(3, 1, 0.1, 3),
  'monster-slam': def(1, 2, 0.2, 2, 0.02),
  'monster-roar': def(1, 2, 0.4, 1, 0.05),
  'monster-blink': def(1, 1, 0.2, 2, 0.08),
  'monster-boss': def(1, 3, 1, 1),
  'monster-summon': def(1, 3, 1, 1),
  'monster-bossdie': def(1, 3, 1, 1),
  'weapon-flame': def(1, 2, 0.25, 2),
  'weapon-spark': def(1, 1, 0.2, 2),
  'item-common': def(1, 0, 0.12, 2),
  'item-rare': def(1, 2, 0.25, 2),
  'item-epic': def(1, 3, 0.5, 1),
  'item-legend': def(1, 3, 0.8, 1),
  'forge-start': def(1, 2, 0.5, 1),
  'forge-win': def(1, 3, 0.5, 1),
  'forge-great': def(1, 3, 0.5, 1),
  'forge-fail': def(1, 2, 0.5, 1),
  'forge-break': def(1, 3, 0.5, 1),
  'ui-click': def(1, 0, 0.05, 2),
  'ui-open': def(1, 0, 0.1, 1),
  'ui-item': def(1, 0, 0.08, 2),
  'ui-buy': def(1, 1, 0.1, 2),
} satisfies Record<string, SoundDef>;
export type SoundId = keyof typeof SOUNDS;
export const SOUND_IDS = Object.keys(SOUNDS) as SoundId[];
/** 앞의 낱말. 무리마다 필요할 때 불러온다 */
export type SoundGroup = 'swordsman' | 'archer' | 'common' | 'monster' | 'weapon' | 'item' | 'forge' | 'ui';
export const groupOf = (id: SoundId): SoundGroup => id.slice(0, id.indexOf('-')) as SoundGroup;

/** 가장 큰 소리(rank 3)가 나는 동안 다른 효과음과 배경음악을 이만큼으로 줄인다 */
export const DUCK = { sfx: 0.55, bgm: 0.6, sec: 1.1 };
/** 한꺼번에 나는 효과음의 최대 수 */
export const MAX_VOICES = 20;
export const MAX_VOICES_LOW = 10;

/** 배경음악. 지금은 청운마을의 30초 견본뿐이다. 다른 곳은 곡이 만들어지면 더한다 */
export const BGM = { cheongun: { length: 30 } } satisfies Partial<Record<PlaceId, { length: number }>>;
export type BgmId = keyof typeof BGM;
export const bgmOf = (place: PlaceId): BgmId | null => (place in BGM ? (place as BgmId) : null);

/**
 * 강화의 결과를 알리는 소리. 끝(+7)에 이르면 대성공, 장비가 부서지면 파괴의 소리다.
 * forge-fail은 부서지지 않는 실패의 소리로, 지금 규칙에는 그런 실패가 없어 나지 않는다.
 */
export const forgeSound = (success: boolean, level: number, broken: boolean): SoundId => (success ? (level >= MAX_ENHANCE ? 'forge-great' : 'forge-win') : broken ? 'forge-break' : 'forge-fail');
