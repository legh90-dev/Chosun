import type { NpcDef, TownDef } from './town';

const say = (label: string, text: string) => ({ do: 'talk', label, text }) as const;
const NPCS: readonly NpcDef[] = [
  { id: 'recorder', role: '훈련원 봉사', name: '봉사 최윤', pos: { x: 30.5, y: 15.5 }, labelLift: 20, greeting: '훈련원이네. 무과를 치르고 군사의 재주를 시험하는 곳이지. 이름부터 적게.',
    actions: [{ do: 'menu', tab: 'rank', label: '이름난 무사의 순위 보기' }, { do: 'request', id: 'trial' }, say('훈련원 이야기 듣기', '나라를 세우던 1392년에 훈련관이라는 이름으로 두었고, 세조 임금 때인 1466년에 훈련원이라 고쳤네. 활 쏘는 대청인 사청을 지어 무과를 보고 군사를 가르쳤지.')], planned: ['무과 시험'] },
  { id: 'drillmaster', role: '무공 습독관', name: '습독관 유천', pos: { x: 36.5, y: 19.5 }, greeting: '병서를 읽지 않은 칼은 힘만 센 법. 무엇을 익히려 하는가.',
    actions: [{ do: 'menu', tab: 'skill', label: '무공과 숙련도 보기' }, { do: 'shop', tab: 'book', label: '무공 비급 사기' }, say('숙련도를 올리는 법 묻기', '무공은 쓰는 만큼 는다네. 비급을 얻어 배우고, 사냥터에서 자꾸 써서 숙련도를 쌓게. 아끼는 무공일수록 손에 익혀야 하네.')], planned: ['직업별 수련 과제'] },
  { id: 'bowmaster', role: '궁술 교관', name: '교관 한시위', pos: { x: 43.5, y: 37.5 }, greeting: '줌손은 산을 밀고 깍짓손은 호랑이 꼬리를 당기듯. 자, 숨을 고르게.',
    actions: [{ do: 'menu', tab: 'skill', label: '궁수의 무공 살피기' }, say('활 쏘는 법 듣기', '활은 멀리 있는 것을 먼저 치는 무기일세. 다가오는 적에게서 물러나며 쏘고, 떼로 몰리면 여러 대를 한꺼번에 날리게.'), { do: 'request', id: 'arrows' }], planned: ['과녁 맞히기 수련'] },
  { id: 'swordmaster', role: '검술 사범', name: '사범 백운', pos: { x: 21.5, y: 31.5 }, greeting: '칼끝이 아니라 발끝을 보아라. 걸음이 곧 검이다.',
    actions: [{ do: 'menu', tab: 'skill', label: '검객의 무공 살피기' }, say('검 쓰는 법 듣기', '검은 한 걸음 안에서 끝나네. 적의 품으로 파고들어 베고, 맞을 것 같으면 막기를 아끼지 말게.')], planned: ['허수아비 수련'] },
  { id: 'cadet', role: '무과 준비생', name: '초시생 장도리', pos: { x: 30.5, y: 27.5 }, greeting: '헉헉… 오늘만 벌써 백 번째입니다. 같이 하시겠습니까?',
    actions: [say('무과 이야기 듣기', '무과는 활쏘기가 으뜸이라 서서도 쏘고 말을 달리면서도 쏩니다. 병서도 외워야 하니 밤에도 쉴 틈이 없지요.')], planned: ['함께 수련하기'] },
  { id: 'armsmith', role: '군기 대장장이', name: '대장장이 벼리', pos: { x: 14.5, y: 23.5 }, labelLift: 34, greeting: '군사들 칼이 다 내 손을 거치오. 무뎌진 날이 있거든 내놓으시오.',
    actions: [{ do: 'menu', tab: 'forge', label: '장비 강화하기' }, { do: 'menu', tab: 'character', label: '내 장비 살피기' }, { do: 'shop', tab: 'equipment', label: '무기와 방어구 사기' }, { do: 'shop', tab: 'sell', label: '안 쓰는 장비 팔기' }], planned: ['장비 수리'] },
];

/**
 * 도성 동쪽의 훈련원. 북쪽에 사청이 있고 너른 마당 동쪽이 활터, 서쪽이 검을 익히는 곳이다.
 * 근거와 지어낸 부분은 docs/HANYANG_EXPANSION.md에 적었다.
 */
export const HUNRYEON: TownDef = {
  id: 'hunryeon', name: '한양 훈련원', size: 56,
  description: '무과를 앞둔 이들이 모이는 너른 마당. 새벽부터 시위 소리와 기합이 그치지 않는다.',
  terrain: {
    seed: 1466, entrance: { x: 7.5, y: 32.5 }, exit: { x: 7.5, y: 28.5 }, backTrees: true,
    lanes: [
      { axis: 'x', at: 28, amp: 0, period: 9, half: 2.2, from: 1, to: 20 }, { axis: 'y', at: 10, amp: 0.4, period: 6, half: 1, from: 28, to: 48 }, { axis: 'x', at: 47, amp: 0.4, period: 6, half: 1, from: 9, to: 40 }, { axis: 'y', at: 30, amp: 0.3, period: 5, half: 1, from: 40, to: 48 },
    ],
    streams: [],
    yards: [[18, 14, 50, 41], [10, 23, 19, 28], [22, 13, 38, 16]],
    paved: [[27, 14, 34, 17]],
    ridges: [],
    buildings: [
      { type: 'sacheong', tx: 30, ty: 11 }, { type: 'giwa', tx: 22, ty: 10 }, { type: 'giwa', tx: 38, ty: 10 }, { type: 'dajang', tx: 14, ty: 20 },
      ...[4, 7, 10, 13, 16, 19, 22, 25, 28, 31, 34, 37, 40, 43, 46, 49, 52].map((tx) => ({ type: 'damx' as const, tx, ty: 7 })),
      ...[9, 12, 15, 18, 21, 24, 27, 30, 33, 36, 39, 42].map((ty) => ({ type: 'damy' as const, tx: 52, ty })),
      { type: 'choga', tx: 6, ty: 36 }, { type: 'choga', tx: 15, ty: 36 }, { type: 'choga', tx: 14, ty: 43 }, { type: 'choga', tx: 21, ty: 44 }, { type: 'choga', tx: 36, ty: 45 }, { type: 'choga', tx: 6, ty: 45 }, { type: 'choga', tx: 24, ty: 51 }, { type: 'choga', tx: 6, ty: 20 }, { type: 'giwa', tx: 45, ty: 47 },
    ],
    landmarks: [
      ['gwanyeok', 41, 14], ['gwanyeok', 44, 14], ['gwanyeok', 47, 14], ['gungi', 39, 14], ['gungi', 49, 14], ['gungi', 26, 15], ['gungi', 34, 15],
      ['heosu', 20, 21], ['heosu', 23, 21], ['heosu', 26, 21], ['mokin', 20, 25], ['mokin', 23, 25], ['mokin', 26, 25], ['heosu', 24, 34], ['heosu', 27, 35], ['mokin', 21, 36],
      ['rack', 27, 18], ['rack', 33, 18], ['rack', 40, 38], ['rack', 47, 38], ['rack', 19, 33], ['hay', 49, 34], ['hay', 38, 14], ['hay', 50, 17], ['horse', 34, 37], ['horse', 36, 39],
      ['lamp', 6, 26], ['lamp', 12, 30], ['lamp', 18, 26], ['lamp', 18, 31], ['lamp', 37, 32], ['lamp', 38, 24], ['lamp', 27, 40], ['lamp', 33, 40],
      ['well', 17, 40], ['jars', 8, 38], ['jars', 17, 38], ['crate', 17, 23], ['sacks', 11, 23], ['oak', 20, 17], ['cart', 11, 26], ['oak', 49, 44], ['spiritTree', 40, 44],
    ],
    props: { pine: 60, oak: 40, rock: 8 }, density: [0.01, 0.03],
    edge: { pine: 70, oak: 30 }, decor: { tuft: 60, flower: 12, bush: 14 }, decorRate: 0.28,
  },
  look: { tint: 0xffffff, ambient: 'leaves', sound: 'birds', map: ['#8b9c58', '#dcc79c', '#5a93a8', '#4f7a40'] },
  npcs: NPCS,
  walkers: [
    { look: 'soldier', path: [{ x: 24.5, y: 29.5 }, { x: 35.5, y: 29.5 }, { x: 35.5, y: 34.5 }, { x: 28.5, y: 37.5 }], pace: 1.6, from: 0 },
    { look: 'soldier', path: [{ x: 25.5, y: 29.5 }, { x: 35.5, y: 29.5 }, { x: 35.5, y: 34.5 }, { x: 28.5, y: 37.5 }], pace: 1.6, from: 0.08 },
    { look: 'soldier', path: [{ x: 5.5, y: 28.5 }, { x: 19.5, y: 28.5 }], pace: 1.1, from: 0.5 },
    { look: 'carrier', path: [{ x: 10.5, y: 45.5 }, { x: 10.5, y: 30.5 }], pace: 1.3, from: 0.3 },
    { look: 'scholar', path: [{ x: 23.5, y: 17.5 }, { x: 36.5, y: 17.5 }], pace: 1, from: 0.4 },
  ],
  gates: [{ pos: { x: 3.5, y: 28.5 }, to: 'jongno', arrive: { x: 7.5, y: 28.5 } }],
  places: [
    { name: '사청', pos: { x: 30.5, y: 11 }, major: true }, { name: '활터', pos: { x: 44.5, y: 26 }, major: true }, { name: '검술 마당', pos: { x: 23.5, y: 24 }, major: true }, { name: '군기 대장간', pos: { x: 14.5, y: 19 }, major: true }, { name: '훈련원 마당', pos: { x: 31, y: 34 } },
  ],
  view: { x: -1840, y: 200, width: 3800, height: 1980 }, mapArt: 'town-map-hunryeon', mapZoom: 1.1, pages: ['townsfolk', 'hanyang', 'hanyangfolk', 'gwana'],
};
