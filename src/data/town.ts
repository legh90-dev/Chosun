import { HANGANG } from './hangang';
import { HUNRYEON } from './hunryeon';
import { JONGNO } from './jongno';
import type { RequestId } from './requests';
import type { RouteKind } from './routes';
import type { ShopTab } from './shop';
import { SUNGNYEMUN } from './sungnyemun';
import { YUKJO } from './yukjo';
import type { Terrain, ZoneDef, ZoneId } from './zones';
import { ZONES } from './zones';

export const TOWN_ID = 'cheongun';
/** 주인공이 있을 수 있는 곳. 마을은 사냥터가 아니므로 ZoneId에 넣지 않는다 */
export type TownId = typeof TOWN_ID | 'jongno' | 'sungnyemun' | 'hangang' | 'yukjo' | 'hunryeon';
export type PlaceId = ZoneId | TownId;

/** 마을이나 사냥터의 이름과 분위기 */
export type Place = Pick<ZoneDef, 'name' | 'look'> & { id: PlaceId };

/** NPC에게 할 수 있는 일 */
export type TownAction =
  | { do: 'talk'; label: string; text: string }
  | { do: 'news' }
  | { do: 'menu'; tab: 'rank' | 'storage' | 'skill' | 'zone' | 'character' | 'forge' | 'pedlar' | 'board'; label: string }
  | { do: 'shop'; tab: ShopTab | 'sell'; label: string }
  | { do: 'return' }
  | { do: 'world' }
  | { do: 'rest' }
  /** 다른 마을로 간다 */
  | { do: 'go'; to: TownId; label: string }
  /** 다른 주민에게 데려다준다 */
  | { do: 'guide'; npc: NpcId; label: string }
  /** 말이나 배로 떠날 고장을 고르는 지역 이동 화면을 편다 */
  | { do: 'routes'; by: RouteKind; label: string }
  /** 의뢰의 내용을 듣는다. 받는 것은 아직 만들지 않았다 */
  | { do: 'request'; id: RequestId };

export type NpcId = 'board' | 'pedlar' | 'smith' | 'grocer' | 'keeper' | 'master' | 'station' | 'inn'
  | 'clerk' | 'herald' | 'bellman' | 'teller' | 'groom' | 'sundry' | 'armorer' | 'papers' | 'porter' | 'broker'
  | 'gatecaptain' | 'sentry' | 'coffer' | 'ricecake' | 'goodwife' | 'elder' | 'postmaster' | 'ferryman' | 'ferrymaster' | 'angler' | 'hostess'
  | 'palaceguard' | 'registrar' | 'armyclerk' | 'censor' | 'candidate' | 'recorder' | 'drillmaster' | 'bowmaster' | 'swordmaster' | 'cadet' | 'armsmith';
export interface NpcDef {
  id: NpcId;
  /** 하는 일과 이름 */
  role: string;
  name: string;
  pos: { x: number; y: number };
  greeting: string;
  actions: TownAction[];
  /** 머리 위의 이름을 이만큼 더 올린다. 뒤에 있는 현판을 가리지 않게 한다(화면 단위) */
  labelLift?: number;
  /** 아직 만들지 않은 일. 단추를 누를 수 없게 보여 준다 */
  planned: string[];
}

/** 길을 오가는 사람. 말은 걸 수 없고 부딪히지도 않는다. path의 끝에 닿으면 되돌아온다 */
export type WalkerLook = 'scholar' | 'woman' | 'carrier' | 'soldier';
export interface WalkerDef {
  look: WalkerLook;
  path: readonly { x: number; y: number }[];
  /** 초당 걷는 칸 */
  pace: number;
  /** 길의 어디쯤에서 시작하는지(0~1) */
  from: number;
}

export interface TownGate {
  pos: { x: number; y: number };
  to?: TownId;
  arrive?: { x: number; y: number };
}
export interface TownDef extends Place {
  id: TownId;
  description: string;
  size: number;
  terrain: Terrain;
  npcs: readonly NpcDef[];
  walkers: readonly WalkerDef[];
  /** 걸어서 나가는 문. to가 없으면 떠나온 사냥터로 돌아간다. arrive는 그 마을에서 올 때 서는 자리 */
  gates: readonly TownGate[];
  /** 넓은 지도에 적는 시설과 길의 이름 */
  places: readonly { name: string; pos: { x: number; y: number }; major?: boolean }[];
  /** 넓은 지도에 담는 범위(화면 단위)와 바탕 그림. 집과 길이 모두 들어가고 바깥 숲은 가장자리만 남는다 */
  view: { x: number; y: number; width: number; height: number };
  mapArt: string;
  /** 미니맵에서 바깥을 덜어 내고 가운데를 넓혀 보는 비율 */
  mapZoom: number;
  /** 이 마을에서만 쓰는 그림 묶음 */
  pages: readonly string[];
}

/** 게시판에 거는 소식. 새 판이 나올 때 위에 더한다 */
export const NEWS: readonly { title: string; text: string }[] = [
  { title: '한양이 넓어졌습니다 (시험)', text: '숭례문, 한강 나루, 육조거리, 훈련원이 종로와 이어졌습니다. 미니맵을 눌러 구역을 고르면 그곳까지 저절로 걸어갑니다. 나루의 역참과 뱃사공에게 가면 팔도로 떠날 수 있습니다.' },
  { title: '한양 종로가 열렸습니다 (시험)', text: '종로 시장과 종루 광장을 걸어 다닐 수 있습니다. 청운마을의 역참 관리인이나 동쪽 길로 가면 한양에 닿습니다.' },
  { title: '팔도 지도가 걸렸습니다 (시험)', text: '역참 관리인에게 가면 조선 팔도의 지도를 펼쳐 가고 싶은 고장을 고를 수 있습니다.' },
  { title: '청운마을이 문을 열었습니다 (시험)', text: '사냥을 떠나기 전에 들르는 마을입니다. 주민에게 다가가 말을 걸어 보세요. 역참 관리인에게 가면 사냥터로 떠날 수 있습니다.' },
  { title: '무형검 열 단계와 공유 창고', text: '검객의 무공 무형검이 열 단계로 자랍니다. 한 계정의 캐릭터가 함께 쓰는 창고 100칸이 생겼습니다.' },
  { title: '캐릭터 랭킹', text: '레벨이 높은 순서로 전체 순위를 볼 수 있습니다.' },
];

/** 청운마을. 광장을 가운데 두고 위쪽에 무관과 대장간, 왼쪽에 상점과 여관, 개울 건너 아래쪽에 역참과 마을 문이 있다 */
export const TOWN: TownDef = {
  id: TOWN_ID, name: '청운마을', size: 48,
  description: '푸른 구름이 머무는 산 아래의 마을. 조선 팔도로 떠나는 무사들이 채비를 하는 곳이다.',
  terrain: {
    seed: 1414, entrance: { x: 24.5, y: 43.5 }, exit: { x: 24.5, y: 12.5 },
    lanes: [
      { axis: 'y', at: 24, amp: 0, period: 9, half: 1.6, from: 9, to: 46 }, { axis: 'x', at: 21, amp: 1, period: 9, half: 1.3, from: 4, to: 45 },
      { axis: 'x', at: 40, amp: 0.6, period: 6, half: 1.1, from: 17, to: 42 }, { axis: 'y', at: 37, amp: 0.8, period: 5, half: 1, from: 21, to: 31 }, { axis: 'y', at: 7, amp: 0.6, period: 5, half: 1, from: 12, to: 31 },
    ],
    streams: [{ at: 34.5, amp: 1.2, period: 7, half: 1.4, from: 0, to: 48, crossings: [{ from: 23, to: 25, kind: 'bridge' }, { from: 38, to: 39, kind: 'ford' }] }],
    yards: [[18, 16, 30, 28], [20, 10, 28, 13], [31, 17, 37, 19], [11, 17, 17, 19], [39, 17, 44, 19], [16, 25, 18, 30], [19, 37, 23, 42]],
    paved: [[18, 16, 30, 28], [22, 9, 26, 33]],
    ridges: [],
    buildings: [
      { type: 'dojang', tx: 24, ty: 7 }, { type: 'smithy', tx: 34, ty: 14 }, { type: 'store', tx: 14, ty: 14 }, { type: 'warehouse', tx: 42, ty: 14 },
      { type: 'inn', tx: 13, ty: 27 }, { type: 'station', tx: 16, ty: 39 }, { type: 'stall', tx: 28, ty: 24 },
      { type: 'pavilion', tx: 33, ty: 30 }, { type: 'thatch', tx: 5, ty: 9 }, { type: 'thatch', tx: 41, ty: 27 }, { type: 'thatch', tx: 7, ty: 35 }, { type: 'thatch', tx: 32, ty: 43 }, { type: 'thatch', tx: 41, ty: 43 },
    ],
    landmarks: [
      ['board', 21, 16], ['well', 19, 25], ['spiritTree', 28, 17], ['cairn', 30, 17],
      ['lamp', 18, 22], ['lamp', 26, 18], ['lamp', 22, 28], ['lamp', 26, 28], ['lamp', 22, 32], ['lamp', 26, 32], ['lamp', 22, 38], ['lamp', 26, 38],
      ['jangseung', 22, 43], ['jangseung', 27, 43], ['rack', 20, 11], ['rack', 28, 11], ['jars', 11, 18], ['jars', 10, 25], ['jars', 38, 26], ['jars', 9, 34], ['jars', 35, 42],
      ['hay', 38, 42], ['hay', 20, 42], ['hay', 9, 10], ['hay', 44, 29], ['cart', 31, 26], ['cart', 19, 37], ['crate', 38, 18], ['crate', 45, 18], ['crate', 30, 22],
      ['cherry', 18, 15], ['cherry', 32, 22], ['cherry', 10, 31], ['cherry', 35, 32], ['cherry', 28, 37], ['cherry', 20, 7], ['cherry', 29, 8],
    ],
    props: { pine: 40, oak: 20, cherry: 16, rock: 10 }, density: [0.012, 0.03],
    edge: { pine: 60, oak: 30, cherry: 10 }, decor: { tuft: 44, flower: 40, bush: 16 }, decorRate: 0.5,
  },
  look: { tint: 0xffffff, ambient: 'leaves', sound: 'birds', map: ['#86a85a', '#d8c49a', '#4fa8cc', '#4f7a40'] },
  npcs: [
    { id: 'board', role: '마을 게시판', name: '이장 박서방', pos: { x: 21.5, y: 17.5 }, greeting: '어서 오시게. 새 소식은 모두 이 게시판에 걸어 두었네.',
      actions: [{ do: 'menu', tab: 'board', label: '게시판 보기' }, { do: 'news' }, { do: 'menu', tab: 'rank', label: '랭킹' }], planned: [] },
    { id: 'pedlar', role: '보따리상', name: '떠돌이 만복', pos: { x: 28.5, y: 26.5 }, greeting: '팔도를 돌며 구한 물건이오. 다음에 올 때는 다른 것을 들고 오리다.',
      actions: [{ do: 'menu', tab: 'pedlar', label: '새로 들어온 물건 보기' }, { do: 'shop', tab: 'equipment', label: '늘 파는 물건 보기' }], planned: [] },
    { id: 'smith', role: '대장간', name: '대장장이 무쇠', pos: { x: 34.5, y: 17.5 }, labelLift: 34, greeting: '쇠는 거짓말을 안 하지. 자네 병장기를 좀 보세.',
      actions: [{ do: 'menu', tab: 'forge', label: '장비 강화하기' }, { do: 'menu', tab: 'character', label: '내 장비 살피기' }, { do: 'shop', tab: 'sell', label: '안 쓰는 장비 팔기' }], planned: ['장비 수리'] },
    { id: 'grocer', role: '잡화상', name: '장터댁 순심', pos: { x: 14.5, y: 17.5 }, labelLift: 42, greeting: '먼 길 떠나려면 약부터 챙겨야지요. 천천히 골라 봐요.',
      actions: [{ do: 'shop', tab: 'goods', label: '물약과 잡화 사기' }, { do: 'shop', tab: 'sell', label: '물건 팔기' }], planned: ['공격, 방어, 경험치, 이동속도 버프', '귀환 부적'] },
    { id: 'keeper', role: '창고지기', name: '곳간지기 덕삼', pos: { x: 42.5, y: 17.5 }, labelLift: 44, greeting: '맡긴 물건은 낟알 하나 축나지 않소. 한 계정의 식구라면 누구든 찾아가시오.',
      actions: [{ do: 'menu', tab: 'storage', label: '공유 창고 열기' }], planned: [] },
    { id: 'master', role: '무공 사범', name: '사범 청허', pos: { x: 24.5, y: 10.5 }, labelLift: 54, greeting: '초식을 외우는 것은 하루, 몸에 새기는 것은 평생이다. 무엇이 막혔느냐.',
      actions: [{ do: 'menu', tab: 'skill', label: '무공과 숙련도 보기' }, { do: 'shop', tab: 'book', label: '무공 비급 사기' }], planned: ['직업별 수련 안내'] },
    { id: 'station', role: '역참 관리인', name: '역졸 팔도', pos: { x: 20.5, y: 37.5 }, greeting: '말은 준비되어 있습니다. 어디로 모실까요?',
      actions: [{ do: 'world' }, { do: 'return' }, { do: 'menu', tab: 'zone', label: '사냥터 고르기' }, { do: 'go', to: 'jongno', label: '한양으로 가기' }], planned: [] },
    { id: 'inn', role: '여관', name: '주모 월향', pos: { x: 16.5, y: 27.5 }, labelLift: 16, greeting: '국밥 한 그릇 하고 쉬어 가요. 산 너머 소식도 들려줄 테니.',
      actions: [{ do: 'rest' }, { do: 'talk', label: '산 너머 소식 듣기', text: '작은 동물의 숲에서 사람이 하나둘 사라진다지 뭐요. 산적 짓이라는 이도 있고, 요괴 짓이라는 이도 있고…' }], planned: ['출석 보상', '일일 의뢰'] },
  ],
  walkers: [],
  gates: [{ pos: { x: 24.5, y: 43.5 } }, { pos: { x: 44.5, y: 21.5 }, to: 'sungnyemun', arrive: { x: 40.5, y: 21.5 } }],
  places: [
    { name: '마을 문', pos: { x: 24.5, y: 44.5 } }, { name: '정자', pos: { x: 33.5, y: 30.5 } }, { name: '돌다리', pos: { x: 24.5, y: 34.5 } }, { name: '당산나무', pos: { x: 28.5, y: 17 } },
    { name: '한양 가는 길', pos: { x: 43.5, y: 23 } },
  ],
  view: { x: -1700, y: 120, width: 3400, height: 2080 }, mapArt: 'town-map', mapZoom: 1.24, pages: ['town', 'townsfolk'],
};

/** 걸어 다닐 수 있는 마을과 도성의 구역. 구역을 더하려면 자료 파일을 하나 만들어 여기에 넣는다 */
export const TOWNS: readonly TownDef[] = [TOWN, JONGNO, SUNGNYEMUN, HANGANG, YUKJO, HUNRYEON];
/** 구역의 문을 따라 가장 적게 지나 이르는 길. 첫 자리부터 차례로 지날 구역이며, 이미 그곳이거나 걸어서 이어지지 않으면 비어 있다 */
export function wayTo(from: TownId, to: TownId): TownId[] {
  const before = new Map<TownId, TownId>([[from, from]]);
  const queue = [from];
  for (let at = queue.shift(); at && at !== to; at = queue.shift()) {
    for (const { to: next } of townDef(at).gates) if (next && !before.has(next)) { before.set(next, at); queue.push(next); }
  }
  const way: TownId[] = [];
  for (let at = to; before.has(at) && at !== from; at = before.get(at)!) way.unshift(at);
  return way;
}
export const townDef = (id: TownId): TownDef => TOWNS.find((t) => t.id === id)!;
export const isTown = (id: PlaceId): id is TownId => TOWNS.some((t) => t.id === id);
export const placeDef = (id: PlaceId): Place => (isTown(id) ? townDef(id) : (ZONES.find((z) => z.id === id) as Place));
/** 주민을 누를 수 있는 자리(발에서 잰 화면 단위). 머리 위의 이름과 표시까지 들어가며 그림보다 넉넉하다 */
export const npcTouch = ({ labelLift = 0 }: NpcDef): { width: number; above: number; below: number } => ({ width: 150, above: 164 + labelLift, below: 28 });
/** 말을 걸 수 있는 거리(칸) */
export const TALK_RANGE = 2.2;
