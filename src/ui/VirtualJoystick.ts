import Phaser from 'phaser';
import type { Vec2 } from '../systems/math';
import { COLORS } from './theme';

const BASE_R = 82;
const KNOB_R = 36;
const DEAD_ZONE = 14;

/** 화면 왼쪽 아무 곳이나 누르면 그 자리에 나타나는 가상 조이스틱 */
export class VirtualJoystick {
  private readonly base: Phaser.GameObjects.Arc;
  private readonly knob: Phaser.GameObjects.Arc;
  private pointer: Phaser.Input.Pointer | null = null;
  private home: Vec2 = { x: 0, y: 0 };

  constructor(
    scene: Phaser.Scene,
    private readonly output: Vec2,
  ) {
    this.base = scene.add.circle(0, 0, BASE_R, COLORS.ink, 0.35).setStrokeStyle(3, COLORS.frame, 0.7);
    this.knob = scene.add.circle(0, 0, KNOB_R, COLORS.frame, 0.75).setStrokeStyle(2, 0xf0e2c0, 0.8);
    scene.input.on('pointerdown', (p: Phaser.Input.Pointer, over: unknown[]) => {
      if (this.pointer || over.length > 0 || p.x > scene.scale.width * 0.5) return;
      this.pointer = p;
      this.base.setPosition(p.x, p.y);
    });
  }

  layout(height: number): void {
    this.home = { x: 150, y: height - 160 };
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
    const dx = p.x - this.base.x;
    const dy = p.y - this.base.y;
    const len = Math.hypot(dx, dy);
    const k = len > BASE_R ? BASE_R / len : 1;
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
    this.base.setPosition(this.home.x, this.home.y);
    this.knob.setPosition(this.home.x, this.home.y);
  }
}
