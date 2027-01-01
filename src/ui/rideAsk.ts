import { fareOf, reachOf } from '../data/fares';
import { MONSTERS } from '../data/monsters';
import { withDirection, withObject } from '../systems/text';
import { zoneAdvice, zoneDef, type ZoneId } from '../data/zones';
import type { World } from '../systems/World';
import { h } from './menu/dom';
import './rideAsk.css';

const won = (n: number) => `${n.toLocaleString()}냥`;
/** 마을에서 떠나온 사냥터로 돌아가는 것은 삯이 없다. 나머지는 지도, 메뉴, 역참 어디서 골라도 같은 값이다 */
export const rideFare = (world: World, to: ZoneId): number => (world.zone!.id === to ? 0 : fareOf(world.zone!.id, to));
/** 모자라는 골드. 넉넉하면 0 이하다 */
export const rideShort = (world: World, to: ZoneId): number => rideFare(world, to) - world.player.gold;
export function fareText(world: World, to: ZoneId): string {
  const price = rideFare(world, to);
  const short = rideShort(world, to);
  return price === 0 ? '비용 없음' : `이동 비용 ${won(price)} · ${reachOf(world.zone!.id, to).name}${short > 0 ? ` · ${won(short)} 모자람` : ''}`;
}

/** 떠날지 묻는 말. 팔도 지도, 사냥터 메뉴, 역참과 나루가 함께 쓴다 */
export function rideQuestion(world: World, to: ZoneId): { title: string; body: (Node | false | null | undefined)[]; verb: string; price: number } {
  const zone = zoneDef(to);
  const price = rideFare(world, to);
  const advice = zoneAdvice(zone, world.player.level);
  const line = (label: string, value: string) => h('div', { class: 'line' }, h('span', {}, label), h('b', {}, value));
  const boss = world.inTown ? null : world.bosses?.active;
  return { price, verb: `${won(price)} 내고 이동`, title: `${withDirection(zone.name)} 떠날까요?`, body: [
    line('권장 레벨', `${zone.level[0]}~${zone.level[1]} (지금 ${world.player.level})`), line('이동 비용', won(price)), line('떠난 뒤 골드', won(world.player.gold - price)),
    advice && h('p', { class: advice.danger ? 'warn' : '' }, advice.text),
    boss && h('p', { class: 'warn' }, `지금 떠나면 ${withObject(MONSTERS[boss.type].name)} 놓칩니다.`),
  ] };
}

/** 창 위에 겹쳐 묻는다. 바깥이나 취소를 누르면 no만 부른다 */
export function rideAsk(world: World, to: ZoneId, no: () => void, yes: (price: number) => void): HTMLElement {
  const { title, body, verb, price } = rideQuestion(world, to);
  const ask = h('div', { class: 'ride-ask', id: 'ride-ask' }, h('div', { class: 'box' }, h('h2', {}, title), ...body,
    h('div', { class: 'buttons' }, h('button', { id: 'ride-no', class: 'wide', onClick: no }, '취소'), h('button', { id: 'ride-yes', class: 'main', onClick: () => yes(price) }, verb))));
  ask.setAttribute('role', 'dialog');
  ask.addEventListener('click', (e) => e.target === ask && no());
  return ask;
}
