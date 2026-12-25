import Phaser from 'phaser';
import { loadEssentials } from '../assets/textures';
import { loadZone } from '../assets/zoneAssets';
import { createZoneMap } from '../data/gameMap';
import { ZONES } from '../data/zones';
import { Account, LocalAccounts } from '../systems/authority';
import { loadTimes } from '../systems/perf';
import { SaveGame, browserStorage } from '../systems/save';
import { World } from '../systems/World';
import { FONT } from '../ui/theme';
import type { GameSceneData } from './GameScene';

/** 시작에 필요한 그림만 불러오며 진행률을 보여 준다. 먼 지면은 ZoneView가 나중에 불러온다. */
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
    // 어느 사냥터의 그림이 필요한지 알아야 하므로 저장 기록부터 읽는다.
    const storage = browserStorage();
    // 서버가 생기면 LocalAccounts 대신 서버에 확인하는 AccountProvider를 넣는다.
    const account = new Account(new LocalAccounts(), storage);
    await account.restore();
    const world = new World(createZoneMap(ZONES[0].id), Math.random, Date.now, { authority: account, storage });
    const saveGame = new SaveGame(world, storage);
    const loaded = saveGame.load();
    const done = { images: 0, zone: 0 };
    const update = () => show(done.images * 0.4 + done.zone * 0.6);
    await Promise.all([
      loadEssentials(this, (r) => {
        done.images = r;
        update();
      }),
      loadZone(this, world.zone!.id, world.map.playerStart, (r) => {
        done.zone = r;
        update();
      }),
    ]);
    loadTimes.assets = performance.now() - start;
    const data: GameSceneData = { world, account, saveGame, loaded };
    this.scene.start('Game', data);
  }
}
