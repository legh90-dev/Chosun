import Phaser from 'phaser';
import { addImage } from '../assets/textures';
import type { Vec2 } from '../systems/math';
import { uiZoom, viewSize } from '../systems/viewport';

const RANGE = 74;
const DEAD_ZONE = 14;

/** 화면 왼쪽 아무 곳이나 누르면 그 자리에 나타나는 가상 조이스틱 */
export class VirtualJoystick {
  private readonly base: Phaser.GameObjects.Image;
  private readonly knob: Phaser.GameObjects.Image;
  private pointer: Phaser.Input.Pointer | null = null;
  private home: Vec2 = { x: 0, y: 0 };
  private size = 1;
  private alpha = 1;
  private readonly scales: [base: number, knob: number];

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly output: Vec2,
  ) {
    this.base = addImage(scene, 'uiStick').setAlpha(0.65);
    this.knob = addImage(scene, 'uiKnob').setAlpha(0.85);
    this.scales = [this.base.scale, this.knob.scale];
    scene.input.on('pointerdown', (p: Phaser.Input.Pointer, over: unknown[]) => {
      const zoom = uiZoom(scene);
      const x = p.x / zoom;
      if (this.pointer || over.length > 0 || x > viewSize(scene).width * 0.5) return;
      this.pointer = p;
      this.base.setPosition(x, p.y / zoom).setAlpha(1);
    });
  }

  /** 쉬고 있을 때 보이는 반지름(UI 단위) */
  get radius(): number {
    return this.base.displayWidth / 2;
  }

  /** 크기는 그림과 손잡이가 움직이는 폭에만 쓰인다. 걷는 빠르기는 늘 같다. */
  setSize(size: number, alpha: number): void {
    this.size = size;
    this.alpha = alpha;
    this.base.setScale(this.scales[0] * size);
    this.knob.setScale(this.scales[1] * size).setAlpha(0.85 * alpha);
    if (!this.pointer) this.base.setAlpha(0.65 * alpha);
  }

  layout(x: number, y: number): void {
    this.home = { x, y };
    if (!this.pointer) this.moveHome();
  }

  update(): void {
    const p = this.pointer;
    if (!p) return;
    // 이벤트를 놓쳐도 조이스틱이 눌린 채로 남지 않도록 매 프레임 확인한다.
    if (!p.isDown) {
      this.release();
      return;
    }
    const zoom = uiZoom(this.scene);
    // 쥔 자리도 포인터에서 읽는다. 쥔 채로 해상도가 바뀌거나 화면이 돌아가도 손가락과 함께 옮겨진다.
    this.base.setPosition(p.downX / zoom, p.downY / zoom);
    const dx = p.x / zoom - this.base.x;
    const dy = p.y / zoom - this.base.y;
    const len = Math.hypot(dx, dy);
    const range = RANGE * this.size;
    const k = len > range ? range / len : 1;
    this.knob.setPosition(this.base.x + dx * k, this.base.y + dy * k);
    const active = len > DEAD_ZONE;
    this.output.x = active ? dx / len : 0;
    this.output.y = active ? dy / len : 0;
  }

  release(): void {
    this.pointer = null;
    this.output.x = 0;
    this.output.y = 0;
    this.moveHome();
  }

  private moveHome(): void {
    this.base.setPosition(this.home.x, this.home.y).setAlpha(0.65 * this.alpha);
    this.knob.setPosition(this.home.x, this.home.y);
  }
}
