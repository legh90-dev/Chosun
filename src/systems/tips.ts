import { FIRST_TIPS, type FirstTip } from '../data/guide';

/** 처음 여는 창의 한 줄 안내를 이 기기에서 보았는지. 진행 상황과 따로 저장하며, 지워져도 다시 한 번 보일 뿐이다 */
const KEY = 'chosun-rpg-tips';
export type TipId = FirstTip | 'welcome';
const IDS: readonly string[] = [...Object.keys(FIRST_TIPS), 'welcome'];

function seen(): string[] {
  const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
  return Array.isArray(saved) ? saved.filter((id) => IDS.includes(id)) : [];
}

/** 아직 보지 않았으면 true를 돌려주고 본 것으로 적는다. 저장소를 쓸 수 없으면 창을 열 때마다 나오지 않도록 보이지 않는다. */
export function firstTime(id: TipId): boolean {
  try {
    const list = seen();
    if (list.includes(id)) return false;
    localStorage.setItem(KEY, JSON.stringify([...list, id]));
    return true;
  } catch {
    return false;
  }
}
