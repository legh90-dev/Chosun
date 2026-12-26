/** 나무, 바위, 건물 등 배경 물체. 크기와 밑동 위치는 게임의 manifest를 그대로 읽는다 */
import { ENVIRONMENT } from '/src/assets/manifest/environment.ts';
import { capsule, ellipse, glow, lerp, mix3, poly, rng, smooth, stroke, vol, sin, cos, PI, abs, max, min, hypot } from './paint.js';

const RES = 1.5, SS = 2;
const rgb = (c, a = 1) => `rgba(${c.map((v) => max(0, min(255, v)) | 0).join()},${a})`;

/** 잎 뭉치: 어두운 속부터 빛 받는 바깥 잎까지 붓터치를 겹친다 */
function foliage(g, r, cx, cy, rx, ry, pal, o = {}) {
  const blob = [];
  for (let i = 0; i < 14; i++) { const a = (i / 14) * PI * 2, k = 0.86 + r() * 0.24; blob.push([cx + cos(a) * rx * k, cy + sin(a) * ry * k]); }
  g.fillStyle = rgb(pal[0]); g.fill(smooth(blob));
  const n = (o.density ?? 1) * rx * ry * 0.34, size = o.size ?? 4.4;
  for (let pass = 0; pass < 3; pass++) for (let i = 0; i < n / 3; i++) {
    const a = r() * PI * 2, d = Math.sqrt(r()) * (1.06 - pass * 0.07);
    const dx = cos(a) * d, dy = sin(a) * d;
    const light = -dx * 0.42 - dy * 0.72 + (r() - 0.5) * 0.6 + pass * 0.14 - 0.12;
    const t = max(0, min(0.999, light * 0.55 + 0.42)) * (pal.length - 1);
    const col = mix3(pal[t | 0], pal[(t | 0) + 1], t % 1);
    const x = cx + dx * rx, y = cy + dy * ry, s = size * (0.6 + r() * 0.7);
    g.fillStyle = rgb(col, 0.92);
    if (o.needle) { const q = -PI / 2 + dx * 1.1 + (r() - 0.5) * 0.9; stroke(g, poly([[x, y], [x + cos(q) * s * 1.5, y + sin(q) * s * 1.1]], false), rgb(col, 0.95), 1.15); }
    else g.fill(ellipse(x, y, s * 0.62, s * 0.36, r() * PI));
  }
}
function bark(g, r, pts, color, dark = 'rgba(20,12,10,.55)') {
  for (let i = 0; i < pts.length - 1; i++) stroke(g, capsule(pts[i], pts[i + 1], pts[i][2], pts[i + 1][2]), 'rgba(14,10,10,.8)', 1.6);
  for (let i = 0; i < pts.length - 1; i++) {
    const [a, b] = [pts[i], pts[i + 1]], path = capsule(a, b, a[2], b[2]);
    vol(g, path, color, a[2] * 0.8, { line: 'rgba(0,0,0,0)', detail: (h) => {
      const len = hypot(b[0] - a[0], b[1] - a[1]);
      for (let k = 0; k < len * a[2] * 0.09; k++) { const t = r(), o = (r() - 0.5) * 2 * a[2], x = lerp(a[0], b[0], t) + o, y = lerp(a[1], b[1], t); stroke(h, poly([[x, y], [x + (b[0] - a[0]) / len * 6 + (r() - 0.5) * 3, y + (b[1] - a[1]) / len * 6]], false), r() < 0.7 ? dark : 'rgba(240,200,160,.25)', 0.9); }
    } });
  }
}
const roots = (g, w, color) => { for (const s of [-1, -0.3, 0.6, 1]) vol(g, capsule([s * w * 0.4, -5], [s * w * 1.35, 2 + abs(s)], w * 0.42, 1.2), color, 3, { line: 'rgba(14,10,10,.5)' }); };

const PINE = [[16, 32, 26], [26, 52, 36], [44, 78, 46], [78, 110, 56], [128, 150, 78]];
const MAPLE = [[62, 18, 14], [112, 34, 20], [164, 62, 26], [206, 100, 38], [240, 160, 70]];
const OAK = [[20, 34, 16], [38, 60, 26], [66, 92, 34], [106, 130, 48], [160, 172, 78]];
const TRUNK = '#7a4630', GREY = '#5d4b3e';

function pine(seed, h, pads, w) {
  return (g) => {
    const r = rng(seed), b = (seed % 2 ? 1 : -1);
    const T = [[0, -2, w], [b * 7, -h * 0.28, w * 0.8], [-b * 5, -h * 0.55, w * 0.62], [b * 4, -h * 0.84, w * 0.36]];
    roots(g, w, TRUNK);
    for (const [x, y, rx] of pads) { // 가지
      const k = min(0.95, -y / h), i = min(2, (k * 3.4) | 0), s = mix3(T[i], T[i + 1], 0.5);
      bark(g, r, [[s[0], s[1], w * 0.3], [x * 0.6, y + 6, w * 0.16]], TRUNK); void rx;
    }
    bark(g, r, T, TRUNK);
    for (const [x, y, rx] of [...pads].sort((p, q) => q[1] - p[1])) {
      g.fillStyle = 'rgba(8,16,14,.35)'; g.fill(ellipse(x, y + rx * 0.24, rx * 0.86, rx * 0.2));
      foliage(g, r, x, y, rx, rx * 0.36, PINE, { needle: true, density: 2.7, size: 5 });
    }
  };
}
function broad(seed, h, w, pal, blobs, color = GREY) {
  return (g) => {
    const r = rng(seed);
    roots(g, w, color);
    bark(g, r, [[0, -2, w], [3, -h * 0.25, w * 0.75], [-2, -h * 0.5, w * 0.6]], color);
    for (const [x, y] of blobs) bark(g, r, [[-1, -h * 0.4, w * 0.4], [x * 0.7, y * 0.9, w * 0.15]], color);
    for (const [x, y, q] of [...blobs].sort((a, b) => b[1] - a[1])) foliage(g, r, x, y, q, q * 0.78, pal, { density: 1.7 });
  };
}

function rockShape(g, r, w, h, moss = 1) {
  const top = [], n = 8;
  for (let i = 0; i <= n; i++) { const a = PI + (i / n) * PI; top.push([cos(a) * w * (0.92 + r() * 0.16), sin(a) * h * (0.78 + r() * 0.34) - 2]); }
  const base = [[w * 0.9, 8], [w * 0.45, 15], [-w * 0.1, 17], [-w * 0.6, 13], [-w * 0.98, 5]];
  const path = poly([...top, ...base]);
  g.fillStyle = 'rgba(8,14,10,.4)'; g.fill(ellipse(0, 8, w * 1.12, w * 0.36));
  vol(g, path, '#77766f', 9, { shade: 'rgba(16,20,34,.75)', light: 'rgba(255,240,210,.5)', detail: (k) => {
    // 빛 받는 윗면과 그늘진 옆면을 면으로 나눈다
    const c = [w * (0.05 + r() * 0.2), -h * 0.38];
    k.fillStyle = 'rgba(236,226,200,.26)'; k.fill(poly([top[1], top[2], top[3], top[4], c, [-w * 0.55, -h * 0.12]]));
    k.fillStyle = 'rgba(14,18,34,.42)'; k.fill(poly([top[6], top[7], top[8], base[0], base[1], [w * 0.2, 14], c]));
    k.fillStyle = 'rgba(14,18,34,.2)'; k.fill(poly([c, [w * 0.2, 14], base[3], [-w * 0.55, -h * 0.12]]));
    stroke(k, poly([top[4], c, [w * 0.2, 14]], false), 'rgba(12,12,20,.55)', 1.2);
    stroke(k, poly([[-w * 0.55, -h * 0.12], c], false), 'rgba(255,245,220,.35)', 1);
    for (let i = 0; i < w * 5; i++) { k.fillStyle = r() < 0.5 ? 'rgba(20,20,28,.25)' : 'rgba(240,235,215,.2)'; k.fillRect((r() - 0.5) * 2 * w, -h + r() * (h + 16), 1 + r() * 2, 1 + r()); }
    for (let i = 0; i < 4; i++) { const x = (r() - 0.5) * w * 1.5, y = -h * r() * 0.9; stroke(k, poly([[x, y], [x + 4 - r() * 8, y + 8], [x + 8 - r() * 14, y + 16]], false), 'rgba(12,12,20,.5)', 0.9); }
    for (let i = 0; i < moss * w * 3.4; i++) { const a = PI + r() * PI, q = 0.62 + r() * 0.5; k.fillStyle = rgb(mix3([48, 72, 30], [126, 142, 62], r()), 0.75); k.fill(ellipse(cos(a) * w * q, sin(a) * h * q - 2, 2 + r() * 2, 1 + r())); }
  } });
}
const rock = (seed, w, h) => (g) => { const r = rng(seed); rockShape(g, r, w, h); g.translate(w * 0.72, 7); rockShape(g, r, w * 0.36, h * 0.34); };

function grass(seed, n, w, h, pal, flower) {
  return (g) => {
    const r = rng(seed), heads = [];
    g.fillStyle = 'rgba(10,20,10,.25)'; g.fill(ellipse(0, 0, w * 0.75, w * 0.24));
    for (let i = 0; i < n; i++) {
      const x = (r() - 0.5) * w * 0.9, lean = x * 0.5 + (r() - 0.5) * w * 0.45, l = h * (0.55 + r() * 0.45), c = mix3(pal[0], pal[1], r());
      const tip = [x + lean, -l], p = new Path2D();
      p.moveTo(x - 1, 0); p.quadraticCurveTo(x + lean * 0.2, -l * 0.7, ...tip); p.quadraticCurveTo(x + lean * 0.3 + 1, -l * 0.6, x + 1.2, 0);
      g.fillStyle = rgb(c); g.fill(p); heads.push(tip);
    }
    if (flower) for (const [x, y] of heads.filter((_, i) => i % 3 === 0)) {
      for (let k = 0; k < 5; k++) { const a = k * 1.257; g.fillStyle = rgb(mix3(flower, [255, 255, 255], r() * 0.35)); g.fill(ellipse(x + cos(a) * 2.2, y + sin(a) * 1.7, 1.9, 1.4, a)); }
      g.fillStyle = '#f2c14a'; g.fill(ellipse(x, y, 1.2, 1));
    }
  };
}
const reed = (seed, h) => (g) => {
  grass(seed, 17, 34, h * 0.8, [[82, 96, 48], [158, 150, 84]])(g);
  const r = rng(seed + 1);
  for (let i = 0; i < 6; i++) { const x = (r() - 0.5) * 20, tx = x * 1.8 + 3, t = -h * (0.8 + r() * 0.18); stroke(g, smooth([[x, 0], [x + 1, t * 0.6], [tx, t]], false), '#9c8b55', 1.2); for (let k = 0; k < 16; k++) stroke(g, poly([[tx + 1, t + k * 0.8], [tx + 5 + r() * 5, t + 2 + k * 0.9 + r() * 4]], false), rgb(mix3([196, 176, 132], [240, 226, 190], r()), 0.85), 0.9); }
};
const bush = (seed, w, h, pal, berry) => (g) => {
  const r = rng(seed);
  g.fillStyle = 'rgba(8,16,8,.4)'; g.fill(ellipse(0, 0, w * 0.95, w * 0.3));
  for (const [x, y, k] of [[-0.45, -0.42, 0.55], [0.45, -0.4, 0.55], [0, -0.62, 0.66], [-0.1, -0.3, 0.6]]) foliage(g, r, x * w, y * h, w * k, h * k * 0.72, pal, { density: 1.8 });
  if (berry) for (let i = 0; i < 16; i++) { const x = (r() - 0.5) * w * 1.3, y = -h * (0.15 + r() * 0.75); g.fillStyle = berry; g.fill(ellipse(x, y, 1.6, 1.6)); g.fillStyle = 'rgba(255,255,255,.7)'; g.fillRect(x - 0.8, y - 0.9, 0.8, 0.8); }
};

function cliff(seed, H) {
  return (g) => {
    const r = rng(seed);
    g.fillStyle = 'rgba(6,10,8,.5)'; g.fill(ellipse(0, 10, 108, 34));
    // 여러 암반 기둥을 뒤에서 앞으로 쌓는다
    const cols = [[-58, -18, 0.86], [38, -22, 1], [-14, -14, 0.96], [74, -2, 0.62], [-82, 2, 0.5], [18, 4, 0.7], [-38, 12, 0.46], [54, 16, 0.38]];
    for (const [x, y, k] of cols) {
      const w = 30 + r() * 12, h = H * k * (0.9 + r() * 0.15);
      const L = [], R = [];
      for (let i = 0; i <= 6; i++) { const t = i / 6; L.push([x - w * (0.72 + t * 0.35) + (r() - 0.5) * 9, y - h * (1 - t)]); R.push([x + w * (0.72 + t * 0.35) + (r() - 0.5) * 9, y - h * (1 - t) + 5]); }
      const path = poly([...L, [x, y + 15], ...R.reverse()]);
      vol(g, path, rgb(mix3([98, 92, 84], [122, 114, 100], r())), 12, { shade: 'rgba(14,18,34,.8)', light: 'rgba(255,236,200,.42)', detail: (c) => {
        const mid = x + w * 0.12;
        c.fillStyle = 'rgba(12,16,32,.4)'; c.fill(poly([[mid, y - h - 6], [x + w * 1.4, y - h - 6], [x + w * 1.4, y + 20], [mid - 4, y + 20]]));
        for (let i = 0; i < h / 9; i++) { const v = y - h + i * 9 + r() * 5, s = (r() - 0.5) * 6; stroke(c, poly([[x - w * 1.2, v + s], [mid, v + 5], [x + w * 1.2, v - 3 + s]], false), r() < 0.55 ? 'rgba(14,14,24,.42)' : 'rgba(255,240,210,.2)', 0.8 + r() * 1.3); }
        for (let i = 0; i < 6; i++) { const u = x + (r() - 0.5) * w * 1.8, v = y - h * r(); stroke(c, poly([[u, v], [u + (r() - 0.5) * 8, v + 14], [u + (r() - 0.5) * 10, v + 30]], false), 'rgba(8,8,16,.5)', 1.2); }
        for (let i = 0; i < 60; i++) { c.fillStyle = rgb(mix3([44, 66, 30], [112, 128, 56], r()), 0.6); c.fill(ellipse(x + (r() - 0.5) * w * 2, y - h + r() * r() * h * 0.8, 3, 1.4)); }
      } });
      foliage(g, r, x, y - h, w * 0.84, 7.5, OAK, { density: 3 });
    }
    for (const [x, y, q] of [[-70, 12, 18], [30, 18, 20], [84, 10, 15]]) foliage(g, r, x, y, q, q * 0.55, OAK, { density: 2 });
  };
}

// ---------- 건물 ----------
/** 타일 단위 지면 좌표와 높이를 화면으로 */
const I = (x, y, z = 0) => [(x - y) * 48, (x + y) * 24 - z];
const quad = (...p) => poly(p);
function planks(g, r, a, b, c, d, n, col, seam = 'rgba(16,8,6,.6)') { // a-b, d-c 사이를 n장 널로
  for (let i = 0; i < n; i++) {
    const [p, q, s, t] = [mix3(a, b, i / n), mix3(a, b, (i + 1) / n), mix3(d, c, (i + 1) / n), mix3(d, c, i / n)];
    const path = quad(p, q, s, t); g.fillStyle = rgb(mix3(col, col.map((v) => v * 0.7), r())); g.fill(path);
    for (let k = 0; k < 3; k++) { const u = r(); stroke(g, poly([mix3(p, q, u), mix3(t, s, u)], false), 'rgba(20,10,6,.22)', 0.7); }
    stroke(g, poly([p, t], false), seam, 0.9);
  }
}
function stoneBase(g, r, s, z) {
  for (const [p, q, dark] of [[[-s, s], [s, s], 0], [[s, s], [s, -s], 1]]) {
    const rows = 2;
    for (let j = 0; j < rows; j++) for (let i = 0; i < 6; i++) {
      const o = j % 2 ? 0.5 : 0, f = (k) => { const t = max(0, min(1, (k + o - (o ? 0.5 : 0) * 0) / 6)); return [lerp(p[0], q[0], t), lerp(p[1], q[1], t)]; };
      const a = f(i), b = f(i + 1), z0 = (z * j) / rows, z1 = (z * (j + 1)) / rows;
      const c = mix3([136, 130, 116], [104, 100, 94], r()).map((v) => v * (dark ? 0.62 : 0.95));
      const path = quad(I(...a, z0), I(...b, z0), I(...b, z1), I(...a, z1)); g.fillStyle = rgb(c); g.fill(path); stroke(g, path, 'rgba(14,12,16,.6)', 1);
      stroke(g, poly([I(...a, z1 - 1.2), I(...b, z1 - 1.2)], false), 'rgba(255,244,214,.25)', 1);
    }
  }
}
const pillar = (g, x, y, z0, z1, w, col) => vol(g, capsule(I(x, y, z0), I(x, y, z1), w, w * 0.92), col, w * 0.9);

/** 처마가 들린 기와/초가 지붕 한 면. e0-e1 처마, r0-r1 용마루 */
function roofFace(g, r, e0, e1, r0, r1, z, o) {
  const at = (u, v) => {
    const e = mix3(e0, e1, u), t = mix3(r0, r1, u);
    const lift = (o.lift ?? 0) * Math.pow(abs(u - 0.5) * 2, 3) * (1 - v) ** 2;
    return I(lerp(e[0], t[0], v), lerp(e[1], t[1], v), z[0] + (z[1] - z[0]) * (v * (o.sag ?? 0.55) + v * v * (1 - (o.sag ?? 0.55))) + lift);
  };
  const line = (u, v0 = 0, v1 = 1) => Array.from({ length: 9 }, (_, i) => at(u, lerp(v0, v1, i / 8)));
  const eave = Array.from({ length: 13 }, (_, i) => at(i / 12, 0));
  const path = poly([...eave, ...line(1), ...line(0).reverse()]);
  g.fillStyle = 'rgba(10,8,12,.9)'; g.fill(poly([...eave, ...eave.map((p) => [p[0], p[1] + 9]).reverse()]));
  vol(g, path, o.color, 9, { shade: `rgba(6,8,22,${o.dark ? 0.8 : 0.55})`, light: `rgba(255,234,196,${o.dark ? 0.15 : 0.4})`, detail: (c) => o.pattern(c, at, line) });
  return { at, line, eave };
}
const tilePattern = (dark) => (c, at, line) => {
  for (let i = 0; i <= 30; i++) {
    stroke(c, poly(line(i / 30), false), 'rgba(8,9,16,.75)', 2.6);
    stroke(c, poly(line(i / 30 + 0.013).map((p) => [p[0] - 0.8, p[1] - 0.6]), false), dark ? 'rgba(130,145,170,.4)' : 'rgba(205,212,226,.6)', 1.2);
  }
  for (let j = 1; j < 14; j++) stroke(c, poly(Array.from({ length: 16 }, (_, i) => at(i / 15, j / 14)), false), 'rgba(8,9,16,.35)', 0.8);
};
function pavilion(g) {
  const r = rng(31), s = 1.42, zb = 20, zt = 118;
  g.fillStyle = 'rgba(6,10,8,.45)'; g.fill(quad(I(-1.7, -1.5), I(1.9, -1.5), I(1.9, 1.9), I(-1.7, 1.9)));
  stoneBase(g, r, s, zb);
  planks(g, r, I(-s, -s, zb), I(s, -s, zb), I(s, s, zb), I(-s, s, zb), 15, [146, 100, 62]);
  g.fillStyle = 'rgba(10,8,16,.42)'; g.fill(quad(I(-s, -s, zb), I(s, -s, zb), I(s, s, zb), I(-s, s, zb)));
  const RED = '#8e2f26', GRN = '#2f6e5c', p = 1.2;
  const railing = (a, b) => {
    for (const z of [zb + 10, zb + 26]) { stroke(g, poly([I(...a, z), I(...b, z)], false), '#2a100c', 4.4); stroke(g, poly([I(...a, z), I(...b, z)], false), z > zb + 20 ? '#a5402f' : '#7c2a20', 3); }
    for (let i = 1; i < 9; i++) { const q = [lerp(a[0], b[0], i / 9), lerp(a[1], b[1], i / 9)]; stroke(g, poly([I(...q, zb), I(...q, zb + 26)], false), '#7c2a20', 1.6); }
  };
  pillar(g, -p, -p, zb, zt, 5, RED); railing([-p, -p], [p, -p]); railing([-p, -p], [-p, p]);
  // 안쪽의 낮은 소반과 찻잔
  g.fillStyle = '#3a2016'; g.fill(quad(I(-0.35, -0.35, zb + 11), I(0.35, -0.35, zb + 11), I(0.35, 0.35, zb + 11), I(-0.35, 0.35, zb + 11))); vol(g, ellipse(0, -zb - 13, 4, 3), '#d9e3dc', 2);
  pillar(g, p, -p, zb, zt, 5.5, RED); pillar(g, -p, p, zb, zt, 5.5, RED);
  railing([p, -p], [p, -0.2]); railing([-p, p], [-0.2, p]);
  pillar(g, p, p, zb, zt, 6, RED);
  // 단청 들보
  for (const [a, b, k] of [[[-p, p], [p, p], 1], [[p, p], [p, -p], 0.65]]) {
    const path = quad(I(...a, zt - 13), I(...b, zt - 13), I(...b, zt + 6), I(...a, zt + 6)); vol(g, path, GRN, 4, { shade: `rgba(6,8,22,${1.2 - k * 0.7})` });
    for (let i = 0; i < 10; i++) { const q = mix3([...a], [...b], (i + 0.5) / 10), c = I(...q, zt - 4); g.fillStyle = ['#c8463a', '#e2b04a', '#4a7fb5'][i % 3]; g.fill(ellipse(c[0], c[1], 3.4, 3.8)); g.fillStyle = '#efe6cf'; g.fill(ellipse(c[0], c[1], 1.3, 1.5)); }
  }
  const e = 2.02, z = [zt + 2, zt + 86], col = '#59606c';
  // 처마 밑 서까래
  for (let i = 0; i <= 18; i++) { const t = lerp(-e, e, i / 18); stroke(g, poly([I(t * 0.7, p, zt + 4), I(t, e, zt - 1)], false), '#5e2a1e', 3); stroke(g, poly([I(p, t * 0.7, zt + 4), I(e, t, zt - 1)], false), '#3f1c16', 3); }
  const F1 = roofFace(g, r, [-e, e], [e, e], [-0.1, 0.1], [0.1, 0.1], z, { color: col, lift: 17, sag: 0.42, pattern: tilePattern(false) });
  const F2 = roofFace(g, r, [e, e], [e, -e], [0.1, 0.1], [0.1, -0.1], z, { color: '#474d59', dark: true, lift: 17, sag: 0.42, pattern: tilePattern(true) });
  for (const l of [F1.line(0), F1.line(1), F2.line(1)]) { stroke(g, poly(l, false), '#14151c', 9); stroke(g, poly(l, false), '#7b8290', 5.6); stroke(g, poly(l.map((q) => [q[0] - 1, q[1] - 1.6]), false), 'rgba(230,236,245,.6)', 1.4); }
  for (const f of [F1, F2]) for (let i = 0; i <= 30; i++) { const q = f.at(i / 30, 0); vol(g, ellipse(q[0], q[1] + 2, 2.6, 2.8), f === F1 ? '#8b919c' : '#5b616d', 1.6); }
  const t = I(0, 0, z[1]); vol(g, capsule([t[0], t[1] + 2], [t[0], t[1] - 9], 8, 6), '#6a717e', 4); vol(g, ellipse(t[0], t[1] - 17, 5, 6.5), '#c79a45', 3);
}
/** 흙벽 초가. broken이면 벽과 지붕이 무너지고 풀이 자란 폐가다 */
const house = (seed, broken) => (g) => {
  const r = rng(seed), s = 1.38, zb = 9, zt = 78;
  g.fillStyle = 'rgba(6,10,8,.45)'; g.fill(quad(I(-1.7, -1.5), I(1.9, -1.5), I(1.9, 1.9), I(-1.7, 1.9)));
  stoneBase(g, r, 1.46, zb);
  g.fillStyle = '#3a2d22'; g.fill(quad(I(-s, -s, zb), I(s, -s, zb), I(s, s, zb), I(-s, s, zb)));
  const wall = (a, b, k, gap) => {
    const P = (t, z) => I(lerp(a[0], b[0], t), lerp(a[1], b[1], t), z);
    const topPts = Array.from({ length: 11 }, (_, i) => { const t = i / 10; return P(t, zt - (gap && t > gap[0] && t < gap[1] ? 26 + r() * 20 : r() * 3)); });
    const path = poly([P(0, zb), P(1, zb), ...topPts.reverse()]);
    vol(g, path, rgb([156 * k, 128 * k, 92 * k]), 7, { shade: 'rgba(12,10,22,.6)', detail: (c) => {
      for (let i = 0; i < 260; i++) { const q = P(r(), lerp(zb, zt, r())); c.fillStyle = r() < 0.5 ? 'rgba(50,34,22,.3)' : 'rgba(230,204,160,.22)'; c.fill(ellipse(q[0], q[1], 1 + r() * 3, 0.8 + r())); }
      for (let i = 0; i < 5; i++) { const t = 0.08 + r() * 0.84; stroke(c, poly([P(t, zt - r() * 30), P(t + 0.03, 45), P(t - 0.02, 30)], false), 'rgba(24,14,10,.65)', 1.1); }
      const h = P(0.86, 40); c.fillStyle = 'rgba(38,24,16,.85)'; c.fill(ellipse(h[0], h[1], 9, 12)); for (let i = -2; i < 3; i++) stroke(c, poly([[h[0] + i * 4, h[1] - 12], [h[0] + i * 4, h[1] + 12]], false), '#8a6a42', 1.2);
      for (let i = 0; i < 70; i++) { const q = P(r(), zb + r() * r() * 26); c.fillStyle = rgb(mix3([50, 70, 32], [108, 122, 54], r()), 0.7); c.fill(ellipse(q[0], q[1], 3, 1.6)); }
    } });
    const door = quad(P(0.34, zb), P(0.62, zb), P(0.62, 62), P(0.34, 62)); vol(g, door, rgb([196 * k, 184 * k, 150 * k]), 3);
    g.save(); g.clip(door);
    for (let i = 0; i <= 6; i++) { const t = lerp(0.34, 0.62, i / 6); stroke(g, poly([P(t, zb), P(t, 62)], false), '#4a2e1c', i % 3 ? 1.4 : 3); } for (let z = zb; z < 64; z += 9) stroke(g, poly([P(0.34, z), P(0.62, z)], false), '#4a2e1c', 1.3);
    const hole = P(0.55, 46); if (broken) g.fillStyle = 'rgba(16,10,12,.9)'; else g.fillStyle = 'rgba(255,196,96,.28)'; g.fill(poly([[hole[0] - 8, hole[1] - 5], [hole[0] + 4, hole[1] - 10], [hole[0] + 9, hole[1] + 5], [hole[0] - 2, hole[1] + 13]])); g.restore();
    for (const t of [0, 0.33, 0.63, 1]) { const q = [lerp(a[0], b[0], t), lerp(a[1], b[1], t)]; pillar(g, ...q, zb, zt + 2, 3.6, rgb([112 * k, 76 * k, 48 * k])); }
  };
  wall([-s, s], [s, s], 1); wall([s, s], [s, -s], 0.62, broken && [0.6, 0.95]);
  const e = 1.86, z = [zt - 8, zt + 58];
  const thatch = (dark, hole) => (c, at, line) => {
    for (let i = 0; i < 1500; i++) { const u = r(), v = r() * r(), a = at(u, v), b = at(u + (r() - 0.5) * 0.02, max(0, v - 0.1)); stroke(c, poly([a, b], false), rgb(mix3([70, 54, 34], [182, 152, 96], r() * (dark ? 0.6 : 1)), 0.8), 1.1); }
    for (const v of [0.2, 0.5, 0.8]) stroke(c, poly(Array.from({ length: 14 }, (_, i) => at(i / 13, v)), false), 'rgba(30,20,12,.6)', 1.5);
    for (let i = 0; i < 90; i++) { const q = at(r(), r() * 0.8); c.fillStyle = rgb(mix3([48, 68, 30], [116, 130, 58], r()), 0.65); c.fill(ellipse(q[0], q[1], 4, 1.9)); }
    if (hole) { const pts = [[0.42, 0.2], [0.56, 0.14], [0.76, 0.24], [0.82, 0.52], [0.66, 0.72], [0.48, 0.55]].map((q) => at(...q)); c.fillStyle = '#140e10'; c.fill(poly(pts)); c.save(); c.clip(poly(pts)); for (let i = 0; i < 6; i++) stroke(c, poly(line(0.44 + i * 0.07), false), '#6a472c', 3.4); stroke(c, poly([at(0.3, 0.42), at(0.9, 0.42)], false), '#553722', 4); c.restore(); stroke(c, poly(pts), 'rgba(206,176,116,.6)', 1.6); }
  };
  roofFace(g, r, [-e, e], [e, e], [-0.55, 0.05], [0.4, 0.05], z, { color: '#8a7148', sag: 1.25, pattern: thatch(false, broken) });
  roofFace(g, r, [e, e], [e, -e], [0.4, 0.05], [0.4, -0.05], z, { color: '#5d4b32', dark: true, sag: 1.25, pattern: thatch(true, false) });
  if (broken) for (const [x, y, q] of [[-1.5, 1.6, 15], [1.75, 0.6, 14], [0.8, 1.75, 10]]) { const c = I(x, y); foliage(g, r, c[0], c[1] - 4, q, q * 0.7, OAK, { density: 2 }); }
};
function rail(g) { // 한 타일 길이의 난간. 화면에서 오른쪽 위에서 왼쪽 아래로 놓인다
  const r = rng(5), a = I(0, -0.5), b = I(0, 0.5);
  for (const [p, h] of [[a, 27], [b, 27]]) bark(g, r, [[p[0], p[1] + 3, 3.4], [p[0], p[1] - h, 3]], '#8a5c38');
  for (const [h, w] of [[12, 1.9], [22, 2.6]]) bark(g, r, [[a[0], a[1] - h, w], [b[0], b[1] - h, w]], '#9a6a42');
}
function jangseung(seed, h, female) {
  return (g) => {
    const r = rng(seed), W = 13;
    g.fillStyle = 'rgba(8,14,10,.4)'; g.fill(ellipse(2, 1, 24, 9));
    const body = smooth([[-W, 2], [-W - 1, -h * 0.4], [-W + 1, -h * 0.82], [-W + 4, -h], [W - 4, -h], [W - 1, -h * 0.82], [W + 1, -h * 0.4], [W, 2], [0, 6]]);
    vol(g, body, female ? '#94643f' : '#8a5230', 8, { detail: (c) => { for (let i = 0; i < 70; i++) { const x = (r() - 0.5) * 28, y = -r() * h; stroke(c, poly([[x, y], [x + r() * 2 - 1, y + 14 + r() * 16]], false), r() < 0.65 ? 'rgba(30,14,8,.4)' : 'rgba(255,214,160,.22)', 0.9); } for (let i = 0; i < 26; i++) { c.fillStyle = 'rgba(82,104,46,.55)'; c.fill(ellipse((r() - 0.5) * 28, -r() * r() * 34, 3, 1.6)); } } });
    const f = -h * 0.76;
    for (const s of [-1, 1]) { // 왕방울 눈
      stroke(g, smooth([[s * 1.5, f - 7], [s * 6, f - 12], [s * 11, f - 9]], false), '#22120c', 3.4);
      vol(g, ellipse(s * 5.4, f, 4.8, 5.2), '#efe2c0', 2); g.fillStyle = '#17100e'; g.fill(ellipse(s * 5, f + 0.6, 2.2, 2.6)); g.fillStyle = '#fff'; g.fillRect(s * 5 - 1.4, f - 1.4, 1.2, 1.2);
    }
    vol(g, smooth([[-1.8, f + 1], [1.8, f + 1], [5, f + 13], [0, f + 16], [-5, f + 13]]), female ? '#a8764c' : '#a0623a', 3);
    g.fillStyle = '#3a0f0e'; g.fill(smooth([[-9, f + 20], [0, f + 18], [9, f + 20], [6, f + 28], [0, f + 30], [-6, f + 28]]));
    for (let i = -2; i <= 2; i++) { g.fillStyle = '#efe2c0'; g.fillRect(i * 3 - 1.2, f + 20, 2.4, 3.6); } if (!female) for (const s of [-1, 1]) { g.fillStyle = '#efe2c0'; g.fill(poly([[s * 6 - 1.4, f + 20], [s * 6 + 1.4, f + 20], [s * 6.4, f + 28]])); }
    vol(g, quad([-7, f + 36], [7, f + 36], [7, -9], [-7, -9]), '#c9b387', 3); // 이름판(읽을 수 없는 획)
    for (let i = 0; i < 5; i++) { const y = f + 42 + i * ((-14 - f - 42) / 5); for (let k = 0; k < 4; k++) stroke(g, poly([[-4 + r() * 3, y + r() * 5], [1 + r() * 4, y + r() * 6]], false), '#241712', 1.4); }
    if (female) { vol(g, ellipse(0, -h - 1, 13, 6), '#241b1c', 4); vol(g, ellipse(0, -h - 7, 6, 5), '#241b1c', 3); }
    else { vol(g, ellipse(0, -h + 1, 22, 6), '#1d1a20', 4); vol(g, quad([-10, -h], [10, -h], [8, -h - 14], [-8, -h - 14]), '#28242c', 4); }
  };
}
const cairn = (g) => { const r = rng(9); let y = 6, w = 30; g.fillStyle = 'rgba(8,14,10,.4)'; g.fill(ellipse(0, 6, 34, 11)); for (let j = 0; j < 8; j++) { const n = max(1, Math.round(w / 9)); for (let i = 0; i < n; i++) { const x = n > 1 ? lerp(-w * 0.72, w * 0.72, i / (n - 1)) : 0; vol(g, ellipse(x + r() * 2, y - (1 - (x / w) ** 2) * -3 - 3, w / n + 3.4, 6.4 + r()), rgb(mix3([100, 98, 92], [146, 138, 122], r())), 4, { shade: 'rgba(14,16,30,.7)' }); } y -= 9; w *= 0.8; } };
const lantern = (g) => {
  const G = '#8f8c82', o = { shade: 'rgba(14,16,30,.72)' };
  g.fillStyle = 'rgba(8,14,10,.4)'; g.fill(ellipse(0, 4, 24, 9));
  vol(g, ellipse(0, 0, 19, 8), G, 4, o); vol(g, ellipse(0, -6, 14, 6), G, 4, o); vol(g, capsule([0, -8], [0, -42], 6, 5), G, 4, o); vol(g, ellipse(0, -44, 13, 5), G, 3, o);
  vol(g, quad([-9, -46], [9, -46], [9, -66], [-9, -66]), G, 4, o); g.fillStyle = '#ffce6b'; g.fill(quad([-4.5, -49], [4.5, -49], [4.5, -62], [-4.5, -62])); glow(g, 0, -56, 26, 'rgba(255,186,80,.55)');
  vol(g, smooth([[-21, -64], [-9, -74], [0, -80], [9, -74], [21, -64], [0, -60]]), G, 5, o); vol(g, ellipse(0, -84, 4, 6), G, 3, o);
};
const stump = (g) => { const r = rng(3); roots(g, 17, '#6a4a34'); bark(g, r, [[0, 0, 18], [0, -18, 16]], '#6a4a34'); vol(g, ellipse(0, -22, 17, 9.5), '#c69a66', 3); for (const k of [0.75, 0.5, 0.25]) stroke(g, ellipse(1, -22, 17 * k, 9.5 * k), 'rgba(96,56,30,.6)', 1); for (const x of [-14, -8, 13]) { vol(g, ellipse(x, -7 - abs(x) * 0.3, 5, 2.6), '#c4793c', 2); } };
const dead = (g) => { const r = rng(21), c = '#6b5d54'; roots(g, 10, c); const B = [[[2, -60, 6.5], [-34, -108, 3], [-50, -142, 1]], [[0, -82, 5.4], [32, -118, 2.6], [56, -132, 0.9]], [[-24, -96, 3], [-54, -100, 1]], [[26, -112, 2.6], [30, -148, 0.8]], [[1, -104, 4], [6, -138, 2], [-4, -160, 0.8]]]; bark(g, r, [[0, 0, 11], [5, -36, 8.6], [-1, -74, 6.4], [2, -110, 4]], c); B.forEach((b) => bark(g, r, b, c)); for (const [x, y] of [[-34, -106], [30, -116]]) { stroke(g, poly([[x, y], [x + 2, y + 24]], false), '#b9343a', 2.4); stroke(g, poly([[x + 3, y], [x + 8, y + 20]], false), '#e6dcc2', 2.2); } };

/** 버려진 마을의 우물 */
const well = (g) => {
  const r = rng(31), o = { shade: 'rgba(14,16,30,.72)' };
  g.fillStyle = 'rgba(8,14,10,.42)'; g.fill(ellipse(0, 6, 50, 20));
  for (const s of [-1, 1]) vol(g, capsule([s * 40, 0], [s * 38, -80], 4, 3.4), '#5a4030', 3);
  vol(g, capsule([-46, -82], [46, -82], 4, 4), '#6a4a34', 3); stroke(g, poly([[4, -80], [4, -34]], false), '#c9ab74', 1.8);
  vol(g, smooth([[-40, -26], [40, -26], [42, 2], [24, 15], [-24, 15], [-42, 2]]), '#77736a', 7, o);
  for (let row = 0; row < 3; row++) for (let i = 0; i < 6; i++) { const x = -34 + i * 13.6 + (row % 2) * 5, y = -14 + row * 10 + (1 - (x / 40) ** 2) * 6; if (abs(x) < 40) vol(g, ellipse(x, y, 7.4, 5), rgb(mix3([98, 96, 90], [142, 134, 118], r())), 3, o); }
  vol(g, ellipse(0, -26, 41, 16), '#8d877a', 5, o); g.fillStyle = '#0a1216'; g.fill(ellipse(0, -25, 30, 10.5)); g.fillStyle = 'rgba(90,140,150,.35)'; g.fill(ellipse(-6, -22, 16, 4));
  vol(g, capsule([4, -36], [4, -24], 7, 6), '#7d5434', 3);
};
/** 풀이 무성한 봉분. slab이 있으면 비석도 세운다 */
const tomb = (seed, w, h, slab) => (g) => {
  const r = rng(seed); g.fillStyle = 'rgba(8,14,10,.42)'; g.fill(ellipse(4, 4, w * 1.1, 15));
  vol(g, smooth([[-w, 4], [-w * 0.82, -h * 0.55], [-w * 0.3, -h], [w * 0.34, -h * 0.98], [w * 0.84, -h * 0.5], [w, 4], [0, 12]]), '#5e6a34', 14, { shade: 'rgba(14,20,24,.7)', detail: (k) => { for (let i = 0; i < 260; i++) { const x = (r() * 2 - 1) * w, y = 8 - r() * h * 1.05, l = 3 + r() * 5; stroke(k, poly([[x, y], [x + r() * 3 - 1, y - l]], false), rgb(mix3([58, 70, 30], [160, 156, 84], r()), 0.8), 0.9); } } });
  if (slab) { vol(g, quad([w * 0.3, 8], [w * 0.78, 4], [w * 0.74, -34], [w * 0.28, -31]), '#8b8980', 4); for (const y of [-24, -16, -8]) stroke(g, poly([[w * 0.4, y], [w * 0.64, y - 2]], false), 'rgba(30,30,40,.55)', 1.3); }
};
/** 불탄 절의 기둥. 그을음과 벗겨진 단청이 남아 있다 */
const column = (h, broken) => (g) => {
  const r = rng(h), G = '#8b887c';
  g.fillStyle = 'rgba(8,10,12,.45)'; g.fill(ellipse(4, 4, 30, 11)); vol(g, ellipse(0, 0, 24, 11), G, 5); vol(g, ellipse(0, -7, 18, 8), G, 4);
  vol(g, poly([[-11, -8], [11, -8], [10, -h], [4, -h - (broken ? 9 : 0)], [-3, -h + (broken ? 6 : 0)], [-10, -h - (broken ? 4 : 0)]]), '#8c3226', 8, { shade: 'rgba(10,6,12,.75)', detail: (k) => { const q = k.createLinearGradient(0, -h - 8, 0, 0); q.addColorStop(0, 'rgba(14,12,14,.92)'); q.addColorStop(0.55, 'rgba(24,16,16,.4)'); q.addColorStop(1, 'rgba(0,0,0,0)'); k.fillStyle = q; k.fillRect(-14, -h - 12, 28, h + 12); for (let i = 0; i < 26; i++) { const x = (r() * 2 - 1) * 10, y = -8 - r() * h; stroke(k, poly([[x, y], [x + r() * 2 - 1, y - 6 - r() * 10]], false), r() < 0.5 ? 'rgba(20,8,8,.6)' : 'rgba(220,150,110,.3)', 1); } } });
  if (!broken) { vol(g, quad([-16, -h + 4], [16, -h + 4], [19, -h - 6], [-19, -h - 6]), '#2f6b5c', 4); stroke(g, poly([[-17, -h - 1], [17, -h - 1]], false), '#c9973e', 1.8); }
  else for (const [x, y] of [[-24, 8], [22, 10]]) vol(g, ellipse(x, y, 9, 5), G, 3);
};
/** 이끼 낀 삼층석탑 */
const pagoda = (g) => {
  const o = { shade: 'rgba(14,16,30,.72)' }, r = rng(77);
  g.fillStyle = 'rgba(8,14,10,.45)'; g.fill(ellipse(4, 6, 58, 20));
  const box = (w, y, h, c) => { vol(g, quad([-w, y], [0, y + w * 0.5], [0, y + w * 0.5 - h], [-w, y - h]), c, 6, o); vol(g, quad([0, y + w * 0.5], [w, y], [w, y - h], [0, y + w * 0.5 - h]), c, 6, { ...o, light: 'rgba(255,255,255,.12)' }); vol(g, quad([-w, y - h], [0, y + w * 0.5 - h], [w, y - h], [0, y - w * 0.5 - h]), '#a8a496', 4, o); };
  box(50, -4, 14, '#8a877b'); let y = -20, w = 34;
  for (let i = 0; i < 3; i++) { box(w * 0.74, y, 26 - i * 4, '#837f74'); y -= 26 - i * 4; box(w, y, 6, '#97937f'); y -= 8; for (let k = 0; k < 9; k++) { g.fillStyle = 'rgba(92,112,58,.55)'; g.fill(ellipse((r() * 2 - 1) * w * 0.8, y + 6 + r() * 8, 5, 2.4)); } w *= 0.78; }
  vol(g, capsule([0, y], [0, y - 26], 4, 2), '#837f74', 3, o); for (const k of [6, 14]) vol(g, ellipse(0, y - k, 8 - k * 0.2, 3.4), '#97937f', 2, o);
};

/** 산채와 침략군의 막사 */
const tent = (g) => {
  const r = rng(91), s = 1.25, zt = 104, P = [[-s, s], [s, s], [s, -s]], top = [[-0.75, 0], [0.75, 0]];
  g.fillStyle = 'rgba(6,10,8,.45)'; g.fill(quad(I(-1.4, -1.2), I(1.6, -1.2), I(1.6, 1.6), I(-1.4, 1.6)));
  const cloth = (path, color, dark, lines) => vol(g, path, color, 9, { shade: `rgba(10,8,16,${dark ? 0.75 : 0.5})`, detail: (c) => { for (const l of lines) stroke(c, poly(l, false), 'rgba(30,18,12,.5)', 1.5); for (let i = 0; i < 160; i++) { const a = I(lerp(-s, s, r()), lerp(-s, s, r()), r() * zt); c.fillStyle = r() < 0.5 ? 'rgba(40,24,14,.16)' : 'rgba(255,236,200,.12)'; c.fill(ellipse(a[0], a[1], 5 + r() * 9, 3)); } } });
  const [A, B, C] = P.map((p) => I(...p)), T0 = I(...top[0], zt), T1 = I(...top[1], zt), seam = (t) => [mix3(T0, T1, t), mix3(A, B, t)];
  cloth(poly([B, C, T1]), '#6e5a44', true, [[mix3(B, C, 0.5), T1]]);
  cloth(poly([A, B, T1, T0]), '#a08a68', false, [0.2, 0.4, 0.6, 0.8].map(seam));
  const D = mix3(B, C, 0.5); g.fillStyle = '#120c0e'; g.fill(poly([mix3(B, C, 0.34), mix3(B, C, 0.66), mix3(D, T1, 0.62)])); glow(g, D[0], D[1] - 14, 22, 'rgba(255,170,80,.35)');
  for (const [p, q] of [[T0, [T0[0] - 6, T0[1] - 16]], [T1, [T1[0] + 6, T1[1] - 16]]]) bark(g, r, [[p[0], p[1] + 4, 3], [q[0], q[1], 2.2]], '#5a3e28');
  stroke(g, poly([T0, T1], false), '#4a3626', 4);
  for (const [p, d] of [[A, [-24, 8]], [B, [4, 24]], [C, [26, 4]]]) { const e = [p[0] + d[0], p[1] + d[1]]; stroke(g, poly([mix3(p, T0, 0.18), e], false), '#c9ab74', 1.2); vol(g, capsule([e[0], e[1] + 2], [e[0], e[1] - 7], 2, 1.4), '#5a3e28', 1.5); }
};
/** 통나무 감시탑 */
const watchtower = (g) => {
  const r = rng(92), W = '#6a4a30', p = 0.95, q = 0.72, zf = 150, zt = 206;
  g.fillStyle = 'rgba(6,10,8,.45)'; g.fill(quad(I(-1.1, -1), I(1.4, -1), I(1.4, 1.4), I(-1.1, 1.4)));
  const leg = (sx, sy, a, b) => bark(g, r, [[...I(sx * lerp(p, q, a / zf), sy * lerp(p, q, a / zf), a), 5], [...I(sx * lerp(p, q, b / zf), sy * lerp(p, q, b / zf), b), 4]], W);
  const brace = (a, b, z0, z1) => { const f = ([x, y], z) => I(x * lerp(p, q, z / zf), y * lerp(p, q, z / zf), z); bark(g, r, [[...f(a, z0), 2.6], [...f(b, z1), 2.4]], '#54392a'); };
  leg(-1, -1, 0, zf); brace([-1, 1], [-1, -1], 20, 90); brace([-1, -1], [1, -1], 90, 20);
  leg(1, -1, 0, zf); leg(-1, 1, 0, zf);
  for (const z of [14, 78]) { brace([-1, 1], [1, 1], z, z + 62); brace([1, 1], [-1, 1], z, z + 62); brace([1, 1], [1, -1], z, z + 62); brace([1, -1], [1, 1], z, z + 62); }
  leg(1, 1, 0, zf);
  for (let z = 10; z < zf; z += 13) stroke(g, poly([I(0.2, 1.1 - z * 0.0016, z), I(0.55, 1.1 - z * 0.0016, z)], false), '#8a6240', 2.6); // 사다리
  for (const x of [0.2, 0.55]) stroke(g, poly([I(x, 1.12, 0), I(x, 0.84, zf)], false), '#54392a', 3);
  const f = 0.98; planks(g, r, I(-f, -f, zf), I(f, -f, zf), I(f, f, zf), I(-f, f, zf), 9, [138, 98, 62]);
  for (const [x, y] of [[-0.8, -0.8], [0.8, -0.8], [-0.8, 0.8]]) pillar(g, x, y, zf, zt, 3.4, W);
  for (const [a, b] of [[[-f, f], [f, f]], [[f, f], [f, -f]]]) for (let i = 0; i < 9; i++) { const c = [lerp(a[0], b[0], (i + 0.5) / 9), lerp(a[1], b[1], (i + 0.5) / 9)]; bark(g, r, [[...I(...c, zf - 5), 5.4], [...I(...c, zf + 27 + r() * 4), 4.8]], '#7a5636'); }
  pillar(g, 0.8, 0.8, zf + 20, zt, 3.6, W);
  const e = 1.28, straw = (dark) => (c, at) => { for (let i = 0; i < 700; i++) { const u = r(), v = r(); stroke(c, poly([at(u, v), at(u + (r() - 0.5) * 0.03, max(0, v - 0.14))], false), rgb(mix3([74, 56, 34], [188, 156, 98], r() * (dark ? 0.55 : 1)), 0.8), 1.2); } };
  roofFace(g, r, [-e, e], [e, e], [-0.08, 0.08], [0.08, 0.08], [zt - 4, zt + 48], { color: '#8a7148', sag: 1, pattern: straw(false) });
  roofFace(g, r, [e, e], [e, -e], [0.08, 0.08], [0.08, -0.08], [zt - 4, zt + 48], { color: '#5d4b32', dark: true, sag: 1, pattern: straw(true) });
};
/** 저승으로 이어진 문. 문틀 안쪽에서 붉은 불길이 일렁인다 */
const hellGate = (g) => {
  const r = rng(93), a = [-1.3, 0], b = [1.3, 0], zt = 200;
  g.fillStyle = 'rgba(4,2,4,.6)'; g.fill(quad(I(-1.6, -1), I(1.8, -1), I(1.8, 1.2), I(-1.6, 1.2)));
  stoneBase(g, r, 1.2, 10); g.fillStyle = '#241a1c'; g.fill(quad(I(-1.2, -1.2, 10), I(1.2, -1.2, 10), I(1.2, 1.2, 10), I(-1.2, 1.2, 10)));
  const door = quad(I(-1.1, 0, 10), I(1.1, 0, 10), I(1.1, 0, zt - 26), I(-1.1, 0, zt - 26));
  g.save(); g.clip(door); const m = I(0, 0, 80); const q = g.createLinearGradient(0, m[1] - 110, 0, m[1] + 90); q.addColorStop(0, '#1a0408'); q.addColorStop(0.5, '#7a1210'); q.addColorStop(1, '#ff8a2a'); g.fillStyle = q; g.fillRect(-140, -260, 280, 320);
  for (let i = 0; i < 46; i++) { const p = I(lerp(-1.1, 1.1, r()), 0, 8 + r() * r() * 150), k = 6 + r() * 16; g.fillStyle = ['rgba(255,190,70,.5)', 'rgba(255,90,30,.5)', 'rgba(190,20,20,.5)'][i % 3]; g.fill(smooth([[p[0], p[1] - k * 1.9], [p[0] + k * 0.6, p[1]], [p[0], p[1] + k * 0.6], [p[0] - k * 0.6, p[1]]])); }
  for (const [x, z] of [[-0.5, 96], [0.45, 118], [0, 74]]) { const p = I(x, 0, z); g.fillStyle = 'rgba(20,4,6,.75)'; g.fill(ellipse(p[0], p[1], 13, 16)); g.fillStyle = '#ffce5a'; for (const s of [-1, 1]) g.fill(ellipse(p[0] + s * 5, p[1] - 2, 2.8, 3.8)); g.fill(ellipse(p[0], p[1] + 8, 4, 3)); }
  g.restore(); glow(g, m[0], m[1] + 10, 120, 'rgba(255,70,20,.3)');
  for (const p of [a, b]) { pillar(g, p[0], p[1], 6, zt, 13, '#2a1c20'); for (const z of [30, 90, 150]) { const c = I(...p, z); vol(g, ellipse(c[0], c[1], 15.5, 6), '#8a6a3a', 3); } for (let i = 0; i < 5; i++) { const c = I(...p, 44 + i * 30); stroke(g, poly([[c[0] - 5, c[1]], [c[0] + 2, c[1] - 8], [c[0] - 1, c[1] - 16]], false), 'rgba(255,90,40,.75)', 1.3); } }
  for (const [z, w, c] of [[zt - 26, 1.42, '#3a2024'], [zt, 1.6, '#4a2428']]) { const u = quad(I(-w, 0.12, z), I(w, 0.12, z), I(w, 0.12, z + 18), I(-w, 0.12, z + 18)); vol(g, u, c, 5); for (let i = 0; i < 9; i++) { const k = I(lerp(-w, w, (i + 0.5) / 9), 0.12, z + 9); g.fillStyle = i % 2 ? '#c8963a' : '#8a1a18'; g.fill(ellipse(k[0], k[1], 3.4, 3.8)); } }
  const e = 1.95, z = [zt + 14, zt + 62];
  roofFace(g, r, [-e, 0.8], [e, 0.8], [-1.1, 0], [1.1, 0], z, { color: '#3a3038', lift: 20, sag: 0.4, pattern: tilePattern(true) });
  const l = I(-1.1, 0, z[1]), k = I(1.1, 0, z[1]); stroke(g, poly([l, k], false), '#120c10', 11); stroke(g, poly([l, k], false), '#5a4a54', 7); for (const p of [l, k]) { vol(g, smooth([[p[0] - 7, p[1] + 5], [p[0] - 3, p[1] - 17], [p[0] + 5, p[1] - 13], [p[0] + 8, p[1] + 5]]), '#8a6a3a', 3); }
  for (const x of [-0.6, 0.6]) { const p = I(x, 0.3, zt - 30); for (let i = 0; i < 8; i++) stroke(g, ellipse(p[0], p[1] + i * 7, 2.6, 4), '#7a7278', 1.5); }
};
/** 끝을 뾰족하게 깎아 세운 목책. 한 칸을 대각선으로 메우며, 좌우를 뒤집으면 다른 방향이 된다 */
const palisade = (g) => {
  const r = rng(94); g.fillStyle = 'rgba(8,12,8,.45)'; g.fill(poly([[-30, -12], [34, 14], [30, 24], [-34, 0]]));
  for (let i = 0; i < 7; i++) { const t = i / 6, x = lerp(-25, 25, t), y = lerp(-12.5, 12.5, t), h = 76 + r() * 12; bark(g, r, [[x, y + 3, 5.4], [x + (r() - 0.5) * 2, y - h, 4.8]], '#7e5a3a'); vol(g, poly([[x - 5, y - h + 3], [x + (r() - 0.5) * 2, y - h - 13], [x + 5, y - h + 3]]), '#b08a5c', 2); }
  for (const z of [24, 58]) { bark(g, r, [[-29, -14.5 - z + 4, 3], [29, 14.5 - z + 4, 3]], '#5f422c'); for (const t of [0.2, 0.5, 0.8]) stroke(g, poly([[lerp(-29, 29, t) - 2, lerp(-14.5, 14.5, t) - z], [lerp(-29, 29, t) + 3, lerp(-14.5, 14.5, t) - z + 8]], false), '#cbb07c', 2); }
};
const brazier = (g) => {
  const r = rng(95); g.fillStyle = 'rgba(8,10,8,.45)'; g.fill(ellipse(2, 2, 26, 9)); glow(g, 0, 0, 34, 'rgba(255,130,40,.3)');
  for (const a of [-15, 0, 15]) stroke(g, poly([[a, a ? 2 : 7], [a * -0.3, -40]], false), '#2a2226', 5); for (const a of [-15, 0, 15]) stroke(g, poly([[a, a ? 2 : 7], [a * -0.3, -40]], false), '#5a4c50', 2.6);
  vol(g, smooth([[-19, -46], [19, -46], [13, -32], [0, -28], [-13, -32]]), '#4a4046', 5); g.fillStyle = '#2a0e08'; g.fill(ellipse(0, -46, 18, 5.6));
  for (const [n, h, w, c] of [[7, 38, 9, 'rgba(230,70,20,.85)'], [6, 28, 7, 'rgba(255,150,40,.92)'], [4, 17, 5, 'rgba(255,236,150,1)']]) for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) * w * 0.62, k = h * (0.65 + r() * 0.5) * (1 - abs(x) / 40); g.fillStyle = c; g.fill(smooth([[x + (r() - 0.5) * 4, -46 - k], [x + w * 0.5, -50], [x, -43], [x - w * 0.5, -50]])); }
  glow(g, 0, -62, 34, 'rgba(255,170,70,.5)');
};
const crate = (g) => {
  const r = rng(96); g.fillStyle = 'rgba(8,12,8,.45)'; g.fill(ellipse(2, 4, 44, 18));
  const box = (ox, oy, s, h, c) => { const T = (x, y, z) => { const p = I(x * s, y * s, z); return [p[0] + ox, p[1] + oy]; }; const F = [[[-1, 1], [1, 1], 1], [[1, 1], [1, -1], 0.62]]; for (const [a, b, k] of F) { const col = c.map((v) => v * k); planks(g, r, T(...a, 0), T(...b, 0), T(...b, h), T(...a, h), 4, col); for (const [p, q] of [[T(...a, 2), T(...b, 2)], [T(...a, h - 2), T(...b, h - 2)], [T(...a, 0), T(...b, h)]]) { stroke(g, poly([p, q], false), '#24160c', 5); stroke(g, poly([p, q], false), rgb(col.map((v) => v * 1.12)), 3); } } planks(g, r, T(-1, -1, h), T(1, -1, h), T(1, 1, h), T(-1, 1, h), 4, c.map((v) => min(255, v * 1.18))); };
  box(-14, -6, 0.27, 32, [140, 100, 62]); box(17, 2, 0.22, 24, [118, 84, 52]);
  vol(g, smooth([[-28, -38], [-24, -50], [-12, -54], [-2, -49], [2, -40], [-12, -34]]), '#b8a274', 5); stroke(g, poly([[-16, -53], [-14, -60], [-10, -53]], false), '#6a4a2a', 2.6); // 노략질한 곡식 자루
};
/** 침략군이 꽂아 둔 검붉은 군기. 실제 가문이나 나라의 문장은 쓰지 않는다 */
const invaderFlag = (g) => {
  const r = rng(97); g.fillStyle = 'rgba(8,12,8,.45)'; g.fill(ellipse(2, 2, 18, 7)); bark(g, r, [[-12, 2, 2.8], [-12, -184, 2.2]], '#3a2a20'); stroke(g, poly([[-14, -178], [30, -174]], false), '#2a1c14', 3.6);
  const f = smooth([[-10, -176], [10, -173], [29, -173], [27, -130], [31, -90], [26, -56], [18, -66], [10, -50], [2, -62], [-6, -52], [-9, -110]]); vol(g, f, '#6a1418', 8, { shade: 'rgba(8,2,8,.7)', detail: (c) => { for (const x of [-3, 8, 20]) stroke(c, smooth([[x, -176], [x + 3, -120], [x - 1, -54]], false), 'rgba(10,2,6,.45)', 3.4); for (const y of [-160, -78]) stroke(c, poly([[-10, y], [31, y + 1]], false), '#141218', 6); } });
  for (const s of [-1, 1]) { stroke(g, poly([[10 - s * 11, -132], [10 + s * 11, -106]], false), '#120c10', 6); stroke(g, poly([[10 - s * 11, -132], [10 + s * 11, -106]], false), '#d8c8a4', 3); } // 엇갈린 칼자국
  vol(g, poly([[-15, -184], [-12, -196], [-9, -184]]), '#b8b8c0', 1.5);
};
const boat = (g) => {
  const r = rng(98); g.fillStyle = 'rgba(6,14,18,.4)'; g.fill(ellipse(4, 10, 98, 26));
  const rim = smooth([[-98, -34], [-56, -18], [0, -8], [58, -14], [100, -40], [62, -34], [0, -30], [-58, -36]]);
  vol(g, smooth([[-100, -35], [-56, -18], [0, -8], [58, -14], [101, -41], [82, 2], [40, 18], [-24, 20], [-74, 8]]), '#5c4230', 10, { shade: 'rgba(8,6,12,.7)', detail: (c) => { for (const k of [0, 9, 18]) stroke(c, smooth([[-96, -26 + k], [-50, -9 + k], [0, 0 + k], [56, -5 + k], [96, -30 + k]], false), 'rgba(16,8,6,.6)', 1.6); for (let i = 0; i < 40; i++) { c.fillStyle = 'rgba(80,110,80,.3)'; c.fill(ellipse((r() * 2 - 1) * 84, 8 + r() * 12, 5, 2)); } } });
  g.fillStyle = '#1c120e'; g.fill(rim); stroke(g, rim, '#8a6444', 3); for (const x of [-46, 0, 46]) bark(g, r, [[x, -36 + abs(x) * 0.02, 3], [x + 5, -13, 3]], '#7a5638');
  bark(g, r, [[6, -20, 4], [12, -96, 2.6]], '#4a3424'); stroke(g, poly([[-20, -82], [44, -86]], false), '#4a3424', 4); vol(g, smooth([[-18, -82], [12, -84], [42, -86], [36, -62], [20, -50], [6, -58], [-8, -48], [-14, -60]]), '#8f8468', 5, { shade: 'rgba(10,8,16,.6)' }); // 찢어진 돛
};
/** 글자가 닳아 읽을 수 없는 묘비 */
const stele = (g) => {
  const r = rng(99), G = '#7f7f7a', o = { shade: 'rgba(12,14,30,.75)' }; g.fillStyle = 'rgba(8,10,14,.45)'; g.fill(ellipse(3, 3, 28, 10));
  vol(g, poly([[-24, 2], [0, 12], [25, 1], [22, -10], [0, 0], [-22, -9]]), '#6a6a66', 5, o); vol(g, poly([[-15, -4], [16, -5], [18, -76], [-16, -80]]), G, 7, { ...o, detail: (c) => { for (let i = 0; i < 16; i++) { const y = -70 + (i >> 1) * 8, x = i & 1 ? 5 : -7; stroke(c, poly([[x - 3 + r() * 2, y], [x + 3 * r(), y + 4]], false), 'rgba(20,20,30,.6)', 1.6); } for (let i = 0; i < 50; i++) { c.fillStyle = rgb(mix3([50, 66, 44], [104, 116, 70], r()), 0.5); c.fill(ellipse((r() * 2 - 1) * 16, -6 - r() * r() * 60, 3, 1.6)); } } });
  vol(g, smooth([[-22, -76], [-15, -88], [2, -95], [18, -84], [23, -73], [0, -78]]), '#8c8c86', 5, o); stroke(g, poly([[8, -84], [3, -62], [10, -48]], false), 'rgba(16,14,24,.75)', 1.6);
};
const bones = (g) => {
  const r = rng(100), B = '#d6cbb0', o = { shade: 'rgba(30,20,30,.6)' }; g.fillStyle = 'rgba(8,10,10,.4)'; g.fill(ellipse(2, 4, 44, 14));
  for (let i = 0; i < 5; i++) stroke(g, smooth([[-6 + i * 9, 6], [-10 + i * 9, -14 - (i % 3) * 4], [2 + i * 9, -22 + i]], false), '#3a3028', 5); for (let i = 0; i < 5; i++) stroke(g, smooth([[-6 + i * 9, 6], [-10 + i * 9, -14 - (i % 3) * 4], [2 + i * 9, -22 + i]], false), B, 3);
  for (const [x, y, a] of [[-30, 9, 0.3], [14, 12, -0.2], [30, 6, 0.7]]) { const c = [cos(a) * 13, sin(a) * 13]; vol(g, capsule([x - c[0], y - c[1]], [x + c[0], y + c[1]], 2.2, 2.2), B, 1.6, o); for (const s of [-1, 1]) for (const k of [-2, 2]) vol(g, ellipse(x + s * c[0], y + s * c[1] + k, 2.8, 2.4), B, 1.4, o); }
  vol(g, smooth([[-38, -6], [-36, -20], [-24, -26], [-12, -20], [-12, -7], [-18, 1], [-32, 1]]), '#e2d8bc', 5, o); g.fillStyle = '#1a1014'; for (const x of [-30, -19]) g.fill(ellipse(x, -10, 4, 4.8)); g.fill(poly([[-25, -5], [-27, -1], [-23, -1]])); for (let i = 0; i < 5; i++) stroke(g, poly([[-31 + i * 3.4, -1], [-31 + i * 3.4, 4]], false), '#3a3028', 1); void r;
};
/** 부적과 오색 천이 감긴 신목 */
const spiritTree = (g) => {
  const r = rng(101), c = '#4a3a40'; roots(g, 20, c);
  const B = [[[-4, -80, 10], [-52, -128, 5], [-88, -140, 1.4]], [[4, -92, 9], [50, -138, 5], [88, -154, 1.4]], [[-30, -112, 5], [-46, -168, 2]], [[30, -122, 5], [34, -180, 2]], [[0, -118, 7], [-6, -170, 3], [8, -204, 1]]];
  bark(g, r, [[0, 0, 22], [-6, -40, 17], [4, -84, 13], [0, -122, 7]], c); B.forEach((b) => bark(g, r, b, c));
  g.fillStyle = '#0c0608'; g.fill(smooth([[-4, -58], [6, -48], [4, -30], [-6, -28], [-10, -44]])); glow(g, -2, -42, 14, 'rgba(190,90,255,.55)');
  stroke(g, smooth([[-20, -70], [0, -62], [18, -74]], false), '#e0cfa0', 6); stroke(g, smooth([[-20, -70], [0, -62], [18, -74]], false), '#a8905c', 1.4);
  for (const x of [-14, -4, 6, 14]) { const y = -67 + abs(x) * -0.2; vol(g, poly([[x - 3, y], [x + 3, y], [x + 4, y + 20], [x - 3, y + 21]]), '#e8d27a', 1.5); stroke(g, poly([[x, y + 4], [x + 1, y + 9], [x - 1, y + 13], [x + 1, y + 17]], false), '#b01c1c', 1.5); }
  const cols = ['#c8303a', '#2f6ab0', '#e0c040', '#e8e4dc', '#3a8a5a'];
  for (const [i, [x, y]] of [[-50, -126], [-74, -136], [48, -136], [72, -148], [-44, -150], [34, -160], [-30, -112], [28, -118], [2, -160]].entries()) { const l = 26 + r() * 18; stroke(g, smooth([[x, y], [x + 4, y + l * 0.5], [x + (r() - 0.3) * 9, y + l]], false), cols[i % 5], 3.6); }
};

const DRAW = {
  hut0: house(78, false), tent0: tent, watchtower0: watchtower, hellGate0: hellGate, palisade0: palisade, brazier0: brazier, crate0: crate, invaderFlag0: invaderFlag, boat0: boat, stele0: stele, bones0: bones, spiritTree0: spiritTree,
  well0: well, tomb0: tomb(81, 50, 44, false), tomb1: tomb(82, 40, 52, true), pillar0: column(140, false), pillar1: column(62, true), pagoda0: pagoda,
  pine0: pine(11, 200, [[-46, -118, 38], [48, -134, 40], [-14, -160, 46], [16, -192, 38], [-2, -212, 24]], 9.5),
  pine1: pine(12, 240, [[-40, -128, 32], [42, -152, 34], [-34, -184, 38], [26, -204, 40], [0, -228, 32], [6, -243, 18]], 9),
  pine2: pine(13, 150, [[-36, -80, 32], [38, -92, 32], [-6, -122, 42], [8, -150, 28]], 8),
  maple0: broad(21, 170, 9, MAPLE, [[-46, -96, 36], [46, -100, 37], [2, -90, 34], [-24, -136, 36], [26, -140, 36], [0, -162, 26]], '#5a4034'),
  maple1: broad(22, 135, 7.5, MAPLE, [[-36, -78, 30], [36, -80, 30], [0, -76, 27], [-6, -116, 35]], '#5a4034'),
  oak0: broad(23, 190, 11, OAK, [[-54, -108, 40], [54, -110, 40], [0, -100, 40], [-30, -152, 41], [30, -156, 40], [0, -182, 26]]),
  oak1: broad(24, 150, 9, OAK, [[-40, -84, 33], [42, -88, 33], [0, -80, 30], [-4, -128, 38]]),
  deadtree0: dead, rock0: rock(1, 38, 50), rock1: rock(5, 32, 74), rock2: rock(8, 44, 34), stump0: stump, cairn0: cairn, lantern0: lantern,
  jangseung0: jangseung(41, 126, false), jangseung1: jangseung(42, 118, true), cliff0: cliff(51, 176), cliff1: cliff(52, 158), pavilion0: pavilion, ruin0: house(77, true), rail0: rail,
  tuft0: grass(61, 20, 32, 26, [[52, 78, 32], [140, 156, 70]]), tuft1: grass(62, 16, 28, 22, [[84, 96, 42], [170, 164, 84]]), tuft2: grass(63, 24, 36, 32, [[40, 66, 30], [116, 140, 60]]),
  flower0: grass(64, 17, 28, 26, [[50, 76, 34], [110, 132, 58]], [206, 92, 142]), flower1: grass(65, 17, 28, 26, [[50, 76, 34], [110, 132, 58]], [240, 230, 196]), flower2: grass(66, 17, 27, 29, [[46, 72, 34], [104, 128, 58]], [128, 106, 206]),
  reed0: reed(67, 66), reed1: reed(68, 54), bush0: bush(69, 37, 46, OAK, '#c33a36'), bush1: bush(70, 31, 38, [[24, 42, 24], [44, 70, 32], [80, 106, 44], [130, 146, 66]]),
};
export { I, OAK, bark, broad, foliage, grass, house, pillar, planks, quad, rgb, rockShape, roofFace, tilePattern };
export async function build() {
  const out = {};
  for (const [key, a] of Object.entries(ENVIRONMENT)) {
    const big = Object.assign(document.createElement('canvas'), { width: a.width * RES * SS, height: a.height * RES * SS }), g = big.getContext('2d');
    g.setTransform(RES * SS, 0, 0, RES * SS, (a.width / 2) * RES * SS, a.height * a.originY * RES * SS);
    DRAW[key](g);
    const c = Object.assign(document.createElement('canvas'), { width: a.width * RES, height: a.height * RES }), h = c.getContext('2d');
    h.imageSmoothingQuality = 'high'; h.drawImage(big, 0, 0, c.width, c.height);
    out[key] = c;
  }
  return out;
}
