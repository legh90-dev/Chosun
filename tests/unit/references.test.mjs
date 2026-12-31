import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { expect, it } from 'vitest';

const DIR = 'art/characters/references';
const ORIGINALS = {
  'swordsman.png': '1db6ee17b1e43285b36d779b3f422ced62d3c9e2575677eef9b0418992e24b4e',
  'archer.png': '86fb8afb8254c8dd1628c859dc5de0b0ba29b56e1964ac69cd8a8b92211b1f22',
  'taejo-bow.webp': 'd82dad806ef6dffc42e6254abb39e37e18c0dd8eaa791a5b0d234391da901d0e',
  'chiljido.png': 'a7fb202ba180fc0ad89a029b2b11948615b18cc53a8f9f11e7c1835325e0c1c3',
};

it('공식 레퍼런스의 원본이 받은 그대로다', () => {
  for (const [file, hash] of Object.entries(ORIGINALS)) expect(createHash('sha256').update(readFileSync(`${DIR}/${file}`)).digest('hex'), file).toBe(hash);
});
it('원본은 게임이 읽는 폴더에 들어 있지 않다', () => {
  const hashes = new Set(Object.values(ORIGINALS));
  for (const dir of ['public', 'public/assets', 'src/assets/front']) {
    for (const f of readdirSync(dir, { withFileTypes: true })) if (f.isFile()) expect(hashes.has(createHash('sha256').update(readFileSync(`${dir}/${f.name}`)).digest('hex')), f.name).toBe(false);
  }
});
