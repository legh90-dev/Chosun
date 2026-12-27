import type Phaser from 'phaser';
import type { MonsterType } from '../data/monsters';
import { isTown, townDef, type PlaceId } from '../data/town';
import { zoneDef } from '../data/zones';
import { toScreen } from '../systems/iso';
import type { Vec2 } from '../systems/math';
import { VIEW_REACH, chunkNear, groundChunks } from './ground';
import { loadTexture } from './loader';
import { loadImages, loadSheet, unloadImages, unloadSheet } from './textures';

const pagesOf = (place: PlaceId): readonly string[] => (isTown(place) ? townDef(place).pages : []);
const bossesOf = (zone: PlaceId): MonsterType[] => {
  if (isTown(zone)) return [];
  const { midBoss, lord } = zoneDef(zone);
  return [midBoss.type, lord.type];
};
const normalsOf = (zone: PlaceId): MonsterType[] => isTown(zone) ? [] : zoneDef(zone).monsters.map((m) => m.type);

/** 사냥터에 들어서자마자 보이는 것을 불러온다: 일반 몬스터와 시작 지점 둘레의 지면 */
export async function loadZone(scene: Phaser.Scene, zone: PlaceId, start: Vec2, onProgress: (ratio: number) => void = () => undefined): Promise<void> {
  const at = toScreen(start);
  const jobs: (() => Promise<unknown>)[] = [
    ...pagesOf(zone).map((page) => () => loadImages(scene, page)),
    ...normalsOf(zone).map((type) => () => loadSheet(scene, type)),
    ...groundChunks(zone).filter((c) => chunkNear(c, at, VIEW_REACH) && !scene.textures.exists(c.key)).map((c) => () => loadTexture(scene, c.key, c.url)),
  ];
  let done = 0;
  await Promise.all(jobs.map((job) => job().then(() => onProgress(++done / jobs.length))));
}

/** 준보스는 나타나기 전에 미리 불러 둔다. */
export const loadBosses = (scene: Phaser.Scene, zone: PlaceId): Promise<unknown> => Promise.all(bossesOf(zone).map((type) => loadSheet(scene, type)));

/** 떠난 사냥터의 몬스터 그림을 내린다. next도 쓰는 그림은 남긴다. 지면은 ZoneView가 스스로 정리한다. */
export function unloadZone(scene: Phaser.Scene, zone: PlaceId, next: PlaceId | null): void {
  const pages = next ? pagesOf(next) : [];
  for (const page of pagesOf(zone)) if (!pages.includes(page)) unloadImages(scene, page);
  const keep = new Set(next ? [...normalsOf(next), ...bossesOf(next)] : []);
  for (const type of [...normalsOf(zone), ...bossesOf(zone)]) if (!keep.has(type)) unloadSheet(scene, type);
}
