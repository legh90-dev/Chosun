import { play } from '../systems/AudioManager';
import { ROUTES, ROUTE_NAME, routesBy, type RouteKind } from '../data/routes';
import { isTown, placeDef, type PlaceId } from '../data/town';
import { AREAS, areaLevel } from '../data/worldMap';
import { zoneDef, type ZoneId } from '../data/zones';
import type { World } from '../systems/World';
import { h } from './menu/dom';
import { fareText, rideAsk, rideFare, rideShort } from './rideAsk';
import './routePanel.css';

/**
 * 역참과 나루에서 떠날 고장을 고르는 화면. 갈 곳이 있는 고장은 삯을 내고 떠날 수 있고, 없는 고장은 잠겨 있다.
 * 목록은 data/routes.ts와 팔도 지도의 자료에서 나오므로 고장을 더해도 이 파일은 고치지 않는다.
 */
export class RoutePanel {
  private readonly root = h('div');
  private readonly sheet = h('div', { class: 'sheet' });
  private by: RouteKind | null = null;

  constructor(private readonly world: World, private readonly onToggle: (open: boolean) => void, private readonly go: (to: PlaceId) => void,
    /** 삯을 내고 바로 떠난다 */
    private readonly ride: (to: ZoneId, price: number, by: 'station' | 'ferry') => void) {
    this.root.id = 'route-panel';
    this.root.append(this.sheet);
    // 바깥을 누르면 닫는다. 손을 뗀 뒤에 닫아야 같은 손짓이 게임까지 이어지지 않는다.
    this.root.addEventListener('click', (e) => e.target === this.root && this.close());
    for (const type of ['mousedown', 'touchstart']) this.root.addEventListener(type, (e) => e.stopPropagation(), { passive: true });
    document.getElementById('game')!.append(this.root);
  }

  get isOpen(): boolean {
    return this.by !== null;
  }

  open(by: RouteKind): void {
    const first = !this.isOpen;
    this.by = by;
    this.root.classList.add('open');
    if (first) play('ui-open');
    this.layout();
    this.render(by);
    if (first) this.onToggle(true);
  }

  close(): void {
    if (!this.isOpen) return;
    this.by = null;
    this.root.classList.remove('open');
    this.onToggle(false);
  }

  /** 묻는 창이 있으면 그것만 닫는다 */
  back(): void {
    if (!this.dismiss()) this.close();
  }

  private dismiss(): boolean {
    const ask = this.sheet.querySelector('.ride-ask');
    ask?.remove();
    return ask !== null;
  }

  layout(): void {
    if (!this.isOpen) return;
    const { clientWidth: w, clientHeight: height } = this.root.parentElement!;
    this.sheet.style.fontSize = `${Math.min(17, Math.max(12.5, Math.min(w, height) / 44))}px`;
    this.root.classList.toggle('tall', w < height);
  }

  destroy(): void {
    this.root.remove();
  }

  private render(by: RouteKind): void {
    const { go, note } = ROUTE_NAME[by];
    const close = h('button', { id: 'route-close', class: 'close', onClick: () => this.close() }, '✕');
    close.setAttribute('aria-label', '닫기');
    this.sheet.replaceChildren(
      h('header', {}, ...(Object.keys(ROUTE_NAME) as RouteKind[]).map((k) => {
        const tab = h('button', { id: `route-tab-${k}`, class: `tab${k === by ? ' on' : ''}`, onClick: () => this.open(k) }, k === 'horse' ? '역참 · 말' : '나루 · 배');
        tab.setAttribute('aria-pressed', `${k === by}`);
        return tab;
      }), h('span', { class: 'note' }, note), close),
      h('div', { class: 'cards' }, ...routesBy(by).map((r) => this.card(r, go))),
    );
  }

  private card({ area: id, way }: (typeof ROUTES)[number], go: string): HTMLElement {
    const area = AREAS.find((a) => a.id === id)!;
    const places: PlaceId[] = [...(area.town ? [area.town] : []), ...area.zones];
    const level = areaLevel(area);
    const img = h('img');
    img.src = `assets/world-scene_${id}.webp`;
    img.alt = '';
    img.draggable = false;
    const locked = places.length === 0;
    return h('section', { id: `route-${id}`, class: locked ? 'locked' : '' },
      h('div', { class: 'picture' }, img, h('b', {}, area.name), h('em', {}, locked ? '준비 중' : level ? `레벨 ${level[0]}~${level[1]}` : '')),
      h('p', {}, locked ? `${way} 떠납니다. 아직 길이 열리지 않았습니다.` : way),
      ...places.map((to) => {
        const { world } = this;
        const off = world.canTravel(to) !== 'ok';
        if (isTown(to) || rideFare(world, to) === 0) return h('button', { id: `route-go-${to}`, disabled: off, onClick: () => { this.close(); this.go(to); } }, placeDef(to).name, h('small', {}, off ? '지금은 못 갑니다' : isTown(to) ? `${go} · 마을` : '돌아가기 · 비용 없음'));
        return h('button', { id: `route-go-${to}`, disabled: off || rideShort(world, to) > 0, onClick: () => this.sheet.append(rideAsk(world, to, () => this.dismiss(), (price) => { const way = this.by === 'boat' ? 'ferry' : 'station'; this.close(); this.ride(to, price, way); })) }, placeDef(to).name,
          h('small', {}, off ? '지금은 못 갑니다' : `${go} · 레벨 ${zoneDef(to).level[0]}~${zoneDef(to).level[1]}`), h('small', { class: 'fare' }, fareText(world, to)));
      }),
      locked && h('button', { id: `route-lock-${id}`, class: 'lock', disabled: true }, '준비 중'));
  }
}
