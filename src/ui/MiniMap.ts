import type Phaser from 'phaser';
import { addImage } from '../assets/textures';
import type { Vec2 } from '../systems/math';
import type { World } from '../systems/World';

const KEY = 'minimap';
const HALF_W = 92;
const HALF_H = 52;

/** 쿼터뷰 방향과 같은 마름모꼴 미니맵 */
export class MiniMap {
  private readonly parts: Phaser.GameObjects.Image[];
  private readonly dots: Phaser.GameObjects.Image[] = [];
  private used = 0;
  private x = 0;
  private y = 0;
  private frame = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly world: World,
  ) {
    const frame = addImage(scene, 'uiMapFrame');
    scene.textures.createCanvas(KEY, HALF_W * 4, HALF_H * 4);
    this.parts = [frame, scene.add.image(0, 0, KEY).setScale(0.5).setAlpha(0.85)];
    this.redraw();
  }

  /** 사냥터가 바뀌면 같은 텍스처에 다시 그린다. */
  redraw(): void {
    const { map } = this.world;
    const [land, path, water, tree] = map.zone!.look.map;
    const tex = this.scene.textures.get(KEY) as Phaser.Textures.CanvasTexture;
    const c = tex.getContext();
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, tex.width, tex.height);
    c.setTransform((HALF_W * 2) / map.size, (HALF_H * 2) / map.size, (-HALF_W * 2) / map.size, (HALF_H * 2) / map.size, HALF_W * 2, 0);
    map.ground.forEach((g, i) => {
      c.fillStyle = g === 'water' ? water : g === 'path' ? path : g === 'bridge' || g === 'ford' ? '#a8703f' : land;
      c.fillRect(i % map.size, Math.floor(i / map.size), 1.05, 1.05);
    });
    for (const p of map.props) {
      const building = p.type === 'pavilion' || p.type === 'ruin';
      c.fillStyle = building ? '#f3d08a' : p.type === 'cliff' ? '#8d897d' : tree;
      if (p.type !== 'rail') c.fillRect(p.tx - (building ? 1 : 0), p.ty - (building ? 1 : 0), building ? 3 : 1, building ? 3 : 1);
    }
    for (const { pos } of map.portals ?? []) {
      c.fillStyle = '#8fe8ff';
      c.fillRect(pos.x - 1.5, pos.y - 1.5, 3, 3);
    }
    tex.refresh();
  }

  setPosition(x: number, y: number): void {
    this.x = x;
    this.y = y;
    for (const p of this.parts) p.setPosition(x, y);
  }

  update(): void {
    // 점은 초당 열 번 정도만 옮겨도 충분하다.
    if (this.frame++ % 6 !== 0) return;
    const { player, monsters, autoHunt } = this.world;
    this.used = 0;
    for (const m of monsters) if (m.alive) this.dot(m.pos, m.def.rank === 'normal' ? 2 : 4.4, m.def.rank === 'normal' ? 0xff5a48 : 0xd07aff);
    if (autoHunt.anchor) this.dot(autoHunt.anchor, 3, 0x6fffc0);
    this.dot(player.pos, 5, 0x101010);
    this.dot(player.pos, 3.6, 0xffe08a);
    for (let i = this.used; i < this.dots.length; i++) this.dots[i].setVisible(false);
  }

  /** 점은 한 번 만든 이미지를 돌려 쓴다. */
  private dot(p: Vec2, r: number, color: number): void {
    const { size } = this.world.map;
    const image = (this.dots[this.used++] ??= addImage(this.scene, 'dot'));
    image
      .setPosition(this.x + ((p.x - p.y) / size) * HALF_W, this.y + ((p.x + p.y) / size - 1) * HALF_H)
      .setDisplaySize(r * 2.2, r * 2.2).setTint(color).setVisible(true);
  }
}
