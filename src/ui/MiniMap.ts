import Phaser from 'phaser';
import { addImage, imageRef, setImage } from '../assets/textures';
import { footprint, isBuilding, placeOf } from '../data/gameMap';
import type { NpcId } from '../data/town';
import type { Vec2 } from '../systems/math';
import type { World } from '../systems/World';
import { NPC_ICON } from './icons';
import { bossMarks, facingAngle, markSize } from './mapMarks';

const KEY = 'minimap';
const HALF_W = 92;
const HALF_H = 52;
/** 마을에서는 주민의 표시가 들어가므로 조금 크게 보인다 */
const TOWN_SCALE = 1.16;
/** 주민 표시의 크기(UI 단위)와 그 그림의 크기 */
const PIN = 21;
const PIN_TEXTURE = 36;
/** 누를 수 있는 자리의 여유 */
const TOUCH_PAD = 10;

/** 쿼터뷰 방향과 같은 마름모꼴 미니맵 */
export class MiniMap {
  private readonly parts: Phaser.GameObjects.Image[];
  private readonly dots: Phaser.GameObjects.Image[] = [];
  /** 준보스와 보스의 표시와 그 둘레에서 퍼지는 고리 */
  private readonly marks: { icon: Phaser.GameObjects.Image; ring: Phaser.GameObjects.Image }[] = [];
  private used = 0;
  x = 0;
  y = 0;
  private frame = 0;
  private scale = 1;
  /** 설정에서 고른 크기와 비치는 정도 */
  private size = 1;
  private alpha = 1;
  /** 지도를 가운데에서 넓혀 보는 비율 */
  private wide = 1;
  /** 마을 주민의 표시와 주인공이 보는 쪽. 마을에서만 보인다 */
  private readonly pins: { icon: Phaser.GameObjects.Image; base: number; pos: Vec2 }[] = [];
  private readonly arrow: Phaser.GameObjects.Image;
  private readonly zoom: Phaser.GameObjects.Image;
  /** 가고 있는 주민의 표시 둘레에서 퍼지는 고리 */
  private readonly goal: Phaser.GameObjects.Image;
  private readonly sizes: number[];

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly world: World,
    /** 사냥터에서도 누를 수 있는지. 팔도 지도가 없는 빌드에서는 마을이 없으므로 아예 누를 일이 없다 */
    private readonly everywhere: boolean,
    /** 미니맵을 눌렀을 때. 마을에서는 마을 지도가, 사냥터에서는 팔도 지도가 열린다. 주민의 표시를 눌러도 바로 걷지 않는다 */
    onTap: () => void,
  ) {
    const frame = addImage(scene, 'uiMapFrame');
    const { width: w, height: h } = frame;
    const pad = TOUCH_PAD / frame.scale;
    frame.setInteractive({ hitArea: new Phaser.Geom.Rectangle(-pad, -pad, w + pad * 2, h + pad * 2), hitAreaCallback: Phaser.Geom.Rectangle.Contains, useHandCursor: true }).on('pointerdown', onTap);
    if (!scene.textures.exists(KEY)) scene.textures.createCanvas(KEY, HALF_W * 4, HALF_H * 4);
    this.parts = [frame, scene.add.image(0, 0, KEY).setScale(0.5)];
    this.sizes = this.parts.map((p) => p.scale);
    this.arrow = addImage(scene, 'mapArrow').setDepth(0.6).setVisible(false);
    this.goal = addImage(scene, 'dot').setDepth(0.25).setTint(0xffe27a).setVisible(false);
    this.zoom = addImage(scene, 'uiZoom').setDepth(0.7).setVisible(false);
    this.redraw();
  }

  /** 사냥터가 바뀌면 같은 텍스처에 다시 그린다. */
  redraw(): void {
    const { map } = this.world;
    const { town } = map;
    const [land, path, water, tree] = placeOf(map).look.map;
    const tex = this.scene.textures.get(KEY) as Phaser.Textures.CanvasTexture;
    const c = tex.getContext();
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, tex.width, tex.height);
    c.save();
    // 마름모 바깥으로 나가는 것은 그리지 않는다.
    c.beginPath();
    for (const [x, y] of [[2, 0], [4, 2], [2, 4], [0, 2]]) c.lineTo(HALF_W * x, HALF_H * y);
    c.clip();
    this.wide = town ? town.mapZoom : 1;
    const [w, h] = [(HALF_W * 2 * this.wide) / map.size, (HALF_H * 2 * this.wide) / map.size];
    c.setTransform(w, h, -w, h, HALF_W * 2, HALF_H * 2 * (1 - this.wide));
    map.ground.forEach((g, i) => {
      c.fillStyle = g === 'water' ? water : g === 'path' ? path : g === 'bridge' || g === 'ford' ? '#a8703f' : land;
      c.fillRect(i % map.size, Math.floor(i / map.size), 1.05, 1.05);
    });
    for (const p of map.props) {
      const building = isBuilding(p.type);
      const [hx, hy] = building ? footprint(p.type) : [0, 0];
      const boat = p.type === 'boat' || p.type === 'naruboat' || p.type === 'dotbae';
      // 마을에서는 집의 둘레에 짙은 선을 둘러 길과 구분한다.
      if (town && building && !boat) {
        c.fillStyle = '#5a3a1e';
        c.fillRect(p.tx - hx - 0.5, p.ty - hy - 0.5, hx * 2 + 2, hy * 2 + 2);
      }
      c.fillStyle = boat ? '#c9a06a' : p.type === 'seong' || p.type === 'gungdam' || p.type === 'damx' || p.type === 'damy' ? '#b9b2a0' : building ? '#f3d08a' : p.type === 'cliff' ? '#8d897d' : p.type === 'palisade' ? '#b98a52' : p.type === 'lotus' ? '#d98aa8' : tree;
      if (p.type !== 'rail') c.fillRect(p.tx - hx, p.ty - hy, hx * 2 + 1, hy * 2 + 1);
    }
    for (const { pos } of map.portals ?? []) {
      c.fillStyle = '#8fe8ff';
      c.fillRect(pos.x - 1.5, pos.y - 1.5, 3, 3);
    }
    c.restore();
    tex.refresh();
    this.showTown();
  }

  /** 마을에서만 주민의 표시와 방향 화살표를 단다. */
  private showTown(): void {
    const { town } = this.world.map;
    this.scale = (town ? TOWN_SCALE : 1) * this.size;
    this.parts.forEach((p, i) => p.setScale(this.sizes[i] * this.scale));
    if (this.parts[0].input) this.parts[0].input.enabled = town !== undefined || this.everywhere;
    for (const { icon } of this.pins.splice(0)) icon.destroy();
    for (const { id, pos } of town?.npcs ?? []) {
      const icon = this.scene.add.image(0, 0, this.pinTexture(id)).setDepth(0.3);
      this.pins.push({ icon, base: (PIN * this.size) / PIN_TEXTURE, pos });
    }
    this.setAlpha(this.alpha);
    this.arrow.setVisible(town !== undefined);
    this.zoom.setVisible(town !== undefined || this.everywhere).setDisplaySize(26 * this.size, 26 * this.size);
    this.goal.setVisible(false);
    this.setPosition(this.x, this.y);
  }

  /** 크기를 바꾼다. 주민의 표시는 지도와 함께 커지고 작아진다. */
  setSize(size: number, alpha: number): void {
    this.alpha = alpha;
    if (size === this.size) return this.setAlpha(alpha);
    this.size = size;
    this.showTown();
  }

  private setAlpha(alpha: number): void {
    this.parts[0].setAlpha(alpha);
    this.parts[1].setAlpha((this.world.map.town ? 1 : 0.85) * alpha);
    for (const { icon } of this.pins) icon.setAlpha(Math.max(0.85, alpha));
  }

  /** 큰 그림을 그대로 줄이면 뭉개지므로 작은 그림을 한 번 만들어 둔다. */
  private pinTexture(id: NpcId): string {
    const key = `${KEY}-${id}`;
    const { textures } = this.scene;
    if (textures.exists(key)) return key;
    const f = textures.getFrame(...imageRef(this.scene, NPC_ICON[id]));
    const tex = textures.createCanvas(key, PIN_TEXTURE, PIN_TEXTURE)!;
    const c = tex.getContext();
    const k = PIN_TEXTURE / f.realWidth;
    c.imageSmoothingQuality = 'high';
    c.drawImage(f.source.image as CanvasImageSource, f.cutX, f.cutY, f.cutWidth, f.cutHeight, f.x * k, f.y * k, f.cutWidth * k, f.cutHeight * k);
    tex.refresh();
    return key;
  }

  setPosition(x: number, y: number): void {
    this.x = x;
    this.y = y;
    for (const p of this.parts) p.setPosition(x, y);
    this.zoom.setPosition(x + HALF_W * this.scale * 0.78, y + HALF_H * this.scale * 0.78);
    for (const { icon, pos } of this.pins) icon.setPosition(...this.place(pos));
  }

  /** 틀의 세로 절반. 아래에 붙는 이름의 자리를 정한다 */
  get halfHeight(): number {
    return this.parts[0].displayHeight / 2;
  }

  get halfWidth(): number {
    return this.parts[0].displayWidth / 2;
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
    if (this.pins.length) {
      const { pos, facing } = this.world.player;
      this.arrow.setPosition(...this.place(pos)).setRotation(facingAngle(facing)).setDisplaySize(26 * this.size, 20.8 * this.size);
      const { heading } = this.world;
      const to = this.pins[this.world.map.town!.npcs.findIndex((n) => n === heading)];
      this.goal.setVisible(to !== undefined);
      if (to) {
        const beat = (this.scene.time.now % 900) / 900;
        const wide = PIN * this.size * (1.3 + beat * 1.2);
        this.goal.setPosition(to.icon.x, to.icon.y).setDisplaySize(wide, wide).setAlpha(0.9 * (1 - beat));
      }
    }
    // 점은 초당 열 번 정도만 옮겨도 충분하다.
    if (this.frame++ % 6 !== 0) return;
    const { player, monsters, autoHunt } = this.world;
    this.used = 0;
    for (const m of monsters) if (m.alive && m.def.rank === 'normal') this.dot(m.pos, 2, 0xff5a48);
    if (autoHunt.anchor) this.dot(autoHunt.anchor, 3, 0x6fffc0);
    if (this.pins.length) {
      const { nearNpc, heading } = this.world;
      const npcs = this.world.map.town!.npcs;
      this.pins.forEach(({ icon, base }, i) => icon.setScale(base * (npcs[i] === nearNpc || npcs[i] === heading ? 1.35 : 1)));
    } else {
      this.dot(player.pos, 5, 0x101010);
      this.dot(player.pos, 3.6, 0xffe08a);
    }
    for (let i = this.used; i < this.dots.length; i++) this.dots[i].setVisible(false);
  }

  private place(p: Vec2): [x: number, y: number] {
    const { size } = this.world.map;
    const k = this.scale * this.wide;
    return [this.x + ((p.x - p.y) / size) * HALF_W * k, this.y + ((p.x + p.y) / size - 1) * HALF_H * k];
  }

  /** 점은 한 번 만든 이미지를 돌려 쓴다. */
  private dot(p: Vec2, r: number, color: number): void {
    const image = (this.dots[this.used++] ??= addImage(this.scene, 'dot'));
    image
      .setPosition(...this.place(p))
      .setDisplaySize(r * 2.2, r * 2.2).setTint(color).setVisible(true);
  }
}
