import Phaser from 'phaser';
import { ACTOR_SHEETS, type ActorSheetKey, type GearKey } from '../assets/manifest';
import { FOOT_X, FOOT_Y, FRAME } from '../assets/sheetLayout';
import { addImage, animKey, isPlaceholder } from '../assets/textures';
import { groundToDir8, toScreen } from '../systems/iso';
import type { Actor, ActorAnim } from './Actor';

const BAR_W = 54;
/** 체력과 이름은 나무에 가려지지 않도록 항상 위에 그린다 */
const OVERLAY_DEPTH = 8e5;

export interface ActorViewOptions {
  /** 머리 위에 띄울 이름 그림의 텍스처 키. 있으면 체력 바도 함께 보인다 */
  nameplate?: string;
  /** 본체 위에 차례로 겹칠 장비 */
  gear?: GearKey[];
}

/** Actor 상태를 읽어 화면에 그리기만 한다. 게임 규칙은 바꾸지 않는다. */
export class ActorView {
  readonly sprite: Phaser.GameObjects.Sprite;
  private readonly gear: Phaser.GameObjects.Image[];
  private readonly shadow: Phaser.GameObjects.Image;
  private readonly shadowScale: number;
  private readonly bar: Phaser.GameObjects.Graphics | null = null;
  private readonly name: Phaser.GameObjects.Image | null = null;
  private readonly headY: number;
  private lastAnim: ActorAnim | null = null;
  private lastDir = -1;
  private lastSerial = 0;
  private lastHit = 0;
  private lastHp = -1;
  private flashUntil = 0;
  private visible = true;

  constructor(
    private readonly scene: Phaser.Scene,
    readonly actor: Actor,
    private readonly sheet: ActorSheetKey,
    options: ActorViewOptions = {},
  ) {
    const { scale, headY } = ACTOR_SHEETS[sheet];
    this.headY = headY;
    this.shadow = addImage(scene, 'actorShadow').setDepth(-1e6 + 10);
    this.shadowScale = this.shadow.scale * scale;
    this.shadow.setScale(this.shadowScale);
    this.sprite = scene.add.sprite(0, 0, sheet, 0).setOrigin(FOOT_X / FRAME, FOOT_Y / FRAME).setScale(scale);
    // 본체가 임시 그래픽이면 장비까지 이미 그려져 있으므로 겹치지 않는다.
    this.gear = (isPlaceholder(sheet) ? [] : (options.gear ?? [])).map((key) =>
      scene.add.image(0, 0, key, 0).setOrigin(FOOT_X / FRAME, FOOT_Y / FRAME).setScale(scale),
    );
    if (options.nameplate) {
      this.name = scene.add.image(0, 0, options.nameplate).setScale(0.5).setDepth(OVERLAY_DEPTH);
      this.bar = scene.add.graphics().setDepth(OVERLAY_DEPTH).setVisible(false);
    }
    this.lastHit = actor.hitSerial;
    this.update(null);
  }

  /** 애니메이션이 새로 시작됐으면 그 이름을 돌려준다. view 밖에서는 그리지 않는다. */
  update(view: Phaser.Geom.Rectangle | null): ActorAnim | null {
    const { actor, sprite } = this;
    const { x, y } = toScreen(actor.pos);
    this.setVisible(!view || (x > view.x - 110 && x < view.right + 110 && y > view.y - 40 && y < view.bottom + 170));
    sprite.setPosition(x, y).setDepth(y);
    if (!this.visible) return null;
    this.shadow.setPosition(x, y);

    const started = this.playAnimation();
    this.gear.forEach((g, i) => g.setPosition(x, y).setDepth(y + 0.1 * (i + 1)).setFrame(sprite.frame.name).setAlpha(sprite.alpha));

    const now = this.scene.time.now;
    if (actor.hitSerial !== this.lastHit) {
      this.lastHit = actor.hitSerial;
      this.flashUntil = now + 70;
      for (const s of [sprite, ...this.gear]) s.setTintFill(0xfff4e0);
    } else if (this.flashUntil && now > this.flashUntil) {
      this.flashUntil = 0;
      for (const s of [sprite, ...this.gear]) s.clearTint();
    }
    this.updateOverlay(x, y - this.headY);
    return started;
  }

  private playAnimation(): ActorAnim | null {
    const { actor, sprite } = this;
    const { anim } = actor;
    const dir = groundToDir8(actor.facing);
    const restarted = anim !== this.lastAnim || actor.animSerial !== this.lastSerial;
    if (!restarted && dir === this.lastDir) return null;
    // 방향만 바뀐 경우에는 동작을 처음부터 다시 하지 않고 이어 간다.
    const keep = restarted ? undefined : sprite.anims.currentFrame?.index;
    sprite.play(animKey(this.sheet, anim, dir));
    if (keep) sprite.anims.setCurrentFrame(sprite.anims.currentAnim!.frames[keep - 1]);
    if (anim === 'death' && this.lastAnim !== 'death') this.fadeOut();
    if (anim !== 'death' && this.lastAnim === 'death') this.restore();
    this.lastAnim = anim;
    this.lastDir = dir;
    this.lastSerial = actor.animSerial;
    return restarted ? anim : null;
  }

  private setVisible(visible: boolean): void {
    if (visible === this.visible) return;
    this.visible = visible;
    for (const o of [this.sprite, this.shadow, ...this.gear]) o.setVisible(visible);
    this.name?.setVisible(visible);
    this.bar?.setVisible(false);
    this.lastHp = -1;
    // 보이지 않는 동안에는 애니메이션 갱신도 멈춘다.
    if (visible) this.sprite.anims.resume();
    else this.sprite.anims.pause();
  }

  private updateOverlay(x: number, y: number): void {
    const { bar, name, actor } = this;
    if (!bar || !name) return;
    name.setPosition(x, y - 12).setVisible(actor.hp > 0);
    bar.setPosition(x - BAR_W / 2, y);
    if (actor.hp === this.lastHp) return;
    this.lastHp = actor.hp;
    bar.clear().setVisible(actor.hp > 0 && actor.hp < actor.maxHp);
    const w = BAR_W * (actor.hp / actor.maxHp);
    bar.fillStyle(0x0d0b0e, 0.85).fillRect(-2, -2, BAR_W + 4, 9);
    bar.lineStyle(1, 0xb08d4f, 0.9).strokeRect(-2, -2, BAR_W + 4, 9);
    bar.fillStyle(0xb3262b).fillRect(0, 0, w, 5);
    bar.fillStyle(0xff8a70, 0.7).fillRect(0, 0, w, 2);
  }

  private fadeOut(): void {
    if (!this.name) return; // 주인공은 쓰러진 모습으로 남는다.
    this.scene.tweens.add({ targets: [this.sprite, this.shadow], alpha: 0, delay: 480, duration: 400 });
  }

  private restore(): void {
    this.scene.tweens.killTweensOf([this.sprite, this.shadow]);
    this.sprite.setAlpha(1);
    this.shadow.setAlpha(1);
  }

  destroy(): void {
    this.scene.tweens.killTweensOf([this.sprite, this.shadow]);
    for (const o of [this.sprite, this.shadow, this.bar, this.name, ...this.gear]) o?.destroy();
  }
}
