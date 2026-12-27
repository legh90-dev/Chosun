/** 한양의 주민 열 명과 길을 오가는 사람, 길가의 좌판. 옷의 색과 꾸밈은 게임이 지은 것이다 */
import { CITY_THINGS, NPC_FRAMES, WALK_FRAMES, npcKey, walkKey } from '/src/assets/manifest/town.ts';
import { ellipse, mix3, poly, rng, smooth, stroke, vol } from './paint.js';
import { hex } from './organic.js';
import { quad, rgb } from './props.js';
import { jar, paintAll } from './town.js';
import { add, cloth, paintPerson } from './townsfolk.js';

const wood = hex('#7d5434'), steel = [...hex('#a7b0bc'), 0.6], brass = [...hex('#d0a24a'), 0.6], paper = hex('#f3ead2');
const pack = (b, { U, cloth: c }, color) => { b.blob(U(-12, 0, 22), [8, 12, 14], c(color, 0.3), { group: 'pack', k: 2 }); for (const s of [-1, 1]) b.tube(U(-5, s * 7, 32), U(7, s * 6, 18), 1, 1, hex('#5a3a26'), { group: `strap${s}`, k: 1 }); };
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
};
/** 화면 아래쪽을 보고 선다 */
const FACING = { clerk: 1, herald: 1, bellman: 1, teller: 1, groom: 3, sundry: 3, armorer: 3, papers: 3, porter: 2, broker: 2 };
const WALK = {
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
  const out = paintAll(CITY_THINGS, things);
  for (const [id, o] of Object.entries(FOLK)) paintPerson(out, o, FACING[id], NPC_FRAMES, (i) => npcKey(id, i));
  for (const [look, o] of Object.entries(WALK)) for (const [side, dir] of [['front', 1], ['back', 7]]) paintPerson(out, o, dir, WALK_FRAMES, (i) => walkKey(look, side, i));
  return out;
}
