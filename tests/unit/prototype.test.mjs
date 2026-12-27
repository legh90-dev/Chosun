import { existsSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

it('시제품은 승인 전까지 게임에서 부르지 않는다', () => {
  for (const file of ['tools/art/pack.mjs', 'tools/art/build.mjs', 'src/assets/manifest/characters.ts']) expect(readFileSync(file, 'utf8'), file).not.toMatch(/prototypes|swordsmanNew/);
  expect(existsSync('public/assets/prototypes')).toBe(false);
});
