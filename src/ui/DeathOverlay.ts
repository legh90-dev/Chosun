import Phaser from 'phaser';
import { COLORS, FONT } from './theme';

export class DeathOverlay {
  private readonly root: Phaser.GameObjects.Container;
  private readonly dim: Phaser.GameObjects.Rectangle;
  private readonly box: Phaser.GameObjects.Container;

  constructor(
    private readonly scene: Phaser.Scene,
    onRevive: () => void,
  ) {
    this.dim = scene.add.rectangle(0, 0, 10, 10, 0x0d0605, 0.68).setOrigin(0).setInteractive();
    const style = { fontFamily: FONT, fontStyle: 'bold', color: '#f3e4c4' };
    const title = scene.add.text(0, -90, '쓰러졌습니다', { ...style, fontSize: 52 }).setOrigin(0.5);
    const note = scene.add
      .text(0, -30, '경험치와 골드는 그대로 유지됩니다', { ...style, fontSize: 21, color: '#c9b894' })
      .setOrigin(0.5);
    const button = scene.add
      .rectangle(0, 52, 260, 76, COLORS.attack)
      .setStrokeStyle(3, COLORS.frame)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => {
        // 화면이 나타나는 도중의 연타로 바로 부활하지 않게 한다.
        if (this.root.alpha >= 0.95) onRevive();
      });
    const label = scene.add.text(0, 52, '다시 일어서기', { ...style, fontSize: 27 }).setOrigin(0.5);
    this.box = scene.add.container(0, 0, [title, note, button, label]);
    this.root = scene.add.container(0, 0, [this.dim, this.box]).setDepth(100).setVisible(false);
  }

  layout(width: number, height: number): void {
    this.dim.setSize(width, height);
    this.dim.input!.hitArea.setSize(width, height);
    this.box.setPosition(width / 2, height / 2);
  }

  show(): void {
    this.root.setVisible(true).setAlpha(0);
    this.scene.tweens.add({ targets: this.root, alpha: 1, delay: 500, duration: 350 });
  }

  hide(): void {
    this.scene.tweens.killTweensOf(this.root);
    this.root.setVisible(false);
  }
}
