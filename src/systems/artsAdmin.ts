import type { Player } from '../characters/Player';
import { ARTS, ART_STAGES, artUsesAt } from '../data/mastery';
import { SKILLS, skillsOf, type SkillId } from '../data/skills';
import type { Raw } from './save';

/**
 * 관리자의 무공 시험. 시험 캐릭터로 지정한 캐릭터의 무공만 바꾼다. 지정할 때 무공 기록을 통째로 떠 두고, 끝내면 그대로 되돌린다.
 * 온라인에서는 서버만 이 함수를 부르고, 혼자 하는 시험판에서는 개발자 상점이 부른다.
 */
export const ART_ACTIONS = ['look', 'begin', 'end', 'learn', 'forget', 'stage'] as const;
export type ArtAction = (typeof ART_ACTIONS)[number];
/** stage는 1부터 */
export interface ArtAsk { action: ArtAction; skill?: SkillId; stage?: number }
/** from과 to는 숙련 단계. 0은 익히지 않은 것 */
export interface ArtLog { at: number; action: ArtAction; skill: SkillId | null; from: number; to: number }
/** idle은 시험 캐릭터가 아닐 때, same은 이미 그런 상태일 때, denied는 관리자가 아닐 때 */
export type ArtResult = 'ok' | 'denied' | 'invalid' | 'idle' | 'same';
/** testing은 시험을 시작한 때(ms). 시험 캐릭터가 아니면 null. log는 새것부터 */
export interface ArtAnswer { result: ArtResult; testing: number | null; log: ArtLog[] }

/** 무공에 딸린 기록. DB의 private.art_part와 같아야 한다 */
export const ART_KEYS = ['skills', 'slots', 'passiveSlots', 'arts'] as const;
/** 기록에서 무공만 떠 두었던 것으로 바꾼다. 다른 것은 그대로다 */
export function withArts(state: Raw, kept: Raw): Raw {
  const rest = { ...state };
  for (const k of ART_KEYS) delete rest[k];
  return { ...rest, ...kept };
}

const stageOf = ({ skills }: Player, id: SkillId): number => (skills.states[id].isLearned ? skills.artLevel(id) + 1 : 0);

/** 제대로 갖춘 요청이면 돌려주고 아니면 null. 자기 직업의 액티브 무공만 바꿀 수 있다 */
export function readArtAsk({ action, skill, stage }: { action?: unknown; skill?: unknown; stage?: unknown }, classId: Player['classId']): ArtAsk | null {
  if (!ART_ACTIONS.includes(action as ArtAction)) return null;
  if (action === 'look' || action === 'begin' || action === 'end') return { action };
  if (typeof skill !== 'string' || !skillsOf(classId).includes(skill as SkillId) || !ARTS[skill as SkillId]) return null;
  if (action !== 'stage') return { action: action as ArtAction, skill: skill as SkillId };
  return Number.isInteger(stage) && (stage as number) >= 1 && (stage as number) <= ART_STAGES ? { action, skill: skill as SkillId, stage: stage as number } : null;
}

/** 무공 하나를 익히거나, 처음으로 되돌리거나, 숙련 단계를 정한다. 앞의 숙련도(%)와 무형검의 수련은 forget에서만 바뀐다 */
export function changeArt(player: Player, { action, skill, stage }: ArtAsk): { result: ArtResult; from: number; to: number } {
  const id = skill!;
  const { skills } = player;
  const s = skills.states[id];
  const from = stageOf(player, id);
  const none = (result: ArtResult) => ({ result, from, to: from });
  if (action === 'learn') {
    if (!skills.learn(id)) return none('same');
  } else if (action === 'forget') {
    if (!s.isLearned) return none('same');
    skills.unequip(id);
    Object.assign(s, { isLearned: false, mastery: 0, uses: 0, hits: 0, drill: 0, art: 0, cooldownLeft: 0 });
  } else if (action === 'stage') {
    if (!s.isLearned) return none('invalid');
    const uses = artUsesAt(id, stage! - 1);
    if (s.art === uses) return none('same');
    s.art = uses;
  } else return none('invalid');
  return { result: 'ok', from, to: stageOf(player, id) };
}

/** 단계마다 모습이 다른 무공. 나머지는 아직 어느 단계에서도 모습이 같다 */
export const STAGED_LOOKS: readonly SkillId[] = ['muhyeong', 'flash', 'chainBlade', 'crescent'];
export const artsOfClass = (classId: Player['classId']): SkillId[] => skillsOf(classId).filter((id) => ARTS[id] && SKILLS[id].mode === 'active');
