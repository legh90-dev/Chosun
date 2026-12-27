/** HUD의 크기와 투명도. 휴대폰, 태블릿, PC마다 따로 기억한다. 화면 표시에만 쓰며 게임 규칙에는 쓰지 않는다. */

export type HudDevice = 'phone' | 'tablet' | 'pc';
export type HudSize = 'small' | 'normal' | 'large';
export const HUD_SIZES: readonly HudSize[] = ['small', 'normal', 'large'];
export const SIZE_LABEL: Record<HudSize, string> = { small: '작게', normal: '보통', large: '크게' };
const SIZE_SCALE: Record<HudSize, number> = { small: 0.82, normal: 1, large: 1.22 };

/** 크기를 따로 정할 수 있는 것 */
export const HUD_ITEMS = {
  attack: '일반 공격, 대화', skill: '무공', auto: '자동사냥', hp: 'HP 물약', mp: 'MP 물약', stick: '이동 조이스틱', menu: '메뉴 단추', info: '체력 판, 미니맵',
} as const;
export type HudItem = keyof typeof HUD_ITEMS;
export const HUD_ITEM_IDS = Object.keys(HUD_ITEMS) as HudItem[];

/** 고를 수 있는 투명도(%). 0이면 비치지 않는다 */
export const HUD_CLEAR: readonly number[] = [0, 15, 30, 50];

export interface HudConfig {
  sizes: Record<HudItem, HudSize>;
  clear: number;
  /** 메뉴 단추를 한 단추 안에 접어 둔다. 휴대폰에서만 쓴다 */
  fold: boolean;
}

/** '보통'일 때 원래 그림에 곱하는 비율. 휴대폰에서는 화면을 덜 가리도록 줄여 그린다 */
const BASE: Record<HudDevice, Record<HudItem, number>> = {
  phone: { attack: 0.7, skill: 0.8, auto: 0.8, hp: 0.8, mp: 0.8, stick: 0.76, menu: 0.82, info: 0.92 },
  tablet: { attack: 1, skill: 1, auto: 1, hp: 1, mp: 1, stick: 1, menu: 1, info: 1 },
  pc: { attack: 1, skill: 1, auto: 1, hp: 1, mp: 1, stick: 1, menu: 1, info: 1 },
};

const all = (size: HudSize) => Object.fromEntries(HUD_ITEM_IDS.map((id) => [id, size])) as Record<HudItem, HudSize>;
export const defaultHud = (device: HudDevice): HudConfig => ({ sizes: all('normal'), clear: device === 'phone' ? 15 : 0, fold: device === 'phone' });

const KEY = 'chosun-rpg-hud';
const configs: Record<HudDevice, HudConfig> = { phone: defaultHud('phone'), tablet: defaultHud('tablet'), pc: defaultHud('pc') };

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;

/** 저장된 값 가운데 알 수 있는 것만 받아들이고 나머지는 기본값으로 둔다. */
export function readHud(saved: unknown, device: HudDevice): HudConfig {
  const out = defaultHud(device);
  if (!isRecord(saved)) return out;
  if (isRecord(saved.sizes)) for (const id of HUD_ITEM_IDS) if (HUD_SIZES.includes(saved.sizes[id] as HudSize)) out.sizes[id] = saved.sizes[id] as HudSize;
  if (HUD_CLEAR.includes(saved.clear as number)) out.clear = saved.clear as number;
  if (typeof saved.fold === 'boolean') out.fold = saved.fold;
  return out;
}

export function loadHud(): void {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    for (const d of Object.keys(configs) as HudDevice[]) configs[d] = readHud(isRecord(saved) ? saved[d] : null, d);
  } catch {
    // 기본값을 쓴다.
  }
}

function save(): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(configs));
  } catch {
    // 이번 접속에만 적용된다.
  }
}

export const hudConfig = (device: HudDevice): Readonly<HudConfig> => configs[device];
/** 그 기기에서 실제로 곱하는 비율 */
export const hudScale = (device: HudDevice, item: HudItem): number => BASE[device][item] * SIZE_SCALE[configs[device].sizes[item]];
/** 모두 같은 크기면 그 크기, 섞여 있으면 null */
export function commonSize({ sizes }: HudConfig): HudSize | null {
  const [first, ...rest] = HUD_ITEM_IDS.map((id) => sizes[id]);
  return rest.every((s) => s === first) ? first : null;
}

export function setAllSizes(device: HudDevice, size: HudSize): void {
  configs[device].sizes = all(size);
  save();
}
export function setItemSize(device: HudDevice, item: HudItem, size: HudSize): void {
  configs[device].sizes[item] = size;
  save();
}
export function setHud(device: HudDevice, change: Partial<Pick<HudConfig, 'clear' | 'fold'>>): void {
  Object.assign(configs[device], change);
  save();
}
export function resetHud(device: HudDevice): void {
  configs[device] = defaultHud(device);
  save();
}

/** 공격 단추 둘레에 무공과 자동사냥을 두 겹으로 두른다. 반지름(누르는 자리까지)을 받아 화면 오른쪽 아래에서부터 잰 자리를 준다. maxTop보다 높이 올라가면 맨 위의 칸을 왼쪽으로 옮긴다. 무공 칸은 늘 왼쪽부터 1, 2, 3번이다. */
export function actionSpots(radius: { attack: number; skill: number; slot: number; auto: number }, maxTop = Infinity, margin = 14, gap = 6): { attack: Spot; skill: Spot; auto: Spot; slots: [Spot, Spot, Spot] } {
  const { attack: ra, skill: rk, slot: rs, auto: ru } = radius;
  const attack: Spot = [Math.max(ra, ru) + margin, Math.max(ra, rk) + margin];
  const at = (deg: number, r: number): Spot => [attack[0] - Math.cos((deg * Math.PI) / 180) * r, attack[1] - Math.sin((deg * Math.PI) / 180) * r];
  const apart = (a: Spot, b: Spot, need: number) => Math.hypot(a[0] - b[0], a[1] - b[1]) >= need + gap;
  const [A, B, C, D, E] = [182, 206, 230, 252, 272]; // 왼쪽(180)에서 위(270)로 도는 각도
  let inner = ra + Math.max(rk, rs, ru) + gap;
  while (!apart(at(A, inner), at(C, inner), rk + rs) || !apart(at(C, inner), at(E, inner), rs + ru)) inner += 2;
  let outer = inner + rs;
  while (!apart(at(B, outer), at(A, inner), rs + rk) || !apart(at(B, outer), at(C, inner), rs * 2) || !apart(at(D, outer), at(C, inner), rs * 2) || !apart(at(D, outer), at(E, inner), rs + ru)) outer += 2;
  const spots = { attack, skill: at(A, inner), auto: at(E, inner) };
  const [left, middle, top] = [at(B, outer), at(C, inner), at(D, outer)];
  if (top[1] + rs <= maxTop) return { ...spots, slots: [left, middle, top] };
  let far = outer + rs;
  while (![left, middle, spots.skill].every((s, i) => apart(at(B + 6, far), s, rs + (i === 2 ? rk : rs)))) far += 2;
  return { ...spots, slots: [at(B + 6, far), left, middle] };
}
export type Spot = [right: number, bottom: number];
