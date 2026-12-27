/** 한양 다섯 구역의 주민과 길을 오가는 사람, 길가의 좌판. 옷의 색과 꾸밈은 게임이 지은 것이다 */
import { mount } from './dosung.js';
import { CITY_THINGS, NPC_FRAMES, WALK_FRAMES, npcKey, walkKey } from '/src/assets/manifest/town.ts';
import { ellipse, mix3, poly, rng, smooth, stroke, vol } from './paint.js';
import { hex } from './organic.js';
import { quad, rgb } from './props.js';
import { jar, paintAll } from './town.js';
import { add, cloth, paintPerson } from './townsfolk.js';

const wood = hex('#7d5434'), steel = [...hex('#a7b0bc'), 0.6], brass = [...hex('#d0a24a'), 0.6], paper = hex('#f3ead2');
const pack = (b, { U, cloth: c }, color) => { b.blob(U(-12, 0, 22), [8, 12, 14], c(color, 0.3), { group: 'pack', k: 2 }); for (const s of [-1, 1]) b.tube(U(-5, s * 7, 32), U(7, s * 6, 18), 1, 1, hex('#5a3a26'), { group: `strap${s}`, k: 1 }); };
/** 허리에 찬 환도 */
const saber = (b, { U }, sheath) => { b.tube(U(6, -9, 9), U(-14, -13, -4), 1.7, 1.4, hex(sheath), { group: 'saber', k: 1 }); b.tube(U(6, -9, 9), U(12, -8, 13), 1.4, 1.5, brass, { group: 'hilt', k: 1 }); };
/** 긴 창 */
const spear = (b, { hands }) => { const h = hands[1]; b.tube(add(h, [0, 0, -56]), add(h, [0, 0, 40]), 1.2, 1.2, wood, { group: 'shaft', k: 1 }); b.tube(add(h, [0, 0, 40]), add(h, [0, 0, 54]), 2.4, 0.5, steel, { group: 'tip', k: 1, wide: 0.4 }); b.blob(add(h, [0, 0, 38]), [2.8, 2.8, 3.4], hex('#b8322a'), { group: 'tuft', k: 1 }); };
const FOLK = {
  clerk: { coat: '#5f7f9c', hem: 11, sash: '#26303e', hat: 'gat', beard: 1, sleeve: 1.3, R: [14, 8, 56], L: [12, -8, 50],
    extra: (b, { hands }) => { b.tube(add(hands[1], [1, -8, -6]), add(hands[1], [1, -8, 12]), 6, 6, paper, { group: 'sheet', k: 1, wide: 0.12, flat: true, ref: [0, 1, 0] }); } },
  herald: { coat: '#8f8168', hem: 27, pants: '#6a6252', wide: 1.12, sash: '#3a2a20', hat: 'band', band: '#e6dcc4', beard: 1, apron: '#5a4a38', skin: '#cc9268', trim: '#b8a684', L: [11, -9, 48], R: [14, 11, 60],
    extra: (b, { hands }) => { const h = hands[1]; b.tube(add(h, [0, 0, -5]), add(h, [1, 0, 11]), 1.2, 1.2, wood, { group: 'haft', k: 1 }); b.tube(add(h, [1, -4.4, 12]), add(h, [1, 4.4, 12]), 2.8, 2.8, steel, { group: 'mallet', k: 1, flat: true }); b.tube(add(hands[-1], [0, 0, -7]), add(hands[-1], [1, 0, 8]), 1, 0.9, steel, { group: 'chisel', k: 1 }); } },
  bellman: { coat: '#4a6a5c', hem: 20, sash: '#a8382c', hat: 'gat', hair: '#9a958c', beard: 2, skin: '#dcaa82', R: [12, 11, 54],
    extra: (b, { hands }) => { const h = hands[1]; b.tube(add(h, [0, 0, -48]), add(h, [0, 0, 22]), 2, 2.4, wood, { group: 'beam', k: 1 }); b.tube(add(h, [0, 0, 15]), add(h, [0, 0, 24]), 3.2, 3.2, brass, { group: 'cap', k: 1, flat: true }); } },
  teller: { coat: '#a5688a', hem: 13, sash: '#e2c06a', hat: 'gat', beard: 1, sleeve: 1.35, trim: '#fbf3dc', L: [13, -6, 54], R: [10, 15, 66],
    extra: (b, { hands }) => { b.tube(add(hands[-1], [2, -5, 3]), add(hands[-1], [2, 7, 3]), 4.6, 4.6, paper, { group: 'book', k: 1, wide: 0.25, flat: true, ref: [1, 0, 0] }); b.tube(hands[1], add(hands[1], [2, 5, 13]), 1.2, 7, paper, { group: 'fan', k: 1, wide: 0.14, flat: true, ref: [0, 1, 0] }); } },
  groom: { coat: '#c0803c', hem: 27, pants: '#e2d9c2', sash: '#1f3a34', hat: 'straw', beard: 1, vest: '#34506a', L: [10, -10, 47], R: [13, 11, 55],
    extra: (b, { hands }) => { const h = hands[1]; b.tube(add(h, [0, 0, -3]), add(h, [3, 0, 14]), 1.2, 1, hex('#4a2a1a'), { group: 'whip', k: 1 }); b.tube(add(h, [3, 0, 14]), add(h, [10, 3, -8]), 0.7, 0.5, hex('#2a1a14'), { group: 'lash', k: 1 }); } },
  sundry: { coat: '#dfe6da', skirt: '#a8483a', hem: 5, sash: '#7a2f28', ribbon: '#3f6448', hat: 'bun', woman: true, skin: '#deb08a', apron: '#d9c48c', L: [12, -7, 54], R: [12, 7, 54],
    extra: (b) => { b.tube([15, 0, 52], [15, 0, 62], 4.6, 3, [...hex('#e6e2d4'), 0.6], { group: 'jar', k: 1 }); b.blob([15, 0, 63], [2.4, 2.4, 1.6], hex('#a8322c'), { group: 'lid', k: 1 }); } },
  armorer: { coat: '#4c4456', hem: 25, pants: '#3a3640', wide: 1.16, sash: '#8a2f2a', hat: 'topknot', beard: 1, skin: '#d29a72', trim: '#a8a0b0', L: [10, -11, 48], R: [14, 9, 54],
    extra: (b, { hands }) => { const h = hands[1]; b.tube(add(h, [0, 3, -4]), add(h, [0, -20, 14]), 1.5, 1.1, steel, { group: 'blade', k: 1, wide: 0.5 }); b.tube(add(h, [0, 5, -6]), add(h, [0, 1, -2]), 2, 2, brass, { group: 'guard', k: 1 }); } },
  papers: { coat: '#efe8d8', hem: 11, sash: '#3f5f86', hat: 'gat', beard: 1, sleeve: 1.3, L: [12, -7, 52], R: [12, 7, 52],
    extra: (b) => { b.tube([15, 0, 52], [15, 0, 62], 7.4, 7.4, paper, { group: 'stack', k: 1, ref: [1, 0, 0], flat: true }); b.tube([15, 0, 56], [15, 0, 58], 7.8, 7.8, hex('#2b4f7a'), { group: 'tie', k: 1, ref: [1, 0, 0], flat: true }); } },
  porter: { coat: '#a89a78', hem: 27, pants: '#7d7560', sash: '#4a5a3a', hat: 'straw', beard: 1, vest: '#6a5344', shoe: '#b89a62', L: [9, -10, 48], R: [13, 12, 56],
    extra: (b, t) => { pack(b, t, '#3f6f8c'); t; b.blob(t.U(-11, 0, 39), [6, 10, 5.4], t.cloth('#c8543a', 0.3), { group: 'pack2', k: 2 }); b.tube(add(t.hands[1], [0, 0, -52]), add(t.hands[1], [0.6, 0, 12]), 1.3, 1.6, wood, { group: 'staff', k: 1 }); } },
  broker: { coat: '#d9a04a', hem: 14, sash: '#5a2f5a', hat: 'gat', beard: 1, sleeve: 1.2, L: [9, -10, 47], R: [15, 13, 62] },
  // 숭례문. 군사는 소매가 좁은 철릭을 입었다
  gatecaptain: { coat: '#3a5a86', hem: 13, wide: 1.1, sash: '#b8322a', hat: 'jeon', plume: '#e8c65a', beard: 1, trim: '#e6d9b4', L: [6, -11, 46], R: [-2, 12, 45], extra: (b, t) => saber(b, t, '#5a1f1a') },
  sentry: { coat: '#a8483a', hem: 17, sash: '#26303e', hat: 'jeon', band: '#3f6f9c', beard: 1, L: [8, -10, 46], R: [12, 11, 58], extra: spear },
  coffer: { coat: '#5a6a52', hem: 13, wide: 1.14, belly: true, sash: '#3a2a20', hat: 'gat', beard: 1, L: [12, -8, 52], R: [13, 7, 54], extra: (b, { hands }) => { b.tube([15, -5, 53], [15, 8, 53], 5, 5, paper, { group: 'ledger', k: 1, wide: 0.25, flat: true, ref: [1, 0, 0] }); b.tube(hands[1], add(hands[1], [1, 0, 10]), 0.8, 0.5, wood, { group: 'brush', k: 1 }); } },
  ricecake: { coat: '#f0e2c4', skirt: '#8a4a6a', hem: 4, sash: '#5a2f48', ribbon: '#e8b44a', hat: 'braid', woman: true, wide: 1.06, apron: '#e8e2d0', L: [12, -8, 53], R: [12, 8, 53],
    extra: (b, { cloth: c }) => { b.tube([15, 0, 52], [15, 0, 56], 9, 10, c('#b08a4c', 0.4), { group: 'sieve', k: 1, ref: [1, 0, 0] }); for (const [f, r, m] of [[12, -4, '#f6f0e2'], [17, -2, '#c9d9a0'], [12, 3, '#e8b0b8'], [17, 5, '#f6f0e2']]) b.blob([f, r, 58], [3, 3, 2.2], hex(m), { group: `cake${f}${r}`, k: 1 }); } },
  goodwife: { coat: '#b8cfd8', skirt: '#4a4f6a', hem: 4, sash: '#2f3a56', ribbon: '#c8545c', hat: 'bun', woman: true, L: [7, -8, 47], R: [6, 11, 84], extra: (b, { H, cloth: c }) => { b.blob(H(-1, 0, 16), [8.4, 8.4, 8], c('#5c3626', 0.3), { group: 'pot', k: 2 }); b.tube(H(-1, 0, 23), H(-1, 0, 26), 4.6, 5.4, c('#7a4c34', 0.3), { group: 'pot', k: 1 }); b.tube(H(-1, 0, 7), H(-1, 0, 9.6), 5.6, 6.6, c('#d9cba4', 0.3), { group: 'pad', k: 1 }); } },
  elder: { coat: '#d8d2c0', hem: 9, sash: '#6a5a44', hat: 'gat', hair: '#b8b4ac', beard: 2, sleeve: 1.3, skin: '#dcaa82', R: [13, 10, 55], extra: (b, { hands }) => b.tube(add(hands[1], [0, 0, -50]), add(hands[1], [0.6, 0, 14]), 1.2, 1.7, wood, { group: 'staff', k: 1 }) },
  // 역참과 나루
  postmaster: { coat: '#a07a3a', hem: 20, sash: '#1f3a34', hat: 'geon', beard: 1, vest: '#34506a', L: [9, -10, 47], R: [14, 8, 55], extra: (b, { hands }) => { const h = hands[1]; b.tube(add(h, [1, 0, 0]), add(h, [1, 0, 1.6]), 5, 5, [...brass], { group: 'token', k: 1, wide: 1, flat: true, ref: [0, 1, 0] }); b.tube(add(h, [0, 0, -2]), add(h, [0, 0, -12]), 0.8, 1.4, hex('#b8322a'), { group: 'tassel', k: 1 }); } },
  ferryman: { coat: '#d9d2bc', hem: 27, pants: '#b8ae94', wide: 1.12, sash: '#5a4a34', hat: 'straw', beard: 1, skin: '#c08a60', shoe: '#b89a62', L: [11, -8, 46], R: [13, 9, 60], extra: (b, { hands }) => { const h = hands[1]; b.tube(add(h, [0, 0, -56]), add(h, [0.6, 0, 26]), 1.5, 1.7, wood, { group: 'oar', k: 1 }); b.tube(add(h, [0, 0, -56]), add(h, [0, 0, -36]), 3.4, 2, hex('#a5764a'), { group: 'blade', k: 1, wide: 0.4 }); } },
  ferrymaster: { coat: '#4a7a5c', hem: 9, sash: '#17141b', hat: 'samo', beard: 1, sleeve: 1.4, trim: '#f2ead6', L: [12, -6, 51], R: [12, 6, 51], extra: (b) => b.tube([15, 0, 47], [15, 0, 66], 2.2, 2.2, paper, { group: 'scroll', k: 1 }) },
  angler: { coat: '#8a8468', hem: 27, pants: '#6a6652', sash: '#3a3a2c', hat: 'straw', hair: '#a8a49a', beard: 2, skin: '#c89468', shoe: '#b89a62', L: [10, -9, 47], R: [13, 10, 56], extra: (b, { hands, cloth: c }) => { const h = hands[1]; b.tube(add(h, [-5, 0, -8]), add(h, [16, 2, 44]), 1.2, 0.5, wood, { group: 'rod', k: 1 }); b.blob(add(hands[-1], [1, 0, -8]), [4.6, 4.6, 6], c('#a5804c', 0.4), { group: 'creel', k: 1 }); } },
  hostess: { coat: '#d98a4a', skirt: '#3f5a4a', hem: 4, sash: '#26402f', ribbon: '#efe2bf', hat: 'braid', woman: true, wide: 1.05, apron: '#d9cfb8', L: [12, -7, 54], R: [13, 7, 54], extra: (b, { cloth: c }) => { b.tube([15, 0, 53], [15, 0, 58], 5.4, 7.2, c('#7a5232', 0.3), { group: 'bowl', k: 1, ref: [1, 0, 0] }); b.blob([15, 0, 58.6], [5.6, 5.6, 1.8], hex('#e8d8b0'), { group: 'soup', k: 1 }); } },
  // 육조거리
  palaceguard: { coat: '#8a2f2a', hem: 13, wide: 1.12, sash: '#e2b04a', hat: 'jeon', felt: '#1c1a24', band: '#d9ad53', plume: '#f0f0ea', beard: 1, trim: '#e8c65a', L: [6, -11, 46], R: [13, 11, 58], extra: (b, t) => { spear(b, t); saber(b, t, '#26303e'); } },
  registrar: { coat: '#6a86a0', hem: 9, sash: '#26303e', hat: 'geon', beard: 1, sleeve: 1.35, L: [12, -7, 52], R: [13, 7, 55], extra: (b, { hands }) => { b.tube([15, -5, 52], [15, 6, 52], 5.4, 5.4, paper, { group: 'papers', k: 1, wide: 0.3, flat: true, ref: [1, 0, 0] }); b.tube(hands[1], add(hands[1], [1, 0, 11]), 0.8, 0.5, wood, { group: 'brush', k: 1 }); } },
  armyclerk: { coat: '#5a4f7a', hem: 10, sash: '#a8382c', hat: 'geon', beard: 1, sleeve: 1.2, L: [10, -9, 48], R: [13, 9, 56], extra: (b, { hands }) => { const h = hands[1]; b.tube(add(h, [0, -7, 1]), add(h, [0, 7, 1]), 2.4, 2.4, hex('#a8382c'), { group: 'case', k: 1 }); for (const s of [-1, 1]) b.tube(add(h, [0, s * 7, 1]), add(h, [0, s * 8.4, 1]), 2.8, 2.8, brass, { group: `cap${s}`, k: 1 }); } },
  censor: { coat: '#a83a3a', hem: 8, sash: '#17141b', hat: 'samo', hair: '#8d8983', beard: 2, sleeve: 1.45, trim: '#f2ead6', L: [11, -5, 50], R: [11, 5, 50], extra: (b) => b.tube([14, 0, 44], [15, 0, 67], 2.6, 2, hex('#efe2bf'), { group: 'tablet', k: 1, wide: 0.4, flat: true }) },
  candidate: { coat: '#cfe0dc', hem: 9, sash: '#3f6f6a', hat: 'gat', sleeve: 1.3, skin: '#e8bc98', L: [12, -6, 53], R: [10, 11, 48], extra: (b, t) => { b.tube(add(t.hands[-1], [2, -4, 3]), add(t.hands[-1], [2, 6, 3]), 4.4, 4.4, paper, { group: 'book', k: 1, wide: 0.25, flat: true, ref: [1, 0, 0] }); pack(b, t, '#7a8a5a'); } },
  // 훈련원
  recorder: { coat: '#3f7a72', hem: 9, sash: '#17141b', hat: 'samo', beard: 1, sleeve: 1.3, L: [12, -6, 52], R: [13, 8, 56], extra: (b, { hands }) => b.tube(add(hands[1], [1, -9, -4]), add(hands[1], [1, -9, 11]), 5.6, 5.6, paper, { group: 'sheet', k: 1, wide: 0.12, flat: true, ref: [0, 1, 0] }) },
  drillmaster: { coat: '#4f5a7a', hem: 12, sash: '#d9ad53', hat: 'topknot', hair: '#8d8983', beard: 2, trim: '#d9ad53', sleeve: 1.2, L: [12, -7, 53], R: [-3, 12, 45], extra: (b, { hands }) => { b.tube(add(hands[-1], [2, -5, 3]), add(hands[-1], [2, 6, 3]), 5, 5, hex('#2b4f7a'), { group: 'book', k: 1, wide: 0.3, flat: true, ref: [1, 0, 0] }); } },
  bowmaster: { coat: '#6f8f4c', hem: 16, sash: '#5a2a1a', hat: 'jeon', felt: '#3a3026', beard: 1, L: [14, -8, 58], R: [7, 11, 47], extra: (b, { U, hands }) => { const h = hands[-1]; for (const s of [-1, 1]) { b.tube(add(h, [0, 0, s * 2]), add(h, [4, 0, s * 13]), 1.3, 1.1, hex('#8a4a26'), { group: 'bow', k: 1 }); b.tube(add(h, [4, 0, s * 13]), add(h, [-1, 0, s * 21]), 1.1, 0.7, hex('#5a2a1a'), { group: 'bow', k: 1 }); } b.tube(add(h, [-1, 0, -21]), add(h, [-1, 0, 21]), 0.35, 0.35, paper, { group: 'string', k: 0.4 }); b.tube(U(-9, 7, 6), U(-8, -4, 32), 3, 3.4, hex('#6a3a22'), { group: 'quiver', k: 1 }); for (const r of [-1, 0, 1]) b.tube(U(-8, -4 + r * 1.6, 32), U(-7.4, -6 + r * 2, 40), 0.6, 1.2, paper, { group: `arrow${r}`, k: 0.6 }); } },
  swordmaster: { coat: '#2f3038', hem: 13, wide: 1.08, sash: '#b8322a', hat: 'band', band: '#8a2f2a', beard: 1, trim: '#a8a0b0', L: [7, -11, 46], R: [14, 9, 56], extra: (b, { hands }) => { const h = hands[1]; b.tube(add(h, [0, 0, -5]), add(h, [0, 0, 3]), 1.5, 1.5, hex('#4a1f1a'), { group: 'grip', k: 1 }); b.tube(add(h, [0, 0, 3]), add(h, [3, 0, 36]), 1.7, 0.9, steel, { group: 'blade', k: 1, wide: 0.4 }); b.tube(add(h, [0, 0, 3]), add(h, [0, 0, 4.4]), 3, 3, brass, { group: 'guard', k: 1 }); } },
  cadet: { coat: '#c9b48a', hem: 25, pants: '#8d7a5a', sash: '#8a2f2a', hat: 'band', band: '#e8e2d0', skin: '#e2b08a', L: [12, -9, 58], R: [12, 9, 62], extra: (b, { hands }) => b.tube(add(hands[1], [0, 2, 9]), add(hands[-1], [0, -3, -14]), 1.6, 1.6, wood, { group: 'staff', k: 1 }) },
  armsmith: { coat: '#5a4a40', hem: 27, pants: '#3c3630', wide: 1.2, sash: '#2a1f18', hat: 'band', band: '#3f6f9c', hair: '#6a6660', beard: 1, apron: '#4a342a', skin: '#c48a60', trim: '#7a6450', L: [13, -8, 52], R: [13, 11, 60], extra: (b, { hands }) => { b.tube(add(hands[-1], [0, -8, 0]), add(hands[-1], [4, 22, 5]), 1.4, 0.9, [...hex('#ff9a4c'), 0.6], { group: 'hot', k: 1, wide: 0.5 }); const h = hands[1]; b.tube(add(h, [0, 0, -5]), add(h, [1, 0, 12]), 1.3, 1.3, wood, { group: 'haft', k: 1 }); b.tube(add(h, [1, -5, 13]), add(h, [1, 5, 13]), 3.2, 3.2, steel, { group: 'hammer', k: 1, flat: true }); } },
};
/** 화면 아래쪽을 보고 선다 */
const FACING = { clerk: 1, herald: 1, bellman: 1, teller: 1, groom: 3, sundry: 3, armorer: 3, papers: 3, porter: 2, broker: 2,
  gatecaptain: 2, sentry: 2, coffer: 3, ricecake: 1, goodwife: 1, elder: 1, postmaster: 2, ferryman: 7, ferrymaster: 1, angler: 3, hostess: 2,
  palaceguard: 2, registrar: 2, armyclerk: 1, censor: 1, candidate: 3, recorder: 2, drillmaster: 2, bowmaster: 7, swordmaster: 1, cadet: 1, armsmith: 2 };
const WALK = {
  soldier: { coat: '#a8483a', pants: '#d9cfb8', hem: 17, sash: '#26303e', hat: 'jeon', band: '#3f6f9c', beard: 1, stride: true, still: true, L: [7, -10, 46], R: [12, 11, 58], extra: spear },
  scholar: { coat: '#eee9dc', pants: '#e2dccb', hem: 9, sash: '#6a7f9c', hat: 'gat', beard: 1, sleeve: 1.3, stride: true, L: [7, -9, 46], R: [7, 9, 46] },
  woman: { coat: '#8fb0a0', skirt: '#5a6a96', pants: '#5a6a96', hem: 3, sash: '#4a5a80', ribbon: '#c8545c', hat: 'bun', woman: true, stride: true, L: [9, -6, 50], R: [9, 6, 50] },
  carrier: { coat: '#b8a888', hem: 27, pants: '#8d8468', sash: '#5a4a34', hat: 'straw', beard: 1, shoe: '#b89a62', stride: true, L: [9, -8, 56], R: [9, 8, 56], still: true, extra: (b, t) => { pack(b, t, '#b08a4c'); b.blob(t.U(-11, 0, 42), [7, 10, 9], cloth('#c2a66c', 0.35, 5), { group: 'load', k: 2 }); } },
};

const mat = (g, w = 50) => { g.fillStyle = 'rgba(8,14,10,.35)'; g.fill(ellipse(2, 8, w, w * 0.46)); vol(g, quad([-w, 2], [0, -w * 0.48], [w, 2], [0, w * 0.52]), '#c2a66c', 3, { detail: (c) => { for (let i = 1; i < 14; i++) stroke(c, poly([[-w + (i * w) / 14, 2 - (i * w * 0.5) / 14], [(i * w) / 14, w * 0.52 - (i * w * 0.5) / 14]], false), 'rgba(80,56,28,.35)', 1); } }); };
const things = {
  matGreens0(g) { mat(g); const r = rng(31); for (const [x, y, k] of [[-26, 0, 0], [-6, -9, 1], [15, -4, 2], [-8, 9, 3], [14, 10, 0]]) { if (k === 1) for (let i = 0; i < 6; i++) vol(g, smooth([[x - 9 + i * 3, y + 5], [x - 10 + i * 3, y - 6], [x - 6 + i * 3, y - 6], [x - 6 + i * 3, y + 5]]), '#f0ebdc', 1.5); for (let i = 0; i < 16; i++) { g.fillStyle = rgb(k === 2 ? mix3([150, 60, 40], [214, 120, 60], r()) : mix3([54, 92, 36], [150, 182, 82], r())); g.fill(ellipse(x + (r() - 0.5) * 18, y - 4 - r() * 10, 4.4, 2.8, r() * 3)); } } },
  matFish0(g) { mat(g); for (let i = 0; i < 9; i++) { const x = -26 + (i % 3) * 17 + Math.floor(i / 3) * 9, y = 2 - (i % 3) * 7 + Math.floor(i / 3) * 6; vol(g, smooth([[x - 11, y], [x - 2, y - 4], [x + 8, y - 1], [x + 13, y - 5], [x + 12, y + 3], [x - 2, y + 4]]), i % 4 === 1 ? '#c89a62' : '#a5b4c0', 2); g.fillStyle = '#14100e'; g.fill(ellipse(x - 8, y - 0.6, 1, 1)); } },
  matPots0(g) { mat(g); for (const [x, y, k] of [[-20, -4, 1], [4, -8, 1.3], [24, 1, 0.9], [-6, 8, 0.8], [12, 12, 0.7]]) jar(g, x, y, k); },
  sacks0(g) { g.fillStyle = 'rgba(8,14,10,.4)'; g.fill(ellipse(4, 6, 48, 18)); for (const [x, y, k, c] of [[-20, -2, 20, '#b89a62'], [14, -6, 22, '#a5854f'], [-2, 8, 19, '#c2a66c'], [-4, -26, 18, '#b8995c']]) { vol(g, smooth([[x - k, y + 6], [x - k, y - 8], [x, y - 17], [x + k, y - 8], [x + k, y + 6], [x, y + 11]]), c, 6); stroke(g, smooth([[x - k, y - 2], [x, y + 3], [x + k, y - 2]], false), '#6a4f2c', 1.8); } },
};
export async function build() {
  const out = paintAll(CITY_THINGS, { ...things, horse0: mount(1, 0), horse1: mount(3, 0) });
  for (const [id, o] of Object.entries(FOLK)) paintPerson(out, o, FACING[id], NPC_FRAMES, (i) => npcKey(id, i));
  for (const [look, o] of Object.entries(WALK)) for (const [side, dir] of [['front', 1], ['back', 7]]) paintPerson(out, o, dir, WALK_FRAMES, (i) => walkKey(look, side, i));
  return out;
}
