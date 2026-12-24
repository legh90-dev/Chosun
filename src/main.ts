import Phaser from 'phaser';
import { BootScene } from './scenes/BootScene';
import { GameScene } from './scenes/GameScene';
import { UIScene } from './scenes/UIScene';
import { BASE_HEIGHT, BASE_WIDTH, RENDER_SCALE } from './systems/viewport';

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  backgroundColor: '#090f0d',
  scale: {
    // 1280x720을 항상 보장하고, 화면 비율이 다르면 시야를 넓혀 빈 여백 없이 채운다.
    mode: Phaser.Scale.EXPAND,
    width: BASE_WIDTH * RENDER_SCALE,
    height: BASE_HEIGHT * RENDER_SCALE,
  },
  input: { activePointers: 4 },
  render: { antialias: true, powerPreference: 'high-performance' },
  scene: [BootScene, GameScene, UIScene],
});

// 개발 서버이거나 주소에 ?debug가 있을 때만 콘솔/자동 테스트에서 게임에 접근할 수 있다.
if (import.meta.env.DEV || new URLSearchParams(location.search).has('debug')) {
  (window as unknown as { __game: Phaser.Game }).__game = game;
}
