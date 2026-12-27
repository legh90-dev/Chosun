import { PREVIEW } from '../data/features';
import Phaser from 'phaser';
import type { GameScene } from '../scenes/GameScene';
import { loadTimes, serverTimeText, textureMegabytes } from '../systems/perf';
import { viewport } from '../systems/viewport';
import type { World } from '../systems/World';

/** 빌드한 커밋. vite.config.ts가 넣는다 */
declare const __COMMIT__: string;
const INTERVAL = 1000;
const { Events } = Phaser.Core;

/**
 * 개발자용 성능 모니터. 설정이나 ` 키로 켠다. 게임 화면에 부담을 주지 않도록 HTML로 표시한다.
 * 재지 못하는 값은 숫자 대신 "확인 불가"로 적는다.
 */
export class PerfMonitor {
  private box: HTMLDivElement | null = null;
  private last = 0;
  private stepAt = 0;
  private stepEnd = 0;
  /** 이번 1초 동안의 합계 */
  private sum = { time: 0, frames: 0, update: 0, render: 0, longest: 0, draws: 0 };
  /** 켠 뒤 전체 */
  private total = { time: 0, frames: 0, min: Infinity };
  private restoreGl: (() => void) | null = null;

  constructor(
    private readonly game: Phaser.Game,
    private readonly world: World,
  ) {}

  get shown(): boolean {
    return this.box !== null;
  }

  toggle(): void {
    const { events } = this.game;
    if (this.box) {
      this.box.remove();
      this.box = null;
      events.off(Events.PRE_STEP, this.onStep, this);
      events.off(Events.POST_STEP, this.onStepEnd, this);
      events.off(Events.POST_RENDER, this.onRenderEnd, this);
      this.restoreGl?.();
      return;
    }
    this.box = document.createElement('div');
    this.box.id = 'perf';
    this.box.style.cssText =
      'position:fixed;left:8px;top:20%;z-index:5;padding:8px 10px;pointer-events:none;white-space:pre;border-radius:4px;' +
      'background:rgba(8,10,14,.82);color:#d9f7e4;font:12px/1.45 ui-monospace,Menlo,Consolas,monospace';
    this.box.textContent = '측정 중...';
    document.getElementById('game')!.append(this.box);
    this.last = 0;
    this.total = { time: 0, frames: 0, min: Infinity };
    this.resetSum();
    events.on(Events.PRE_STEP, this.onStep, this);
    events.on(Events.POST_STEP, this.onStepEnd, this);
    events.on(Events.POST_RENDER, this.onRenderEnd, this);
    this.countDraws();
  }

  private countDraws(): void {
    const { gl } = this.game.renderer as Phaser.Renderer.WebGL.WebGLRenderer;
    if (!gl) return;
    for (const name of ['drawArrays', 'drawElements'] as const) {
      const draw = gl[name] as (...args: number[]) => void;
      (gl as unknown as Record<string, unknown>)[name] = (...args: number[]) => {
        this.sum.draws++;
        draw.apply(gl, args);
      };
    }
    this.restoreGl = () => {
      delete (gl as Partial<WebGLRenderingContext>).drawArrays;
      delete (gl as Partial<WebGLRenderingContext>).drawElements;
    };
  }

  private resetSum(): void {
    this.sum = { time: 0, frames: 0, update: 0, render: 0, longest: 0, draws: 0 };
  }

  private onStep(): void {
    const now = performance.now();
    const frame = now - this.last;
    // 처음 한 번과, 화면을 가렸다 돌아온 공백은 세지 않는다.
    if (this.last && frame < 1000) {
      this.sum.time += frame;
      this.sum.frames++;
      this.sum.longest = Math.max(this.sum.longest, frame);
    }
    this.last = now;
    this.stepAt = now;
  }

  private onStepEnd(): void {
    this.stepEnd = performance.now();
    this.sum.update += this.stepEnd - this.stepAt;
  }

  private onRenderEnd(): void {
    this.sum.render += performance.now() - this.stepEnd;
    if (this.sum.time >= INTERVAL) this.report();
  }

  private report(): void {
    const { time, frames, update, render, longest, draws } = this.sum;
    this.resetSum();
    const { total, world, game } = this;
    const fps = (frames * 1000) / time;
    total.time += time;
    total.frames += frames;
    total.min = Math.min(total.min, fps);
    const ms = (v: number | null) => (v === null ? '확인 불가' : `${v.toFixed(0)}ms`);
    const webgl = game.renderer.type === Phaser.WEBGL;
    this.box!.textContent = [
      `FPS        ${fps.toFixed(0)}  (평균 ${((total.frames * 1000) / total.time).toFixed(0)}, 최저 ${total.min.toFixed(0)})`,
      `프레임     ${(time / frames).toFixed(1)}ms  (최장 ${longest.toFixed(0)}ms)`,
      `업데이트   ${(update / frames).toFixed(2)}ms`,
      `렌더(CPU)  ${(render / frames).toFixed(2)}ms`,
      '렌더(GPU)  확인 불가',
      `그리기     ${webgl ? `${(draws / frames).toFixed(0)}회` : '확인 불가'}`,
      `몬스터     ${world.monsters.filter((m) => m.alive).length}`,
      `화살       ${world.playerShots.length + world.monsterShots.length}`,
      `이펙트     ${(game.scene.getScene('Game') as GameScene).activeEffects}`,
      `텍스처     약 ${textureMegabytes(game).toFixed(0)}MB`,
      `로딩       ${ms(loadTimes.ready)}  (그림 ${ms(loadTimes.assets)})`,
      `사냥터     ${ms(loadTimes.zone)}`,
      `화면       ${game.scale.width}x${game.scale.height}  배율 ${viewport.scale.toFixed(2)}`,
      `렌더러     ${webgl ? 'WebGL' : 'Canvas'}`,
      `GPU        ${this.gpuName()}`,
      ...(import.meta.env.VITE_ONLINE_URL ? [`서버 응답  ${serverTimeText()}`, `버전       ${__COMMIT__}`] : PREVIEW ? [`버전       ${__COMMIT__} (시험판)`] : []),
    ].join('\n');
  }

  private gpuName(): string {
    const { gl } = this.game.renderer as Phaser.Renderer.WebGL.WebGLRenderer;
    const info = gl?.getExtension('WEBGL_debug_renderer_info');
    return info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)).slice(0, 48) : '확인 불가';
  }
}
