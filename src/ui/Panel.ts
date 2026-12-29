import Phaser from 'phaser';
import { addImage } from '../assets/textures';
import { play } from '../systems/AudioManager';
import { FONT } from './theme';

/** 창 그림(uiPanel)의 크기 */
const SIZE = { width: 460, height: 400 };
const MAX_GROW = 1.55;

/** 화면 가운데에 뜨는 창. 바깥을 누르거나 닫기 단추로 닫는다. */
export class Panel {
  protected readonly root: Phaser.GameObjects.Container;
  protected readonly box: Phaser.GameObjects.Container;
  private readonly dim: Phaser.GameObjects.Rectangle;

  constructor(
    protected readonly scene: Phaser.Scene,
    title: string,
    private readonly onToggle?: (open: boolean) => void,
  ) {
    this.dim = scene.add.rectangle(0, 0, 10, 10, 0x05060a, 0.5).setOrigin(0).setInteractive().on('pointerdown', () => this.close());
    const back = addImage(scene, 'uiPanel').setInteractive(); // 창 안을 눌러도 닫히지 않게 한다
    const close = this.text(196, -163, '✕', 28, '#f3d9a0').setOrigin(0.5).setPadding(24, 24).setInteractive({ useHandCursor: true }).on('pointerdown', () => this.close());
    this.box = scene.add.container(0, 0, [back, this.text(0, -163, title, 24, '#ffe9b8').setOrigin(0.5), close]);
    this.root = scene.add.container(0, 0, [this.dim, this.box]).setDepth(90).setVisible(false);
  }

  protected text(x: number, y: number, value: string, size: number, color: string): Phaser.GameObjects.Text {
    return this.scene.add.text(x, y, value, { fontFamily: FONT, fontStyle: 'bold', fontSize: size * 2, color }).setScale(0.5);
  }

  get isOpen(): boolean {
    return this.root.visible;
  }

  open(): void {
    this.root.setVisible(true);
    play('ui-open');
    this.onToggle?.(true);
  }

  close(): void {
    if (!this.isOpen) return;
    this.root.setVisible(false);
    this.onToggle?.(false);
  }

  /** grow면 화면에 맞춰 창을 키운다. 휴대폰에서는 줄과 단추가 손가락보다 낮아지기 때문이다 */
  layout(width: number, height: number, grow = false): void {
    this.dim.setSize(width, height);
    this.dim.input!.hitArea.setSize(width, height);
    this.box.setPosition(width / 2, height / 2).setScale(grow ? Math.max(1, Math.min(MAX_GROW, (width - 16) / SIZE.width, (height - 12) / SIZE.height)) : 1);
  }
}
