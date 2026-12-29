import { SOUNDS, type SoundId } from '../data/sounds';

/** 소리 하나. stop은 자리를 내주어야 할 때 부른다 */
export interface Voice { id: SoundId; from: number; until: number; stop: () => void }

/**
 * 어떤 소리를 낼지 정한다. 같은 소리가 겹치거나 되풀이되어 귀가 피곤하지 않게 하고, 자리가 모자라면 덜 중요한 것부터 그친다.
 * 소리를 내는 장치를 모르므로 따로 시험할 수 있다.
 */
export class Voices {
  private live: Voice[] = [];
  private readonly last = new Map<SoundId, { at: number; variant: number }>();

  constructor(private readonly rand: () => number = Math.random) {}

  get count(): number {
    return this.live.length;
  }

  /** 내도 되면 몇 번째 변형(1부터)을 얼마나 크게 낼지, 아니면 null */
  admit(id: SoundId, now: number, max: number): { variant: number; gain: number } | null {
    this.live = this.live.filter((v) => v.until > now);
    const { gap, most, rank, variants, gain } = SOUNDS[id];
    const before = this.last.get(id);
    if (before && now - before.at < gap) return null;
    const same = this.live.filter((v) => v.id === id);
    if (same.length >= most) this.drop(same[0]);
    if (this.live.length >= max) {
      // 덜 중요한 것 가운데 가장 오래된 것이 자리를 내준다. 모두 더 중요하면 새 소리를 내지 않는다.
      const least = this.live.reduce((a, b) => (SOUNDS[b.id].rank < SOUNDS[a.id].rank ? b : a));
      if (SOUNDS[least.id].rank > rank) return null;
      this.drop(least);
    }
    // 바로 앞에 낸 변형은 다시 고르지 않는다.
    let variant = 1 + Math.floor(this.rand() * (before && variants > 1 ? variants - 1 : variants));
    if (before && variants > 1 && variant >= before.variant) variant++;
    this.last.set(id, { at: now, variant });
    // 같은 소리가 이미 나고 있으면 조금씩 작게 겹친다.
    return { variant, gain: gain * 0.75 ** Math.min(3, same.length) };
  }

  add(voice: Voice): void {
    this.live.push(voice);
  }

  playing(id: SoundId): boolean {
    return this.live.some((v) => v.id === id);
  }

  /** 나고 있는 그 소리를 모두 그친다 */
  stop(id: SoundId): void {
    for (const v of this.live.filter((x) => x.id === id)) this.drop(v);
  }

  clear(): void {
    for (const v of [...this.live]) this.drop(v);
  }

  private drop(voice: Voice): void {
    voice.stop();
    this.live = this.live.filter((v) => v !== voice);
  }
}
