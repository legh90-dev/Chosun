/** 숭례문과 성벽, 한강의 배와 역참. 근거와 지어낸 부분은 docs/HANYANG_EXPANSION.md에 밝혔다 */
import { DOSUNG_ART } from '/src/assets/manifest/town.ts';
import { I, pillar, planks, quad, rgb } from './props.js';
import { FRAME, SS, ellipse, lerp, mix3, poly, renderFrame, rng, smooth, stroke, vol } from './paint.js';
import { WOOD, cloth, paintAll, station, warehouse } from './town.js';
import { arch, masonry, parapet, plaque, twoStorey } from './gatehouse.js';
import { horse } from './dhole.js';

const H = 122;
/** 숭례문: 가운데 무지개문 하나를 낸 석축 위의 두 층 문루. 앞면 다섯 칸, 옆면 두 칸 */
const sungnyemun = (g) => {
  const r = rng(201), sx = 4.45, sy = 2.35;
  g.fillStyle = 'rgba(6,10,8,.42)'; g.fill(quad(I(-sx, -sy), I(sx + 0.7, -sy), I(sx + 0.7, sy + 0.5), I(-sx, sy + 0.5)));
  masonry(g, r, [-sx, sy], [sx, sy], 0, H, 0.98, { rows: 8, size: 0.74 }); masonry(g, r, [sx, sy], [sx, -sy], 0, H, 0.64, { rows: 8, size: 0.74 });
  arch(g, r, sy, 0, 1.36, 98, false);
  g.fillStyle = '#9a9280'; g.fill(quad(I(-sx, -sy, H), I(sx, -sy, H), I(sx, sy, H), I(-sx, sy, H)));
  parapet(g, r, [-sx, -sy], [sx, -sy], H, 0.7, 7, 20); parapet(g, r, [-sx, sy], [-sx, -sy], H, 0.6, 3, 20);
  g.fillStyle = 'rgba(8,8,12,.35)'; g.fill(quad(I(-3.4, -1.3, H), I(3.9, -1.3, H), I(3.9, 1.7, H), I(-3.4, 1.7, H)));
  const f = twoStorey(g, r, { sx: 3.35, sy: 1.35, z: H + 4, bays: [5, 2] });
  plaque(g, I(0, f.uy + 0.12, f.z3 - 14), '崇禮門', { tall: true, size: 17 });
  parapet(g, r, [-sx, sy], [sx, sy], H, 1, 9, 22); parapet(g, r, [sx, sy], [sx, -sy], H, 0.66, 5, 22);
  // 물을 빼는 돌홈
  for (const u of [-3.4, 3.4]) { const p = I(u, sy + 0.05, H - 12); vol(g, poly([[p[0] - 4, p[1] - 4], [p[0] + 4, p[1]], [p[0] - 4, p[1] + 14], [p[0] - 11, p[1] + 9]]), '#a49c88', 2); }
};
/** 도성의 성벽 한 토막. 아래에는 큰 돌, 위에는 작게 다듬은 돌을 쌓았다 */
const seong = (seed) => (g) => {
  const r = rng(seed), L = 1.54, sy = 1.2, h = 92;
  g.fillStyle = 'rgba(6,10,8,.42)'; g.fill(quad(I(-L, sy), I(L, sy), I(L, sy + 0.7), I(-L, sy + 0.7)));
  masonry(g, r, [-L, sy], [L, sy], 0, h, 0.96, { rows: 8, size: 0.5, tone: [[186, 176, 156], [132, 126, 114]] });
  masonry(g, r, [L, sy], [L, -sy], 0, h, 0.6, { rows: 8, size: 0.5 });
  g.fillStyle = '#8f8a6c'; g.fill(quad(I(-L, -sy, h), I(L, -sy, h), I(L, sy, h), I(-L, sy, h)));
  for (let i = 0; i < 90; i++) { const q = I(lerp(-L, L, r()), lerp(-sy, sy * 0.7, r()), h); stroke(g, poly([q, [q[0] + 1, q[1] - 3 - r() * 4]], false), rgb(mix3([70, 88, 40], [146, 150, 80], r()), 0.8), 1.1); }
  parapet(g, r, [-L, sy], [L, sy], h, 1, 3, 26);
};
/** 바닥이 평평한 나룻배. sail이면 돛대에 돛을 달았다 */
const boat = (seed, sail) => (g) => {
  const r = rng(seed), a = 2.45, w = 0.78, z = 20;
  g.fillStyle = 'rgba(8,24,30,.45)'; g.fill(poly([I(-a - 0.1, w + 0.25), I(a + 0.2, w + 0.3), I(a + 0.5, -w * 0.4), I(a, -w), I(-a, -w)]));
  const rim = (s, u) => [u, s * w * (1 - Math.max(0, Math.abs(u) / a - 0.72) * 1.5)], up = (u) => z + Math.max(0, Math.abs(u) / a - 0.55) * 26, N = 14, U = Array.from({ length: N + 1 }, (_, i) => lerp(-a, a, i / N));
  // 뒤쪽 뱃전의 안쪽 면과 바닥
  g.fillStyle = '#4a3020'; g.fill(poly([...U.map((u) => I(...rim(-1, u), up(u))), ...[...U].reverse().map((u) => I(...rim(1, u), up(u)))]));
  planks(g, r, I(-a * 0.86, -w * 0.8, 7), I(a * 0.86, -w * 0.8, 7), I(a * 0.86, w * 0.8, 7), I(-a * 0.86, w * 0.8, 7), 26, [150, 108, 68]);
  vol(g, poly([...U.map((u) => I(...rim(-1, u), up(u))), ...[...U].reverse().map((u) => I(...rim(-1, u), up(u) - 11))]), '#7a5232', 2);
  for (const u of [-1.7, -0.6, 0.6, 1.7]) { const [p, q] = [I(...rim(-1, u), up(u) - 2), I(...rim(1, u), up(u) - 2)]; stroke(g, poly([p, q], false), '#2e1c10', 8, 'butt'); stroke(g, poly([p, q], false), '#a5764a', 5, 'butt'); }
  if (sail) {
    for (const [x, y, k, c] of [[-1.15, 0.1, 15, '#b89a62'], [-1.05, -0.3, 14, '#a5854f'], [1.1, 0, 15, '#c2a66c'], [1.2, -0.35, 13, '#b89a62']]) { const p = I(x, y, 12); vol(g, smooth([[p[0] - k, p[1] + 4], [p[0] - k, p[1] - 9], [p[0], p[1] - 17], [p[0] + k, p[1] - 9], [p[0] + k, p[1] + 4], [p[0], p[1] + 9]]), c, 5); }
    pillar(g, 0, 0, 8, 232, 4.4, '#8a5c38');
    const T = (u, q) => { const p = I(0.1, u, q); return [p[0] + 10 * Math.sin((q / 232) * 3), p[1]]; };
    cloth(g, smooth([T(-0.95, 218), T(0, 224), T(0.95, 214), T(1.1, 150), T(1.05, 62), T(0, 56), T(-1.05, 66), T(-1.05, 150)]), '#e6dcc0');
    for (const q of [92, 126, 160, 192]) { stroke(g, poly([T(-1.04, q), T(1.06, q - 3)], false), 'rgba(90,60,34,.75)', 3); }
    for (const s of [-1, 1]) stroke(g, poly([I(s * 2.1, 0, 22), I(0, 0, 226)], false), 'rgba(50,34,22,.7)', 1.2);
  } else { const p = I(-2.1, 0.2, 22), q = I(-3.1, 0.9, -4); stroke(g, poly([[p[0] + 26, p[1] - 34], p, q], false), '#2e1c10', 6); stroke(g, poly([[p[0] + 26, p[1] - 34], p, q], false), '#a5764a', 4); vol(g, ellipse(...I(1.5, -0.1, 12), 11, 7), '#c2a66c', 2); }
  // 앞쪽 뱃전
  vol(g, poly([...U.map((u) => I(...rim(1, u), up(u))), ...[...U].reverse().map((u) => I(...rim(1, u * 0.95), 0))]), '#8a5c38', 5, { line: 'rgba(24,12,8,.8)', detail: (c) => { for (const v of [0.33, 0.66]) stroke(c, poly(U.map((u) => I(...rim(1, lerp(u * 0.95, u, v)), up(u) * v)), false), 'rgba(28,14,8,.6)', 1.6); for (const u of U) { const q = I(...rim(1, u), up(u) * 0.5); c.fillStyle = 'rgba(30,16,10,.7)'; c.fill(ellipse(q[0], q[1], 1.5, 1.5)); } } });
  vol(g, poly([I(...rim(1, a), up(a)), I(...rim(-1, a), up(a)), I(a * 0.95, -w * 0.5, 0), I(a * 0.95, w * 0.5, 0)]), '#6b4427', 4);
  for (const s of [-1, 1]) stroke(g, poly(U.map((u) => I(...rim(s, u), up(u) + 1)), false), '#b98a58', 3.4);
};
/** 연못의 연꽃 */
const lotus = (g) => {
  const r = rng(206);
  for (let i = 0; i < 13; i++) { const x = (r() - 0.5) * 78, y = (r() - 0.5) * 34, k = 8 + r() * 6; g.fillStyle = 'rgba(8,24,24,.4)'; g.fill(ellipse(x + 2, y + 3, k * 1.3, k * 0.62)); vol(g, ellipse(x, y, k * 1.3, k * 0.6), rgb(mix3([60, 104, 62], [112, 150, 82], r())), 2); for (let j = 0; j < 6; j++) { const a = j * 1.05; stroke(g, poly([[x, y], [x + Math.cos(a) * k * 1.1, y + Math.sin(a) * k * 0.5]], false), 'rgba(20,50,30,.35)', 0.8); } }
  for (const [x, y, k] of [[-18, -4, 1], [14, 6, 1.15], [26, -8, 0.8]]) { stroke(g, poly([[x, y], [x, y - 17 * k]], false), '#4a7a44', 2.2); for (const [d, w, c] of [[-9, 0, '#e89ab4'], [9, 0, '#e89ab4'], [-5, -4, '#f4b8c8'], [5, -4, '#f4b8c8'], [0, -5, '#ffdfe6']]) vol(g, smooth([[x, y - 16 * k], [x + d * k, y + (w - 24) * k], [x + d * 0.5 * k, y + (w - 33) * k]]), c, 2); }
};
/** 역참과 훈련원의 말. 사냥터의 말과 같은 도구로 그린다 */
export const mount = (dir, frame) => (g) => { const big = renderFrame(horse, dir, frame, 'body'); g.fillStyle = 'rgba(8,14,10,.35)'; g.fill(ellipse(2, 0, 62, 20)); const k = 1.62; g.drawImage(big, 0, 0, FRAME * SS, FRAME * SS, -80 * k, -134 * k, 160 * k, 160 * k); };
void WOOD;
export const build = () => paintAll(DOSUNG_ART, {
  sungnyemun0: sungnyemun, seong0: seong(202), seong1: seong(203), naruboat0: boat(204, false), dotbae0: boat(205, true), yeokgwan0: station, gotgan0: warehouse,
  lotus0: lotus,
}, 1.3);
