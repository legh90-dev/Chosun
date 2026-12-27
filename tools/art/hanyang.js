/** 한양의 집. 종루는 1440년의 기록(두 층, 위에 종, 아래로 통행)을 따르고, 기록에 없는 부분은 docs/HANYANG_DESIGN.md에 밝혔다 */
import { CITY_HOUSES } from '/src/assets/manifest/town.ts';
import { I, house, pillar, planks, quad, rgb, roofFace, tilePattern } from './props.js';
import { capsule, ellipse, lerp, mix3, poly, rng, smooth, stroke, vol, min, max, sin, cos } from './paint.js';
import { GRN, HALL, PLASTER, RED, WOOD, base, cloth, paintAll, tiled, wall } from './town.js';

const D = 1.42, L = 1.5;
/** 행랑 한 토막. south면 길이 남쪽(왼쪽 아래)에, 아니면 동쪽(오른쪽 아래)에 있다. front가 칸마다 놓을 것을 그린다 */
export const hang = (seed, south, front) => (g) => {
  const r = rng(seed), P = south ? (u, v, z = 0) => I(u, v, z) : (u, v, z = 0) => I(v, u, z), at = (u, v) => (south ? [u, v] : [v, u]);
  const zb = 12, zt = 82, rise = 58, e = 0.42, face = south ? 0.95 : 0.7, side = south ? 0.6 : 0.92;
  g.fillStyle = 'rgba(6,10,8,.42)'; g.fill(quad(P(-L, -D), P(L + 0.2, -D), P(L + 0.2, D + 0.5), P(-L, D + 0.5)));
  // 기단. 길 쪽 면과 끝 면
  for (const [a, b, k] of [[[-L, D + 0.1], [L, D + 0.1], south ? 0.95 : 0.66], [[L, D + 0.1], [L, -D], south ? 0.62 : 0.95]]) for (let i = 0; i < 6; i++) {
    const f = (t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)], p = f(i / 6), q = f((i + 1) / 6), path = quad(P(...p, 0), P(...q, 0), P(...q, zb), P(...p, zb));
    g.fillStyle = rgb(mix3([150, 144, 128], [112, 108, 100], r()).map((v) => v * k)); g.fill(path); stroke(g, path, 'rgba(14,12,16,.5)', 0.9);
  }
  g.fillStyle = '#8d8675'; g.fill(quad(P(-L, -D, zb), P(L, -D, zb), P(L, D + 0.1, zb), P(-L, D + 0.1, zb)));
  // 뒤쪽 지붕면은 용마루 위로 조금만 보인다
  const back = [P(-L, -D - e, zt), P(L, -D - e, zt), P(L, 0, zt + rise), P(-L, 0, zt + rise)];
  const inside = front.open;
  // 끝 벽(박공까지)
  const gable = poly([P(L, D - (inside ? 0.75 : 0), zb), P(L, -D, zb), P(L, -D, zt), P(L, 0, zt + rise - 6), P(L, D, zt), P(L, D - (inside ? 0.75 : 0), zt)]);
  // 길 쪽 벽
  wall(g, r, at(-L, D - (inside ? 0.75 : 0)), at(L, D - (inside ? 0.75 : 0)), zb, zt, inside ? face * 0.72 : face, front.bays, WOOD);
  vol(g, quad(...back), south ? '#3d434e' : '#565d69', 4);
  vol(g, gable, rgb(PLASTER.map((v) => v * side)), 5, { shade: 'rgba(16,12,26,.5)', detail: (c) => { for (const z of [zt - 4, zb + 28]) stroke(c, poly([P(L, D, z), P(L, -D, z)], false), rgb([96 * side, 64 * side, 42 * side]), 5); for (const v of [-0.7, 0.05]) stroke(c, poly([P(L, v, zb), P(L, v, zt + 30)], false), rgb([96 * side, 64 * side, 42 * side]), 5); } });
  front.goods?.(g, r, P, zb);
  for (let i = 0; i <= 3; i++) pillar(g, ...at(-L + i, D), zb, zt + 2, 4, WOOD);
  const beam = quad(P(-L, D, zt - 7), P(L, D, zt - 7), P(L, D, zt + 5), P(-L, D, zt + 5)); vol(g, beam, south ? '#7a5236' : '#5a3c28', 3);
  for (let i = 0; i <= 14; i++) { const u = lerp(-L, L, i / 14); stroke(g, poly([P(u, D, zt + 5), P(u, D + e, zt)], false), '#5e2a1e', 2.6); }
  const a = (u, v) => at(u, v), F = roofFace(g, r, a(-L, D + e), a(L, D + e), a(-L, 0), a(L, 0), [zt, zt + rise], { lift: 0, sag: 0.5, color: south ? '#5d6470' : '#4b515d', dark: !south, pattern: tilePattern(!south) });
  for (const l of [F.line(1), [P(-L, 0, zt + rise), P(L, 0, zt + rise)]]) { stroke(g, poly(l, false), '#14151c', 8, 'butt'); stroke(g, poly(l, false), '#7b8290', 5, 'butt'); }
  for (let i = 0; i <= 18; i++) { const q = F.at(i / 18, 0); vol(g, ellipse(q[0], q[1] + 2, 2.6, 2.8), south ? '#8b919c' : '#5b616d', 1.6); }
};
/** 점포 앞 마루와 그 위의 물건. put(c, 칸 번호, 줄)로 물건 하나를 그린다 */
const shop = (put, rows = 2, n = 9) => ({ open: true, bays: ['dark', 'dark', 'dark'], goods: (g, r, P, zb) => {
  planks(g, r, P(-L, D - 0.72, zb + 22), P(L, D - 0.72, zb + 22), P(L, D - 0.02, zb + 12), P(-L, D - 0.02, zb + 12), 18, [156, 112, 70]);
  vol(g, quad(P(-L, D - 0.02, zb), P(L, D - 0.02, zb), P(L, D - 0.02, zb + 12), P(-L, D - 0.02, zb + 12)), '#6b4730', 2);
  for (let j = 0; j < rows; j++) for (let i = 0; i < n; i++) { const c = P(lerp(-1.36, 1.36, i / (n - 1)), D - 0.52 + j * 0.3, zb + 19 - j * 4); put(g, c, i + j * n, r); }
} });
const tray = (g, [x, y], c) => { vol(g, ellipse(x, y, 11, 5.4), c, 2); };
const fish = shop((g, [x, y], i) => { tray(g, [x, y], '#a5804c'); for (let k = -1; k < 2; k++) { vol(g, smooth([[x - 9, y - 3 + k * 2.4], [x - 1, y - 6 + k * 2.4], [x + 6, y - 3 + k * 2.4], [x + 10, y - 6 + k * 2.4], [x + 9, y - 1 + k * 2.4], [x - 1, y - 1 + k * 2.4]]), i % 3 ? '#9fb0bd' : '#c99a5a', 1.4); } });
const goods = shop((g, [x, y], i, r) => { if (i % 3 === 0) { vol(g, smooth([[x - 6, y], [x - 7, y - 8], [x - 3, y - 14], [x + 3, y - 14], [x + 7, y - 8], [x + 6, y], [x, y + 2]]), i % 2 ? '#e8e4d8' : '#7a4c34', 3); } else { tray(g, [x, y], '#a5804c'); for (let k = 0; k < 9; k++) { g.fillStyle = ['#b8322a', '#d98a3c', '#6f8f3c', '#e2cf9a', '#7a4a86'][i % 5]; g.fill(ellipse(x + (r() - 0.5) * 15, y - 2 - r() * 4, 2.6, 2.2)); } } });
const CLOTH = ['#efe8d6', '#d8c9a4', '#3f6f9c', '#a8432f', '#5f8a5a', '#d9ad53', '#8a5a86'];
const bolts = shop((g, [x, y], i) => { for (let k = 0; k < 3; k++) { const c = CLOTH[(i * 3 + k) % 7], q = y - k * 6; vol(g, quad([x - 10, q - 6], [x + 4, q + 1], [x + 4, q + 7 - 1], [x - 10, q]), c, 1.5); vol(g, ellipse(x + 5, q + 3, 2.6, 3.6), c, 1.2); } });
const arms = shop((g, [x, y], i) => {
  if (i < 9) { stroke(g, poly([[x, y], [x - 3, y - 40]], false), i % 2 ? '#5a3420' : '#c9d2dc', 3.4); if (i % 2) vol(g, poly([[x - 5, y - 40], [x - 3, y - 54], [x, y - 40]]), '#c9d2dc', 1.4); else stroke(g, poly([[x + 1, y], [x, y - 9]], false), '#5a2a1a', 4.4); } else if (i % 3 === 0) { stroke(g, smooth([[x - 12, y - 8], [x - 2, y - 11], [x + 8, y - 2], [x + 11, y + 7]], false), '#8a4a26', 3.4); stroke(g, poly([[x - 12, y - 8], [x + 11, y + 7]], false), '#efe6d2', 1); } else { stroke(g, poly([[x - 11, y - 6], [x + 11, y + 4]], false), '#c9d2dc', 3.4); stroke(g, poly([[x + 7, y + 2], [x + 14, y + 5.5]], false), '#5a2a1a', 4.4); }
});
const papers = shop((g, [x, y], i) => { if (i % 4 === 1) for (let k = 0; k < 4; k++) { stroke(g, poly([[x - 6 + k * 4, y], [x - 6 + k * 4, y - 26]], false), '#f6efdc', 3.6); stroke(g, poly([[x - 6 + k * 4, y - 12], [x - 6 + k * 4, y - 15]], false), '#a8322c', 3.6); } else for (let k = 0; k < 5; k++) vol(g, quad([x - 11, y - 4 - k * 3], [x + 2, y + 2 - k * 3], [x + 11, y - 3 - k * 3], [x - 2, y - 9 - k * 3]), i % 5 === 2 ? '#2b4f7a' : k % 2 ? '#e6d8b4' : '#fbf5e4', 1); });
const grain = shop((g, [x, y], i, r) => { const c = ['#f2ead2', '#d9b25a', '#8a4a2e', '#e2cf9a', '#c98a3c'][i % 5]; vol(g, smooth([[x - 12, y], [x - 13, y - 13], [x + 13, y - 13], [x + 12, y], [x, y + 4]]), '#b89a62', 4); vol(g, smooth([[x - 11, y - 13], [x, y - 22], [x + 11, y - 13], [x, y - 10]]), c, 3); for (let k = 0; k < 14; k++) { g.fillStyle = 'rgba(60,40,20,.25)'; g.fill(ellipse(x + (r() - 0.5) * 15, y - 13 - r() * 5, 0.9, 0.7)); } }, 2, 6);
const shut = { bays: ['red', 'red', 'red'] }, blank = { bays: ['wall', 'vent', 'wall'] };

/** 종루: 돌로 쌓은 네 귀퉁이 사이로 열십자 길이 지나고, 위층에 종을 달았다 */
const bellTower = (g) => {
  const r = rng(71), xs = [-3.25, -2.4, -1.55, 1.55, 2.4, 3.25], ys = [-3.2, -1.55, 1.55, 3.2], z1 = 116, zf = 128, z2 = 204;
  g.fillStyle = 'rgba(6,10,8,.4)'; g.fill(quad(I(-3.5, -3.5), I(3.9, -3.5), I(3.9, 3.9), I(-3.5, 3.9)));
  const posts = []; for (const x of xs) for (const y of ys) posts.push([x, y]);
  const plinth = (x0, y0) => { const [x1, y1] = [x0 + 2, y0 + 2], z = 14; for (const [a, b, k] of [[[x0, y1], [x1, y1], 0.96], [[x1, y1], [x1, y0], 0.62]]) for (let i = 0; i < 4; i++) { const f = (t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)], path = quad(I(...f(i / 4), 0), I(...f((i + 1) / 4), 0), I(...f((i + 1) / 4), z), I(...f(i / 4), z)); g.fillStyle = rgb(mix3([158, 152, 138], [122, 118, 110], r()).map((v) => v * k)); g.fill(path); stroke(g, path, 'rgba(14,12,16,.55)', 1); } vol(g, quad(I(x0, y0, z), I(x1, y0, z), I(x1, y1, z), I(x0, y1, z)), '#a09a88', 2); };
  for (const [x, y] of [[-3.45, -3.45], [1.45, -3.45], [-3.45, 1.45], [1.45, 1.45]]) { plinth(x, y); for (const [px, py] of posts.filter(([a, b]) => a > x && a < x + 2 && b > y && b < y + 2).sort((a, b) => a[0] + a[1] - b[0] - b[1])) { pillar(g, px, py, 14, z1, 6.4, RED); const c = I(px, py, 15); vol(g, ellipse(c[0], c[1], 9, 4.4), '#8d8675', 2); pillar(g, px, py, 16, 34, 6.6, '#5c2018'); } }
  // 위층 마루
  const [fx, fy] = [3.5, 3.45];
  g.fillStyle = 'rgba(14,8,8,.9)'; g.fill(quad(I(-fx, fy, z1 - 4), I(fx, fy, z1 - 4), I(fx, -fy, z1 - 4), I(-fx, -fy, z1 - 4)));
  planks(g, r, I(-fx, -fy, zf), I(fx, -fy, zf), I(fx, fy, zf), I(-fx, fy, zf), 40, [150, 106, 68]);
  for (const [a, b, c] of [[[-fx, fy], [fx, fy], GRN], [[fx, fy], [fx, -fy], '#1f4a3e']]) { vol(g, quad(I(...a, z1 - 8), I(...b, z1 - 8), I(...b, zf), I(...a, zf)), c, 4); for (let i = 0; i < 22; i++) { const t = (i + 0.5) / 22, q = I(lerp(a[0], b[0], t), lerp(a[1], b[1], t), z1 + 3); g.fillStyle = ['#c8463a', '#e2b04a', '#4a7fb5'][i % 3]; g.fill(ellipse(q[0], q[1], 3, 3.4)); } }
  const ux = [-3, -1.9, -0.75, 0.75, 1.9, 3], uy = [-2.8, -1.4, 0, 1.4, 2.8];
  const rail = (a, b, dark) => { for (const z of [zf + 9, zf + 22]) stroke(g, poly([I(...a, z), I(...b, z)], false), dark ? '#5c2018' : '#9a3a2c', 3.4); for (let i = 0; i <= 26; i++) { const t = i / 26, q = [lerp(a[0], b[0], t), lerp(a[1], b[1], t)]; stroke(g, poly([I(...q, zf), I(...q, zf + 22)], false), dark ? '#4a1a14' : '#7c2a20', 1.7); } };
  rail([-3.3, -3.25], [3.3, -3.25], true); rail([-3.3, 3.25], [-3.3, -3.25], true);
  for (const x of ux) pillar(g, x, -2.8, zf, z2, 5.2, '#6e241c'); for (const y of uy) pillar(g, -3, y, zf, z2, 5.2, '#6e241c');
  // 종과 종을 거는 틀
  for (const y of [-0.95]) { pillar(g, 0, y, zf, z2 - 8, 5, WOOD); } 
  const [bx, by] = I(0, 0, zf + 10);
  stroke(g, poly([I(0, -1, z2 - 12), I(0, 1, z2 - 12)], false), '#4a2e1c', 9);
  vol(g, smooth([[bx - 6, by - 58], [bx, by - 66], [bx + 6, by - 58], [bx + 4, by - 52], [bx - 4, by - 52]]), '#5a6a58', 2);
  vol(g, smooth([[bx - 15, by - 53], [bx + 15, by - 53], [bx + 24, by - 32], [bx + 27, by - 2], [bx, by + 6], [bx - 27, by - 2], [bx - 24, by - 32]]), '#6f7d62', 10, { light: 'rgba(240,250,210,.55)', detail: (c) => { for (const [y, w] of [[-46, 18], [-24, 25], [-8, 28]]) stroke(c, smooth([[bx - w, by + y], [bx, by + y + 6], [bx + w, by + y]], false), 'rgba(28,36,22,.6)', 2); vol(c, ellipse(bx, by - 14, 6, 6), '#8f9c7a', 2); } });
  pillar(g, 0, 0.95, zf, z2 - 8, 5, WOOD);
  for (const y of uy.slice(0, 4).filter((v) => v > -2.8)) pillar(g, 3, y, zf, z2, 5.4, '#7c2a20'); for (const x of ux.slice(1)) pillar(g, x, 2.8, zf, z2, 5.4, RED); pillar(g, -3, 2.8, zf, z2, 5.4, RED);
  rail([-3.3, 3.25], [3.3, 3.25], false); rail([3.3, 3.25], [3.3, -3.25], true);
  for (const [a, b, c] of [[[-3, 2.8], [3, 2.8], GRN], [[3, 2.8], [3, -2.8], '#1f4a3e']]) { vol(g, quad(I(...a, z2 - 12), I(...b, z2 - 12), I(...b, z2 + 4), I(...a, z2 + 4)), c, 4); for (let i = 0; i < 20; i++) { const t = (i + 0.5) / 20, q = I(lerp(a[0], b[0], t), lerp(a[1], b[1], t), z2 - 4); g.fillStyle = ['#c8463a', '#e2b04a', '#4a7fb5'][i % 3]; g.fill(ellipse(q[0], q[1], 3.2, 3.8)); g.fillStyle = '#efe6cf'; g.fill(ellipse(q[0], q[1], 1.2, 1.4)); } }
  // 용마루 뒤로 보이는 뒤쪽 지붕면
  vol(g, smooth([I(-3.75, -3.55, z2 + 14), I(0, -3.55, z2 + 2), I(3.75, -3.55, z2 + 22), I(2.4, -1.4, z2 + 52), I(1.6, 0, z2 + 108), I(-1.6, 0, z2 + 108)]), '#363b45', 5);
  tiled(g, r, 3, 2.8, 0.75, z2 + 4, 104, 1.6, { lift: 20 });
};
/** 기와집: 돌담을 두른 살림집 */
const giwa = (g) => {
  const r = rng(72), { sx, sy } = HALL, zb = 14, zt = 78;
  base(g, r, sx + 0.1, sy + 0.1, zb);
  wall(g, r, [-sx, sy - 0.3], [sx, sy - 0.3], zb, zt, 0.95, ['window', 'door', 'door', 'window']); wall(g, r, [sx, sy - 0.3], [sx, -sy], zb, zt, 0.62, ['wall', 'window', 'wall']);
  planks(g, r, I(-1, sy - 0.3, zb + 9), I(1, sy - 0.3, zb + 9), I(1, sy + 0.1, zb + 9), I(-1, sy + 0.1, zb + 9), 14, [156, 108, 68]);
  tiled(g, r, sx, sy - 0.1, 0.55, zt + 2, 72, 1.3);
};
/** 좌판: 흰 차일 아래 낮은 상을 폈다 */
const booth = (g) => {
  const r = rng(73), s = 1.15, zt = 80;
  g.fillStyle = 'rgba(6,10,8,.38)'; g.fill(quad(I(-1.2, -1.2), I(1.5, -1.2), I(1.5, 1.4), I(-1.2, 1.4)));
  for (const [x, y] of [[-s, -s], [s, -s], [-s, s]]) pillar(g, x, y, 0, zt - (y > 0 ? 12 : 0), 2.8, WOOD);
  for (const [y, z] of [[-0.5, 20], [0.55, 13]]) { planks(g, r, I(-1, y - 0.36, z), I(1, y - 0.36, z), I(1, y + 0.36, z), I(-1, y + 0.36, z), 12, [164, 118, 74]); vol(g, quad(I(-1, y + 0.36, 0), I(1, y + 0.36, 0), I(1, y + 0.36, z), I(-1, y + 0.36, z)), '#6b4730', 3); vol(g, quad(I(1, y + 0.36, 0), I(1, y - 0.36, 0), I(1, y - 0.36, z), I(1, y + 0.36, z)), '#4a3020', 3);
    for (let i = 0; i < 6; i++) { const c = I(-0.8 + i * 0.32, y, z + 3); tray(g, c, '#a5804c'); for (let k = 0; k < 9; k++) { g.fillStyle = ['#c8432f', '#d9a03c', '#6f8f3c', '#efe2bf', '#8a5a34', '#b8622a'][(i + (y > 0 ? 3 : 0)) % 6]; g.fill(ellipse(c[0] + (r() - 0.5) * 14, c[1] - 2 - r() * 5, 3, 2.6)); } } }
  pillar(g, s, s, 0, zt - 12, 2.8, WOOD);
  const e = 1.4; cloth(g, smooth([I(-e, -e, zt + 3), I(0, -e, zt - 1), I(e, -e, zt + 3), I(e, 0, zt - 9), I(e, e, zt - 14), I(0, e, zt - 19), I(-e, e, zt - 14), I(-e, 0, zt - 9)]), '#ece2ca');
  for (let i = 1; i < 6; i++) stroke(g, poly([I(lerp(-e, e, i / 6), -e, zt + 1), I(lerp(-e, e, i / 6), e, zt - 16)], false), 'rgba(110,92,66,.35)', 1.2);
};
void [capsule, sin, cos, min, max];
const DRAW = {
  bellTower0: bellTower, giwa0: giwa, choga0: house(91, false), booth0: booth,
  hangFish0: hang(81, true, fish), hangGoods0: hang(82, true, goods), hangCloth0: hang(83, true, bolts), hangArms0: hang(84, true, arms), hangPaper0: hang(85, true, papers), hangGrain0: hang(86, true, grain),
  hangShut0: hang(87, true, shut), hangBack0: hang(88, true, blank), sideOpen0: hang(89, false, goods), sideShut0: hang(90, false, shut),
};
export const build = () => paintAll(CITY_HOUSES, DRAW, 1.3);
