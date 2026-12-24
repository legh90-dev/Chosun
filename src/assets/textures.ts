import Phaser from 'phaser';
import type { ActorAnim } from '../characters/Actor';
import type { Dir8 } from '../systems/iso';
import { ACTOR_SHEETS, IMAGES, type ActorSheetKey } from './manifest';
import { COLUMNS, COLUMN_COUNT, DIRS, FRAME } from './sheetLayout';

const ANIMS: Record<ActorAnim, { from: number; count: number; fps: number; loop: boolean }> = {
  idle: { from: COLUMNS.idle, count: 2, fps: 2, loop: true },
  walk: { from: COLUMNS.walk, count: 4, fps: 9, loop: true },
  windup: { from: COLUMNS.attack, count: 1, fps: 1, loop: false },
  strike: { from: COLUMNS.attack + 1, count: 2, fps: 9, loop: false },
  shoot: { from: COLUMNS.attack, count: 3, fps: 12, loop: false },
  hit: { from: COLUMNS.hit, count: 1, fps: 1, loop: false },
  death: { from: COLUMNS.death, count: 4, fps: 9, loop: false },
};

export const animKey = (sheet: ActorSheetKey, anim: ActorAnim, dir: Dir8): string => `${sheet}-${anim}-${dir}`;

/** manifest에 url이 지정된 이미지만 불러온다. */
export function preloadAssets(scene: Phaser.Scene): void {
  for (const [key, asset] of Object.entries(ACTOR_SHEETS)) {
    if (asset.url) scene.load.spritesheet(key, asset.url, { frameWidth: FRAME, frameHeight: FRAME });
  }
  for (const [key, asset] of Object.entries(IMAGES)) {
    if (asset.url) scene.load.image(key, asset.url);
  }
}

/** 불러온 이미지가 없는 항목을 임시 그래픽으로 채우고 애니메이션을 등록한다. */
export function createMissingTextures(scene: Phaser.Scene): void {
  const { textures } = scene;
  for (const [key, asset] of Object.entries(ACTOR_SHEETS)) {
    if (!textures.exists(key)) {
      const tex = textures.createCanvas(key, COLUMN_COUNT * FRAME, DIRS * FRAME)!;
      asset.draw(tex.getContext());
      for (let i = 0; i < COLUMN_COUNT * DIRS; i++) {
        tex.add(i, 0, (i % COLUMN_COUNT) * FRAME, Math.floor(i / COLUMN_COUNT) * FRAME, FRAME, FRAME);
      }
      tex.refresh();
    }
    for (const [name, a] of Object.entries(ANIMS)) {
      for (let dir = 0; dir < DIRS; dir++) {
        const start = dir * COLUMN_COUNT + a.from;
        scene.anims.create({
          key: animKey(key as ActorSheetKey, name as ActorAnim, dir as Dir8),
          frames: scene.anims.generateFrameNumbers(key, { start, end: start + a.count - 1 }),
          frameRate: a.fps,
          repeat: a.loop ? -1 : 0,
        });
      }
    }
  }
  for (const [key, asset] of Object.entries(IMAGES)) {
    if (textures.exists(key)) continue;
    const tex = textures.createCanvas(key, asset.width, asset.height)!;
    asset.draw(tex.getContext());
    tex.refresh();
  }
}
