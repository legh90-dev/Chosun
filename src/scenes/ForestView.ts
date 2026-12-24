import Phaser from 'phaser';
import { IMAGES } from '../assets/manifest';
import { GROUND_CHUNK, VARIANTS, groundChunkKey, type EnvironmentKey } from '../assets/manifest/environment';
import { addImage, eachChunk } from '../assets/textures';
import type { DecorType, GameMap, PropType } from '../data/forestMap';
import { TILE_H, TILE_W, toGround, toScreen } from '../systems/iso';
import type { Vec2 } from '../systems/math';

const GROUND_DEPTH = -1e6;

interface Scenery {
  image: Phaser.GameObjects.Image;
  /** 화면에 차지하는 범위. 화면 밖이면 그리지 않는다 */
  bounds: Phaser.Geom.Rectangle;
  /** 주인공을 가릴 만큼 큰 물체인지 */
  tall: boolean;
}

/** 좌표마다 항상 같은 모양이 나오도록 고른다. */
const pick = <T>(list: readonly T[], seed: number): T => list[Math.abs(Math.imul(seed | 0, 2654435761) >> 8) % list.length];

/** 숲 지형과 장애물을 그린다. 화면 밖의 것은 숨겨 그리기 비용을 줄인다. */
export class ForestView {
  private readonly ground: Scenery[] = [];
  private readonly scenery: Scenery[] = [];
  /** 지금 화면에 보이는 큰 물체 */
  private near: Scenery[] = [];
  private lastCell = '';

  constructor(
    private readonly scene: Phaser.Scene,
    map: GameMap,
  ) {
    this.addGround(map);
    for (const p of map.props) this.addScenery(p.type, { x: p.tx + 0.5 + (p.offsetX ?? 0), y: p.ty + 0.5 }, p.tx * 31 + p.ty * 17);
    // 장승은 남녀 한 쌍이므로 번갈아 세운다.
    const pair = this.scenery.filter((s) => s.image.texture.key.startsWith('jangseung'));
    pair.forEach((s, i) => s.image.setTexture(VARIANTS.jangseung[i % 2]));
    for (const d of map.decor) this.addScenery(d.type, d.pos, d.pos.x * 977 + d.pos.y * 613);
  }

  private addGround(map: GameMap): void {
    let complete = true;
    eachChunk((col, row) => (complete &&= this.scene.textures.exists(groundChunkKey(col, row))));
    if (complete) {
      const { x, y, width, height } = GROUND_CHUNK;
      eachChunk((col, row) => {
        // 조각 사이에 틈이 보이지 않도록 1px씩 겹친다.
        const image = this.scene.add
          .image(x + col * width, y + row * height, groundChunkKey(col, row))
          .setOrigin(0)
          .setDisplaySize(width + 1, height + 1)
          .setDepth(GROUND_DEPTH);
        this.ground.push({ image, bounds: image.getBounds(), tall: false });
      });
      return;
    }
    for (let ty = 0; ty < map.size; ty++) {
      for (let tx = 0; tx < map.size; tx++) {
        const { x, y } = toScreen({ x: tx, y: ty });
        const image = this.scene.add.image(x, y, map.ground[ty * map.size + tx]).setOrigin(0.5, 0).setDepth(GROUND_DEPTH);
        this.ground.push({ image, bounds: new Phaser.Geom.Rectangle(x - TILE_W / 2, y, TILE_W, TILE_H), tall: false });
      }
    }
  }

  private addScenery(type: PropType | DecorType, pos: Vec2, seed: number): void {
    const key: EnvironmentKey = pick(VARIANTS[type], seed);
    const { x, y } = toScreen(pos);
    const image = addImage(this.scene, key, x, y).setDepth(y);
    if (type !== 'pavilion' && type !== 'ruin' && type !== 'rail' && type !== 'jangseung') image.setFlipX(pick([true, false], seed + 5));
    this.scenery.push({ image, bounds: image.getBounds(), tall: IMAGES[key].height > 125 && type !== 'cliff' });
  }

  update(playerPos: Vec2): void {
    this.cull(this.scene.cameras.main.worldView);
    const p = toScreen(playerPos);
    for (const { image, bounds } of this.near) {
      // 주인공을 가리는 나무와 건물은 반투명하게 바꾼다.
      const covers = image.y > p.y && bounds.y < p.y - 20 && Math.abs(image.x - p.x) < bounds.width * 0.46;
      const target = covers ? 0.4 : 1;
      if (Math.abs(image.alpha - target) > 0.01) image.setAlpha(Phaser.Math.Linear(image.alpha, target, 0.18));
    }
  }

  private cull(view: Phaser.Geom.Rectangle): void {
    const center = toGround({ x: view.centerX, y: view.centerY });
    const cell = `${Math.floor(center.x)},${Math.floor(center.y)},${view.width},${view.height}`;
    if (cell === this.lastCell) return;
    this.lastCell = cell;
    // 카메라가 한 칸 움직일 때마다 갱신하므로 두 칸의 여유를 둔다.
    const area = Phaser.Geom.Rectangle.Inflate(Phaser.Geom.Rectangle.Clone(view), TILE_W * 2, TILE_H * 2);
    for (const list of [this.ground, this.scenery]) {
      for (const s of list) s.image.setVisible(Phaser.Geom.Rectangle.Overlaps(area, s.bounds));
    }
    this.near = this.scenery.filter((s) => s.tall && s.image.visible);
  }
}
