import type Phaser from 'phaser';

/** UI와 시야의 기준 크기. 실제 캔버스는 여기에 viewport.scale을 곱한 크기다 */
export const BASE_WIDTH = 1280;
export const BASE_HEIGHT = 720;

export type Quality = 'auto' | 'high' | 'medium' | 'low';
export const QUALITIES: readonly Quality[] = ['auto', 'high', 'medium', 'low'];
/** 화질별 캔버스 배율의 상한 */
const MAX_SCALE = { high: 1.5, medium: 1.15, low: 0.85 };
/** 자동 화질에서 프레임이 모자랄 때 차례로 낮추는 배율 */
const AUTO_STEPS = [1.25, 1, 0.85];

const touchDevice = navigator.maxTouchPoints > 0;
/** 화면의 실제 화소 수에 맞는 배율. 이보다 크게 그려도 더 선명해지지 않는다 */
const nativeScale = (): number => (Math.min(window.innerWidth, window.innerHeight) * window.devicePixelRatio) / BASE_HEIGHT;
const fit = (max: number): number => Math.max(0.7, Math.min(max, Math.round(nativeScale() * 20) / 20));

export const viewport = {
  quality: 'auto' as Quality,
  /** 기준 크기 대비 캔버스 배율. 카메라 확대율과 같다 */
  scale: fit(touchDevice ? AUTO_STEPS[0] : MAX_SCALE.high),
};

/** 짧은 쪽이 이보다 작은 화면(CSS px)은 스마트폰으로 본다 */
const PHONE_SIDE = 480;
const MAX_UI_SCALE = 1.2;

/** 작은 화면에서는 단추와 글자를 키운다. 기준 폭 1280이 모자라지 않을 만큼만 키워 서로 겹치지 않게 한다 */
function uiScale(scene: Phaser.Scene): number {
  const side = Math.min(window.innerWidth, window.innerHeight);
  return side < PHONE_SIDE ? Math.min(MAX_UI_SCALE, Math.max(1, scene.scale.width / viewport.scale / BASE_WIDTH)) : 1;
}
/** UI 화면의 카메라 확대율 */
export const uiZoom = (scene: Phaser.Scene): number => viewport.scale * uiScale(scene);
/** UI 단위로 본 화면 크기 */
export const viewSize = (scene: Phaser.Scene): { width: number; height: number } => ({
  width: scene.scale.width / uiZoom(scene),
  height: scene.scale.height / uiZoom(scene),
});

/** 캔버스 해상도를 바꾼다. 보이는 범위와 UI 크기는 그대로다. */
function applyScale(game: Phaser.Game, scale: number): void {
  if (Math.abs(scale - viewport.scale) < 0.01) return;
  viewport.scale = scale;
  // EXPAND 방식은 설정값을 기준으로 캔버스 크기를 다시 계산한다.
  const config = game.config as { width: number | string; height: number | string };
  config.width = BASE_WIDTH * scale;
  config.height = BASE_HEIGHT * scale;
  // UI의 확대율은 크기가 바뀔 때 UIScene이 스스로 맞춘다.
  game.scene.getScene('Game')?.cameras.main?.setZoom(scale);
  game.scale.refresh();
}

/** 자동 화질: 시작 직후부터 프레임을 재서, 모자라고 효과가 있을 때만 해상도를 낮춘다. */
class AutoQuality {
  private time = 0;
  private frames = 0;
  private warmUp = 1000;
  private before: { fps: number; scale: number } | null = null;
  private done = false;

  reset(): void {
    this.time = 0;
    this.frames = 0;
    this.warmUp = 1000;
    this.before = null;
    this.done = false;
  }

  update(game: Phaser.Game, frameMs: number): void {
    // 화면을 가렸다 돌아온 긴 공백은 세지 않는다.
    if (this.done || viewport.quality !== 'auto' || frameMs > 500) return;
    if (this.warmUp > 0) {
      this.warmUp -= frameMs;
      return;
    }
    this.time += frameMs;
    this.frames++;
    if (this.time < 2000) return;
    const fps = (this.frames * 1000) / this.time;
    this.time = 0;
    this.frames = 0;
    if (this.before && fps < this.before.fps * 1.08) {
      // 해상도가 원인이 아니면 화질만 나빠지므로 되돌린다.
      applyScale(game, this.before.scale);
      this.done = true;
      return;
    }
    this.before = null;
    if (fps >= 50) return;
    const next = AUTO_STEPS.find((s) => s < viewport.scale - 0.01);
    if (!next) {
      this.done = true;
      return;
    }
    this.before = { fps, scale: viewport.scale };
    this.warmUp = 500;
    applyScale(game, next);
  }
}
export const autoQuality = new AutoQuality();

export function setQuality(game: Phaser.Game, quality: Quality): void {
  viewport.quality = quality;
  autoQuality.reset();
  applyScale(game, fit(quality === 'auto' ? AUTO_STEPS[0] : MAX_SCALE[quality]));
}
