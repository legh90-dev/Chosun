import Phaser from 'phaser';
import type { ActorSheetKey } from '../assets/manifest';
import { loadSheet, unloadSheet, type SheetKey } from '../assets/textures';
import { loadZone } from '../assets/zoneAssets';
import { CLASS_IDS, classDef, isPlayable, type PlayableClass } from '../data/classes';
import { TOWN_OPEN } from '../data/features';
import { createZoneMap, placeOf } from '../data/gameMap';
import { ZONES } from '../data/zones';
import type { Account } from '../systems/authority';
import { loadTimes } from '../systems/perf';
import { SaveGame, type Roster } from '../systems/roster';
import { World } from '../systems/World';
import type { OnlineGame } from '../online/OnlineGame';
import type { GameSceneData } from './GameScene';
import { loadingBar } from './loadingBar';
import type { SelectSceneData } from './SelectScene';

export interface EnterSceneData {
  account: Account;
  roster: Roster;
  online?: OnlineGame;
  /** 고른 캐릭터 */
  id: string;
}

const sheetsOf = ({ look }: PlayableClass): SheetKey[] => [look.sheet as ActorSheetKey, look.gear, look.upper, look.legs];

/** 고른 캐릭터의 기록을 읽고, 그 직업과 사냥터의 그림을 불러온 뒤 게임을 시작한다. */
export class EnterScene extends Phaser.Scene {
  private entry!: EnterSceneData;

  constructor() {
    super('Enter');
  }

  init(data: EnterSceneData): void {
    this.entry = data;
  }

  create(): void {
    void this.enter(loadingBar(this, 'PROJECT CHOSUN'));
  }

  private async enter(show: (ratio: number) => void): Promise<void> {
    const start = performance.now();
    const { account, roster, online, id } = this.entry;
    const giveUp = (notice: string) => {
      const data: SelectSceneData = { account, roster, online, imported: 'none', notice };
      this.scene.start('Select', data);
    };
    // 다른 기기에서 이어 온 것일 수 있으므로 들어갈 때마다 서버의 최신 기록을 받는다.
    try {
      await online?.open(id);
    } catch (e) {
      // 새 판이 나왔으면 새로 열게 한다.
      if (online && (e as { code?: string }).code === 'update') return online.onLost('update');
      if ((e as { limited?: boolean }).limited) return giveUp(`서버의 이용 한도에 닿아 지금은 들어갈 수 없습니다. 나중에 다시 해 주세요.${online?.keeps ? ' 보내지 못한 기록이 있으면 이 기기에 남아 있습니다.' : ''}`);
      return giveUp('서버에서 캐릭터를 불러오지 못했습니다. 인터넷 연결을 확인하고 다시 해 주세요.');
    }
    // 능력치와 무공이 직업마다 다르므로, 직업을 알아낸 뒤에 게임 세계를 만든다.
    const found = roster.read(id);
    if (!('data' in found)) return giveUp('이 캐릭터의 기록을 읽지 못했습니다. 기록은 지우지 않고 그대로 두었습니다.');
    const { classId } = found.data;
    const world = new World(createZoneMap(ZONES[0].id), Math.random, online?.serverNow, { classId, authority: account, storage: roster.storage });
    const saveGame = new SaveGame(world, roster, id);
    const loaded = saveGame.load();
    if (loaded === 'broken') return giveUp('이 캐릭터의 기록을 읽지 못했습니다. 기록은 지우지 않고 그대로 두었습니다.');
    online?.attach(world);
    // 언제나 마을에서 시작한다. 저장된 사냥터는 그대로 두며 역참에서 돌아갈 수 있다.
    if (TOWN_OPEN) world.goTown();
    roster.remember(id);

    // 다른 직업의 그림은 메모리에서 내린다.
    const mine = sheetsOf(classDef(classId));
    for (const other of CLASS_IDS) if (other !== classId && isPlayable(other)) for (const key of sheetsOf(classDef(other))) unloadSheet(this, key);
    const done = { body: 0, zone: 0 };
    const update = () => show((done.body / mine.length) * 0.4 + done.zone * 0.6);
    await Promise.all([
      ...mine.map((key) => loadSheet(this, key).then(() => {
        done.body++;
        update();
      })),
      loadZone(this, placeOf(world.map).id, world.map.playerStart, (r) => {
        done.zone = r;
        update();
      }),
    ]);
    loadTimes.zone = performance.now() - start;
    const data: GameSceneData = { world, account, online, saveGame, loaded };
    this.scene.start('Game', data);
  }
}
