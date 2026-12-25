import Phaser from 'phaser';
import { loadEssentials } from '../assets/textures';
import { Account, LocalAccounts } from '../systems/authority';
import { loadTimes } from '../systems/perf';
import { Roster } from '../systems/roster';
import { browserStorage } from '../systems/save';
import { loadingBar } from './loadingBar';
import type { SelectSceneData } from './SelectScene';

/** 계정을 확인하고, 어느 캐릭터든 함께 쓰는 그림을 불러온다. */
export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  create(): void {
    document.getElementById('loading')?.remove();
    void this.loadAll(loadingBar(this, 'PROJECT CHOSUN'));
  }

  private async loadAll(show: (ratio: number) => void): Promise<void> {
    const start = performance.now();
    const storage = browserStorage();
    // 서버가 생기면 LocalAccounts 대신 서버에 확인하는 AccountProvider를, Roster에는 서버와 맞추는 저장소를 넣는다.
    const account = new Account(new LocalAccounts(), storage);
    const roster = new Roster(storage);
    const imported = roster.importLegacy();
    const converted = roster.convertLevels();
    await Promise.all([account.restore(), loadEssentials(this, show)]);
    loadTimes.assets = performance.now() - start;
    const data: SelectSceneData = { account, roster, imported, converted };
    this.scene.start('Select', data);
  }
}
