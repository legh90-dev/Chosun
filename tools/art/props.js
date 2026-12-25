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
function ruin(g) {
  const r = rng(77), s = 1.38, zb = 9, zt = 78;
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
    const hole = P(0.55, 46); g.fillStyle = 'rgba(16,10,12,.9)'; g.fill(poly([[hole[0] - 8, hole[1] - 5], [hole[0] + 4, hole[1] - 10], [hole[0] + 9, hole[1] + 5], [hole[0] - 2, hole[1] + 13]])); g.restore();
    for (const t of [0, 0.33, 0.63, 1]) { const q = [lerp(a[0], b[0], t), lerp(a[1], b[1], t)]; pillar(g, ...q, zb, zt + 2, 3.6, rgb([112 * k, 76 * k, 48 * k])); }
  };
  wall([-s, s], [s, s], 1); wall([s, s], [s, -s], 0.62, [0.6, 0.95]);
  const e = 1.86, z = [zt - 8, zt + 58];
  const thatch = (dark, hole) => (c, at, line) => {
    for (let i = 0; i < 1500; i++) { const u = r(), v = r() * r(), a = at(u, v), b = at(u + (r() - 0.5) * 0.02, max(0, v - 0.1)); stroke(c, poly([a, b], false), rgb(mix3([70, 54, 34], [182, 152, 96], r() * (dark ? 0.6 : 1)), 0.8), 1.1); }
    for (const v of [0.2, 0.5, 0.8]) stroke(c, poly(Array.from({ length: 14 }, (_, i) => at(i / 13, v)), false), 'rgba(30,20,12,.6)', 1.5);
    for (let i = 0; i < 90; i++) { const q = at(r(), r() * 0.8); c.fillStyle = rgb(mix3([48, 68, 30], [116, 130, 58], r()), 0.65); c.fill(ellipse(q[0], q[1], 4, 1.9)); }
    if (hole) { const pts = [[0.42, 0.2], [0.56, 0.14], [0.76, 0.24], [0.82, 0.52], [0.66, 0.72], [0.48, 0.55]].map((q) => at(...q)); c.fillStyle = '#140e10'; c.fill(poly(pts)); c.save(); c.clip(poly(pts)); for (let i = 0; i < 6; i++) stroke(c, poly(line(0.44 + i * 0.07), false), '#6a472c', 3.4); stroke(c, poly([at(0.3, 0.42), at(0.9, 0.42)], false), '#553722', 4); c.restore(); stroke(c, poly(pts), 'rgba(206,176,116,.6)', 1.6); }
  };
  roofFace(g, r, [-e, e], [e, e], [-0.55, 0.05], [0.4, 0.05], z, { color: '#8a7148', sag: 1.25, pattern: thatch(false, true) });
  roofFace(g, r, [e, e], [e, -e], [0.4, 0.05], [0.4, -0.05], z, { color: '#5d4b32', dark: true, sag: 1.25, pattern: thatch(true, false) });
  for (const [x, y, q] of [[-1.5, 1.6, 15], [1.75, 0.6, 14], [0.8, 1.75, 10]]) { const c = I(x, y); foliage(g, r, c[0], c[1] - 4, q, q * 0.7, OAK, { density: 2 }); }
}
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

const DRAW = {
  well0: well, tomb0: tomb(81, 50, 44, false), tomb1: tomb(82, 40, 52, true), pillar0: column(140, false), pillar1: column(62, true), pagoda0: pagoda,
  pine0: pine(11, 200, [[-46, -118, 38], [48, -134, 40], [-14, -160, 46], [16, -192, 38], [-2, -212, 24]], 9.5),
  pine1: pine(12, 240, [[-40, -128, 32], [42, -152, 34], [-34, -184, 38], [26, -204, 40], [0, -228, 32], [6, -243, 18]], 9),
  pine2: pine(13, 150, [[-36, -80, 32], [38, -92, 32], [-6, -122, 42], [8, -150, 28]], 8),
  maple0: broad(21, 170, 9, MAPLE, [[-46, -96, 36], [46, -100, 37], [2, -90, 34], [-24, -136, 36], [26, -140, 36], [0, -162, 26]], '#5a4034'),
  maple1: broad(22, 135, 7.5, MAPLE, [[-36, -78, 30], [36, -80, 30], [0, -76, 27], [-6, -116, 35]], '#5a4034'),
  oak0: broad(23, 190, 11, OAK, [[-54, -108, 40], [54, -110, 40], [0, -100, 40], [-30, -152, 41], [30, -156, 40], [0, -182, 26]]),
  oak1: broad(24, 150, 9, OAK, [[-40, -84, 33], [42, -88, 33], [0, -80, 30], [-4, -128, 38]]),
  deadtree0: dead, rock0: rock(1, 38, 50), rock1: rock(5, 32, 74), rock2: rock(8, 44, 34), stump0: stump, cairn0: cairn, lantern0: lantern,
  jangseung0: jangseung(41, 126, false), jangseung1: jangseung(42, 118, true), cliff0: cliff(51, 176), cliff1: cliff(52, 158), pavilion0: pavilion, ruin0: ruin, rail0: rail,
  tuft0: grass(61, 20, 32, 26, [[52, 78, 32], [140, 156, 70]]), tuft1: grass(62, 16, 28, 22, [[84, 96, 42], [170, 164, 84]]), tuft2: grass(63, 24, 36, 32, [[40, 66, 30], [116, 140, 60]]),
  flower0: grass(64, 17, 28, 26, [[50, 76, 34], [110, 132, 58]], [206, 92, 142]), flower1: grass(65, 17, 28, 26, [[50, 76, 34], [110, 132, 58]], [240, 230, 196]), flower2: grass(66, 17, 27, 29, [[46, 72, 34], [104, 128, 58]], [128, 106, 206]),
  reed0: reed(67, 66), reed1: reed(68, 54), bush0: bush(69, 37, 46, OAK, '#c33a36'), bush1: bush(70, 31, 38, [[24, 42, 24], [44, 70, 32], [80, 106, 44], [130, 146, 66]]),
};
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
