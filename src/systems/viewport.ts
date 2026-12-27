import type Phaser from 'phaser';
import { planScreen, type ScreenPlan } from './screenPlan';

/** 기준 화면의 짧은 쪽. 화질 배율은 이 크기에 대한 비율이다 */
const BASE_SHORT = 720;

export type Quality = 'auto' | 'high' | 'medium' | 'low';
export const QUALITIES: readonly Quality[] = ['auto', 'high', 'medium', 'low'];
/** 화질별 캔버스 배율의 상한 */
const MAX_SCALE = { high: 1.5, medium: 1.15, low: 0.85 };
/** 자동 화질에서 프레임이 모자랄 때 차례로 낮추는 배율 */
const AUTO_STEPS = [1.25, 1, 0.85];

const touchDevice = navigator.maxTouchPoints > 0;
/** 화면의 실제 화소 수에 맞는 배율. 이보다 크게 그려도 더 선명해지지 않는다 */
const nativeScale = (): number => (Math.min(window.innerWidth, window.innerHeight) * window.devicePixelRatio) / BASE_SHORT;
const fit = (max: number): number => Math.max(0.7, Math.min(max, Math.round(nativeScale() * 20) / 20));

export const viewport = {
  quality: 'auto' as Quality,
  /** 기준 크기 대비 캔버스 배율 */
  scale: fit(touchDevice ? AUTO_STEPS[0] : MAX_SCALE.high),
};

/** 지금 화면에 맞는 배치. 노치와 둥근 모서리를 뺀 게임 영역을 기준으로 한다 */
export function screenPlan(scene?: { scale: Phaser.Scale.ScaleManager }): ScreenPlan {
  const area = scene?.scale.parentSize;
  return planScreen(area?.width || window.innerWidth, area?.height || window.innerHeight, touchDevice);
}
/** UI 화면의 카메라 확대율 */
export function uiZoom(scene: Phaser.Scene): number {
  const { ui, unit } = screenPlan(scene);
  return (viewport.scale * ui) / unit;
}
/** 게임 세계를 비추는 카메라의 확대율. UI와 따로 정한다 */
export function fieldZoom(scene: Phaser.Scene): number {
  const { field, unit } = screenPlan(scene);
  return (viewport.scale * field) / unit;
}
/** UI 단위로 본 화면 크기 */
export const viewSize = (scene: Phaser.Scene): { width: number; height: number } => ({
  width: scene.scale.width / uiZoom(scene),
  height: scene.scale.height / uiZoom(scene),
});

/** 처음 만들 캔버스의 크기 */
export function canvasSize(plan = screenPlan()): { width: number; height: number } {
  return { width: plan.base.width * viewport.scale, height: plan.base.height * viewport.scale };
}

/** 가로와 세로가 바뀌거나 화질이 바뀌면 캔버스의 기준 크기를 다시 정한다. 바꿨으면 true */
export function fitCanvas(game: Phaser.Game): boolean {
  // EXPAND 방식은 설정값을 기준으로 캔버스 크기를 다시 계산한다.
  const config = game.config as { width: number | string; height: number | string };
  const { width, height } = canvasSize(screenPlan(game));
  if (config.width === width && config.height === height) return false;
  Object.assign(config, { width, height });
  game.scale.refresh();
  return true;
}

/** 캔버스 해상도를 바꾼다. 보이는 범위와 UI 크기는 그대로다. */
function applyScale(game: Phaser.Game, scale: number): void {
  if (Math.abs(scale - viewport.scale) < 0.01) return;
  viewport.scale = scale;
  // 카메라의 확대율은 크기가 바뀔 때 각 장면이 스스로 맞춘다.
  fitCanvas(game);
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
