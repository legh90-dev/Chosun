import Phaser from 'phaser';
import type { ActorAnim } from '../characters/Actor';
import { MONSTERS, type MonsterType } from '../data/monsters';
import type { Dir8 } from '../systems/iso';
import { ACTOR_SHEETS, IMAGES, SHEETS, type ActorSheetKey, type GearKey, type ImageKey } from './manifest';
import { GROUND_CHUNK, groundChunkKey, groundChunkUrl } from './manifest/environment';
import { DIRS, FRAME, SHEET_COLUMNS, SLOTS, SLOTS_PER_DIR } from './sheetLayout';

interface AnimSpec {
  from: number;
  count: number;
  fps: number;
  loop?: boolean;
}

function animSpecs(sheet: ActorSheetKey): Record<ActorAnim, AnimSpec> {
  const monster = MONSTERS[sheet as MonsterType];
  const half = SLOTS.attack.count / 2;
  return {
    idle: { ...SLOTS.idle, fps: 4, loop: true },
    walk: { ...SLOTS.walk, fps: monster ? 7 + monster.speed * 2 : 15, loop: true },
    // 몬스터의 준비 동작은 실제 예비 시간에 맞춰 재생해, 타격 시점을 눈으로 읽을 수 있게 한다.
    windup: { from: SLOTS.attack.from, count: half, fps: monster ? half / monster.windup : 10 },
    strike: { from: SLOTS.attack.from + half, count: half, fps: 14 },
    shoot: { ...SLOTS.attack, fps: 20 },
    skill: { ...SLOTS.skill, fps: 20 },
    hit: { ...SLOTS.hit, fps: 12 },
    death: { ...SLOTS.death, fps: 10 },
  };
}

export const animKey = (sheet: ActorSheetKey, anim: ActorAnim, dir: Dir8): string => `${sheet}-${anim}-${dir}`;

/** 파일을 쓰지 못해 임시 그래픽으로 대신한 항목 */
const placeholders = new Set<string>();
export const isPlaceholder = (key: ActorSheetKey | GearKey | ImageKey): boolean => placeholders.has(key);

export function preloadAssets(scene: Phaser.Scene): void {
  for (const [key, asset] of Object.entries(SHEETS)) {
    if (asset.url) scene.load.spritesheet(key, asset.url, { frameWidth: FRAME, frameHeight: FRAME });
  }
  for (const [key, asset] of Object.entries(IMAGES)) {
    if (asset.url) scene.load.image(key, asset.url);
  }
  eachChunk((col, row) => scene.load.image(groundChunkKey(col, row), groundChunkUrl(col, row)));
}

export function eachChunk(visit: (col: number, row: number) => void): void {
  for (let row = 0; row < GROUND_CHUNK.rows; row++) {
    for (let col = 0; col < GROUND_CHUNK.columns; col++) visit(col, row);
  }
}

/** 불러오지 못한 항목을 임시 그래픽으로 채우고 애니메이션을 등록한다. */
export function createMissingTextures(scene: Phaser.Scene): void {
  const { textures } = scene;
  const expectedFrames = DIRS * SLOTS_PER_DIR;
  for (const [key, asset] of Object.entries(SHEETS)) {
    // 파일은 있지만 규격이 다른 시트도 걸러낸다(frameTotal에는 전체 프레임 하나가 더 들어 있다).
    if (textures.exists(key) && textures.get(key).frameTotal - 1 === expectedFrames) continue;
    if (textures.exists(key)) textures.remove(key);
    placeholders.add(key);
    const tex = textures.createCanvas(key, SHEET_COLUMNS * FRAME, (expectedFrames / SHEET_COLUMNS) * FRAME)!;
    asset.draw(tex.getContext());
    for (let i = 0; i < expectedFrames; i++) {
      tex.add(i, 0, (i % SHEET_COLUMNS) * FRAME, Math.floor(i / SHEET_COLUMNS) * FRAME, FRAME, FRAME);
    }
    tex.refresh();
  }
  for (const key of Object.keys(ACTOR_SHEETS) as ActorSheetKey[]) {
    for (const [name, a] of Object.entries(animSpecs(key))) {
      for (let dir = 0; dir < DIRS; dir++) {
        const start = dir * SLOTS_PER_DIR + a.from;
        scene.anims.create({
          key: animKey(key, name as ActorAnim, dir as Dir8),
          frames: scene.anims.generateFrameNumbers(key, { start, end: start + a.count - 1 }),
          frameRate: a.fps,
          repeat: a.loop ? -1 : 0,
        });
      }
    }
  }
  for (const [key, asset] of Object.entries(IMAGES)) {
    if (textures.exists(key)) continue;
    if (asset.url) placeholders.add(key);
    const tex = textures.createCanvas(key, asset.width, asset.height)!;
    asset.draw(tex.getContext());
    tex.refresh();
  }
}

/** 파일 해상도와 상관없이 manifest에 적힌 크기로 보이게 하는 배율 */
export function imageScale(scene: Phaser.Scene, key: ImageKey): number {
  return IMAGES[key].width / scene.textures.get(key).getSourceImage().width;
}

export function addImage(scene: Phaser.Scene, key: ImageKey, x = 0, y = 0): Phaser.GameObjects.Image {
  const asset = IMAGES[key];
  return scene.add.image(x, y, key).setOrigin(asset.originX ?? 0.5, asset.originY ?? 0.5).setScale(imageScale(scene, key));
}
