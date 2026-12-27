import type Phaser from 'phaser';
import { addImage, imageScale } from '../assets/textures';
import type { Player } from '../characters/Player';
import { mastered } from '../data/skills';
import { settings } from '../systems/settings';
import type { CombatEffects } from './CombatEffects';

const GOLD = 0xffd98a;
/** 발밑에 도는 팔괘의 지름(px) */
const WIDTH = 128;

/** 대성한 무공을 가진 캐릭터의 표시. 발밑에 금빛 팔괘가 돌고 기운이 피어오른다. 캐릭터만 넘기면 되므로 누구에게나 그릴 수 있다. */
export class HonorAura {
  private readonly box: Phaser.GameObjects.Container;
  private readonly runes: Phaser.GameObjects.Image;
  private readonly unit: number;
  private next = 0;
  private time = 0;

  constructor(scene: Phaser.Scene, private readonly effects: CombatEffects) {
    this.runes = addImage(scene, 'orbRunes').setBlendMode('ADD').setTint(GOLD);
    this.unit = (imageScale(scene, 'orbRunes') * WIDTH) / 180;
    // 바닥에 누운 원으로 보이도록 돌린 그림을 통째로 납작하게 한다.
    this.box = scene.add.container(0, 0, [this.runes]).setScale(1, 0.5).setDepth(-1e6 + 26).setVisible(false);
  }

  update(deltaMs: number, player: Player, x: number, y: number): void {
    const on = player.alive && mastered(player.classId, player.skills).length > 0;
    this.box.setVisible(on);
    if (!on) return;
    this.time += deltaMs / 1000;
    this.box.setPosition(x, y);
    this.runes.setScale(this.unit).setRotation(this.time * 0.5).setAlpha(0.6 + 0.15 * Math.sin(this.time * 2));
    this.next -= deltaMs;
    if (this.next > 0 || settings.lowSpec) return;
    this.next = 260;
    const a = Math.random() * Math.PI * 2;
    const [fx, fy] = [x + Math.cos(a) * WIDTH * 0.45, y + Math.sin(a) * WIDTH * 0.22];
    this.effects.flash('glow', fx, fy, { from: 0.16, to: 0.05, duration: 900, toX: fx, toY: fy - 60, tint: GOLD, depth: fy });
  }
}
