import Phaser from 'phaser';
import type { EffectKey } from '../assets/manifest/effects';
import { addImage, imageRef, imageScale, setImage } from '../assets/textures';
import { SKILLS, type SkillId } from '../data/skills';
import type { ProjectileKind } from '../combat/Projectile';
import { settings } from '../systems/settings';

type Emitter = Phaser.GameObjects.Particles.ParticleEmitter;
const ADD = Phaser.BlendModes.ADD;
const FRONT = 9e5;

const SKILL_TINT: Record<SkillId, number> = {
  heavyShot: 0xff9a5a, volley: 0xffd070, insight: 0xb79cff, waterGuard: 0x7fd4ff, fullMoon: 0xfff0b8, arhat: 0xffc65a, skyStep: 0xa8f0d8, calmMind: 0xb8f29a,
};

interface FlashOptions {
  from?: number;
  to?: number;
  duration: number;
  depth?: number;
  rotation?: number;
  additive?: boolean;
  tint?: number;
}

/** 전투와 분위기 이펙트. 입자와 이미지는 모두 재사용하며 게임 규칙에는 영향을 주지 않는다. */
export class CombatEffects {
  private readonly pool: Phaser.GameObjects.Image[] = [];
  private readonly emitters: Emitter[] = [];
  private flashes = 0;
  private readonly sparks: Emitter;
  private readonly embers: Emitter;
  private readonly souls: Emitter;
  private readonly motes: Emitter;
  private readonly wisps: Emitter;
  private readonly dust: Emitter;
  private readonly leaves: Emitter;
  private readonly fireflies: Emitter;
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
  }

  /** 지금 살아 있는 이펙트 수 */
  get activeCount(): number {
    return this.emitters.reduce((n, e) => n + e.getAliveParticleCount(), this.flashes);
  }

  /** 한 번 번쩍이고 사라지는 그림 */
  private flash(key: EffectKey, x: number, y: number, o: FlashOptions): void {
    const base = imageScale(this.scene, key);
    const img = this.pool.pop() ?? addImage(this.scene, key);
    this.flashes++;
    setImage(img, key)
      .setPosition(x, y).setScale(base * (o.from ?? 0.5)).setRotation(o.rotation ?? 0).setDepth(o.depth ?? FRONT)
      .setBlendMode(o.additive === false ? Phaser.BlendModes.NORMAL : ADD).setAlpha(1).setVisible(true).setTint(o.tint ?? 0xffffff);
    this.scene.tweens.add({
      targets: img, scale: base * (o.to ?? 1), alpha: { from: 1, to: 0, ease: 'Quad.easeIn' }, duration: o.duration, ease: 'Cubic.easeOut',
      onComplete: () => {
        img.setVisible(false);
        this.pool.push(img);
        this.flashes--;
      },
    });
  }

  /** 시위를 놓는 순간의 섬광 */
  release(kind: ProjectileKind, x: number, y: number, angle: number, footY: number): void {
    const mx = x + Math.cos(angle) * 34;
    const my = y + Math.sin(angle) * 34;
    if (kind === 'arrow') {
      this.flash('glow', mx, my, { from: 0.3, to: 0.95, duration: 130, tint: 0xffe9bd });
    } else if (kind === 'piercingArrow') {
      this.flash('hitBurst', mx, my, { from: 0.5, to: 1.5, duration: 260, rotation: angle });
      this.flash('shockRing', x, footY, { from: 0.35, to: 1.25, duration: 420, depth: -1e6 + 25 });
      this.dust.explode(8, x, footY);
      this.embers.explode(12, mx, my);
    } else {
      this.flash('glow', mx, my, { from: 0.4, to: 1.5, duration: 240, tint: 0x66c0ff });
    }
  }

  trail(kind: ProjectileKind, x: number, y: number): void {
    if (kind === 'piercingArrow') this.embers.emitParticleAt(x, y, 2);
    else if (kind === 'ghostFire') this.wisps.emitParticleAt(x, y, 1);
  }

  hit(x: number, y: number, angle: number, crit: boolean): void {
    const rotation = Math.random() * Math.PI;
    if (crit) {
      this.flash('critBurst', x, y, { from: 0.35, to: 1.15, duration: 300, rotation });
      this.flash('shockRing', x, y, { from: 0.2, to: 0.85, duration: 280, rotation: angle + Math.PI / 2 });
      this.sparks.explode(16, x, y);
    } else {
      this.flash('hitBurst', x, y, { from: 0.35, to: 0.9, duration: 190, rotation });
      this.sparks.explode(7, x, y);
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

  /** 도깨비가 방망이로 땅을 내려친 자리 */
  slam(x: number, y: number): void {
    this.flash('crack', x, y, { from: 0.55, to: 0.8, duration: 900, additive: false, depth: -1e6 + 20 });
    this.flash('shockRing', x, y, { from: 0.25, to: 0.85, duration: 320, depth: -1e6 + 25 });
    this.dust.explode(12, x, y);
  }

  expGained(x: number, y: number): void {
    this.motes.explode(9, x, y - 40);
    this.flash('glow', x, y - 40, { from: 0.4, to: 1.5, duration: 260, tint: 0x9dffba });
  }

  levelUp(x: number, y: number): void {
    this.flash('pillar', x, y - 112, { from: 0.8, to: 1.12, duration: 1100, depth: y - 1 });
    for (const delay of [0, 160, 320]) {
      this.scene.time.delayedCall(delay, () => this.flash('shockRing', x, y, { from: 0.25, to: 1.5, duration: 650, depth: -1e6 + 25 }));
    }
    this.embers.explode(24, x, y - 40);
  }

  /** 무공을 쓴 자리. radius는 광역 무공의 반지름(칸) */
  skill(id: SkillId, x: number, y: number, radius: number): void {
    const ground = -1e6 + 25;
    const tint = SKILL_TINT[id];
    switch (SKILLS[id].skillType) {
      case 'attack':
        this.flash('shockRing', x, y, { from: 0.35, to: 1.1, duration: 360, depth: ground, tint });
        break;
      case 'area': {
        // 충격 고리 그림의 가로 180px이 지름이다. 한 칸은 화면에서 가로로 약 136px 폭의 원이 된다.
        const size = (radius * 136) / 180;
        this.flash('shockRing', x, y, { from: 0.2, to: size, duration: 420, depth: ground, tint });
        this.flash('shockRing', x, y, { from: 0.1, to: size * 0.7, duration: 520, depth: ground, tint });
        this.flash('glow', x, y - 40, { from: 0.8, to: 4.5, duration: 380, tint });
        break;
      }
      case 'move':
        this.dust.explode(14, x, y);
        this.flash('shockRing', x, y, { from: 0.2, to: 0.8, duration: 260, depth: ground, tint });
        break;
      default:
        this.flash('pillar', x, y - 112, { from: 0.55, to: 0.8, duration: 700, depth: y + 1, tint });
        this.flash('shockRing', x, y, { from: 0.25, to: 0.9, duration: 520, depth: ground, tint });
        this.motes.explode(8, x, y - 40);
    }
  }

  absorbed(x: number, y: number): void {
    this.flash('hitBurst', x, y, { from: 0.4, to: 1, duration: 220, tint: SKILL_TINT.waterGuard });
  }

  /** 낙엽, 반딧불, 물비늘. waterSpots는 화면 좌표 목록 */
  ambient(deltaMs: number, view: Phaser.Geom.Rectangle, waterSpots: readonly { x: number; y: number }[]): void {
    this.ambientTimer -= deltaMs;
    if (this.ambientTimer > 0 || !settings.ambient) return;
    this.ambientTimer = 340;
    this.leaves.emitParticleAt(view.x + Math.random() * view.width * 1.2, view.y + Math.random() * view.height * 0.5, 1);
    this.fireflies.emitParticleAt(view.x + Math.random() * view.width, view.y + Math.random() * view.height, 1);
    for (let i = 0; i < 6; i++) {
      const spot = waterSpots[Math.floor(Math.random() * waterSpots.length)];
      if (spot && view.contains(spot.x, spot.y)) {
        this.flash('glint', spot.x + Math.random() * 40 - 20, spot.y + Math.random() * 16 - 8, { from: 0.3, to: 0.9, duration: 900, depth: -1e6 + 5 });
      }
    }
  }
}
