import Phaser from 'phaser';
import { groundChunks } from '../assets/ground';
import { loadTexture } from '../assets/loader';
import { loadEssentials, prepareTextures } from '../assets/textures';
import { START } from '../data/forestMap';
import { loadTimes } from '../systems/perf';
import { FONT } from '../ui/theme';

/** 시작에 필요한 그림만 불러오며 진행률을 보여 준다. 먼 지면은 ForestView가 나중에 불러온다. */
export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  create(): void {
    document.getElementById('loading')?.remove();
    const { width, height } = this.scale;
    const k = height / 720;
    const w = 420 * k;
    this.add
      .text(width / 2, height / 2 - 54 * k, 'PROJECT CHOSUN', { fontFamily: FONT, fontStyle: 'bold', fontSize: 40 * k, color: '#e8cf98' })
      .setOrigin(0.5);
    this.add.rectangle(width / 2, height / 2 + 14 * k, w + 6, 14 * k).setStrokeStyle(2, 0xb08d4f);
    const bar = this.add.rectangle(width / 2 - w / 2, height / 2 + 14 * k, 1, 8 * k, 0xc0483d).setOrigin(0, 0.5);
    const label = this.add
      .text(width / 2, height / 2 + 48 * k, '불러오는 중 0%', { fontFamily: FONT, fontSize: 19 * k, color: '#c9b894' })
      .setOrigin(0.5);
    const show = (ratio: number) => {
      bar.setSize(Math.max(1, w * ratio), 8 * k);
      label.setText(`불러오는 중 ${Math.round(ratio * 100)}%`);
    };
    void this.loadAll(show);
  }

  private async loadAll(show: (ratio: number) => void): Promise<void> {
    const start = performance.now();
    const ground = groundChunks(START).filter((c) => c.essential);
    const done = { images: 0, ground: 0 };
    const update = () => show(done.images * 0.7 + (done.ground / ground.length) * 0.3);
    await Promise.all([
      loadEssentials(this, (r) => {
        done.images = r;
        update();
      }),
      ...ground.map((c) =>
        loadTexture(this, c.key, c.url).then(() => {
          done.ground++;
          update();
        }),
      ),
    ]);
    const loaded = performance.now();
    prepareTextures(this);
    loadTimes.assets = loaded - start;
    loadTimes.textures = performance.now() - loaded;
    this.scene.start('Game');
  }
}
