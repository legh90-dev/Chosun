import type Phaser from 'phaser';
import { addImage } from '../assets/textures';
import { settings, type SettingKey } from '../systems/settings';
import { Panel } from './Panel';

const ROWS: [SettingKey, string][] = [
  ['shake', '화면 흔들림'],
  ['damageNumbers', '피해 숫자'],
  ['ambient', '배경 효과(낙엽, 반딧불)'],
];

export class SettingsPanel extends Panel {
  constructor(scene: Phaser.Scene, onToggle: (open: boolean) => void) {
    super(scene, '설정 (일시정지)', onToggle);
    ROWS.forEach(([key, label], i) => {
      const y = -80 + i * 58;
      const state = this.text(188, y, '', 21, '#ffffff').setOrigin(1, 0.5);
      const refresh = () => state.setText(settings[key] ? '켜짐' : '꺼짐').setColor(settings[key] ? '#9ff0bd' : '#a49aa0');
      const row = scene.add.rectangle(0, y, 404, 50, 0xffffff, 0.05).setInteractive({ useHandCursor: true }).on('pointerdown', () => {
        settings[key] = !settings[key];
        refresh();
      });
      refresh();
      this.box.add([row, this.text(-188, y, label, 20, '#efe3c8').setOrigin(0, 0.5), state]);
    });
    const button = addImage(scene, 'uiButton', 0, 138).setInteractive({ useHandCursor: true }).on('pointerdown', () => this.close());
    this.box.add([button, this.text(0, 138, '계속하기', 23, '#fff0cc').setOrigin(0.5)]);
  }
}
