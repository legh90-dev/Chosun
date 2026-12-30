import type Phaser from 'phaser';
import type { EffectKey } from '../assets/manifest/effects';
import { addImage, imageScale } from '../assets/textures';
import type { Projectile } from '../combat/Projectile';
import { SKILLS } from '../data/skills';
import { toScreen } from '../systems/iso';
import { play } from '../systems/AudioManager';
import type { World } from '../systems/World';
import type { CombatEffects } from './CombatEffects';
import { effectLevel } from './effectLevel';
import { ORB_LOOKS, type OrbLook } from './orbLooks';

const BLUE = 0x8fd6ff;
const PALE = 0xdcf6ff;
const GOLD = 0xffd98a;
/** 손 앞에 띄우는 거리(칸)와 높이(px) */
const AHEAD = 0.75;
const HEIGHT = 48;
/** 무형검은 전부터 이 모습이었으므로 '보통'에서도 그대로 두고, '간단히'에서만 줄인다 */
const plain = (): boolean => effectLevel() === 'low';
/** 한꺼번에 살아 있는 이펙트가 이보다 많으면 잔상과 물결을 내지 않는다 */
const BUSY = 110;
/** 잔상 하나가 남는 시간(ms)과 간격(px) */
const GHOST_MS = 210;
const GHOST_GAP = 26;

/** 칼끝을 떠날 때의 크기(1이 다 자란 것)와, 다 자랄 때까지 날아가는 거리(px). 커다란 공이 칼과 몸을 가리지 않게 한다 */
const BUD = 0.32;
const GROW_PX = 80;

/** 앞을 향하기까지 칼이 도는 각도 */
const SWING = 1.7;

/** 방출음이 시작되어 터지기까지의 시간(초) */
const ORB_LEAD = 0.11;

/** 둘레를 도는 작은 기운의 최대 수 */
const MOTES = 6;

/** 공 하나. 고리와 무늬를 겹쳐 서로 다른 빠르기로 돌린다. */
class OrbView {
  readonly box: Phaser.GameObjects.Container;
  private readonly parts: Record<'halo' | 'twin' | 'core' | 'swirl' | 'trine' | 'edge' | 'runes', Phaser.GameObjects.Image>;
  private readonly motes: Phaser.GameObjects.Image[];
  private readonly unit: Record<string, number> = {};
  private time = 0;
  travelled = 0;
  sinceWave = 0;
  last = { x: 0, y: 0 };

  constructor(scene: Phaser.Scene) {
    const make = (key: EffectKey, add: boolean) => {
      this.unit[key] = imageScale(scene, key);
      return addImage(scene, key).setBlendMode(add ? 'ADD' : 'NORMAL');
    };
    this.parts = { halo: make('glow', true), twin: make('orbEdge', true), core: make('swordOrb', false), swirl: make('orbSwirl', true), trine: make('orbTrine', true), edge: make('orbEdge', true), runes: make('orbRunes', true) };
    this.motes = Array.from({ length: MOTES }, () => make('swordOrb', true));
    const { halo, twin, core, swirl, trine, edge, runes } = this.parts;
    this.box = scene.add.container(0, 0, [halo, runes, twin, core, swirl, trine, edge, ...this.motes]);
  }

  reset(): void {
    this.time = this.travelled = this.sinceWave = 0;
  }

  /** grown은 자란 정도(0~1). 칼끝에 맺힌 동안에는 작고 천천히 돈다 */
  draw(look: OrbLook, dt: number, grown: number, x: number, y: number, depth: number): void {
    this.time += dt * (0.4 + 0.6 * grown);
    const t = this.time * look.spin;
    const { halo, twin, core, swirl, trine, edge, runes } = this.parts;
    // 공 그림의 지름은 92px, 고리의 지름은 116px이다.
    const k = (look.size * (0.18 + 0.82 * grown)) / 92;
    const pulse = 1 + Math.sin(this.time * 17) * 0.035;
    core.setScale(this.unit.swordOrb * k * pulse);
    halo.setScale(this.unit.glow * k * 1.44 * look.haloSize * pulse).setAlpha(look.halo * (0.35 + 0.65 * grown)).setTint(look.gold ? 0xc9e2ff : BLUE);
    swirl.setVisible(look.pattern === 'swirl' || look.pattern === 'both').setScale(this.unit.orbSwirl * k * 0.98).setRotation(-t).setAlpha(look.pattern === 'both' ? 0.6 : 0.9).setTint(PALE);
    trine.setVisible(look.pattern === 'trine' || look.pattern === 'both').setScale(this.unit.orbTrine * k * 0.96).setRotation(t * 1.15).setAlpha(0.95).setTint(look.gold ? 0xfff0c8 : PALE);
    edge.setVisible(look.edge > 0 && grown > 0.3).setScale(this.unit.orbEdge * k * 0.96 * look.edgeSize).setRotation(t * 1.5).setAlpha(look.edge).setTint(PALE);
    // 두 번째 고리는 기울어진 궤도처럼 납작해졌다 펴지며 거꾸로 돈다.
    twin.setVisible(look.twin && grown > 0.55).setScale(this.unit.orbEdge * k * 1.3, this.unit.orbEdge * k * 1.3 * (0.86 + 0.14 * Math.sin(this.time * 7))).setRotation(-t * 0.9).setAlpha(0.75).setTint(look.gold ? GOLD : BLUE);
    // 팔괘는 공보다 천천히 돌아 무늬가 읽힌다. 그림의 지름은 180px이다.
    runes.setVisible(look.runes && grown > 0.4).setScale(this.unit.orbRunes * k * 0.92 * (0.6 + 0.4 * grown)).setRotation(this.time * 1.6).setAlpha(0.95).setTint(GOLD);
    this.motes.forEach((mote, i) => {
      if (i >= look.motes || grown < 0.5) return void mote.setVisible(false);
      const a = (i / look.motes) * Math.PI * 2 + t * 0.7;
      const r = look.size * 0.82;
      mote.setVisible(true).setPosition(Math.cos(a) * r, Math.sin(a) * r).setScale(this.unit.swordOrb * (0.13 + 0.04 * Math.sin(this.time * 9 + i))).setTint(look.gold && i % 2 ? GOLD : PALE);
    });
    this.box.setPosition(x, y).setDepth(depth).setVisible(true);
  }
}

/** 무형검을 휘두르는 칼, 날아가는 검기, 명중. 피해와 판정은 combat/이 정하고 여기서는 그리기만 한다. */
export class SwordOrbs {
  private readonly spare: OrbView[] = [];
  private readonly flying = new Map<Projectile, OrbView>();
  private charge: OrbView | null = null;
  /** 이번에 쏠 검기의 방출음을 이미 냈는지 */
  private sounded = false;

  constructor(private readonly scene: Phaser.Scene, private readonly effects: CombatEffects) {}

  private take(): OrbView {
    const view = this.spare.pop() ?? new OrbView(this.scene);
    view.reset();
    return view;
  }

  private give(view: OrbView): void {
    view.box.setVisible(false);
    this.spare.push(view);
  }

  private get busy(): boolean {
    return this.effects.activeCount > BUSY;
  }

  update(deltaMs: number, world: World): void {
    this.drawCharge(deltaMs, world);
    const live = new Set<Projectile>();
    for (const shot of world.playerShots) {
      if (shot.kind !== 'swordOrb') continue;
      live.add(shot);
      let view = this.flying.get(shot);
      if (!view) {
        // 칼끝에 맺힌 공이 그대로 날아간다.
        view = this.charge ?? this.take();
        this.charge = null;
        this.flying.set(shot, view);
        this.release(shot, view);
      }
      this.fly(shot, view, deltaMs);
    }
    for (const [shot, view] of this.flying) {
      if (live.has(shot)) continue;
      this.flying.delete(shot);
      this.effects.flash('glow', view.box.x, view.box.y, { from: 0.8, to: 1.7, duration: 170, tint: BLUE });
      this.give(view);
    }
  }

  private drawCharge(deltaMs: number, world: World): void {
    const { charging } = world.skills;
    if (!charging) {
      // 방금 쏘았으면 update가 이어받고, 쓰러지거나 사냥터를 옮겼으면 거둔다.
      if (this.charge && !world.playerShots.some((s) => s.kind === 'swordOrb' && !this.flying.has(s))) {
        this.give(this.charge);
        this.charge = null;
      }
      return;
    }
    const look = ORB_LOOKS[charging.tier];
    if (!this.charge) {
      this.charge = this.take();
      this.sounded = false;
      this.swing(look, world);
    }
    // 방출음은 이만큼 뒤에 터지므로 쏘기 직전에 먼저 튼다.
    const { effect } = SKILLS[charging.id];
    const left = effect.kind === 'shot' && effect.charge ? (1 - charging.ratio) * effect.charge.windup : 0;
    if (!this.sounded && left <= ORB_LEAD) this.sounded = play('swordsman-orb');
    // 칼끝을 따라 옆에서 앞으로 돌아 나오며 커진다. 앞을 향하는 순간 떠난다.
    const { pos, facing } = world.player;
    const a = Math.atan2(facing.y, facing.x) - SWING * (1 - charging.ratio);
    const at = toScreen({ x: pos.x + Math.cos(a) * AHEAD, y: pos.y + Math.sin(a) * AHEAD });
    const [x, y] = [at.x, at.y - HEIGHT];
    this.charge.draw(look, deltaMs / 1000, 0.1 + charging.ratio * (BUD - 0.1), x, y, at.y + 1);
  }

  /** 검기를 떨쳐 내는 칼의 궤적. 멀리 닿는 검기로 보이지 않게 몸 가까이에만 그린다 */
  private swing(look: OrbLook, world: World): void {
    const { pos, facing } = world.player;
    const { x, y } = toScreen(pos);
    const d = toScreen(facing);
    // 바닥에 누운 호이므로 화면의 세로를 두 배로 펴서 각도를 잰다
    const a = Math.atan2(d.y * 2, d.x);
    const tint = look.gold ? GOLD : BLUE;
    const depth = y + (d.y >= 0 ? 2 : -1);
    this.effects.arc('slashArc', x, y - HEIGHT * 0.8, { from: a - SWING, to: a + 0.25, reach: 0.95, reachTo: 1.15, flip: false, tint, alpha: 0.75, duration: 260, depth });
    this.effects.arc('bladeEdge', x, y - HEIGHT * 0.8, { from: a - SWING, to: a + 0.3, reach: 0.95, reachTo: 1.2, flip: false, tint: PALE, duration: 230, depth: depth + 0.1 });
  }

  private release(shot: Projectile, view: OrbView): void {
    const look = ORB_LOOKS[shot.tier];
    const from = toScreen(shot.pos);
    const d = toScreen(shot.dir);
    const angle = Math.atan2(d.y, d.x);
    const [x, y] = [from.x + d.x * AHEAD, from.y + d.y * AHEAD - HEIGHT];
    view.last = { x, y };
    if (!this.sounded) play('swordsman-orb', { skip: ORB_LEAD - 0.03 });
    this.sounded = false;
    this.effects.flash('orbWave', x, y, { from: look.size / 200, to: look.size / 62, duration: 260, tint: look.gold ? GOLD : PALE });
    if (this.busy) return;
    this.effects.flash('spark', x, y, { from: 2.5, to: 2.5 + look.rays * 0.35, duration: 170, rotation: angle, tint: PALE });
    this.effects.shards(Math.ceil(look.shards / 2), x, y, look.gold);
    if (look.launch) this.effects.flash('shockRing', from.x, from.y, { from: 0.3, to: look.launch, duration: 380, depth: -1e6 + 25, tint: look.gold ? GOLD : BLUE });
    if (!look.runes) return;
    this.effects.flash('critBurst', x, y, { from: 0.4, to: 1.2, duration: 240, tint: 0xbfe6ff });
    this.effects.flash('orbRunes', x, y, { from: 0.5, to: 1.7, duration: 420, tint: GOLD });
  }

  private fly(shot: Projectile, view: OrbView, deltaMs: number): void {
    const look = ORB_LOOKS[shot.tier];
    const p = toScreen(shot.pos);
    const d = toScreen(shot.dir);
    // 손 앞에서 떠난 공이 실제 자리로 곧 합쳐진다.
    const ahead = AHEAD * Math.max(0, 1 - view.travelled / 90);
    const [x, y] = [p.x + d.x * ahead, p.y + d.y * ahead - HEIGHT];
    view.travelled += Math.hypot(x - view.last.x, y - view.last.y);
    // 잔상은 지나온 길에 고르게 남긴다. 단계가 높을수록 오래 남아 여럿이 보인다.
    const gap = Math.hypot(x - view.last.x, y - view.last.y);
    const most = plain() ? Math.ceil(look.ghosts / 2) : look.ghosts;
    if (gap >= GHOST_GAP) {
      if (!this.busy) {
        const count = Math.min(3, Math.floor(gap / GHOST_GAP));
        for (let i = 0; i < count; i++) {
          const k = i / count;
          const [gx, gy] = [view.last.x + (x - view.last.x) * k, view.last.y + (y - view.last.y) * k];
          const size = look.size / 92;
          this.effects.flash(look.ghost, gx, gy, { from: size * 0.88, to: size * 0.3, duration: GHOST_MS * (0.5 + most * 0.12), rotation: view.travelled * 0.05 + k, tint: look.gold && i % 2 ? GOLD : BLUE, depth: p.y });
        }
        if (look.spray && !plain()) this.effects.shards(look.spray, x, y, look.gold);
      }
      view.last = { x, y };
    }
    view.sinceWave += deltaMs;
    if (look.wave > 0 && view.sinceWave >= look.wave && !plain() && !this.busy) {
      view.sinceWave = 0;
      this.effects.flash('orbWave', x, y, { from: look.size / 110, to: look.size / 58, duration: 230, tint: look.gold ? GOLD : BLUE, depth: p.y });
    }
    view.draw(look, deltaMs / 1000, Math.min(1, BUD + (1 - BUD) * (view.travelled / GROW_PX)), x, y, p.y + 1);
  }

  /** 맞은 자리에 둥근 충격파와 기운의 파편을 낸다. */
  hit(x: number, y: number, footY: number, tier: number): void {
    const look = ORB_LOOKS[tier];
    const size = look.size / 92;
    this.effects.flash('swordOrb', x, y, { from: size, to: size * 1.7, duration: 170, tint: PALE });
    // 이펙트가 이미 많으면 가운데 빛과 충격파 하나만 남긴다.
    const busy = this.busy;
    for (let i = 0; i < (busy ? 1 : look.rings); i++) {
      const wave = () => this.effects.flash('orbWave', x, y, { from: size * 0.4, to: size * (1.35 + i * 0.4), duration: 300 + i * 50, tint: look.gold && i % 2 ? GOLD : i ? BLUE : PALE });
      if (i === 0) wave();
      else if (!plain()) this.scene.time.delayedCall(i * 65, wave);
    }
    if (busy) return;
    const rays = plain() ? Math.min(4, look.rays) : look.rays;
    const turn = Math.random() * 6;
    for (let i = 0; i < rays; i++) {
      const a = turn + (i / rays) * Math.PI * 2;
      const r = look.size * (0.9 + Math.random() * 0.5);
      this.effects.flash('spark', x, y, { from: 1.2 + look.rays * 0.13, to: 0.5, duration: 280, rotation: a, toX: x + Math.cos(a) * r, toY: y + Math.sin(a) * r, tint: look.gold && i % 2 ? GOLD : BLUE });
    }
    this.effects.shards(look.shards, x, y, look.gold);
    if (look.quake) this.effects.flash('shockRing', x, footY, { from: 0.25, to: look.quake, duration: 380, depth: -1e6 + 25, tint: BLUE });
    if (look.runes) this.effects.flash('orbRunes', x, y, { from: 0.4, to: 1.9, duration: 520, rotation: turn, tint: GOLD });
    if (look.pillar) this.effects.flash('pillar', x, footY - 120, { from: 0.4, to: look.pillar, duration: 460, depth: footY - 1, tint: look.gold ? GOLD : BLUE });
  }
}
