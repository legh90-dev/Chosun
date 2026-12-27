/** 무형검 열 단계(입문, 초식, 숙련, 정교, 완성, 심화, 고수, 절정, 극의, 대성)마다의 모습 */
export interface OrbLook {
  /** 화면에서의 지름(px) */
  size: number;
  /** 도는 빠르기(라디안/초) */
  spin: number;
  /** 바깥 빛의 세기와 크기 */
  halo: number;
  haloSize: number;
  /** 안에서 도는 무늬. 처음에는 없고, 태극에서 삼태극으로, 그다음에는 둘이 겹친다 */
  pattern: 'none' | 'swirl' | 'trine' | 'both';
  /** 바깥 고리의 진하기와 크기. 0이면 없다 */
  edge: number;
  edgeSize: number;
  /** 엇갈려 도는 두 번째 고리 */
  twin: boolean;
  /** 둘레를 도는 작은 기운의 수 */
  motes: number;
  /** 둘레를 도는 팔괘 */
  runes: boolean;
  /** 뒤에 남는 잔상의 수와 모양 */
  ghosts: number;
  ghost: 'glow' | 'orbTrine' | 'swordOrb';
  /** 날아가며 물결을 퍼뜨리는 간격(ms). 0이면 없다 */
  wave: number;
  /** 날아가며 흩는 파편의 수 */
  spray: number;
  /** 쏠 때 발밑에 퍼지는 고리의 크기. 0이면 없다 */
  launch: number;
  /** 맞은 자리의 충격파, 빛줄기, 파편 */
  rings: number;
  rays: number;
  shards: number;
  /** 맞은 자리의 땅에 퍼지는 고리와 빛기둥의 크기. 0이면 없다 */
  quake: number;
  pillar: number;
  /** 맞을 때 화면이 흔들리는 세기 */
  shake: number;
  gold: boolean;
}
const FIRST: OrbLook = {
  size: 38, spin: 4, halo: 0.25, haloSize: 1.4, pattern: 'none', edge: 0, edgeSize: 1, twin: false, motes: 0, runes: false, ghosts: 1, ghost: 'glow', wave: 0, spray: 0, launch: 0,
  rings: 1, rays: 3, shards: 4, quake: 0, pillar: 0, shake: 0, gold: false,
};
/** 단계마다 앞 단계에서 달라지는 것만 적는다 */
const STEPS: readonly Partial<OrbLook>[] = [
  {},
  { size: 48, spin: 6, halo: 0.5, haloSize: 1.8, pattern: 'swirl', edge: 0.5, ghosts: 2, spray: 1, rays: 4, shards: 7 },
  { size: 58, spin: 9, halo: 0.55, pattern: 'trine', edge: 0.6, ghosts: 4, ghost: 'orbTrine', rays: 5, shards: 9, quake: 0.8 },
  { size: 66, spin: 10, halo: 0.7, haloSize: 2.1, edge: 1, edgeSize: 1.22, rings: 2, rays: 6, shards: 12, quake: 0.95 },
  { size: 76, spin: 11, halo: 0.75, twin: true, edgeSize: 1, ghosts: 5, rings: 2, rays: 7, shards: 14, quake: 1.1, shake: 0.0015 },
  { size: 94, spin: 11.5, halo: 1, haloSize: 2.8, launch: 1, rings: 3, rays: 8, shards: 17, quake: 1.25, pillar: 0.55, shake: 0.0022 },
  { size: 98, spin: 13, haloSize: 2.4, pattern: 'both', motes: 4, spray: 2, launch: 1.2, shards: 20, quake: 1.35, pillar: 0.65, shake: 0.0026 },
  { size: 116, spin: 13.5, haloSize: 2.6, wave: 80, launch: 1.4, rings: 4, rays: 9, shards: 23, quake: 1.55, pillar: 0.8, shake: 0.0032 },
  { size: 120, spin: 15, gold: true, ghosts: 8, ghost: 'swordOrb', wave: 70, launch: 1.6, rays: 10, shards: 26, quake: 1.7, pillar: 0.95, shake: 0.0036 },
  { size: 132, spin: 15.5, haloSize: 2.9, runes: true, motes: 6, ghost: 'orbTrine', wave: 55, spray: 3, launch: 2, rings: 5, rays: 12, shards: 32, quake: 2, pillar: 1.2, shake: 0.0045 },
];
export const ORB_LOOKS: readonly OrbLook[] = STEPS.reduce<OrbLook[]>((all, step) => [...all, { ...(all.at(-1) ?? FIRST), ...step }], []);
