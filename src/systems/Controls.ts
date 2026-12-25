import Phaser from 'phaser';
import { screenInputToGround8 } from './iso';
import type { Vec2 } from './math';
import type { PlayerIntent } from './World';

/** 화면 UI(조이스틱, 버튼)가 값을 써 넣는 상태 */
export interface TouchState {
  stick: Vec2;
  attack: boolean;
}

type KeyName = 'up' | 'down' | 'left' | 'right' | 'w' | 'a' | 's' | 'd' | 'space' | 'j';

/** 키보드와 터치 입력을 하나의 PlayerIntent로 합친다. */
export class Controls {
  readonly touch: TouchState = { stick: { x: 0, y: 0 }, attack: false };
  private skillQueued = false;
  private slotQueued: number | null = null;
  private readonly keys: Record<KeyName, Phaser.Input.Keyboard.Key> | null;

  constructor(scene: Phaser.Scene, onToggleAuto: () => void) {
    const kb = scene.input.keyboard;
    this.keys = kb
      ? (kb.addKeys({
          up: 'UP', down: 'DOWN', left: 'LEFT', right: 'RIGHT',
          w: 'W', a: 'A', s: 'S', d: 'D', space: 'SPACE', j: 'J',
        }) as Record<KeyName, Phaser.Input.Keyboard.Key>)
      : null;
    for (const key of ['K', 'ONE']) kb?.on(`keydown-${key}`, (e: KeyboardEvent) => !e.repeat && this.pressSkill());
    ['TWO', 'THREE', 'FOUR'].forEach((key, i) => kb?.on(`keydown-${key}`, (e: KeyboardEvent) => !e.repeat && this.pressSlot(i)));
    kb?.on('keydown-Q', (e: KeyboardEvent) => !e.repeat && onToggleAuto());
  }

  pressSkill(): void {
    this.skillQueued = true;
  }

  pressSlot(slot: number): void {
    this.slotQueued = slot;
  }

  /** 이번 프레임의 조작을 읽는다. 스킬 입력은 한 번만 전달된다. */
  read(): PlayerIntent {
    const k = this.keys;
    let input = this.touch.stick;
    let attack = this.touch.attack;
    if (k) {
      const x = Number(k.right.isDown || k.d.isDown) - Number(k.left.isDown || k.a.isDown);
      const y = Number(k.down.isDown || k.s.isDown) - Number(k.up.isDown || k.w.isDown);
      if (x !== 0 || y !== 0) input = { x, y };
      attack = attack || k.space.isDown || k.j.isDown;
    }
    const skill = this.skillQueued;
    const slot = this.slotQueued;
    this.skillQueued = false;
    this.slotQueued = null;
    return { move: screenInputToGround8(input), attack, skill, slot };
  }
}
