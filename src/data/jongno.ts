import type { NpcDef, TownDef } from './town';

const say = (label: string, text: string) => ({ do: 'talk', label, text }) as const;
const NPCS: readonly NpcDef[] = [
  { id: 'clerk', role: '종루 게시판', name: '방 붙이는 서리', pos: { x: 23.5, y: 18.5 }, greeting: '도성의 방은 예나 지금이나 종루에 붙이지. 읽을 이는 읽고, 쓸 이는 쓰시게.',
    actions: [{ do: 'menu', tab: 'board', label: '공지와 자유게시판 보기' }, { do: 'news' }, say('종루에 방을 거는 까닭 듣기', '세종 임금 때 나라에서 금하는 일을 백성이 몰라 죄를 짓는다 하여, 금령을 적은 판을 광화문 밖과 종루에 걸게 했다네. 사람이 가장 많이 지나는 곳이니까.')], planned: [] },
  { id: 'herald', role: '무사 순위', name: '이름 새기는 석공', pos: { x: 23.5, y: 31.5 }, greeting: '이름난 무사는 내가 이 돌에 새기네. 자네 이름도 있는지 찾아보게.',
    actions: [{ do: 'menu', tab: 'rank', label: '전체와 직업별 순위 보기' }], planned: [] },
  { id: 'bellman', role: '종지기', name: '종루지기 갑석', pos: { x: 16.5, y: 29.5 }, greeting: '밤에 스물여덟 번, 새벽에 서른세 번. 이 종소리에 도성의 문이 닫히고 열린다네.',
    actions: [
      say('종소리의 뜻 듣기', '밤에 스물여덟 번 치는 종이 인정이라, 성문을 닫고 사람의 통행을 막네. 새벽에 서른세 번 치는 종은 파루라, 그제야 문이 열리지. 큰불이 나도 이 종을 쳐서 알린다네.'),
      say('종루 이야기 듣기', '세종 임금 때 고쳐 지은 종루는 두 층이었네. 위에는 종을 달고 아래로는 사람과 말이 지나다녔지. 명나라 사신이 높고 크다며 놀라워했다더군.'),
    ], planned: [] },
  { id: 'teller', role: '이야기꾼', name: '입담꾼 구담', pos: { x: 12.5, y: 29.5 }, greeting: '자, 가까이들 오시오. 오늘은 종루 앞에 자리를 폈소이다.',
    actions: [
      say('옛이야기 한 자락 듣기', '깊은 산 폐사에 길 잃은 무사가 들었는데, 등잔불 너머 그림자가 하나가 아니라 둘이더라… 자, 이 다음 대목은 다음 장날에!'),
      say('요즘 도성 소문 듣기', '밤마다 북쪽 산에서 종소리에 답하는 울음이 들린다오. 도성 아래 묻힌 문이 다시 열리려 한다는 소문도 있고.'),
    ], planned: ['지역 의뢰 소문'] },
  { id: 'groom', role: '역참 마부', name: '마부 천리', pos: { x: 21.5, y: 40.5 }, greeting: '광통교만 건너면 어디든 한달음입니다. 어디로 모실까요?',
    actions: [{ do: 'world' }, { do: 'go', to: 'cheongun', label: '청운마을로 가기' }, { do: 'return' }, { do: 'menu', tab: 'zone', label: '사냥터 고르기' }], planned: [] },
  { id: 'sundry', role: '잡화 점포', name: '행랑 주인 막례', pos: { x: 31.5, y: 22.5 }, greeting: '먼 길 가는 분께는 약부터 권하지요. 찬찬히 둘러보세요.',
    actions: [{ do: 'shop', tab: 'goods', label: '물약과 잡화 사기' }, { do: 'shop', tab: 'sell', label: '물건 팔기' }], planned: ['팔도 특산품'] },
  { id: 'armorer', role: '병장기 점포', name: '병장기 상인 강쇠', pos: { x: 39.5, y: 22.5 }, greeting: '도성에서 날이 서 있기로는 우리 집이 으뜸이오.',
    actions: [{ do: 'shop', tab: 'equipment', label: '무기와 방어구 사기' }, { do: 'shop', tab: 'sell', label: '안 쓰는 장비 팔기' }], planned: [] },
  { id: 'papers', role: '종이 점포', name: '종이 상인 문갑', pos: { x: 46.5, y: 22.5 }, greeting: '좋은 종이에 적힌 것은 백 년을 가지요. 귀한 비급도 몇 권 들어왔습니다.',
    actions: [{ do: 'shop', tab: 'book', label: '무공 비급 사기' }, { do: 'menu', tab: 'skill', label: '배운 무공 보기' }], planned: [] },
  { id: 'porter', role: '보따리상', name: '봇짐장수 억만', pos: { x: 36.5, y: 27.5 }, greeting: '팔도 장터를 돌다 이제 막 도성에 들었소. 짐을 푼 김에 보고 가시오.',
    actions: [{ do: 'menu', tab: 'pedlar', label: '새로 들어온 물건 보기' }], planned: ['주민끼리 거래'] },
  { id: 'broker', role: '시장 길잡이', name: '길잡이 막둥', pos: { x: 27.5, y: 27.5 }, greeting: '무얼 찾으시오? 말만 하시오, 그 집 앞까지 모셔다드리리다.',
    actions: [
      { do: 'guide', npc: 'sundry', label: '물약과 잡화' }, { do: 'guide', npc: 'armorer', label: '무기와 방어구' }, { do: 'guide', npc: 'papers', label: '무공 비급' }, { do: 'guide', npc: 'porter', label: '보따리상' },
    ], planned: [] },
];

/**
 * 한양의 첫 구역. 동서로 뻗은 종로와 남쪽으로 내려가는 큰길이 종루에서 만나고, 남쪽 길은 광통교로 개천을 건넌다.
 * 시대는 두 층 종루가 서 있던 때(1440~1592년) 안에서 고르며, 제안한 기준안은 docs/HANYANG_EXPANSION.md에 있다. 아직 확정하지 않았다. x는 동쪽, y는 남쪽이다. 자리와 모습의 근거는 docs/HANYANG_DESIGN.md에 적었다.
 */
export const JONGNO: TownDef = {
  id: 'jongno', name: '한양 종로', size: 56,
  description: '팔도의 길이 모이는 도성의 한복판. 종루 아래로 사람과 말이 오가고 행랑마다 물건이 쌓인다.',
  terrain: {
    seed: 1440, entrance: { x: 17.5, y: 52.5 }, exit: { x: 17.5, y: 12.5 }, backTrees: true, stoneBridge: true,
    lanes: [
      { axis: 'x', at: 24, amp: 0, period: 9, half: 2.8, from: 1, to: 54 }, { axis: 'y', at: 17, amp: 0, period: 9, half: 2.4, from: 24, to: 55 },
      { axis: 'x', at: 15, amp: 0.4, period: 7, half: 1, from: 14, to: 53 }, { axis: 'y', at: 36.5, amp: 0, period: 9, half: 1, from: 15, to: 24 }, { axis: 'y', at: 38.5, amp: 0, period: 9, half: 1, from: 24, to: 43 },
      { axis: 'x', at: 35, amp: 0.4, period: 6, half: 1, from: 17, to: 53 }, { axis: 'x', at: 42, amp: 0.3, period: 6, half: 0.9, from: 17, to: 53 }, { axis: 'y', at: 5, amp: 0.3, period: 5, half: 0.9, from: 24, to: 43 },
    ],
    streams: [{ at: 46, amp: 0.4, period: 9, half: 1.5, from: 0, to: 56, crossings: [{ from: 15, to: 19, kind: 'bridge' }] }],
    yards: [[10, 16, 25, 32], [20, 38, 25, 42], [2, 21, 53, 22], [26, 26, 53, 30]],
    ridges: [],
    buildings: [
      { type: 'bellTower', tx: 17, ty: 24 },
      // 종로 북쪽의 시전 행랑
      { type: 'hangShut', tx: 4, ty: 19 }, { type: 'hangGrain', tx: 7, ty: 19 },
      { type: 'hangFish', tx: 28, ty: 19 }, { type: 'hangGoods', tx: 31, ty: 19 }, { type: 'hangCloth', tx: 34, ty: 19 },
      { type: 'hangArms', tx: 39, ty: 19 }, { type: 'hangCloth', tx: 42, ty: 19 }, { type: 'hangPaper', tx: 45, ty: 19 }, { type: 'hangGrain', tx: 48, ty: 19 }, { type: 'hangShut', tx: 51, ty: 19 },
      // 종로 남쪽 행랑은 뒤가 보인다
      { type: 'hangBack', tx: 29, ty: 32 }, { type: 'hangBack', tx: 32, ty: 32 }, { type: 'hangBack', tx: 35, ty: 32 }, { type: 'hangBack', tx: 42, ty: 32 }, { type: 'hangBack', tx: 45, ty: 32 }, { type: 'hangBack', tx: 48, ty: 32 },
      // 남쪽 큰길 서편의 행랑
      { type: 'sideShut', tx: 12, ty: 35 }, { type: 'sideOpen', tx: 12, ty: 38 }, { type: 'sideOpen', tx: 12, ty: 41 },
      { type: 'booth', tx: 32, ty: 28 }, { type: 'booth', tx: 43, ty: 28 }, { type: 'booth', tx: 49, ty: 28 },
      { type: 'giwa', tx: 29, ty: 10 }, { type: 'giwa', tx: 41, ty: 10 }, { type: 'giwa', tx: 49, ty: 10 }, { type: 'giwa', tx: 31, ty: 39 }, { type: 'giwa', tx: 45, ty: 38 },
      { type: 'choga', tx: 26, ty: 4 }, { type: 'choga', tx: 45, ty: 5 }, { type: 'choga', tx: 6, ty: 6 }, { type: 'choga', tx: 6, ty: 12 }, { type: 'choga', tx: 12, ty: 9 }, { type: 'choga', tx: 21, ty: 9 }, { type: 'choga', tx: 35, ty: 7 }, { type: 'choga', tx: 25, ty: 39 }, { type: 'choga', tx: 51, ty: 39 },
      { type: 'choga', tx: 8, ty: 32 }, { type: 'choga', tx: 8, ty: 39 }, { type: 'choga', tx: 9, ty: 51 }, { type: 'choga', tx: 25, ty: 51 }, { type: 'choga', tx: 33, ty: 50 }, { type: 'choga', tx: 42, ty: 51 },
    ],
    landmarks: [
      ['board', 23, 17], ['stele', 22, 31], ['stele', 24, 30], ['well', 26, 34], ['oak', 10, 27],
      ['lamp', 14, 17], ['lamp', 20, 17], ['lamp', 11, 31], ['lamp', 26, 21], ['lamp', 38, 28], ['lamp', 14, 43], ['lamp', 21, 43], ['lamp', 14, 49], ['lamp', 21, 49],
      ['matGreens', 29, 28], ['matFish', 28, 22], ['matPots', 40, 28], ['matGreens', 46, 28], ['matPots', 34, 22], ['matGreens', 51, 28], ['matFish', 23, 28],
      ['sacks', 48, 22], ['sacks', 7, 22], ['sacks', 14, 39], ['jars', 27, 37], ['jars', 41, 14], ['jars', 9, 13], ['jars', 48, 41], ['crate', 42, 22], ['crate', 10, 21],
      ['cart', 24, 41], ['cart', 22, 34], ['hay', 23, 38], ['hay', 53, 26],
    ],
    props: { pine: 50, oak: 40, rock: 10 }, density: [0.008, 0.02],
    edge: { pine: 60, oak: 40 }, decor: { tuft: 60, flower: 14, bush: 12 }, decorRate: 0.24,
  },
  look: { tint: 0xffffff, ambient: 'leaves', sound: 'birds', map: ['#8f9a62', '#dcc9a2', '#5a93a8', '#4f7a40'] },
  npcs: NPCS,
  walkers: [
    { look: 'scholar', path: [{ x: 3.5, y: 23.5 }, { x: 12.5, y: 23.5 }, { x: 12.5, y: 25.5 }, { x: 3.5, y: 25.5 }], pace: 1.1, from: 0.2 },
    { look: 'carrier', path: [{ x: 26.5, y: 25.5 }, { x: 52.5, y: 25.5 }], pace: 1.5, from: 0.1 },
    { look: 'woman', path: [{ x: 51.5, y: 24.5 }, { x: 25.5, y: 24.5 }], pace: 1.2, from: 0.4 },
    { look: 'scholar', path: [{ x: 27.5, y: 23.5 }, { x: 49.5, y: 23.5 }], pace: 1, from: 0.7 },
    { look: 'woman', path: [{ x: 16.5, y: 31.5 }, { x: 16.5, y: 50.5 }], pace: 1.2, from: 0.3 },
    { look: 'carrier', path: [{ x: 18.5, y: 50.5 }, { x: 18.5, y: 29.5 }], pace: 1.4, from: 0.6 },
    { look: 'scholar', path: [{ x: 15.5, y: 18.5 }, { x: 21.5, y: 18.5 }], pace: 0.9, from: 0.5 },
    { look: 'woman', path: [{ x: 38.5, y: 41.5 }, { x: 38.5, y: 30.5 }], pace: 1.1, from: 0.2 },
  ],
  gates: [
    { pos: { x: 17.5, y: 52.5 }, to: 'sungnyemun', arrive: { x: 17.5, y: 48.5 } }, { pos: { x: 3.5, y: 24.5 }, to: 'yukjo', arrive: { x: 7.5, y: 24.5 } }, { pos: { x: 52.5, y: 24.5 }, to: 'hunryeon', arrive: { x: 48.5, y: 24.5 } },
  ],
  places: [
    { name: '종루', pos: { x: 17.5, y: 24.5 }, major: true }, { name: '육조거리 가는 길', pos: { x: 6, y: 26.5 } }, { name: '훈련원 가는 길', pos: { x: 50.5, y: 26 } }, { name: '종로', pos: { x: 11, y: 24.5 } }, { name: '시전 행랑', pos: { x: 48.5, y: 18.5 }, major: true }, { name: '광통교', pos: { x: 17.5, y: 46.5 }, major: true },
    { name: '개천', pos: { x: 32.5, y: 46.5 } }, { name: '숭례문 가는 길', pos: { x: 21, y: 50.5 } }, { name: '좌판 거리', pos: { x: 47, y: 28.5 } },
  ],
  view: { x: -1840, y: 190, width: 3800, height: 1980 }, mapArt: 'town-map-jongno', mapZoom: 1.1, pages: ['townsfolk', 'hanyang', 'hanyangfolk'],
};
