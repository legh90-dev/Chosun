import { CLASSES, type PlayableClass } from '../../data/classes';

const PLAYABLE = Object.values(CLASSES).filter((c): c is PlayableClass => c.playable);

/**
 * 능력치 막대의 길이(0~1). 같은 레벨의 여러 직업이 맨몸으로 갖는 값의 평균과 같으면 절반이다.
 * 장비로 아무리 올라도 끝에 다가갈 뿐 넘치지 않아, 레벨이 달라도 무엇이 강한지 견줄 수 있다.
 */
export function statFill(key: 'attack' | 'defense' | 'maxHp' | 'maxMp', value: number, level: number): number {
  const usual = PLAYABLE.reduce((sum, c) => sum + c.stats(level)[key], 0) / PLAYABLE.length;
  return value > 0 ? value / (value + usual) : 0;
}
