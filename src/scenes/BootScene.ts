import Phaser from 'phaser';
import { loadEssentials } from '../assets/textures';
import { PREVIEW } from '../data/features';
import { Account, LocalAccounts } from '../systems/authority';
import { loadTimes } from '../systems/perf';
import { Roster } from '../systems/roster';
import { browserStorage } from '../systems/save';
import { previewBadge } from '../ui/previewBadge';
import { loadingBar } from './loadingBar';
import type { SelectSceneData } from './SelectScene';

/** 온라인으로 빌드할 때만 값이 있다. 없으면 아래의 온라인 코드는 빌드에 들어가지 않는다. 시험판에서는 주소가 잘못 들어와도 쓰지 않는다 */
const ONLINE = import.meta.env.VITE_PREVIEW !== '1' && import.meta.env.VITE_ONLINE_URL ? { url: import.meta.env.VITE_ONLINE_URL as string, key: import.meta.env.VITE_ONLINE_KEY as string } : null;

/** 계정을 확인하고, 어느 캐릭터든 함께 쓰는 그림을 불러온다. */
export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  create(): void {
    if (PREVIEW) previewBadge();
    document.getElementById('loading')?.remove();
    void this.loadAll(loadingBar(this, 'PROJECT CHOSUN'));
  }

  private async loadAll(show: (ratio: number) => void): Promise<void> {
    const start = performance.now();
    const storage = browserStorage();
    // 서버가 생기면 LocalAccounts 대신 서버에 확인하는 AccountProvider를, Roster에는 서버와 맞추는 저장소를 넣는다.
    const account = new Account(new LocalAccounts(), storage);
    if (ONLINE) {
      // 온라인에서는 기기에 있는 캐릭터와 인증 코드를 쓰지 않는다.
      const [{ login }] = await Promise.all([import('../online/login'), loadEssentials(this, show)]);
      loadTimes.assets = performance.now() - start;
      const online = await login(this.game, ONLINE, storage);
      const nobody = new Account({ verify: async () => null }, null, false);
      const data: SelectSceneData = { account: nobody, roster: online.roster, online, imported: 'none' };
      this.scene.start('Select', data);
      return;
    }
    const roster = new Roster(storage);
    const imported = roster.importLegacy();
    const converted = roster.convertLevels();
    await Promise.all([account.restore(), loadEssentials(this, show)]);
    loadTimes.assets = performance.now() - start;
    const data: SelectSceneData = { account, roster, imported, converted };
    this.scene.start('Select', data);
  }
}
