/** 광화문과 궁성, 관청, 훈련원의 활터. 근거와 지어낸 부분은 docs/HANYANG_EXPANSION.md에 밝혔다 */
import { GWANA_ART } from '/src/assets/manifest/town.ts';
import { I, bark, pillar, planks, quad, rgb } from './props.js';
import { capsule, ellipse, lerp, mix3, poly, rng, smooth, stroke, vol } from './paint.js';
import { GRN, HALL, RED, WOOD, base, paintAll, smithy, tiled, wall } from './town.js';
import { arch, damWall, masonry, parapet, plaque, twoStorey } from './gatehouse.js';
import { hang } from './hanyang.js';

/** 광화문: 무지개문 셋을 낸 석축 위의 두 층 문루. 앞면 세 칸. 문은 닫혀 있다 */
const gwanghwamun = (g) => {
  const r = rng(301), sx = 4.45, sy = 2.35, H = 112;
  g.fillStyle = 'rgba(6,10,8,.42)'; g.fill(quad(I(-sx, -sy), I(sx + 0.7, -sy), I(sx + 0.7, sy + 0.5), I(-sx, sy + 0.5)));
  const tone = [[206, 198, 180], [166, 158, 144]];
  masonry(g, r, [-sx, sy], [sx, sy], 0, H, 0.98, { rows: 7, size: 0.84, tone }); masonry(g, r, [sx, sy], [sx, -sy], 0, H, 0.64, { rows: 7, size: 0.84, tone });
  for (const [u, w, h] of [[-2.7, 0.8, 74], [2.7, 0.8, 74], [0, 1.02, 88]]) arch(g, r, sy, u, w, h, true);
  g.fillStyle = '#a09a88'; g.fill(quad(I(-sx, -sy, H), I(sx, -sy, H), I(sx, sy, H), I(-sx, sy, H)));
  parapet(g, r, [-sx, -sy], [sx, -sy], H, 0.7, 7, 18); parapet(g, r, [-sx, sy], [-sx, -sy], H, 0.6, 3, 18);
  g.fillStyle = 'rgba(8,8,12,.35)'; g.fill(quad(I(-3.5, -1.4, H), I(4, -1.4, H), I(4, 1.8, H), I(-3.5, 1.8, H)));
  const f = twoStorey(g, r, { sx: 3.45, sy: 1.45, z: H + 4, bays: [3, 2], low: 'red', high: 'door', rise: 98 });
  plaque(g, I(0, f.uy + 0.14, f.z3 - 16), '光化門', { size: 18 });
  parapet(g, r, [-sx, sy], [sx, sy], H, 1, 9, 18); parapet(g, r, [sx, sy], [sx, -sy], H, 0.66, 5, 18);
};
/** 담 너머로 보이는 궁 안의 전각 */
const jeongak = (g) => {
  const r = rng(302); base(g, r, 3.5, 2.4, 26);
  twoStorey(g, r, { sx: 3, sy: 1.9, z: 26, bays: [5, 3], low: 'door', high: 'window', rise: 108, floor: 66 });
};
/** 관청의 본채. 가운데는 트인 마루, 양옆은 방이다 */
const cheong = (g) => {
  const r = rng(303), { sx, sy } = HALL, zb = 20, zt = 98;
  base(g, r, sx + 0.25, sy + 0.25, zb);
  wall(g, r, [-sx, sy - 0.5], [sx, sy - 0.5], zb, zt, 0.94, ['window', 'dark', 'dark', 'dark', 'window'], WOOD); wall(g, r, [sx, sy - 0.5], [sx, -sy], zb, zt, 0.6, ['wall', 'window', 'wall'], WOOD);
  planks(g, r, I(-sx, sy - 0.5, zb + 3), I(sx, sy - 0.5, zb + 3), I(sx, sy + 0.2, zb + 3), I(-sx, sy + 0.2, zb + 3), 20, [160, 114, 72]);
  // 안에 놓인 병풍과 책상
  for (let i = 0; i < 6; i++) { const a = I(-0.75 + i * 0.25, sy - 0.46, zb + 8), b = I(-0.5 + i * 0.25, sy - 0.46, zb + 8); vol(g, quad(a, b, [b[0], b[1] - 34], [a[0], a[1] - 34]), i % 2 ? '#d9cba4' : '#e8dcb8', 2); stroke(g, smooth([[a[0] + 2, a[1] - 8], [a[0] + 6, a[1] - 18 - (i % 3) * 3], [b[0] - 2, b[1] - 10]], false), '#5d6f5a', 1.6); }
  for (const x of [-sx, -1.26, -0.42, 0.42, 1.26, sx]) pillar(g, x, sy + 0.1, zb, zt + 2, 5, '#7c3a28');
  vol(g, quad(I(-sx, sy + 0.1, zt - 9), I(sx, sy + 0.1, zt - 9), I(sx, sy + 0.1, zt + 6), I(-sx, sy + 0.1, zt + 6)), '#5d6a50', 4);
  for (let i = 0; i < 4; i++) vol(g, quad(I(-0.6, sy + 0.25 + i * 0.13, zb - i * 5), I(0.6, sy + 0.25 + i * 0.13, zb - i * 5), I(0.6, sy + 0.4 + i * 0.13, zb - i * 5 - 1), I(-0.6, sy + 0.4 + i * 0.13, zb - i * 5 - 1)), '#a59e8c', 2);
  tiled(g, r, sx, sy, 0.66, zt + 2, 86, 1.4, { lift: 17 });
};
/** 사청: 활 쏘는 이를 내려다보는 벽 없는 대청 */
const sacheong = (g) => {
  const r = rng(304), { sx, sy } = HALL, zb = 26, zt = 104;
  base(g, r, sx + 0.25, sy + 0.25, zb);
  wall(g, r, [-sx, -0.6], [sx, -0.6], zb, zt, 0.5, ['red', 'red', 'red', 'red', 'red'], '#5c2018');
  planks(g, r, I(-sx, -0.6, zb + 3), I(sx, -0.6, zb + 3), I(sx, sy + 0.2, zb + 3), I(-sx, sy + 0.2, zb + 3), 20, [166, 120, 76]);
  // 활을 건 시렁
  for (const u of [-1.5, -1.1, -0.7, 0.7, 1.1, 1.5]) { const p = I(u, -0.5, zb + 20); stroke(g, smooth([[p[0] - 3, p[1]], [p[0] - 11, p[1] - 18], [p[0] - 3, p[1] - 38]], false), '#8a4a26', 3.2); stroke(g, poly([[p[0] - 3, p[1]], [p[0] - 3, p[1] - 38]], false), '#efe6d2', 0.9); }
  for (const x of [-sx, -0.7, 0.7, sx]) pillar(g, x, 0.7, zb, zt, 4.6, '#6e241c'); for (const y of [0.7]) pillar(g, sx, y, zb, zt, 5, '#6e241c');
  for (const x of [-sx, -0.7, 0.7, sx]) pillar(g, x, sy + 0.1, zb, zt + 2, 5.6, RED);
  vol(g, quad(I(-sx, sy + 0.1, zt - 10), I(sx, sy + 0.1, zt - 10), I(sx, sy + 0.1, zt + 6), I(-sx, sy + 0.1, zt + 6)), GRN, 4); vol(g, quad(I(sx, sy + 0.1, zt - 10), I(sx, -sy, zt - 10), I(sx, -sy, zt + 6), I(sx, sy + 0.1, zt + 6)), '#1f4a3e', 4);
  for (let i = 0; i < 16; i++) { const c = I(lerp(-sx, sx, (i + 0.5) / 16), sy + 0.1, zt - 2); g.fillStyle = ['#c8463a', '#e2b04a', '#4a7fb5'][i % 3]; g.fill(ellipse(c[0], c[1], 3.2, 3.6)); }
  for (let i = 0; i < 5; i++) vol(g, quad(I(-0.6, sy + 0.25 + i * 0.13, zb - i * 5), I(0.6, sy + 0.25 + i * 0.13, zb - i * 5), I(0.6, sy + 0.4 + i * 0.13, zb - i * 5 - 1), I(-0.6, sy + 0.4 + i * 0.13, zb - i * 5 - 1)), '#a59e8c', 2);
  tiled(g, r, sx, sy, 0.7, zt + 2, 92, 1.3, { lift: 20 });
};
/** 큰길 서쪽 관청의 대문. 동쪽을 본다 */
const gwanmun = hang(305, false, { bays: ['wall', 'red', 'wall'], goods: (g, r, P, zb) => {
  for (const s of [-1, 1]) { const D = 1.44, path = quad(P(0, D, zb), P(s * 0.46, D, zb), P(s * 0.46, D, zb + 60), P(0, D, zb + 60)); vol(g, path, '#8a3a2a', 3); for (const z of [14, 46]) stroke(g, poly([P(0, D, zb + z), P(s * 0.46, D, zb + z)], false), '#3a1610', 3); const c = P(s * 0.12, D, zb + 32); vol(g, ellipse(c[0], c[1], 3, 3.6), '#c9a24a', 1.4); }
  for (const u of [-1, 0, 1]) void [u, r];
} });
const things = {
  // 과녁: 가죽을 씌운 네모난 틀. 무늬는 지은 것이다
  gwanyeok0(g) { const r = rng(311); g.fillStyle = 'rgba(8,14,10,.4)'; g.fill(ellipse(2, 4, 44, 14)); for (const x of [-30, 30]) bark(g, r, [[x, 6 + x * 0.24, 4], [x, -92 + x * 0.24, 3.4]], '#6b4730'); const Q = (u, v) => [u, v + u * 0.4]; vol(g, quad(Q(-32, -16), Q(32, -16), Q(32, -88), Q(-32, -88)), '#d9c08a', 5, { detail: (c) => { for (let i = 0; i < 60; i++) { const q = Q((r() - 0.5) * 62, -18 - r() * 68); c.fillStyle = 'rgba(110,78,40,.18)'; c.fill(ellipse(q[0], q[1], 3, 2)); } } }); vol(g, quad(Q(-20, -30), Q(20, -30), Q(20, -74), Q(-20, -74)), '#2c2624', 3); vol(g, quad(Q(-9, -42), Q(9, -42), Q(9, -62), Q(-9, -62)), '#b8382c', 2); for (const [u, v] of [[-4, -54], [12, -40], [-24, -66]]) { const p = Q(u, v); stroke(g, poly([p, [p[0] - 14, p[1] + 9]], false), '#e8d8b0', 2); stroke(g, poly([[p[0] - 11, p[1] + 7], [p[0] - 16, p[1] + 10]], false), '#f4f0e6', 4); } },
  // 허수아비
  heosu0(g) { const r = rng(312); g.fillStyle = 'rgba(8,14,10,.4)'; g.fill(ellipse(2, 3, 24, 8)); bark(g, r, [[0, 4, 4], [0, -70, 3.6]], '#6b4730'); bark(g, r, [[-30, -56, 3], [30, -46, 3]], '#7d5434'); vol(g, smooth([[-15, -14], [-18, -40], [-12, -62], [12, -60], [17, -38], [15, -12], [0, -7]]), '#c2a05e', 6, { detail: (c) => { for (let i = 0; i < 70; i++) { const x = (r() - 0.5) * 34; stroke(c, poly([[x, -62 + r() * 20], [x * 1.06, -30 + r() * 20]], false), r() < 0.5 ? 'rgba(90,62,28,.45)' : 'rgba(240,214,150,.5)', 1); } } }); for (const y of [-46, -24]) stroke(g, smooth([[-17, y], [0, y + 5], [17, y + 2]], false), '#7a5a30', 3.4); vol(g, ellipse(0, -76, 12, 13), '#d2b272', 5); stroke(g, smooth([[-12, -70], [0, -66], [12, -69]], false), '#8a3a2a', 3); for (const s of [-1, 1]) for (let i = 0; i < 6; i++) stroke(g, poly([[s * 28, -51 - s * 5], [s * (34 + r() * 5), -56 - s * 5 + i * 3.4]], false), '#c2a05e', 1.8); },
  // 칼을 익히는 나무 기둥
  mokin0(g) { const r = rng(313); g.fillStyle = 'rgba(8,14,10,.4)'; g.fill(ellipse(2, 3, 20, 8)); bark(g, r, [[0, 3, 10], [0, -74, 9]], '#8a5c38'); vol(g, ellipse(0, -75, 9, 4.4), '#b98a58', 2); for (const y of [-58, -34]) { vol(g, capsule([-11, y - 2], [11, y + 3], 5, 5), '#c2a66c', 3); for (let i = 0; i < 6; i++) stroke(g, poly([[-10 + i * 4, y - 6], [-8 + i * 4, y + 6]], false), 'rgba(90,62,28,.5)', 1); } bark(g, r, [[2, -46, 3.4], [28, -50, 2.8]], '#7d5434'); bark(g, r, [[-2, -46, 3.4], [-26, -38, 2.8]], '#7d5434'); for (let i = 0; i < 7; i++) { const y = -14 - r() * 52; stroke(g, poly([[-7, y], [5, y + 6]], false), 'rgba(40,20,10,.55)', 1.4); } },
  // 군기
  gungi0(g) { flag(g, '#b8382c', '#e8c65a'); }, gungi1(g) { flag(g, '#2f5f9a', '#f0e6cc'); },
};
const flag = (g, c, edge) => { g.fillStyle = 'rgba(8,14,10,.35)'; g.fill(ellipse(0, 2, 14, 5)); vol(g, poly([[-9, 3], [9, 3], [6, -10], [-6, -10]]), '#8d8675', 3); stroke(g, poly([[0, -4], [0, -168]], false), '#2a1a12', 6); stroke(g, poly([[0, -4], [0, -168]], false), '#8a5c38', 3.8); vol(g, poly([[-4, -168], [0, -182], [4, -168]]), '#d9ad53', 1.6); vol(g, smooth([[2, -164], [30, -156], [62, -162], [58, -132], [62, -104], [32, -98], [2, -106]]), edge, 3); vol(g, smooth([[4, -158], [30, -150], [54, -155], [51, -132], [54, -112], [32, -106], [4, -112]]), c, 5); vol(g, ellipse(29, -131, 10, 10), edge, 2); };
void [mix3, rgb];
export const build = () => paintAll(GWANA_ART, {
  gwanghwamun0: gwanghwamun, jeongak0: jeongak, cheong0: cheong, sacheong0: sacheong, gwanmun0: gwanmun, dajang0: smithy,
  gungdam0: damWall(306, true, 74, { thick: 0.34, rows: 6, plaster: 0.12, tone: [[204, 194, 172], [160, 150, 132]] }), damx0: damWall(307, true, 46), damy0: damWall(308, false, 46), ...things,
}, 1.3);
