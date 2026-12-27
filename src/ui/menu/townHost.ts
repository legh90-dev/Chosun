import type { ItemStack } from '../../characters/Inventory';
import type { UiKey } from '../../assets/manifest/ui';
import { GRADES, itemDef, type ItemDef } from '../../data/items';
import type { TownServices } from '../../systems/localTown';
import type { World } from '../../systems/World';
import { itemIcon } from '../icons';
import { h } from './dom';

/** 마을의 화면(강화, 보따리상, 게시판)이 메뉴에서 빌려 쓰는 것 */
export interface TownHost {
  world: World;
  town: TownServices;
  img(key: UiKey): HTMLElement;
  head(def: ItemDef, enhancementLevel?: number): HTMLElement[];
  details(def: ItemDef, stack: ItemStack): HTMLElement[];
  say(message: string): void;
  render(): void;
  confirm(title: string, body: (Node | string | null | false)[], verb: string, act: () => void): void;
  counter(max: number, first: number, changed: (count: number) => void): { row: HTMLElement | false; count: () => number };
  search(id: string, label: string, input: (text: string) => void): HTMLInputElement;
  /** 랭킹 화면. 온라인이 아니면 null */
  ranking: { view(): HTMLElement[]; show(): void } | null;
}

/** 칸의 왼쪽 위에 붙는 강화 단계 */
export const plusMark = (level: number): HTMLElement | false => level > 0 && h('u', { class: `plus${level >= 7 ? ' high' : ''}` }, `+${level}`);
/** 아이템 한 칸 */
export function itemCell(host: Pick<TownHost, 'img'>, id: string, stack: ItemStack, on: boolean, act: () => void): HTMLElement {
  const def = itemDef(stack.itemId);
  return h('button', { id, class: `cell${on ? ' on' : ''}`, style: `--grade:${GRADES[def.grade].color}`, onClick: act }, host.img(itemIcon(def)), plusMark(stack.enhancementLevel), stack.count > 1 && h('i', {}, stack.count.toLocaleString()));
}
export const codeOf = (e: unknown): string => (e as { code?: string } | null)?.code ?? 'server';
