import { play } from '../systems/AudioManager';
import type Phaser from 'phaser';
import { HUD_CLEAR, HUD_ITEMS, HUD_ITEM_IDS, HUD_SIZES, SIZE_LABEL, commonSize, hudConfig, resetHud, setAllSizes, setHud, setItemSize, type HudDevice } from '../systems/hud';
import { screenPlan } from '../systems/viewport';
import { h } from './menu/dom';
import './hudPanel.css';

const DEVICE_LABEL: Record<HudDevice, string> = { phone: '휴대폰', tablet: '태블릿', pc: 'PC' };

/** HUD의 크기와 투명도를 고르는 창. 뒤의 HUD가 바로 바뀌는 것을 보면서 고른다. 여는 동안 게임은 멈춰 있다. */
export class HudPanel {
  private readonly root = h('div', { id: 'hud-back' });
  private readonly body = h('div', { class: 'body' });
  isOpen = false;

  constructor(private readonly scene: Phaser.Scene, private readonly onChange: () => void, private readonly onToggle: (open: boolean) => void) {
    this.root.id = 'hud-panel';
    this.root.append(h('div', { class: 'sheet' }, h('header', {}, h('b', {}, 'HUD 조절'), h('button', { id: 'hud-close', class: 'done', onClick: () => this.close() }, '완료')), this.body));
    for (const type of ['mousedown', 'touchstart']) this.root.addEventListener(type, (e) => e.stopPropagation(), { passive: true });
    document.getElementById('game')!.append(this.root);
  }

  open(): void {
    if (this.isOpen) return;
    this.isOpen = true;
    this.root.classList.add('open');
    play('ui-open');
    this.layout();
    this.body.scrollTop = 0;
    this.onToggle(true);
  }

  close(): void {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.root.classList.remove('open');
    this.onToggle(false);
  }

  /** 창이 HUD를 되도록 가리지 않게, 가로에서는 가운데에 세로에서는 위쪽에 둔다. */
  layout(): void {
    if (!this.isOpen) return;
    const { mode } = screenPlan(this.scene);
    this.root.classList.toggle('tall', mode === 'tall');
    this.root.classList.toggle('short', mode === 'phone');
    this.render();
  }

  destroy(): void {
    this.root.remove();
  }

  private render(): void {
    const { device } = screenPlan(this.scene);
    const config = hudConfig(device);
    const change = (act: () => void) => () => {
      act();
      this.onChange();
      this.render();
    };
    const row = (label: string, id: string, options: { key: string; text: string; on: boolean; act: () => void }[]) =>
      h('div', { class: 'row' }, h('span', {}, label), h('div', { class: 'pick' }, ...options.map((o) => {
        const button = h('button', { id: `${id}-${o.key}`, class: o.on ? 'on' : '', onClick: change(o.act) }, o.text);
        button.setAttribute('aria-pressed', String(o.on));
        return button;
      })));
    const every = commonSize(config);
    this.body.replaceChildren(
      row('HUD 크기', 'hud-all', HUD_SIZES.map((s) => ({ key: s, text: SIZE_LABEL[s], on: every === s, act: () => setAllSizes(device, s) }))),
      row('투명도', 'hud-clear', HUD_CLEAR.map((c) => ({ key: String(c), text: `${c}%`, on: config.clear === c, act: () => setHud(device, { clear: c }) }))),
      ...(device === 'phone' ? [row('메뉴 단추', 'hud-fold', [{ key: 'on', text: '접기', on: config.fold, act: () => setHud(device, { fold: true }) }, { key: 'off', text: '펼쳐 두기', on: !config.fold, act: () => setHud(device, { fold: false }) }])] : []),
      h('p', {}, '하나씩 고르기'),
      ...HUD_ITEM_IDS.map((id) => row(HUD_ITEMS[id], `hud-${id}`, HUD_SIZES.map((s) => ({ key: s, text: SIZE_LABEL[s], on: config.sizes[id] === s, act: () => setItemSize(device, id, s) })))),
      h('button', { id: 'hud-reset', class: 'reset', onClick: change(() => resetHud(device)) }, '기본값으로 되돌리기'),
      h('small', {}, `이 기기의 ${DEVICE_LABEL[device]} 설정으로 저장됩니다. 단추를 줄여도 누르는 자리는 좁아지지 않습니다.`),
    );
  }
}
