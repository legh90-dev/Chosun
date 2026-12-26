/** 숙련도 단계(초급, 중급, 숙련, 고급, 달인, 대성)마다의 모습 */
export interface OrbLook {
  /** 화면에서의 지름(px) */
  size: number;
  /** 도는 빠르기(라디안/초) */
  spin: number;
  /** 바깥 빛의 세기와 크기 */
  halo: number;
  haloSize: number;
  /** 안에서 도는 무늬. 태극에서 삼태극으로, 그다음에는 둘이 겹친다 */
  pattern: 'swirl' | 'trine' | 'both';
  /** 바깥 고리의 진하기. 0이면 없다 */
  edge: number;
  /** 엇갈려 도는 두 번째 고리 */
  twin: boolean;
  /** 뒤에 남는 잔상의 수 */
  ghosts: number;
  /** 날아가며 물결을 퍼뜨리는 간격(ms). 0이면 없다 */
  wave: number;
  /** 맞은 자리의 충격파와 파편 */
  rings: number;
  shards: number;
  gold: boolean;
}
export const ORB_LOOKS: readonly OrbLook[] = [
  { size: 40, spin: 5, halo: 0.3, haloSize: 1.5, pattern: 'swirl', edge: 0, twin: false, ghosts: 1, wave: 0, rings: 1, shards: 5, gold: false },
  { size: 54, spin: 6.5, halo: 0.55, haloSize: 1.9, pattern: 'swirl', edge: 0.55, twin: false, ghosts: 2, wave: 0, rings: 1, shards: 8, gold: false },
  { size: 66, spin: 9.5, halo: 0.6, haloSize: 2, pattern: 'trine', edge: 0.8, twin: false, ghosts: 4, wave: 0, rings: 2, shards: 11, gold: false },
  { size: 80, spin: 11, halo: 0.8, haloSize: 2.3, pattern: 'trine', edge: 0.9, twin: true, ghosts: 5, wave: 0, rings: 2, shards: 14, gold: false },
  { size: 98, spin: 12.5, halo: 0.85, haloSize: 2.4, pattern: 'both', edge: 1, twin: true, ghosts: 6, wave: 90, rings: 3, shards: 18, gold: false },
  { size: 122, spin: 14.5, halo: 1, haloSize: 2.6, pattern: 'both', edge: 1, twin: true, ghosts: 7, wave: 65, rings: 4, shards: 24, gold: true },
];
