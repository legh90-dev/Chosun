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
  'muse/swordsman-armor/attack/e_2.png': 'eb027b4696b3c4c2c1341d1f1b03ba22b4accc108f13deaf49cff36fca1ab416',
  'muse/swordsman-armor/attack/s_2.png': 'b2009423c0b8d269aad2785e2b319d21ef8325811b2481ce6d340d473bbcd9c5',
  'muse/swordsman-armor/idle/e_0.png': '56ef68204c1247c91ebc77c2c8bdd8772e8938fcc26d30e66d9f26022bdcebdc',
  'muse/swordsman-armor/idle/n_0.png': '1903d131390be4ae305c06be9a9931d574af3d88c8019f39f307ba68e4303f89',
  'muse/swordsman-armor/idle/ne_0.png': '965130a32a90437464aebce726e574969c8da1538ed6fe6df12ac8be8ec263e6',
  'muse/swordsman-armor/idle/s_0.png': 'e312e553acba09012580c4644e72668322d2ec8969385efc37130e5d62f3164d',
  'muse/swordsman-armor/idle/se_0.png': 'c4ac8ce56a0a0f4ce6280d9b0fec9f855975bc6e4beed6d8c55eff59fc2c54aa',
  'muse/swordsman-armor/walk/se_1.png': '63985ac50a4bd60a6638307d1b8b91b888f6eb2fc3e580f79b3225e78d5a2750',
  'muse/swordsman-armor/walk/se_2.png': '0b42d7d3fbdbdcfe3b5e981520e41ed2a6e7dd2383781c3733853ad0f017c423',
  'muse/swordsman-armor/walk/se_7.png': 'aa609ac4c06b6b4b335266404dbed79919ea8029aeac5ea7beb963d9df167101',
  'muse/swordsman-dopo/attack/e_2.png': '0d27238f174df9fb6220a4b3de19f292a2418760053445ee755c1ad27c68a52b',
  'muse/swordsman-dopo/attack/s_2.png': '6fdac61c2272bb83858df8362572a1f1502e70a319f671d9f241f51d51b2eae6',
  'muse/swordsman-dopo/attack/se_2.png': '91f522fa142a76cae4e213fbfc34bf9617d19f2b7a6337675bec9439081cfd97',
  'muse/swordsman-dopo/attack/se_5.png': '5fc4ad391112447a536ef82e2fa86d1f01ae95504d03e53e0869141cbdf088da',
  'muse/swordsman-dopo/idle/e_0.png': '3cb50c92fb6ac8c99a3bc10ddfe86edc9a8948b47b69d892a4bcf65e9a3473d8',
  'muse/swordsman-dopo/idle/n_0.png': 'd80b827e512d04340fe1a7a4223668ff1c41a374fc2c80c160896d7d6aaf2f12',
  'muse/swordsman-dopo/idle/ne_0.png': 'd96fa48121ff91390dc32f52c0238a269aab3f5d387e078168f09495e89f41ff',
  'muse/swordsman-dopo/idle/s_0.png': '8941891a1d7acf64fe8870ff41edb1b5d956496f558e1fc68560891aa2afc556',
  'muse/swordsman-dopo/idle/se_0.png': 'b364b30eb42a0d9d96e8522acff14373aedb116a5d71aa19ca2cfed1234152b7',
  'muse/swordsman-dopo/walk/se_2.png': '1d4ca80e89dfbdeb437554304ec6274462a2758640767a080899fd9c1d7cd18d',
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
