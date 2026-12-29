import { play } from '../systems/AudioManager';
import type Phaser from 'phaser';
import { itemDef } from '../data/items';
import { POTION_BELOW, POTION_COOLDOWN, VITALS, potionsFor, type Vital } from '../data/potions';
import type { World } from '../systems/World';
import { Panel } from './Panel';

/** 자동으로 마실 물약을 고르는 창. 게임은 멈추지 않는다. */
export class PotionPanel extends Panel {
  private readonly paints: (() => void)[] = [];

  constructor(scene: Phaser.Scene, private readonly world: World, private readonly onChange: () => void) {
    super(scene, '자동 물약');
    VITALS.forEach((stat, i) => this.addRows(stat, -106 + i * 118));
    this.box.add(this.text(0, 146, `같은 종류는 ${POTION_COOLDOWN}초에 한 번 마십니다. 캐릭터마다 따로 저장됩니다.`, 14, '#c9b894').setOrigin(0.5));
  }

  private addRows(stat: Vital, y: number): void {
    const { potions, player } = this.world;
    const row = (at: number, label: string, name: string, act: () => void, value: () => [string, string]) => {
      const text = this.text(188, at, '', 19, '#ffffff').setOrigin(1, 0.5).setName(`${name}-value`);
      const back = this.scene.add.rectangle(0, at, 404, 50, 0xffffff, 0.05).setName(name).setInteractive({ useHandCursor: true }).on('pointerdown', () => {
        act();
        play('ui-click');
        this.onChange();
        this.paint();
      });
      this.paints.push(() => {
        const [shown, color] = value();
        text.setText(shown).setColor(color);
      });
      this.box.add([back, this.text(-188, at, label, 19, '#efe3c8').setOrigin(0, 0.5), text]);
    };
    row(y, `${stat.toUpperCase()} ${Math.round(POTION_BELOW[stat] * 100)}% 이하에서 마시기`, `potion-${stat}-on`, () => potions.toggle(stat), () => (potions.config[stat].on ? ['켜짐', '#9ff0bd'] : ['꺼짐', '#a49aa0']));
    const list = potionsFor(stat);
    row(y + 54, `쓸 ${stat.toUpperCase()} 물약`, `potion-${stat}-item`, () => {
      const at = list.findIndex((p) => p.id === potions.config[stat].item);
      potions.choose(stat, list[(at + 1) % list.length].id);
    }, () => {
      const def = itemDef(potions.config[stat].item);
      const low = player.level < def.level;
      return [`${def.name} ${potions.count(stat).toLocaleString()}개${low ? ` (Lv.${def.level}부터)` : ''}`, low ? '#ff9c86' : '#ffe9b8'];
    });
  }

  private paint(): void {
    for (const p of this.paints) p();
  }

  override open(): void {
    this.paint();
    super.open();
  }
}
