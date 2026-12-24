import Phaser from 'phaser';
import { IMAGES } from '../assets/manifest';
import type { GameMap } from '../data/forestMap';
import { TILE_H, TILE_W, toGround, toScreen } from '../systems/iso';
import type { Vec2 } from '../systems/math';

interface PropView {
  image: Phaser.GameObjects.Image;
  tall: boolean;
}

/** 숲 지형과 장애물을 그린다. 화면 밖 타일은 숨겨 그리기 비용을 줄인다. */
export class ForestView {
  private readonly tiles: Phaser.GameObjects.Image[] = [];
  private readonly props: PropView[] = [];
  private lastCell = '';

  constructor(
    private readonly scene: Phaser.Scene,
    map: GameMap,
  ) {
    for (let ty = 0; ty < map.size; ty++) {
      for (let tx = 0; tx < map.size; tx++) {
        const type = map.ground[ty * map.size + tx];
        const { x, y } = toScreen({ x: tx, y: ty });
        this.tiles.push(scene.add.image(x, y, type).setOrigin(0.5, 0).setDepth(-1e6).setVisible(false));
      }
    }
    for (const p of map.props) {
      const { x, y } = toScreen({ x: p.tx + 0.5, y: p.ty + 0.5 });
      const asset = IMAGES[p.type];
      const image = scene.add.image(x, y, p.type).setOrigin(asset.originX ?? 0.5, asset.originY ?? 1).setDepth(y);
      this.props.push({ image, tall: asset.height > 100 });
    }
  }

  update(playerPos: Vec2): void {
    const view = this.scene.cameras.main.worldView;
    this.cull(view);
    const p = toScreen(playerPos);
    for (const { image, tall } of this.props) {
      const visible =
        image.x > view.x - 80 && image.x < view.right + 80 && image.y > view.y - 40 && image.y < view.bottom + 180;
      image.setVisible(visible);
      if (!visible || !tall) continue;
      // 주인공을 가리는 나무는 반투명하게 바꾼다.
      const covers = image.y > p.y && image.y - p.y < 130 && Math.abs(image.x - p.x) < 58;
      image.setAlpha(Phaser.Math.Linear(image.alpha, covers ? 0.35 : 1, 0.2));
    }
  }

  private cull(view: Phaser.Geom.Rectangle): void {
    const center = toGround({ x: view.centerX, y: view.centerY });
    const cell = `${Math.floor(center.x)},${Math.floor(center.y)},${view.width},${view.height}`;
    if (cell === this.lastCell) return;
    this.lastCell = cell;
    // 카메라가 한 칸 움직일 때마다 갱신하므로 두 칸의 여유를 둔다.
    for (const t of this.tiles) {
      t.setVisible(
        t.x > view.x - TILE_W * 2 && t.x < view.right + TILE_W * 2 &&
        t.y > view.y - TILE_H * 3 && t.y < view.bottom + TILE_H * 2,
      );
    }
  }
}
