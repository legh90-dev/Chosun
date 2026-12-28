import Phaser from 'phaser';
import { NPC_FRAMES, WALK_FRAMES, npcKey, walkKey } from '../assets/manifest/town';
import { addImage, setImage } from '../assets/textures';
import { npcTouch, type NpcDef, type TownDef, type WalkerDef } from '../data/town';
import { toScreen } from '../systems/iso';
import type { Vec2 } from '../systems/math';
import { walkerAt } from '../systems/walkers';
import { screenPlan } from '../systems/viewport';
import { NPC_ICON } from '../ui/icons';
import { FONT } from '../ui/theme';

/** 숨 쉬는 한 칸이 보이는 시간(ms) */
const BREATH = 420;
/** 발에서 머리끝까지의 높이 */
const HEAD = 88;
/** 역할 글자의 크기와, 화면에서 이보다 작아지지 않게 할 크기(CSS px) */
const ROLE_SIZE = 17;
const MIN_CSS = 13;
/** 누른 뒤 이보다 멀리 끌면 주민을 부른 것이 아니라 걸으려던 것으로 본다(CSS px) */
const DRAG = 18;
const OVER = 8e5;

interface Folk {
  npc: NpcDef;
  at: Vec2;
  image: Phaser.GameObjects.Image;
  /** 앞에 있는 물체에 가려도 비쳐 보이는 모습. 가려지는 자리에 선 주민에게만 있다 */
  ghost: Phaser.GameObjects.Image | null;
  ring: Phaser.GameObjects.Image;
  halo: Phaser.GameObjects.Image;
  icon: Phaser.GameObjects.Image;
  /** 원래 크기일 때의 확대율과, 지금 화면에 맞춘 확대율 */
  iconBase: number;
  iconScale: number;
  iconY: number;
  tag: Phaser.GameObjects.Image;
  role: Phaser.GameObjects.Text;
  name: Phaser.GameObjects.Text;
  others: Phaser.GameObjects.GameObject[];
  frame: number;
  hover: boolean;
  pressed: boolean;
}

/** 걷는 한 칸이 보이는 시간(ms) */
const STEP = 130;
interface Walker {
  def: WalkerDef;
  image: Phaser.GameObjects.Image;
  shadow: Phaser.GameObjects.Image;
}
/** 마을 주민의 그림과 머리 위의 이름, 하는 일 표시. 주민을 누르면 onTap을 부른다. */
export class TownView {
  private readonly folk: Folk[];
  private readonly walkers: Walker[];

  constructor(private readonly scene: Phaser.Scene, { npcs, walkers }: TownDef, onTap: (npc: NpcDef) => void, hidden: (at: Vec2) => boolean) {
    this.folk = npcs.map((npc) => {
      const at = toScreen(npc.pos);
      const { x, y } = at;
      const shadow = addImage(scene, 'actorShadow', x, y).setDepth(-1e6 + 10);
      const halo = addImage(scene, 'glow', x, y).setDepth(-1e6 + 12).setTint(0xffd98a).setBlendMode(Phaser.BlendModes.ADD);
      const ring = addImage(scene, 'playerRing', x, y).setDepth(-1e6 + 13).setTint(0xffd97c);
      const image = addImage(scene, npcKey(npc.id, 0), x, y).setDepth(y);
      const ghost = hidden(at) ? addImage(scene, npcKey(npc.id, 0), x, y).setDepth(OVER - 2) : null;
      const text = (size: number, color: string, value: string) =>
        scene.add.text(x, y, value, { fontFamily: FONT, fontStyle: 'bold', fontSize: size * 2, color }).setStroke('#1a1210', 7).setOrigin(0.5).setScale(0.5).setDepth(OVER + 1);
      const icon = addImage(scene, NPC_ICON[npc.id], x, y).setDepth(OVER + 1);
      // 그림보다 넉넉한 자리를 누르게 한다. 서로 겹치지 않는 크기인 것은 자동 시험이 지킨다.
      const { width, above, below } = npcTouch(npc);
      const touch = scene.add.zone(x, y - (above - below) / 2, width, above + below).setInteractive({ useHandCursor: true }).setName(`npc-${npc.id}`);
      const folk: Folk = {
        npc, at, image, ghost, ring, halo, icon, iconBase: icon.scale, iconScale: icon.scale, iconY: 0, tag: addImage(scene, 'uiTag', x, y).setDepth(OVER),
        role: text(ROLE_SIZE, '#ffdf94', npc.role), name: text(13, '#f4ead4', npc.name), others: [shadow, touch], frame: 0, hover: false, pressed: false,
      };
      touch.on('pointerover', () => (folk.hover = true));
      touch.on('pointerout', () => (folk.hover = folk.pressed = false));
      touch.on('pointerdown', () => (folk.pressed = true));
      touch.on('pointerup', (p: Phaser.Input.Pointer) => {
        const css = scene.scale.displaySize.width / scene.scale.width;
        const tapped = folk.pressed && p.getDistance() * css < DRAG;
        folk.pressed = false;
        if (tapped) onTap(npc);
      });
      return folk;
    });
    this.walkers = walkers.map((def) => ({ def, image: addImage(scene, walkKey(def.look, 'front', 0)), shadow: addImage(scene, 'actorShadow').setDepth(-1e6 + 10) }));
    this.layout();
  }

  private brief = false;

  /** 화면이 작아 세계가 작게 보여도 이름은 읽을 수 있는 크기로 둔다. */
  layout(): void {
    const { field, mode } = screenPlan(this.scene);
    const k = Math.max(1, MIN_CSS / (ROLE_SIZE * field));
    // 좁은 화면에서는 하는 일만 보여 준다. 이름은 말을 걸면 나온다.
    const brief = (this.brief = mode !== 'wide');
    for (const f of this.folk) {
      const top = f.at.y - HEAD - (f.npc.labelLift ?? 0);
      f.name.setVisible(!brief).setPosition(f.at.x, top - 8);
      const roleY = top - (brief ? 10 * k : 26);
      f.role.setScale(0.5 * k).setPosition(f.at.x, roleY);
      const height = brief ? 22 * k : 40;
      const width = Math.max(f.role.displayWidth, brief ? 0 : f.name.displayWidth) + 34;
      f.tag.setDisplaySize(width, height).setPosition(f.at.x, brief ? roleY : top - 17);
      f.iconScale = f.iconBase * 0.6 * k;
      f.iconY = roleY - 30 * k;
    }
  }

  /** near는 지금 말을 걸 수 있는 주민, heading은 말을 걸러 가고 있는 주민 */
  /** cover는 미니맵과 그 아래 이름이 가린 자리(세계 좌표). 그 안의 이름표는 글자가 겹치므로 잠시 감춘다 */
  update(near: NpcDef | null, heading: NpcDef | null, player: Vec2, cover: Phaser.Geom.Rectangle): void {
    const { now } = this.scene.time;
    this.walkers.forEach(({ def, image, shadow }, i) => {
      const { pos, dir } = walkerAt(def, now / 1000);
      const { x, y } = toScreen(pos);
      const d = toScreen(dir);
      setImage(image, walkKey(def.look, d.y >= 0 ? 'front' : 'back', Math.floor(now / STEP + i * 2) % WALK_FRAMES)).setPosition(x, y).setDepth(y).setFlipX(d.x < 0);
      shadow.setPosition(x, y);
    });
    this.folk.forEach((f, i) => {
      // 모두 한꺼번에 숨 쉬지 않게 조금씩 어긋나게 한다.
      const frame = Math.floor(now / BREATH + i * 1.7) % NPC_FRAMES;
      if (frame !== f.frame) {
        f.frame = frame;
        for (const o of [f.image, f.ghost]) if (o) setImage(o, npcKey(f.npc.id, frame));
      }
      // 주인공이 바로 앞에 서 있으면 주인공 위로 비쳐 보이지 않게 한다.
      f.ghost?.setAlpha(Math.abs(player.x - f.at.x) < 44 && player.y > f.at.y - 10 && player.y < f.at.y + 110 ? 0 : 0.55);
      const chosen = f.npc === heading || f.pressed;
      const strong = chosen || f.npc === near;
      const wave = Math.sin(now / 240 + i);
      f.ring.setAlpha(strong ? 0.75 + wave * 0.2 : f.hover ? 0.6 : 0.3).setDisplaySize(...(chosen ? ([108 + wave * 6, 54 + wave * 3] as const) : ([84, 42] as const)));
      f.halo.setDisplaySize(150, 84).setAlpha(strong ? 0.42 : f.hover ? 0.34 : 0.16 + wave * 0.04);
      const bounce = strong ? Math.abs(Math.sin(now / 260)) * 5 : wave * 1.5;
      f.icon.setPosition(f.at.x, f.iconY - bounce).setScale(f.iconScale * (chosen ? 1.25 : strong || f.hover ? 1.12 : 1));
      f.role.setColor(strong || f.hover ? '#fff3c4' : '#ffdf94');
      const clear = !Phaser.Geom.Rectangle.Overlaps(cover, f.tag.getBounds());
      for (const o of [f.role, f.tag]) o.setVisible(clear);
      f.name.setVisible(clear && !this.brief);
    });
  }

  destroy(): void {
    for (const w of this.walkers) for (const o of [w.image, w.shadow]) o.destroy();
    for (const f of this.folk) for (const o of [f.image, f.ghost, f.ring, f.halo, f.icon, f.tag, f.role, f.name, ...f.others]) o?.destroy();
  }
}
