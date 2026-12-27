/** 청운마을의 집과 물건. 크기와 밑동 위치는 게임의 manifest를 그대로 읽는다 */
import { TOWN_HOUSES, TOWN_THINGS } from '/src/assets/manifest/town.ts';
import { I, bark, broad, house, pillar, planks, quad, rgb, roofFace, tilePattern } from './props.js';
import { capsule, ellipse, glow, lerp, mix3, poly, rng, smooth, stroke, vol, max, min, sin, cos, PI } from './paint.js';

const SS = 2;
const FONT = '"Noto Serif CJK KR","Noto Serif KR","Nanum Myeongjo","Noto Sans CJK KR","Noto Sans KR",serif';
const RED = '#8e2f26', GRN = '#2f6e5c', WOOD = '#6b4730', PLASTER = [214, 200, 170];

/** 돌 기단. sx, sy는 가로세로 절반의 길이(칸) */
function base(g, r, sx, sy, z) {
  g.fillStyle = 'rgba(6,10,8,.42)'; g.fill(quad(I(-sx - 0.25, -sy), I(sx + 0.55, -sy), I(sx + 0.55, sy + 0.45), I(-sx - 0.25, sy + 0.45)));
  for (const [p, q, dark] of [[[-sx, sy], [sx, sy], 0], [[sx, sy], [sx, -sy], 1]]) for (let j = 0; j < 2; j++) for (let i = 0; i < 9; i++) {
    const f = (k) => mix3([...p, 0], [...q, 0], max(0, min(1, k / 9))), o = j % 2 ? 0.45 : 0, a = f(i - o), b = f(i + 1 - o), z0 = (z * j) / 2, z1 = (z * (j + 1)) / 2;
    const c = mix3([150, 144, 128], [116, 112, 104], r()).map((v) => v * (dark ? 0.62 : 0.96)), path = quad(I(a[0], a[1], z0), I(b[0], b[1], z0), I(b[0], b[1], z1), I(a[0], a[1], z1));
    g.fillStyle = rgb(c); g.fill(path); stroke(g, path, 'rgba(14,12,16,.5)', 0.9);
  }
  g.fillStyle = '#8d8675'; g.fill(quad(I(-sx, -sy, z), I(sx, -sy, z), I(sx, sy, z), I(-sx, sy, z)));
}
/** 벽 한 면. a에서 b까지 칸을 나누고 칸마다 무엇을 넣을지 정한다: wall 회벽, door 띠살문, window 창, dark 열린 안쪽, red 나무벽, vent 살창 */
function wall(g, r, a, b, z0, z1, k, bays, post = WOOD, tone = PLASTER) {
  const P = (t, z) => I(lerp(a[0], b[0], t), lerp(a[1], b[1], t), z), n = bays.length, H = z1 - z0;
  bays.forEach((kind, i) => {
    const [t0, t1] = [i / n, (i + 1) / n], box = (u0, u1, v0, v1) => quad(P(lerp(t0, t1, u0), z0 + H * v0), P(lerp(t0, t1, u1), z0 + H * v0), P(lerp(t0, t1, u1), z0 + H * v1), P(lerp(t0, t1, u0), z0 + H * v1));
    const color = kind === 'dark' ? [34, 24, 22] : kind === 'red' ? [122, 74, 48] : tone;
    vol(g, box(0, 1, 0, 1), rgb(color.map((v) => v * k)), 6, { shade: 'rgba(16,12,26,.5)', light: `rgba(255,240,210,${0.25 * k})`, detail: (c) => {
      for (let j = 0; j < 90; j++) { const q = P(lerp(t0, t1, r()), lerp(z0, z1, r())); c.fillStyle = r() < 0.5 ? 'rgba(70,52,36,.12)' : 'rgba(255,246,222,.12)'; c.fill(ellipse(q[0], q[1], 1 + r() * 4, 0.8 + r())); }
      if (kind === 'red') for (let j = 1; j < 7; j++) stroke(c, poly([P(lerp(t0, t1, j / 7), z0), P(lerp(t0, t1, j / 7), z1)], false), 'rgba(24,12,8,.6)', 1.1);
      // 벽 아래쪽의 화방벽
      if (kind === 'wall' || kind === 'window' || kind === 'vent') for (let v = 0; v < 3; v++) for (let j = 0; j < 5; j++) { const o = v % 2 ? 0.1 : 0, p = box(max(0, j / 5 - o), min(1, (j + 1) / 5 - o), v * 0.09, (v + 1) * 0.09); c.fillStyle = rgb(mix3([128, 110, 92], [92, 82, 76], r()).map((q) => q * k)); c.fill(p); stroke(c, p, 'rgba(226,214,186,.4)', 0.8); }
    } });
    const lattice = (path, u0, u1, v0, v1, cols, rows, lit) => {
      vol(g, path, rgb([236 * k, 222 * k, 184 * k]), 3); g.save(); g.clip(path);
      if (lit) { g.fillStyle = 'rgba(255,190,96,.32)'; g.fill(path); }
      for (let j = 0; j <= cols; j++) stroke(g, poly([P(lerp(t0, t1, lerp(u0, u1, j / cols)), z0 + H * v0), P(lerp(t0, t1, lerp(u0, u1, j / cols)), z0 + H * v1)], false), '#4a2e1c', j % (cols / 2) ? 1.1 : 2.4);
      for (let j = 0; j <= rows; j++) if (j < 2 || j > rows - 2 || (j > rows / 2 - 1.2 && j < rows / 2 + 1.2)) stroke(g, poly([P(lerp(t0, t1, u0), z0 + H * lerp(v0, v1, j / rows)), P(lerp(t0, t1, u1), z0 + H * lerp(v0, v1, j / rows))], false), '#4a2e1c', 1.3);
      g.restore(); stroke(g, path, '#3a2416', 2);
    };
    if (kind === 'door') lattice(box(0.12, 0.88, 0.02, 0.82), 0.12, 0.88, 0.02, 0.82, 8, 10, true);
    if (kind === 'window') lattice(box(0.2, 0.8, 0.36, 0.8), 0.2, 0.8, 0.36, 0.8, 8, 6, true);
    if (kind === 'vent') { const p = box(0.26, 0.74, 0.55, 0.82); g.fillStyle = '#1c1412'; g.fill(p); for (let j = 0; j <= 6; j++) stroke(g, poly([P(lerp(t0, t1, lerp(0.26, 0.74, j / 6)), z0 + H * 0.55), P(lerp(t0, t1, lerp(0.26, 0.74, j / 6)), z0 + H * 0.82)], false), rgb([140 * k, 98 * k, 62 * k]), 2.2); }
  });
  for (let i = 0; i <= n; i++) pillar(g, lerp(a[0], b[0], i / n), lerp(a[1], b[1], i / n), z0, z1 + 2, 4.2, post);
  for (const z of [z1 - 5, z0 + 1]) { const path = quad(P(0, z), P(1, z), P(1, z + 6), P(0, z + 6)); vol(g, path, rgb([112 * k, 74 * k, 48 * k]), 2); }
  return P;
}
/** 기와지붕. e는 처마가 벽 밖으로 나온 길이, rx는 용마루의 절반 길이 */
function tiled(g, r, sx, sy, e, z0, rise, rx, o = {}) {
  const ex = sx + e, ey = sy + e, z = [z0, z0 + rise], lift = o.lift ?? 15, opt = { lift, sag: 0.42 };
  for (let i = 0; i <= 26; i++) { const t = lerp(-ex, ex, i / 26), s = lerp(-ey, ey, i / 26); stroke(g, poly([I(t * 0.86, sy, z0 + 5), I(t, ey, z0)], false), '#5e2a1e', 2.8); stroke(g, poly([I(sx, s * 0.86, z0 + 5), I(ex, s, z0)], false), '#3f1c16', 2.8); }
  const F1 = roofFace(g, r, [-ex, ey], [ex, ey], [-rx, 0], [rx, 0], z, { ...opt, color: o.color ?? '#5d6470', pattern: tilePattern(false) });
  const F2 = roofFace(g, r, [ex, ey], [ex, -ey], [rx, 0.02], [rx, -0.02], z, { ...opt, color: o.dark ?? '#494f5b', dark: true, pattern: tilePattern(true) });
  const ridge = [I(-rx, 0, z[1]), I(rx, 0, z[1])];
  for (const l of [F1.line(0), F1.line(1), F2.line(1), ridge]) { stroke(g, poly(l, false), '#14151c', 9); stroke(g, poly(l, false), '#7b8290', 5.6); stroke(g, poly(l.map((q) => [q[0] - 1, q[1] - 1.6]), false), 'rgba(230,236,245,.6)', 1.4); }
  for (const f of [F1, F2]) for (let i = 0; i <= 34; i++) { const q = f.at(i / 34, 0); vol(g, ellipse(q[0], q[1] + 2, 2.6, 2.8), f === F1 ? '#8b919c' : '#5b616d', 1.6); }
  for (const q of ridge) { vol(g, smooth([[q[0] - 6, q[1] + 4], [q[0] - 5, q[1] - 10], [q[0], q[1] - 15], [q[0] + 5, q[1] - 10], [q[0] + 6, q[1] + 4]]), '#6a717e', 3); }
  return { F1, F2 };
}
/** 벽을 따라 기울어진 글자판. side y는 왼쪽 아래를 보는 벽, x는 오른쪽 아래를 보는 벽 */
function sign(g, at, text, side, { w = 74, h = 25, back = '#2a1a14', ink = '#f1d58e', size = 19 } = {}) {
  g.save(); g.translate(...at); g.transform(0.894, side === 'y' ? 0.447 : -0.447, 0, 1, 0, 0);
  g.fillStyle = 'rgba(0,0,0,.4)'; g.fillRect(-w / 2 + 2, -h / 2 + 3, w, h);
  vol(g, quad([-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]), back, 3); g.strokeStyle = '#b98d4b'; g.lineWidth = 1.8; g.strokeRect(-w / 2 + 2, -h / 2 + 2, w - 4, h - 4);
  g.fillStyle = ink; g.font = `900 ${size}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 0, 1); g.restore();
}
/** 청사초롱 */
function lampion(g, x, y, k = 1) {
  stroke(g, poly([[x, y - 16 * k], [x, y - 9 * k]], false), '#2a1a14', 1.4);
  vol(g, quad([x - 6 * k, y - 9 * k], [x + 6 * k, y - 9 * k], [x + 6.6 * k, y], [x - 6.6 * k, y]), '#c23a32', 2); vol(g, quad([x - 6.6 * k, y], [x + 6.6 * k, y], [x + 6 * k, y + 9 * k], [x - 6 * k, y + 9 * k]), '#2f5f9a', 2);
  stroke(g, poly([[x, y + 9 * k], [x, y + 16 * k]], false), '#d9ad53', 1.4); glow(g, x, y, 24 * k, 'rgba(255,190,96,.5)');
}
function jar(g, x, y, k) {
  g.fillStyle = 'rgba(8,10,10,.35)'; g.fill(ellipse(x + 2, y, 11 * k, 4 * k));
  vol(g, smooth([[x - 6 * k, y], [x - 11 * k, y - 11 * k], [x - 7 * k, y - 21 * k], [x + 7 * k, y - 21 * k], [x + 11 * k, y - 11 * k], [x + 6 * k, y], [x, y + 2 * k]]), '#5c3626', 5, { light: 'rgba(255,220,180,.5)' }); vol(g, ellipse(x, y - 21 * k, 8.6 * k, 3.6 * k), '#7a4c34', 2); vol(g, ellipse(x, y - 24 * k, 2 * k, 1.6 * k), '#7a4c34', 1);
}
const cloth = (g, path, color) => vol(g, path, color, 4, { shade: 'rgba(10,8,16,.5)' });

const HALL = { sx: 2.1, sy: 1.9 };
/** 무관: 붉은 기둥과 넓은 마루 */
const dojang = (g) => {
  const r = rng(11), { sx, sy } = HALL, zb = 18, zt = 104;
  base(g, r, sx + 0.25, sy + 0.25, zb);
  wall(g, r, [-sx, sy - 0.5], [sx, sy - 0.5], zb, zt, 0.92, ['wall', 'door', 'door', 'door', 'wall'], RED); wall(g, r, [sx, sy - 0.5], [sx, -sy], zb, zt, 0.6, ['wall', 'window', 'wall'], RED);
  planks(g, r, I(-sx, sy - 0.5, zb + 2), I(sx, sy - 0.5, zb + 2), I(sx, sy + 0.2, zb + 2), I(-sx, sy + 0.2, zb + 2), 18, [156, 108, 68]);
  for (const x of [-sx, -0.9, 0.9, sx]) pillar(g, x, sy + 0.1, zb, zt + 2, 5.4, RED);
  const beam = quad(I(-sx, sy + 0.1, zt - 10), I(sx, sy + 0.1, zt - 10), I(sx, sy + 0.1, zt + 6), I(-sx, sy + 0.1, zt + 6)); vol(g, beam, GRN, 4);
  for (let i = 0; i < 16; i++) { const c = I(lerp(-sx, sx, (i + 0.5) / 16), sy + 0.1, zt - 2); g.fillStyle = ['#c8463a', '#e2b04a', '#4a7fb5'][i % 3]; g.fill(ellipse(c[0], c[1], 3.4, 3.8)); g.fillStyle = '#efe6cf'; g.fill(ellipse(c[0], c[1], 1.3, 1.5)); }
  for (let i = 0; i < 4; i++) { const p = quad(I(-0.55, sy + 0.25 + i * 0.13, zb - i * 5), I(0.55, sy + 0.25 + i * 0.13, zb - i * 5), I(0.55, sy + 0.4 + i * 0.13, zb - i * 5 - 1), I(-0.55, sy + 0.4 + i * 0.13, zb - i * 5 - 1)); vol(g, p, '#a59e8c', 2); }
  tiled(g, r, sx, sy, 0.66, zt + 2, 92, 1.25, { lift: 19 });
  sign(g, I(0, sy + 0.55, zt - 4), '청운무관', 'y', { w: 96, h: 30, size: 21 });
};
/** 대장간: 앞이 트인 일터에 불을 지핀 화로와 모루 */
const smithy = (g) => {
  const r = rng(12), { sx, sy } = HALL, zb = 8, zt = 84;
  base(g, r, sx + 0.1, sy + 0.1, zb);
  wall(g, r, [-sx, 0.3], [sx, 0.3], zb, zt, 0.42, ['red', 'red', 'red', 'red'], '#4a3020'); wall(g, r, [sx, sy], [sx, -sy], zb, zt, 0.58, ['red', 'vent', 'red']);
  // 벽에 건 연장
  for (const [x, l] of [[-1.7, 26], [-1.45, 20], [-1.2, 28], [-0.95, 18]]) { const [px, py] = I(x, 0.36, 66); stroke(g, poly([[px, py], [px, py + l]], false), '#a7afb8', 2.6); stroke(g, poly([[px, py], [px, py + 7]], false), '#5a3a24', 3.4); }
  // 화로
  const box = (x0, x1, y0, y1, z0, z1, c) => { vol(g, quad(I(x0, y1, z0), I(x1, y1, z0), I(x1, y1, z1), I(x0, y1, z1)), rgb(c), 5); vol(g, quad(I(x1, y1, z0), I(x1, y0, z0), I(x1, y0, z1), I(x1, y1, z1)), rgb(c.map((v) => v * 0.62)), 5); vol(g, quad(I(x0, y0, z1), I(x1, y0, z1), I(x1, y1, z1), I(x0, y1, z1)), rgb(c.map((v) => min(255, v * 1.15))), 4); };
  box(0.2, 1.6, 0.45, 1.2, zb, zb + 34, [128, 96, 78]);
  const mouth = I(0.9, 1.22, zb + 16); g.fillStyle = '#200c08'; g.fill(ellipse(mouth[0], mouth[1], 17, 12)); g.fillStyle = '#ff8a2c'; g.fill(ellipse(mouth[0], mouth[1] + 3, 13, 7)); g.fillStyle = '#ffe28a'; g.fill(ellipse(mouth[0], mouth[1] + 5, 8, 4));
  const coal = I(0.9, 0.82, zb + 36); for (let i = 0; i < 26; i++) { g.fillStyle = ['#3a1c14', '#c8431c', '#ff9a3c', '#ffd87a'][(r() * 4) | 0]; g.fill(ellipse(coal[0] + (r() - 0.5) * 44, coal[1] + (r() - 0.5) * 12, 4, 2.6)); }
  for (const [x, h] of [[-8, 24], [0, 34], [9, 22]]) { g.fillStyle = 'rgba(255,150,50,.8)'; g.fill(smooth([[coal[0] + x - 7, coal[1]], [coal[0] + x - 3, coal[1] - h * 0.5], [coal[0] + x + 1, coal[1] - h], [coal[0] + x + 5, coal[1] - h * 0.4], [coal[0] + x + 7, coal[1]]])); }
  glow(g, coal[0], coal[1] - 6, 110, 'rgba(255,140,50,.42)');
  // 모루와 물통
  const [ax, ay] = I(-0.7, 1.35, zb); bark(g, r, [[ax, ay, 11], [ax, ay - 14, 10]], '#6a4a34'); vol(g, smooth([[ax - 20, ay - 24], [ax + 18, ay - 25], [ax + 15, ay - 17], [ax + 7, ay - 13], [ax - 7, ay - 13], [ax - 10, ay - 18]]), '#59616c', 4, { light: 'rgba(255,255,255,.6)' }); stroke(g, poly([[ax - 14, ay - 27], [ax + 10, ay - 27]], false), '#ff9a4c', 3); glow(g, ax, ay - 27, 24, 'rgba(255,150,60,.6)');
  const [bx, by] = I(-1.75, 1.5, zb); vol(g, smooth([[bx - 11, by - 16], [bx + 11, by - 16], [bx + 9, by + 2], [bx, by + 5], [bx - 9, by + 2]]), '#7d5434', 4); g.fillStyle = '#2c5a6a'; g.fill(ellipse(bx, by - 16, 10, 4));
  for (const x of [-sx, 0, sx]) pillar(g, x, sy, zb, zt + 2, 5, '#5a3a26');
  vol(g, quad(I(-sx, sy, zt - 8), I(sx, sy, zt - 8), I(sx, sy, zt + 4), I(-sx, sy, zt + 4)), '#6b4730', 4);
  const thatch = (dark) => (c, at) => { for (let i = 0; i < 2200; i++) { const u = r(), v = r() * r(), a = at(u, v), b = at(u + (r() - 0.5) * 0.02, max(0, v - 0.1)); stroke(c, poly([a, b], false), rgb(mix3([64, 48, 32], [156, 126, 80], r() * (dark ? 0.55 : 1)), 0.8), 1.1); } for (const v of [0.2, 0.5, 0.8]) stroke(c, poly(Array.from({ length: 14 }, (_, i) => at(i / 13, v)), false), 'rgba(30,20,12,.6)', 1.5); };
  const z = [zt, zt + 70], ex = sx + 0.55, ey = sy + 0.55;
  roofFace(g, r, [-ex, ey], [ex, ey], [-1.1, 0], [1.1, 0], z, { color: '#7a6240', sag: 1.2, pattern: thatch(false) }); roofFace(g, r, [ex, ey], [ex, -ey], [1.1, 0.05], [1.1, -0.05], z, { color: '#52422c', dark: true, sag: 1.2, pattern: thatch(true) });
  // 굴뚝과 연기
  const [cx, cy] = I(0.9, -0.5, zt + 60); vol(g, quad([cx - 11, cy], [cx + 11, cy], [cx + 9, cy - 38], [cx - 9, cy - 38]), '#6d6258', 4); g.fillStyle = '#1a1210'; g.fill(ellipse(cx, cy - 38, 9, 4)); for (let i = 0; i < 5; i++) { g.fillStyle = `rgba(190,190,196,${0.26 - i * 0.045})`; g.fill(ellipse(cx + 5 + i * 8, cy - 48 - i * 13, 9 + i * 4, 7 + i * 3)); }
  sign(g, I(-0.2, ey, zt - 14), '대장간', 'y', { w: 76, back: '#3a2418' });
};
/** 잡화상: 차양 아래 늘어놓은 물건 */
const store = (g) => {
  const r = rng(13), { sx, sy } = HALL, zb = 10, zt = 84;
  base(g, r, sx + 0.15, sy + 0.15, zb);
  wall(g, r, [-sx, sy - 0.7], [sx, sy - 0.7], zb, zt, 0.95, ['window', 'dark', 'dark', 'door']); wall(g, r, [sx, sy - 0.7], [sx, -sy], zb, zt, 0.6, ['wall', 'window', 'wall']);
  // 선반의 약병과 꾸러미
  for (const z of [30, 48, 64]) { stroke(g, poly([I(-0.95, sy - 0.66, z), I(0.95, sy - 0.66, z)], false), '#8a5c38', 3); for (let i = 0; i < 9; i++) { const c = I(-0.85 + i * 0.21, sy - 0.64, z + 6); vol(g, ellipse(c[0], c[1], 3.6, 5), ['#c23a32', '#3c6fb0', '#d9b25a', '#5a8a4a', '#e6dcc4'][(r() * 5) | 0], 2); } }
  planks(g, r, I(-1.2, sy - 0.35, zb + 20), I(1.3, sy - 0.35, zb + 20), I(1.3, sy + 0.1, zb + 14), I(-1.2, sy + 0.1, zb + 14), 12, [150, 104, 64]);
  for (let i = 0; i < 6; i++) { const c = I(-0.95 + i * 0.4, sy - 0.1, zb + 20); vol(g, ellipse(c[0], c[1] + 2, 10, 5), '#a5804c', 3); for (let k = 0; k < 7; k++) { g.fillStyle = ['#b8322a', '#d98a3c', '#6f8f3c', '#e2cf9a', '#7a4a86', '#c9a24a'][i]; g.fill(ellipse(c[0] + (r() - 0.5) * 13, c[1] - 1 - r() * 4, 2.8, 2.4)); } }
  for (const [x, k] of [[1.65, 1.15], [1.95, 0.85]]) { const c = I(x, sy + 0.05, zb); jar(g, c[0], c[1], k); }
  for (const x of [-sx, sx]) pillar(g, x, sy + 0.1, zb, zt - 4, 4, WOOD);
  tiled(g, r, sx, sy - 0.3, 0.55, zt + 2, 74, 1.35);
  // 줄무늬 차양
  for (let i = 0; i < 12; i++) { const [a, b] = [lerp(-1.6, 1.7, i / 12), lerp(-1.6, 1.7, (i + 1) / 12)]; cloth(g, quad(I(a, sy - 0.05, zt - 6), I(b, sy - 0.05, zt - 6), I(b, sy + 0.72, zt - 26), I(a, sy + 0.72, zt - 26)), i % 2 ? '#e8dcc0' : '#2f6e8c'); }
  sign(g, I(0, sy + 0.55, zt + 4), '잡화상', 'y');
};
/** 창고: 두꺼운 벽과 쇠를 댄 큰 문 */
const warehouse = (g) => {
  const r = rng(14), { sx, sy } = HALL, zb = 20, zt = 92;
  base(g, r, sx + 0.1, sy + 0.1, zb);
  const P = wall(g, r, [-sx, sy - 0.2], [sx, sy - 0.2], zb, zt, 0.98, ['vent', 'wall', 'wall', 'vent'], WOOD, [226, 216, 192]); wall(g, r, [sx, sy - 0.2], [sx, -sy], zb, zt, 0.62, ['wall', 'vent', 'wall'], WOOD, [226, 216, 192]);
  const door = quad(P(0.3, zb), P(0.7, zb), P(0.7, zt - 12), P(0.3, zt - 12)); vol(g, door, '#6e4228', 5);
  for (let i = 1; i < 8; i++) stroke(g, poly([P(0.3 + i * 0.05, zb), P(0.3 + i * 0.05, zt - 12)], false), i === 4 ? '#1c0f0a' : 'rgba(24,12,8,.55)', i === 4 ? 2.6 : 1);
  for (const z of [zb + 12, zb + 44]) { stroke(g, poly([P(0.3, z), P(0.7, z)], false), '#2b2d33', 5); for (let i = 0; i < 9; i++) { const c = P(0.32 + i * 0.045, z); g.fillStyle = '#9aa0aa'; g.fill(ellipse(c[0], c[1], 1.4, 1.4)); } }
  const lock = P(0.5, zb + 29); vol(g, quad([lock[0] - 9, lock[1] - 5], [lock[0] + 9, lock[1] + 3], [lock[0] + 9, lock[1] + 11], [lock[0] - 9, lock[1] + 3]), '#d0a24a', 3);
  for (let i = 0; i < 3; i++) { const p = quad(I(-0.7, sy + i * 0.14, zb - i * 7), I(0.7, sy + i * 0.14, zb - i * 7), I(0.7, sy + 0.2 + i * 0.14, zb - i * 7 - 2), I(-0.7, sy + 0.2 + i * 0.14, zb - i * 7 - 2)); vol(g, p, '#a59e8c', 2); }
  for (const [x, y] of [[-1.7, 0.25], [-1.3, 0.35]]) { const c = I(x, sy + y, 0); vol(g, smooth([[c[0] - 13, c[1] + 2], [c[0] - 14, c[1] - 14], [c[0], c[1] - 22], [c[0] + 14, c[1] - 14], [c[0] + 13, c[1] + 2], [c[0], c[1] + 6]]), '#b89a62', 5); stroke(g, poly([[c[0] - 13, c[1] - 8], [c[0] + 13, c[1] - 8]], false), '#6a4f2c', 1.6); }
  tiled(g, r, sx, sy - 0.1, 0.5, zt + 2, 70, 1.5);
  sign(g, I(0, sy + 0.35, zt - 2), '창고', 'y', { w: 62 });
};
/** 여관: 두 층 지붕과 청사초롱. 문은 광장을 보는 오른쪽 아래에 낸다 */
const inn = (g) => {
  const r = rng(15), { sx, sy } = HALL, zb = 12, z1 = 74, z2 = 146;
  base(g, r, sx + 0.15, sy + 0.15, zb);
  wall(g, r, [-sx, sy], [sx, sy], zb, z1, 0.86, ['wall', 'window', 'window', 'wall']); wall(g, r, [sx, sy], [sx, -sy], zb, z1, 0.84, ['window', 'door', 'door', 'window'], RED);
  tiled(g, r, sx, sy, 0.56, z1 + 2, 34, 1.7, { lift: 11 });
  const ux = 1.5, uy = 1.3;
  wall(g, r, [-ux, uy], [ux, uy], z1 + 18, z2, 0.95, ['window', 'door', 'window']); wall(g, r, [ux, uy], [ux, -uy], z1 + 18, z2, 0.78, ['door', 'door', 'window'], RED);
  for (const [a, b] of [[[-ux, uy + 0.12], [ux + 0.12, uy + 0.12]], [[ux + 0.12, uy + 0.12], [ux + 0.12, -uy]]]) { for (const z of [z1 + 26, z1 + 38]) stroke(g, poly([I(...a, z), I(...b, z)], false), '#8e2f26', 3); for (let i = 0; i <= 10; i++) { const q = [lerp(a[0], b[0], i / 10), lerp(a[1], b[1], i / 10)]; stroke(g, poly([I(...q, z1 + 20), I(...q, z1 + 38)], false), '#7c2a20', 1.6); } }
  tiled(g, r, ux, uy, 0.58, z2 + 2, 72, 0.8, { lift: 17 });
  for (const y of [1.9, 0.95, -0.95, -1.9]) { const c = I(sx + 0.5, y, z1 - 12); lampion(g, c[0], c[1], 1.05); }
  for (const x of [-1.7, 0]) { const c = I(x, sy + 0.5, z1 - 12); lampion(g, c[0], c[1], 1); }
  sign(g, I(sx + 0.56, 0, z1 - 4), '여관', 'x', { w: 62, back: '#5c1c1a' });
};
/** 역참: 파발 깃발과 말을 매는 곳 */
const station = (g) => {
  const r = rng(16), { sx, sy } = HALL, zb = 9, zt = 80;
  base(g, r, sx + 0.1, sy + 0.1, zb);
  wall(g, r, [-sx, sy], [sx, sy], zb, zt, 0.86, ['red', 'red', 'window', 'wall']); 
  wall(g, r, [sx, sy], [sx, -sy], zb, zt, 0.84, ['dark', 'dark', 'door', 'window']);
  // 마구간의 여물통과 말 머리
  const P = (y, z) => I(sx + 0.03, y, z);
  for (const y of [1.45, 0.5]) { const [x, q] = P(y, 40); vol(g, smooth([[x - 7, q + 14], [x - 9, q - 4], [x - 3, q - 17], [x + 3, q - 22], [x + 8, q - 15], [x + 18, q - 3], [x + 16, q + 4], [x + 6, q + 1], [x + 7, q + 16]]), y > 1 ? '#7a4c2e' : '#4a3226', 5); stroke(g, smooth([[x - 8, q - 4], [x - 4, q - 17], [x + 3, q - 24]], false), '#1c1210', 4); g.fillStyle = '#100a08'; g.fill(ellipse(x + 6, q - 9, 1.5, 1.7)); }
  vol(g, quad(P(1.95, 20), P(0.05, 20), P(0.05, 34), P(1.95, 34)), '#8a5c38', 4); stroke(g, poly([P(1.95, 27), P(0.05, 27)], false), 'rgba(30,16,10,.5)', 1.2);
  tiled(g, r, sx, sy, 0.55, zt + 2, 72, 1.35);
  const [fx, fy] = I(sx + 0.35, -sy + 0.1); vol(g, capsule([fx, fy], [fx, fy - 176], 3.4, 2.4), '#6b4730', 2);
  cloth(g, smooth([[fx + 2, fy - 172], [fx + 28, fy - 176], [fx + 56, fy - 166], [fx + 54, fy - 126], [fx + 26, fy - 134], [fx + 2, fy - 128]]), '#b8322a'); g.save(); g.fillStyle = '#f7e6b4'; g.font = `900 25px ${FONT}`; g.textAlign = 'center'; g.fillText('역', fx + 29, fy - 142); g.restore();
  sign(g, I(sx + 0.56, -0.6, zt - 2), '역참', 'x', { w: 62, back: '#1f3a34' });
};
/** 보따리상의 난전: 차일을 치고 봇짐을 풀어 놓았다 */
const stall = (g) => {
  const r = rng(17), s = 1.15, zt = 86;
  g.fillStyle = 'rgba(6,10,8,.4)'; g.fill(quad(I(-1.3, -1.2), I(1.6, -1.2), I(1.6, 1.5), I(-1.3, 1.5)));
  pillar(g, -s, -s, 0, zt, 3, WOOD); pillar(g, s, -s, 0, zt, 3, WOOD); pillar(g, -s, s, 0, zt - 12, 3, WOOD);
  vol(g, quad(I(-1.05, 0.9, 2), I(1.05, 0.9, 2), I(1.05, -0.8, 2), I(-1.05, -0.8, 2)), '#7a2f3a', 4); stroke(g, quad(I(-0.95, 0.8, 2), I(0.95, 0.8, 2), I(0.95, -0.7, 2), I(-0.95, -0.7, 2)), '#d9ad53', 1.6);
  for (const [x, y, k, c] of [[-0.6, -0.4, 17, '#3f6f8c'], [0.3, -0.5, 21, '#a8432f'], [0.8, 0.0, 15, '#5f7d3c'], [-0.75, 0.25, 13, '#8a5a9a']]) { const [px, py] = I(x, y, 4); vol(g, smooth([[px - k, py], [px - k * 0.9, py - k], [px, py - k * 1.35], [px + k * 0.9, py - k], [px + k, py], [px, py + 5]]), c, 5); vol(g, ellipse(px - 4, py - k * 1.5, 5, 4), c, 2); vol(g, ellipse(px + 4, py - k * 1.5, 5, 4), c, 2); }
  for (let i = 0; i < 5; i++) { const [px, py] = I(-0.5 + i * 0.32, 0.62, 5); if (i % 2) { stroke(g, poly([[px - 10, py + 3], [px + 12, py - 8]], false), '#c9d2dc', 3); stroke(g, poly([[px - 13, py + 5], [px - 8, py + 2]], false), '#5a3420', 4); } else { vol(g, quad([px - 9, py - 6], [px + 7, py - 6], [px + 7, py + 4], [px - 9, py + 4]), ['#2b4f7a', '#2b4f7a', '#8a2f2a', '#8a2f2a', '#c9973e'][i], 3); stroke(g, poly([[px - 5, py - 4], [px - 5, py + 2]], false), '#f0e2bc', 2.4); } }
  pillar(g, s, s, 0, zt - 12, 3, WOOD);
  const e = 1.42; for (let i = 0; i < 8; i++) { const [a, b] = [lerp(-e, e, i / 8), lerp(-e, e, (i + 1) / 8)]; cloth(g, quad(I(a, -e, zt + 4), I(b, -e, zt + 4), I(b, e, zt - 16), I(a, e, zt - 16)), i % 2 ? '#efe2c2' : '#b5503a'); cloth(g, poly([I(a, e, zt - 16), I(b, e, zt - 16), I((a + b) / 2, e, zt - 30)]), i % 2 ? '#e2d3ae' : '#983e2c'); }
  void r;
};
const board = (g) => {
  const r = rng(18); g.fillStyle = 'rgba(8,14,10,.4)'; g.fill(ellipse(0, 4, 66, 15));
  for (const s of [-1, 1]) bark(g, r, [[s * 56, 4, 5], [s * 56, -92, 4.4]], '#6b4730');
  vol(g, quad([-54, -20], [54, -20], [54, -84], [-54, -84]), '#8a6040', 5); for (let i = 1; i < 5; i++) stroke(g, poly([[-54, -20 - i * 13], [54, -20 - i * 13]], false), 'rgba(30,16,10,.5)', 1);
  for (const [x, y, w, h, a] of [[-34, -54, 27, 40, -0.05], [0, -56, 30, 44, 0.03], [34, -50, 25, 33, 0.06]]) { g.save(); g.translate(x, y); g.rotate(a); vol(g, quad([-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]), '#efe3c4', 2); for (let c = 0; c < 4; c++) for (let l = 0; l < 6; l++) if (r() < 0.8) stroke(g, poly([[w / 2 - 5 - c * 6, -h / 2 + 6 + l * (h - 10) / 6], [w / 2 - 6 - c * 6 + r() * 2, -h / 2 + 9 + l * (h - 10) / 6]], false), '#2a1c18', 1.5); if (x > 10) { g.fillStyle = '#b8322a'; g.fillRect(-w / 2 + 3, h / 2 - 10, 7, 7); } g.restore(); }
  vol(g, poly([[-78, -86], [78, -86], [60, -112], [-60, -112]]), '#565d69', 7, { detail: (c) => { for (let i = 0; i <= 18; i++) { const t = i / 18; stroke(c, poly([[lerp(-78, 78, t), -86], [lerp(-60, 60, t), -112]], false), 'rgba(8,9,16,.7)', 2.2); stroke(c, poly([[lerp(-78, 78, t) + 2, -86], [lerp(-60, 60, t) + 2, -112]], false), 'rgba(205,212,226,.5)', 1); } } });
  stroke(g, poly([[-62, -113], [62, -113]], false), '#14151c', 8); stroke(g, poly([[-62, -114], [62, -114]], false), '#7b8290', 5);
};
const lamp = (g) => { const r = rng(19); g.fillStyle = 'rgba(8,14,10,.4)'; g.fill(ellipse(0, 2, 18, 6)); bark(g, r, [[0, 2, 4.4], [0, -132, 3]], '#5a3a26'); bark(g, r, [[0, -128, 2.6], [22, -134, 2]], '#5a3a26'); lampion(g, 20, -106, 1.45); };
const jars = (g) => { for (const [x, y, k] of [[-26, -8, 1.3], [4, -12, 1.55], [30, -6, 1.15], [-12, 8, 0.95], [18, 10, 1.05]]) jar(g, x, y, k); };
const hay = (g) => { const r = rng(21); g.fillStyle = 'rgba(8,14,10,.4)'; g.fill(ellipse(3, 6, 46, 15)); vol(g, smooth([[-38, 4], [-37, -30], [-20, -62], [0, -80], [20, -62], [37, -30], [38, 4], [0, 14]]), '#b8954c', 14, { shade: 'rgba(30,18,10,.65)', detail: (c) => { for (let i = 0; i < 700; i++) { const y = 12 - r() * 90, x = (r() * 2 - 1) * 40; stroke(c, poly([[x, y], [x * 1.05, y + 6 + r() * 8]], false), rgb(mix3([104, 76, 36], [234, 202, 122], r()), 0.8), 1); } } }); stroke(g, smooth([[-34, -34], [0, -26], [34, -34]], false), '#6a4a24', 2.6); };
const cart = (g) => {
  const r = rng(22); g.fillStyle = 'rgba(8,14,10,.4)'; g.fill(ellipse(0, 6, 78, 18));
  stroke(g, poly([[30, -26], [84, -14]], false), '#5a3a26', 5); stroke(g, poly([[24, -36], [80, -26]], false), '#4a2e1c', 4);
  vol(g, quad([-62, -30], [34, -22], [48, -36], [-44, -46]), '#8a5c38', 4); vol(g, quad([-62, -30], [34, -22], [34, -34], [-62, -42]), '#7a5030', 3);
  for (const [x, y, k, c] of [[-38, -44, 17, '#b89a62'], [-10, -44, 19, '#a5854f'], [16, -40, 15, '#b89a62'], [-24, -62, 16, '#c2a66c']]) vol(g, smooth([[x - k, y + 8], [x - k, y - 6], [x, y - 13], [x + k, y - 6], [x + k, y + 8], [x, y + 12]]), c, 5);
  for (const x of [-30]) { stroke(g, ellipse(x, -10, 21, 21), '#2e1c12', 7); stroke(g, ellipse(x, -10, 21, 21), '#8a5c38', 4); for (let i = 0; i < 8; i++) { const a = (i * PI) / 4 + r() * 0.05; stroke(g, poly([[x, -10], [x + cos(a) * 19, -10 + sin(a) * 19]], false), '#6b4730', 3); } vol(g, ellipse(x, -10, 5, 5), '#4a2e1c', 2); }
};
const rack = (g) => {
  const r = rng(23); g.fillStyle = 'rgba(8,14,10,.4)'; g.fill(ellipse(0, 4, 52, 12));
  for (const s of [-1, 1]) bark(g, r, [[s * 44, 4, 4], [s * 44, -66, 3.6]], '#6b4730');
  for (const [x, l] of [[-28, 90], [-12, 82], [4, 88], [20, 78]]) { stroke(g, poly([[x, 0], [x + 4, -l]], false), '#7d5434', 4); vol(g, x % 8 ? poly([[x + 1, -l], [x + 4, -l - 18], [x + 8, -l]]) : smooth([[x + 1, -l], [x - 2, -l - 14], [x + 10, -l - 22], [x + 8, -l]]), '#aab4c0', 2); stroke(g, poly([[x + 4, -l + 2], [x + 9, -l + 12]], false), '#b8322a', 2.6); }
  for (const y of [-56, -22]) bark(g, r, [[-48, y, 3.4], [48, y, 3.4]], '#8a5c38');
};
const PINK = [[88, 44, 66], [146, 78, 104], [206, 128, 152], [240, 178, 194], [255, 224, 230]];

export { GRN, HALL, PLASTER, RED, WOOD, base, cloth, jar, sign, smithy, station, tiled, wall, warehouse };
const TOWN_DRAW = {
  dojang0: dojang, smithy0: smithy, store0: store, warehouse0: warehouse, inn0: inn, station0: station, stall0: stall, thatch0: house(83, false),
  board0: board, lamp0: lamp, jars0: jars, hay0: hay, cart0: cart, rack0: rack,
  cherry0: broad(61, 200, 11, PINK, [[-44, -120, 44], [42, -126, 46], [0, -160, 50], [-8, -112, 44], [30, -96, 32]]), cherry1: broad(62, 158, 9, PINK, [[-32, -98, 36], [34, -102, 36], [2, -132, 38], [0, -88, 34]]),
};
export function paintAll(assets, DRAW = TOWN_DRAW, RES = 1.5) {
  const out = {};
  for (const [key, a] of Object.entries(assets)) {
    const big = Object.assign(document.createElement('canvas'), { width: a.width * RES * SS, height: a.height * RES * SS }), g = big.getContext('2d');
    g.setTransform(RES * SS, 0, 0, RES * SS, (a.width / 2) * RES * SS, a.height * a.originY * RES * SS); DRAW[key](g);
    const c = Object.assign(document.createElement('canvas'), { width: a.width * RES, height: a.height * RES }), h = c.getContext('2d'); h.imageSmoothingQuality = 'high'; h.drawImage(big, 0, 0, c.width, c.height); out[key] = c;
  }
  return out;
}
export const build = () => paintAll({ ...TOWN_HOUSES });
