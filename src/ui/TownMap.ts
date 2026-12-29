import { play } from '../systems/AudioManager';
import type Phaser from 'phaser';
import { TOWNS, townDef, wayTo, type NpcDef, type TownDef, type TownId } from '../data/town';
import { dist, type Vec2 } from '../systems/math';
import type { World } from '../systems/World';
import { NPC_ICON, iconUrl } from './icons';
import { facingAngle, fromTownMap, onTownMap } from './mapMarks';
import { withDirection } from '../systems/text';
import { h } from './menu/dom';
import './townMap.css';

const SVG = 'http://www.w3.org/2000/svg';
/** 이름을 다는 자리. 없으면 아래쪽이다 */
const SIDES = ['up', 'right', 'left'];
/** 이보다 좁은 지도에는 주민이 아닌 곳의 이름을 넣지 않는다(CSS px) */
const SMALL = 460;
/** 주민을 고른 뒤 지도를 닫기까지의 시간(ms) */
const PICKED_MS = 420;
/** 목록 위 단추의 높이(CSS px) */
const TAB = 44;

/** 미니맵을 누르면 게임 위에 펼쳐지는 마을 지도. 여는 동안 게임은 멈춰 있다. */
export class TownMap {
  private readonly root = h('div', { id: 'map-back' });
  private readonly view = h('div', { class: 'view', id: 'map-view' });
  private readonly title = h('b', { id: 'map-title' });
  private readonly list = h('div', { class: 'list' });
  /** 목록에 주민을 보일지, 걸어서 갈 다른 구역을 보일지 고르는 단추 */
  private readonly tabs = h('nav');
  private tab: 'folk' | 'district' = 'folk';
  private readonly note = h('span', { class: 'note', id: 'map-note' });
  private readonly halt = h('button', { id: 'map-stop', class: 'halt', onClick: () => { this.onStop(); this.render(); } }, '그만 가기');
  private readonly sheet: HTMLElement;
  /** 고른 주민을 잠깐 보여 준 뒤 닫는다 */
  private closing = 0;
  private town: TownDef | null = null;

  constructor(private readonly scene: Phaser.Scene, private readonly world: World, private readonly onToggle: (open: boolean) => void,
    /** 주민을 고르면 부른다. 갈 수 없으면 false */
    private readonly onPick: (npc: NpcDef) => boolean, private readonly onStop: () => void,
    /** 다른 구역을 고르면 부른다. 걸어갈 수 없으면 false */
    private readonly onJourney: (to: TownId) => boolean,
    /** 팔도 지도를 펼친다 */
    onWorld: () => void) {
    this.root.id = 'town-map';
    this.sheet = h('div', { class: 'sheet' }, h('header', {}, this.title, this.note, this.halt, h('button', { id: 'map-world', class: 'world', onClick: onWorld }, '팔도 지도'), h('button', { id: 'map-close', class: 'close', onClick: () => this.close() }, '✕')), h('div', { class: 'body' }, this.view, h('div', { class: 'side' }, this.tabs, this.list)));
    this.sheet.querySelector('.close')!.setAttribute('aria-label', '지도 닫기');
    this.root.append(this.sheet);
    this.view.addEventListener('click', (e) => this.tapGround(e));
    // 지도 바깥을 누르면 닫는다. 손을 뗀 뒤에 닫아야 같은 손짓이 게임까지 이어지지 않는다.
    this.root.addEventListener('click', (e) => e.target === this.root && this.close());
    for (const type of ['mousedown', 'touchstart']) this.root.addEventListener(type, (e) => e.stopPropagation(), { passive: true });
    document.getElementById('game')!.append(this.root);
  }

  get isOpen(): boolean {
    return this.town !== null;
  }

  toggle(): void {
    if (this.isOpen) this.close();
    else this.open();
  }

  open(): void {
    const { town } = this.world.map;
    if (!town || this.isOpen) return;
    this.town = town;
    this.tab = 'folk';
    this.root.classList.add('open');
    play('ui-open');
    // 처음 열 때 받는다. 받지 못해도 표시와 이름은 그대로 보인다.
    this.title.textContent = `${town.name} 지도`;
    this.view.style.backgroundImage = `url(assets/${town.mapArt}.webp)`;
    this.layout();
    this.render();
    this.onToggle(true);
  }

  close(): void {
    if (!this.isOpen) return;
    this.town = null;
    window.clearTimeout(this.closing);
    this.closing = 0;
    this.root.classList.remove('open');
    this.onToggle(false);
  }

  /** 지도 전체가 화면에 들어오는 가장 큰 크기로 맞춘다. 가로에서는 목록을 오른쪽에, 세로에서는 아래에 둔다. */
  layout(): void {
    if (!this.isOpen) return;
    const { clientWidth: w, clientHeight: height } = this.root.parentElement!;
    const tall = w < height;
    const font = Math.min(18, Math.max(12.5, Math.min(w, height) / 42));
    this.sheet.style.fontSize = `${font}px`;
    this.root.classList.toggle('tall', tall);
    const head = this.sheet.querySelector('header')!.offsetHeight;
    // 창의 여백과 목록이 차지하는 자리를 뺀 나머지
    const wide = tall ? w - 32 : Math.min(w - 48 - font * 14.5, 1120);
    const high = tall ? height - 48 - head - TAB - font * 19 : height - 40 - head;
    const { view } = this.town!;
    const ratio = view.width / view.height;
    const width = Math.floor(Math.min(wide, high * ratio));
    this.view.style.width = `${width}px`;
    this.view.style.height = `${Math.floor(width / ratio)}px`;
    this.view.classList.toggle('small', width < SMALL);
    this.spread();
  }

  /** 이름이 서로 겹치지 않게 표시의 아래, 위, 오른쪽, 왼쪽 가운데 가장 빈 쪽에 단다. 시설 이름은 주민 이름과 겹치면 감춘다. */
  private spread(): void {
    const box = (el: Element) => el.getBoundingClientRect();
    const over = (a: DOMRect, b: DOMRect) => Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
    const frame = box(this.view);
    const pins = [...this.view.querySelectorAll('.pin')];
    const icons = pins.map((p) => box(p.querySelector('img')!));
    const doors = [...this.view.querySelectorAll('.door')].map(box);
    const taken: DOMRect[] = [];
    // 처음 놓은 이름도 나중 것을 보고 비켜 설 수 있게 두 번 돈다
    for (let turn = 0; turn < 2; turn++) pins.forEach((pin, i) => {
      const name = pin.querySelector('span')!;
      const cost = (side: string): number => {
        pin.classList.remove(...SIDES);
        if (side) pin.classList.add(side);
        const r = box(name);
        return [...taken, ...icons].filter((_, j) => j !== i && j !== i + taken.length).concat(doors).reduce((sum, b) => sum + over(r, b), 0) + (r.width * r.height - over(r, frame)) * 4;
      };
      const costs = ['', ...SIDES].map((side) => [side, cost(side)] as const);
      cost(costs.reduce((a, b) => (b[1] < a[1] - 1 ? b : a))[0]);
      taken[i] = box(name);
    });
    for (const place of this.view.querySelectorAll('.place')) place.classList.toggle('hid', [...taken, ...icons, ...doors].some((r) => over(r, box(place)) > 0));
  }

  destroy(): void {
    this.root.remove();
  }

  /** 주민이 아닌 곳을 누르면 걷지 않는다. 막힌 자리인지, 주민을 골라야 하는지만 알려 준다. */
  private tapGround(e: MouseEvent): void {
    if ((e.target as Element).closest('[data-npc], .door')) return;
    const box = this.view.getBoundingClientRect();
    const { x, y } = fromTownMap(this.town!, (e.clientX - box.left) / box.width, (e.clientY - box.top) / box.height);
    this.note.textContent = this.world.map.collision.isOpen(Math.floor(x), Math.floor(y)) ? '주민이 없는 자리입니다. 주민을 눌러 주세요' : '갈 수 없는 자리입니다. 주민을 눌러 주세요';
  }

  /** 주민마다 걸어갈 길. 옅게 모두 그려 두고, 고르거나 가고 있는 길만 밝힌다. */
  private roads(npcs: readonly NpcDef[], heading: NpcDef | null): SVGElement {
    const art = document.createElementNS(SVG, 'svg');
    art.setAttribute('viewBox', '0 0 100 100');
    art.setAttribute('preserveAspectRatio', 'none');
    for (const npc of [...npcs].sort((a, b) => Number(a === heading) - Number(b === heading))) {
      const line = document.createElementNS(SVG, 'polyline');
      line.setAttribute('points', this.world.routeTo(npc).map((p) => { const { left, top } = onTownMap(this.town!, p); return `${left.toFixed(2)},${top.toFixed(2)}`; }).join(' '));
      line.dataset.road = npc.id;
      line.classList.toggle('on', npc === heading);
      art.append(line);
    }
    return art;
  }

  private render(): void {
    const { player, heading, bound } = this.world;
    const { npcs, places, gates, id: here } = this.town!;
    const at = (pos: Vec2) => {
      const { left, top } = onTownMap(this.town!, pos);
      return `left:${left.toFixed(2)}%;top:${top.toFixed(2)}%`;
    };
    const far = (npc: NpcDef) => Math.round(dist(npc.pos, player.pos));
    const icon = (npc: NpcDef) => {
      const img = h('img');
      img.src = iconUrl(this.scene, NPC_ICON[npc.id]);
      img.alt = '';
      img.draggable = false;
      return img;
    };
    const pick = (id: NpcDef['id']) => () => {
      const npc = npcs.find((n) => n.id === id)!;
      const ok = this.onPick(npc);
      for (const el of this.root.querySelectorAll<HTMLElement>('[data-npc]')) el.classList.toggle('on', el.dataset.npc === id);
      light(id);
      this.halt.hidden = true;
      this.note.textContent = ok ? `${npc.role} ${npc.name}에게 갑니다` : `${npc.role}까지 가는 길이 없습니다`;
      // 걷는 것이 보이도록 지도를 닫는다. 무엇을 골랐는지는 알아볼 만큼 남겨 둔다.
      window.clearTimeout(this.closing);
      if (ok) this.closing = window.setTimeout(() => this.close(), PICKED_MS);
    };
    const travel = (to: TownId) => () => {
      const ok = this.onJourney(to);
      this.halt.hidden = true;
      this.note.textContent = ok ? `${withDirection(townDef(to).name)} 걸어갑니다` : '지금은 걸어갈 수 없습니다';
      for (const el of this.root.querySelectorAll<HTMLElement>('[data-to]')) el.classList.toggle('on', el.dataset.to === to);
      window.clearTimeout(this.closing);
      if (ok) this.closing = window.setTimeout(() => this.close(), PICKED_MS);
    };
    const mark = <T extends HTMLElement>(el: T, id: string): T => {
      el.dataset.npc = id;
      return el;
    };
    /** 이 주민에게 가는 길만 밝힌다. null이면 가고 있는 길로 되돌린다 */
    const light = (id: string | null) => {
      for (const el of this.view.querySelectorAll<SVGElement>('[data-road]')) el.classList.toggle('on', el.dataset.road === (id ?? heading?.id));
    };
    const arrow = h('img', { style: `transform:rotate(${facingAngle(player.facing).toFixed(3)}rad)` });
    arrow.src = iconUrl(this.scene, 'mapArrow');
    arrow.alt = '';
    this.view.replaceChildren(
      this.roads(npcs, heading) as unknown as HTMLElement,
      ...places.map(({ name, pos, major }) => h('span', { class: `place${major ? ' major' : ''}`, style: at(pos) }, name)),
      // 다른 구역으로 난 문. 누르면 그 구역까지 걸어간다
      ...gates.flatMap(({ to, pos }) => {
        if (!to) return [];
        const { left, top } = onTownMap(this.town!, pos);
        const el = h('button', { class: `door${left > 60 ? ' east' : left < 40 ? ' west' : ''}${top > 50 ? ' low' : ''}`, id: `door-${to}`, style: at(pos), onClick: travel(to) }, h('span', {}, townDef(to).name.replace('한양 ', '')));
        el.dataset.to = to;
        return [el];
      }),
      ...npcs.map((npc) => mark(h('button', { class: `pin${npc === heading ? ' going' : ''}`, id: `pin-${npc.id}`, style: at(npc.pos), onClick: pick(npc.id) }, icon(npc), h('span', {}, npc.role, h('small', {}, ` ${far(npc)}칸`))), npc.id)),
      h('div', { class: 'me', id: 'map-me', style: at(player.pos) }, h('i'), arrow, h('span', {}, '나')),
    );
    this.spread();
    this.note.textContent = heading ? `${heading.role} ${heading.name}에게 가는 중` : bound ? `${withDirection(townDef(bound).name)} 가는 중` : '주민을 누르면 그 앞까지 걸어갑니다';
    this.halt.hidden = !heading && !bound;
    this.tabs.replaceChildren(...(['folk', 'district'] as const).map((t) => {
      const b = h('button', { id: `map-tab-${t}`, class: t === this.tab ? 'now' : '', onClick: () => { this.tab = t; this.render(); } }, t === 'folk' ? '이 구역의 주민' : '다른 구역');
      b.setAttribute('aria-pressed', `${t === this.tab}`);
      return b;
    }));
    if (this.tab === 'district') {
      const ways = TOWNS.filter((t) => t.id !== here).map((t) => ({ t, way: wayTo(here, t.id) })).filter(({ way }) => way.length > 0).sort((a, b) => a.way.length - b.way.length);
      this.list.replaceChildren(...ways.map(({ t, way }) => {
        const b = h('button', { class: t.id === bound ? 'going' : '', id: `map-to-${t.id}`, onClick: travel(t.id) }, h('span', {}, h('b', {}, t.name), h('small', {}, way.length > 1 ? `${way.slice(0, -1).map((w) => townDef(w).name.replace('한양 ', '')).join(', ')} 지나서` : '바로 이웃')), h('em', {}, '걸어가기'));
        b.dataset.to = t.id;
        return b;
      }));
      return;
    }
    const near = [...npcs].sort((a, b) => dist(a.pos, player.pos) - dist(b.pos, player.pos));
    this.list.replaceChildren(
      ...near.map((npc) => mark(h('button', { class: npc === heading ? 'going' : '', id: `map-${npc.id}`, onClick: pick(npc.id) }, icon(npc), h('span', {}, h('b', {}, npc.role), h('small', {}, npc.name)), h('em', {}, `${far(npc)}칸`)), npc.id)),
    );
    for (const el of this.root.querySelectorAll<HTMLElement>('[data-npc]')) {
      // 손가락으로 누른 뒤에도 브라우저가 마우스가 올라온 것처럼 알리므로, 정말 움직일 때만 밝힌다
      el.addEventListener('pointermove', (e) => e.pointerType === 'mouse' && !this.closing && light(el.dataset.npc!));
      el.addEventListener('pointerleave', (e) => e.pointerType === 'mouse' && !this.closing && light(null));
    }
  }
}
