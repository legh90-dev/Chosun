import Phaser from 'phaser';
import type { Account } from '../systems/authority';
import type { Conversion, ImportResult, Roster } from '../systems/roster';
import { CharacterSelect } from '../ui/CharacterSelect';
import type { OnlineGame } from '../online/OnlineGame';
import type { EnterSceneData } from './EnterScene';

export interface SelectSceneData {
  account: Account;
  roster: Roster;
  /** 온라인 게임이면 로그인한 계정 */
  online?: OnlineGame;
  /** 이번 실행에서 v0.7.1 기록을 옮긴 결과 */
  imported: ImportResult;
  /** 이번 실행에서 새 레벨 체계로 옮긴 캐릭터 */
  converted?: Conversion[];
  /** 바로 전에 플레이하던 캐릭터를 읽지 못했을 때의 안내 */
  notice?: string;
  /** 뒤로가기의 종료 확인에서 저장을 확인하고 나왔으면 true */
  farewell?: boolean;
}

/** 캐릭터를 고르거나 만드는 화면. 글자를 입력해야 하므로 HTML로 그린다. */
export class SelectScene extends Phaser.Scene {
  private entry!: SelectSceneData;

  constructor() {
    super('Select');
  }

  init(data: SelectSceneData): void {
    this.entry = data;
  }

  create(): void {
    const { account, roster, online, imported, converted = [], notice, farewell } = this.entry;
    const screen = new CharacterSelect(roster, { imported, converted, notice, farewell }, (id) => {
      const data: EnterSceneData = { account, roster, online, id };
      this.scene.start('Enter', data);
    }, online, online && { loginId: online.profile.login_id, signOut: () => void online.signOut().finally(() => location.reload()) });
    this.scale.on(Phaser.Scale.Events.RESIZE, screen.layout, screen);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off(Phaser.Scale.Events.RESIZE, screen.layout, screen);
      screen.destroy();
    });
  }
}
