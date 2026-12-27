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

const handled = new WeakSet<KeyboardEvent>();
/**
 * 키를 누른 순간에 한 번만 부른다. Phaser는 키 이벤트가 올 때마다 그 프레임에 쌓인 것을 처음부터 다시 전하므로,
 * 그대로 받으면 켜고 끄는 단축키가 켜지자마자 꺼진다. 한 키에는 이것을 한 번만 건다.
 */
export function onKey(scene: Phaser.Scene, key: string, act: () => void): void {
  scene.input.keyboard?.on(`keydown-${key}`, (e: KeyboardEvent) => {
    if (e.repeat || handled.has(e)) return;
    handled.add(e);
    act();
  });
}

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
    for (const key of ['K', 'ONE']) onKey(scene, key, () => this.pressSkill());
    ['TWO', 'THREE', 'FOUR'].forEach((key, i) => onKey(scene, key, () => this.pressSlot(i)));
    onKey(scene, 'Q', onToggleAuto);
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
