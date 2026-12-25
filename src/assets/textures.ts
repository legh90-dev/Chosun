import Phaser from 'phaser';
import type { ActorAnim } from '../characters/Actor';
import { MONSTERS, type MonsterType } from '../data/monsters';
import type { Dir8 } from '../systems/iso';
import atlas from './atlas.json';
import { loadTexture } from './loader';
import { ACTOR_SHEETS, IMAGES, SHEETS, type ActorSheetKey, type GearKey, type ImageKey } from './manifest';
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
/** 시트의 index번째 칸 이름 */
export const frameName = (sheet: ActorSheetKey | GearKey, index: number | string): string => `${sheet}/${index}`;

const FRAMES = DIRS * SLOTS_PER_DIR;
/** 그림이 들어 있는 텍스처와 그 안의 칸 */
type Ref = [texture: string, frame?: string];
const refs = new Map<string, Ref>();
/** 파일을 쓰지 못해 임시 그래픽으로 대신한 항목 */
const placeholders = new Set<string>();
export const isPlaceholder = (key: ActorSheetKey | GearKey | ImageKey): boolean => placeholders.has(key);

/** 게임을 시작하는 데 꼭 필요한 그림을 불러온다. */
export async function loadEssentials(scene: Phaser.Scene, onProgress: (ratio: number) => void): Promise<void> {
  const jobs = Object.entries(atlas.pages).map(([page, info]) => async () => {
    const key = `atlas-${page}`;
    if (!(await loadTexture(scene, key, `assets/${page}.webp`))) return;
    const texture = scene.textures.get(key);
    for (const [name, [x, y, w, h, trimX, trimY, W, H]] of Object.entries(info.frames as Record<string, number[]>)) {
      texture.add(name, 0, x, y, w, h)!.setTrim(W, H, trimX, trimY, w, h);
      refs.set(name, [key, name]);
    }
  });
  // 목록에 url을 적은 항목은 아틀라스보다 나중에 불러와 그 파일을 우선한다.
  const overrides = [...Object.entries(SHEETS), ...Object.entries(IMAGES)].flatMap(([key, { url }]) => (url ? [{ key, url }] : []));
  let done = 0;
  const run = (list: (() => Promise<unknown>)[]) =>
    Promise.all(list.map((job) => job().then(() => onProgress(++done / (jobs.length + overrides.length)))));
  await run(jobs);
  await run(overrides.map(({ key, url }) => async () => {
    if (!(await loadTexture(scene, `file-${key}`, url))) return;
    if (!(key in SHEETS)) refs.set(key, [`file-${key}`]);
    else if (!addSheetFrames(scene.textures.get(`file-${key}`), key)) scene.textures.remove(`file-${key}`);
  }));
}

/** 낱장 시트를 칸으로 나눈다. 크기가 규격과 다르면 false. */
function addSheetFrames(texture: Phaser.Textures.Texture, key: string): boolean {
  const { width, height } = texture.source[0];
  if (width !== SHEET_COLUMNS * FRAME || height !== (FRAMES / SHEET_COLUMNS) * FRAME) return false;
  for (let i = 0; i < FRAMES; i++) {
    texture.add(`${key}/${i}`, 0, (i % SHEET_COLUMNS) * FRAME, Math.floor(i / SHEET_COLUMNS) * FRAME, FRAME, FRAME);
    refs.set(`${key}/${i}`, [texture.key, `${key}/${i}`]);
  }
  return true;
}

/** 불러오지 못한 항목을 임시 그래픽으로 채우고 애니메이션을 등록한다. */
export function prepareTextures(scene: Phaser.Scene): void {
  for (const [key, asset] of Object.entries(SHEETS)) {
    if (refs.has(`${key}/0`)) continue;
    placeholders.add(key);
    const texture = scene.textures.createCanvas(key, SHEET_COLUMNS * FRAME, (FRAMES / SHEET_COLUMNS) * FRAME)!;
    asset.draw(texture.getContext());
    texture.refresh();
    addSheetFrames(texture, key);
  }
  for (const key of Object.keys(ACTOR_SHEETS) as ActorSheetKey[]) {
    for (const [name, a] of Object.entries(animSpecs(key))) {
      for (let dir = 0; dir < DIRS; dir++) {
        const start = dir * SLOTS_PER_DIR + a.from;
        scene.anims.create({
          key: animKey(key, name as ActorAnim, dir as Dir8),
          frames: Array.from({ length: a.count }, (_, i) => {
            const [texture, frame] = refs.get(frameName(key, start + i))!;
            return { key: texture, frame };
          }),
          frameRate: a.fps,
          repeat: a.loop ? -1 : 0,
        });
      }
    }
  }
}

/** 그림의 텍스처와 칸. 불러오지 못한 그림은 처음 쓰일 때 임시 그래픽을 만든다. */
export function imageRef(scene: Phaser.Scene, key: ImageKey): Ref {
  let ref = refs.get(key);
  if (!ref) {
    const asset = IMAGES[key];
    const texture = scene.textures.createCanvas(key, asset.width, asset.height)!;
    asset.draw(texture.getContext());
    texture.refresh();
    placeholders.add(key);
    ref = [key];
    refs.set(key, ref);
  }
  return ref;
}

export const sheetRef = (sheet: ActorSheetKey | GearKey, index: number): Ref => refs.get(frameName(sheet, index))!;

/** 파일 해상도와 상관없이 manifest에 적힌 크기로 보이게 하는 배율 */
export function imageScale(scene: Phaser.Scene, key: ImageKey): number {
  const [texture, frame] = imageRef(scene, key);
  return IMAGES[key].width / scene.textures.getFrame(texture, frame).realWidth;
}

/** 그림을 바꾼다. 지금 그림의 이름은 image.name에 남는다. */
export function setImage(image: Phaser.GameObjects.Image, key: ImageKey): Phaser.GameObjects.Image {
  if (image.name === key) return image;
  const [texture, frame] = imageRef(image.scene, key);
  const { originX = 0.5, originY = 0.5 } = IMAGES[key];
  return image.setName(key).setTexture(texture, frame).setOrigin(originX, originY).setScale(imageScale(image.scene, key));
}

/** 화면 목록에 넣지 않은 이미지를 만든다. */
export function makeImage(scene: Phaser.Scene, key: ImageKey, x = 0, y = 0): Phaser.GameObjects.Image {
  return setImage(new Phaser.GameObjects.Image(scene, x, y, '__DEFAULT'), key);
}

export function addImage(scene: Phaser.Scene, key: ImageKey, x = 0, y = 0): Phaser.GameObjects.Image {
  return scene.add.existing(makeImage(scene, key, x, y));
}

/** 단색 사각형. 도형 객체와 달리 다른 그림과 같은 텍스처를 써서 한 번에 그려진다. */
export function addRect(scene: Phaser.Scene, x: number, y: number, width: number, height: number, color: number, alpha = 1): Phaser.GameObjects.Image {
  return addImage(scene, 'white', x, y).setOrigin(0).setDisplaySize(width, height).setTint(color).setAlpha(alpha);
}
