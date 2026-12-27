import type { NpcDef, TownDef } from './town';

const say = (label: string, text: string) => ({ do: 'talk', label, text }) as const;
const NPCS: readonly NpcDef[] = [
  { id: 'palaceguard', role: '궁궐 수문장', name: '수문장 서도현', pos: { x: 28.5, y: 16.5 }, greeting: '멈추시오. 이 안은 임금께서 계신 경복궁이오. 부르심이 없으면 들 수 없소.',
    actions: [
      say('광화문 이야기 듣기', '경복궁의 남쪽 정문이오. 무지개문 셋을 내고 그 위에 두 층 문루를 올렸소. 광화라는 이름은 세종 임금 때인 1426년에 집현전에서 지어 올렸다 하오.'),
      say('궁에 들어가는 법 묻기', '벼슬아치는 조회 날에, 과거에 급제한 이는 부르심을 받고 드오. 그대도 이름을 떨치면 부르실 날이 오겠지.'),
    ], planned: ['왕명과 메인 이야기', '궁 안으로 들어가기'] },
  { id: 'registrar', role: '한성부 서리', name: '서리 이문식', pos: { x: 43.5, y: 37.5 }, labelLift: 20, greeting: '한성부요. 도성의 호적과 집, 길과 다툼을 다 여기서 맡소. 일손이 모자라 무사의 손도 빌리오.',
    actions: [{ do: 'request', id: 'missing' }, { do: 'request', id: 'record' }, { do: 'menu', tab: 'board', label: '붙은 방 읽기' }, say('한성부가 하는 일 듣기', '도성의 백성과 땅을 다스리는 관청이오. 이조 남쪽, 호조 북쪽에 자리 잡고 큰길을 서쪽에 두었소.')], planned: [] },
  { id: 'armyclerk', role: '병조 서리', name: '서리 강순필', pos: { x: 25.5, y: 37.5 }, greeting: '병조는 군사와 역참, 봉수를 맡소. 팔도에서 급한 장계가 밀려드니 말은 짧게 하시오.',
    actions: [{ do: 'request', id: 'patrol' }, { do: 'request', id: 'dispatch' }, { do: 'go', to: 'hunryeon', label: '훈련원으로 안내받기' }], planned: [] },
  { id: 'censor', role: '사헌부 관원', name: '감찰 민정직', pos: { x: 25.5, y: 27.5 }, greeting: '벼슬아치의 잘잘못을 살피는 곳이 사헌부요. 억울한 일이 있거든 숨기지 마시오.',
    actions: [say('육조거리 이야기 듣기', '광화문 앞 큰길 양쪽으로 의정부와 여섯 조, 우리 사헌부와 한성부가 늘어섰소. 나라의 큰일이 모두 이 길에서 오가오.')], planned: ['비리 조사 의뢰'] },
  { id: 'candidate', role: '과거 보러 온 선비', name: '선비 김도윤', pos: { x: 32.5, y: 46.5 }, greeting: '아, 실례했소. 광화문을 보느라 넋을 놓았구려.',
    actions: [say('올라온 길 이야기 듣기', '전라도에서 보름을 걸어 노들나루를 건넜소. 도성 문이 닫힌 뒤에 닿아 성 밖에서 하룻밤을 잤지요.'), { do: 'go', to: 'jongno', label: '종로 책방에 같이 가기' }], planned: [] },
];

const west = [18, 21, 24, 26, 29, 32, 34, 37, 40, 42, 45, 48];
/**
 * 광화문과 그 앞 큰길. 길 동쪽에 의정부, 이조, 한성부, 호조가, 서쪽에 예조, 사헌부, 병조, 형조가 있다.
 * 궁 안에는 들어갈 수 없고 관청은 한성부 마당만 열려 있다. 근거와 지어낸 부분은 docs/HANYANG_EXPANSION.md에 적었다.
 */
export const YUKJO: TownDef = {
  id: 'yukjo', name: '한양 육조거리', size: 56,
  description: '광화문 앞으로 곧게 뻗은 큰길. 양쪽 관청의 담 너머로 팔도의 공문이 쌓인다.',
  terrain: {
    seed: 1395, entrance: { x: 28.5, y: 52.5 }, exit: { x: 28.5, y: 15.5 }, backTrees: true,
    lanes: [{ axis: 'y', at: 28, amp: 0, period: 9, half: 4.4, from: 13, to: 55 }],
    streams: [],
    yards: [[2, 12, 53, 15], [23, 14, 33, 20], [33, 36, 50, 40], [10, 19, 20, 24], [10, 27, 20, 32], [10, 35, 20, 40], [10, 43, 20, 48], [36, 17, 50, 22], [36, 25, 50, 29], [36, 44, 50, 49]],
    paved: [[24, 12, 32, 54]],
    ridges: [],
    buildings: [
      { type: 'gwanghwamun', tx: 28, ty: 10 }, ...[1, 4, 7, 10, 13, 16, 19, 22, 34, 37, 40, 43, 46, 49, 52, 54].map((tx) => ({ type: 'gungdam' as const, tx, ty: 10 })),
      { type: 'jeongak', tx: 28, ty: 4 }, { type: 'jeongak', tx: 15, ty: 5 }, { type: 'jeongak', tx: 42, ty: 5 },
      // 서쪽 관청. 대문이 길을 본다
      ...west.map((ty) => ({ type: ([21, 29, 37, 45].includes(ty) ? 'gwanmun' : 'damy') as 'gwanmun' | 'damy', tx: 22, ty })),
      ...[17, 25, 33, 41, 49].flatMap((ty) => [8, 11, 14, 17, 20].map((tx) => ({ type: 'damx' as const, tx, ty }))),
      { type: 'cheong', tx: 14, ty: 21 }, { type: 'cheong', tx: 14, ty: 29 }, { type: 'cheong', tx: 14, ty: 37 }, { type: 'cheong', tx: 14, ty: 45 },
      // 동쪽 관청. 한성부만 길 쪽이 열려 있다
      ...[18, 21, 24, 27, 30, 33, 42, 45, 48].map((ty) => ({ type: 'damy' as const, tx: 34, ty })),
      ...[16, 23, 30, 42, 50].flatMap((ty) => [36, 39, 42, 45, 48, 51].map((tx) => ({ type: 'damx' as const, tx, ty }))),
      { type: 'cheong', tx: 43, ty: 19 }, { type: 'cheong', tx: 43, ty: 26 }, { type: 'cheong', tx: 43, ty: 33 }, { type: 'cheong', tx: 43, ty: 46 }, { type: 'giwa', tx: 49, ty: 33 },
    ],
    landmarks: [
      ['gungi', 23, 14], ['gungi', 33, 14], ['gungi', 21, 13], ['gungi', 35, 13], ['stele', 24, 18],
      ['lamp', 24, 22], ['lamp', 32, 22], ['lamp', 24, 32], ['lamp', 32, 32], ['lamp', 24, 41], ['lamp', 32, 41], ['lamp', 24, 49], ['lamp', 32, 49],
      ['board', 38, 36], ['oak', 38, 32], ['oak', 9, 29], ['oak', 9, 45], ['oak', 50, 19], ['pine', 50, 26], ['pine', 9, 21], ['pine', 9, 37], ['jars', 47, 36], ['pine', 37, 47], ['oak', 50, 46],
    ],
    props: { pine: 60, oak: 40 }, density: [0.005, 0.02],
    edge: { pine: 70, oak: 30 }, decor: { tuft: 60, flower: 10, bush: 14 }, decorRate: 0.24,
  },
  look: { tint: 0xffffff, ambient: 'leaves', sound: 'birds', map: ['#90995f', '#e0d2b2', '#5a93a8', '#4f7a40'] },
  npcs: NPCS,
  walkers: [
    { look: 'soldier', path: [{ x: 21.5, y: 15.5 }, { x: 36.5, y: 15.5 }], pace: 1, from: 0.1 },
    { look: 'soldier', path: [{ x: 26.5, y: 48.5 }, { x: 26.5, y: 19.5 }], pace: 1.1, from: 0.6 },
    { look: 'scholar', path: [{ x: 30.5, y: 20.5 }, { x: 30.5, y: 50.5 }], pace: 1.1, from: 0.3 },
    { look: 'scholar', path: [{ x: 29.5, y: 38.5 }, { x: 40.5, y: 38.5 }], pace: 1, from: 0.5 },
    { look: 'carrier', path: [{ x: 27.5, y: 50.5 }, { x: 27.5, y: 22.5 }], pace: 1.4, from: 0.8 },
    { look: 'woman', path: [{ x: 31.5, y: 50.5 }, { x: 31.5, y: 34.5 }], pace: 1.1, from: 0.2 },
  ],
  gates: [{ pos: { x: 28.5, y: 52.5 }, to: 'jongno', arrive: { x: 28.5, y: 48.5 } }],
  places: [
    { name: '광화문', pos: { x: 28.5, y: 10.5 }, major: true }, { name: '경복궁 (들어갈 수 없음)', pos: { x: 28.5, y: 5 }, major: true }, { name: '육조거리', pos: { x: 28.5, y: 31 }, major: true },
    { name: '의정부', pos: { x: 43.5, y: 19 } }, { name: '이조', pos: { x: 43.5, y: 26 } }, { name: '한성부', pos: { x: 43.5, y: 33 }, major: true }, { name: '호조', pos: { x: 43.5, y: 46 } },
    { name: '예조', pos: { x: 14.5, y: 21 } }, { name: '사헌부', pos: { x: 14.5, y: 29 } }, { name: '병조', pos: { x: 14.5, y: 37 } }, { name: '형조', pos: { x: 14.5, y: 45 } },
  ],
  view: { x: -1840, y: 200, width: 3800, height: 1980 }, mapArt: 'town-map-yukjo', mapZoom: 1.1, pages: ['townsfolk', 'hanyang', 'hanyangfolk', 'gwana'],
};
