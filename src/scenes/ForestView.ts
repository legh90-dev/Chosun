import Phaser from 'phaser';
import { IMAGES } from '../assets/manifest';
import { GROUND_CHUNK, VARIANTS, type EnvironmentKey } from '../assets/manifest/environment';
import { groundChunks, type GroundChunk } from '../assets/ground';
import { loadTexture } from '../assets/loader';
import { makeImage, setImage } from '../assets/textures';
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
  private lastCell = { x: NaN, y: NaN, width: 0, height: 0 };
  private dirty = true;
  private tiled = false;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly map: GameMap,
  ) {
    for (const p of map.props) this.addScenery(p.type, { x: p.tx + 0.5 + (p.offsetX ?? 0), y: p.ty + 0.5 }, p.tx * 31 + p.ty * 17);
    // 장승은 남녀 한 쌍이므로 번갈아 세운다.
    const pair = this.scenery.filter((s) => s.image.name.startsWith('jangseung'));
    pair.forEach((s, i) => setImage(s.image, VARIANTS.jangseung[i % 2]));
    for (const d of map.decor) this.addScenery(d.type, d.pos, d.pos.x * 977 + d.pos.y * 613);
    const chunks = groundChunks(map.playerStart);
    const [near, far] = [chunks.filter((c) => c.essential), chunks.filter((c) => !c.essential)];
    for (const c of near) this.addChunk(c);
    void this.loadRest(far);
  }

  private addChunk({ key, x, y }: GroundChunk): void {
    if (!this.scene.textures.exists(key)) {
      this.addTiles();
      return;
    }
    // 조각 사이에 틈이 보이지 않도록 1px씩 겹친다.
    const image = new Phaser.GameObjects.Image(this.scene, x, y, key)
      .setOrigin(0)
      .setDisplaySize(GROUND_CHUNK.width + 1, GROUND_CHUNK.height + 1)
      .setDepth(GROUND_DEPTH);
    this.ground.push({ image, bounds: image.getBounds(), tall: false });
    this.dirty = true;
  }

  /** 먼 지면은 게임이 시작된 뒤 가까운 것부터 하나씩 불러온다. */
  private async loadRest(chunks: GroundChunk[]): Promise<void> {
    for (const c of chunks) {
      await loadTexture(this.scene, c.key, c.url);
      this.addChunk(c);
    }
  }

  /** 지면 그림이 하나라도 없으면 맵 전체를 임시 타일로 깐다. */
  private addTiles(): void {
    if (this.tiled) return;
    this.tiled = true;
    const { size, ground } = this.map;
    ground.forEach((type, i) => {
      const { x, y } = toScreen({ x: i % size, y: Math.floor(i / size) });
      const image = makeImage(this.scene, type, x, y).setDepth(GROUND_DEPTH - 1);
      this.ground.push({ image, bounds: new Phaser.Geom.Rectangle(x - TILE_W / 2, y, TILE_W, TILE_H), tall: false });
    });
    this.dirty = true;
  }

  private addScenery(type: PropType | DecorType, pos: Vec2, seed: number): void {
    const key: EnvironmentKey = pick(VARIANTS[type], seed);
    const { x, y } = toScreen(pos);
    const image = makeImage(this.scene, key, x, y).setDepth(y);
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
    const x = Math.floor(center.x);
    const y = Math.floor(center.y);
    const last = this.lastCell;
    if (!this.dirty && last.x === x && last.y === y && last.width === view.width && last.height === view.height) return;
    this.lastCell = { x, y, width: view.width, height: view.height };
    this.dirty = false;
    // 카메라가 한 칸 움직일 때마다 갱신하므로 두 칸의 여유를 둔다.
    const area = Phaser.Geom.Rectangle.Inflate(Phaser.Geom.Rectangle.Clone(view), TILE_W * 2, TILE_H * 2);
    for (const list of [this.ground, this.scenery]) {
      for (const { image, bounds } of list) {
        const shown = Phaser.Geom.Rectangle.Overlaps(area, bounds);
        if (shown === (image.displayList !== null)) continue;
        // 숨기기만 하면 정렬과 순회 비용이 남으므로 화면 목록에서 아예 뺀다.
        if (shown) image.addToDisplayList();
        else image.removeFromDisplayList();
      }
    }
    this.near = this.scenery.filter((s) => s.tall && s.image.displayList !== null);
  }
}
