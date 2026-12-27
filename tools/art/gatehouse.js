/** 성문과 궁문, 큰 전각이 함께 쓰는 그리기 도구. x는 동서, y는 남북이고 남쪽과 동쪽 면이 보인다 */
import { I, pillar, planks, quad, rgb, roofFace, tilePattern } from './props.js';
import { ellipse, lerp, mix3, poly, rng, smooth, stroke, vol, min } from './paint.js';
import { GRN, RED, wall } from './town.js';

const FONT = '"Noto Serif CJK KR","Noto Serif KR","Nanum Myeongjo","Noto Sans CJK KR","Noto Sans KR",serif';
/** 다듬은 돌을 줄 맞춰 쌓은 면. a에서 b까지 z0에서 z1까지, 위로 갈수록 돌이 작아진다. hole(t, z)이 참이면 비워 둔다 */
export function masonry(g, r, a, b, z0, z1, k, { rows = 6, size = 0.62, tone = [[182, 174, 156], [140, 134, 122]] } = {}) {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]), P = (t, z) => I(lerp(a[0], b[0], t), lerp(a[1], b[1], t), z), H = z1 - z0;
  const lines = [0]; for (let j = 0, w = 0, all = 0; j < rows; j++) all += 1.5 - j / rows, j === rows - 1 && (() => { for (let i = 0; i < rows; i++) { w += 1.5 - i / rows; lines.push(w / all); } })();
  g.fillStyle = rgb(mix3(tone[0], tone[1], 0.7).map((v) => v * k * 0.6)); g.fill(quad(P(0, z0), P(1, z0), P(1, z1), P(0, z1)));
  for (let j = 0; j < rows; j++) {
    const n = Math.max(1, Math.round(len / (size * (1.25 - (j / rows) * 0.4)))), o = j % 2 ? 0.5 : 0;
    for (let i = 0; i <= n; i++) {
      const t0 = Math.max(0, (i - o + (r() - 0.5) * 0.16) / n), t1 = Math.min(1, (i + 1 - o + (r() - 0.5) * 0.16) / n); if (t1 - t0 < 0.01) continue;
      const path = quad(P(t0, z0 + H * lines[j] + 0.6), P(t1, z0 + H * lines[j] + 0.6), P(t1, z0 + H * lines[j + 1] - 0.4), P(t0, z0 + H * lines[j + 1] - 0.4));
      const c = mix3(tone[0], tone[1], r()).map((v, m) => v * k * (0.94 + r() * 0.1) + (m === 0 ? r() * 6 : 0));
      vol(g, path, rgb(c), 3, { line: 'rgba(20,18,20,.55)', shade: 'rgba(16,14,26,.4)', light: `rgba(255,244,216,${0.35 * k})` });
      if (r() < 0.3) { const q = P(lerp(t0, t1, 0.3 + r() * 0.4), z0 + H * lerp(lines[j], lines[j + 1], 0.2 + r() * 0.5)); g.fillStyle = r() < 0.5 ? `rgba(78,92,56,${0.24 * k + 0.05})` : 'rgba(40,36,34,.16)'; g.fill(ellipse(q[0], q[1], 5 + r() * 9, 2 + r() * 3)); }
    }
  }
  return P;
}
/** 여장. 성벽 위에 이어 쌓은 낮은 담으로, 한 토막마다 총안을 셋 낸다 */
export function parapet(g, r, a, b, z, k, n, h = 24) {
  for (let i = 0; i < n; i++) {
    const [t0, t1] = [(i + 0.04) / n, (i + 0.96) / n], P = (t, q) => I(lerp(a[0], b[0], t), lerp(a[1], b[1], t), q);
    vol(g, quad(P(t0, z), P(t1, z), P(t1, z + h), P(t0, z + h)), rgb([190 * k, 182 * k, 164 * k]), 3, { line: 'rgba(20,18,20,.6)', detail: (c) => { for (const v of [0.34, 0.68]) stroke(c, poly([P(t0, z + h * v), P(t1, z + h * v)], false), 'rgba(40,36,36,.45)', 1); for (let j = 0; j < 5; j++) { const t = lerp(t0, t1, r()); stroke(c, poly([P(t, z), P(t, z + h * 0.34)], false), 'rgba(40,36,36,.35)', 0.9); } } });
    for (const m of [0.25, 0.5, 0.75]) { const t = lerp(t0, t1, m), w = 0.035 * (t1 - t0) * 2; g.fillStyle = 'rgba(18,14,16,.85)'; g.fill(quad(P(t - w, z + h * 0.42), P(t + w, z + h * 0.42), P(t + w, z + h * 0.74), P(t - w, z + h * 0.74))); }
    vol(g, quad(P(t0 - 0.01, z + h), P(t1 + 0.01, z + h), P(t1, z + h + 5), P(t0, z + h + 5)), rgb([150 * k, 146 * k, 138 * k]), 2);
  }
}
/** 남쪽 면의 무지개문. u는 문의 가운데, w는 폭의 절반, h는 높이. shut이면 붉은 판문을 닫아 둔다 */
export function arch(g, r, v, u, w, h, shut) {
  const curve = (k, top) => [I(u - w * k, v, 0), ...Array.from({ length: 13 }, (_, i) => { const a = Math.PI * (1 - i / 12); return I(u + Math.cos(a) * w * k, v, top - w * 34 + Math.sin(a) * w * 34 * (k > 1 ? 1.22 : 1)); }), I(u + w * k, v, 0)];
  const outer = curve(1.2, h), inner = curve(1, h);
  g.fillStyle = 'rgb(196,188,170)'; g.fill(poly(outer)); stroke(g, poly(outer, false), 'rgba(20,18,20,.7)', 1.6);
  for (let i = 1; i < 14; i++) stroke(g, poly([outer[i], inner[i]], false), 'rgba(24,20,22,.6)', 1.3);
  g.save(); g.clip(poly(inner));
  const [x0, y0] = I(u - w, v, h), [x1, y1] = I(u + w, v, 0), dark = g.createLinearGradient(x0, y0 - 20, x1, y1);
  dark.addColorStop(0, '#0e0b0e'); dark.addColorStop(1, '#3a332c'); g.fillStyle = dark; g.fill(poly(inner));
  if (shut) {
    for (const s of [-1, 1]) { const path = quad(I(u, v, 0), I(u + s * w, v, 0), I(u + s * w, v, h), I(u, v, h)); vol(g, path, '#7c2c22', 4); for (let j = 1; j < 6; j++) stroke(g, poly([I(u + (s * w * j) / 6, v, 0), I(u + (s * w * j) / 6, v, h)], false), 'rgba(30,8,8,.5)', 1.2); for (let q = 0; q < 6; q++) for (let j = 0; j < 4; j++) { const c = I(u + s * w * (0.14 + j * 0.24), v, 8 + (q * h) / 6); vol(g, ellipse(c[0], c[1], 1.8, 1.8), '#c9a24a', 1); } }
    stroke(g, poly([I(u, v, 0), I(u, v, h)], false), '#200a0a', 2.6);
  } else { // 안쪽 옆벽과 저편의 빛, 안으로 열어 둔 철갑 판문
    g.fillStyle = 'rgba(150,140,122,.32)'; g.fill(quad(I(u - w, v, 0), I(u - w, v - 2.2, 0), I(u - w, v - 2.2, h), I(u - w, v, h)));
    g.fillStyle = 'rgba(236,218,176,.55)'; g.fill(poly([I(u - w * 0.2, v - 1.5, 4), I(u + w * 0.95, v - 1.5, 4), I(u + w * 0.95, v - 1.5, h * 0.52), I(u + w * 0.4, v - 1.5, h * 0.66), I(u - w * 0.2, v - 1.5, h * 0.5)]));
    const leaf = quad(I(u - w, v, 0), I(u - w * 0.72, v - 0.9, 0), I(u - w * 0.72, v - 0.9, h * 0.86), I(u - w, v, h * 0.86)); vol(g, leaf, '#4c4a4a', 3); for (let q = 0; q < 7; q++) { const a = I(u - w, v, 6 + q * 12), b = I(u - w * 0.72, v - 0.9, 6 + q * 12); stroke(g, poly([a, b], false), 'rgba(190,190,190,.35)', 1.2); }
  }
  g.restore(); stroke(g, poly(inner, false), 'rgba(16,12,14,.85)', 2);
}
/** 처마 아래의 단청과 공포 */
const brackets = (g, a, b, z, k, n) => { const P = (t, q) => I(lerp(a[0], b[0], t), lerp(a[1], b[1], t), q); vol(g, quad(P(0, z - 13), P(1, z - 13), P(1, z + 4), P(0, z + 4)), k > 0.8 ? GRN : '#1f4a3e', 3); for (let i = 0; i < n; i++) { const c = P((i + 0.5) / n, z - 4); g.fillStyle = ['#c8463a', '#e2b04a', '#4a7fb5'][i % 3]; g.fill(ellipse(c[0], c[1], 3.4, 4)); g.fillStyle = '#efe6cf'; g.fill(ellipse(c[0], c[1], 1.3, 1.6)); } };
/** 네 면에서 모여드는 지붕의 보이는 두 면. 위쪽 끝이 tx, ty만큼 남으면 아래층 지붕이고, ty가 0이면 우진각이다 */
export function hipRoof(g, r, sx, sy, e, z0, z1, tx, ty, lift) {
  const [ex, ey] = [sx + e, sy + e], opt = { lift, sag: 0.45 }, z = [z0, z1];
  for (let i = 0; i <= 34; i++) { const t = lerp(-ex, ex, i / 34), s = lerp(-ey, ey, i / 34); stroke(g, poly([I(t * 0.9, sy, z0 + 6), I(t, ey, z0)], false), '#5e2a1e', 2.8); stroke(g, poly([I(sx, s * 0.88, z0 + 6), I(ex, s, z0)], false), '#3f1c16', 2.8); }
  const F1 = roofFace(g, r, [-ex, ey], [ex, ey], [-tx, ty], [tx, ty], z, { ...opt, color: '#5d6470', pattern: tilePattern(false) });
  const F2 = roofFace(g, r, [ex, ey], [ex, -ey], [tx, ty + 0.02], [tx, -ty - 0.02], z, { ...opt, color: '#494f5b', dark: true, pattern: tilePattern(true) });
  const top = [I(-tx, ty, z1), I(tx, ty, z1)];
  for (const l of [F1.line(0), F1.line(1), F2.line(1), top]) { stroke(g, poly(l, false), '#14151c', 9); stroke(g, poly(l, false), '#7b8290', 5.6); stroke(g, poly(l.map((q) => [q[0] - 1, q[1] - 1.6]), false), 'rgba(230,236,245,.6)', 1.4); }
  for (const f of [F1, F2]) for (let i = 0; i <= 40; i++) { const q = f.at(i / 40, 0); vol(g, ellipse(q[0], q[1] + 2, 2.6, 2.8), f === F1 ? '#8b919c' : '#5b616d', 1.6); }
  for (const l of [F1.line(1), F1.line(0), F2.line(1)]) for (const m of [1, 2, 3]) { const q = l[m]; vol(g, smooth([[q[0] - 3, q[1]], [q[0] - 2, q[1] - 8], [q[0] + 2, q[1] - 8], [q[0] + 3, q[1]]]), '#6a717e', 1.4); }
  if (ty === 0) for (const q of top) vol(g, smooth([[q[0] - 7, q[1] + 4], [q[0] - 6, q[1] - 13], [q[0], q[1] - 19], [q[0] + 6, q[1] - 13], [q[0] + 7, q[1] + 4]]), '#6a717e', 3);
}
/** 두 층 문루. sx, sy는 아래층 벽까지의 절반 길이, bays는 앞면과 옆면의 칸 수 */
export function twoStorey(g, r, { sx, sy, z, bays, low = 'dark', high = 'red', rise = 92, floor = 58 }) {
  const front = Array(bays[0]).fill(low), side = Array(bays[1]).fill(low === 'dark' ? 'red' : low), z1 = z + floor, z2 = z1 + 34, z3 = z2 + 40, [ux, uy] = [sx * 0.86, sy * 0.78];
  // 뒤쪽 지붕면이 조금 보인다
  wall(g, r, [-sx, sy], [sx, sy], z, z1, 0.95, front, RED); wall(g, r, [sx, sy], [sx, -sy], z, z1, 0.6, side, RED);
  if (low === 'dark') { for (const v of [10, 24]) stroke(g, poly([I(-sx, sy, z + v), I(sx, sy, z + v)], false), '#9a3a2c', 3); for (let i = 0; i <= bays[0] * 7; i++) { const t = lerp(-sx, sx, i / (bays[0] * 7)); stroke(g, poly([I(t, sy, z), I(t, sy, z + 24)], false), '#7c2a20', 1.6); } }
  brackets(g, [-sx, sy], [sx, sy], z1, 1, bays[0] * 5); brackets(g, [sx, sy], [sx, -sy], z1, 0.6, bays[1] * 5);
  hipRoof(g, r, sx, sy, 0.62, z1 + 3, z2, ux, uy, 15);
  wall(g, r, [-ux, uy], [ux, uy], z2 - 4, z3, 0.95, Array(bays[0]).fill(high), RED); wall(g, r, [ux, uy], [ux, -uy], z2 - 4, z3, 0.6, Array(bays[1]).fill(high), RED);
  brackets(g, [-ux, uy], [ux, uy], z3, 1, bays[0] * 5); brackets(g, [ux, uy], [ux, -uy], z3, 0.6, bays[1] * 5);
  vol(g, smooth([I(-ux - 0.5, -uy - 0.5, z3 + 16), I(0, -uy - 0.5, z3 + 4), I(ux + 0.5, -uy - 0.5, z3 + 20), I(ux * 0.55, 0, z3 + rise), I(-ux * 0.55, 0, z3 + rise)]), '#363b45', 5);
  hipRoof(g, r, ux, uy, 0.72, z3 + 3, z3 + rise, ux * 0.55, 0, 20);
  return { z1, z2, z3, uy, sy };
}
/** 남쪽 면에 붙이는 현판. 글자를 세로로 세우면 tall이다 */
export function plaque(g, at, text, { tall = false, size = 20 } = {}) {
  const n = [...text].length, [w, h] = tall ? [size + 12, n * (size + 3) + 10] : [n * (size + 3) + 14, size + 12];
  g.save(); g.translate(...at); g.transform(0.894, 0.447, 0, 1, 0, 0); g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(-w / 2 + 2, -h / 2 + 3, w, h);
  vol(g, quad([-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]), '#17120f', 3); g.strokeStyle = '#a8432f'; g.lineWidth = 3; g.strokeRect(-w / 2 + 1.5, -h / 2 + 1.5, w - 3, h - 3); g.strokeStyle = '#d9ad53'; g.lineWidth = 1; g.strokeRect(-w / 2 + 4, -h / 2 + 4, w - 8, h - 8);
  g.fillStyle = '#f4ecd6'; g.font = `900 ${size}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
  [...text].forEach((c, i) => { const o = (i - (n - 1) / 2) * (size + 3); g.fillText(c, tall ? 0 : o, (tall ? o : 0) + 1); }); g.restore();
}
/** 돌과 흙으로 쌓고 기와를 인 담. south면 동서로 뻗어 남쪽 면이, 아니면 남북으로 뻗어 동쪽 면이 보인다 */
export const damWall = (seed, south, h, { L = 1.52, thick = 0.24, tone, rows = 4, plaster = 0.45 } = {}) => (g) => {
  const r = rng(seed), P = (u, v) => (south ? [u, v] : [v, u]), k = south ? 0.95 : 0.7, zp = h * (1 - plaster);
  g.fillStyle = 'rgba(6,10,8,.36)'; g.fill(quad(I(...P(-L, -thick)), I(...P(L, -thick)), I(...P(L, thick + 0.5)), I(...P(-L, thick + 0.5))));
  const end = south ? [[L, thick], [L, -thick]] : [[-thick, L], [thick, L]];
  masonry(g, r, P(-L, thick), P(L, thick), 0, zp, k, { rows, size: 0.42, tone });
  const top = quad(I(...P(-L, thick), zp), I(...P(L, thick), zp), I(...P(L, thick), h), I(...P(-L, thick), h));
  vol(g, top, rgb([206 * k, 188 * k, 152 * k]), 4, { detail: (c) => { for (const v of [0.35, 0.7]) for (let i = 0; i < 9; i++) { const q = I(...P(lerp(-L, L, (i + 0.5) / 9 + (v > 0.5 ? 0.05 : 0)), thick), lerp(zp, h, v)); c.fillStyle = `rgba(${120 * k | 0},${110 * k | 0},${98 * k | 0},.8)`; c.fill(ellipse(q[0], q[1], 8, 3.6, south ? 0.46 : -0.46)); } } });
  const [a, b] = end; const kk = south ? 0.62 : 0.95; vol(g, quad(I(...a), I(...b), I(...b, h), I(...a, h)), rgb([176 * kk, 162 * kk, 138 * kk]), 3);
  { const [q, w] = south ? [[L, thick], [L, -thick]] : [[-thick, L], [thick, L]], m = [(q[0] + w[0]) / 2, (q[1] + w[1]) / 2]; g.fillStyle = rgb([150 * kk, 136 * kk, 112 * kk]); g.fill(poly([I(...q, h - 1), I(...w, h - 1), I(...m, h + 17)])); }
  const e = thick + 0.2, opt = { lift: 0, sag: 0.5 };
  vol(g, quad(I(...P(-L, -e), h - 2), I(...P(L, -e), h - 2), I(...P(L, 0), h + 17), I(...P(-L, 0), h + 17)), '#3d434e', 2);
  const F = roofFace(g, r, P(-L, e), P(L, e), P(-L, 0), P(L, 0), [h - 2, h + 17], { ...opt, color: south ? '#5d6470' : '#4b515d', dark: !south, pattern: tilePattern(!south) });
  const ridge = [I(...P(-L, 0), h + 17), I(...P(L, 0), h + 17)]; stroke(g, poly(ridge, false), '#14151c', 7, 'butt'); stroke(g, poly(ridge, false), '#7b8290', 4.4, 'butt');
  for (let i = 0; i <= 18; i++) { const q = F.at(i / 18, 0); vol(g, ellipse(q[0], q[1] + 1, 2.2, 2.4), south ? '#8b919c' : '#5b616d', 1.4); }
};
void [min, pillar, planks];
