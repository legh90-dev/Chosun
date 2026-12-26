import type Phaser from 'phaser';
import { addImage, setImage } from '../assets/textures';
import { buildingHalf, isBuilding, placeOf } from '../data/gameMap';
import type { Vec2 } from '../systems/math';
import type { World } from '../systems/World';
import { bossMarks, markSize } from './mapMarks';

const KEY = 'minimap';
const HALF_W = 92;
const HALF_H = 52;

/** 쿼터뷰 방향과 같은 마름모꼴 미니맵 */
export class MiniMap {
  private readonly parts: Phaser.GameObjects.Image[];
  private readonly dots: Phaser.GameObjects.Image[] = [];
  /** 준보스와 보스의 표시와 그 둘레에서 퍼지는 고리 */
  private readonly marks: { icon: Phaser.GameObjects.Image; ring: Phaser.GameObjects.Image }[] = [];
  private used = 0;
  private x = 0;
  private y = 0;
  private frame = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly world: World,
  ) {
    const frame = addImage(scene, 'uiMapFrame');
    if (!scene.textures.exists(KEY)) scene.textures.createCanvas(KEY, HALF_W * 4, HALF_H * 4);
    this.parts = [frame, scene.add.image(0, 0, KEY).setScale(0.5).setAlpha(0.85)];
    this.redraw();
  }

  /** 사냥터가 바뀌면 같은 텍스처에 다시 그린다. */
  redraw(): void {
    const { map } = this.world;
    const [land, path, water, tree] = placeOf(map).look.map;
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
      const building = isBuilding(p.type);
      const half = building ? buildingHalf(p.type) : 0;
      c.fillStyle = building ? '#f3d08a' : p.type === 'cliff' ? '#8d897d' : p.type === 'palisade' ? '#b98a52' : p.type === 'boat' ? '#c9a06a' : tree;
      if (p.type !== 'rail') c.fillRect(p.tx - half, p.ty - half, half * 2 + 1, half * 2 + 1);
    }
    for (const { pos } of map.town?.npcs ?? []) {
      c.fillStyle = '#ff7a5c';
      c.fillRect(pos.x - 0.9, pos.y - 0.9, 1.8, 1.8);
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

  /** 준보스는 매 프레임 따라간다. 점보다 크고 모양이 달라 작은 화면에서도 눈에 띈다. */
  private updateMarks(): void {
    const list = bossMarks(this.world.monsters);
    const size = markSize(this.scene.scale.displaySize.height || 720);
    const beat = (this.scene.time.now % 1100) / 1100;
    list.forEach(({ icon, pos }, i) => {
      const mark = (this.marks[i] ??= { ring: addImage(this.scene, 'dot').setDepth(0.4), icon: addImage(this.scene, icon).setDepth(0.5) });
      const boss = icon === 'mapBoss';
      const [x, y] = this.place(pos);
      setImage(mark.icon, icon).setPosition(x, y).setDisplaySize(size * (boss ? 1.25 : 1), size * (boss ? 1.25 : 1)).setVisible(true);
      const wide = size * (1 + beat * 1.3);
      mark.ring.setPosition(x, y).setDisplaySize(wide, wide).setTint(boss ? 0xff3040 : 0xffb040).setAlpha(0.55 * (1 - beat)).setVisible(true);
    });
    for (const m of this.marks.slice(list.length)) for (const o of [m.icon, m.ring]) o.setVisible(false);
  }

  update(): void {
    this.updateMarks();
    // 점은 초당 열 번 정도만 옮겨도 충분하다.
    if (this.frame++ % 6 !== 0) return;
    const { player, monsters, autoHunt } = this.world;
    this.used = 0;
    for (const m of monsters) if (m.alive && m.def.rank === 'normal') this.dot(m.pos, 2, 0xff5a48);
    if (autoHunt.anchor) this.dot(autoHunt.anchor, 3, 0x6fffc0);
    this.dot(player.pos, 5, 0x101010);
    this.dot(player.pos, 3.6, 0xffe08a);
    for (let i = this.used; i < this.dots.length; i++) this.dots[i].setVisible(false);
  }

  private place(p: Vec2): [x: number, y: number] {
    const { size } = this.world.map;
    return [this.x + ((p.x - p.y) / size) * HALF_W, this.y + ((p.x + p.y) / size - 1) * HALF_H];
  }

  /** 점은 한 번 만든 이미지를 돌려 쓴다. */
  private dot(p: Vec2, r: number, color: number): void {
    const image = (this.dots[this.used++] ??= addImage(this.scene, 'dot'));
    image
      .setPosition(...this.place(p))
      .setDisplaySize(r * 2.2, r * 2.2).setTint(color).setVisible(true);
  }
}
