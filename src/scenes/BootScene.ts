import Phaser from 'phaser';
import { createMissingTextures, preloadAssets } from '../assets/textures';
import { FONT } from '../ui/theme';

/** 이미지를 불러오며 진행률을 보여 준다. */
export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  preload(): void {
    const { width, height } = this.scale;
    const k = height / 720;
    const w = 420 * k;
    this.add
      .text(width / 2, height / 2 - 54 * k, 'PROJECT CHOSUN', { fontFamily: FONT, fontStyle: 'bold', fontSize: 40 * k, color: '#e8cf98' })
      .setOrigin(0.5);
    this.add.rectangle(width / 2, height / 2 + 14 * k, w + 6, 14 * k).setStrokeStyle(2, 0xb08d4f);
    const bar = this.add.rectangle(width / 2 - w / 2, height / 2 + 14 * k, 1, 8 * k, 0xc0483d).setOrigin(0, 0.5);
    this.load.on('progress', (p: number) => bar.setSize(Math.max(1, w * p), 8 * k));
    preloadAssets(this);
  }

  create(): void {
    createMissingTextures(this);
    this.scene.start('Game');
  }
}
