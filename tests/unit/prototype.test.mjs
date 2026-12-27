import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { expect, it } from 'vitest';

const read = (file) => readFileSync(file, 'utf8');
/** webp 머리에서 크기를 읽는다(VP8, VP8L, VP8X) */
const size = (file) => {
  const b = readFileSync(file), kind = b.toString('latin1', 12, 16);
  if (kind === 'VP8X') return [b.readUIntLE(24, 3) + 1, b.readUIntLE(27, 3) + 1];
  if (kind === 'VP8L') { const v = b.readUInt32LE(21); return [(v & 0x3fff) + 1, ((v >> 14) & 0x3fff) + 1]; }
  return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
};

it('시제품은 승인 전까지 게임에서 부르지 않는다', () => {
  const NAMES = /prototypes|characters\/select|swordsmanNew|archerNew|heroKit|heroArcher|heroIcons|(rare|hero|legend|flame|tiger)Hwando/;
  for (const file of ['tools/art/pack.mjs', 'tools/art/build.mjs', 'tools/art/front.mjs', 'src/assets/manifest/characters.ts', 'src/assets/manifest/ui.ts', 'src/ui/classic/art.ts']) expect(read(file), file).not.toMatch(NAMES);
  expect(existsSync('public/assets/prototypes')).toBe(false);
});

it('두 직업의 시제품은 게임의 칸과 같은 크기로 여섯 가지 움직임을 여덟 방향 모두 갖춘다', () => {
  for (const job of ['swordsman', 'archer']) for (const [motion, frames] of Object.entries({ idle: 4, run: 8, attack: 6, skill: 6, hit: 2, death: 6 })) expect(size(`art/prototypes/${job}/${motion}.webp`), `${job} ${motion}`).toEqual([frames * 160, 8 * 160]);
  expect(readdirSync('art/prototypes/swordsman/grades').sort()).toEqual(['flameSword', 'heroSword', 'legendSword', 'rareSword', 'tigerSword'].map((n) => `${n}.webp`).sort());
});

it('초상과 아이콘의 시제품은 지금 게임의 것과 이름과 크기가 같다', () => {
  const icons = readdirSync('art/prototypes/icons');
  expect(icons.length).toBeGreaterThanOrEqual(8);
  for (const file of icons) expect(size(`art/prototypes/icons/${file}`), file).toEqual(size(`art/ui/${file}`));
});

it('궁수 시제품에는 칼과 칼집이 없다', () => {
  expect(read('tools/art/heroArcher.js').replace(/\/\*[^]*?\*\/|\/\/.*/g, '')).not.toMatch(/sword|scabbard|blade|hwando/i);
});
