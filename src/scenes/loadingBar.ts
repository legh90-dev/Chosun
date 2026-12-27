import type Phaser from 'phaser';
import { FONT } from '../ui/theme';

/** 가운데에 제목과 진행 막대를 그린다. 돌려준 함수에 0~1을 넣으면 막대가 찬다. */
export function loadingBar(scene: Phaser.Scene, title: string): (ratio: number) => void {
  const { width, height } = scene.scale;
  const k = Math.min(height / 720, width / 640);
  const w = 420 * k;
  scene.add
    .text(width / 2, height / 2 - 54 * k, title, { fontFamily: FONT, fontStyle: 'bold', fontSize: 40 * k, color: '#e8cf98' })
    .setOrigin(0.5);
  scene.add.rectangle(width / 2, height / 2 + 14 * k, w + 6, 14 * k).setStrokeStyle(2, 0xb08d4f);
  const bar = scene.add.rectangle(width / 2 - w / 2, height / 2 + 14 * k, 1, 8 * k, 0xc0483d).setOrigin(0, 0.5);
  const label = scene.add
    .text(width / 2, height / 2 + 48 * k, '불러오는 중 0%', { fontFamily: FONT, fontSize: 19 * k, color: '#c9b894' })
    .setOrigin(0.5);
  return (ratio) => {
    bar.setSize(Math.max(1, w * ratio), 8 * k);
    label.setText(`불러오는 중 ${Math.round(ratio * 100)}%`);
  };
}
