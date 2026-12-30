import type Phaser from 'phaser';
import { SKILLS } from '../data/skills';
import { settings } from '../systems/settings';
import { CIRCLE_W, GROUND, WIDE, WIDE_TURNS, type CombatEffects } from './CombatEffects';
import { SLASH_LOOKS, type SlashArt, type SlashLook } from './slashLooks';

/** 겹친 빛이 이보다 많으면 실제로 닿는 검기는 그대로 두고 꾸밈을 줄인다. 무공 하나는 10단계라도 이 안에 든다 */
const BUSY = 90;
/** 한 번에 칼자국을 남기는 적의 수 */
const MARKED = 4;
const ROSE = 0xff8a70;

export interface SlashInfo { x: number; y: number; footY: number; angle: number; reach: number; arc: number; flip: boolean; hits: number }

/**
 * 일섬, 연환검, 반월참의 열 단계 모습. 실제로 닿는 자리를 보이는 검기는 CombatEffects.slash가 전과 같은 크기로 그리고,
 * 여기서는 그 위에 잔상, 칼날, 기운, 땅의 충격을 겹친다. 게임의 규칙에는 아무것도 하지 않는다.
 */
export class SwordArts {
  private art: SlashArt | null = null;
  private look: SlashLook = SLASH_LOOKS.flash[0];
  /** 이번 무공에서 몇 번째 검격인지와 모두 몇 번인지 */
  private index = 0;
  private total = 1;
  private marks = 0;
  /** 이번 검격에 이미 적을 벴는지 */
  private shaken = false;

  constructor(private readonly scene: Phaser.Scene, private readonly effects: CombatEffects) {}

  /** 이번 검격의 색 */
  private get tint(): number {
    const { tints } = this.look;
    return tints[Math.max(0, this.index - 1) % tints.length];
  }

  private get rich(): boolean {
    return !settings.lowSpec && this.effects.layers < BUSY;
  }

  /** 무공을 쓰기 시작했다. stage는 1부터, total은 이어 벨 횟수 */
  begin(id: SlashArt, stage: number, total: number, x: number, footY: number): void {
    const look = SLASH_LOOKS[id][stage - 1];
    Object.assign(this, { art: id, look, index: 0, total, marks: 0 });
    const { effects } = this;
    const { effect } = SKILLS[id];
    const time = 420 + (effect.kind === 'slash' ? effect.interval * 1000 * (total - 1) : 0);
    if (look.aura) {
      const tint = look.tints[0];
      effects.flash('bladeAura', x, footY - 52, { from: 0.75, to: 0.95 + look.aura * 0.3, duration: time, depth: footY - 1, tint, alpha: Math.min(1, look.aura) });
      if (this.rich) {
        effects.flash('bladeAura', x, footY - 44, { from: 0.55, to: 0.8, duration: time * 0.8, depth: footY + 1, tint: look.inner, alpha: look.aura * 0.35 });
        effects.flash('glow', x, footY - 44, { from: 1.4, to: 2.2 + look.aura, duration: time, depth: footY - 2, tint, alpha: 0.5 });
      }
    }
    if (look.pillar) effects.flash('bladeAura', x, footY - 100 * look.pillar, { from: look.pillar * 1.3, to: look.pillar * 1.8, duration: time + 260, depth: footY - 3, tint: look.tints[0] });
    // 10단계: 몸을 감싸고 두 겹으로 퍼지는 고리
    if (look.runes && this.rich) for (const i of [0, 1]) effects.arc('orbWave', x, footY, { from: 0, to: 1, reach: 1 + i * 0.3, reachTo: 1.9 + i * 0.3, flip: false, tint: i ? look.inner : look.tints[0], alpha: 0.8, delay: 60 + i * 110, duration: 460, depth: footY - 4 });
    if (look.runes) effects.arc('orbRunes', x, footY, { from: 0, to: 1.1, reach: 1, reachTo: 1.12, flip: false, tint: look.tints[0], duration: time + 260, depth: GROUND + 1 });
    // 반월참은 뒤로 달이 뜬다.
    if (id === 'crescent' && look.motif) this.moonrise(look, x, footY);
  }

  private moonrise(look: SlashLook, x: number, footY: number): void {
    const size = 0.9 + look.motif * 0.16;
    this.effects.flash('bladeMoon', x - 14, footY - 70, { from: size, to: size * 1.1, duration: 720, depth: footY - 2, rotation: -0.6, tint: look.tints[0], alpha: Math.min(1, 0.66 + look.motif * 0.08) });
    this.effects.flash('glow', x + 22, footY - 84, { from: 1.6 + look.motif * 0.5, to: 3 + look.motif * 0.6, duration: 640, depth: footY - 3, tint: look.tints[0], alpha: 0.45 });
    if (look.gold && this.rich) this.effects.flash('orbWave', x, footY - 62, { from: size * 1.2, to: size * 1.5, duration: 560, depth: footY - 3, tint: look.inner, alpha: 0.45 });
  }

  /** 칼이 지나갔다. 실제로 닿는 검기는 부른 쪽이 돌려받은 색으로 그린다 */
  slash(s: SlashInfo): number {
    this.index++;
    const { look, effects, art, tint } = this;
    const last = this.index >= this.total;
    this.marks = Math.min(MARKED, s.hits);
    this.shaken = false;
    const { x, y, footY, angle, reach, flip } = s;
    const side = flip ? -1 : 1;
    const depth = footY + (Math.sin(angle) >= 0 ? 2 : -2);
    const { rich } = this;
    const turns = s.arc > WIDE ? WIDE_TURNS : [0];
    const [dx, dy] = [Math.cos(angle), Math.sin(angle) * 0.5];
    for (const turn of turns) {
      const a = angle + turn;
      for (let i = 0; i < (rich ? look.ghosts : Math.min(1, look.ghosts)); i++) {
        effects.arc('slashArc', x, y, { from: a - (0.62 + i * 0.12) * side, to: a + (0.1 - i * 0.14) * side, reach: reach * (0.88 - i * 0.07), reachTo: reach * (1 - i * 0.06), flip, tint: look.edge || i % 2 ? tint : look.inner, alpha: 0.4 / (1 + i * 0.5), delay: 24 + i * 26, duration: 230 + i * 30, depth: depth - 0.1 });
      }
      if (look.edge) effects.arc('bladeEdge', x, y, { from: a - 0.6 * side, to: a + 0.26 * side, reach: reach * 0.94, reachTo: reach * 1.04, flip, tint: look.inner, alpha: look.edge * 0.8, duration: 260, depth: depth + 0.1 });
      if (look.outer && rich) effects.arc('bladeEdge', x, y, { from: a - 0.4 * side, to: a + 0.3 * side, reach, reachTo: reach * look.outer, flip, tint, alpha: 0.26, delay: 40, duration: 380, depth: depth - 0.2 });
      if (look.twin && rich && art !== 'chainBlade') effects.arc('bladeEdge', x, y, { from: a + 0.6 * side, to: a - 0.3 * side, reach: reach * 0.62, reachTo: reach * 0.76, flip: !flip, tint, alpha: look.twin * 0.75, delay: 50, duration: 260, depth: depth + 0.1 });
    }
    if (look.motif) {
      if (art === 'flash') this.lances(s, dx, dy);
      else if (art === 'chainBlade') this.ring(s, last);
      else for (const turn of [-0.45, 0.45]) effects.arc('bladeMoon', x, y, { from: angle + turn - 0.45 * side, to: angle + turn + 0.2 * side, reach: reach * 0.86, reachTo: reach, flip, tint, alpha: look.gold ? 0.22 : 0.4, duration: 340, depth: depth - 0.3 });
    }
    const sparks = rich ? look.sparks : Math.ceil(look.sparks / 3);
    for (let i = 0; i < sparks; i++) {
      // 칼끝이 지난 선 위에서 바깥으로 튄다.
      const q = angle + ((i + 0.5) / sparks - 0.5) * Math.min(s.arc, 3) * 0.9;
      const [cx, cy] = [Math.cos(q), Math.sin(q) * 0.5];
      const r = reach * CIRCLE_W * 0.5 * 0.86;
      effects.flash('spark', x + cx * r, y + cy * r, { from: 0.7 + look.cutSize * 0.5, to: 0.4, duration: 240 + (i % 3) * 50, rotation: Math.atan2(cy, cx) + 0.9 * side, toX: x + cx * (r + 16 + (i % 3) * 8), toY: y + cy * (r + 16) - 6, tint: look.gold && i % 2 ? look.inner : tint });
    }
    if (last && look.quake) this.quake(look, x + dx * reach * 34, footY + dy * reach * 34, reach);
    return tint;
  }

  /** 일섬: 겨눈 쪽으로 뻗는 한 줄기. 가운데 하나는 닿는 거리에 맞추고, 곁의 것은 옅다 */
  private lances(s: SlashInfo, dx: number, dy: number): void {
    const { look, effects, tint } = this;
    const n = this.rich ? look.motif : 1;
    const span = s.reach * CIRCLE_W * 0.5 * Math.hypot(dx, dy);
    for (let i = 0; i < n; i++) {
      const off = i === 0 ? 0 : Math.ceil(i / 2) * 0.13 * (i % 2 ? 1 : -1);
      const r = Math.atan2(dy, dx) + off;
      const size = (span / 200) * (i === 0 ? 1.15 : 0.95);
      const mid = span * 0.56;
      effects.flash('bladeLance', s.x + Math.cos(r) * mid * 0.8, s.y + Math.sin(r) * mid * 0.8, { from: size * 0.75, to: size * 1.05, duration: 300 + i * 24, rotation: r, toX: s.x + Math.cos(r) * mid, toY: s.y + Math.sin(r) * mid, tint: i === 0 ? look.inner : tint, alpha: i === 0 ? 1 : 0.5 });
    }
  }

  /** 연환검: 칼끝이 그리는 고리. 이어질수록 안팎으로 겹친다. 닿는 곳이 아니라 몸 둘레의 기운이라 작게 돈다 */
  private ring(s: SlashInfo, last: boolean): void {
    const { look, effects, tint } = this;
    const n = this.rich ? look.motif : 1;
    const side = s.flip ? -1 : 1;
    for (let i = 0; i < n; i++) {
      const start = s.angle + Math.PI + i * 2.1;
      effects.arc('bladeEdge', s.x, s.y + 10, { from: start - 1.1 * side, to: start + 1.3 * side, reach: s.reach * (0.5 + i * 0.09), reachTo: s.reach * (0.62 + i * 0.1), flip: s.flip, tint: i % 2 ? look.inner : tint, alpha: 0.6, delay: i * 30, duration: 320, depth: s.footY - 1 });
    }
    if (last) effects.arc('orbWave', s.x, s.y + 6, { from: 0, to: 0.6, reach: 0.5, reachTo: s.reach * 1.5, flip: false, tint, alpha: 0.85, duration: 380, depth: s.footY + 2 });
  }

  /** 마지막 검격이 땅을 울린다 */
  private quake(look: SlashLook, x: number, footY: number, reach: number): void {
    const { effects } = this;
    const size = look.quake * (this.art === 'crescent' ? Math.min(1.25, reach / 2.8) : 0.85);
    effects.flash('shockRing', x, footY, { from: size * 0.3, to: size, duration: 420, depth: GROUND, tint: this.tint });
    if (look.quake > 1.3 && this.rich) this.scene.time.delayedCall(80, () => effects.flash('shockRing', x, footY, { from: size * 0.2, to: size * 0.8, duration: 460, depth: GROUND, tint: look.inner, alpha: 0.7 }));
    if (look.crack) effects.flash('crack', x, footY, { from: size * 0.45, to: size * 0.6, duration: 700, additive: false, depth: -1e6 + 20, alpha: 0.85 });
  }

  /** 이 무공이 적을 벴다. 적에게 칼자국과 파편을 남긴다. 마지막 검격이 처음 맞은 순간이면 흔들림의 세기를 돌려준다 */
  hit(x: number, y: number, footY: number, angle: number): number {
    if (this.marks <= 0) return 0;
    const first = !this.shaken;
    this.shaken = true;
    this.marks--;
    const { look, effects, tint, rich, art } = this;
    const last = this.index >= this.total;
    const cuts = rich ? look.cuts : Math.min(1, look.cuts);
    for (let i = 0; i < cuts; i++) {
      // 일섬은 한 획, 연환검은 엇갈린 획, 반월참은 휩쓴 쪽으로 눕는다.
      const turn = art === 'flash' ? angle - 0.35 + i * 0.22 : art === 'chainBlade' ? (this.index % 2 ? 0.8 : -0.8) + i * 1.5 : angle + 1.25 + i * 0.4;
      effects.flash('bladeLance', x, y, { from: 0.28 * look.cutSize, to: 0.52 * look.cutSize, duration: 230 + i * 50, rotation: turn, tint, alpha: i ? 0.8 : 1 });
    }
    if (look.ring) effects.flash('orbWave', x, y, { from: 0.25, to: look.ring, duration: 280, tint });
    if (look.shards) effects.shards(rich ? look.shards : 2, x, y, look.gold);
    if (look.gold && last && rich) effects.flash('critBurst', x, y, { from: 0.4, to: 1.1, duration: 300, tint: ROSE, alpha: 0.7 });
    if (look.pillar && last && rich) effects.flash('bladeAura', x, footY - 50 * look.pillar, { from: look.pillar * 0.6, to: look.pillar * 0.95, duration: 480, depth: footY + 2, tint });
    return first && last ? look.shake : 0;
  }

  /** 다른 공격이 시작되면 앞의 무공이 남긴 칼자국을 그만 센다 */
  end(): void {
    this.marks = 0;
  }
}
