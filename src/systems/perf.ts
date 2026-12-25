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
