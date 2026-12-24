import Phaser from 'phaser';
import { COLORS, FONT } from './theme';

/** 수치가 함께 표시되는 가로 막대(HP, MP, 경험치) */
export class StatBar {
  private readonly back: Phaser.GameObjects.Graphics;
  private readonly fill: Phaser.GameObjects.Graphics;
  private readonly text: Phaser.GameObjects.Text;
  private last = '';
  /** 막대가 줄어들 때 뒤따라오는 밝은 자국의 비율 */
  private trail = 0;
  private lastMax = 0;

  constructor(
    scene: Phaser.Scene,
    private readonly x: number,
    private readonly y: number,
    private readonly width: number,
    private readonly height: number,
    private readonly colors: readonly [number, number],
    private readonly label: string,
  ) {
    this.back = scene.add.graphics();
    this.back.fillStyle(COLORS.ink, 0.9).fillRect(x - 2, y - 2, width + 4, height + 4);
    this.back.lineStyle(1, COLORS.frame, 0.7).strokeRect(x - 2, y - 2, width + 4, height + 4);
    this.fill = scene.add.graphics();
    this.text = scene.add
      .text(x + width / 2, y + height / 2, '', { fontFamily: FONT, fontStyle: 'bold', fontSize: Math.max(12, Math.round(height * 0.72)) * 2, color: '#ffffff' })
      .setStroke('#100d12', 6)
      .setScale(0.5)
      .setOrigin(0.5);
  }

  update(value: number, max: number): void {
    const ratio = Phaser.Math.Clamp(value / max, 0, 1);
    if (max !== this.lastMax) this.trail = ratio; // 레벨이 올라 최대치가 바뀌면 자국을 남기지 않는다
    this.lastMax = max;
    this.trail = ratio >= this.trail ? ratio : Math.max(ratio, this.trail - 0.012);
    const key = `${ratio.toFixed(3)},${this.trail.toFixed(3)},${Math.ceil(value)},${max}`;
    if (key === this.last) return;
    this.last = key;
    const { x, y, width, height, fill } = this;
    fill.clear();
    if (this.trail > ratio) fill.fillStyle(0xfff0d0, 0.75).fillRect(x, y, width * this.trail, height);
    const [light, dark] = this.colors;
    fill.fillGradientStyle(light, light, dark, dark, 1).fillRect(x, y, width * ratio, height);
    fill.fillStyle(0xffffff, 0.24).fillRect(x, y + 1, width * ratio, height * 0.28);
    const label = `${this.label}  ${Math.ceil(value)} / ${max}`;
    if (this.text.text !== label) this.text.setText(label);
  }
}
