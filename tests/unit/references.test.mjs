import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { expect, it } from 'vitest';

const DIR = 'art/characters/references';
const ORIGINALS = {
  'swordsman.png': '1db6ee17b1e43285b36d779b3f422ced62d3c9e2575677eef9b0418992e24b4e',
  'archer.png': '86fb8afb8254c8dd1628c859dc5de0b0ba29b56e1964ac69cd8a8b92211b1f22',
  'taejo-bow.webp': 'd82dad806ef6dffc42e6254abb39e37e18c0dd8eaa791a5b0d234391da901d0e',
  'chiljido.png': 'a7fb202ba180fc0ad89a029b2b11948615b18cc53a8f9f11e7c1835325e0c1c3',
  'muse/swordsman/01-swordsman-concept.png': 'd9f87a5aa0810d703694a5de3da51303fea9408b8dc589a9e63db922592d4159',
  'muse/swordsman/02-swordsman-8directions-source.png': 'b89a7a53939befd6e653d2528751ed5fcd2702d8a532649aed19b05e7b8d8ebe',
  'muse/swordsman/frames-8directions/swordsman-idle-e.png': '84914f166af5b00d5611c2ed0a2eea0df3326a285c6708d588329534d7db1709',
  'muse/swordsman/frames-8directions/swordsman-idle-n.png': 'afd8bdda939c103d52ebd74a37ccc9760f0f73d3781af843e61091070bbca7a1',
  'muse/swordsman/frames-8directions/swordsman-idle-ne.png': 'e492fb5fd0049a5437579f7453c894d630eb3420105387f132322ec2249d6931',
  'muse/swordsman/frames-8directions/swordsman-idle-nw.png': 'f775fb649bbe16b293e638840a5b7cf381c83f00cab756609519caaa7d820ecc',
  'muse/swordsman/frames-8directions/swordsman-idle-s.png': 'b2f3ff8a8b083a6b7386c59cda330e074bfa26783240316a6cfc58eafe9bbfc7',
  'muse/swordsman/frames-8directions/swordsman-idle-se.png': 'f6a20f6cfbecc4f1394d61c0d345aaefbdc18733aecc55887e85ffe309c7bb08',
  'muse/swordsman/frames-8directions/swordsman-idle-sw.png': '558ca20e0bacb760e200bc38fdc83a40e164dd95335929a32ae788ccb4c25098',
  'muse/swordsman/frames-8directions/swordsman-idle-w.png': '0d39fdbdfca93526421c128d8f37ab7dcf8c48947f389ac28cedeae4e7f090e5',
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
