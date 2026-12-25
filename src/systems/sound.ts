import { settings } from './settings';

/** 효과음. 파일 없이 그때그때 소리를 만들어 낸다 */
export type SoundId = 'bossSpawn' | 'bossDeath' | 'explosion' | 'fang' | 'slam' | 'loot' | 'greatLoot' | 'travel';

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
