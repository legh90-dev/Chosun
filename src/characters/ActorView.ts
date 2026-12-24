import Phaser from 'phaser';
import type { ActorSheetKey } from '../assets/manifest';
import { FOOT_X, FOOT_Y, FRAME } from '../assets/sheetLayout';
import { animKey } from '../assets/textures';
import { groundToDir8, toScreen } from '../systems/iso';
import type { Actor, ActorAnim } from './Actor';

const BAR_W = 44;

/** Actor 상태를 읽어 화면에 그리기만 한다. 게임 규칙은 바꾸지 않는다. */
export class ActorView {
  readonly sprite: Phaser.GameObjects.Sprite;
  private readonly shadow: Phaser.GameObjects.Image;
  private readonly bar: Phaser.GameObjects.Graphics | null;
  private lastAnim: ActorAnim | null = null;
  private lastDir = -1;
  private lastSerial = 0;
  private lastHit = 0;
  private lastHp = -1;
  private flashUntil = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    readonly actor: Actor,
    private readonly sheet: ActorSheetKey,
    showHpBar: boolean,
  ) {
    this.shadow = scene.add.image(0, 0, 'actorShadow').setDepth(-1e6 + 1);
    this.sprite = scene.add.sprite(0, 0, sheet, 0).setOrigin(FOOT_X / FRAME, FOOT_Y / FRAME);
    this.bar = showHpBar ? scene.add.graphics().setVisible(false) : null;
    this.lastHit = actor.hitSerial;
    this.update();
  }

  update(): void {
    const { actor, sprite } = this;
    const { x, y } = toScreen(actor.pos);
    sprite.setPosition(x, y).setDepth(y);
    this.shadow.setPosition(x, y);

    const { anim } = actor;
    const dir = groundToDir8(actor.facing);
    if (anim !== this.lastAnim || dir !== this.lastDir || actor.animSerial !== this.lastSerial) {
      // 걷다가 방향만 바뀐 경우에는 발걸음 프레임을 이어 간다.
      const keepFrame = anim === this.lastAnim && anim === 'walk' ? sprite.anims.currentFrame?.index : undefined;
      sprite.play(animKey(this.sheet, anim, dir));
      if (keepFrame) sprite.anims.setCurrentFrame(sprite.anims.currentAnim!.frames[keepFrame - 1]);
      if (anim === 'death' && this.lastAnim !== 'death') this.fadeOut();
      if (anim !== 'death' && this.lastAnim === 'death') this.restore();
      this.lastAnim = anim;
      this.lastDir = dir;
      this.lastSerial = actor.animSerial;
    }

    const now = this.scene.time.now;
    if (actor.hitSerial !== this.lastHit) {
      this.lastHit = actor.hitSerial;
      this.flashUntil = now + 80;
      sprite.setTintFill(0xffffff);
    } else if (this.flashUntil && now > this.flashUntil) {
      this.flashUntil = 0;
      sprite.clearTint();
    }
    this.updateBar(x, y);
  }

  private updateBar(x: number, y: number): void {
    const { bar, actor } = this;
    if (!bar) return;
    bar.setPosition(x - BAR_W / 2, y - 86).setDepth(y + 1);
    if (actor.hp === this.lastHp) return;
    this.lastHp = actor.hp;
    bar.clear().setVisible(actor.hp > 0 && actor.hp < actor.maxHp);
    bar.fillStyle(0x14110f, 0.8).fillRect(-1, -1, BAR_W + 2, 7);
    bar.fillStyle(0xd3453b).fillRect(0, 0, BAR_W * (actor.hp / actor.maxHp), 5);
  }

  private fadeOut(): void {
    if (!this.bar) return; // 주인공은 쓰러진 모습으로 남는다.
    this.scene.tweens.add({ targets: [this.sprite, this.shadow], alpha: 0, delay: 450, duration: 400 });
  }

  private restore(): void {
    this.scene.tweens.killTweensOf([this.sprite, this.shadow]);
    this.sprite.setAlpha(1);
    this.shadow.setAlpha(1);
  }

  destroy(): void {
    this.scene.tweens.killTweensOf([this.sprite, this.shadow]);
    this.sprite.destroy();
    this.shadow.destroy();
    this.bar?.destroy();
  }
}
