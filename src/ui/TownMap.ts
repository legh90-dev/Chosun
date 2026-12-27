import type Phaser from 'phaser';
import type { NpcDef, TownDef } from '../data/town';
import { dist, type Vec2 } from '../systems/math';
import type { World } from '../systems/World';
import { NPC_ICON, iconUrl } from './icons';
import { TOWN_VIEW, facingAngle, onTownMap } from './mapMarks';
import { h } from './menu/dom';
import './townMap.css';

/** 주민이 없는 자리의 이름 */
const PLACES: readonly { name: string; pos: Vec2 }[] = [
  { name: '마을 문', pos: { x: 24.5, y: 44.5 } }, { name: '정자', pos: { x: 33.5, y: 30.5 } }, { name: '돌다리', pos: { x: 24.5, y: 34.5 } }, { name: '당산나무', pos: { x: 28.5, y: 17 } },
];
const RATIO = TOWN_VIEW.width / TOWN_VIEW.height;
/** 이보다 좁은 지도에는 주민이 아닌 곳의 이름을 넣지 않는다(CSS px) */
const SMALL = 460;
/** 주민을 고른 뒤 지도를 닫기까지의 시간(ms) */
const PICKED_MS = 260;

/** 미니맵을 누르면 게임 위에 펼쳐지는 마을 지도. 여는 동안 게임은 멈춰 있다. */
export class TownMap {
  private readonly root = h('div', { id: 'map-back' });
  private readonly view = h('div', { class: 'view', id: 'map-view' });
  private readonly list = h('div', { class: 'list' });
  private readonly note = h('span', { class: 'note', id: 'map-note' });
  private readonly halt = h('button', { id: 'map-stop', class: 'halt', onClick: () => { this.onStop(); this.render(); } }, '그만 가기');
  private readonly sheet: HTMLElement;
  /** 고른 주민을 잠깐 보여 준 뒤 닫는다 */
  private closing = 0;
  private town: TownDef | null = null;

  constructor(private readonly scene: Phaser.Scene, private readonly world: World, private readonly onToggle: (open: boolean) => void,
    /** 주민을 고르면 부른다. 갈 수 없으면 false */
    private readonly onPick: (npc: NpcDef) => boolean, private readonly onStop: () => void,
    /** 팔도 지도를 펼친다 */
    onWorld: () => void) {
    this.root.id = 'town-map';
    this.sheet = h('div', { class: 'sheet' }, h('header', {}, h('b', {}, '청운마을 지도'), this.note, this.halt, h('button', { id: 'map-world', class: 'world', onClick: onWorld }, '팔도 지도'), h('button', { id: 'map-close', class: 'close', onClick: () => this.close() }, '✕')), h('div', { class: 'body' }, this.view, this.list));
    this.sheet.querySelector('.close')!.setAttribute('aria-label', '지도 닫기');
    this.root.append(this.sheet);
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
    this.root.classList.add('open');
    // 처음 열 때 받는다. 받지 못해도 표시와 이름은 그대로 보인다.
    this.view.style.backgroundImage = 'url(assets/town-map.webp)';
    this.layout();
    this.render();
    this.onToggle(true);
  }

  close(): void {
    if (!this.isOpen) return;
    this.town = null;
    window.clearTimeout(this.closing);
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
    const high = tall ? height - 40 - head - font * 19 : height - 40 - head;
    const width = Math.floor(Math.min(wide, high * RATIO));
    this.view.style.width = `${width}px`;
    this.view.style.height = `${Math.floor(width / RATIO)}px`;
    this.view.classList.toggle('small', width < SMALL);
  }

  destroy(): void {
    this.root.remove();
  }

  private render(): void {
    const { player, heading } = this.world;
    const { npcs } = this.town!;
    const at = (pos: Vec2) => {
      const { left, top } = onTownMap(pos);
      return `left:${left.toFixed(2)}%;top:${top.toFixed(2)}%`;
    };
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
      this.halt.hidden = true;
      this.note.textContent = ok ? `${npc.role} ${npc.name}에게 갑니다` : `${npc.role}까지 가는 길이 없습니다`;
      // 걷는 것이 보이도록 지도를 닫는다. 무엇을 골랐는지는 알아볼 만큼 남겨 둔다.
      window.clearTimeout(this.closing);
      if (ok) this.closing = window.setTimeout(() => this.close(), PICKED_MS);
    };
    const mark = <T extends HTMLElement>(el: T, id: string): T => {
      el.dataset.npc = id;
      return el;
    };
    const arrow = h('img', { style: `transform:rotate(${facingAngle(player.facing).toFixed(3)}rad)` });
    arrow.src = iconUrl(this.scene, 'mapArrow');
    arrow.alt = '';
    this.view.replaceChildren(
      ...PLACES.map(({ name, pos }) => h('span', { class: 'place', style: at(pos) }, name)),
      ...npcs.map((npc) => mark(h('button', { class: `pin${npc === heading ? ' going' : ''}`, id: `pin-${npc.id}`, style: at(npc.pos), onClick: pick(npc.id) }, icon(npc), h('span', {}, npc.role)), npc.id)),
      h('div', { class: 'me', id: 'map-me', style: at(player.pos) }, h('i'), arrow, h('span', {}, '나')),
    );
    this.note.textContent = heading ? `${heading.role} ${heading.name}에게 가는 중` : '주민을 누르면 그 앞까지 걸어갑니다';
    this.halt.hidden = !heading;
    const near = [...npcs].sort((a, b) => dist(a.pos, player.pos) - dist(b.pos, player.pos));
    this.list.replaceChildren(
      ...near.map((npc) => mark(h('button', { class: npc === heading ? 'going' : '', id: `map-${npc.id}`, onClick: pick(npc.id) }, icon(npc), h('span', {}, h('b', {}, npc.role), h('small', {}, npc.name)), h('em', {}, `${Math.round(dist(npc.pos, player.pos))}칸`)), npc.id)),
    );
  }
}
