import Phaser from 'phaser';
import { addImage } from '../assets/textures';
import type { GameMap, GroundType } from '../data/forestMap';
import type { Vec2 } from '../systems/math';
import type { World } from '../systems/World';

const COLORS: Record<GroundType, string> = {
  grass0: '#7f9a55', grass1: '#86a15a', grass2: '#8ba65f', path: '#dcc08a', water: '#4fb0d4', bridge: '#a8703f',
};
const HALF_W = 92;
const HALF_H = 52;

/** 쿼터뷰 방향과 같은 마름모꼴 미니맵 */
export class MiniMap {
  private readonly parts: (Phaser.GameObjects.Image | Phaser.GameObjects.Graphics)[];
  private readonly dots: Phaser.GameObjects.Graphics;
  private frame = 0;

  constructor(
    scene: Phaser.Scene,
    private readonly world: World,
  ) {
    const { map } = world;
    const tex = scene.textures.createCanvas('minimap', HALF_W * 4, HALF_H * 4)!;
    const c = tex.getContext();
    c.setTransform((HALF_W * 2) / map.size, (HALF_H * 2) / map.size, (-HALF_W * 2) / map.size, (HALF_H * 2) / map.size, HALF_W * 2, 0);
    map.ground.forEach((g, i) => {
      c.fillStyle = COLORS[g];
      c.fillRect(i % map.size, Math.floor(i / map.size), 1.05, 1.05);
    });
    for (const p of map.props) {
      const building = p.type === 'pavilion' || p.type === 'ruin';
      c.fillStyle = building ? '#f3d08a' : p.type === 'cliff' ? '#8d897d' : '#4d6b38';
      if (p.type !== 'rail') c.fillRect(p.tx - (building ? 1 : 0), p.ty - (building ? 1 : 0), building ? 3 : 1, building ? 3 : 1);
    }
    tex.refresh();
    const frame = addImage(scene, 'uiMapFrame');
    const image = scene.add.image(0, 0, 'minimap').setScale(0.5).setAlpha(0.85);
    this.dots = scene.add.graphics();
    this.parts = [frame, image, this.dots];
  }

  setPosition(x: number, y: number): void {
    for (const p of this.parts) p.setPosition(x, y);
  }

  update(): void {
    // 점은 초당 열 번 정도만 옮겨도 충분하다.
    if (this.frame++ % 6 !== 0) return;
    const { player, monsters, map } = this.world;
    this.dots.clear().fillStyle(0xff5a48);
    for (const m of monsters) if (m.alive) this.dot(map, m.pos, 2);
    const { anchor } = this.world.autoHunt;
    if (anchor) {
      this.dots.fillStyle(0x6fffc0);
      this.dot(map, anchor, 3);
    }
    this.dots.fillStyle(0x101010);
    this.dot(map, player.pos, 5);
    this.dots.fillStyle(0xffe08a);
    this.dot(map, player.pos, 3.6);
  }

  private dot(map: GameMap, p: Vec2, r: number): void {
    this.dots.fillCircle(((p.x - p.y) / map.size) * HALF_W, ((p.x + p.y) / map.size - 1) * HALF_H, r);
  }
}
