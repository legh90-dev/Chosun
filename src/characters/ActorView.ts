import Phaser from 'phaser';
import { ACTOR_SHEETS, type ActorSheetKey, type GearKey } from '../assets/manifest';
import { FOOT_X, FOOT_Y, FRAME } from '../assets/sheetLayout';
import { addImage, addRect, animKey, cellScale, drawnDir, frameName, isPlaceholder, sheetRef } from '../assets/textures';
import { groundToDir8, toScreen } from '../systems/iso';
import type { Actor, ActorAnim } from './Actor';

const BAR_W = 54;
/** 이름과 숫자를 모아 둔 글자 텍스처 */
export const GLYPHS = 'glyphs';
/** 체력과 이름은 나무에 가려지지 않도록 항상 위에 그린다 */
const OVERLAY_DEPTH = 8e5;
/** 숨은 몬스터의 진하기. 눈여겨보면 알아챌 수 있는 정도다 */
const HIDDEN_ALPHA = 0.3;

export interface ActorViewOptions {
  /** 머리 위에 띄울 이름 그림(글자 텍스처의 칸 이름). 있으면 체력 바도 함께 보인다 */
  nameplate?: string;
  /** 본체 위에 차례로 겹칠 장비 */
  gear?: GearKey[];
  /** 몸 뒤에서 일렁이는 빛의 색. 준보스와 보스에게만 있으며, 체력은 화면 위쪽의 전용 막대에 보인다 */
  glow?: number;
  /** 칸을 스스로 정하는 그림(플레이어). 애니메이션을 재생하지 않는다 */
  manual?: boolean;
}

/** Actor 상태를 읽어 화면에 그리기만 한다. 게임 규칙은 바꾸지 않는다. */
export class ActorView {
  readonly sprite: Phaser.GameObjects.Sprite;
  private gear: { key: GearKey; image: Phaser.GameObjects.Image }[] = [];
  /** 본체와 장비. 색과 표시 여부를 함께 바꾼다 */
  private body: (Phaser.GameObjects.Sprite | Phaser.GameObjects.Image)[];
  /** 본체 말고 함께 물들고 사라지는 조각 */
  private extra: Phaser.GameObjects.Image[] = [];
  private readonly shadow: Phaser.GameObjects.Image;
  private readonly shadowScale: number;
  private readonly scale: number;
  private readonly glow: Phaser.GameObjects.Image | null = null;
  /** 체력 바: 테두리, 바탕, 채움 */
  private readonly bar: Phaser.GameObjects.Image[] = [];
  private barShown = false;
  private lastFrame: Phaser.Textures.Frame | null = null;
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
    protected readonly scene: Phaser.Scene,
    readonly actor: Actor,
    private readonly sheet: ActorSheetKey,
    options: ActorViewOptions = {},
  ) {
    const { scale, headY } = ACTOR_SHEETS[sheet];
    this.headY = headY;
    this.shadow = addImage(scene, 'actorShadow').setDepth(-1e6 + 10);
    this.shadowScale = this.shadow.scale * scale;
    this.shadow.setScale(this.shadowScale);
    this.scale = scale;
    this.sprite = this.fit(scene.add.sprite(0, 0, ...sheetRef(sheet, 0)));
    this.body = [this.sprite];
    this.setGear(options.gear ?? []);
    if (options.glow !== undefined) this.glow = addImage(scene, 'glow').setTint(options.glow).setBlendMode(Phaser.BlendModes.ADD);
    if (options.nameplate) {
      this.name = scene.add.image(0, 0, GLYPHS, options.nameplate).setScale(0.5).setDepth(OVERLAY_DEPTH + 1);
      this.bar = [
        addRect(scene, 0, 0, BAR_W + 6, 11, 0xb08d4f, 0.9),
        addRect(scene, 0, 0, BAR_W + 4, 9, 0x0d0b0e),
        addRect(scene, 0, 0, BAR_W, 5, 0xd8433c),
      ];
      for (const b of this.bar) b.setDepth(OVERLAY_DEPTH).setVisible(false);
    }
    this.lastHit = actor.hitSerial;
    if (!options.manual) this.update(null);
  }

  /** 발을 기준점으로 삼고, 그림의 촘촘함과 상관없이 같은 크기로 보이게 한다 */
  protected fit<T extends Phaser.GameObjects.Sprite | Phaser.GameObjects.Image>(image: T): T {
    return image.setOrigin(FOOT_X / FRAME, FOOT_Y / FRAME).setScale(this.scale * cellScale(image.frame)) as T;
  }

  /** 겹쳐 입은 장비를 바꾼다. 방향과 동작은 본체를 그대로 따라간다. */
  setGear(keys: readonly GearKey[]): void {
    const { scene, sprite } = this;
    for (const g of this.gear) g.image.destroy();
    // 본체가 임시 그래픽이면 장비까지 이미 그려져 있으므로 겹치지 않는다.
    this.gear = (isPlaceholder(this.sheet) ? [] : keys).map((key, i) => ({
      key,
      image: this.fit(scene.add.image(sprite.x, sprite.y, ...sheetRef(key, 0))).setDepth(sprite.depth + 0.1 * (i + 1)).setVisible(this.visible),
    }));
    this.body = [sprite, ...this.extra, ...this.gear.map((g) => g.image)];
    this.lastFrame = null;
  }

  /** 애니메이션이 새로 시작됐으면 그 이름을 돌려준다. view 밖에서는 그리지 않는다. */
  update(view: Phaser.Geom.Rectangle | null): ActorAnim | null {
    const { actor, sprite } = this;
    const { x, y } = toScreen(actor.pos);
    this.setVisible(!view || (x > view.x - 110 && x < view.right + 110 && y > view.y - 40 && y < view.bottom + 170));
    if (!this.visible) {
      sprite.setPosition(x, y);
      return null;
    }
    // 깊이를 다시 넣으면 전체 정렬이 일어나므로 움직였을 때만 바꾼다.
    const moved = sprite.depth !== y;
    sprite.setPosition(x, y);
    if (moved) sprite.setDepth(y);
    this.shadow.setPosition(x, y);
    const beat = Math.sin(this.scene.time.now / 240);
    this.glow?.setPosition(x, y - this.headY * 0.42).setDepth(y - 1).setScale(this.headY * (0.026 + beat * 0.0015)).setAlpha(actor.hp > 0 ? 0.42 + beat * 0.08 : 0);

    const started = this.playAnimation();
    const index = this.gearIndex ?? (sprite.frame === this.lastFrame ? null : sprite.frame.name.slice(this.sheet.length + 1));
    this.lastFrame = sprite.frame;
    this.gear.forEach(({ key, image }, i) => {
      image.setPosition(x, y);
      if (this.gearShift) image.setOrigin(this.gearShift.x, this.gearShift.y);
      if (moved) image.setDepth(y + 0.1 * (i + 1));
      if (index !== null) image.setFrame(frameName(key, index));
    });

    const now = this.scene.time.now;
    if (actor.hitSerial !== this.lastHit) {
      this.lastHit = actor.hitSerial;
      this.flashUntil = now + 70;
      for (const s of this.body) s.setTintFill(0xfff4e0);
    } else if (this.flashUntil && now > this.flashUntil) {
      this.flashUntil = 0;
      for (const s of this.body) s.clearTint();
    }
    this.updateOverlay(x, y - this.headY);
    if (actor.hidden !== undefined) this.fadeHidden(actor.hidden);
    return started;
  }

  /** 지금 몸을 이루는 그림들. 잔상을 남길 때 베낀다 */
  get figure(): readonly (Phaser.GameObjects.Image | Phaser.GameObjects.Sprite)[] {
    return this.body.filter((b) => b.visible);
  }

  /** 장비가 따라갈 칸. null이면 본체의 칸을 그대로 따른다 */
  protected get gearIndex(): number | null {
    return null;
  }

  /** 장비 그림의 기준점. 칸 안에서 옮겨 담긴 그림에서만 쓴다 */
  protected gearShift: { x: number; y: number } | null = null;

  protected addPart(image: Phaser.GameObjects.Image): void {
    this.extra.push(image);
    this.body.push(image);
  }

  protected playAnimation(): ActorAnim | null {
    const { actor, sprite } = this;
    const { anim } = actor;
    const dir = groundToDir8(actor.facing);
    const restarted = anim !== this.lastAnim || actor.animSerial !== this.lastSerial;
    if (!restarted && dir === this.lastDir) return null;
    // 방향만 바뀐 경우에는 동작을 처음부터 다시 하지 않고 이어 간다.
    const keep = restarted ? undefined : sprite.anims.currentFrame?.index;
    const drawn = drawnDir(this.sheet, dir);
    sprite.play(animKey(this.sheet, anim, drawn.dir));
    sprite.setFlipX(drawn.flip);
    if (keep) sprite.anims.setCurrentFrame(sprite.anims.currentAnim!.frames[keep - 1]);
    if (anim === 'death' && this.lastAnim !== 'death') this.fadeOut();
    if (anim !== 'death' && this.lastAnim === 'death') this.restore();
    this.lastAnim = anim;
    this.lastDir = dir;
    this.lastSerial = actor.animSerial;
    return restarted ? anim : null;
  }

  private fadeHidden(hidden: boolean): void {
    const { sprite, shadow, name } = this;
    const target = hidden ? HIDDEN_ALPHA : 1;
    if (this.actor.hp <= 0 || Math.abs(sprite.alpha - target) < 0.01) return;
    const alpha = Math.abs(sprite.alpha - target) < 0.06 ? target : sprite.alpha + Math.sign(target - sprite.alpha) * 0.05;
    for (const o of [sprite, shadow, name]) o?.setAlpha(alpha);
  }

  private setVisible(visible: boolean): void {
    if (visible === this.visible) return;
    this.visible = visible;
    for (const o of [this.shadow, ...this.body]) o.setVisible(visible);
    this.name?.setVisible(visible);
    this.glow?.setVisible(visible);
    this.showBar(false);
    this.lastHp = -1;
    // 보이지 않는 동안에는 애니메이션 갱신도 멈춘다.
    if (visible) this.sprite.anims.resume();
    else this.sprite.anims.pause();
  }

  private updateOverlay(x: number, y: number): void {
    const { bar, name, actor } = this;
    if (!name) return;
    name.setPosition(x, y - 12).setVisible(actor.hp > 0);
    const left = x - BAR_W / 2;
    if (this.barShown) {
      bar[0].setPosition(left - 3, y - 3);
      bar[1].setPosition(left - 2, y - 2);
      bar[2].setPosition(left, y);
    }
    if (actor.hp === this.lastHp) return;
    this.lastHp = actor.hp;
    bar[2].setDisplaySize(Math.max(0.01, BAR_W * (actor.hp / actor.maxHp)), 5);
    this.showBar(actor.hp > 0 && actor.hp < actor.maxHp && !this.glow);
  }

  private showBar(shown: boolean): void {
    if (shown === this.barShown) return;
    this.barShown = shown;
    for (const b of this.bar) b.setVisible(shown);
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
    for (const o of [this.shadow, this.glow, ...this.body, ...this.bar, this.name]) o?.destroy();
  }
}
