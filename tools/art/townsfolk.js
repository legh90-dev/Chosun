/** 청운마을의 작은 물건과 주민 여덟 명. 주민은 산적과 같은 몸 그리는 도구로 그린다 */
import { NPC_FRAMES, TOWN_THINGS, npcKey } from '/src/assets/manifest/town.ts';
import { joint, sin, cos, PI, abs, max, stroke, smooth, ellipse, poly, renderFrame, FRAME, SS } from './paint.js';
import { renderOrganic, hex, mixc, noise, ss } from './organic.js';
import { paintAll } from './town.js';

const add = (a, b) => a.map((v, i) => v + b[i]);
const mid = (a, b, t) => a.map((v, i) => v + (b[i] - a[i]) * t);
const cloth = (h, dirt = 0.15, seed = 0) => { const c = hex(h), d = c.map((v) => v * 0.62); return (s) => mixc(mixc(c, d, dirt * noise(s.u * 5 + seed, s.ang * 1.6 + seed)), c.map((v) => v * 1.14), (noise(s.u * 40, s.ang * 9) - 0.4) * 0.3); };
const folds = (n, amp, seed = 0) => (t, a) => amp * (sin(a * n + seed) * 0.6 + sin(a * (n * 0.5 + 0.7) + seed * 2.3) * 0.4) * (0.25 + 0.75 * t);
const HIP = 43;

/**
 * 한 사람. coat는 저고리나 도포, hem은 자락이 끝나는 높이, skirt가 있으면 치마를 입는다.
 * stride가 있으면 걷는다.
 * hat: gat 갓, jeon 군사의 털벙거지, geon 서리의 두건, samo 관원의 사모, topknot 상투와 망건, bun 쪽 찐 머리, straw 패랭이, band 두건. beard 0 없음, 1 수염, 2 긴 흰 수염
 */
export function person(o) {
  return (body, { phase }) => {
    const b = sin(phase), skin = hex(o.skin ?? '#e0b08a'), coat = cloth(o.coat, 0.2, 2), pants = cloth(o.pants ?? '#cfc5ae', 0.25, 7), trim = o.trim ?? '#f2ead6';
    const up = b * 0.5, w = o.wide ?? 1, U = (f, r, u) => [f + u * 0.03, r * w, HIP + u + (u > 12 ? up : 0)];
    body.tilt = { pitch: 0, roll: 0, pivot: HIP, off: [0, 0, 0] };
    for (const s of [-1, 1]) {
      const top = [0, s * 4.4, HIP - 1], go = o.stride ? sin(phase) * s * (o.hem < 20 ? 0.55 : 1) : 0, rise = o.stride ? max(0, cos(phase) * s) * 4 : 0, ft = [s * (o.stride ? 0 : 1.5) + go * 9, s * (o.stride ? 4.6 : 6), rise], [kn, an] = joint(top, [ft[0] - 1, ft[1], 5.6 + rise], 19, 18.4, [1, s * 0.2, 0]), long = o.skirt || (o.hem ?? 26) < 20;
      body.tube(top, kn, long ? 3 : 4.6, long ? 2.6 : 4.6, pants, { group: 'leg', k: 5, disp: folds(5, 0.4, s) }); body.tube(kn, an, long ? 2.8 : 4.9, long ? 2.4 : 2.9, pants, { group: 'leg', k: 4, disp: folds(6, 0.3, s) });
      body.tube([an[0] - 1.6, an[1], 2.4 + rise], [ft[0] + 5, ft[1] + s * 0.5, 2 + rise], 2.4, 2.2, hex(o.shoe ?? '#2a2422'), { group: `shoe${s}`, k: 1.5, wide: 1.1 });
    }
    const ap = o.apron && cloth(o.apron, 0.3, 3), front = (base, w1, t1 = 1) => (x) => { const e = abs(x.ang) - w1; return !ap || e > 0 || x.t > t1 ? base(x) : e > -0.08 || x.t > t1 - 0.04 ? ap(x).map((v) => v * 0.62) : ap(x); };
    const hem = o.hem ?? 26, low = front(o.skirt ? cloth(o.skirt, 0.18, 5) : coat, 0.85, 0.72), flare = o.skirt ? 15.5 : 11.5;
    body.tube(U(0, 0, o.skirt ? 13 : 9), [0, 0, hem], 7.2 * w, flare, low, { group: 'skirt', k: 4, wide: 1.15, ref: [1, 0, 0], disp: (t, a) => folds(o.skirt ? 11 : 7, o.skirt ? 1.1 : 0.9, 1.2)(t, a) - (!o.skirt && abs(a) < 0.16 ? 1.2 * t : 0) });
    body.tube(U(0, 0, 10), U(0.2, 0, 24), 7.7 * w, 9 * w, o.skirt ? coat : front(coat, 0.7), { group: 'coat', k: 5, wide: 1.2, ref: [1, 0, 0] });
    body.tube(U(-0.2, -7, 28.4), U(-0.2, 7, 28.4), 5.3, 5.3, coat, { group: 'coat', k: 5, ref: [1, 0, 0] });
    if (o.belly) body.blob(U(3, 0, 13), [7.4, 8.8, 8], coat, { group: 'coat', k: 6 });
    const nf = [1, 0, 0.1], collar = (pts, width) => body.mark(pts, (g, q) => { stroke(g, smooth(q, false), 'rgba(40,28,20,.55)', width + 0.9); stroke(g, smooth(q, false), trim, width); }, { normal: nf, slack: 6 });
    collar([U(4, -4.4, 32), U(8.4, -1.4, 27), U(9.6, 2.4, 21), U(9, 4.4, 15)], 2); collar([U(4, 4.4, 32), U(8.4, 1.8, 27), U(9.4, -0.2, 23.6)], 1.8);
    if (o.vest) { const v = cloth(o.vest, 0.3, 9); body.tube(U(-0.6, 0, 9), U(-0.6, 0, 26), 8.6 * w, 9.8 * w, v, { group: 'vest', k: 4, wide: 1.2, ref: [1, 0, 0], disp: (t, a) => (abs(a) < 0.62 ? -6 : 0) }); }
    const sash = cloth(o.sash ?? '#7a5a3a', 0.3, 4); body.tube(U(0, 0, o.skirt ? 18 : 8), U(0, 0, o.skirt ? 21 : 11), 8.7 * w, 8.7 * w, sash, { group: 'sash', k: 1, wide: 1.18, ref: [1, 0, 0], flat: true });
    if (!o.skirt || o.ribbon) { const kn = U(9.2, -2.6, o.skirt ? 22 : 9.4), c = cloth(o.ribbon ?? o.sash ?? '#7a5a3a', 0.2, 4); body.blob(kn, [1.7, 1.9, 1.6], c, { group: 'knot', k: 1.4 }).tube(kn, add(kn, [1, -1.2, -11]), 1.2, 1.7, c, { group: 'knot', k: 1, wide: 0.45 }).tube(kn, add(kn, [1.2, 1.4, -9]), 1.2, 1.6, c, { group: 'knot', k: 1, wide: 0.45 }); }
    const hands = {};
    for (const [s, h0] of [[-1, o.L ?? [9, -9, 50]], [1, o.R ?? [9, 9, 50]]]) {
      const hand = add(h0, [o.stride && !o.still ? -sin(phase) * s * 6 : 0, 0, up * 1.4]), sh = U(0, s * 10, 28), [el, h] = joint(sh, hand, 14.6, 13.6, [-0.5, s * 0.6, -0.65]), big = o.sleeve ?? 1;
      body.tube(sh, el, 4.9, 4.7 * big, coat, { group: `arm${s}`, k: 4, disp: folds(5, 0.35, s) }); body.tube(el, mid(el, h, 0.86), 4.7 * big, 4.3 * big, coat, { group: `arm${s}`, k: 4, disp: folds(5, 0.5, s) });
      body.tube(mid(el, h, 0.8), mid(el, h, 0.9), 4.4 * big, 4.5 * big, hex(trim), { group: `cuff${s}`, k: 1, flat: true });
      body.blob(h, [2.7, 2.3, 2.7], skin, { group: `hand${s}`, k: 1.6 }); hands[s] = h;
    }
    // 머리
    const hd = U(1.5, 0, 40.2), H = (f, r, u) => add(hd, [f, r, u]), hair = hex(o.hair ?? '#1d1512'), hm = (x) => mixc(hair, hair.map((v) => v + 0.14), noise(x.ang * 9, x.u * 2) * 0.7), k = o.woman ? 0.94 : 1;
    body.tube(U(0.4, 0, 31), H(-1.4, 0, -4), 3.4 * k, 3.1 * k, skin, { group: 'head', k: 3 }); body.blob(H(-0.4, 0, 1.4), [6.2 * k, 5.6 * k, 6.3 * k], skin, { group: 'head', k: 3 }); body.blob(H(1.4, 0, -3.3), [4.4 * k, 4.1 * k, 3.9 * k], skin, { group: 'head', k: 3 }); body.tube(H(5.3 * k, 0, 1.4), H(6.6 * k, 0, -0.9), 0.8, 1.2, mixc(skin, hex('#b0623e'), 0.3), { group: 'head', k: 1.6 });
    for (const s of [-1, 1]) {
      body.blob(H(4.4, s * 2.7, -0.9), [1.9, 1.9, 1.5], mixc(skin, hex(o.woman ? '#e07a6a' : '#b86a48'), 0.3), { group: 'head', k: 2 }); body.blob(H(-0.8, s * 5.7, -0.2), [1.4, 0.8, 1.9], skin, { group: 'head', k: 1 });
      const nz = [1, s * 0.45, 0];
      body.mark([H(5.6 * k, s * 2.4, 1), H(5.2 * k, s * 1.3, 0.9), H(4.8 * k, s * 3.7, 1.1)], (g, [q, p, r]) => { const e = max(0.7, abs(p[0] - r[0]) * 0.5); g.fillStyle = '#f7efe2'; g.fill(ellipse(q[0], q[1], e, 0.8)); g.fillStyle = '#1a0e0a'; g.fill(ellipse(q[0], q[1], 0.75, 0.8)); stroke(g, poly([[p[0], p[1] - 0.5], [q[0], q[1] - 0.85], [r[0], r[1] - 0.5]], false), '#1a0e0a', o.woman ? 0.7 : 0.55); }, { normal: nz, slack: 2.6 });
      body.mark([H(5.9 * k, s * 1.2, 2.7), H(5.5 * k, s * 2.7, 3.2), H(4.5 * k, s * 4.2, 2.7)], (g, q) => stroke(g, smooth(q, false), `rgb(${hair.map((v) => (v * 255) | 0)})`, o.woman ? 0.8 : 1.2), { normal: nz, slack: 2.6 });
    }
    body.mark([H(5.8 * k, -1.5, -3.4), H(6, 0, -3.8), H(5.8 * k, 1.5, -3.4)], (g, q) => stroke(g, smooth(q, false), o.woman ? '#b83a34' : '#7a3426', o.woman ? 1.2 : 0.9), { normal: [1, 0, 0], slack: 2.6 });
    if (o.beard) { const long = o.beard > 1, fur = (n, len) => [{ n, len, flow: [0.12, 0, -1], lift: 0.3, tint: 0.4, w: 0.7, mess: 0.5, color: hair }]; body.blob(H(1.9, 0, -5.4), [3.9, 3.6, 2.2], hm, { group: 'beard', k: 1, fur: fur(190, long ? 9 : 3.6) }); for (const s of [-1, 1]) body.tube(H(5.6, s * 0.5, -2.3), H(4.4, s * 3, -3.7), 0.75, 0.5, hm, { group: 'beard', k: 1, fur: fur(30, long ? 4 : 1.6) }); }
    // 머리 모양과 쓰개
    body.blob(H(-1.4, 0, 3.4), [6.7 * k, 6.1 * k, 5.3 * k], hm, { group: 'hair', k: 2 }); body.blob(H(-3.8, 0, 0), [3.5, 5.2 * k, 4.6], hm, { group: 'hair', k: 2 });
    if (o.hat === 'bun') { body.blob(H(-6.8, 0, -3), [3, 4, 3], hm, { group: 'hair', k: 1.5 }); body.tube(H(-6.8, -6, -2.6), H(-6.8, 6, -2.6), 0.6, 0.8, [...hex('#e0b64c'), 0.5], { group: 'pin', k: 1 }); }
    if (o.hat === 'braid') { body.tube(H(0.6, -4.6, 6.4), H(0.6, 4.6, 6.4), 2.4, 2.4, hm, { group: 'hair', k: 2 }); body.tube(H(-2, -7, 5.4), H(-2, 7, 5.4), 3, 3, hm, { group: 'hair', k: 2 }); body.blob(H(1.6, 5, 7.6), [1.3, 1.3, 1.3], hex('#c8343a'), { group: 'pin', k: 1 }); }
    if (o.hat === 'topknot' || o.hat === 'band') { body.tube(H(-1, 0, 8), H(-1.4, 0, 11.6), 1.9, 2.5, hm, { group: 'bun', k: 2 }); body.tube(H(-0.6, 0, 3), H(-0.9, 0, o.hat === 'band' ? 6 : 4.8), 7 * k, 6.8 * k, cloth(o.hat === 'band' ? o.band : '#17131a', 0.2), { group: 'band', k: 1, flat: true, wide: 0.93, ref: [1, 0, 0] }); }
    if (o.hat === 'gat' || o.hat === 'straw') {
      const c = o.hat === 'gat' ? [...hex('#1b1920'), 0.35] : cloth('#c2a05e', 0.4, 6);
      body.tube(H(-1.2, 0, 6.6), H(-1.5, 0, 7.4), 12.4, 11.8, c, { group: 'brim', k: 0.5, flat: true, ref: [1, 0, 0] }); body.tube(H(-1.5, 0, 7.4), H(-4, 0, o.hat === 'gat' ? 16 : 12), 5.7, o.hat === 'gat' ? 4.9 : 4, c, { group: 'crown', k: 0.5, flat: true, ref: [1, 0, 0] });
      for (const s of [-1, 1]) body.mark([H(0.6, s * 5.9, 5), H(2.4, s * 4.9, -2.6), H(3.6, s * 1, -7.4)], (g, q) => stroke(g, smooth(q, false), o.hat === 'gat' ? '#2a2630' : '#8a2f2a', 0.8), { normal: [1, s * 0.4, 0], slack: 5 });
      if (o.hat === 'straw') for (const s of [-1, 1]) body.blob(H(-0.5, s * 6.4, 9.4), [2, 2, 2], hex('#f3ede0'), { group: `cotton${s}`, k: 1 });
    }
    if (o.hat === 'jeon') { const c = cloth(o.felt ?? '#2a2430', 0.3, 6); body.tube(H(-0.8, 0, 5.2), H(-1, 0, 6.2), 10.4, 10, c, { group: 'brim', k: 0.5, flat: true, ref: [1, 0, 0] }); body.blob(H(-1.2, 0, 7.4), [6.4, 6, 5.6], c, { group: 'crown', k: 1 }); body.tube(H(-1, 0, 6), H(-1.1, 0, 7.6), 6.9, 6.7, cloth(o.band ?? '#a8382c', 0.2), { group: 'hatband', k: 0.6, flat: true, ref: [1, 0, 0] }); body.tube(H(-1.4, 0, 12), H(-4.5, 0, 17.5), 1.3, 2.4, hex(o.plume ?? '#c8343a'), { group: 'plume', k: 1 }); }
    if (o.hat === 'geon' || o.hat === 'samo') { const c = cloth('#17141b', 0.15, 6); body.tube(H(-0.8, 0, 3.4), H(-1.2, 0, 9), 6.7 * k, 6.2 * k, c, { group: 'crown', k: 1, flat: true, ref: [1, 0, 0] }); body.tube(H(-2.6, 0, 8), H(-3.2, 0, 13), 4.8 * k, 4.2 * k, c, { group: 'crown', k: 1, flat: true, ref: [1, 0, 0] }); if (o.hat === 'samo') for (const s of [-1, 1]) body.tube(H(-4.6, s * 5, 5), H(-5, s * 13, 4.4), 2, 1.7, c, { group: `wing${s}`, k: 0.6, wide: 0.24, flat: true, ref: [0, 0, 1] }); }
    o.extra?.(body, { U, H, hands, cloth, up });
  };
}
/** 사람 하나를 dir 쪽을 보고 선 n칸으로 그려 out에 담는다 */
export function paintPerson(out, o, dir, n, key) {
  const size = 138 * 1.5;
  for (let i = 0; i < n; i++) {
    const actor = { pose: person(o), render: (a, d, info) => renderOrganic(a, d, { ...info, phase: (i / n) * PI * 2 }), scale: 1.02, rim: 'rgba(255,232,200,.3)' };
    const big = renderFrame(actor, dir, 0, 'body'), c = Object.assign(document.createElement('canvas'), { width: size, height: size }), g = c.getContext('2d');
    g.imageSmoothingQuality = 'high'; g.drawImage(big, 0, 0, FRAME * SS, FRAME * SS, 0, 0, size, size); out[key(i)] = c;
  }
}
export { add, cloth };
const wood = hex('#7d5434'), steel = [...hex('#a7b0bc'), 0.6];
/** 이장, 보따리상, 대장장이, 잡화상, 창고지기, 무공 사범, 역졸, 주모 */
const FOLK = {
  board: { coat: '#e6e0d0', hem: 12, sash: '#5a6a86', hat: 'gat', hair: '#8d8983', beard: 2, sleeve: 1.35, skin: '#e2b48e', R: [13, 10, 56], extra: (b, { hands }) => b.tube(add(hands[1], [0, 0, -50]), add(hands[1], [0.6, 0, 16]), 1.2, 1.5, wood, { group: 'staff', k: 1 }) },
  pedlar: { coat: '#b9a67c', hem: 27, pants: '#8d8468', sash: '#7a2f3a', hat: 'straw', beard: 1, vest: '#5d6b52', shoe: '#b89a62', L: [8, -9, 60], R: [15, 10, 58],
    extra: (b, { U, hands, cloth: c }) => { b.blob(U(-12, 0, 22), [8, 12, 13], c('#8a5a86', 0.3), { group: 'pack', k: 2 }); b.blob(U(-11, 0, 38), [6, 9.5, 5.4], c('#c08a3a', 0.3), { group: 'pack2', k: 2 }); for (const s of [-1, 1]) b.tube(U(-5, s * 7, 32), U(7, s * 6, 18), 1, 1, hex('#5a3a26'), { group: `strap${s}`, k: 1 }); b.blob(add(hands[1], [3, 0, 3]), [3, 3, 4], [...hex('#d9b25a'), 0.5], { group: 'ware', k: 1 }); } },
  smith: { coat: '#6f5440', hem: 27, pants: '#4a4038', wide: 1.18, sash: '#3a2a20', hat: 'band', band: '#a8382c', beard: 1, apron: '#3c2c24', skin: '#cc9268', trim: '#8a6a4a', L: [9, -12, 48], R: [14, 12, 60],
    extra: (b, { hands }) => { const h = hands[1]; b.tube(add(h, [-1, 0, -8]), add(h, [1.5, 0, 15]), 1.3, 1.3, wood, { group: 'haft', k: 1 }); b.tube(add(h, [1.5, -7, 16]), add(h, [1.5, 7, 16]), 4, 4, steel, { group: 'hammer', k: 1, flat: true }); } },
  grocer: { coat: '#e8c46a', skirt: '#4f7d5a', hem: 5, sash: '#3f6448', ribbon: '#b8322a', hat: 'bun', woman: true, skin: '#dcae88', apron: '#efe6d2', L: [12, -7, 54], R: [12, 7, 54], wide: 1.05,
    extra: (b, { cloth: c }) => { b.tube([15, 0, 53], [15, 0, 58], 7, 9, c('#a5804c', 0.4), { group: 'basket', k: 1, ref: [1, 0, 0] }); for (const [f, r, m] of [[13, -4, '#c23a32'], [17, 0, '#3c6fb0'], [13, 4, '#5a8a4a']]) b.blob([f, r, 60], [2.6, 2.6, 3.4], [...hex(m), 0.5], { group: `m${r}`, k: 1 }); } },
  keeper: { coat: '#50627e', hem: 18, wide: 1.2, belly: true, sash: '#2a2c36', hat: 'gat', beard: 1, skin: '#e0ab82', L: [10, -11, 48], R: [15, 7, 54],
    extra: (b, { hands }) => { const h = add(hands[1], [2, 0, -3]); b.tube(add(h, [0, -3, 0]), add(h, [0, 3, 0]), 0.8, 0.8, steel, { group: 'ring', k: 1 }); for (const r of [-2.4, 0, 2.4]) b.tube(add(h, [0, r, 0]), add(h, [0.6, r * 1.6, -9]), 0.8, 1.1, [...hex('#d0a24a'), 0.6], { group: `key${r}`, k: 1 }); } },
  master: { coat: '#2f3a4c', hem: 11, sash: '#a8382c', hat: 'topknot', hair: '#dcd8d0', beard: 2, trim: '#d9ad53', sleeve: 1.25, skin: '#dca67c', L: [9, -10, 46], R: [-3, 12, 44],
    extra: (b, { U }) => { b.tube(U(-10, 6, 6), U(-7, -8, 40), 1.6, 1.6, hex('#3a1c18'), { group: 'sword', k: 1 }); b.tube(U(-7, -8, 40), U(-6, -11, 49), 1.5, 1.7, [...hex('#d0a24a'), 0.5], { group: 'hilt', k: 1 }); } },
  station: { coat: '#a8382c', hem: 24, pants: '#e2d9c2', sash: '#1f3a34', hat: 'straw', vest: '#1f2f44', shoe: '#2a2422', L: [10, -10, 47], R: [11, 14, 62],
    extra: (b, { hands, cloth: c }) => { const h = hands[1]; b.tube(add(h, [0, 0, -46]), add(h, [0, 0, 40]), 1.1, 1.1, wood, { group: 'pole', k: 1 }); b.tube(add(h, [0, 1, 37]), add(h, [1, 17, 33]), 7.5, 6.5, c('#e8c65a', 0.2), { group: 'flag', k: 1, wide: 0.14, flat: true, ref: [0, 0, 1] }); } },
  inn: { coat: '#c8545c', skirt: '#3d4f86', hem: 4, sash: '#2c3a66', ribbon: '#e8c46a', hat: 'braid', woman: true, skin: '#e2b592', trim: '#f6efe0', L: [12, -8, 53], R: [13, 7, 53],
    extra: (b, { cloth: c }) => { b.tube([14, -7, 55], [14, 7, 55], 5.5, 5.5, c('#6b3a26', 0.2), { group: 'tray', k: 1, wide: 0.3, ref: [1, 0, 0] }); b.tube([14, -3, 56], [14, -3, 63], 2.8, 1.6, [...hex('#e6e2d4'), 0.6], { group: 'bottle', k: 1 }); b.tube([14, 3.6, 56], [14, 3.6, 59], 2, 2.6, [...hex('#e6e2d4'), 0.6], { group: 'cup', k: 1, flat: true }); } },
};
/** 화면 아래쪽을 보고 선다. 오른쪽 아래(1), 아래(2), 왼쪽 아래(3) */
const FACING = { board: 2, pedlar: 2, smith: 3, grocer: 2, keeper: 3, master: 2, station: 1, inn: 1 };
export async function build() {
  const out = paintAll(TOWN_THINGS);
  for (const [id, o] of Object.entries(FOLK)) paintPerson(out, o, FACING[id], NPC_FRAMES, (i) => npcKey(id, i));
  void ss; return out;
}
