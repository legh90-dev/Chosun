import { BGM, DUCK, MAX_VOICES, MAX_VOICES_LOW, SOUNDS, SOUND_IDS, groupOf, type BgmId, type SoundGroup, type SoundId } from '../data/sounds';
import { onSoundSettings, settings } from './settings';
import { Voices } from './voices';

const SFX = import.meta.glob<string>('../assets/audio/sfx/*.mp3', { query: '?url', import: 'default', eager: true });
const TRACKS = import.meta.glob<string>('../assets/audio/bgm/*.mp3', { query: '?url', import: 'default', eager: true });

/** 설정의 0~100을 실제 음량으로. 귀에는 이렇게 해야 고르게 커진다 */
export const volumeOf = (percent: number): number => (Math.max(0, Math.min(100, percent)) / 100) ** 1.6;

/** 전체 출력의 제한. 이보다 작은 소리는 건드리지 않고, 넘는 만큼은 눌러 어떤 경우에도 1을 넘지 않게 한다 */
export const LIMIT = { threshold: -3, ratio: 20, ceiling: 0.98 };
/** 장치 규격에 따라 압축기는 소리를 저절로 키운다(knee가 0일 때의 값). 그만큼 되돌려 작은 소리의 크기를 지킨다 */
const UNDO = 10 ** ((0.6 * (LIMIT.threshold - LIMIT.threshold / LIMIT.ratio)) / 20);

/** 압축기가 미처 누르지 못한 순간의 봉우리까지 둥글게 깎는 곡선 */
export function ceilingCurve(points = 2049, from = 0.8): Float32Array<ArrayBuffer> {
  const curve = new Float32Array(points);
  const room = LIMIT.ceiling - from;
  for (let i = 0; i < points; i++) {
    const x = (i / (points - 1)) * 2 - 1;
    const a = Math.abs(x);
    curve[i] = Math.sign(x) * (a <= from ? a : from + room * Math.tanh((a - from) / room));
  }
  return curve;
}

/** 입구와 출구가 있는 음량 제한기. 시험에서도 같은 것을 쓴다 */
export function createLimiter(ctx: BaseAudioContext): { input: AudioNode; output: AudioNode } {
  const press = new DynamicsCompressorNode(ctx, { threshold: LIMIT.threshold, knee: 0, ratio: LIMIT.ratio, attack: 0.002, release: 0.12 });
  const undo = new GainNode(ctx, { gain: UNDO });
  const cut = new WaveShaperNode(ctx, { curve: ceilingCurve() });
  press.connect(undo).connect(cut);
  return { input: press, output: cut };
}

interface Rig {
  ctx: AudioContext;
  /** 효과음과 자연의 소리. 효과음 음량이 정한다 */
  sfx: GainNode;
  /** 가장 큰 소리가 나는 동안 줄어드는 효과음 */
  soft: GainNode;
  bgm: GainNode;
  bgmDuck: GainNode;
  /** 모든 소리가 모이는 마지막 제한기 */
  limiter: ReturnType<typeof createLimiter>;
}

/** 소리의 시작이나 끝이 튀지 않게 하는 시간(초) */
const EDGE = 0.006;
const FADE = 0.03;
/** 배경음악을 바꿀 때 겹치는 시간(초) */
const CROSS = 1.5;
/** 음의 높낮이를 이만큼 안에서 흔들어 같은 파일도 조금씩 다르게 들리게 한다 */
const WOBBLE = 0.03;

export interface PlayOptions { gain?: number; /** 파일 앞에서 건너뛸 시간(초). 적지 않으면 소리마다 정한 값 */ skip?: number }

/**
 * 모든 소리가 지나는 곳. 효과음과 배경음악의 음량을 따로 두고, 마지막에 전체 음량을 제한한다.
 * 소리를 낼 수 없거나 파일을 받지 못한 환경에서는 조용히 넘어간다. 게임의 진행에는 아무것도 돌려주지 않는다.
 */
export class AudioManager {
  private rig: Rig | null = null;
  private readonly voices = new Voices();
  private readonly buffers = new Map<string, AudioBuffer | Promise<AudioBuffer | null> | null>();
  private readonly wanted = new Set<SoundGroup>(['ui']);
  private queue: Promise<unknown> = Promise.resolve();
  private track: { id: BgmId; source: AudioBufferSourceNode; gain: GainNode } | null = null;
  private wantedTrack: BgmId | null = null;
  private hidden = false;
  /** 지금까지 실제로 낸 횟수. 시험에서 본다 */
  readonly played = new Map<SoundId, number>();

  /** 화면을 처음 누를 때 소리를 켜고, 화면을 보지 않는 동안에는 멈춘다. 게임이 시작될 때 한 번 부른다. */
  install(): void {
    // 브라우저와 안드로이드 WebView는 화면을 누른 뒤에만 소리를 허용한다.
    for (const type of ['pointerdown', 'pointerup', 'touchend', 'keydown']) window.addEventListener(type, () => this.unlock(), { capture: true, passive: true });
    document.addEventListener('visibilitychange', () => this.pause(document.hidden));
    // 앱의 화면(WebView)은 가려질 때 이쪽만 알리기도 한다.
    window.addEventListener('pagehide', () => this.pause(true));
    window.addEventListener('pageshow', () => this.pause(document.hidden));
    window.addEventListener('click', (e) => {
      if (e.target instanceof Element && e.target.closest('button:not([disabled])')) this.play('ui-click');
    }, { capture: true });
    onSoundSettings(() => this.applyVolumes());
  }

  /** 효과음이 섞이는 자리. 자연의 소리(ambience)도 여기로 낸다 */
  get bus(): { ctx: AudioContext; out: AudioNode } | null {
    return this.rig?.ctx.state === 'running' ? { ctx: this.rig.ctx, out: this.rig.sfx } : null;
  }

  get context(): AudioContext | null {
    return this.rig?.ctx ?? null;
  }

  unlock(): void {
    if (this.rig) {
      // 전화가 오거나 다른 앱이 소리를 가져가면 'interrupted'가 되기도 한다.
      if (this.rig.ctx.state !== 'running' && !this.hidden) void this.rig.ctx.resume().catch(() => undefined);
      return;
    }
    try {
      const ctx = new AudioContext({ latencyHint: 'interactive' });
      const limiter = createLimiter(ctx);
      const [sfx, soft, bgm, bgmDuck] = [0, 1, 0, 1].map((gain) => new GainNode(ctx, { gain }));
      soft.connect(sfx).connect(limiter.input);
      bgmDuck.connect(bgm).connect(limiter.input);
      limiter.output.connect(ctx.destination);
      this.rig = { ctx, sfx, soft, bgm, bgmDuck, limiter };
      this.applyVolumes(true);
      if (ctx.state !== 'running') void ctx.resume().catch(() => undefined);
      for (const group of this.wanted) this.load(group);
      if (this.wantedTrack) void this.startTrack(this.wantedTrack);
    } catch {
      // 소리를 낼 수 없는 환경에서는 조용히 진행한다.
    }
  }

  private pause(hidden: boolean): void {
    this.hidden = hidden;
    const ctx = this.rig?.ctx;
    if (!ctx) return;
    void (hidden ? ctx.suspend() : ctx.resume()).catch(() => undefined);
  }

  private applyVolumes(now = false): void {
    if (!this.rig) return;
    const { ctx, sfx, bgm } = this.rig;
    for (const [node, percent] of [[sfx, settings.sfx], [bgm, settings.bgm]] as const) {
      const value = settings.mute ? 0 : volumeOf(percent);
      if (now) node.gain.value = value;
      else node.gain.setTargetAtTime(value, ctx.currentTime, 0.03);
    }
  }

  /** 그 무리의 효과음을 미리 받아 둔다. 아직 소리가 켜지지 않았으면 켜질 때 받는다. */
  preload(...groups: SoundGroup[]): void {
    for (const group of groups) {
      if (this.wanted.has(group)) continue;
      this.wanted.add(group);
      if (this.rig) this.load(group);
    }
  }

  private load(group: SoundGroup): void {
    // 한 번에 하나씩 풀어 게임이 버벅이지 않게 한다.
    for (const id of SOUND_IDS) if (groupOf(id) === group) for (let n = 1; n <= SOUNDS[id].variants; n++) this.queue = this.queue.then(() => this.fetch(SFX[`../assets/audio/sfx/${id}_${n}.mp3`]));
  }

  private fetch(url: string): Promise<AudioBuffer | null> {
    const kept = this.buffers.get(url);
    if (kept !== undefined) return Promise.resolve(kept);
    const got = (async () => {
      try {
        const res = await fetch(url);
        if (!res.ok) throw new Error(`${res.status}`);
        return await this.rig!.ctx.decodeAudioData(await res.arrayBuffer());
      } catch {
        return null;
      }
    })().then((buffer) => {
      // 받지 못한 것은 다음에 다시 받아 본다.
      if (buffer) this.buffers.set(url, buffer);
      else this.buffers.delete(url);
      return buffer;
    });
    this.buffers.set(url, got);
    return got;
  }

  /** 이름이 적힌 파일을 풀어 돌려준다. 시험에서 파일마다 확인할 때 쓴다 */
  sample(id: SoundId, variant: number): Promise<AudioBuffer | null> {
    return this.fetch(SFX[`../assets/audio/sfx/${id}_${variant}.mp3`]);
  }

  play(id: SoundId, { gain = 1, skip = SOUNDS[id].skip }: PlayOptions = {}): boolean {
    const { rig } = this;
    if (!rig || rig.ctx.state !== 'running' || settings.mute || settings.sfx === 0) return false;
    const { ctx, sfx, soft } = rig;
    const now = ctx.currentTime;
    // 아직 받지 못한 소리는 차례를 쓰지 않고 넘어간다. 받지 못했던 것이면 다시 받아 둔다.
    if (!(this.buffers.get(SFX[`../assets/audio/sfx/${id}_1.mp3`]) instanceof AudioBuffer)) {
      void this.sample(id, 1);
      return false;
    }
    const turn = this.voices.admit(id, now, settings.lowSpec ? MAX_VOICES_LOW : MAX_VOICES);
    const buffer = turn && this.buffers.get(SFX[`../assets/audio/sfx/${id}_${turn.variant}.mp3`]);
    if (!turn) return false;
    if (!(buffer instanceof AudioBuffer)) {
      void this.sample(id, turn.variant);
      return false;
    }
    const { rank, variants } = SOUNDS[id];
    const rate = variants > 1 ? 1 + (Math.random() * 2 - 1) * WOBBLE : 1;
    const source = new AudioBufferSourceNode(ctx, { buffer, playbackRate: rate });
    const level = new GainNode(ctx, { gain: 0 });
    level.gain.setValueAtTime(skip > 0 ? 0 : turn.gain * gain, now);
    if (skip > 0) level.gain.linearRampToValueAtTime(turn.gain * gain, now + EDGE);
    source.connect(level).connect(rank === 3 ? sfx : soft);
    source.start(now, skip);
    source.onended = () => level.disconnect();
    this.voices.add({
      id, from: now, until: now + (buffer.duration - skip) / rate,
      stop: () => {
        level.gain.cancelScheduledValues(ctx.currentTime);
        level.gain.setTargetAtTime(0, ctx.currentTime, FADE / 3);
        source.stop(ctx.currentTime + FADE);
      },
    });
    if (rank === 3) this.duck(now);
    this.played.set(id, (this.played.get(id) ?? 0) + 1);
    return true;
  }

  stop(id: SoundId): void {
    this.voices.stop(id);
  }

  /** 가장 큰 소리가 잡음에 묻히지 않게 잠시 다른 소리를 줄인다. */
  private duck(now: number): void {
    const { soft, bgmDuck } = this.rig!;
    for (const [node, to] of [[soft, DUCK.sfx], [bgmDuck, DUCK.bgm]] as const) {
      node.gain.cancelScheduledValues(now);
      node.gain.setTargetAtTime(to, now, 0.03);
      node.gain.setTargetAtTime(1, now + DUCK.sec, 0.35);
    }
  }

  /** 배경음악을 바꾼다. null이면 멈춘다 */
  setBgm(id: BgmId | null): void {
    this.wantedTrack = id;
    if (!this.rig || this.track?.id === id) return;
    this.endTrack();
    if (id) void this.startTrack(id);
  }

  private endTrack(): void {
    const { track, rig } = this;
    if (!track || !rig) return;
    track.gain.gain.setTargetAtTime(0, rig.ctx.currentTime, CROSS / 4);
    track.source.stop(rig.ctx.currentTime + CROSS);
    this.track = null;
  }

  private async startTrack(id: BgmId): Promise<void> {
    const buffer = await this.fetch(TRACKS[`../assets/audio/bgm/${id}.mp3`]);
    const { rig } = this;
    // 받는 사이에 다른 곳으로 떠났으면 틀지 않는다.
    if (!buffer || !rig || this.wantedTrack !== id || this.track) return;
    const { ctx, bgmDuck } = rig;
    // MP3로 바꾸며 앞뒤에 붙은 빈 부분을 되풀이하지 않는다.
    const { length } = BGM[id];
    const lead = Math.min(MP3_LEAD, Math.max(0, buffer.duration - length));
    const source = new AudioBufferSourceNode(ctx, { buffer, loop: true, loopStart: lead, loopEnd: Math.min(buffer.duration, lead + length) });
    const gain = new GainNode(ctx, { gain: 0 });
    gain.gain.setTargetAtTime(1, ctx.currentTime, CROSS / 3);
    source.connect(gain).connect(bgmDuck);
    source.start(ctx.currentTime, lead);
    source.onended = () => gain.disconnect();
    this.track = { id, source, gain };
  }

  /** 시험과 문제 찾기에 쓰는 지금의 모습 */
  get state(): { context: string; loaded: number; voices: number; bgm: BgmId | null } {
    return { context: this.rig?.ctx.state ?? 'none', loaded: [...this.buffers.values()].filter((b) => b instanceof AudioBuffer).length, voices: this.voices.count, bgm: this.track?.id ?? null };
  }
}
/** 인코더와 디코더가 앞에 붙이는 길이(1105 표본, 44.1 kHz) */
const MP3_LEAD = 1105 / 44100;

export const audio = new AudioManager();
export const play = (id: SoundId, options?: PlayOptions): boolean => audio.play(id, options);
