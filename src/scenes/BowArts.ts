import Phaser from 'phaser';
import type { EffectKey } from '../assets/manifest/effects';
import { addImage, imageScale, setImage } from '../assets/textures';
import type { ActorView } from '../characters/ActorView';
import type { Projectile, ProjectileKind } from '../combat/Projectile';
import { SKILLS } from '../data/skills';
import { toScreen } from '../systems/iso';
import type { Vec2 } from '../systems/math';
import type { World } from '../systems/World';
import { artRise, isRich } from './artRise';
import { BOW_LOOKS, isBowArt, type BowArt, type BowLook } from './bowLooks';
import { soften } from './effectLevel';
import { GROUND, SHOT_HEIGHT as HEIGHT, type CombatEffects } from './CombatEffects';

/** 한 번에 달빛이 내리는 적의 수 */
const MARKED = 4;
/** 화살촉이 그림의 가운데에서 앞으로 나온 만큼(px) */
const TIP: Partial<Record<ProjectileKind, number>> = { arrow: 40, piercingArrow: 84 };
/** 빛의 머리가 그림에서 있는 자리(0~1) */
const HEAD = 224 / 240;
const TAU = Math.PI * 2;

interface Flight { look: BowLook; id: BowArt; tint: number; body: Phaser.GameObjects.Image; core: Phaser.GameObjects.Image; angle: number; last: Vec2; way: number; rings: number; hits: number }

/**
 * 궁수의 무공 여섯이 열 단계마다 보이는 모습. 1단계의 모습은 CombatEffects가 전과 같이 그리고, 여기서는 그 위에 겹친다.
 * 화살이 언제 어디에 맞는지, 얼마나 막고 채우는지는 읽기만 한다.
 */
export class BowArts {
  private readonly looks = new Map<BowArt, BowLook>();
  private readonly stages = new Map<string, number>();
  private readonly flying = new Map<Projectile, Flight>();
  private readonly spare: Phaser.GameObjects.Image[] = [];
  /** 이번 장면에 맞은 자리. 만월경은 맞은 뒤에 썼다고 알려 오므로 모아 둔다 */
  private recent: { x: number; y: number; footY: number }[] = [];
  private shots = 0;
  private readonly shell: Phaser.GameObjects.Image[] = [];
  private readonly drops: Phaser.GameObjects.Image[] = [];
  private time = 0;
  private echo = 0;
  private dashed = false;

  constructor(private readonly scene: Phaser.Scene, private readonly effects: CombatEffects) {}

  /** 화살의 그림. 이격필살의 불꽃은 본래 주황이라, 색이 바뀌는 6단계부터는 빛깔 없는 화살에 단계의 빛을 입힌다 */
  shotKey(shot: Projectile): ProjectileKind {
    return shot.kind === 'piercingArrow' && shot.cast && this.stageOf(shot.cast.id) >= 6 ? 'arrow' : shot.kind;
  }

  private stageOf(id: string): number {
    return this.stages.get(id) ?? 1;
  }

  /** 무공을 썼다. stage는 1부터, radius는 만월경이 닿는 거리(칸). 바탕의 빛에 쓸 색을 돌려준다 */
  begin(id: BowArt, stage: number, x: number, footY: number, radius: number): number {
    const look = soften(BOW_LOOKS[id][stage - 1]);
    this.looks.set(id, look);
    this.stages.set(id, stage);
    const { effects } = this;
    const { effect } = SKILLS[id];
    const time = id === 'volley' && effect.kind === 'shot' ? 460 + effect.interval * 1000 * effect.arrows[1] : 480;
    this.shots = 0;
    artRise(effects, look, x, footY, time);
    if (look.quake && id !== 'heavyShot') this.quake(look, x, footY, id === 'fullMoon' ? radius / 2.6 : 0.7);
    if (id === 'volley') this.wheel(look, x, footY, time);
    else if (id === 'fullMoon') this.moon(look, x, footY, radius);
    else if (id === 'waterGuard') this.spring(look, x, footY);
    else if (id === 'calmMind') this.lotus(look, x, footY);
    else if (id === 'skyStep') this.scatter(look, x, footY - 10, 70, 0.3);
    return look.tints[0];
  }

  private quake(look: BowLook, x: number, footY: number, scale: number): void {
    const size = look.quake * scale;
    this.effects.flash('shockRing', x, footY, { from: size * 0.3, to: size, duration: 440, depth: GROUND, tint: look.tints[0] });
    if (look.crack) this.effects.flash('crack', x, footY, { from: size * 0.45, to: size * 0.6, duration: 700, additive: false, depth: -1e6 + 20, alpha: 0.85 });
  }

  /** 둘레로 흩어지는 빛줄기. flat은 땅에 누운 정도 */
  private scatter(look: BowLook, x: number, y: number, r: number, flat: number, rise = 0): void {
    const n = isRich(this.effects) ? look.sparks : Math.ceil(look.sparks / 3);
    for (let i = 0; i < n; i++) {
      const a = ((i + 0.5) / n) * TAU;
      const [dx, dy] = [Math.cos(a), Math.sin(a) * flat];
      this.effects.flash('spark', x + dx * r * 0.4, y + dy * r * 0.4, { from: 1.1, to: 0.45, duration: 300 + (i % 3) * 70, rotation: Math.atan2(dy * r - rise, dx * r), toX: x + dx * r, toY: y + dy * r - rise, tint: i % 3 === 2 ? look.inner : look.tints[i % look.tints.length] });
    }
  }

  /** 연환격: 이어지는 화살처럼 몸을 도는 고리 */
  private wheel(look: BowLook, x: number, footY: number, time: number): void {
    this.scatter(look, x, footY - 40, 56, 0.6);
    const n = isRich(this.effects) ? look.motif : Math.min(1, look.motif);
    for (let i = 0; i < n * 2; i++) {
      const from = (i / (n * 2)) * TAU;
      this.effects.arc('bladeEdge', x, footY - 16 - (i % n) * 16, { from, to: from + 4.2, reach: 0.62 + (i % n) * 0.1, reachTo: 0.8 + (i % n) * 0.1, flip: false, tint: look.tints[i % look.tints.length], alpha: 0.75, delay: i * 40, duration: time * 0.8, depth: footY + (i % 2 ? 1 : -1) });
    }
  }

  /** 만월경: 달이 뜨고, 실제로 닿는 테두리까지 달빛이 퍼진다 */
  private moon(look: BowLook, x: number, footY: number, radius: number): void {
    const { effects } = this;
    const rich = isRich(effects);
    const [tint] = look.tints;
    if (look.halo) {
      effects.arc('bowMoon', x, footY, { from: 0, to: 0.3, reach: radius * 0.5, reachTo: radius * 1.2, flip: false, tint, alpha: look.gold ? 0.22 : 0.34, duration: 560, depth: GROUND + 2 });
      effects.flash('bowMoon', x, footY - 124, { from: 0.35 + look.halo * 0.2, to: 0.45 + look.halo * 0.42, duration: 900, depth: footY - 2, tint, additive: false });
      // 달무늬가 드러나도록 밝은 빛을 한 겹 더한다
      effects.flash('bowMoon', x, footY - 124, { from: 0.35 + look.halo * 0.2, to: 0.45 + look.halo * 0.42, duration: 900, depth: footY - 1.9, tint: look.inner, alpha: 0.42 });
    }
    // 테두리를 따라 도는 달빛. 닿는 거리에 맞춘다
    const n = rich ? look.trail : Math.min(2, look.trail);
    for (let i = 0; i < n; i++) {
      const from = (i / n) * TAU;
      effects.arc('bladeEdge', x, footY - 14, { from, to: from + 1.5, reach: radius * 0.72, reachTo: radius, flip: false, tint: i % 2 && !look.gold ? look.inner : tint, alpha: 0.85, duration: 420, depth: footY + (Math.sin(from + 0.8) > 0 ? 2 : -2) });
      if (look.outer && rich) effects.arc('bladeEdge', x, footY - 14, { from: from + 0.6, to: from + 1.9, reach: radius, reachTo: radius * look.outer, flip: false, tint, alpha: 0.25, delay: 70, duration: 420, depth: footY - 3 });
    }
    // 큰 달의 둘레를 도는 초승달
    for (let i = 0; i < (rich ? look.motif : 0); i++) {
      const a = (i / look.motif) * TAU;
      effects.flash('bladeMoon', x + Math.cos(a) * 40, footY - 124 + Math.sin(a) * 40, { from: 0.3, to: 0.5, duration: 620, rotation: a, toX: x + Math.cos(a + 0.7) * 92, toY: footY - 124 + Math.sin(a + 0.7) * 76, depth: footY - 1, tint: look.inner, alpha: 0.7 });
    }
    this.scatter(look, x, footY - 20, radius * 66, 0.5);
    for (const at of this.recent.slice(0, MARKED)) {
      if (Math.hypot(at.x - x, (at.footY - footY) * 2) > (radius + 1.5) * 68) continue;
      if (look.aura) effects.flash('bladeAura', at.x, at.footY - 66, { from: 0.6 + look.aura * 0.2, to: 0.8 + look.aura * 0.35, duration: 420, depth: at.footY + 2, tint });
      this.strike(look, tint, at.x, at.y, null);
    }
  }

  /** 수벽: 발밑에서 물결이 차오른다 */
  private spring(look: BowLook, x: number, footY: number): void {
    const n = isRich(this.effects) ? look.trail : Math.min(1, look.trail);
    for (let i = 0; i < n; i++) this.effects.arc('orbWave', x, footY - 8 - i * 20, { from: 0, to: 0, reach: 0.5, reachTo: 1.25 - i * 0.1, flip: false, tint: look.tints[i % look.tints.length], alpha: 0.9, delay: i * 70, duration: 420, depth: footY + (i % 2 ? 1 : -1) });
    this.scatter(look, x, footY - 24, 62, 0.5, 34);
  }

  /** 도심경: 발밑에 연꽃이 피고 둘레로 빛이 오른다 */
  private lotus(look: BowLook, x: number, footY: number): void {
    const { effects } = this;
    const [tint] = look.tints;
    if (look.halo) {
      effects.arc('bowLotus', x, footY, { from: -0.3, to: 0.2, reach: 0.4, reachTo: 0.75 + look.halo * 0.5, flip: false, tint, duration: 1000, depth: GROUND + 2 });
      if (look.halo >= 1 && isRich(effects)) effects.arc('bowLotus', x, footY, { from: 0.4, to: -0.3, reach: 0.25, reachTo: 0.4 + look.halo * 0.3, flip: false, tint: look.tints[1] ?? look.inner, delay: 90, duration: 1000, depth: GROUND + 3 });
    }
    const n = isRich(effects) ? look.trail : Math.min(1, look.trail);
    for (let i = 0; i < n; i++) effects.arc('orbWave', x, footY - i * 26, { from: 0, to: 0, reach: 0.95 - i * 0.08, reachTo: 0.5, flip: false, tint, alpha: 0.6, delay: i * 110, duration: 520, depth: footY + (i % 2 ? 1 : -1) });
    // 위로 떠오르는 꽃빛
    for (let i = 0; i < (isRich(effects) ? look.sparks : Math.ceil(look.sparks / 3)); i++) {
      const a = i * 2.4;
      const [px, py] = [x + Math.cos(a) * 46, footY - 6 + Math.sin(a) * 20];
      effects.flash('glow', px, py, { from: 0.34, to: 0.12, duration: 620 + (i % 4) * 110, toX: x + Math.cos(a + 0.8) * 30, toY: py - 86 - (i % 3) * 22, depth: footY + (Math.sin(a) > 0 ? 2 : -2), tint: i % 2 ? look.inner : look.tints[i % look.tints.length] });
    }
    if (look.motif) effects.flash('orbWave', x, footY - 84, { from: 0.35, to: 0.5 + look.motif * 0.07, duration: 820, depth: footY - 1, tint, alpha: 0.85 });
  }

  /** 맞은 자리. 화살이면 뚫고 지나간 쪽을 함께 보인다 */
  private strike(look: BowLook, tint: number, x: number, y: number, angle: number | null): void {
    const { effects } = this;
    const rich = isRich(effects);
    if (look.ring) effects.flash('orbWave', x, y, { from: 0.25, to: look.ring, duration: 280, tint });
    if (angle !== null && look.trail) {
      effects.flash('bladeLance', x, y, { from: 0.25 + look.halo * 0.12, to: 0.4 + look.halo * 0.3, duration: 240, rotation: angle, toX: x + Math.cos(angle) * 26, toY: y + Math.sin(angle) * 26, tint });
      if (look.motif && rich) for (const s of [-1, 1]) effects.flash('bladeLance', x, y, { from: 0.2, to: 0.26 + look.halo * 0.16, duration: 260, rotation: angle + s * 0.5, toX: x + Math.cos(angle + s * 0.5) * 24, toY: y + Math.sin(angle + s * 0.5) * 24, tint: look.inner, alpha: 0.7 });
    }
    if (look.shards) effects.shards(rich ? look.shards : 2, x, y, look.gold);
    if (look.gold && rich) effects.flash('critBurst', x, y, { from: 0.4, to: 1, duration: 300, tint: 0xff8a70, alpha: 0.65 });
  }

  /** 적이 맞았다. dir은 화살이 가진 방향 그대로이므로 어느 화살인지 알 수 있다. 처음 맞은 적이면 흔들림의 세기를 돌려준다 */
  hit(dir: Vec2, x: number, y: number, footY: number, angle: number): number {
    this.recent.push({ x, y, footY });
    for (const [shot, f] of this.flying) {
      if (shot.dir !== dir) continue;
      this.strike(f.look, f.tint, x, y, angle);
      if (f.hits++ > 0 || f.id !== 'heavyShot') return 0;
      if (f.look.quake) this.quake(f.look, x, footY, 0.8);
      return f.look.shake;
    }
    return 0;
  }

  /** 물의 막이 피해를 대신 받았다 */
  absorbed(x: number, y: number): void {
    const look = this.looks.get('waterGuard');
    if (!look?.halo) return;
    this.effects.flash('orbWave', x, y, { from: 0.3, to: 0.6 + look.halo * 0.4, duration: 300, tint: look.tints[0] });
    this.effects.shards(Math.ceil(look.shards / 2), x, y, look.gold);
  }

  /** 매 장면, 일어난 일을 모두 알린 뒤에 부른다 */
  update(deltaMs: number, world: World, view: ActorView): void {
    this.recent.length = 0;
    this.time += deltaMs;
    const live = new Set<Projectile>();
    for (const shot of world.playerShots) {
      const id = shot.cast?.id;
      if (!isBowArt(id)) continue;
      const look = this.looks.get(id);
      if (!look?.trail) continue;
      live.add(shot);
      this.fly(shot, this.flying.get(shot) ?? this.launch(shot, id, look));
    }
    for (const [shot, f] of this.flying) {
      if (live.has(shot)) continue;
      this.flying.delete(shot);
      this.give(f.body);
      this.give(f.core);
      this.effects.flash('glow', f.last.x, f.last.y, { from: 0.6, to: 1.2 + f.look.halo * 0.5, duration: 180, tint: f.tint });
    }
    this.guard(world);
    this.windstep(deltaMs, world, view);
  }

  private take(key: EffectKey): Phaser.GameObjects.Image {
    return setImage(this.spare.pop() ?? addImage(this.scene, key), key).setBlendMode(Phaser.BlendModes.ADD).setOrigin(0.5).setRotation(0).setFlipX(false).setAlpha(1).setVisible(true);
  }

  private give(img: Phaser.GameObjects.Image): void {
    this.spare.push(img.setVisible(false));
  }

  private launch(shot: Projectile, id: BowArt, look: BowLook): Flight {
    const { effects } = this;
    const from = toScreen(shot.pos);
    const d = toScreen(shot.dir);
    const angle = Math.atan2(d.y, d.x);
    const tint = look.tints[this.shots++ % look.tints.length];
    const [body, core] = [this.take('bowComet').setOrigin(HEAD, 0.5), this.take('bowComet').setOrigin(HEAD, 0.5)];
    const f: Flight = { look, id, tint, body, core, angle, last: { x: from.x, y: from.y - HEIGHT }, way: 0, rings: 0, hits: 0 };
    this.flying.set(shot, f);
    const [mx, my] = [from.x + Math.cos(angle) * 34, from.y - HEIGHT + Math.sin(angle) * 30];
    if (look.halo) effects.flash('orbWave', mx, my, { from: 0.2, to: 0.35 + look.halo * (id === 'heavyShot' ? 0.6 : 0.25), duration: 240, tint });
    if (id !== 'heavyShot') return f;
    if (look.halo) effects.flash('bladeLance', mx, my, { from: 0.4, to: 0.6 + look.halo * 0.4, duration: 260, rotation: angle, tint: look.inner });
    if (look.quake) this.quake(look, from.x, from.y, 0.7);
    this.scatter(look, mx, my, 48, 0.8);
    return f;
  }

  private fly(shot: Projectile, f: Flight): void {
    const { effects } = this;
    const { look, angle, tint } = f;
    const p = toScreen(shot.pos);
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
    const [x, y] = [p.x, p.y - HEIGHT];
    const tip = TIP[this.shotKey(shot)] ?? 40;
    const big = f.id === 'heavyShot' ? 1 : 0.62;
    const size = (0.34 + look.halo * 0.5) * big;
    const beat = 1 + Math.sin(this.time / 28) * 0.06;
    const base = imageScale(this.scene, 'bowComet');
    // 빛의 머리를 화살촉에 맞춘다. 화살보다 앞으로 나가 보이지 않게 한다
    f.body.setPosition(x + cos * tip, y + sin * tip).setRotation(angle).setDepth(p.y + 1.1).setTint(tint).setScale(base * size, base * size * beat).setAlpha(Math.min(1, 0.45 + look.halo * 0.5));
    f.core.setPosition(x + cos * tip, y + sin * tip).setRotation(angle).setDepth(p.y + 1.2).setTint(look.inner).setScale(base * size * 0.7, base * size * 0.42).setAlpha(look.halo ? 0.9 : 0);
    const moved = Math.hypot(x - f.last.x, y - f.last.y);
    if (moved < 20) return;
    const rich = isRich(effects);
    // 지나온 길에 빛을 고르게 남긴다. 단계가 높을수록 오래 남는다
    const steps = rich ? Math.min(3, Math.floor(moved / 20)) : 1;
    for (let i = 0; i < steps; i++) {
      const [gx, gy] = [f.last.x + (x - f.last.x) * (i / steps), f.last.y + (y - f.last.y) * (i / steps)];
      const at = f.way + (moved * i) / steps;
      effects.flash('bladeLance', gx, gy, { from: size * 0.55, to: size * 0.25, duration: 90 + look.trail * 55, rotation: angle, tint, alpha: 0.55, depth: p.y });
      if (!look.motif || !rich) continue;
      // 화살을 나선으로 감는 빛
      const wave = Math.sin(at / 26) * (f.id === 'heavyShot' ? 17 : 11);
      for (const s of f.id === 'heavyShot' ? [1, -1] : [1]) effects.flash('glow', gx - sin * wave * s, gy + cos * wave * s, { from: 0.26 * big + 0.05, to: 0.06, duration: 200 + look.trail * 30, tint: s > 0 ? look.inner : tint, depth: p.y + (Math.cos(at / 26) * s > 0 ? 2 : 0) });
    }
    f.way += moved;
    f.last = { x, y };
    // 이격필살: 바람을 꿰뚫은 고리를 길에 남긴다
    if (f.id === 'heavyShot' && f.rings < (rich ? look.motif : Math.min(1, look.motif)) && f.way > 50 + f.rings * 75) {
      f.rings++;
      effects.flash('bowRing', x, y, { from: 0.35, to: 0.6 + look.halo * 0.4, duration: 420, rotation: angle, tint: f.rings % 2 ? tint : look.inner, depth: p.y });
    }
  }

  /** 수벽이 이어지는 동안 몸을 둘러싼 물의 막과 도는 물방울 */
  private guard(world: World): void {
    const { player } = world;
    const look = player.shield ? soften(BOW_LOOKS.waterGuard[player.skills.artLevel('waterGuard')]) : null;
    const shells = look?.halo ? (look.gold && isRich(this.effects) ? 2 : 1) : 0;
    const drops = look ? (isRich(this.effects) ? look.motif + (look.trail ? 1 : 0) : Math.min(2, look.motif)) : 0;
    this.resize(this.shell, shells, 'bowShell');
    this.resize(this.drops, drops, 'glow');
    if (!look) return;
    const { x, y } = toScreen(player.pos);
    const t = this.time / 1000;
    // 사라지기 전 마지막 1초는 옅어진다
    const fade = Math.min(1, player.shield!.left);
    this.shell.forEach((img, i) => {
      const s = imageScale(this.scene, 'bowShell') * (0.6 + look.halo * 0.12 + i * 0.07);
      const beat = Math.sin(t * 3 + i * 2) * 0.02;
      img.setPosition(x, y - 46).setDepth(y + 1.3 + i * 0.1).setFlipX(i === 1).setTint(look.tints[(i + 1) % look.tints.length]).setScale(s * (1 + beat), s * (1 - beat)).setAlpha(fade * (i ? 0.25 : Math.min(0.62, 0.3 + look.halo * 0.3)));
    });
    const glow = imageScale(this.scene, 'glow');
    this.drops.forEach((img, i) => {
      const a = t * 2.4 + (i / drops) * TAU;
      img.setPosition(x + Math.cos(a) * 52, y - 40 + Math.sin(a) * 20 - Math.sin(t * 2 + i) * 14).setDepth(y + (Math.sin(a) > 0 ? 2 : -2)).setTint(i % 2 ? look.inner : look.tints[0]).setScale(glow * (0.22 + look.halo * 0.1)).setAlpha(fade);
    });
  }

  private resize(list: Phaser.GameObjects.Image[], n: number, key: EffectKey): void {
    while (list.length > n) this.give(list.pop()!);
    while (list.length < n) list.push(this.take(key));
  }

  /** 비천보: 물러나는 길에 몸의 잔상과 바람을 남긴다 */
  private windstep(deltaMs: number, world: World, view: ActorView): void {
    const look = this.looks.get('skyStep');
    const { dashing } = world.player;
    if (!look?.trail || (!dashing && !this.dashed)) return;
    const { effects } = this;
    const { x, y } = view.sprite;
    const [tint] = look.tints;
    const away = toScreen({ x: -world.player.facing.x, y: -world.player.facing.y });
    const angle = Math.atan2(away.y, away.x);
    if (!dashing) {
      // 내려선 자리
      this.dashed = false;
      if (look.quake) this.quake(look, x, y, 0.55);
      if (look.halo) this.scatter(look, x, y - 8, 58, 0.4);
      // 내려서며 등 뒤로 바람의 날개를 편다
      const pairs = isRich(effects) ? Math.ceil(look.motif / 2) : Math.min(1, look.motif);
      for (let i = 0; i < pairs; i++) for (const s of [-1, 1]) {
        const size = 0.3 + look.halo * 0.3 - i * 0.13;
        effects.flash('bowWing', x + s * 40, y - 66 + i * 16, { from: size * 0.6, to: size, duration: 620 - i * 60, flipX: s > 0, rotation: s * i * 0.32, toX: x + s * (18 + size * 86), toY: y - 74 + i * 24, tint: i ? look.inner : tint, alpha: 0.9 - i * 0.2, depth: y - 0.5 - i * 0.1 });
      }
      return;
    }
    if (!this.dashed) {
      this.dashed = true;
      this.echo = 0;
    }
    this.echo -= deltaMs;
    if (this.echo > 0) return;
    this.echo = isRich(effects) ? 80 - look.trail * 10 : 90;
    for (const part of view.figure) effects.copy(part, { duration: 160 + look.trail * 50, tint, alpha: 0.35 + look.trail * 0.07, depth: y - 1 });
    if (!look.halo) return;
    for (let i = 0; i < (isRich(effects) ? 3 : 1); i++) {
      const up = 18 + i * 26;
      effects.flash('bladeLance', x, y - up, { from: 0.25 + look.halo * 0.2, to: 0.5 + look.halo * 0.25, duration: 260, rotation: angle, toX: x - Math.cos(angle) * 30, toY: y - up - Math.sin(angle) * 30, tint: i === 1 ? look.inner : tint, alpha: 0.6, depth: y - 1.5 });
    }
  }
}
