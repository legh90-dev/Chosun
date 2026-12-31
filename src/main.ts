import Phaser from 'phaser';
import { BootScene } from './scenes/BootScene';
import { EnterScene } from './scenes/EnterScene';
import { GameScene } from './scenes/GameScene';
import { SelectScene } from './scenes/SelectScene';
import { UIScene } from './scenes/UIScene';
import { audio } from './systems/AudioManager';
import { backGuard } from './systems/backGuard';
import { setupLandscape } from './systems/landscape';
import { loadHud } from './systems/hud';
import { pointerRefit } from './systems/rescale';
import { loadSettings } from './systems/settings';
import { canvasSize, fitCanvas } from './systems/viewport';

loadSettings();
loadHud();
setupLandscape();
audio.install();
backGuard();
const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  backgroundColor: '#090f0d',
  scale: {
    // 가로 1280x720(세로 화면은 720x1280)을 항상 보장하고, 화면 비율이 다르면 시야를 넓혀 빈 여백 없이 채운다.
    mode: Phaser.Scale.EXPAND,
    ...canvasSize(),
    // 전체화면에서도 HTML로 만든 메뉴가 함께 보이게 한다.
    fullscreenTarget: 'game',
  },
  input: { activePointers: 4 },
  render: {
    antialias: true,
    // 그림의 가장자리는 투명도로 이미 부드러우므로, 화소를 네 번씩 칠하는 다중 샘플링은 끈다.
    antialiasGL: false,
    // 그림을 아틀라스로 묶었으므로 모든 기기에서 텍스처를 한 장씩 쓰는 가벼운 방식으로 그린다.
    defaultPipeline: 'MobilePipeline',
    powerPreference: 'high-performance',
  },
  scene: [BootScene, SelectScene, EnterScene, GameScene, UIScene],
});

// 화면이 돌아가는 순간에 크기를 계산하면 Phaser가 옛 크기로 그려 놓고 바뀐 것을 놓친다. 어긋났으면 바로 다시 맞춘다.
let refitPointers: (() => void) | null = null;
game.scale.on(Phaser.Scale.Events.RESIZE, () => {
  // 누르고 있는 손가락의 자리를 가장 먼저 새 크기로 옮긴다. 아래에서 크기를 또 바꾸면 그때 한 번 더 옮긴다.
  refitPointers?.();
  // 가로와 세로가 바뀌었으면 기준 크기부터 바꾼다.
  if (fitCanvas(game)) return;
  const { displaySize, parentSize } = game.scale;
  if (Math.abs(displaySize.width - parentSize.width) > 1 || Math.abs(displaySize.height - parentSize.height) > 1) game.scale.refresh();
});

game.events.once(Phaser.Core.Events.READY, () => (refitPointers = pointerRefit(game.scale, () => game.input.pointers)));

// 개발 서버이거나 주소에 ?debug가 있을 때만 콘솔/자동 테스트에서 게임에 접근할 수 있다.
if (import.meta.env.DEV || new URLSearchParams(location.search).has('debug')) {
  Object.assign(window, { __game: game, __audio: audio });
}
