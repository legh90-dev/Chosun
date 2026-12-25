import type { Vec2 } from '../systems/math';

export type ActorAnim = 'idle' | 'walk' | 'windup' | 'strike' | 'shoot' | 'skill' | 'hit' | 'death';

/** 주인공과 몬스터가 화면에 그려지기 위해 공통으로 제공하는 상태 */
export interface Actor {
  pos: Vec2;
  /** 바라보는 지면 방향(단위 벡터) */
  facing: Vec2;
  hp: number;
  maxHp: number;
  anim: ActorAnim;
  /** 같은 애니메이션을 처음부터 다시 재생해야 할 때 증가 */
  animSerial: number;
  /** 피격 횟수. View가 변화를 감지해 번쩍임을 재생한다 */
  hitSerial: number;
  /** 숨어서 다가오는 중이면 흐리게 그린다 */
  hidden?: boolean;
}
