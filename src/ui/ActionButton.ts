import Phaser from 'phaser';
import { COLORS, FONT } from './theme';

/** 둥근 버튼. 누르고 있는 상태(held)와 누른 순간(onPress), 쿨타임 표시를 지원한다. */
export class ActionButton {
  private readonly circle: Phaser.GameObjects.Arc;
  private readonly cover: Phaser.GameObjects.Graphics;
  private readonly label: Phaser.GameObjects.Text;
  private readonly sub: Phaser.GameObjects.Text;
  private readonly count: Phaser.GameObjects.Text;
  private pointer: Phaser.Input.Pointer | null = null;
  private lastCover = -1;

  constructor(
    scene: Phaser.Scene,
    private readonly radius: number,
    color: number,
    label: string,
    sub: string,
    onPress?: () => void,
  ) {
    const text = (size: number, fill: string) =>
      scene.add
        .text(0, 0, '', { fontFamily: FONT, fontStyle: 'bold', fontSize: size, color: fill })
        .setStroke('#17130f', 4)
        .setOrigin(0.5);
    this.circle = scene.add
      .circle(0, 0, radius, color, 0.82)
      .setStrokeStyle(4, COLORS.frame)
      .setInteractive({ useHandCursor: true });
    this.label = text(radius * 0.46, '#fff6df').setText(label);
    this.sub = text(Math.max(14, radius * 0.24), '#e8d9b4').setText(sub);
    this.cover = scene.add.graphics();
    this.count = text(radius * 0.6, '#ffffff');
    this.circle.on('pointerdown', (p: Phaser.Input.Pointer) => {
      this.pointer = p;
      onPress?.();
    });
  }

  /** 손가락이 버튼 밖으로 미끄러져도 떼기 전까지는 누른 것으로 본다. */
  get held(): boolean {
    if (this.pointer && !this.pointer.isDown) this.pointer = null;
    this.circle.setScale(this.pointer ? 0.93 : 1);
    return this.pointer !== null;
  }

  release(): void {
    this.pointer = null;
  }

  setPosition(x: number, y: number): this {
    this.circle.setPosition(x, y);
    this.label.setPosition(x, y - this.radius * 0.1);
    this.sub.setPosition(x, y + this.radius * 0.45);
    this.count.setPosition(x, y);
    this.cover.setPosition(x, y);
    return this;
  }

  setStyle(color: number, alpha: number, sub?: string): void {
    this.circle.setFillStyle(color, alpha);
    if (sub !== undefined && this.sub.text !== sub) this.sub.setText(sub);
  }

  /** remaining/total 만큼 어둡게 덮고 남은 초를 표시한다. */
  setCooldown(remaining: number, total: number): void {
    const ratio = Phaser.Math.Clamp(remaining / total, 0, 1);
    if (ratio === this.lastCover) return;
    this.lastCover = ratio;
    this.cover.clear();
    this.count.setText(ratio > 0 ? `${Math.ceil(remaining)}` : '');
    this.label.setVisible(ratio === 0);
    if (ratio === 0) return;
    const start = -Math.PI / 2;
    this.cover
      .fillStyle(0x000000, 0.6)
      .slice(0, 0, this.radius - 2, start, start + Math.PI * 2 * ratio, false)
      .fillPath();
  }
}
