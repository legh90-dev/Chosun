import Phaser from 'phaser';
import { createMissingTextures, preloadAssets } from '../assets/textures';

export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  preload(): void {
    preloadAssets(this);
  }

  create(): void {
    createMissingTextures(this);
    this.scene.start('Game');
  }
}
