import Phaser from 'phaser';
import { addRect } from '../assets/textures';
import { COLORS, FONT } from './theme';

/** 수치가 함께 표시되는 가로 막대(HP, MP, 경험치) */
export class StatBar {
  private readonly trailBar: Phaser.GameObjects.Image;
  private readonly fill: Phaser.GameObjects.Image;
  private readonly shine: Phaser.GameObjects.Image;
  private readonly text: Phaser.GameObjects.Text;
  private lastRatio = -1;
  private lastTrail = -1;
  private lastValue = -1;
  private lastMax = 0;
  /** 막대가 줄어들 때 뒤따라오는 밝은 자국의 비율 */
  private trail = 0;

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    private readonly width: number,
    private readonly height: number,
    [light, dark]: readonly [number, number],
    private readonly label: string,
  ) {
    addRect(scene, x - 3, y - 3, width + 6, height + 6, COLORS.frame, 0.7);
    addRect(scene, x - 2, y - 2, width + 4, height + 4, COLORS.ink);
    this.trailBar = addRect(scene, x, y, width, height, 0xfff0d0, 0.75);
    this.fill = addRect(scene, x, y, width, height, light).setTint(light, light, dark, dark);
    this.shine = addRect(scene, x, y + 1, width, height * 0.28, 0xffffff, 0.24);
    this.text = scene.add
      .text(x + width / 2, y + height / 2, '', { fontFamily: FONT, fontStyle: 'bold', fontSize: Math.max(12, Math.round(height * 0.72)) * 2, color: '#ffffff' })
      .setStroke('#100d12', 6)
      .setScale(0.5)
      .setOrigin(0.5)
      .setDepth(1); // 글자를 뒤로 모으면 막대 그림이 한 번에 그려진다
  }

  /** 더 채울 것이 없을 때 수 대신 글자를 보여 준다. */
  showFull(text: string): void {
    this.update(1, 1);
    if (this.text.text !== `${this.label}  ${text}`) this.text.setText(`${this.label}  ${text}`);
  }

  update(value: number, max: number): void {
    const ratio = Phaser.Math.Clamp(value / max, 0, 1);
    const shown = Math.ceil(value);
    const maxChanged = max !== this.lastMax;
    if (maxChanged) this.trail = ratio; // 레벨이 올라 최대치가 바뀌면 자국을 남기지 않는다
    if (maxChanged || shown !== this.lastValue) {
      this.lastMax = max;
      this.lastValue = shown;
      this.text.setText(`${this.label}  ${shown} / ${max}`);
    }
    this.trail = Math.max(ratio, this.trail - 0.012);
    if (ratio === this.lastRatio && this.trail === this.lastTrail) return;
    this.lastRatio = ratio;
    this.lastTrail = this.trail;
    const w = this.width * ratio;
    this.trailBar.setVisible(this.trail > ratio).setDisplaySize(this.width * this.trail, this.height);
    this.fill.setVisible(ratio > 0).setDisplaySize(w, this.height);
    this.shine.setVisible(ratio > 0).setDisplaySize(w, this.height * 0.28);
  }
}
