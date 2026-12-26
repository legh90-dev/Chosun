import type { ZoneDef } from '../data/zones';
import { settings } from './settings';

/** 효과음. 파일 없이 그때그때 소리를 만들어 낸다 */
export type SoundId = 'bossSpawn' | 'bossDeath' | 'explosion' | 'fang' | 'slam' | 'loot' | 'greatLoot' | 'travel' | 'bossSummon' | 'roar' | 'blink' | 'swing' | 'orbCharge' | 'orbShot' | 'orbHit' | 'heavySwing' | 'drink';

let audio: { ctx: AudioContext; out: GainNode; noise: AudioBuffer } | null = null;
const lastPlayed = new Map<SoundId, number>();
/** 같은 소리가 이 간격 안에 겹치면 한 번만 낸다(초) */
const MIN_GAP = 0.08;

/** 브라우저는 화면을 누른 뒤에만 소리를 허용한다. */
export function unlockSound(): void {
  if (audio) {
    if (audio.ctx.state === 'suspended') void audio.ctx.resume();
    return;
  }
  try {
    const ctx = new AudioContext();
    const out = ctx.createGain();
    out.gain.value = 0.5;
    out.connect(ctx.destination);
    const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    audio = { ctx, out, noise };
  } catch {
    // 소리를 낼 수 없는 환경에서는 조용히 진행한다.
  }
}

interface Shape { at?: number; attack?: number; hold?: number; volume: number }

/** 작게 시작해 커졌다가 사라지는 음량 */
function envelope(node: AudioNode, { at = 0, attack = 0.01, hold = 0.3, volume }: Shape): number {
  const { ctx, out } = audio!;
  const start = ctx.currentTime + at;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(volume, start + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + attack + hold);
  node.connect(gain).connect(out);
  return start;
}

function tone(type: OscillatorType, from: number, to: number, shape: Shape): void {
  const { ctx } = audio!;
  const osc = ctx.createOscillator();
  osc.type = type;
  const start = envelope(osc, shape);
  const end = start + (shape.attack ?? 0.01) + (shape.hold ?? 0.3);
  osc.frequency.setValueAtTime(from, start);
  osc.frequency.exponentialRampToValueAtTime(to, end);
  osc.start(start);
  osc.stop(end);
}

function noise(from: number, to: number, shape: Shape): void {
  const { ctx, noise: buffer } = audio!;
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  source.connect(filter);
  const start = envelope(filter, shape);
  const end = start + (shape.attack ?? 0.01) + (shape.hold ?? 0.3);
  filter.frequency.setValueAtTime(from, start);
  filter.frequency.exponentialRampToValueAtTime(to, end);
  source.start(start);
  source.stop(end);
}

const chime = (notes: readonly number[], gap: number, volume: number): void =>
  notes.forEach((f, i) => {
    tone('triangle', f, f, { at: i * gap, hold: 0.55, volume });
    tone('sine', f * 2, f * 2, { at: i * gap, hold: 0.3, volume: volume * 0.35 });
  });

const SOUNDS: Record<SoundId, () => void> = {
  // 큰북 두 번과 낮게 깔리는 울음
  bossSpawn: () => {
    for (const at of [0, 0.42]) {
      tone('sine', 120, 42, { at, hold: 0.5, volume: 0.9 });
      noise(900, 120, { at, hold: 0.18, volume: 0.35 });
    }
    tone('sawtooth', 74, 52, { at: 0.75, attack: 0.25, hold: 1.1, volume: 0.22 });
    tone('sawtooth', 111, 78, { at: 0.75, attack: 0.25, hold: 1.1, volume: 0.12 });
  },
  // 징이 울린 뒤 큰북이 몰아치고 낮은 울음이 솟는다
  bossSummon: () => {
    for (const f of [196, 293, 415]) tone('triangle', f, f * 0.97, { hold: 2.2, volume: 0.24 });
    [0.3, 0.6, 0.8, 0.95, 1.05].forEach((at) => {
      tone('sine', 130, 40, { at, hold: 0.4, volume: 0.85 });
      noise(1000, 120, { at, hold: 0.14, volume: 0.3 });
    });
    tone('sawtooth', 60, 118, { at: 1.1, attack: 0.5, hold: 1.2, volume: 0.24 });
    tone('sawtooth', 91, 177, { at: 1.1, attack: 0.5, hold: 1.2, volume: 0.13 });
  },
  roar: () => {
    tone('sawtooth', 150, 58, { attack: 0.08, hold: 0.75, volume: 0.32 });
    tone('sawtooth', 97, 44, { attack: 0.08, hold: 0.85, volume: 0.26 });
    noise(1500, 200, { attack: 0.06, hold: 0.7, volume: 0.3 });
  },
  blink: () => {
    tone('sine', 900, 180, { hold: 0.18, volume: 0.12 });
    noise(4200, 700, { hold: 0.16, volume: 0.12 });
  },
  bossDeath: () => {
    tone('sine', 150, 34, { hold: 1, volume: 0.9 });
    noise(2200, 90, { hold: 0.9, volume: 0.4 });
    chime([392, 523, 659, 784], 0.11, 0.2);
  },
  explosion: () => {
    noise(3200, 140, { hold: 0.42, volume: 0.42 });
    tone('sine', 170, 48, { hold: 0.3, volume: 0.45 });
  },
  fang: () => {
    noise(5200, 900, { hold: 0.12, volume: 0.24 });
    tone('sawtooth', 420, 130, { hold: 0.12, volume: 0.12 });
  },
  slam: () => {
    tone('sine', 110, 36, { hold: 0.4, volume: 0.7 });
    noise(1200, 100, { hold: 0.3, volume: 0.32 });
  },
  // 칼이 바람을 가르는 소리
  orbCharge: () => {
    tone('sine', 180, 620, { attack: 0.2, hold: 0.26, volume: 0.12 });
    noise(500, 2600, { attack: 0.3, hold: 0.14, volume: 0.07 });
  },
  orbShot: () => {
    noise(3800, 420, { attack: 0.01, hold: 0.24, volume: 0.17 });
    tone('triangle', 760, 210, { hold: 0.26, volume: 0.1 });
  },
  orbHit: () => {
    tone('sine', 240, 62, { hold: 0.26, volume: 0.36 });
    noise(2600, 260, { hold: 0.16, volume: 0.16 });
  },
  swing: () => noise(3600, 900, { attack: 0.02, hold: 0.09, volume: 0.09 }),
  heavySwing: () => {
    noise(4600, 500, { attack: 0.03, hold: 0.17, volume: 0.16 });
    tone('triangle', 1400, 700, { hold: 0.14, volume: 0.03 });
  },
  drink: () => {
    for (const at of [0, 0.09]) tone('sine', 420, 760, { at, hold: 0.06, volume: 0.09 });
  },
  loot: () => chime([659, 880], 0.09, 0.16),
  greatLoot: () => chime([523, 659, 784, 1047, 1319], 0.1, 0.2),
  travel: () => {
    noise(500, 2400, { attack: 0.35, hold: 0.5, volume: 0.1 });
    chime([440, 587], 0.16, 0.12);
  },
};

export function play(id: SoundId): void {
  if (!settings.sound || !audio || audio.ctx.state !== 'running') return;
  const now = audio.ctx.currentTime;
  if (now - (lastPlayed.get(id) ?? -1) < MIN_GAP) return;
  lastPlayed.set(id, now);
  SOUNDS[id]();
}

type AmbienceId = ZoneDef['look']['sound'];
interface Ambience {
  /** 바람이나 파도: 높낮이(Hz), 크기, 밀려왔다 가는 주기(초) */
  bed: { cutoff: number; volume: number; period: number };
  /** 가끔 들리는 소리와 평균 간격(초) */
  call: () => void;
  every: number;
}
const between = (a: number, b: number): number => a + Math.random() * (b - a);

const AMBIENCE: Record<AmbienceId, Ambience> = {
  // 새소리
  birds: { bed: { cutoff: 420, volume: 0.03, period: 7 }, every: 4, call: () => {
    const f = between(1900, 2900);
    for (let i = 0; i < 3; i++) tone('sine', f, f * between(1.1, 1.35), { at: i * 0.13, hold: 0.08, volume: 0.035 });
  } },
  // 트인 들판의 바람과 풀벌레
  plain: { bed: { cutoff: 620, volume: 0.05, period: 9 }, every: 5, call: () => {
    for (let i = 0; i < 6; i++) tone('triangle', 3900, 3800, { at: i * 0.07, hold: 0.03, volume: 0.02 });
  } },
  // 골바람과 물방울
  gorge: { bed: { cutoff: 900, volume: 0.045, period: 5 }, every: 4, call: () => tone('sine', between(700, 1100), 1500, { hold: 0.09, volume: 0.05 }) },
  // 부엉이와 먼 울음
  night: { bed: { cutoff: 320, volume: 0.05, period: 11 }, every: 8, call: () => {
    if (Math.random() < 0.5) for (const at of [0, 0.42, 0.62]) tone('sine', 370, 340, { at, attack: 0.05, hold: 0.22, volume: 0.06 });
    else tone('triangle', 310, 420, { attack: 0.5, hold: 1.2, volume: 0.035 });
  } },
  // 산채의 북소리와 장작 타는 소리
  camp: { bed: { cutoff: 380, volume: 0.035, period: 6 }, every: 5, call: () => {
    if (Math.random() < 0.4) for (const at of [0, 0.35, 0.52]) tone('sine', 95, 62, { at, hold: 0.25, volume: 0.09 });
    else for (let i = 0; i < 4; i++) noise(5200, 2400, { at: i * between(0.05, 0.16), hold: 0.03, volume: 0.05 });
  } },
  // 파도와 갈매기
  sea: { bed: { cutoff: 780, volume: 0.1, period: 6 }, every: 9, call: () => {
    for (let i = 0; i < 3; i++) tone('sawtooth', 1250, 880, { at: i * 0.28, attack: 0.04, hold: 0.18, volume: 0.014 });
  } },
  // 풍경 소리
  grave: { bed: { cutoff: 260, volume: 0.07, period: 12 }, every: 8, call: () => {
    const f = between(1100, 1500);
    for (const k of [1, 2.76]) tone('sine', f * k, f * k * 0.995, { hold: 1.6, volume: 0.03 / k });
  } },
  // 귓가의 속삭임
  whisper: { bed: { cutoff: 520, volume: 0.055, period: 8 }, every: 6, call: () => {
    for (let i = 0; i < 4; i++) noise(between(1800, 3200), 900, { at: i * 0.17, attack: 0.05, hold: 0.1, volume: 0.035 });
    tone('sine', between(260, 330), 240, { attack: 0.5, hold: 0.9, volume: 0.025 });
  } },
  // 땅 밑의 울림과 비명
  hell: { bed: { cutoff: 150, volume: 0.2, period: 7 }, every: 7, call: () => {
    if (Math.random() < 0.5) tone('sawtooth', 48, 39, { attack: 0.6, hold: 1.4, volume: 0.1 });
    else tone('triangle', between(620, 760), 320, { attack: 0.3, hold: 1.1, volume: 0.022 });
  } },
};

let ambienceId: AmbienceId | null = null;
let bed: { source: AudioBufferSourceNode; filter: BiquadFilterNode; gain: GainNode } | null = null;
let callIn = 3;
let ambienceTime = 0;

/** 사냥터의 배경음을 바꾼다. 실제 소리는 tickAmbience가 낸다. null이면 멈춘다 */
export function setAmbience(id: AmbienceId | null): void {
  ambienceId = id;
  callIn = 2;
  if (!id) bed?.gain.gain.setTargetAtTime(0, audio!.ctx.currentTime, 0.2);
}

/** 매 프레임 불러 바람의 세기를 바꾸고 가끔 소리를 낸다. */
export function tickAmbience(dt: number): void {
  if (!audio || !ambienceId || audio.ctx.state !== 'running') return;
  const { ctx, out, noise: buffer } = audio;
  if (!bed) {
    bed = { source: ctx.createBufferSource(), filter: ctx.createBiquadFilter(), gain: ctx.createGain() };
    bed.source.buffer = buffer;
    bed.source.loop = true;
    bed.filter.type = 'lowpass';
    bed.gain.gain.value = 0;
    bed.source.connect(bed.filter).connect(bed.gain).connect(out);
    bed.source.start();
  }
  const { bed: wind, call, every } = AMBIENCE[ambienceId];
  ambienceTime += dt;
  const swell = 0.6 + 0.4 * Math.sin((ambienceTime / wind.period) * Math.PI * 2);
  bed.filter.frequency.setTargetAtTime(wind.cutoff * (0.8 + swell * 0.3), ctx.currentTime, 0.5);
  bed.gain.gain.setTargetAtTime(settings.sound ? wind.volume * swell : 0, ctx.currentTime, 0.5);
  if (!settings.sound || (callIn -= dt) > 0) return;
  callIn = every * between(0.6, 1.5);
  call();
}

/** 화면을 보지 않는 동안에는 배경음도 멈춘다. */
export function pauseSound(paused: boolean): void {
  if (!audio) return;
  if (paused) void audio.ctx.suspend();
  else void audio.ctx.resume();
}
