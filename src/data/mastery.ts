import type { SkillId } from './skills';
import type { SoundId } from './sounds';

/**
 * 액티브 무공의 열 단계 숙련. 무공을 제대로 쓴 횟수로만 오른다.
 * 앞서 있던 숙련도(%)와 무형검의 수련은 따로 남아 전처럼 자라고, 여기서는 그 위에 더하는 것만 정한다.
 * 밸런스는 이 파일의 숫자만 고쳐 맞춘다. 저장하는 것은 횟수뿐이라 표를 고쳐도 기록은 바뀌지 않는다.
 */
export const ART_STAGES = 10;
/** 다음 단계까지 이 단계에서 채울 사용 횟수 */
export const ART_NEED: readonly number[] = [100, 200, 400, 800, 3200, 12_800, 51_200, 204_800, 819_200];
/** 무공마다 다르게 하고 싶을 때만 적는다. 길이는 ART_NEED와 같아야 한다 */
export const ART_NEED_OF: Partial<Record<SkillId, readonly number[]>> = {};

/** 1단계는 언제나 1이다. 아직 단계가 오르지 않은 무공의 위력은 전과 똑같다 */
const DAMAGE = [1, 1.02, 1.04, 1.06, 1.1, 1.13, 1.16, 1.2, 1.25, 1.3] as const;
const SUPPORT = [1, 1.01, 1.02, 1.03, 1.05, 1.065, 1.08, 1.1, 1.125, 1.15] as const;
const NONE = Array<number>(ART_STAGES).fill(1);
/** power는 무엇에 곱하는지. 닿는 거리, 범위, 대상과 타격의 수, 재사용 시간은 바꾸지 않는다 */
interface Art { power: 'damage' | 'absorb' | 'heal' | null; rate: readonly number[] }
/** 무형검은 곱하지 않는다. 앞서 있던 열 단계의 배율표를 함께 쓰며 둘 가운데 높은 단계 하나만 센다(SkillBook.masteryLevel) */
export const ARTS: Partial<Record<SkillId, Art>> = {
  flash: { power: 'damage', rate: DAMAGE }, chainBlade: { power: 'damage', rate: DAMAGE }, crescent: { power: 'damage', rate: DAMAGE }, muhyeong: { power: null, rate: NONE },
  heavyShot: { power: 'damage', rate: DAMAGE }, volley: { power: 'damage', rate: DAMAGE }, fullMoon: { power: 'damage', rate: DAMAGE },
  waterGuard: { power: 'absorb', rate: SUPPORT }, calmMind: { power: 'heal', rate: SUPPORT }, skyStep: { power: null, rate: NONE },
};

/**
 * 열 단계가 열린 무공. 검객부터 연다. 닫힌 무공은 써도 횟수가 쌓이지 않아 1단계(전과 같은 위력과 모습)에 머문다.
 * 궁수를 열 때는 여섯 무공을 더한다. 관리자의 무공 시험과 미리 보기는 닫힌 무공도 볼 수 있다.
 */
export const ART_OPEN = new Set<SkillId>(['flash', 'chainBlade', 'crescent', 'muhyeong']);

const needOf = (id: SkillId): readonly number[] => ART_NEED_OF[id] ?? ART_NEED;
/** 쓴 횟수가 이른 단계. index는 0부터, gained는 이 단계에서 채운 만큼, need는 다음 단계까지 채울 만큼(마지막이면 0) */
export function artStage(id: SkillId, uses: number): { index: number; gained: number; need: number } {
  const needs = needOf(id);
  let index = 0;
  let gained = uses;
  while (index < needs.length && gained >= needs[index]) gained -= needs[index++];
  return { index, gained, need: needs[index] ?? 0 };
}
/** 그 단계(0부터)에 이르는 데 드는 횟수의 합 */
export const artUsesAt = (id: SkillId, index: number): number => needOf(id).slice(0, index).reduce((a, b) => a + b, 0);

export type Rise = 'step' | 'evolve' | 'legend';
/** 단계가 오르는 순간의 등급. 5단계는 첫 진화, 9단계와 10단계는 전설의 경지, 나머지는 보통의 오름이다. stage는 1부터 */
export const riseOf = (stage: number): Rise => (stage >= 9 ? 'legend' : stage === 5 ? 'evolve' : 'step');
export const RISE_SOUND: Record<Rise, SoundId> = { step: 'common-artup', evolve: 'common-artevolve', legend: 'common-artlegend' };

const POWER = { damage: '피해', absorb: '흡수량', heal: '회복량' } as const;
/** 화면 위쪽에 띄울 말. 보통의 오름은 한 줄로만 알린다 */
export function riseText(name: string, id: SkillId, stage: number): { title: string; note: string } {
  const art = ARTS[id]!;
  const gain = art.power ? `${POWER[art.power]} +${Math.round((art.rate[stage - 1] - 1) * 1000) / 10}%` : '';
  const say = (text: string) => [text, gain].filter(Boolean).join(' · ');
  if (stage >= 10) return { title: `${name} 대성!`, note: say('10단계, 더 오를 곳이 없는 경지입니다') };
  if (stage === 9) return { title: `${name} 9단계, 금빛 경지`, note: say('무공의 기운이 금빛으로 바뀝니다') };
  if (stage === 5) return { title: `${name} 5단계, 첫 진화`, note: say('무공의 모습이 크게 달라집니다') };
  return { title: `${name} ${stage}단계에 올랐습니다!`, note: gain };
}
