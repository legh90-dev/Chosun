import Phaser from 'phaser';
import { COLORS, FONT } from './theme';

/** 수치가 함께 표시되는 가로 막대(HP, MP, 경험치) */
export class StatBar {
  private readonly g: Phaser.GameObjects.Graphics;
  private readonly text: Phaser.GameObjects.Text;
  private last = '';

  constructor(
    scene: Phaser.Scene,
    private readonly color: number,
    private readonly height: number,
    private readonly label: string,
  ) {
    this.g = scene.add.graphics();
    this.text = scene.add
      .text(0, 0, '', { fontFamily: FONT, fontStyle: 'bold', fontSize: Math.round(height * 0.68), color: '#ffffff' })
      .setStroke('#17130f', 4)
      .setOrigin(0.5);
  }

  update(x: number, y: number, width: number, value: number, max: number): void {
    const shown = Math.ceil(value);
    const key = `${x},${y},${width},${value.toFixed(1)},${max}`;
    if (key === this.last) return;
    this.last = key;
    const ratio = Phaser.Math.Clamp(value / max, 0, 1);
    this.g.clear();
    this.g.fillStyle(COLORS.ink, 0.78).fillRect(x - 2, y - 2, width + 4, this.height + 4);
    this.g.fillStyle(this.color).fillRect(x, y, width * ratio, this.height);
    this.g.fillStyle(0xffffff, 0.16).fillRect(x, y, width * ratio, this.height * 0.4);
    this.text.setText(`${this.label} ${shown} / ${max}`).setPosition(x + width / 2, y + this.height / 2);
  }
}
