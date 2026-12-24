import type Phaser from 'phaser';
import { addImage } from '../assets/textures';
import type { Player } from '../characters/Player';
import { PLAYER, expToNext } from '../data/player';
import { Panel } from './Panel';

/** 능력치를 보여 주는 창. 열려 있는 동안에도 게임은 계속된다. */
export class CharacterPanel extends Panel {
  private readonly values: Phaser.GameObjects.Text[];

  constructor(
    scene: Phaser.Scene,
    private readonly player: Player,
  ) {
    super(scene, '캐릭터');
    const rows = ['레벨', '경험치', '최대 HP', '최대 MP', '공격력', '방어력', '치명타 확률'];
    this.box.add([addImage(scene, 'uiPortrait', -142, -60), this.text(-142, 14, '궁수', 21, '#ffe9b8').setOrigin(0.5)]);
    this.values = rows.map((label, i) => {
      const y = -112 + i * 40;
      this.box.add(this.text(-58, y, label, 18, '#b9ad97'));
      const value = this.text(196, y, '', 19, '#fff6df').setOrigin(1, 0);
      this.box.add(value);
      return value;
    });
  }

  update(): void {
    if (!this.isOpen) return;
    const { level, exp, stats } = this.player;
    const next = [
      level, `${exp} / ${expToNext(level)}`, stats.maxHp, stats.maxMp, stats.attack, stats.defense, `${Math.round(PLAYER.critChance * 100)}%`,
    ];
    next.forEach((v, i) => this.values[i].text !== `${v}` && this.values[i].setText(`${v}`));
  }
}
