import Phaser from 'phaser';
import { FONT } from '../ui/theme';

/** 피해량 등 떠오르는 글자. 텍스트 객체를 재사용한다. */
export class FloatingText {
  private readonly pool: Phaser.GameObjects.Text[] = [];

  constructor(private readonly scene: Phaser.Scene) {}

  show(x: number, y: number, message: string, color: string, size = 22): void {
    const text = this.pool.pop() ?? this.scene.add.text(0, 0, '', { fontFamily: FONT, fontStyle: 'bold' });
    text
      .setText(message)
      .setFontSize(size)
      .setColor(color)
      .setStroke('#1a1512', 5)
      .setOrigin(0.5)
      .setPosition(x + Phaser.Math.Between(-10, 10), y)
      .setDepth(1e6)
      .setAlpha(1)
      .setVisible(true);
    this.scene.tweens.add({
      targets: text,
      y: y - 42,
      alpha: { from: 1, to: 0, ease: 'Quad.easeIn' },
      duration: 750,
      onComplete: () => {
        text.setVisible(false);
        this.pool.push(text);
      },
    });
  }
}
