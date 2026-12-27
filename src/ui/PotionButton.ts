import type Phaser from 'phaser';
import { addImage, setImage } from '../assets/textures';
import { itemDef } from '../data/items';
import { POTION_COOLDOWN, type Vital } from '../data/potions';
import type { World } from '../systems/World';
import { ActionButton } from './ActionButton';
import { itemIcon } from './icons';
import { FONT } from './theme';

/** 자동 물약을 켜고 끄는 단추. 고른 물약과 남은 수, 다시 마실 때까지의 시간을 보여 준다. */
export class PotionButton {
  private readonly button: ActionButton;
  private readonly icon: Phaser.GameObjects.Image;
  private readonly count: Phaser.GameObjects.Text;
  /** 좁은 화면에서는 이름표를 짧게 줄인다 */
  private short = false;
  private size = 1;
  private alpha = 1;
  private iconScale = 1;

  constructor(scene: Phaser.Scene, private readonly world: World, private readonly stat: Vital, onPress: () => void) {
    this.button = new ActionButton(scene, 'skEmpty', '', onPress);
    this.icon = addImage(scene, 'itHpPotion');
    this.iconScale = this.icon.scale;
    this.count = scene.add.text(0, 0, '', { fontFamily: FONT, fontStyle: 'bold', fontSize: 30, color: '#ffffff' }).setStroke('#120d0c', 8).setScale(0.5).setOrigin(1, 0.5).setDepth(1).setName(`potion-${stat}`);
  }

  setCompact(short: boolean, labelScale: number): void {
    this.short = short;
    this.button.setLabelScale(labelScale);
  }

  get radius(): number {
    return this.button.radius;
  }

  get reach(): number {
    return this.button.reach;
  }

  setSize(size: number, cssUnit: number): void {
    this.size = size;
    this.button.setSize(size, cssUnit);
  }

  setAlpha(alpha: number): void {
    this.alpha = alpha;
    this.button.setAlpha(alpha);
    this.count.setAlpha(alpha);
  }

  setPosition(x: number, y: number): void {
    this.button.setPosition(x, y);
    this.icon.setPosition(x, y - 4 * this.size);
    this.count.setPosition(x + 38 * this.size, y - 24 * this.size);
  }

  update(): void {
    const { potions, player } = this.world;
    const { on, item } = potions.config[this.stat];
    this.button.update();
    this.button.setImage('skEmpty', `${this.stat.toUpperCase()}${this.short ? '' : ' 자동'} ${on ? 'ON' : 'OFF'}`);
    this.button.setDimmed(!on);
    this.button.setCooldown(player.potionLeft[this.stat], POTION_COOLDOWN);
    const key = itemIcon(itemDef(item));
    if (this.icon.name !== key) this.iconScale = setImage(this.icon, key).scale;
    this.icon.setScale(this.iconScale * this.size).setAlpha((on ? 1 : 0.55) * this.alpha);
    const left = potions.count(this.stat);
    const text = left.toLocaleString();
    if (this.count.text !== text) this.count.setText(text).setColor(left === 0 ? '#ff8a74' : '#ffffff');
  }
}
