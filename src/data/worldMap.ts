import shapes from './worldShapes.json';
import { TOWN_ID, isTown, type PlaceId, type TownId } from './town';
import { ZONES, zoneDef, type ZoneId } from './zones';

/**
 * 한양을 가운데 둔 팔도와 그 바깥. 고장을 더하려면 AREAS에 한 줄을 더하고,
 * 그림(art/world/scene_<id>.webp)과 테두리(tools/world/shapes.py)를 만든다. 화면 코드는 고치지 않는다.
 * 사실은 docs/v0.15.0-world.md의 출처로 확인한 것만 facts에, 지어낸 것은 모두 lore에 적는다.
 */
export type Point = readonly [lon: number, lat: number];
export type ViewId = 'peninsula' | 'northeast' | 'hanyang';

export interface MapView {
  id: ViewId;
  name: string;
  /** 그림이 담는 범위. tools/world/geo.py의 VIEWS와 같다 */
  bounds: { west: number; east: number; south: number; north: number };
  note: string;
  /** 처음 열 때의 가장 좁은 너비(글자 크기의 배수). whole이면 그보다 좁은 화면에서도 가로는 모두 보인다 */
  least: number;
  whole: boolean;
  /** 산, 강, 바다의 이름 */
  marks: readonly { name: string; kind: 'peak' | 'range' | 'river' | 'sea' | 'isle' | 'gate' | 'port'; at: Point; minor?: boolean }[];
  lines: readonly { name: string; kind: 'road' | 'boat'; via: readonly Point[] }[];
}

/** 갈 수 있는 곳, 이번 시험판에서 볼 수만 있는 곳, 훗날 열릴 곳 */
export type Stage = 'open' | 'soon' | 'locked';

export interface MapArea {
  id: string;
  view: ViewId;
  name: string;
  /** 한 줄 소개 */
  motto: string;
  text: string;
  kind: 'capital' | 'province' | 'special' | 'frontier' | 'overseas' | 'district';
  stage: Stage;
  /** 이름표의 자리 */
  at: Point;
  /** 감영처럼 고장의 으뜸 고을 */
  seat?: { name: string; at: Point };
  land: readonly string[];
  /** 이 고장에 있는 사냥터. 걸어 다닐 수 있는 마을이나 구역이 있으면 town */
  zones: readonly ZoneId[];
  town?: TownId;
  /** 역참에서 말을 타는지, 나루터에서 배를 타는지 */
  route: 'road' | 'boat';
  facts: readonly string[];
  lore: readonly string[];
  /** 앞으로 만들 것 */
  planned: readonly string[];
  /** 다른 지도로 넘어가는 고장 */
  opens?: ViewId;
}

const HANYANG: Point = [126.98, 37.57];
/** 경도와 위도를 지도 그림에서의 자리(0~100%)로 바꾼다 */
export function onMap(view: MapView, [lon, lat]: Point): { left: number; top: number } {
  const { west, east, south, north } = view.bounds;
  return { left: ((lon - west) / (east - west)) * 100, top: ((north - lat) / (north - south)) * 100 };
}

export const VIEWS: readonly MapView[] = [
  {
    id: 'peninsula', name: '조선 팔도', bounds: { west: 122.2, east: 132.2, south: 32.8, north: 43.4 }, note: '고장을 누르면 자세히 볼 수 있습니다', least: 31, whole: true,
    marks: [
      { name: '백두산', kind: 'peak', at: [128.06, 42] }, { name: '금강산', kind: 'peak', at: [128.12, 38.66] }, { name: '묘향산', kind: 'peak', at: [126.33, 40.02] }, { name: '구월산', kind: 'peak', at: [125.27, 38.52] },
      { name: '태백산', kind: 'peak', at: [128.92, 37.05] }, { name: '지리산', kind: 'peak', at: [127.73, 35.34] }, { name: '한라산', kind: 'peak', at: [126.53, 33.36] }, { name: '설악산', kind: 'peak', at: [128.47, 38.12], minor: true }, { name: '오대산', kind: 'peak', at: [128.54, 37.79], minor: true },
      { name: '속리산', kind: 'peak', at: [127.87, 36.54], minor: true }, { name: '계룡산', kind: 'peak', at: [127.2, 36.34], minor: true }, { name: '북한산', kind: 'peak', at: [126.98, 37.66], minor: true }, { name: '소백산', kind: 'peak', at: [128.48, 36.96], minor: true },
      { name: '백두대간', kind: 'range', at: [128.95, 37.46] }, { name: '낭림산맥', kind: 'range', at: [126.9, 40.75], minor: true }, { name: '개마고원', kind: 'range', at: [127.55, 40.8] },
      { name: '압록강', kind: 'river', at: [125.35, 40.72] }, { name: '두만강', kind: 'river', at: [129.35, 42.35] }, { name: '대동강', kind: 'river', at: [126.15, 39.5] }, { name: '청천강', kind: 'river', at: [125.95, 39.8], minor: true }, { name: '한강', kind: 'river', at: [128.05, 36.95] }, { name: '임진강', kind: 'river', at: [127, 38.15], minor: true },
      { name: '금강', kind: 'river', at: [126.95, 36.2] }, { name: '낙동강', kind: 'river', at: [128.65, 35.35] }, { name: '영산강', kind: 'river', at: [126.66, 35.02], minor: true }, { name: '섬진강', kind: 'river', at: [127.5, 35.12], minor: true },
      { name: '동해', kind: 'sea', at: [130.6, 38.7] }, { name: '서해', kind: 'sea', at: [123.9, 36.6] }, { name: '남해', kind: 'sea', at: [128.1, 34.2] },
      { name: '울릉도', kind: 'isle', at: [130.87, 37.49] }, { name: '독도', kind: 'isle', at: [131.87, 37.24] }, { name: '백령도', kind: 'isle', at: [124.67, 37.95], minor: true }, { name: '쓰시마', kind: 'isle', at: [129.33, 34.4], minor: true },
    ],
    lines: [
      { name: '의주로', kind: 'road', via: [HANYANG, [126.56, 37.97], [125.75, 39.03], [125.6, 39.62], [124.53, 40.2]] },
      { name: '경흥로', kind: 'road', via: [HANYANG, [127.2, 38.1], [127.44, 39.15], [127.53, 39.92], [128.9, 40.68], [129.75, 41.78], [130.35, 42.5]] },
      { name: '평해로', kind: 'road', via: [HANYANG, [127.95, 37.34], [128.9, 37.75], [129.17, 37.44], [129.45, 36.73]] },
      { name: '동래로', kind: 'road', via: [HANYANG, [127.93, 36.97], [128.15, 36.41], [128.6, 35.87], [129.08, 35.2]] },
      { name: '제주로', kind: 'road', via: [HANYANG, [127.12, 36.45], [127.15, 35.82], [126.72, 35.03], [126.6, 34.57]] },
      { name: '강화로', kind: 'road', via: [HANYANG, [126.72, 37.62], [126.49, 37.75]] },
      { name: '제주 뱃길', kind: 'boat', via: [[126.6, 34.4], [126.55, 33.95], [126.53, 33.55]] },
    ],
  },
  {
    id: 'northeast', name: '북방과 일본', bounds: { west: 118.8, east: 144.2, south: 29.8, north: 49.2 }, note: '훗날 열릴 바깥세상입니다', least: 25, whole: true,
    marks: [
      { name: '백두산', kind: 'peak', at: [128.06, 42] }, { name: '압록강', kind: 'river', at: [125, 40.6], minor: true }, { name: '두만강', kind: 'river', at: [130.2, 42.7], minor: true },
      { name: '동해', kind: 'sea', at: [133.6, 39.6] }, { name: '서해', kind: 'sea', at: [123, 36.8] }, { name: '독도', kind: 'isle', at: [131.87, 37.24] }, { name: '제주', kind: 'isle', at: [126.55, 33.36] }, { name: '쓰시마', kind: 'isle', at: [129.33, 34.4] },
      { name: '부산포', kind: 'port', at: [129.05, 35.12] }, { name: '시모노세키', kind: 'port', at: [130.95, 33.96], minor: true }, { name: '오사카', kind: 'port', at: [135.45, 34.66], minor: true }, { name: '에도', kind: 'port', at: [139.75, 35.68], minor: true },
    ],
    lines: [
      { name: '통신사의 뱃길', kind: 'boat', via: [[129.05, 35.08], [129.4, 34.55], [129.65, 33.85], [130.2, 34], [130.93, 33.95], [132.1, 33.85], [132.7, 34.1], [133.9, 34.35], [135.35, 34.6]] },
      { name: '통신사의 뭍길', kind: 'road', via: [[135.45, 34.66], [135.76, 35.0], [136.9, 35.17], [138.38, 34.97], [139.75, 35.68]] },
    ],
  },
  {
    id: 'hanyang', name: '한양 도성도', bounds: { west: 126.915, east: 127.05, south: 37.502, north: 37.605 }, note: '문을 지나 걸어서 이어지는 도성입니다', least: 44, whole: false,
    marks: [
      { name: '백악산', kind: 'peak', at: [126.9705, 37.589] }, { name: '인왕산', kind: 'peak', at: [126.955, 37.5815] }, { name: '낙산', kind: 'peak', at: [127.0085, 37.581] }, { name: '목멱산', kind: 'peak', at: [126.988, 37.551] },
      { name: '숭례문', kind: 'gate', at: [126.9743, 37.56] }, { name: '흥인지문', kind: 'gate', at: [127.0096, 37.5711] }, { name: '돈의문', kind: 'gate', at: [126.9685, 37.5687] }, { name: '숙정문', kind: 'gate', at: [126.9814, 37.5955] }, { name: '광희문', kind: 'gate', at: [127.0096, 37.5643], minor: true },
      { name: '한강', kind: 'river', at: [126.975, 37.5115] }, { name: '개천', kind: 'river', at: [127.03, 37.571], minor: true }, { name: '종묘', kind: 'isle', at: [126.9905, 37.5768] }, { name: '사직단', kind: 'isle', at: [126.9645, 37.5768] }, { name: '창덕궁', kind: 'isle', at: [126.991, 37.5825] },
    ],
    lines: [],
  },
];

/** 바로 갈 수 있는 사냥터를 고장에 나눈 것. 사냥터의 이름과 레벨, 모습은 그대로다 */
const REGIONS: readonly MapArea[] = [
  {
    id: 'hanyang', view: 'peninsula', name: '한양', motto: '팔도의 모든 길이 모이는 도성', kind: 'capital', stage: 'open', at: [126.0, 37.42], route: 'road', opens: 'hanyang',
    text: '백악과 목멱 사이에 성을 두르고 앞으로 한강을 낀 나라의 으뜸 고을. 궁궐과 육조, 시전과 나루가 한데 모였다.',
    land: ['네 산을 잇는 도성', '한강'], zones: ['hellgate'], town: 'jongno',
    facts: ['1396년 백악, 낙산, 목멱, 인왕의 산등성이를 따라 약 18.6km의 도성을 쌓았다', '경복궁을 가운데 두고 왼쪽에 종묘, 오른쪽에 사직단을 두었다', '종로에 행랑을 지어 시전을 열었다'],
    lore: ['도성 아래 묻힌 지옥문이 다시 열리려 한다. 팔도를 돈 무사가 마지막에 돌아올 곳이다'], planned: ['궁궐 안과 대장간 골목', '왕명과 메인 이야기'],
  },
  {
    id: 'gyeonggi', view: 'peninsula', name: '경기도', motto: '도성을 품은 들과 나루', kind: 'province', stage: 'open', at: [127.35, 37.24], route: 'road', seat: { name: '한양 돈의문 밖', at: [126.965, 37.568] },
    text: '한강을 따라 들과 나루가 이어지고, 도성을 지키는 산성이 둘러섰다. 청운마을도 이 산자락에 있다.',
    land: ['한강과 나루', '너른 들', '도성 둘레의 산'], zones: ['forest'], town: TOWN_ID,
    facts: ['한강에는 광나루, 삼밭나루, 동작나루, 노들나루, 양화나루가 있었다', '남한산성은 1624년에서 1626년에 고쳐 쌓았다'],
    lore: ['청운마을과 작은 동물의 숲은 지어낸 곳이다', '숲에서 사람이 사라지고, 도성을 노리는 도적과 요괴의 소문이 돈다'], planned: ['나루터와 읍성', '도성 외곽 의뢰'],
  },
  {
    id: 'gangwon', view: 'peninsula', name: '강원도', motto: '산군이 다스리는 깊은 산', kind: 'province', stage: 'open', at: [128.4, 38.02], route: 'road', seat: { name: '원주', at: [127.95, 37.34] },
    text: '백두대간이 등뼈처럼 지나고 그 너머로 곧장 동해가 열린다. 골이 깊어 호랑이의 땅으로 불린다.',
    land: ['백두대간', '깊은 산림과 설산', '곧은 동해안'], zones: ['valley', 'blackwood'],
    facts: ['감영은 원주에 있었다', '울진과 평해는 1963년까지 강원도에 딸렸다', '나라에서는 호랑이를 잡는 착호갑사를 두었다'],
    lore: ['산군이라 불리는 큰 범이 산의 주인 노릇을 한다', '착호갑사의 후예가 산막에서 무사를 기다린다'], planned: ['너와집 산촌', '설산의 겨울'],
  },
  {
    id: 'chungcheong', view: 'peninsula', name: '충청도', motto: '금강이 감도는 산성의 고장', kind: 'province', stage: 'open', at: [127.6, 36.6], route: 'road', seat: { name: '공주', at: [127.12, 36.45] },
    text: '낮은 언덕과 들 사이로 금강이 크게 휘돌아 흐른다. 물목마다 산성이 섰고, 버려진 성에는 산적이 들었다.',
    land: ['금강', '구릉과 들', '산성'], zones: ['stronghold'],
    facts: ['감영은 충주에서 1602년에 공주로 옮겼다', '아산 공세곶에는 세곡을 모으던 조창이 있었다'],
    lore: ['산적과 도적의 산채는 지어낸 곳이다', '금강 깊은 소에 수귀가 숨어 산다'], planned: ['금강 나루와 수귀', '세곡선 호위 의뢰'],
  },
  {
    id: 'jeolla', view: 'peninsula', name: '전라도', motto: '끝없는 들과 천 개의 섬', kind: 'province', stage: 'open', at: [126.65, 35.45], route: 'road', seat: { name: '전주', at: [127.15, 35.82] },
    text: '호남의 너른 들이 바다까지 이어지고, 갯벌과 섬이 물때마다 모습을 바꾼다. 마을 뒤에는 대숲이 바람에 운다.',
    land: ['호남평야', '갯벌과 섬', '대숲'], zones: ['field'],
    facts: ['감영은 전주에 있었고 제주도 전라도에 딸렸다', '영광 법성창과 군산창에서 세곡을 배로 실어 날랐다', '바닷가 고을에는 낙안읍성 같은 읍성을 쌓았다'],
    lore: ['추수 때마다 산짐승이 떼를 지어 들로 내려온다', '섬 사이로 해적과 바다 요괴가 숨어 다닌다'], planned: ['갯벌과 섬 사냥터', '해적과 해안 요괴'],
  },
  {
    id: 'gyeongsang', view: 'peninsula', name: '경상도', motto: '낙동강과 바다를 지키는 고을', kind: 'province', stage: 'open', at: [128.95, 36.08], route: 'road', seat: { name: '대구', at: [128.6, 35.87] },
    text: '낙동강이 고을과 고을을 꿰어 남해로 든다. 바다 건너의 배가 드나드는 만큼 싸움도 잦아 성과 봉수가 촘촘하다.',
    land: ['낙동강', '항구와 해안', '산으로 두른 분지'], zones: ['coast'],
    facts: ['감영은 상주를 거쳐 1601년에 대구에 자리 잡았다', '부산포, 제포, 염포를 삼포라 했고 1510년에 삼포왜란이 일어났다', '통신사는 부산에서 배를 띄웠다'],
    lore: ['왜구와 해안의 침략자에 나오는 장수와 진영은 지어낸 것이다', '밤바다에서 배를 삼키는 괴수가 떠오른다'], planned: ['항구 거리', '무사 세력과 해안 괴수'],
  },
  {
    id: 'hwanghae', view: 'peninsula', name: '황해도', motto: '해무 속에서 원혼이 우는 땅', kind: 'province', stage: 'open', at: [126.2, 38.5], route: 'road', seat: { name: '해주', at: [125.71, 38.04] },
    text: '서해로 뻗은 땅과 섬에 안개가 자주 낀다. 낮은 언덕과 들이 이어지고 구월산이 홀로 솟았다.',
    land: ['서해안과 섬', '구릉과 들', '구월산'], zones: ['graves'],
    facts: ['감영은 해주에 있었다', '임꺽정의 무리가 1559년에서 1562년에 황해도를 중심으로 움직였다'],
    lore: ['원혼의 묘역은 지어낸 곳이다', '해무가 짙은 밤이면 이름 없는 무덤에서 원혼이 일어난다'], planned: ['해무가 끼는 섬', '구월산 의적 이야기'],
  },
  {
    id: 'pyeongan', view: 'peninsula', name: '평안도', motto: '압록강을 지키는 국경', kind: 'province', stage: 'open', at: [125.65, 40.38], route: 'road', seat: { name: '평양', at: [125.75, 39.03] },
    text: '압록강을 따라 진과 보가 늘어서고 봉수가 도성까지 이어진다. 험한 골짜기에는 돌아오지 못한 군사들의 넋이 떠돈다.',
    land: ['압록강', '국경의 산', '진보와 봉수'], zones: ['wraithvale'],
    facts: ['감영은 평양에 있었다', '의주 통군정은 압록강을 내려다보는 누정으로 1538년에 고쳐 지었다', '세종 때 압록강 위쪽에 사군을 두었다'],
    lore: ['망령의 계곡은 지어낸 곳이다', '국경 너머에서 봉인을 풀려는 무리가 움직인다'], planned: ['국경 진보와 봉수대', '북방 개척의 시작'],
  },
  {
    id: 'hamgyeong', view: 'peninsula', name: '함경도', motto: '백두산 아래 눈의 땅', kind: 'province', stage: 'open', at: [128.95, 41.4], route: 'road', seat: { name: '함흥', at: [127.53, 39.92] },
    text: '백두산에서 뻗은 높은 산줄기와 고원에 눈이 늦도록 남는다. 두만강 가에는 여섯 진이 섰다.',
    land: ['백두산', '두만강', '눈 덮인 고원'], zones: ['ghostwood'],
    facts: ['감영은 함흥에 있었다', '세종 때 두만강 가에 회령, 종성, 온성, 경원, 경흥, 부령의 육진을 두었다', '추위를 막으려 방을 두 줄로 붙인 겹집을 짓고 정주간을 두었다'],
    lore: ['귀곡의 숲은 지어낸 곳이다', '백두산에는 옛 나라의 수호령이 잠들어 있다'], planned: ['설원과 육진', '고대 수호령'],
  },
  {
    id: 'jeju', view: 'peninsula', name: '제주', motto: '바다 건너 탐라의 섬', kind: 'special', stage: 'locked', at: [127.65, 33.3], route: 'boat', seat: { name: '제주목', at: [126.52, 33.51] },
    text: '전라도에서 뱃길로 드는 섬. 한라산 자락에 오름이 솟고 검은 돌담이 밭을 두른다.',
    land: ['한라산과 오름', '검은 돌담', '거친 바다'], zones: [],
    facts: ['조선 시대에는 전라도에 딸렸다', '1416년에 제주목, 정의현, 대정현으로 나누었다', '관덕정은 군사를 훈련하던 곳이다'],
    lore: ['바다 밑 용궁으로 통하는 굴이 섬 어딘가에 있다'], planned: ['뱃길 이동', '해양 사냥터와 우두머리', '섬 특산 장비'],
  },
  {
    id: 'joseon', view: 'northeast', name: '조선', motto: '팔도로 돌아가기', kind: 'capital', stage: 'open', at: [127.6, 36.9], route: 'road', opens: 'peninsula',
    text: '한양과 여덟 도. 지금 갈 수 있는 사냥터는 모두 이곳에 있다.', land: [], zones: [], facts: [], lore: [], planned: [],
  },
  {
    id: 'north', view: 'northeast', name: '북방 개척지', motto: '두 강 너머의 눈벌판', kind: 'frontier', stage: 'locked', at: [128.4, 43.6], route: 'road',
    text: '압록강과 두만강 너머로 펼쳐진 산과 눈벌판. 버려진 성터와 이름 모를 유적이 눈에 덮여 있다.',
    land: ['침엽수림', '눈벌판', '옛 성터'], zones: [],
    facts: ['세종 때 압록강과 두만강 가에 사군과 육진을 두었다. 사군은 뒤에 거두었다'],
    lore: ['이 지도의 둥근 테두리는 게임이 지어낸 탐험 구역이며 어느 때의 영토도 나타내지 않는다', '눈벌판의 부족과 고대 유적의 수호자는 모두 지어낸 것이다'], planned: ['국경 진보를 지나는 길', '창작 세력과 유적', '레벨 1,000 이후의 이야기'],
  },
  {
    id: 'japan', view: 'northeast', name: '일본 본토', motto: '통신사의 뱃길 끝', kind: 'overseas', stage: 'locked', at: [136.6, 36.1], route: 'boat',
    text: '부산에서 배를 타고 쓰시마를 지나 닿는 바다 건너의 땅. 높은 돌담 위에 성이 서고 항구마다 배가 들어찬다.',
    land: ['성과 성하 마을', '안쪽 바다와 항구', '화산과 온천'], zones: [],
    facts: ['통신사는 1607년에서 1811년까지 열두 번 다녀왔다', '부산을 떠나 쓰시마와 이키, 시모노세키를 지났고 오사카에서 뭍에 올라 에도로 갔다'],
    lore: ['게임에 나올 무사 세력과 우두머리는 지어낸 것이다'], planned: ['항해와 항구', '성곽 도시와 무사 세력', '지역 우두머리와 새 장비'],
  },
];

const district = (id: string, name: string, at: Point, motto: string, text: string, land: string[], facts: string[], lore: string[], planned: string[], town?: TownId): MapArea => ({ id, view: 'hanyang', name, at, motto, text, land, facts, lore, planned, kind: 'district', stage: town ? 'open' : 'soon', route: 'road', zones: [], town });

/** 한양의 여덟 구역. land는 구역에 놓을 건물과 사람이다. 청운마을에서 옮기거나 함께 쓸 기능은 docs/v0.15.0-hanyang.md에 정리했다 */
const DISTRICTS: readonly MapArea[] = [
  district('palace', '궁궐', [126.977, 37.5832], '왕명이 내려오는 곳', '경복궁의 남쪽 정문인 광화문까지 다가갈 수 있다. 안으로는 아직 들어갈 수 없다.', ['궁궐 수문장', '파수 군사'], ['경복궁은 1395년에 지었고, 1405년에 이궁으로 창덕궁을 지었다', '처음 지은 광화문은 무지개문 셋 위에 세 칸 두 층 문루를 얹었다'], ['지옥문을 막으라는 왕명과 그 명을 전하는 인물은 지어낸 것이다'], ['궁 안으로 들어가기', '왕명과 메인 이야기', '왕실 인물'], 'yukjo'),
  district('office', '육조거리', [126.9775, 37.5743], '팔도의 공문이 모이는 관청가', '광화문 앞 넓은 길 양쪽으로 관아가 늘어섰다. 팔도에서 올라온 장계가 의뢰가 된다.', ['한성부 서리', '병조 서리', '사헌부 관원', '과거 보러 온 선비'], ['광화문 앞길 양쪽에 의정부와 육조, 한성부 같은 관청이 있었다'], ['서리와 관원, 무사에게 맡기는 의뢰는 지어낸 것이다'], ['의뢰 받기와 보상', '공문 배달', '고장의 평판'], 'yukjo'),
  district('market', '종로 시장', [126.9935, 37.5714], '없는 물건이 없는 시전', '종루 네거리에서 뻗은 행랑에 점포가 이어진다. 보따리상과 객주도 이 길에 자리를 편다.', ['잡화 상인', '병장기 상인', '종이 상인', '봇짐장수', '길잡이'], ['1412년에서 1414년에 시전 행랑을 지었고 종로 네거리에 종루를 두었다', '조선 후기에 여섯 가지 큰 물건을 맡은 시전을 육의전이라 했다'], ['무사에게 병장기와 비급을 파는 점포는 지어낸 것이다'], ['팔도 특산품', '객주의 거래'], 'jongno'),
  district('forge', '대장간 골목', [127.0065, 37.5772], '밤새 쇳소리가 그치지 않는 골목', '풀무와 모루가 줄지어 있다. 청운마을의 무쇠에게 쇠를 가르친 스승이 이곳에 산다.', ['도편수 대장장이', '갖바치'], [], ['골목의 자리와 인물은 지어낸 것이다'], ['강화와 수리', '제작과 합성']),
  district('training', '훈련원', [127.0035, 37.5652], '무과를 앞둔 이들의 활터', '넓은 마당에서 활과 검을 익힌다. 직업마다 다른 사범이 수련을 맡는다.', ['훈련원 봉사', '무공 습독관', '궁술 교관', '검술 사범', '군기 대장장이'], ['훈련원은 무과와 군사의 무예 훈련을 맡은 관청이다', '훈련원에는 활 쏘는 대청인 사청이 있었다'], ['직업별 사범과 비급은 지어낸 것이다'], ['직업별 훈련 과제', '무과 시험'], 'hunryeon'),
  district('community', '종루 광장', [126.9815, 37.5665], '소문과 방문이 모이는 네거리', '큰 게시판 앞에 늘 사람이 모인다. 이름난 무사의 순위도 이곳에 붙는다.', ['방 붙이는 서리', '석공', '종루지기', '이야기꾼', '마부'], ['종루의 종을 쳐서 도성 문을 여닫는 때를 알렸다', '1440년에 고쳐 지은 종루는 두 층이었고 아래로 사람과 말이 지나다녔다'], ['순위를 새긴 비석은 지어낸 것이다'], ['지역 의뢰 소문'], 'jongno'),
  district('storage', '숭례문과 도성 창고', [126.982, 37.5625], '도성의 남쪽 정문', '성벽 가운데 무지개문으로만 안팎을 오간다. 문 안쪽 곳간에서는 한 계정의 무사라면 누구든 맡긴 물건을 찾는다.', ['수문장', '문지기', '도성 창고지기', '떡장수', '남지 노인'], ['숭례문은 1398년에 다 지었고 세종 때와 1479년에 크게 고쳤다', '문 밖에 남지라는 연못이 있었다'], ['창고의 자리와 주민은 지어낸 것이다'], ['창고 넓히기', '성문 지키기 의뢰'], 'sungnyemun'),
  district('travel', '역참과 한강 나루', [126.966, 37.5425], '팔도로 떠나는 말과 배', '숭례문을 나서면 역마가, 강가로 내려가면 배가 기다린다. 뭍길은 역참에서, 섬과 바다 건너는 나루에서 떠난다.', ['역참 관리', '뱃사공', '나루 도승', '주모'], ['도성에 딸린 역은 청파역과 노원역이었고 병조가 맡았다', '1415년에 나루를 맡는 관원의 이름을 도승으로 고쳤다'], ['무사가 역마를 빌려 타는 것과, 떨어져 있던 역과 나루를 한곳에 붙인 것은 게임의 설정이다'], ['제주와 일본의 뱃길'], 'hangang'),
];

export const AREAS: readonly MapArea[] = [...REGIONS, ...DISTRICTS];
export const viewDef = (id: ViewId): MapView => VIEWS.find((v) => v.id === id)!;
export const areasIn = (id: ViewId): MapArea[] => AREAS.filter((a) => a.view === id);
/** 사냥터나 마을이 있는 고장. 마을과 사냥터는 모두 팔도의 어느 고장에 딸려 있다 */
export const areaOf = (place: PlaceId): MapArea => REGIONS.find((a) => (isTown(place) ? a.town === place || (a.id === 'hanyang' && DISTRICTS.some((d) => d.town === place)) : a.zones.includes(place)))!;
/** 고장의 권장 레벨. 사냥터가 없으면 null */
export function areaLevel({ zones }: MapArea): [number, number] | null {
  if (!zones.length) return null;
  const levels = zones.map((z) => zoneDef(z).level);
  return [Math.min(...levels.map((l) => l[0])), Math.max(...levels.map((l) => l[1]))];
}
export const STAGE_LABEL: Record<Stage, string> = { open: '갈 수 있음', soon: '단장하는 중', locked: '잠김' };
/** 지도 그림의 크기와 고장의 테두리 */
export const viewShape = (id: ViewId): { width: number; height: number; paths: Record<string, string> } => shapes[id];
/** 어느 고장에도 딸리지 않은 사냥터. 늘 비어 있어야 한다 */
export const homeless = (): ZoneId[] => ZONES.filter((z) => !REGIONS.some((a) => a.zones.includes(z.id))).map((z) => z.id);
