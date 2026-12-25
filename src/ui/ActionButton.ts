import Phaser from 'phaser';
import type { UiKey } from '../assets/manifest/ui';
import { addImage } from '../assets/textures';
import { FONT } from './theme';

/** 둥근 그림 버튼. 누르고 있는 상태(held)와 누른 순간(onPress), 쿨타임 표시를 지원한다. */
export class ActionButton {
  private readonly image: Phaser.GameObjects.Image;
  private readonly cover: Phaser.GameObjects.Graphics;
  private readonly label: Phaser.GameObjects.Text;
  private readonly count: Phaser.GameObjects.Text;
  private readonly baseScale: number;
  private readonly radius: number;
  private pointer: Phaser.Input.Pointer | null = null;
  private lastCover = -1;

  constructor(scene: Phaser.Scene, key: UiKey, label: string, onPress?: () => void) {
    this.image = addImage(scene, key);
    this.baseScale = this.image.scale;
    this.radius = this.image.displayWidth / 2;
    const w = this.image.width;
    this.image.setInteractive({ hitArea: new Phaser.Geom.Circle(w / 2, w / 2, w / 2), hitAreaCallback: Phaser.Geom.Circle.Contains, useHandCursor: true });
    this.cover = scene.add.graphics();
    const text = (size: number) =>
      scene.add.text(0, 0, '', { fontFamily: FONT, fontStyle: 'bold', fontSize: size * 2, color: '#fff3d2' }).setStroke('#120d0c', 8).setScale(0.5).setOrigin(0.5);
    this.label = text(15).setText(label);
    this.count = text(this.radius * 0.62);
    this.image.on('pointerdown', (p: Phaser.Input.Pointer) => {
      this.pointer = p;
      onPress?.();
    });
  }

  /** 매 프레임 호출한다. 손가락이 버튼 밖으로 미끄러져도 떼기 전까지는 누른 것으로 본다. */
  update(): boolean {
    if (this.pointer && !this.pointer.isDown) this.pointer = null;
    this.image.setScale(this.baseScale * (this.pointer ? 0.92 : 1));
    return this.pointer !== null;
  }

  release(): void {
    this.pointer = null;
  }

  setPosition(x: number, y: number): this {
    for (const o of [this.image, this.count, this.cover]) o.setPosition(x, y);
    this.label.setPosition(x, y + this.radius - 7);
    return this;
  }

  setImage(key: UiKey, label: string): void {
    if (this.image.texture.key !== key) this.image.setTexture(key);
    if (this.label.text !== label) this.label.setText(label);
  }

  setDimmed(dimmed: boolean): void {
    this.image.setTint(dimmed ? 0x6f7488 : 0xffffff);
  }

  /** remaining/total 만큼 어둡게 덮고 남은 초를 표시한다. */
  setCooldown(remaining: number, total: number): void {
    const ratio = Phaser.Math.Clamp(remaining / total, 0, 1);
    if (ratio === this.lastCover) return;
    this.lastCover = ratio;
    this.cover.clear();
    const seconds = ratio > 0 ? `${Math.ceil(remaining)}` : '';
    if (this.count.text !== seconds) this.count.setText(seconds);
    if (ratio === 0) return;
    const start = -Math.PI / 2;
    this.cover.fillStyle(0x07060c, 0.68).slice(0, 0, this.radius - 9, start, start + Math.PI * 2 * ratio, false).fillPath();
  }
}
