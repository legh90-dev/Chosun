import Phaser from 'phaser';
import type { ActorAnim } from '../characters/Actor';
import { MONSTERS, type MonsterType } from '../data/monsters';
import type { Dir8 } from '../systems/iso';
import atlas from './atlas.json';
import { loadTexture } from './loader';
import { ACTOR_SHEETS, IMAGES, SHEETS, type ActorSheetKey, type GearKey, type ImageKey, type PartKey } from './manifest';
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
    windup: { from: SLOTS.attack.from, count: half, fps: monster ? half / monster.basic.windup : 10 },
    strike: { from: SLOTS.attack.from + half, count: half, fps: 14 },
    shoot: { ...SLOTS.attack, fps: 20 },
    skill: { ...SLOTS.skill, fps: 20 },
    hit: { ...SLOTS.hit, fps: 12 },
    death: { ...SLOTS.death, fps: 10 },
  };
}

export const animKey = (sheet: ActorSheetKey, anim: ActorAnim, dir: Dir8): string => `${sheet}-${anim}-${dir}`;
/** 시트의 index번째 칸 이름 */
export const frameName = (sheet: SheetKey, index: number | string): string => `${sheet}/${index}`;

const FRAMES = DIRS * SLOTS_PER_DIR;
const ALL_DIRS: readonly Dir8[] = [0, 1, 2, 3, 4, 5, 6, 7];
/** 몬스터 시트는 오른쪽을 보는 다섯 방향만 담고, 왼쪽은 좌우를 뒤집어 그린다. 시트의 줄 순서와 같다 */
const HALF_DIRS: readonly Dir8[] = [0, 1, 2, 6, 7];
const MIRROR: Partial<Record<Dir8, Dir8>> = { 3: 1, 4: 0, 5: 7 };
const halfSheets = new Set<string>();
const dirsOf = (key: string): readonly Dir8[] => (halfSheets.has(key) ? HALF_DIRS : ALL_DIRS);
/** 이 시트에서 dir 쪽을 그릴 때 쓸 방향과, 좌우를 뒤집을지 */
export function drawnDir(key: ActorSheetKey, dir: Dir8): { dir: Dir8; flip: boolean } {
  const other = halfSheets.has(key) ? MIRROR[dir] : undefined;
  return other === undefined ? { dir, flip: false } : { dir: other, flip: true };
}
/** 그림이 들어 있는 텍스처와 그 안의 칸 */
type Ref = [texture: string, frame?: string];
const refs = new Map<string, Ref>();
/** 파일을 쓰지 못해 임시 그래픽으로 대신한 항목 */
const placeholders = new Set<string>();
export const isPlaceholder = (key: SheetKey | ImageKey): boolean => placeholders.has(key);

/** 본체와 활처럼 한 장을 함께 쓰는 시트가 있어도 한 번만 읽는다 */
const pages = new Map<string, Promise<boolean>>();

/** 묶음 한 장과, 그 안의 낱장 그림을 등록한다. */
function loadPage(scene: Phaser.Scene, page: string): Promise<boolean> {
  let job = pages.get(page);
  if (!job) pages.set(page, (job = readPage(scene, page)));
  return job;
}

async function readPage(scene: Phaser.Scene, page: string): Promise<boolean> {
  const key = `atlas-${page}`;
  if (!(await loadTexture(scene, key, `assets/${page}.webp`))) return false;
  const frames = (atlas.pages as unknown as Record<string, Record<string, number[]>>)[page];
  const texture = scene.textures.get(key);
  for (const [name, [x, y, w, h, trimX, trimY, W, H]] of Object.entries(frames)) {
    texture.add(name, 0, x, y, w, h)!.setTrim(W, H, trimX, trimY, w, h);
    refs.set(name, [key, name]);
  }
  return true;
}

/** 한곳에서만 쓰는 낱장 그림 묶음을 불러온다. */
export const loadImages = (scene: Phaser.Scene, page: string): Promise<boolean> => loadPage(scene, page);

/** 그 묶음을 내린다. 쓰는 그림을 모두 없앤 뒤에 불러야 한다. */
export function unloadImages(scene: Phaser.Scene, page: string): void {
  if (!pages.delete(page)) return;
  for (const [name, [texture]] of refs) if (texture === `atlas-${page}`) refs.delete(name);
  scene.textures.remove(`atlas-${page}`);
}

/** 어느 사냥터에서나 쓰는 그림을 불러온다. */
export async function loadEssentials(scene: Phaser.Scene, onProgress: (ratio: number) => void): Promise<void> {
  // 목록에 url을 적은 항목은 아틀라스보다 나중에 불러와 그 파일을 우선한다.
  const overrides = Object.entries(IMAGES).flatMap(([key, { url }]) => (url ? [{ key, url }] : []));
  let done = 0;
  const step = () => onProgress(++done / (3 + overrides.length));
  await Promise.all([loadPage(scene, 'world').then(step), loadPage(scene, 'ui').then(step), loadPage(scene, 'arts').then(step)]);
  await Promise.all(overrides.map(async ({ key, url }) => {
    if (await loadTexture(scene, `file-${key}`, url)) refs.set(key, [`file-${key}`]);
    step();
  }));
}

export type SheetKey = ActorSheetKey | GearKey | PartKey;
/** cell은 한 칸의 화소 수. 없으면 FRAME이다 */
interface SheetInfo { page: string; frames: number[]; cell?: number }
const SHEET_INFO = atlas.sheets as unknown as Record<string, SheetInfo | undefined>;
const loading = new Map<SheetKey, Promise<void>>();
const ready = new Set<SheetKey>();
/** 시트를 화면에 쓸 수 있는지. 몬스터와 희귀 활은 필요할 때 불러온다 */
export const sheetReady = (key: SheetKey): boolean => ready.has(key);

/** 시트를 불러와 칸과 애니메이션을 등록한다. 여러 번 불러도 한 번만 읽는다. 파일이 없으면 임시 그래픽을 쓴다. */
export function loadSheet(scene: Phaser.Scene, key: SheetKey): Promise<void> {
  let job = loading.get(key);
  if (!job) {
    job = readSheet(scene, key).then(() => {
      if (key in ACTOR_SHEETS) createAnims(scene, key as ActorSheetKey);
      ready.add(key);
    });
    loading.set(key, job);
  }
  return job;
}

async function readSheet(scene: Phaser.Scene, key: SheetKey): Promise<void> {
  const { url, draw } = SHEETS[key];
  if (url && (await loadTexture(scene, `file-${key}`, url))) {
    if (addSheetFrames(scene.textures.get(`file-${key}`), key)) return;
    scene.textures.remove(`file-${key}`);
  }
  const info = SHEET_INFO[key];
  if (info && (await loadPage(scene, info.page))) {
    const name = `atlas-${info.page}`;
    const texture = scene.textures.get(name);
    const { cell = FRAME } = info;
    const count = info.frames.length / 6;
    if (count < FRAMES && key in ACTOR_SHEETS) halfSheets.add(key);
    for (let i = 0; i < count; i++) {
      const [x, y, w, h, trimX, trimY] = info.frames.slice(i * 6, i * 6 + 6);
      const frame = frameName(key, i);
      texture.add(frame, 0, x, y, w, h)!.setTrim(cell, cell, trimX, trimY, w, h);
      refs.set(frame, [name, frame]);
    }
    return;
  }
  placeholders.add(key);
  const texture = scene.textures.createCanvas(key, SHEET_COLUMNS * FRAME, (FRAMES / SHEET_COLUMNS) * FRAME)!;
  draw(texture.getContext());
  texture.refresh();
  addSheetFrames(texture, key);
}

/** 더 쓰지 않는 시트를 메모리에서 내린다. 이 시트를 쓰는 그림을 모두 없앤 뒤에 불러야 한다. */
export function unloadSheet(scene: Phaser.Scene, key: SheetKey): void {
  if (!ready.has(key)) return;
  const [texture] = refs.get(frameName(key, 0))!;
  if (key in ACTOR_SHEETS) for (const name of Object.keys(animSpecs(key as ActorSheetKey))) for (const dir of dirsOf(key)) scene.anims.remove(animKey(key as ActorSheetKey, name as ActorAnim, dir));
  for (let i = 0; i < FRAMES; i++) refs.delete(frameName(key, i));
  halfSheets.delete(key);
  ready.delete(key);
  loading.delete(key);
  placeholders.delete(key);
  // 몸과 기본 무기처럼 한 장을 함께 쓰는 시트가 남아 있으면 텍스처는 그대로 둔다.
  const page = SHEET_INFO[key]?.page;
  if (page && [...ready].some((other) => SHEET_INFO[other]?.page === page)) return;
  if (page) pages.delete(page);
  scene.textures.remove(texture);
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

function createAnims(scene: Phaser.Scene, key: ActorSheetKey): void {
  for (const [name, a] of Object.entries(animSpecs(key))) {
    dirsOf(key).forEach((dir, row) => {
      const start = row * SLOTS_PER_DIR + a.from;
      scene.anims.create({
        key: animKey(key, name as ActorAnim, dir),
        frames: Array.from({ length: a.count }, (_, i) => {
          const [texture, frame] = refs.get(frameName(key, start + i))!;
          return { key: texture, frame };
        }),
        frameRate: a.fps,
        repeat: a.loop ? -1 : 0,
      });
    });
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

export const sheetRef = (sheet: SheetKey, index: number): Ref => refs.get(frameName(sheet, index))!;
/** 촘촘하게 그린 칸을 규격(FRAME)의 크기로 보이게 하는 배율 */
export const cellScale = (frame: Phaser.Textures.Frame): number => FRAME / frame.realWidth;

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
