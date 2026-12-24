import type Phaser from 'phaser';

/** UI와 시야의 기준 크기. 실제 캔버스는 여기에 RENDER_SCALE을 곱한 크기다 */
export const BASE_WIDTH = 1280;
export const BASE_HEIGHT = 720;

/** 고해상도 화면에서만 캔버스를 키워 선명하게 그린다. 저사양 기기는 1배를 유지한다. */
export const RENDER_SCALE = ((): number => {
  const memory = (navigator as { deviceMemory?: number }).deviceMemory ?? 8;
  if (memory <= 3) return 1;
  const pixels = Math.min(window.innerWidth, window.innerHeight) * window.devicePixelRatio;
  return Math.min(1.5, Math.max(1, Math.round((pixels / BASE_HEIGHT) * 20) / 20));
})();

/** 기준 단위로 본 화면 크기 */
export const viewSize = (scene: Phaser.Scene): { width: number; height: number } => ({
  width: scene.scale.width / RENDER_SCALE,
  height: scene.scale.height / RENDER_SCALE,
});
