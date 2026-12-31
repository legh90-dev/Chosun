import Phaser from 'phaser';
import type { EffectKey } from '../assets/manifest/effects';
import { addImage, imageRef, imageScale, setImage } from '../assets/textures';
import { SKILLS, type SkillId } from '../data/skills';
import type { WeaponEffectId } from '../data/weaponEffects';
import type { ZoneDef } from '../data/zones';
import type { ProjectileKind } from '../combat/Projectile';
import { settings } from '../systems/settings';

type Emitter = Phaser.GameObjects.Particles.ParticleEmitter;
const ADD = Phaser.BlendModes.ADD;
const FRONT = 9e5;

const SKILL_TINT: Record<SkillId, number> = {
  heavyShot: 0xff9a5a, volley: 0xffd070, insight: 0xb79cff, waterGuard: 0x7fd4ff, fullMoon: 0xfff0b8, arhat: 0xffc65a, skyStep: 0xa8f0d8, calmMind: 0xb8f29a, swiftHand: 0x9ff0f0, armorBreak: 0xffb48a,
  flash: 0xfff0d0, chainBlade: 0xffc890, crescent: 0xa8d0ff, muhyeong: 0x9fdcff, ironWall: 0xb8c8e8, swordAura: 0xd0a0ff,
};
/** 몬스터가 쏘는 순간의 빛 */
const SHOT_TINT: Partial<Record<ProjectileKind, number>> = { venom: 0x9be84a, soulFire: 0xd070ff, enemyArrow: 0xffd0a0, shuriken: 0xc8dcff };
/** 화살이 나는 높이(px) */
export const SHOT_HEIGHT = 52;
export const GROUND = -1e6 + 25;
/** 반지름이 한 칸인 원은 화면에서 가로 약 136px이다 */
export const CIRCLE_W = 136;

interface FlashOptions {
  from?: number;
  to?: number;
  duration: number;
  depth?: number;
  rotation?: number;
  additive?: boolean;
  tint?: number;
  alpha?: number;
  flipX?: boolean;
  /** 사라지는 동안 옮겨 갈 자리 */
  toX?: number;
  toY?: number;
}

export interface ArcOptions {
  /** 그림이 도는 각도의 처음과 끝(지면의 각도) */
  from: number;
  to: number;
  reach: number;
  reachTo?: number;
  flip: boolean;
  tint: number;
  alpha?: number;
  delay?: number;
  duration: number;
  depth: number;
  /** false면 바탕에 빛을 더하지 않고 그림의 색을 그대로 얹는다 */
  additive?: boolean;
}
/** 이보다 넓게 벨 때는 초승달 둘을 이 각도로 벌려 잇는다 */
export const WIDE = 2.8;
export const WIDE_TURNS: readonly number[] = [-0.55, 0.55];

/** 전투와 분위기 이펙트. 입자와 이미지는 모두 재사용하며 게임 규칙에는 영향을 주지 않는다. */
export class CombatEffects {
  private readonly pool: Phaser.GameObjects.Image[] = [];
  private readonly emitters: Emitter[] = [];
  /** 칼자국. 세로를 절반으로 눌러 바닥에 누운 원처럼 보이게 한다 */
  private readonly arcs: Phaser.GameObjects.Container[] = [];
  private readonly echoes: Phaser.GameObjects.Image[] = [];
  private flashes = 0;
  private readonly sparks: Emitter;
  private readonly embers: Emitter;
  private readonly souls: Emitter;
  private readonly motes: Emitter;
  private readonly wisps: Emitter;
  private readonly dust: Emitter;
  private readonly leaves: Emitter;
  private readonly fireflies: Emitter;
  private readonly mist: Emitter;
  private mistTimer = 0;
  private readonly cinders: Emitter;
  /** 무덤 사이를 떠도는 푸른 혼불 */
  private readonly wispsFar: Emitter;
  private ambience: ZoneDef['look']['ambient'] = 'leaves';
  private ambientTimer = 0;

  constructor(private readonly scene: Phaser.Scene) {
    const make = (key: EffectKey, config: Phaser.Types.GameObjects.Particles.ParticleEmitterConfig, depth = FRONT) =>
      {
      const [texture, frame] = imageRef(scene, key);
      const emitter = scene.add.particles(0, 0, texture, { frame, emitting: false, ...config }).setDepth(depth);
      this.emitters.push(emitter);
      return emitter;
    };
    const s = (key: EffectKey) => imageScale(scene, key);
    this.sparks = make('spark', {
      lifespan: { min: 160, max: 340 }, speed: { min: 130, max: 340 }, scaleX: { start: s('spark'), end: 0.1 }, scaleY: { start: s('spark'), end: 0.1 },
      rotate: { onEmit: (p) => (p ? Phaser.Math.RadToDeg(Math.atan2(p.velocityY, p.velocityX)) : 0) },
      tint: [0xffffff, 0xffe2a0, 0xffb04a], gravityY: 260, blendMode: ADD, maxAliveParticles: 90,
    });
    this.embers = make('glow', {
      lifespan: { min: 220, max: 480 }, speed: { min: 8, max: 46 }, scale: { start: 0.24, end: 0 }, alpha: { start: 0.9, end: 0 },
      tint: [0xffc25a, 0xff8a34], blendMode: ADD, maxAliveParticles: 90,
    });
    this.souls = make('smoke', {
      lifespan: { min: 500, max: 950 }, speedY: { min: -85, max: -28 }, speedX: { min: -34, max: 34 }, scale: { start: 0.35, end: 0.95 },
      alpha: { start: 0.55, end: 0 }, maxAliveParticles: 40,
    });
    this.motes = make('glow', {
      lifespan: { min: 300, max: 620 }, speed: { min: 34, max: 120 }, scale: { start: 0.2, end: 0 }, gravityY: -120,
      tint: [0x8dffb0, 0xd8ffe0], blendMode: ADD, maxAliveParticles: 50,
    });
    this.wisps = make('glow', {
      lifespan: 380, speed: { min: 4, max: 22 }, scale: { start: 0.36, end: 0 }, alpha: { start: 0.7, end: 0 }, gravityY: -70,
      tint: [0x59b4ff, 0x9be6ff], blendMode: ADD, maxAliveParticles: 60,
    });
    this.dust = make('smoke', {
      lifespan: { min: 280, max: 520 }, speed: { min: 14, max: 60 }, scale: { start: 0.18, end: 0.5 }, alpha: { start: 0.34, end: 0 },
      tint: 0xcdb48a, maxAliveParticles: 40,
    }, -1e6 + 30);
    this.leaves = make('leaf', {
      lifespan: 6500, speedX: { min: -46, max: -14 }, speedY: { min: 22, max: 46 }, rotate: { start: 0, end: 540 },
      scale: s('leaf'), alpha: { start: 0.95, end: 0 }, tint: [0xffffff, 0xffd48a, 0xd8f0a0], maxAliveParticles: 14,
    });
    this.fireflies = make('glow', {
      lifespan: 4200, speed: { min: 4, max: 18 }, scale: { start: 0.1, end: 0.14 }, alpha: { onUpdate: (_p, _k, t) => Math.sin(t * Math.PI) * 0.75 },
      tint: 0xf3ffb0, blendMode: ADD, maxAliveParticles: 14,
    });
    this.mist = make('smoke', {
      lifespan: 9000, speedX: { min: 10, max: 26 }, speedY: { min: -3, max: 3 }, scale: { min: 4.5, max: 7 },
      alpha: { onUpdate: (_p, _k, t) => Math.sin(t * Math.PI) * 0.22 }, tint: 0xcfe6e6, maxAliveParticles: 6,
    });
    this.wispsFar = make('glow', {
      lifespan: 5200, speedX: { min: -16, max: 16 }, speedY: { min: -22, max: -6 }, scale: { start: 0.16, end: 0.26 }, alpha: { onUpdate: (_p, _k, t) => Math.sin(t * Math.PI) * 0.8 },
      tint: [0x7fd0ff, 0xa8b0ff, 0x8affd8], blendMode: ADD, maxAliveParticles: 12,
    });
    this.cinders = make('glow', {
      lifespan: { min: 2600, max: 4200 }, speedX: { min: -12, max: 26 }, speedY: { min: -58, max: -24 }, scale: { start: 0.13, end: 0.03 },
      alpha: { start: 0.95, end: 0 }, tint: [0xff9a4a, 0xff5a2a, 0xffc86a], blendMode: ADD, maxAliveParticles: 22,
    });
  }

  /** 지금 살아 있는 이펙트 수 */
  get activeCount(): number {
    return this.emitters.reduce((n, e) => n + e.getAliveParticleCount(), this.flashes);
  }

  /** 겹쳐 그리고 있는 빛의 수. 낙엽이나 불티 같은 작은 입자는 세지 않는다 */
  get layers(): number {
    return this.flashes;
  }

  /** 푸른 기운과 불티. gold면 금빛 불티를 쓴다 */
  shards(count: number, x: number, y: number, gold: boolean): void {
    this.burst(this.wisps, count, x, y);
    if (gold) this.burst(this.embers, Math.ceil(count / 2), x, y);
  }

  /** 저사양 모드에서는 입자를 절반만 낸다. */
  private burst(emitter: Emitter, count: number, x: number, y: number): void {
    emitter.explode(settings.lowSpec ? Math.ceil(count / 2) : count, x, y);
  }

  setZone(look: ZoneDef['look']): void {
    this.ambience = look.ambient;
    this.leaves.setParticleTint(look.ambient === 'ash' ? 0x9a928a : 0xffffff);
  }

  /** 한 번 번쩍이고 사라지는 그림 */
  flash(key: EffectKey, x: number, y: number, o: FlashOptions): void {
    const base = imageScale(this.scene, key);
    const img = this.pool.pop() ?? addImage(this.scene, key);
    this.flashes++;
    setImage(img, key)
      .setPosition(x, y).setScale(base * (o.from ?? 0.5)).setRotation(o.rotation ?? 0).setFlipX(o.flipX ?? false).setDepth(o.depth ?? FRONT)
      .setBlendMode(o.additive === false ? Phaser.BlendModes.NORMAL : ADD).setAlpha(o.alpha ?? 1).setVisible(true).setTint(o.tint ?? 0xffffff);
    this.scene.tweens.add({
      targets: img, scale: base * (o.to ?? 1), alpha: { from: o.alpha ?? 1, to: 0, ease: 'Quad.easeIn' }, x: o.toX ?? x, y: o.toY ?? y, duration: o.duration, ease: 'Cubic.easeOut',
      onComplete: () => {
        img.setVisible(false);
        this.pool.push(img);
        this.flashes--;
      },
    });
  }

  /** 지금 보이는 몸을 그 자리에 옅게 남긴다 */
  copy(from: Phaser.GameObjects.Image | Phaser.GameObjects.Sprite, o: { duration: number; tint: number; alpha: number; depth: number }): void {
    const img = this.echoes.pop() ?? this.scene.add.image(0, 0, from.texture.key);
    this.flashes++;
    img.setTexture(from.texture.key, from.frame.name).setOrigin(from.originX, from.originY).setPosition(from.x, from.y).setScale(from.scaleX, from.scaleY).setFlipX(from.flipX)
      .setDepth(o.depth).setBlendMode(ADD).setTintFill(o.tint).setAlpha(o.alpha).setVisible(true);
    this.scene.tweens.add({
      targets: img, alpha: 0, duration: o.duration,
      onComplete: () => {
        img.setVisible(false);
        this.echoes.push(img);
        this.flashes--;
      },
    });
  }

  /** 시위를 놓는 순간의 섬광 */
  release(kind: ProjectileKind, x: number, y: number, angle: number, footY: number): void {
    const mx = x + Math.cos(angle) * 34;
    const my = y + Math.sin(angle) * 30;
    if (kind === 'arrow') {
      this.flash('glow', mx, my, { from: 0.3, to: 0.95, duration: 130, tint: 0xffe9bd });
    } else if (kind === 'piercingArrow') {
      this.flash('hitBurst', mx, my, { from: 0.5, to: 1.5, duration: 260, rotation: angle });
      this.flash('shockRing', x, footY, { from: 0.35, to: 1.25, duration: 420, depth: GROUND });
      this.dust.explode(8, x, footY);
      this.burst(this.embers, 12, mx, my);
    } else {
      this.flash('glow', mx, my, { from: 0.4, to: 1.5, duration: 240, tint: SHOT_TINT[kind] ?? 0x66c0ff });
    }
  }

  trail(kind: ProjectileKind, x: number, y: number): void {
    if (kind === 'piercingArrow') this.embers.emitParticleAt(x, y, 2);
    else if ((kind === 'ghostFire' || kind === 'soulFire') && !settings.lowSpec) this.wisps.emitParticleAt(x, y, 1);
  }

  /** 바닥에 누운 원을 따라 도는 그림. 반지름 92px로 그린 것을 reach(칸)에 맞춘다 */
  arc(key: EffectKey, x: number, y: number, o: ArcOptions): void {
    const box = this.arcs.pop() ?? this.scene.add.container(0, 0, [addImage(this.scene, key).setBlendMode(ADD)]);
    const img = box.list[0] as Phaser.GameObjects.Image;
    const base = (imageScale(this.scene, key) * CIRCLE_W * 0.5) / 92;
    const side = o.flip ? -1 : 1;
    const to = o.reachTo ?? o.reach;
    this.flashes++;
    box.setPosition(x, y).setScale(1, 0.5).setDepth(o.depth).setVisible(true);
    setImage(img, key).setTint(o.tint).setBlendMode(o.additive === false ? Phaser.BlendModes.NORMAL : ADD).setAlpha(0).setScale(base * o.reach, base * o.reach * side).setRotation(o.from);
    const show = () => img.setAlpha(o.alpha ?? 1);
    if (!o.delay) show();
    this.scene.tweens.add({
      targets: img, rotation: o.to, scaleX: base * to, scaleY: base * to * side, alpha: { from: o.alpha ?? 1, to: 0, ease: 'Quad.easeIn' },
      delay: o.delay ?? 0, duration: o.duration, ease: 'Cubic.easeOut',
      onComplete: () => {
        box.setVisible(false);
        this.arcs.push(box);
        this.flashes--;
      },
    });
  }

  /** 칼이 지나간 자국. angle은 지면에서의 방향을 화면의 원 위로 옮긴 각도, reach는 칼이 닿는 거리(칸) */
  slash(x: number, y: number, footY: number, angle: number, o: { reach: number; arc: number; heavy: boolean; skill: SkillId | null; flip: boolean; tint: number; color?: number; key?: EffectKey }): void {
    const tint = o.color ?? (o.skill ? SKILL_TINT[o.skill] : o.tint);
    // 초승달 하나는 약 150도를 덮는다. 더 넓게 벨 때는 겹쳐서 잇는다.
    const side = o.flip ? -1 : 1;
    for (const turn of o.arc > WIDE ? WIDE_TURNS : [0]) {
      this.arc(o.key ?? 'slashArc', x, y, { additive: !o.key, from: angle + turn - 0.5 * side, to: angle + turn + 0.22 * side, reach: o.reach * 0.9, reachTo: o.reach * 1.04, flip: o.flip, tint, duration: o.heavy ? 240 : 170, depth: footY + (Math.sin(angle) >= 0 ? 2 : -2) });
    }
    if (o.heavy) this.dust.explode(5, x + Math.cos(angle) * 40, footY + Math.sin(angle) * 20);
    if (o.skill === 'flash') this.flash('spark', x + Math.cos(angle) * 60, y + Math.sin(angle) * 34, { from: 3, to: 5.5, duration: 200, rotation: Math.atan2(Math.sin(angle) * 0.5, Math.cos(angle)) });
  }

  hit(x: number, y: number, angle: number, crit: boolean): void {
    const rotation = Math.random() * Math.PI;
    if (crit) {
      this.flash('critBurst', x, y, { from: 0.35, to: 1.15, duration: 300, rotation });
      this.flash('shockRing', x, y, { from: 0.2, to: 0.85, duration: 280, rotation: angle + Math.PI / 2 });
      this.burst(this.sparks, 16, x, y);
    } else {
      this.flash('hitBurst', x, y, { from: 0.35, to: 0.9, duration: 190, rotation });
      this.burst(this.sparks, 7, x, y);
    }
  }

  playerHurt(x: number, y: number): void {
    this.flash('hitBurst', x, y, { from: 0.35, to: 0.95, duration: 200, tint: 0xff6a55 });
  }

  monsterDeath(x: number, y: number, tint: number): void {
    this.souls.setParticleTint(tint);
    this.souls.explode(9, x, y - 26);
    this.flash('glow', x, y - 30, { from: 0.6, to: 2.6, duration: 380, tint });
    this.dust.explode(6, x, y);
  }

  /** 방망이로 땅을 내려친 자리. radius가 있으면 그만큼 넓게 갈라진다 */
  slam(x: number, y: number, radius = 1.1): void {
    const size = (radius * CIRCLE_W) / 180;
    this.flash('crack', x, y, { from: size * 0.7, to: size, duration: 900, additive: false, depth: -1e6 + 20 });
    this.flash('shockRing', x, y, { from: size * 0.3, to: size, duration: 320, depth: GROUND });
    this.dust.explode(12, x, y);
  }

  /** 포효가 퍼져 나가는 고리 */
  roar(x: number, y: number, radius: number): void {
    const size = (radius * CIRCLE_W) / 180;
    for (const delay of [0, 110, 220]) this.scene.time.delayedCall(delay, () => this.flash('shockRing', x, y, { from: 0.2, to: size, duration: 460, depth: GROUND, tint: 0xffd8a0 }));
    this.dust.explode(8, x, y);
  }

  /** 순간이동으로 사라진 자리와 나타난 자리 */
  blink(from: { x: number; y: number }, to: { x: number; y: number }, tint: number): void {
    this.souls.setParticleTint(tint);
    for (const at of [from, to]) {
      this.souls.explode(6, at.x, at.y - 30);
      this.flash('glow', at.x, at.y - 40, { from: 0.4, to: 1.8, duration: 280, tint });
    }
  }

  /** 주문서로 보스를 불러낸 자리 */
  bossSummon(x: number, y: number, tint: number): void {
    this.bossSpawn(x, y, tint);
    for (const delay of [0, 260, 520]) {
      this.scene.time.delayedCall(delay, () => {
        this.flash('pillar', x + (delay - 260) * 0.3, y - 170, { from: 1.4, to: 2.4, duration: 1300, depth: y + 2, tint });
        this.burst(this.embers, 24, x, y - 60);
      });
    }
    this.scene.time.delayedCall(700, () => this.slam(x, y, 3));
  }

  /** 무기 특수 효과 */
  weapon(id: WeaponEffectId, x: number, y: number, radius: number): void {
    if (id === 'flameBurst') {
      const size = (radius * CIRCLE_W) / 170;
      this.flash('explosion', x, y - 30, { from: 0.35, to: size * 0.85, duration: 340, additive: false, rotation: Math.random() * 6 });
      this.flash('shockRing', x, y, { from: 0.2, to: (radius * CIRCLE_W) / 180, duration: 360, depth: GROUND, tint: 0xff8a4a });
      this.burst(this.embers, 18, x, y - 30);
      this.burst(this.sparks, 8, x, y - 30);
    } else {
      for (const r of [-0.5, 0, 0.5]) this.flash('spark', x + r * 26, y - 48, { from: 2.4, to: 3.4, duration: 220, rotation: 1 + r * 0.3, tint: 0xc8ecff });
      this.flash('critBurst', x, y - 48, { from: 0.3, to: 0.9, duration: 240, tint: 0x9fdcff });
    }
  }

  /** 준보스가 나타나는 자리 */
  bossSpawn(x: number, y: number, tint: number): void {
    this.flash('pillar', x, y - 160, { from: 1.1, to: 1.9, duration: 1500, depth: y - 2, tint });
    this.flash('crack', x, y, { from: 1, to: 1.5, duration: 2200, additive: false, depth: -1e6 + 20 });
    for (const delay of [0, 220, 440, 660]) this.scene.time.delayedCall(delay, () => this.flash('shockRing', x, y, { from: 0.3, to: 2.6, duration: 800, depth: GROUND, tint }));
    this.souls.setParticleTint(tint);
    this.souls.explode(20, x, y - 40);
  }

  /** 준보스를 물리쳤을 때 */
  bossDeath(x: number, y: number, tint: number): void {
    this.flash('explosion', x, y - 60, { from: 0.6, to: 2.4, duration: 620, tint });
    this.flash('pillar', x, y - 150, { from: 1, to: 1.7, duration: 1700, depth: y - 1 });
    for (const delay of [0, 180, 360]) this.scene.time.delayedCall(delay, () => this.flash('shockRing', x, y, { from: 0.3, to: 2.4, duration: 700, depth: GROUND }));
    this.burst(this.embers, 40, x, y - 60);
    this.burst(this.sparks, 26, x, y - 60);
    this.burst(this.motes, 26, x, y - 50);
  }

  /** 귀한 아이템을 주웠을 때 솟는 빛 */
  rareLoot(x: number, y: number, tint: number, grand: boolean): void {
    this.flash('pillar', x, y - 120, { from: grand ? 1 : 0.6, to: grand ? 1.5 : 0.9, duration: grand ? 1600 : 900, depth: y + 1, tint });
    this.flash('shockRing', x, y, { from: 0.25, to: grand ? 1.9 : 1.1, duration: 600, depth: GROUND, tint });
    if (grand) this.burst(this.embers, 30, x, y - 50);
  }

  expGained(x: number, y: number): void {
    this.burst(this.motes, 9, x, y - 40);
    this.flash('glow', x, y - 40, { from: 0.4, to: 1.5, duration: 260, tint: 0x9dffba });
  }

  levelUp(x: number, y: number): void {
    this.flash('pillar', x, y - 112, { from: 0.8, to: 1.12, duration: 1100, depth: y - 1 });
    for (const delay of [0, 160, 320]) {
      this.scene.time.delayedCall(delay, () => this.flash('shockRing', x, y, { from: 0.25, to: 1.5, duration: 650, depth: GROUND }));
    }
    this.burst(this.embers, 24, x, y - 40);
  }

  /** 무공을 쓴 자리. radius는 광역 무공의 반지름(칸), soft는 몸을 덮는 빛의 진하기. 위에 다른 빛이 겹칠 때 줄인다 */
  skill(id: SkillId, x: number, y: number, radius: number, color?: number, soft = 1): void {
    const tint = color ?? SKILL_TINT[id];
    // 검격은 칼이 지나갈 때 slash가 그린다.
    if (SKILLS[id].effect.kind === 'slash') {
      this.dust.explode(6, x, y);
      return;
    }
    switch (SKILLS[id].skillType) {
      case 'attack':
        this.flash('shockRing', x, y, { from: 0.35, to: 1.1, duration: 360, depth: GROUND, tint });
        break;
      case 'area': {
        // 충격 고리 그림의 가로 180px이 지름이다.
        const size = (radius * CIRCLE_W) / 180;
        this.flash('shockRing', x, y, { from: 0.2, to: size, duration: 420, depth: GROUND, tint });
        this.flash('shockRing', x, y, { from: 0.1, to: size * 0.7, duration: 520, depth: GROUND, tint });
        this.flash('glow', x, y - 40, { from: 0.8, to: 4.5, duration: 380, tint, alpha: soft });
        break;
      }
      case 'move':
        this.dust.explode(14, x, y);
        this.flash('shockRing', x, y, { from: 0.2, to: 0.8, duration: 260, depth: GROUND, tint });
        break;
      default:
        this.flash('pillar', x, y - 112, { from: 0.55, to: 0.8, duration: 700, depth: y + 1, tint, alpha: soft });
        this.flash('shockRing', x, y, { from: 0.25, to: 0.9, duration: 520, depth: GROUND, tint });
        this.burst(this.motes, 8, x, y - 40);
    }
  }

  absorbed(x: number, y: number): void {
    this.flash('hitBurst', x, y, { from: 0.4, to: 1, duration: 220, tint: SKILL_TINT.waterGuard });
  }

  /** 낙엽, 반딧불, 안개, 불티와 물비늘. waterSpots는 화면 좌표 목록 */
  ambient(deltaMs: number, view: Phaser.Geom.Rectangle, waterSpots: readonly { x: number; y: number }[]): void {
    this.ambientTimer -= deltaMs;
    if (this.ambientTimer > 0 || !settings.ambient || settings.lowSpec) return;
    this.ambientTimer = 340;
    const at = (emitter: Emitter, w = 1, h = 1) => emitter.emitParticleAt(view.x + Math.random() * view.width * w, view.y + Math.random() * view.height * h, 1);
    const { ambience } = this;
    if (ambience === 'leaves' || ambience === 'ash') at(this.leaves, 1.2, 0.5);
    if (ambience === 'leaves' || ambience === 'fireflies') at(this.fireflies);
    if (ambience === 'fireflies') at(this.fireflies);
    if (ambience === 'souls') at(this.wispsFar);
    // 안개는 화면을 넓게 덮어 칠하는 비용이 크다. 여섯 장만 고른 간격으로 흘려보낸다
    this.mistTimer -= 340;
    if ((ambience === 'mist' || ambience === 'souls') && this.mistTimer <= 0) {
      this.mistTimer = 1500;
      at(this.mist);
    }
    if (ambience === 'embers') for (let i = 0; i < 2; i++) at(this.cinders);
    for (let i = 0; i < 6; i++) {
      const spot = waterSpots[Math.floor(Math.random() * waterSpots.length)];
      if (spot && view.contains(spot.x, spot.y)) {
        this.flash('glint', spot.x + Math.random() * 40 - 20, spot.y + Math.random() * 16 - 8, { from: 0.3, to: 0.9, duration: 900, depth: -1e6 + 5 });
      }
    }
  }
}
