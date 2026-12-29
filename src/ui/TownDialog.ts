import { play } from '../systems/AudioManager';
import type Phaser from 'phaser';
import { npcKey } from '../assets/manifest/town';
import { REQUESTS } from '../data/requests';
import type { RouteKind } from '../data/routes';
import { NEWS, type NpcDef, type NpcId, type PlaceId, type TownAction } from '../data/town';
import { dist } from '../systems/math';
import { withDirection } from '../systems/text';
import type { World } from '../systems/World';
import { iconUrl } from './icons';
import { h } from './menu/dom';
import type { GameMenu } from './menu/GameMenu';
import './townDialog.css';

/** 이보다 멀어지면 이야기를 마친다(칸) */
const LEAVE_RANGE = 3.4;

/** 마을 주민과 나누는 이야기 창. 주민마다 할 수 있는 일을 단추로 보여 준다. */
export class TownDialog {
  private readonly root = h('div');
  private npc: NpcDef | null = null;
  /** 연 화면 프레임. 여는 터치가 곧바로 닫기로 처리되지 않게 한다 */
  openedFrame = -1;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly world: World,
    private readonly menu: GameMenu,
    private readonly go: (to: PlaceId) => void,
    private readonly toast: (message: string, color: string) => void,
    /** 떠날 곳을 고르는 팔도 지도를 편다 */
    private readonly openWorld: () => void,
    /** 다른 주민 앞까지 걸어간다 */
    private readonly guide: (id: NpcId) => void,
    /** 말이나 배로 떠날 고장을 고르는 화면을 편다 */
    private readonly openRoutes: (by: RouteKind) => void,
  ) {
    this.root.id = 'town-dialog';
    document.getElementById('game')!.append(this.root);
    // 창에 가려진 조작 단추까지 눌리지 않게 한다.
    for (const type of ['mousedown', 'touchstart']) this.root.addEventListener(type, (e) => e.stopPropagation(), { passive: true });
  }

  get isOpen(): boolean {
    return this.npc !== null;
  }

  open(npc: NpcDef): void {
    this.npc = npc;
    this.openedFrame = this.scene.game.loop.frame;
    this.root.classList.add('open');
    play('ui-open');
    this.layout();
    this.render(h('p', { id: 'talk-text' }, npc.greeting));
  }

  close(): void {
    this.npc = null;
    this.root.classList.remove('open');
  }

  /** 매 프레임 호출한다. 자리를 떠나면 창을 닫는다. */
  update(): void {
    if (this.npc && (!this.world.inTown || dist(this.npc.pos, this.world.player.pos) > LEAVE_RANGE)) this.close();
  }

  layout(): void {
    const { clientWidth: w, clientHeight: height } = this.root.parentElement!;
    const k = Math.min(1.8, Math.max(0.72, Math.min(height / 720, w < height ? w / 480 : Infinity)));
    this.root.style.width = `${Math.min(720, (w / k) * 0.94)}px`;
    this.root.style.maxHeight = `${(height / k) * 0.9}px`;
    this.root.style.transform = `translateX(-50%) scale(${k})`;
  }

  destroy(): void {
    this.root.remove();
  }

  private render(...body: HTMLElement[]): void {
    const npc = this.npc!;
    const face = h('img');
    face.src = iconUrl(this.scene, npcKey(npc.id, 0));
    face.alt = '';
    face.draggable = false;
    this.root.replaceChildren(
      h('div', { class: 'face' }, face),
      h('div', { class: 'talk' },
        h('div', { class: 'who' }, h('b', {}, npc.name), h('small', {}, npc.role), h('button', { id: 'talk-close', class: 'close', onClick: () => this.close() }, '✕')),
        h('div', { class: 'words' }, ...body),
        h('div', { class: 'choices' }, ...npc.actions.map((a, i) => this.choice(a, i)), ...npc.planned.map((name) => h('button', { class: 'planned', disabled: true }, name, h('small', {}, '준비 중'))))),
    );
  }

  private choice(action: TownAction, i: number): HTMLElement {
    const button = (label: string, act: () => void, off = '') => h('button', { id: `talk-${i}`, class: i === 0 ? 'main' : '', disabled: off !== '', onClick: act }, label, off !== '' && h('small', {}, off));
    const { player } = this.world;
    switch (action.do) {
      case 'talk': return button(action.label, () => this.render(h('p', { id: 'talk-text' }, action.text)));
      case 'news': return button('소식 읽기', () => this.render(...NEWS.map((n) => h('div', { class: 'news' }, h('b', {}, n.title), h('p', {}, n.text)))));
      case 'menu': return button(action.label, () => this.show(() => this.menu.open(action.tab)), this.menu.has(action.tab) ? '' : '온라인 게임에서만');
      case 'shop': return button(action.label, () => this.show(() => this.menu.openShop(action.tab)));
      case 'world': return button('팔도 지도에서 고르기', () => this.show(this.openWorld));
      case 'return': {
        const { id, name } = this.world.zone!;
        return button(`${withDirection(name)} 돌아가기`, () => this.show(() => this.go(id)));
      }
      case 'go': return button(action.label, () => this.show(() => this.go(action.to)));
      case 'guide': return button(action.label, () => this.show(() => this.guide(action.npc)));
      case 'routes': return button(action.label, () => this.show(() => this.openRoutes(action.by)));
      case 'request': {
        const { id, title, text, task } = REQUESTS[action.id];
        return button(`의뢰 듣기: ${title}`, () => this.render(h('div', { class: 'request', id: 'talk-request' }, h('b', {}, title), h('p', { id: 'talk-text' }, text), h('p', { class: 'task' }, `할 일: ${task}`), h('button', { id: `accept-${id}`, class: 'planned', disabled: true }, '의뢰 받기', h('small', {}, '준비 중')))));
      }
      case 'rest': return button('쉬어 가기', () => {
        this.world.rest();
        this.toast('푹 쉬어 HP와 MP가 가득 찼습니다', '#a6f28a');
        this.render(h('p', { id: 'talk-text' }, '안색이 한결 좋아졌네. 또 들러요.'));
      }, player.alive ? '' : '쓰러져 있습니다');
    }
  }

  private show(act: () => void): void {
    this.close();
    act();
  }
}
