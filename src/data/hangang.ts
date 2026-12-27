import type { NpcDef, TownDef } from './town';

const say = (label: string, text: string) => ({ do: 'talk', label, text }) as const;
const NPCS: readonly NpcDef[] = [
  { id: 'postmaster', role: '역참 관리', name: '역리 박달수', pos: { x: 21.5, y: 16.5 }, labelLift: 30, greeting: '청파역이오. 말은 넉넉히 먹여 두었으니 갈 곳만 이르시오.',
    actions: [{ do: 'routes', by: 'horse', label: '말을 타고 떠날 고장 고르기' }, { do: 'world' }, { do: 'return' }, say('청파역 이야기 듣기', '도성에 딸린 역은 이곳 청파역과 흥인지문 밖 노원역 둘이오. 다른 역과 달리 병조가 곧바로 맡아 다스리지. 나랏일로 떠나는 이는 마패를 보이고 말을 받아 가오.')], planned: ['공문 나르기'] },
  { id: 'ferryman', role: '뱃사공', name: '사공 노들', pos: { x: 28.5, y: 41.5 }, greeting: '물결이 잔잔하니 건너기 좋은 날이오. 어디까지 가시오?',
    actions: [{ do: 'routes', by: 'boat', label: '배로 강을 건너 떠날 고장 고르기' }, say('나룻배 이야기 듣기', '강을 건네는 배는 바닥이 넓적하오. 그래야 얕은 물가에도 바싹 대고 소나 말도 실을 수 있거든. 우리네 사공을 진부라고도 부르지요.')], planned: ['제주와 바다 건너 뱃길'] },
  { id: 'ferrymaster', role: '나루 도승', name: '도승 윤제민', pos: { x: 22.5, y: 32.5 }, greeting: '나루를 건너려거든 행색과 짐을 보이시오. 물이 불면 배를 묶소.',
    actions: [say('도승이 하는 일 듣기', '나루마다 도승을 두어 드나드는 사람을 살피고 배를 맡게 하였소. 태종 임금 때인 1415년에 별감을 고쳐 부른 이름이라오. 품계는 종구품이나 강을 여닫는 자리지.'), say('노들나루 이야기 듣기', '이 나루를 노들나루라 하고 글로는 노량진이라 적소. 충청도와 전라도로 가는 이가 모두 여기서 강을 건너오.')], planned: ['짐 살피기 의뢰'] },
  { id: 'angler', role: '강가 어부', name: '어부 조 서방', pos: { x: 13.5, y: 36.5 }, greeting: '쉿, 큰놈이 물었다 놓았소.',
    actions: [say('강 이야기 듣기', '비가 많이 오면 이 모래밭이 다 잠기오. 그래서 집은 저 위 둔덕에 짓지. 물이 맑은 날에는 잉어 등짝이 다 보인다오.'), say('밤 강의 소문 듣기', '안개 낀 밤에 노 젓는 소리가 나서 내다보면 배만 있고 사람이 없다더군. 믿거나 말거나요.')], planned: ['낚시'] },
  { id: 'hostess', role: '나루 주막', name: '주모 연실', pos: { x: 37.5, y: 31.5 }, greeting: '배 기다리는 동안 국밥 한 그릇 들고 가요. 다리도 좀 펴고.',
    actions: [{ do: 'rest' }, { do: 'shop', tab: 'goods', label: '물약과 잡화 사기' }, say('강 건너 소식 듣기', '충청도 산성에 산적이 들었다고 짐꾼들이 돌아서 온대요. 영남 바닷가에는 낯선 배가 자꾸 보인다고 하고.')], planned: [] },
];

/**
 * 청파역과 한강의 나루. 실제로는 떨어진 역과 나루를 한 지도에 붙였다.
 * 북쪽 길은 숭례문으로 가고 남쪽은 강이다. 근거와 지어낸 부분은 docs/HANYANG_EXPANSION.md에 적었다.
 */
export const HANGANG: TownDef = {
  id: 'hangang', name: '한강 나루', size: 56,
  description: '숭례문에서 청파역을 지나 내려온 길이 강을 만나는 곳. 북으로는 말이, 남으로는 배가 떠난다.',
  terrain: {
    seed: 1415, entrance: { x: 28.5, y: 3.5 }, exit: { x: 28.5, y: 36.5 }, backTrees: true,
    lanes: [
      { axis: 'y', at: 28, amp: 0, period: 9, half: 2.2, from: 1, to: 39 },
      { axis: 'x', at: 18, amp: 0.3, period: 6, half: 1.4, from: 11, to: 28 }, { axis: 'x', at: 25, amp: 0.4, period: 7, half: 1.1, from: 28, to: 51 }, { axis: 'y', at: 45, amp: 0.4, period: 6, half: 1, from: 12, to: 33 }, { axis: 'x', at: 12, amp: 0.4, period: 6, half: 1, from: 28, to: 47 },
      { axis: 'x', at: 26, amp: 0.4, period: 6, half: 1, from: 7, to: 28 },
    ],
    streams: [
      { at: 40, amp: 0, period: 9, half: 2.4, from: -1, to: 57, crossings: [{ from: 27, to: 29, kind: 'bridge' }] },
      { at: 50, amp: 0, period: 9, half: 7.9, from: -1, to: 57, crossings: [] },
    ],
    yards: [[12, 16, 27, 20], [5, 34, 50, 37], [18, 31, 42, 34]],
    ridges: [],
    buildings: [
      { type: 'yeokgwan', tx: 21, ty: 13 }, { type: 'giwa', tx: 20, ty: 29 },
      { type: 'choga', tx: 37, ty: 28 }, { type: 'choga', tx: 43, ty: 28 }, { type: 'booth', tx: 34, ty: 32 },
      { type: 'choga', tx: 34, ty: 8 }, { type: 'choga', tx: 41, ty: 8 }, { type: 'choga', tx: 49, ty: 9 }, { type: 'choga', tx: 50, ty: 17 }, { type: 'choga', tx: 40, ty: 17 }, { type: 'choga', tx: 34, ty: 20 }, { type: 'choga', tx: 50, ty: 29 }, { type: 'choga', tx: 6, ty: 22 }, { type: 'choga', tx: 13, ty: 29 }, { type: 'choga', tx: 12, ty: 7 },
      { type: 'naruboat', tx: 33, ty: 41 }, { type: 'naruboat', tx: 22, ty: 41 }, { type: 'naruboat', tx: 46, ty: 40 }, { type: 'dotbae', tx: 13, ty: 44 }, { type: 'dotbae', tx: 40, ty: 46 }, { type: 'dotbae', tx: 25, ty: 50 },
    ],
    landmarks: [
      ['horse', 13, 16], ['horse', 15, 17], ['horse', 13, 19], ['hay', 17, 13], ['hay', 16, 11], ['cart', 25, 17], ['rack', 25, 13],
      ['lamp', 25, 5], ['lamp', 31, 5], ['lamp', 25, 11], ['lamp', 31, 15], ['lamp', 25, 23], ['lamp', 31, 23], ['lamp', 25, 33], ['lamp', 31, 33], ['lamp', 26, 37], ['lamp', 30, 37],
      ['sacks', 34, 35], ['sacks', 36, 36], ['crate', 32, 35], ['crate', 24, 36], ['sacks', 19, 36], ['cart', 44, 35], ['jars', 35, 30], ['jars', 45, 30], ['jars', 36, 10], ['jars', 43, 10], ['jars', 15, 31], ['jars', 52, 19], ['matFish', 17, 33], ['matFish', 8, 35], ['jangseung', 24, 7], ['jangseung', 32, 7],
      ['oak', 46, 32], ['spiritTree', 10, 32],
    ],
    props: { pine: 56, oak: 44, rock: 18 }, density: [0.012, 0.04],
    edge: { pine: 66, oak: 34 }, decor: { tuft: 60, flower: 20, bush: 16, reed: 10 }, decorRate: 0.36,
  },
  look: { tint: 0xffffff, ambient: 'leaves', sound: 'sea', map: ['#8fa565', '#dfcfa8', '#4b8fb0', '#4f7a40'] },
  npcs: NPCS,
  walkers: [
    { look: 'carrier', path: [{ x: 27.5, y: 6.5 }, { x: 27.5, y: 35.5 }, { x: 35.5, y: 34.5 }], pace: 1.4, from: 0.2 },
    { look: 'scholar', path: [{ x: 29.5, y: 34.5 }, { x: 29.5, y: 8.5 }], pace: 1.1, from: 0.5 },
    { look: 'woman', path: [{ x: 32.5, y: 25.5 }, { x: 44.5, y: 25.5 }], pace: 1.1, from: 0.3 },
    { look: 'soldier', path: [{ x: 14.5, y: 35.5 }, { x: 31.5, y: 35.5 }], pace: 1, from: 0.6 },
    { look: 'carrier', path: [{ x: 9.5, y: 26.5 }, { x: 26.5, y: 26.5 }], pace: 1.3, from: 0.1 },
  ],
  gates: [{ pos: { x: 28.5, y: 3.5 }, to: 'sungnyemun', arrive: { x: 28.5, y: 7.5 } }],
  places: [
    { name: '청파역', pos: { x: 21.5, y: 12.5 }, major: true }, { name: '노들나루', pos: { x: 28.5, y: 38.5 }, major: true }, { name: '한강', pos: { x: 33, y: 49 }, major: true }, { name: '나루 마을', pos: { x: 43, y: 14 } }, { name: '모래밭', pos: { x: 45, y: 36 } },
  ],
  view: { x: -2030, y: 200, width: 4060, height: 2116 }, mapArt: 'town-map-hangang', mapZoom: 1, pages: ['townsfolk', 'hanyang', 'hanyangfolk', 'dosung'],
};
