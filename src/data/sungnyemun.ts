import type { NpcDef, TownDef } from './town';

const say = (label: string, text: string) => ({ do: 'talk', label, text }) as const;
const NPCS: readonly NpcDef[] = [
  { id: 'gatecaptain', role: '수문장', name: '수문장 정무겸', pos: { x: 24.5, y: 32.5 }, greeting: '여기가 도성의 정문이오. 병장기를 지녔거든 칼집에 넣고 드시오.',
    actions: [
      say('숭례문 이야기 듣기', '태조 임금 때인 1398년에 다 지었고, 땅을 돋우고 다시 세우는 공사를 세종 임금 때 했소. 1479년에도 크게 고쳤지. 돌로 쌓은 무지개문 위에 두 층 문루를 얹은 것이 도성의 문 가운데 가장 웅장하오.'),
      say('성문이 닫히는 때 묻기', '밤에 종루의 인정 종이 울리면 문을 닫고, 새벽에 파루 종이 울려야 여오. 임금의 명이 아니면 밤에는 아무도 드나들지 못하오.'),
      say('여기까지 온 길 묻기', '이 길로 곧장 올라가면 종루가 나오고, 남쪽으로 내려가면 청파역을 지나 한강 나루요. 서쪽 길은 청운마을로 이어지오.'),
    ], planned: ['성문 지키기 의뢰'] },
  { id: 'sentry', role: '문지기', name: '문지기 돌쇠', pos: { x: 31.5, y: 23.5 }, greeting: '어디로 가십니까? 도성 길이 처음이면 일러 드리지요.',
    actions: [{ do: 'go', to: 'jongno', label: '종로까지 바로 데려다 달라고 하기' }, { do: 'go', to: 'hangang', label: '한강 나루까지 바로 데려다 달라고 하기' }, say('성벽 이야기 듣기', '처음에는 돌 반 흙 반이던 것을 세종 임금 때인 1422년에 모두 돌로 고쳐 쌓았답니다. 팔도에서 삼십만이 넘는 사람이 올라와 서른여드레 만에 마쳤다지요.')], planned: [] },
  { id: 'coffer', role: '도성 창고지기', name: '곳간지기 만섭', pos: { x: 42.5, y: 18.5 }, labelLift: 44, greeting: '청운마을에 맡긴 것도 여기서 찾을 수 있소. 셈은 틀림이 없소이다.',
    actions: [{ do: 'menu', tab: 'storage', label: '공유 창고 열기' }], planned: ['창고 넓히기'] },
  { id: 'ricecake', role: '떡장수', name: '떡장수 옥분', pos: { x: 34.5, y: 34.5 }, greeting: '강 건너기 전에 요기하고 가세요. 약도 몇 가지 있답니다.',
    actions: [{ do: 'shop', tab: 'goods', label: '물약과 잡화 사기' }, { do: 'shop', tab: 'sell', label: '물건 팔기' }], planned: ['떡 심부름'] },
  { id: 'goodwife', role: '우물가 아낙', name: '물 긷는 분이', pos: { x: 14.5, y: 17.5 }, greeting: '물동이가 무거워 고개는 못 숙여요. 무슨 일이세요?',
    actions: [say('동네 이야기 듣기', '성문 안쪽이라 밤이면 문 닫는 소리까지 다 들려요. 아침이면 나무 지고 들어오는 사람, 채소 이고 들어오는 사람으로 골목이 꽉 차고요.'), say('요즘 걱정 듣기', '성 밖으로 나무하러 간 이웃이 돌아오지 않아요. 관청에 알렸다는데 아직 소식이 없네요.')], planned: ['생활 의뢰'] },
  { id: 'elder', role: '남지 노인', name: '연못가 한 노인', pos: { x: 19.5, y: 41.5 }, greeting: '연꽃 필 때가 이 못이 가장 고울 때지. 앉았다 가게.',
    actions: [say('남지 이야기 듣기', '숭례문 밖의 이 못을 남지라 하네. 관악산의 불기운이 도성에 들지 못하게 물로 막은 것이라고들 하지. 연꽃이 많아 연지라고도 부른다네.'), say('청운마을 가는 길 묻기', '저 서쪽 길을 따라 산자락으로 들면 청운마을일세. 먼 길 떠나는 무사들이 그리로 많이 가더구먼.')], planned: [] },
];

/**
 * 숭례문 안팎. 성벽이 동서로 지나고 가운데 무지개문으로만 드나든다. 북쪽이 도성 안, 남쪽이 성 밖이다.
 * 근거와 지어낸 부분은 docs/HANYANG_EXPANSION.md에 적었다.
 */
export const SUNGNYEMUN: TownDef = {
  id: 'sungnyemun', name: '한양 숭례문', size: 56,
  description: '도성의 남쪽 정문. 새벽 종이 울리면 나무꾼과 장사치, 먼 고을의 선비가 무지개문으로 밀려든다.',
  terrain: {
    seed: 1398, entrance: { x: 28.5, y: 52.5 }, exit: { x: 28.5, y: 3.5 }, backTrees: true,
    lanes: [
      { axis: 'y', at: 28, amp: 0, period: 9, half: 2.4, from: 1, to: 55 },
      { axis: 'x', at: 13, amp: 0.4, period: 6, half: 1, from: 3, to: 28 }, { axis: 'y', at: 10, amp: 0.3, period: 5, half: 1, from: 4, to: 22 }, { axis: 'x', at: 20, amp: 0.3, period: 6, half: 1, from: 8, to: 28 }, { axis: 'x', at: 6, amp: 0.4, period: 6, half: 0.9, from: 9, to: 28 },
      { axis: 'x', at: 19, amp: 0, period: 9, half: 1.4, from: 28, to: 51 }, { axis: 'x', at: 9, amp: 0.3, period: 6, half: 1, from: 28, to: 51 },
      { axis: 'x', at: 36, amp: 0.4, period: 7, half: 1.4, from: 1, to: 29 }, { axis: 'x', at: 37, amp: 0.4, period: 7, half: 1.2, from: 28, to: 51 }, { axis: 'y', at: 42, amp: 0.4, period: 6, half: 1, from: 37, to: 50 },
    ],
    streams: [{ at: 45, amp: 0.7, period: 3, half: 2.9, from: 5, to: 18, crossings: [] }],
    yards: [[21, 19, 35, 24], [20, 30, 36, 37], [38, 17, 47, 20]],
    paved: [[25, 1, 31, 30]],
    ridges: [],
    buildings: [
      { type: 'sungnyemun', tx: 28, ty: 27 },
      ...[1, 4, 7, 10, 13, 16, 19, 22, 34, 37, 40, 43, 46, 49, 52, 54].map((tx) => ({ type: 'seong' as const, tx, ty: 27 })),
      { type: 'gotgan', tx: 42, ty: 15 },
      { type: 'giwa', tx: 34, ty: 14 }, { type: 'giwa', tx: 35, ty: 5 }, { type: 'giwa', tx: 45, ty: 5 }, { type: 'giwa', tx: 49, ty: 14 }, { type: 'giwa', tx: 22, ty: 9 },
      { type: 'choga', tx: 5, ty: 9 }, { type: 'choga', tx: 14, ty: 9 }, { type: 'choga', tx: 5, ty: 17 }, { type: 'choga', tx: 18, ty: 16 }, { type: 'choga', tx: 16, ty: 3 }, { type: 'choga', tx: 6, ty: 3 }, { type: 'choga', tx: 23, ty: 16 },
      { type: 'choga', tx: 38, ty: 33 }, { type: 'choga', tx: 45, ty: 33 }, { type: 'choga', tx: 46, ty: 42 }, { type: 'choga', tx: 38, ty: 45 }, { type: 'choga', tx: 47, ty: 48 }, { type: 'choga', tx: 6, ty: 32 }, { type: 'choga', tx: 13, ty: 32 },
      { type: 'booth', tx: 33, ty: 40 },
    ],
    landmarks: [
      ['well', 12, 16], ['oak', 9, 40], ['oak', 20, 47], ['spiritTree', 17, 39],
      ['lotus', 8, 44], ['lotus', 12, 46], ['lotus', 15, 44], ['lotus', 10, 45], ['lotus', 13, 43],
      ['lamp', 25, 5], ['lamp', 31, 5], ['lamp', 25, 12], ['lamp', 31, 12], ['lamp', 22, 30], ['lamp', 34, 30], ['lamp', 25, 41], ['lamp', 31, 43], ['lamp', 25, 49], ['lamp', 31, 49],
      ['matGreens', 21, 32], ['matPots', 21, 35], ['matGreens', 35, 32], ['matFish', 36, 36], ['sacks', 39, 18], ['sacks', 46, 18], ['crate', 38, 20], ['cart', 24, 39], ['cart', 32, 46], ['hay', 23, 44], ['hay', 47, 36],
      ['jars', 7, 11], ['jars', 16, 11], ['jars', 7, 19], ['jars', 20, 18], ['jars', 40, 35], ['jars', 48, 44], ['jars', 8, 5], ['jars', 25, 17],
    ],
    props: { pine: 60, oak: 40, rock: 14 }, density: [0.01, 0.035],
    edge: { pine: 70, oak: 30 }, decor: { tuft: 56, flower: 24, bush: 16 }, decorRate: 0.32,
  },
  look: { tint: 0xffffff, ambient: 'leaves', sound: 'birds', map: ['#8aa05c', '#dcc9a2', '#5a93a8', '#4f7a40'] },
  npcs: NPCS,
  walkers: [
    { look: 'soldier', path: [{ x: 21.5, y: 31.5 }, { x: 34.5, y: 31.5 }], pace: 1.1, from: 0.2 },
    { look: 'carrier', path: [{ x: 27.5, y: 50.5 }, { x: 27.5, y: 8.5 }], pace: 1.4, from: 0.15 },
    { look: 'scholar', path: [{ x: 29.5, y: 5.5 }, { x: 29.5, y: 47.5 }], pace: 1.1, from: 0.4 },
    { look: 'woman', path: [{ x: 26.5, y: 20.5 }, { x: 10.5, y: 20.5 }, { x: 10.5, y: 13.5 }], pace: 1.1, from: 0.6 },
    { look: 'woman', path: [{ x: 33.5, y: 37.5 }, { x: 48.5, y: 37.5 }], pace: 1.2, from: 0.3 },
    { look: 'carrier', path: [{ x: 5.5, y: 36.5 }, { x: 22.5, y: 36.5 }], pace: 1.3, from: 0.5 },
  ],
  gates: [
    { pos: { x: 28.5, y: 3.5 }, to: 'jongno', arrive: { x: 28.5, y: 7.5 } }, { pos: { x: 28.5, y: 52.5 }, to: 'hangang', arrive: { x: 28.5, y: 48.5 } }, { pos: { x: 3.5, y: 36.5 }, to: 'cheongun', arrive: { x: 7.5, y: 36.5 } },
  ],
  places: [
    { name: '숭례문', pos: { x: 28.5, y: 27.5 }, major: true }, { name: '도성', pos: { x: 11, y: 27.5 } }, { name: '도성', pos: { x: 45, y: 27.5 } }, { name: '남지', pos: { x: 11.5, y: 45.5 }, major: true }, { name: '도성 창고', pos: { x: 42.5, y: 14.5 }, major: true },
    { name: '우물 골목', pos: { x: 11, y: 14 } }, { name: '성문 앞', pos: { x: 28.5, y: 35 } },
  ],
  view: { x: -1840, y: 200, width: 3800, height: 1980 }, mapArt: 'town-map-sungnyemun', mapZoom: 1.1, pages: ['townsfolk', 'hanyang', 'hanyangfolk', 'dosung'],
};
