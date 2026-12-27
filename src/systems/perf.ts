import type Phaser from 'phaser';

/** 시작할 때와 마지막으로 사냥터를 옮길 때 걸린 시간(ms). 재지 못한 값은 null로 둔다 */
export const loadTimes: { assets: number | null; ready: number | null; zone: number | null } = { assets: null, ready: null, zone: null };

/** 올라가 있는 텍스처의 크기 추정치(MB). 압축하지 않은 RGBA 기준 */
export function textureMegabytes(game: Phaser.Game): number {
  const seen = new Set<unknown>();
  let bytes = 0;
  for (const texture of Object.values(game.textures.list) as Phaser.Textures.Texture[]) {
    for (const { image } of texture.source) {
      const { width, height } = (image ?? {}) as { width?: number; height?: number };
      if (!width || !height || seen.has(image)) continue;
      seen.add(image);
      bytes += width * height * 4;
    }
  }
  return bytes / 1048576;
}

/** 서버 응답 시간(ms). 온라인 게임에서만 쌓인다. 최근 200번 */
export const serverTimes: { all: number[]; failed: number } = { all: [], failed: 0 };

export function noteServerTime(ms: number, ok: boolean): void {
  if (!ok) {
    serverTimes.failed++;
    return;
  }
  serverTimes.all.push(ms);
  if (serverTimes.all.length > 200) serverTimes.all.shift();
}

export function serverTimeText(): string {
  const { all, failed } = serverTimes;
  if (!all.length) return `기록 없음  (실패 ${failed}번)`;
  const sorted = [...all].sort((a, b) => a - b);
  const ms = (v: number) => `${v.toFixed(0)}ms`;
  return `${ms(all.at(-1)!)}  (${all.length}번 중간 ${ms(sorted[sorted.length >> 1])}, 최대 ${ms(sorted.at(-1)!)}, 실패 ${failed}번)`;
}
