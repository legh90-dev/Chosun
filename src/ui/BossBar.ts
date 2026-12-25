import type Phaser from 'phaser';
import { addImage, addRect } from '../assets/textures';
import { RANK_LABEL } from '../data/monsters';
import type { Monster } from '../monsters/Monster';
import { FONT } from './theme';

const WIDTH = 420;

/** 준보스와 보스가 있는 동안 화면 위쪽에 보이는 이름과 체력 */
export class BossBar {
  private readonly parts: Phaser.GameObjects.Image[];
  /** 방금 깎인 만큼을 잠시 보여 주는 막대 */
  private readonly trail: Phaser.GameObjects.Image;
  private readonly fill: Phaser.GameObjects.Image;
  private readonly name: Phaser.GameObjects.Text;
  private readonly value: Phaser.GameObjects.Text;
  private boss: Monster | null = null;
  private lastHp = -1;
  private trailRatio = 1;

  constructor(scene: Phaser.Scene) {
    const text = (size: number, color: string) =>
      scene.add.text(0, 0, '', { fontFamily: FONT, fontStyle: 'bold', fontSize: size * 2, color }).setStroke('#120d0c', 8).setScale(0.5).setOrigin(0.5).setDepth(1).setVisible(false);
    const back = addImage(scene, 'uiBossBar');
    const frame = addRect(scene, 0, 0, WIDTH + 4, 16, 0xb08d4f);
    const ground = addRect(scene, 0, 0, WIDTH, 12, 0x1a0c10);
    this.trail = addRect(scene, 0, 0, WIDTH, 12, 0xffd9a0);
    this.fill = addRect(scene, 0, 0, WIDTH, 12, 0xc8323a);
    this.parts = [back, frame, ground, this.trail, this.fill];
    for (const p of this.parts) p.setVisible(false);
    this.name = text(20, '#ffcf9a');
    this.value = text(13, '#ffffff');
  }

  setPosition(x: number, y: number): void {
    const [back, frame, ...bars] = this.parts;
    back.setPosition(x, y);
    frame.setPosition(x - WIDTH / 2 - 2, y + 3);
    for (const b of bars) b.setPosition(x - WIDTH / 2, y + 5);
    this.name.setPosition(x, y - 12);
    this.value.setPosition(x, y + 11);
  }

  get shown(): boolean {
    return this.boss !== null;
  }

  update(boss: Monster | null): void {
    if (boss !== this.boss) {
      this.boss = boss;
      this.lastHp = -1;
      this.trailRatio = 1;
      for (const p of [...this.parts, this.name, this.value]) p.setVisible(boss !== null);
      if (boss) this.name.setText(`${RANK_LABEL[boss.def.rank]}  ${boss.def.name}  Lv.${boss.def.level}`);
    }
    if (!boss) return;
    const ratio = boss.hp / boss.maxHp;
    if (this.trailRatio > ratio) {
      this.trailRatio = Math.max(ratio, this.trailRatio - 0.006);
      this.trail.setDisplaySize(Math.max(0.01, WIDTH * this.trailRatio), 12);
    } else this.trailRatio = ratio;
    if (boss.hp === this.lastHp) return;
    this.lastHp = boss.hp;
    this.fill.setDisplaySize(Math.max(0.01, WIDTH * ratio), 12);
    this.value.setText(`${Math.ceil(boss.hp).toLocaleString()} / ${boss.maxHp.toLocaleString()}`);
  }
}
