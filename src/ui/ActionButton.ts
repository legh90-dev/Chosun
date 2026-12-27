import Phaser from 'phaser';
import type { UiKey } from '../assets/manifest/ui';
import { addImage, setImage } from '../assets/textures';
import { FONT } from './theme';

/** 그림보다 이만큼 넓게 눌린다(UI 단위) */
const TOUCH_PAD = 7;

/** 둥근 그림 버튼. 누르고 있는 상태(held)와 누른 순간(onPress), 쿨타임 표시를 지원한다. */
export class ActionButton {
  private readonly image: Phaser.GameObjects.Image;
  /** 쿨타임이 있는 버튼에만 만든다 */
  private cover: Phaser.GameObjects.Graphics | null = null;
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
    const pad = scene.sys.game.device.input.touch ? TOUCH_PAD / this.baseScale : 0;
    this.image.setInteractive({ hitArea: new Phaser.Geom.Circle(w / 2, w / 2, w / 2 + pad), hitAreaCallback: Phaser.Geom.Circle.Contains, useHandCursor: true });
    const text = (size: number) =>
      scene.add.text(0, 0, '', { fontFamily: FONT, fontStyle: 'bold', fontSize: size * 2, color: '#fff3d2' }).setStroke('#120d0c', 8).setScale(0.5).setOrigin(0.5).setDepth(1);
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
    for (const o of [this.image, this.count, this.cover]) o?.setPosition(x, y);
    this.label.setPosition(x, y + this.radius - 7);
    return this;
  }

  /** 작은 화면에서 이름표를 키운다 */
  setLabelScale(scale: number): void {
    this.label.setScale(0.5 * scale);
  }

  setImage(key: UiKey, label: string): void {
    setImage(this.image, key);
    // setImage는 원래 크기로 되돌리므로 눌린 크기는 update가 다시 맞춘다.
    if (this.label.text !== label) this.label.setText(label);
  }

  /** 숨긴 단추는 눌리지도 않는다 */
  setVisible(visible: boolean): void {
    if (!visible) this.release();
    for (const o of [this.image, this.label, this.count, this.cover]) o?.setVisible(visible);
  }

  setDimmed(dimmed: boolean): void {
    this.image.setTint(dimmed ? 0x6f7488 : 0xffffff);
  }

  /** remaining/total 만큼 어둡게 덮고 남은 초를 표시한다. */
  setCooldown(remaining: number, total: number): void {
    // 눈에 보이는 만큼 바뀔 때만 다시 그린다.
    const ratio = Math.ceil(Phaser.Math.Clamp(remaining / total, 0, 1) * 60) / 60;
    if (ratio === this.lastCover) return;
    this.lastCover = ratio;
    this.cover ??= this.image.scene.add.graphics().setPosition(this.image.x, this.image.y);
    this.cover.clear();
    const seconds = ratio > 0 ? `${Math.ceil(remaining)}` : '';
    if (this.count.text !== seconds) this.count.setText(seconds);
    if (ratio === 0) return;
    const start = -Math.PI / 2;
    this.cover.fillStyle(0x07060c, 0.68).slice(0, 0, this.radius - 9, start, start + Math.PI * 2 * ratio, false).fillPath();
  }
}
