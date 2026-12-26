import type Phaser from 'phaser';
import { NPC_FRAMES, npcKey } from '../assets/manifest/town';
import { addImage, setImage } from '../assets/textures';
import type { NpcDef } from '../data/town';
import { toScreen } from '../systems/iso';
import { FONT } from '../ui/theme';

/** 숨 쉬는 한 칸이 보이는 시간(ms) */
const BREATH = 420;

interface Folk {
  npc: NpcDef;
  image: Phaser.GameObjects.Image;
  ring: Phaser.GameObjects.Image;
  others: (Phaser.GameObjects.Image | Phaser.GameObjects.Text)[];
  frame: number;
}

/** 마을 주민의 그림과 이름. 주민을 누르면 onTap을 부른다. */
export class TownView {
  private readonly folk: Folk[];

  constructor(private readonly scene: Phaser.Scene, npcs: readonly NpcDef[], onTap: (npc: NpcDef) => void) {
    this.folk = npcs.map((npc) => {
      const { x, y } = toScreen(npc.pos);
      const shadow = addImage(scene, 'actorShadow', x, y).setDepth(-1e6 + 10);
      const ring = addImage(scene, 'playerRing', x, y).setDepth(-1e6 + 13).setTint(0xffd97c).setVisible(false);
      const image = addImage(scene, npcKey(npc.id, 0), x, y).setDepth(y).setInteractive({ useHandCursor: true });
      image.on('pointerdown', () => onTap(npc));
      const text = (dy: number, size: number, color: string, value: string) =>
        scene.add.text(x, y - dy, value, { fontFamily: FONT, fontStyle: 'bold', fontSize: size * 2, color }).setStroke('#1a1210', 8).setOrigin(0.5).setScale(0.5).setDepth(8e5);
      return { npc, image, ring, others: [shadow, text(-20, 17, '#ffd97c', npc.role), text(-37, 13, '#f4ead4', npc.name)], frame: 0 };
    });
  }

  /** near는 지금 말을 걸 수 있는 주민 */
  update(near: NpcDef | null): void {
    const { now } = this.scene.time;
    this.folk.forEach((f, i) => {
      // 모두 한꺼번에 숨 쉬지 않게 조금씩 어긋나게 한다.
      const frame = Math.floor(now / BREATH + i * 1.7) % NPC_FRAMES;
      if (frame !== f.frame) setImage(f.image, npcKey(f.npc.id, (f.frame = frame)));
      f.ring.setVisible(f.npc === near).setAlpha(0.7 + Math.sin(now / 220) * 0.25);
    });
  }

  destroy(): void {
    for (const f of this.folk) for (const o of [f.image, f.ring, ...f.others]) o.destroy();
  }
}
