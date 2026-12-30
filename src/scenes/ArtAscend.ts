import type Phaser from 'phaser';
import { riseOf, type Rise } from '../data/mastery';
import type { SkillId } from '../data/skills';
import { BOW_LOOKS, isBowArt } from './bowLooks';
import { GROUND, type CombatEffects } from './CombatEffects';
import { effectLevel } from './effectLevel';
import { SLASH_LOOKS, isSlashArt } from './slashLooks';

const TAU = Math.PI * 2;
const GOLD = 0xffb52e;
const BLUE = 0x4aa8ff;

/** 기운이 모이다가 터지기까지의 시간(ms). 소리의 타격 시각과 같다 */
const RISE_HIT: Record<Rise, number> = { step: 100, evolve: 420, legend: 740 };

/** 그 무공이 그 단계에서 쓰는 색 */
function colorsOf(id: SkillId, stage: number): { tints: readonly number[]; inner: number } {
  if (isSlashArt(id)) return SLASH_LOOKS[id][stage - 1];
  if (isBowArt(id)) return BOW_LOOKS[id][stage - 1];
  return { tints: [stage >= 9 ? GOLD : BLUE], inner: stage >= 9 ? 0xfff0c8 : 0xdcf6ff };
}

type At = () => { x: number; y: number };

/** 무공의 단계가 오르는 순간의 연출. 그리기만 하며, 싸움과 조작은 멈추지 않는다. */
export class ArtAscend {
  /** 나중에 온 것이 앞의 남은 연출을 거둔다. 여러 무공이 잇따라 올라도 겹겹이 쌓이지 않는다 */
  private turn = 0;

  constructor(private readonly scene: Phaser.Scene, private readonly effects: CombatEffects) {}

  /** 아직 터지지 않은 연출을 거둔다. 지역을 옮기거나 미리 보기를 닫을 때 부른다 */
  stop(): void {
    this.turn++;
  }

  /** at은 지금 캐릭터가 선 자리. 움직이며 싸우는 중이면 연출도 따라간다. onHit은 기운이 터지는 순간 흔들림의 세기를 받는다 */
  play(id: SkillId, stage: number, at: At, onHit: (shake: number) => void = () => undefined): void {
    const rise = riseOf(stage);
    const level = effectLevel();
    const colors = colorsOf(id, stage);
    const turn = ++this.turn;
    const later = (ms: number, act: (x: number, y: number) => void) => this.scene.time.delayedCall(ms, () => { if (turn === this.turn) { const { x, y } = at(); act(x, y); } });
    const n = (count: number) => Math.ceil(count * { high: 1, medium: 0.6, low: 0.3 }[level]);
    const { effects } = this;
    const { inner } = colors;
    const [tint] = colors.tints;
    const hue = (i: number) => (i % 3 === 2 ? inner : colors.tints[i % colors.tints.length]);
    const hit = RISE_HIT[rise];

    if (rise !== 'step') {
      const from = at();
      // 둘레의 빛이 몸으로 모여든다.
      const count = n(rise === 'legend' ? 26 : 18);
      for (let i = 0; i < count; i++) {
        const a = (i / count) * TAU;
        const r = 130 + (i % 3) * 34;
        const [x, y] = [from.x + Math.cos(a) * r, from.y - 44 + Math.sin(a) * r * 0.6];
        effects.flash(rise === 'legend' ? 'spark' : 'bladeLance', x, y, { from: rise === 'legend' ? 1.5 : 0.2, to: rise === 'legend' ? 0.6 : 0.09, duration: hit - 60 + (i % 3) * 30, rotation: Math.atan2(Math.sin(a) * 0.6, Math.cos(a)), toX: from.x + Math.cos(a) * 14, toY: from.y - 44 + Math.sin(a) * 10, tint: hue(i) });
      }
      effects.arc('orbWave', from.x, from.y, { from: 0, to: -1, reach: 2.6, reachTo: 0.5, flip: false, tint, alpha: 0.8, duration: hit, depth: GROUND + 1 });
      if (rise === 'legend') effects.arc('orbRunes', from.x, from.y, { from: 0, to: 1.6, reach: 0.7, reachTo: 1.35, flip: false, tint: GOLD, duration: hit + 900, depth: GROUND + 2 });
    }

    later(hit, (x, y) => {
      const big = rise === 'step' ? 0 : rise === 'evolve' ? 1 : stage === 9 ? 1.35 : 1.7;
      effects.flash('bladeAura', x, y - 56, { from: 0.8, to: 1.15 + big * 0.5, duration: 620 + big * 260, depth: y - 1, tint });
      effects.arc('orbWave', x, y, { from: 0, to: 0.6, reach: 0.4, reachTo: 1.3 + big * 0.7, flip: false, tint, duration: 460 + big * 120, depth: GROUND + 1 });
      this.motif(id, n(rise === 'step' ? 3 : rise === 'evolve' ? 6 : 8), 0.75 + big * 0.35, tint, inner, x, y);
      // 몸을 타고 오르는 빛
      const count = n(8 + big * 10);
      for (let i = 0; i < count; i++) {
        const a = i * 2.4;
        const r = 26 + (i % 3) * 12;
        effects.flash('glow', x + Math.cos(a) * r, y - 6 + Math.sin(a) * r * 0.4, { from: 0.34, to: 0.1, duration: 560 + (i % 4) * 110, toX: x + Math.cos(a + 1) * r * 0.6, toY: y - 80 - (i % 4) * 22 - big * 18, depth: y + (Math.sin(a) > 0 ? 2 : -2), tint: hue(i) });
      }
      if (!big) return;
      onHit(level === 'low' ? 0 : (level === 'medium' ? 0.6 : 1) * (0.002 + big * 0.0012));
      effects.flash('pillar', x, y - 112 * (0.8 + big * 0.25), { from: 0.7 + big * 0.2, to: 0.9 + big * 0.32, duration: 900 + big * 200, depth: y - 2, tint });
      // 금빛으로 터지는 것은 전설의 경지뿐이다. 첫 진화는 그 무공의 색으로 터진다.
      if (rise === 'legend') effects.flash('critBurst', x, y - 48, { from: 0.4, to: 1 + big * 0.35, duration: 300, tint: inner, alpha: 0.6 });
      else effects.flash('orbSwirl', x, y - 48, { from: 0.4, to: 1.3, duration: 420, rotation: 0.8, tint });
      effects.flash('shockRing', x, y, { from: 0.3, to: 1 + big * 0.55, duration: 560, depth: GROUND, tint });
      if (level !== 'low') effects.flash('shockRing', x, y, { from: 0.2, to: 0.7 + big * 0.45, duration: 720, depth: GROUND, tint: inner, alpha: 0.7 });
      effects.shards(n(12 + big * 8), x, y - 44, rise === 'legend');
    });
    if (rise === 'step') return;

    // 소리의 둘째 화음에 맞춰 한 번 더 퍼진다.
    later(hit + (rise === 'legend' ? 420 : 300), (x, y) => {
      effects.arc('orbWave', x, y, { from: 0, to: -0.6, reach: 0.6, reachTo: rise === 'legend' ? 2.9 : 2.2, flip: false, tint: inner, alpha: 0.75, duration: 620, depth: GROUND + 1 });
      if (level !== 'low') effects.flash('bladeAura', x, y - 74, { from: 1, to: 1.5, duration: 700, depth: y - 2, tint, alpha: 0.7 });
      if (rise !== 'legend') return;
      this.motif(id, n(5), 0.8, inner, tint, x, y);
      if (level !== 'low') for (const side of [-1, 1]) effects.flash('pillar', x + side * 62, y - 96, { from: 0.45, to: 0.7, duration: 900, depth: y - 3, tint: GOLD, alpha: 0.75 });
      // 금빛 가루가 내려앉는다.
      const count = n(16);
      for (let i = 0; i < count; i++) {
        const px = x + ((i * 47) % 190) - 95;
        effects.flash('glow', px, y - 170 - (i % 4) * 14, { from: 0.2, to: 0.08, duration: 900 + (i % 5) * 130, toX: px + ((i % 3) - 1) * 14, toY: y - 20 - (i % 3) * 16, tint: i % 2 ? GOLD : inner });
      }
    });
  }

  /** 무공마다의 무늬. 그 무공을 쓸 때 보이던 것이 몸 둘레에 피어난다 */
  private motif(id: SkillId, n: number, size: number, tint: number, inner: number, x: number, y: number): void {
    const { effects } = this;
    const mid = y - 48;
    /** 둘레로 뻗는 그림 */
    const rays = (key: 'bladeLance' | 'bowComet', from: number, to: number) => {
      for (let i = 0; i < n; i++) {
        const a = -Math.PI / 2 + (i / n) * TAU;
        const r = 74 * size;
        effects.flash(key, x + Math.cos(a) * r * 0.3, mid + Math.sin(a) * r * 0.3, { from: from * size, to: to * size, duration: 520, rotation: a, toX: x + Math.cos(a) * r, toY: mid + Math.sin(a) * r * 0.8, tint: i % 2 ? inner : tint });
      }
    };
    /** 몸 뒤에 크게 뜨는 그림 */
    const behind = (key: 'bladeMoon' | 'bowMoon' | 'bowShell', at: number, scale: number, rotation = 0) => {
      effects.flash(key, x, at, { from: scale * size * 0.75, to: scale * size, duration: 1000, depth: y - 2, rotation, tint });
      if (n > 2) effects.flash(key, x, at, { from: scale * size * 0.9, to: scale * size * 1.18, duration: 760, depth: y - 3, rotation, tint: inner, alpha: 0.4 });
    };
    switch (id) {
      case 'flash': return rays('bladeLance', 0.35, 0.72);
      case 'heavyShot': return rays('bowComet', 0.3, 0.62);
      case 'chainBlade': case 'volley':
        for (let i = 0; i < n; i++) {
          const from = (i / n) * TAU;
          effects.arc('bladeEdge', x, y - 14 - (i % 3) * 24, { from, to: from + 4.4, reach: 0.6 * size, reachTo: (0.95 + (i % 3) * 0.12) * size, flip: false, tint: i % 2 ? inner : tint, alpha: 0.85, delay: i * 45, duration: 560, depth: y + (i % 2 ? 1 : -1) });
        }
        return;
      case 'crescent': return behind('bladeMoon', y - 74, 1.25, -0.6);
      case 'fullMoon': return behind('bowMoon', y - 96, 1);
      case 'waterGuard': return behind('bowShell', mid, 0.95);
      case 'calmMind':
        for (let i = 0; i < Math.min(3, n); i++) effects.arc('bowLotus', x, y, { from: i * 0.4, to: i * 0.4 + 0.5, reach: 0.4, reachTo: (0.9 + i * 0.35) * size, flip: false, tint: i % 2 ? inner : tint, alpha: 0.9, delay: i * 80, duration: 1000, depth: GROUND + 3 });
        return;
      case 'skyStep':
        for (let i = 0; i < Math.min(4, n); i++) {
          const side = i % 2 ? 1 : -1;
          effects.flash('bowWing', x + side * 26, mid - 8, { from: 0.4 * size, to: (0.75 + Math.floor(i / 2) * 0.22) * size, duration: 760, flipX: side < 0, toX: x + side * 62 * size, toY: mid - 22 - Math.floor(i / 2) * 18, depth: y - 1, tint: i > 1 ? inner : tint });
        }
        return;
      case 'muhyeong': {
        // 머리 위에서 공이 맺혀 터진다.
        effects.flash('swordOrb', x, y - 128, { from: 0.25, to: 0.8 * size, duration: 760, additive: false, depth: y + 1 });
        effects.flash('orbSwirl', x, y - 128, { from: 0.3, to: 0.95 * size, duration: 760, depth: y + 2, rotation: 0.6, tint: inner });
        for (let i = 0; i < Math.min(3, n); i++) effects.flash('orbWave', x, y - 128, { from: 0.2, to: (0.7 + i * 0.35) * size, duration: 520 + i * 130, depth: y + 1, tint: i % 2 ? inner : tint });
      }
    }
  }
}
