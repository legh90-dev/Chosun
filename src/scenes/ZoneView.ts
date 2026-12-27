import Phaser from 'phaser';
import { IMAGES } from '../assets/manifest';
import { GROUND_CHUNK, VARIANTS, type EnvironmentKey } from '../assets/manifest/environment';
import { VIEW_REACH, chunkNear, groundChunks, type GroundChunk } from '../assets/ground';
import { loadTexture } from '../assets/loader';
import { addImage, makeImage, setImage } from '../assets/textures';
import { footprint, isLong, placeOf, type DecorType, type GameMap, type PropType } from '../data/gameMap';
import { placeDef } from '../data/town';
import { TILE_H, TILE_W, toGround, toScreen } from '../systems/iso';
import type { Vec2 } from '../systems/math';
import { settings } from '../systems/settings';
import { FONT } from '../ui/theme';

const GROUND_DEPTH = -1e6;
/** 지면은 화면 밖 이만큼까지 미리 불러오고, 그 두 배보다 멀어지면 내린다 */
const GROUND_MARGIN = 360;
/** 주인공을 가리는 물체의 투명도 */
const COVER_ALPHA = 0.4;

/** 나무나 장식 하나. 화면에 들어올 때만 그림을 빌려 쓴다 */
interface Scenery {
  key: EnvironmentKey;
  x: number;
  y: number;
  flip: boolean;
  /** 주인공을 가릴 만큼 큰 물체인지 */
  tall: boolean;
  /** 아래로 지나다니는 종루인지 */
  tower: boolean;
  /** 저사양 모드에서 뺄 수 있는 장식인지 */
  optional: boolean;
  bounds: Phaser.Geom.Rectangle;
  image: Phaser.GameObjects.Image | null;
  /** 앞면이 긴 집을 세로로 나눈 한 조각. from과 width는 그림 안의 자리이고 whole은 집 전체다 */
  strip?: { from: number; width: number; depth: number; whole: LongHouse };
}
/** 앞면이 긴 집. 화면의 가로 자리마다 앞쪽 바닥선의 높이가 다르다 */
interface LongHouse {
  bounds: Phaser.Geom.Rectangle;
  front: (x: number) => number;
}
interface Ground extends GroundChunk {
  state: 'none' | 'loading' | 'shown';
  image: Phaser.GameObjects.Image | null;
}
interface Gate {
  bounds: Phaser.Geom.Rectangle;
  objects: (Phaser.GameObjects.Image | Phaser.GameObjects.Text)[];
}

/** 좌표마다 항상 같은 모양이 나오도록 고른다. */
const pick = <T>(list: readonly T[], seed: number): T => list[Math.abs(Math.imul(seed | 0, 2654435761) >> 8) % list.length];
const FIXED_SIDE: ReadonlySet<string> = new Set(['pavilion', 'ruin', 'rail', 'jangseung', 'tomb', 'well', 'pagoda', 'hut', 'tent', 'watchtower', 'hellGate', 'invaderFlag', 'stele',
  'dojang', 'smithy', 'store', 'warehouse', 'inn', 'station', 'stall', 'thatch', 'board', 'lamp', 'rack',
  'bellTower', 'giwa', 'choga', 'booth', 'hangFish', 'hangGoods', 'hangCloth', 'hangArms', 'hangPaper', 'hangGrain', 'hangShut', 'hangBack', 'sideOpen', 'sideShut',
  'sungnyemun', 'seong', 'yeokgwan', 'gotgan', 'naruboat', 'dotbae', 'gwanghwamun', 'gungdam', 'jeongak', 'cheong', 'gwanmun', 'damx', 'damy', 'sacheong', 'dajang', 'gwanyeok', 'gungi']);
/** 앞면이 긴 집을 나누는 세로 띠의 너비 */
const STRIP = 48;

/** 사냥터의 지형과 물체를 그린다. 화면 둘레에 있는 것만 만들고 나머지는 자료로만 둔다. */
export class ZoneView {
  private readonly ground: Ground[];
  private readonly scenery: Scenery[] = [];
  private readonly gates: Gate[];
  private readonly tiles: { image: Phaser.GameObjects.Image; bounds: Phaser.Geom.Rectangle }[] = [];
  private readonly spare: Phaser.GameObjects.Image[] = [];
  /** 지금 화면에 보이는 큰 물체 */
  private near: Scenery[] = [];
  private lastCell = { x: NaN, y: NaN, width: 0, height: 0, low: false };
  private dirty = true;
  private destroyed = false;
  /** 지금 화면에 있는 사냥터 */
  private static current: ZoneView | null = null;
  private readonly tint: number;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly map: GameMap,
  ) {
    ZoneView.current = this;
    this.tint = placeOf(map)?.look.tint ?? 0xffffff;
    for (const p of map.props) this.addScenery(p.type, { x: p.tx + 0.5 + (p.offsetX ?? 0), y: p.ty + 0.5 }, p.tx * 31 + p.ty * 17, false, isLong(p.type) ? footprint(p.type) : undefined);
    // 장승은 남녀 한 쌍이므로 번갈아 세운다.
    this.scenery.filter((s) => s.key.startsWith('jangseung')).forEach((s, i) => this.setKey(s, VARIANTS.jangseung[i % 2]));
    map.decor.forEach((d, i) => this.addScenery(d.type, d.pos, d.pos.x * 977 + d.pos.y * 613, i % 2 === 1));
    this.ground = map.zone ? groundChunks(placeOf(map).id).map((c) => ({ ...c, state: 'none', image: null })) : [];
    if (this.ground.length === 0) this.addTiles();
    this.gates = (map.portals ?? []).map((p) => this.addGate(p.pos, placeDef(p.to).name));
  }

  /** 이웃 사냥터로 이어지는 자리의 빛기둥과 이름 */
  private addGate(pos: Vec2, name: string): Gate {
    const { x, y } = toScreen(pos);
    const ADD = Phaser.BlendModes.ADD;
    const ring = addImage(this.scene, 'shockRing', x, y).setDepth(GROUND_DEPTH + 12).setTint(0x9fe8ff).setBlendMode(ADD);
    const light = addImage(this.scene, 'pillar', x, y - 104).setDepth(y - 2).setTint(0x8fd8ff).setBlendMode(ADD).setAlpha(0.55);
    const label = this.scene.add.text(x, y - 176, name, { fontFamily: FONT, fontStyle: 'bold', fontSize: 36, color: '#d6f4ff' }).setStroke('#0a1a24', 8).setOrigin(0.5).setScale(0.5).setDepth(8e5);
    return { objects: [ring, light, label], bounds: new Phaser.Geom.Rectangle(x - 110, y - 240, 220, 300) };
  }

  /** 지면 그림이 하나라도 없으면 사냥터 전체에 임시 타일을 깐다. */
  private addTiles(): void {
    if (this.tiles.length) return;
    this.dirty = true;
    const { size, ground } = this.map;
    ground.forEach((type, i) => {
      const { x, y } = toScreen({ x: i % size, y: Math.floor(i / size) });
      this.tiles.push({ image: makeImage(this.scene, type, x, y).setDepth(GROUND_DEPTH - 1), bounds: new Phaser.Geom.Rectangle(x - TILE_W / 2, y, TILE_W, TILE_H) });
    });
  }

  private addScenery(type: PropType | DecorType, pos: Vec2, seed: number, optional: boolean, long?: readonly [number, number]): void {
    const { x, y } = toScreen(pos);
    const s: Scenery = { key: 'pine0', x, y, flip: !FIXED_SIDE.has(type) && pick([true, false], seed + 5), tall: false, tower: false, optional, bounds: new Phaser.Geom.Rectangle(), image: null };
    this.setKey(s, pick(VARIANTS[type], seed));
    if (long) this.scenery.push(...this.slice(s, long));
    else this.scenery.push(s);
  }

  /** 앞면이 긴 집을 세로 띠로 나눈다. 띠마다 앞뒤를 따로 가리므로 집의 앞을 비스듬히 지나도 몸이 묻히지 않는다. */
  private slice(s: Scenery, [hx, hy]: readonly [number, number]): Scenery[] {
    const [w, d] = [hx + 0.5, hy + 0.5];
    // 남쪽과 동쪽 앞면이 만나는 모서리
    const corner = { x: s.x + (w - d) * (TILE_W / 2), y: s.y + (w + d) * (TILE_H / 2) };
    const front = (x: number) => corner.y - Math.abs(x - corner.x) * (TILE_H / TILE_W);
    const whole = { bounds: Phaser.Geom.Rectangle.Clone(s.bounds), front };
    const count = Math.ceil(s.bounds.width / STRIP);
    return Array.from({ length: count }, (_, i) => {
      const from = i * STRIP;
      const width = Math.min(STRIP, s.bounds.width - from);
      const bounds = new Phaser.Geom.Rectangle(s.bounds.x + from, s.bounds.y, width, s.bounds.height);
      // 지붕과 그림자는 바닥보다 넓게 나오므로 바깥 띠는 가장 가까운 모서리의 높이를 따른다. 한 띠 안의 기울기만큼 뒤로 물려 앞에 선 사람을 덮지 않게 한다.
      const at = Phaser.Math.Clamp(bounds.centerX, s.x - (w + d) * (TILE_W / 2), s.x + (w + d) * (TILE_W / 2));
      return { ...s, bounds, strip: { from, width, depth: front(at) - TILE_H / 2, whole } };
    });
  }

  private setKey(s: Scenery, key: EnvironmentKey): void {
    const { width, height, originX = 0.5, originY = 0.5 } = IMAGES[key];
    s.key = key;
    s.tall = height > 125;
    s.tower = key === 'bellTower0';
    s.bounds.setTo(s.x - width * originX, s.y - height * originY, width, height);
  }

  update(playerPos: Vec2): void {
    const view = this.scene.cameras.main.worldView;
    this.cull(view);
    const p = toScreen(playerPos);
    const under = this.towerFront(playerPos);
    for (const { image, bounds, y: foot, x, tower, strip } of this.near) {
      if (!image) continue;
      if (strip) {
        const { bounds: all, front } = strip.whole;
        this.fade(image, front(p.x) > p.y && all.y < p.y - 20 && Math.abs(all.centerX - p.x) < all.width * 0.42);
        continue;
      }
      const y = tower ? foot + under : foot;
      if (tower) image.setDepth(y);
      // 주인공을 가리는 나무와 건물은 반투명하게 바꾼다.
      const covers = y > p.y && bounds.y < p.y - 20 && Math.abs(x - p.x) < bounds.width * 0.46;
      this.fade(image, covers);
    }
  }

  private fade(image: Phaser.GameObjects.Image, covers: boolean): void {
    const target = covers ? COVER_ALPHA : 1;
    if (Math.abs(image.alpha - target) > 0.01) image.setAlpha(Phaser.Math.Linear(image.alpha, target, 0.18));
  }

  /** 종루는 아래로 지나다닐 수 있어, 지붕 밑이나 뒤에 있으면 주인공보다 앞에, 두 앞면 바깥에 있으면 뒤에 그린다. */
  private towerFront(pos: Vec2): number {
    const t = this.map.props.find((p) => p.type === 'bellTower');
    const half = t ? footprint(t.type)[0] + 0.5 : 0;
    return t && (pos.x > t.tx + 0.5 + half || pos.y > t.ty + 0.5 + half) ? -half * TILE_H : half * TILE_H;
  }

  /** 이 자리에 선 사람의 몸이 앞에 있는 큰 물체에 가려지는지 */
  hides({ x, y }: Vec2): boolean {
    const body = new Phaser.Geom.Rectangle(x - 16, y - 76, 32, 64);
    return this.scenery.some((s) => s.tall && (s.strip?.depth ?? s.y) > y && Phaser.Geom.Rectangle.Overlaps(s.bounds, body));
  }

  private cull(view: Phaser.Geom.Rectangle): void {
    const center = toGround({ x: view.centerX, y: view.centerY });
    const x = Math.floor(center.x);
    const y = Math.floor(center.y);
    const last = this.lastCell;
    const low = settings.lowSpec;
    if (!this.dirty && last.x === x && last.y === y && last.width === view.width && last.height === view.height && last.low === low) return;
    this.lastCell = { x, y, width: view.width, height: view.height, low };
    this.dirty = false;
    // 카메라가 한 칸 움직일 때마다 갱신하므로 두 칸의 여유를 둔다.
    const area = Phaser.Geom.Rectangle.Inflate(Phaser.Geom.Rectangle.Clone(view), TILE_W * 2, TILE_H * 2);
    this.near.length = 0;
    for (const s of this.scenery) {
      const shown = Phaser.Geom.Rectangle.Overlaps(area, s.bounds) && !(low && s.optional);
      if (shown && !s.image) this.show(s);
      else if (!shown && s.image) this.hide(s);
      if (shown && s.tall) this.near.push(s);
    }
    for (const { image, bounds } of this.tiles) {
      const shown = Phaser.Geom.Rectangle.Overlaps(area, bounds);
      if (shown === (image.displayList !== null)) continue;
      if (shown) image.addToDisplayList();
      else image.removeFromDisplayList();
    }
    for (const { objects, bounds } of this.gates) {
      const shown = Phaser.Geom.Rectangle.Overlaps(area, bounds);
      for (const o of objects) o.setVisible(shown);
    }
    this.streamGround(view);
  }

  private show(s: Scenery): void {
    const image = this.spare.pop() ?? makeImage(this.scene, s.key);
    setImage(image, s.key).setPosition(s.x, s.y).setDepth(s.strip?.depth ?? s.y).setFlipX(s.flip).setAlpha(1).setTint(this.tint);
    if (s.strip) {
      const k = image.frame.realWidth / IMAGES[s.key].width;
      image.setCrop(s.strip.from * k, 0, s.strip.width * k, image.frame.realHeight);
    } else if (image.isCropped) image.setCrop();
    image.addToDisplayList();
    s.image = image;
  }

  /** 숨기기만 하면 정렬과 순회 비용이 남으므로 화면 목록에서 아예 빼고, 다음에 다시 쓴다. */
  private hide(s: Scenery): void {
    s.image!.removeFromDisplayList();
    this.spare.push(s.image!);
    s.image = null;
  }

  private streamGround(view: Phaser.Geom.Rectangle): void {
    const at = { x: view.centerX, y: view.centerY };
    const half = { x: Math.min(view.width / 2, VIEW_REACH.x), y: Math.min(view.height / 2, VIEW_REACH.y) };
    const load = { x: half.x + GROUND_MARGIN, y: half.y + GROUND_MARGIN };
    const drop = { x: half.x + GROUND_MARGIN * 2, y: half.y + GROUND_MARGIN * 2 };
    for (const c of this.ground) {
      if (c.state === 'none' && chunkNear(c, at, load)) void this.loadChunk(c);
      else if (c.state === 'shown' && !chunkNear(c, at, drop)) this.dropChunk(c);
    }
  }

  private async loadChunk(c: Ground): Promise<void> {
    c.state = 'loading';
    const { textures } = this.scene;
    const ok = textures.exists(c.key) || (await loadTexture(this.scene, c.key, c.url));
    if (this.destroyed) {
      // 그 사이 같은 사냥터로 되돌아왔으면 새 화면이 이 그림을 쓴다.
      if (ok && (!ZoneView.current || placeOf(ZoneView.current.map) !== placeOf(this.map))) textures.remove(c.key);
      return;
    }
    c.state = 'shown';
    // 조각 사이에 틈이 보이지 않도록 1px씩 겹친다. 맨 바깥 반 픽셀은 반대쪽 끝의 색과 섞여 줄로 보이므로 잘라 낸다.
    if (!ok) this.addTiles();
    else c.image = this.scene.add.image(c.x - 0.6, c.y - 0.6, c.key).setOrigin(0).setDisplaySize(GROUND_CHUNK.width + 2, GROUND_CHUNK.height + 2).setCrop(0.5, 0.5, GROUND_CHUNK.width - 1, GROUND_CHUNK.height - 1).setDepth(GROUND_DEPTH);
  }

  private dropChunk(c: Ground): void {
    c.image?.destroy();
    if (c.image) this.scene.textures.remove(c.key);
    c.image = null;
    c.state = 'none';
  }

  destroy(): void {
    this.destroyed = true;
    if (ZoneView.current === this) ZoneView.current = null;
    for (const c of this.ground) if (c.state === 'shown') this.dropChunk(c);
    for (const s of this.scenery) s.image?.destroy();
    for (const i of this.spare) i.destroy();
    for (const t of this.tiles) t.image.destroy();
    for (const g of this.gates) for (const o of g.objects) o.destroy();
  }
}
