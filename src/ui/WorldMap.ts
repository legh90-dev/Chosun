import { play } from '../systems/AudioManager';
import { MONSTERS } from '../data/monsters';
import { TOWN_ID, TOWNS, isTown, placeDef, type PlaceId } from '../data/town';
import { areaLevel, areaOf, areasIn, onMap, STAGE_LABEL, viewDef, viewShape, VIEWS, type MapArea, type Point, type ViewId } from '../data/worldMap';
import { fareOf, reachOf } from '../data/fares';
import { recommendedZone, zoneAdvice, zoneDef, type ZoneId } from '../data/zones';
import { withDirection, withObject } from '../systems/text';
import type { World } from '../systems/World';
import { FIRST_TIPS } from '../data/guide';
import { firstTime } from '../systems/tips';
import { h } from './menu/dom';
import './worldMap.css';

const SVG = 'http://www.w3.org/2000/svg';
/** 가장 크게 볼 때의 너비(CSS px) */
const MOST = 1700;
const STEP = 1.45;
/** 이보다 좁은 지도에는 작은 산과 강의 이름을 넣지 않는다(글자 크기의 배수) */
const MINOR = 44;
/** 이보다 좁으면 고른 고장만 레벨을 보인다 */
const TINY = 29;
/** 마우스를 이만큼 끌면 누른 것이 아니라 지도를 민 것으로 본다(px) */
const DRAG = 6;

const svg = (tag: string, attrs: Record<string, string>): SVGElement => {
  const el = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  return el;
};

const fareText = (from: ZoneId, to: ZoneId, gold: number): string => {
  const price = fareOf(from, to);
  return `이동 비용 ${price.toLocaleString()}냥 · ${reachOf(from, to).name}${gold < price ? ` · ${(price - gold).toLocaleString()}냥 모자람` : ''}`;
};

/** 고장을 고르는 팔도 지도. 마을 지도와 달리 사람이 아니라 땅을 고른다. 여는 동안 게임은 멈춰 있다. */
export class WorldMap {
  private readonly root = h('div');
  private readonly sheet: HTMLElement;
  private readonly land = h('div', { class: 'land' });
  private readonly view = h('div', { class: 'view', id: 'world-view' }, this.land);
  private readonly info = h('div', { class: 'info', id: 'world-info' });
  private readonly note = h('span', { class: 'note' });
  private readonly tabs = h('nav');
  private opened = false;
  /** 역참에서 열었으면 삯 없이, 사냥터에서 열었으면 삯을 내고 떠난다. 마을 안에서 그냥 편 지도는 보기만 한다 */
  private way: 'free' | 'fare' | null = null;
  /** 떠날지 묻는 창 */
  private ask: HTMLElement | null = null;
  private viewId: ViewId = 'peninsula';
  private picked = '';
  /** 지도의 너비(CSS px)와, 직접 키우거나 줄였는지 */
  private width = 0;
  private zoomed = false;
  private font = 14;
  /** 마지막으로 맞춘 화면의 크기 */
  private fitted = '';
  /** 끌고 난 뒤의 클릭은 흘려보낸다 */
  private dragged = false;
  /** 처음 연 때에만 보이는 한 줄 안내 */
  private tip = false;
  /** 게임 가이드의 한 항목을 연다 */
  onGuide: ((article: string) => void) | null = null;

  constructor(private readonly world: World, private readonly onToggle: (open: boolean) => void, private readonly go: (to: PlaceId) => void,
    /** 삯을 내고 바로 떠난다 */
    private readonly ride: (to: ZoneId, price: number) => void) {
    this.root.id = 'world-map';
    const zoom = (id: string, sign: string, label: string, act: () => void) => {
      const b = h('button', { id, onClick: act }, sign);
      b.setAttribute('aria-label', label);
      return b;
    };
    this.sheet = h('div', { class: 'sheet' },
      h('header', {}, this.tabs, this.note, zoom('world-help', '?', '이동 도움말', () => this.onGuide?.('ride')), zoom('world-close', '✕', '지도 닫기', () => this.close())),
      h('div', { class: 'body' }, h('div', { class: 'frame' }, this.view, h('div', { class: 'zoom' }, zoom('world-in', '+', '크게', () => this.zoom(STEP)), zoom('world-out', '−', '작게', () => this.zoom(1 / STEP)))), this.info));
    this.root.append(this.sheet);
    this.root.addEventListener('click', (e) => e.target === this.root && this.close());
    for (const type of ['mousedown', 'touchstart']) this.root.addEventListener(type, (e) => e.stopPropagation(), { passive: true });
    this.dragging();
    document.getElementById('game')!.append(this.root);
  }

  get isOpen(): boolean {
    return this.opened;
  }

  toggle(): void {
    if (this.opened) this.close();
    else this.open();
  }

  /** canGo면 역참이다. */
  open(canGo = false): void {
    if (this.opened) return;
    this.opened = true;
    this.way = canGo ? 'free' : this.world.inTown ? null : 'fare';
    this.tip = this.way === 'fare' && firstTime('world');
    this.root.classList.add('open');
    play('ui-open');
    this.show('peninsula', areaOf(this.place).id);
    this.onToggle(true);
  }

  close(): void {
    if (!this.opened) return;
    this.opened = false;
    this.dismiss();
    this.root.classList.remove('open');
    this.onToggle(false);
  }

  /** 뒤로가기. 묻는 창이 떠 있으면 그것만 닫는다. */
  back(): void {
    if (this.ask) this.dismiss();
    else this.close();
  }

  private dismiss(): void {
    this.ask?.remove();
    this.ask = null;
  }

  destroy(): void {
    this.root.remove();
  }

  /** 가로에서는 설명을 오른쪽에, 세로에서는 아래에 둔다. fresh는 지도를 새로 펼칠 때 */
  layout(fresh = false): void {
    if (!this.opened) return;
    const { clientWidth: w, clientHeight: height } = this.root.parentElement!;
    // 자동 화질이 바뀌어도 다시 배치된다. 화면 크기가 그대로면 보던 자리를 옮기지 않는다.
    const size = `${w}x${height}`;
    if (!fresh && size === this.fitted) return;
    this.fitted = size;
    this.font = Math.min(17, Math.max(12.5, Math.min(w, height) / 44));
    this.sheet.style.fontSize = `${this.font}px`;
    this.root.classList.toggle('tall', w < height);
    // 직접 맞춘 크기도 새 화면에서 너무 작아지지 않게 한다.
    this.resize(this.zoomed ? Math.max(this.width, this.least) : this.start);
    this.center(this.area.at);
  }

  private get place(): PlaceId {
    return this.world.map.town?.id ?? this.world.zone!.id;
  }

  private get area(): MapArea {
    return areasIn(this.viewId).find((a) => a.id === this.picked)!;
  }

  private get ratio(): number {
    const { width, height } = viewShape(this.viewId);
    return width / height;
  }

  /** 지도 전체가 들어오는 너비 */
  private get least(): number {
    return Math.floor(Math.min(this.view.clientWidth, this.view.clientHeight * this.ratio));
  }

  private get start(): number {
    const { least, whole } = viewDef(this.viewId);
    return Math.max(this.least, whole ? Math.min(least * this.font, this.view.clientWidth) : least * this.font);
  }

  private show(view: ViewId, picked: string): void {
    this.viewId = view;
    this.picked = picked;
    this.zoomed = false;
    this.tabs.replaceChildren(...VIEWS.map((v) => {
      const b = h('button', { id: `world-tab-${v.id}`, class: v.id === view ? 'on' : '', onClick: () => v.id !== this.viewId && this.show(v.id, v.id === 'peninsula' ? areaOf(this.place).id : areasIn(v.id)[v.id === 'northeast' ? 1 : 0].id) }, v.name);
      b.setAttribute('aria-pressed', `${v.id === view}`);
      return b;
    }));
    this.note.textContent = this.way === 'fare' ? `가진 골드 ${this.world.player.gold.toLocaleString()}냥` : viewDef(view).note;
    this.note.classList.toggle('purse', this.way === 'fare');
    this.drawLand();
    this.drawInfo();
    this.layout(true);
  }

  private pick(id: string): void {
    if (this.dragged) return;
    this.picked = id;
    for (const el of this.land.querySelectorAll('[data-area]')) el.classList.toggle('on', el.getAttribute('data-area') === id);
    this.drawInfo();
  }

  private at(p: Point): string {
    const { left, top } = onMap(viewDef(this.viewId), p);
    return `left:${left.toFixed(2)}%;top:${top.toFixed(2)}%`;
  }

  /** 산과 강이 그려진 그림 위에 고장의 테두리, 길, 이름을 얹는다. */
  private drawLand(): void {
    const view = viewDef(this.viewId);
    const { width, height, paths } = viewShape(this.viewId);
    const areas = areasIn(this.viewId);
    const best = recommendedZone(this.world.player.level).id;
    const flat = (p: Point) => {
      const { left, top } = onMap(view, p);
      return `${((left / 100) * width).toFixed(1)} ${((top / 100) * height).toFixed(1)}`;
    };
    const art = svg('svg', { viewBox: `0 0 ${width} ${height}`, preserveAspectRatio: 'none' });
    for (const a of areas) {
      if (!paths[a.id]) continue;
      const el = svg('path', { d: paths[a.id], class: `area ${a.stage}${a.id === this.picked ? ' on' : ''}`, 'data-area': a.id });
      el.addEventListener('click', () => this.pick(a.id));
      art.append(el);
    }
    for (const l of view.lines) art.append(svg('path', { d: `M${l.via.map(flat).join('L')}`, class: `line ${l.kind}` }));
    const home = areaOf(this.place).id;
    this.land.style.backgroundImage = `url(assets/world-${this.viewId}.webp)`;
    this.land.replaceChildren(art,
      ...view.marks.map((m) => h('span', { class: `mark ${m.kind}${m.minor ? ' minor' : ''}`, style: this.at(m.at) }, m.name)),
      ...areas.flatMap((a) => (a.seat && a.kind !== 'capital' && a.id !== 'gyeonggi' ? [h('i', { class: 'seat', style: this.at(a.seat.at) })] : [])),
      ...areas.map((a) => {
        const level = areaLevel(a);
        const b = h('button', { id: `area-${a.id}`, class: `name ${a.kind} ${a.stage}${a.id === this.picked ? ' on' : ''}`, style: this.at(a.at), onClick: () => this.pick(a.id) },
          h('b', {}, a.stage === 'locked' && h('i', { class: 'lock' }), a.name),
          a.kind !== 'district' && (level || a.stage === 'locked') && h('small', {}, level ? `${level[0]}~${level[1]}` : '훗날'),
          (a.id === home || (a.kind === 'district' && a.town === this.place)) && h('em', { class: 'here' }, '나'), a.zones.includes(best) && a.id !== home && h('em', { class: 'best' }, '추천'));
        b.dataset.area = a.id;
        return b;
      }));
  }

  /** 떠나는 단추 하나. 삯을 받는 때는 누르면 먼저 묻는다. */
  private leaveButton(to: PlaceId): HTMLElement | false {
    const { world, way } = this;
    if (!way) return false;
    const alive = world.canTravel(to) === 'ok';
    if (way === 'free' || isTown(to)) {
      return h('button', { id: `go-${to}`, class: 'main', disabled: !alive, onClick: () => { this.close(); this.go(to); } }, !alive ? '지금은 못 갑니다' : way === 'free' ? '말 타고 가기' : '돌아가기');
    }
    const short = fareOf(world.zone!.id, to) - world.player.gold;
    return h('button', { id: `go-${to}`, class: 'main', disabled: !alive || short > 0, onClick: () => this.confirm(to) }, !alive ? '지금은 못 갑니다' : short > 0 ? '골드 부족' : '이동하기');
  }

  /** 삯과 남는 골드를 보여 주고 떠날지 묻는다. 누르면 창을 모두 닫으므로 두 번 떠날 수 없다. */
  private confirm(to: ZoneId): void {
    const { world } = this;
    const zone = zoneDef(to);
    const price = fareOf(world.zone!.id, to);
    const advice = zoneAdvice(zone, world.player.level);
    const line = (label: string, value: string) => h('div', { class: 'line' }, h('span', {}, label), h('b', {}, value));
    const won = (n: number) => `${n.toLocaleString()}냥`;
    this.dismiss();
    this.ask = h('div', { class: 'ask', id: 'ride-ask' }, h('div', { class: 'box' },
      h('h2', {}, `${withDirection(zone.name)} 떠날까요?`),
      line('권장 레벨', `${zone.level[0]}~${zone.level[1]} (지금 ${world.player.level})`), line('이동 비용', won(price)), line('떠난 뒤 골드', won(world.player.gold - price)),
      advice && h('p', { class: advice.danger ? 'warn' : '' }, advice.text),
      world.bosses?.active && h('p', { class: 'warn' }, `지금 떠나면 ${withObject(MONSTERS[world.bosses.active.type].name)} 놓칩니다.`),
      h('div', { class: 'buttons' }, h('button', { id: 'ride-no', class: 'wide', onClick: () => this.dismiss() }, '취소'),
        h('button', { id: 'ride-yes', class: 'main', onClick: () => { this.close(); this.ride(to, price); } }, `${won(price)} 내고 이동`))));
    this.ask.setAttribute('role', 'dialog');
    this.ask.addEventListener('click', (e) => e.target === this.ask && this.dismiss());
    this.sheet.append(this.ask);
  }

  private drawInfo(): void {
    const a = this.area;
    const { world } = this;
    const level = areaLevel(a);
    const img = h('img', { class: 'scene' });
    const art = a.kind === 'district' || a.id === 'joseon' ? 'hanyang' : a.id;
    img.src = `assets/world-scene_${art}.webp`;
    img.alt = `${a.name}의 풍경`;
    img.draggable = false;
    const row = (label: string, value: string) => h('div', { class: 'row' }, h('span', {}, label), h('b', {}, value));
    const tell = (label: string, kind: string, list: readonly string[]) => list.length > 0 && h('ul', { class: kind }, ...list.map((t) => h('li', {}, h('i', {}, label), h('span', {}, t))));
    const places: PlaceId[] = [...(a.town ? [a.town] : []), ...a.zones];
    const other = a.opens ? viewDef(a.opens) : null;
    const tip = FIRST_TIPS.world;
    this.info.replaceChildren(h('div', {},
      this.tip && h('div', { class: 'first-tip' }, h('span', {}, tip.text), h('button', { id: 'tip-more', class: 'wide', style: 'width:auto;margin:0', onClick: () => this.onGuide?.(tip.article) }, '자세히')),
      h('div', { class: 'picture' }, img, h('div', { class: 'title' }, h('h2', { id: 'world-name' }, a.name), h('span', {}, a.motto)), h('em', { class: `stage ${a.stage}` }, STAGE_LABEL[a.stage])),
      h('p', {}, a.text),
      ...places.map((to) => {
        const zone = isTown(to) ? null : zoneDef(to);
        const here = to === this.place;
        const { name } = placeDef(to);
        return h('div', { class: 'place' }, h('span', {}, h('b', {}, name), h('small', {}, zone ? `권장 레벨 ${zone.level[0]}~${zone.level[1]}` : to === TOWN_ID ? '초보 무사의 마을' : '걸어 다니는 도성 구역'),
            this.way === 'fare' && !here && h('small', { class: 'fare', id: `fare-${to}` }, isTown(to) ? '비용 없음' : fareText(world.zone!.id, to, world.player.gold)),
            this.way === 'fare' && !here && zone && h('small', { class: 'mine' }, `가진 골드 ${world.player.gold.toLocaleString()}냥`)),
          here ? h('em', {}, '지금 있는 곳') : this.leaveButton(to));
      }),
      places.length > 0 && !this.way && h('p', { class: 'hint', id: 'world-hint' }, `떠나려면 ${TOWNS.flatMap((t) => { const n = t.npcs.find((m) => m.actions.some((a) => a.do === 'world')); return n ? [`${t.name}의 ${n.role}`] : []; }).join(', ')}에게 가세요.`),
      a.stage === 'locked' && h('p', { class: 'hint' }, a.route === 'boat' ? '아직 뱃길이 열리지 않았습니다.' : '아직 길이 열리지 않았습니다.'),
      other && h('button', { id: 'world-more', class: 'wide', onClick: () => this.show(other.id, other.id === 'peninsula' ? areaOf(this.place).id : areasIn(other.id)[0].id) }, `${other.name} 펼치기`),
      level && row('권장 레벨', `${level[0]}~${level[1]}`),
      a.seat && row(a.kind === 'special' ? '으뜸 고을' : '감영', a.seat.name),
      a.land.length > 0 && row(a.kind === 'district' ? '만날 사람' : '땅의 모습', a.land.join(', ')),
      a.zones.length > 0 && row('주요 몬스터', a.zones.flatMap((z) => zoneDef(z).monsters.slice(0, a.zones.length > 1 ? 2 : 4).map((m) => MONSTERS[m.type].name)).join(', ')),
      a.zones.length > 0 && row('준보스', a.zones.map((z) => MONSTERS[zoneDef(z).midBoss.type].name).join(', ')),
      a.zones.length > 0 && row('보스', a.zones.map((z) => MONSTERS[zoneDef(z).lord.type].name).join(', ')),
      tell('사실', 'facts', a.facts), tell('창작', 'lore', a.lore), tell('예정', 'planned', a.planned),
    ));
    this.info.scrollTop = 0;
  }

  private resize(width: number): void {
    this.width = Math.round(Math.min(MOST, Math.max(this.least, width)));
    this.land.style.width = `${this.width}px`;
    this.land.style.height = `${Math.floor(this.width / this.ratio)}px`;
    this.land.classList.toggle('small', this.width < MINOR * this.font);
    this.land.classList.toggle('tiny', this.width < TINY * this.font);
  }

  /** 보고 있던 자리를 붙잡은 채 키우거나 줄인다. */
  private zoom(by: number, x = this.view.clientWidth / 2, y = this.view.clientHeight / 2): void {
    const { view, land } = this;
    const from = this.width;
    const [px, py] = [view.scrollLeft + x - land.offsetLeft, view.scrollTop + y - land.offsetTop];
    this.resize(from * by);
    this.zoomed = true;
    const k = this.width / from;
    view.scrollTo(px * k - x + land.offsetLeft, py * k - y + land.offsetTop);
  }

  private center(p: Point): void {
    const { left, top } = onMap(viewDef(this.viewId), p);
    this.view.scrollTo((left / 100) * this.land.offsetWidth - this.view.clientWidth / 2, (top / 100) * this.land.offsetHeight - this.view.clientHeight / 2);
  }

  /** 손가락 하나로 미는 것은 브라우저가 한다. 마우스로 끌기와 두 손가락으로 벌리기를 더한다. */
  private dragging(): void {
    const { view } = this;
    let from: { x: number; y: number; left: number; top: number } | null = null;
    view.addEventListener('pointerdown', (e) => {
      this.dragged = false;
      if (e.pointerType === 'mouse' && e.button === 0) from = { x: e.clientX, y: e.clientY, left: view.scrollLeft, top: view.scrollTop };
    });
    view.addEventListener('pointermove', (e) => {
      if (!from || e.pointerType !== 'mouse') return;
      if (!(e.buttons & 1)) return void (from = null);
      const [dx, dy] = [e.clientX - from.x, e.clientY - from.y];
      if (Math.hypot(dx, dy) > DRAG) this.dragged = true;
      if (this.dragged) view.scrollTo(from.left - dx, from.top - dy);
    });
    for (const type of ['pointerup', 'pointerleave']) view.addEventListener(type, () => (from = null));
    view.addEventListener('wheel', (e) => {
      e.preventDefault();
      const box = view.getBoundingClientRect();
      this.zoom(e.deltaY < 0 ? 1.15 : 1 / 1.15, e.clientX - box.left, e.clientY - box.top);
    }, { passive: false });
    let gap = 0;
    view.addEventListener('touchmove', (e) => {
      if (e.touches.length !== 2) return void (gap = 0);
      e.preventDefault();
      const [a, b] = [e.touches[0], e.touches[1]];
      const now = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
      const box = view.getBoundingClientRect();
      if (gap) this.zoom(now / gap, (a.clientX + b.clientX) / 2 - box.left, (a.clientY + b.clientY) / 2 - box.top);
      gap = now;
    }, { passive: false });
    for (const type of ['touchend', 'touchcancel']) view.addEventListener(type, () => (gap = 0));
  }
}
