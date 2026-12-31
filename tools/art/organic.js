/**
 * 살아 있는 몸을 그리는 채색 도구.
 * paint.js처럼 마디마다 도형을 겹치면 관절이 나사로 이은 듯 보인다. 여기서는 모든 부위를 부드럽게 녹여 붙인
 * 한 덩어리(거리장)로 만들고, 표면에 빛을 비춘 다음 털과 천 결을 한 올씩 얹는다.
 * 몸 좌표는 paint.js와 같다: f=앞, r=오른쪽, u=위 (160px 프레임의 1px)
 */
import { SS, FRAME, FOOT, rng, lerp } from './paint.js';

const { sin, cos, PI, hypot, abs, max, min, sqrt, atan2, floor, exp } = Math;
const S = FRAME * SS;
export const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const ss = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
export const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
export const mixc = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const l = hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const V3 = { add, sub, mul, dot, cross, unit };
/** 값이 부드럽게 이어지는 잡음. 무늬와 주름을 흐트러뜨릴 때 쓴다 */
const h2 = (x, y) => { const n = sin(x * 127.1 + y * 311.7) * 43758.5453; return n - floor(n); };
export const noise = (x, y) => {
  const i = floor(x), j = floor(y), a = x - i, b = y - j, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b);
  return lerp(lerp(h2(i, j), h2(i + 1, j), u), lerp(h2(i, j + 1), h2(i + 1, j + 1), u), v);
};

/** 몸을 이루는 부위를 모으는 그릇. 좌표는 모두 [f,r,u] */
export class Body {
  constructor(dir) {
    const a = (dir * PI) / 4, c = cos(a), s = sin(a);
    this.dir = dir;
    // 화면 x, 화면 y(아래로), 카메라 쪽 깊이. 30도 내려다보는 직교 투영이다
    this.view = [[c, -s, 0], [s * 0.5, c * 0.5, -0.866], [s * 0.866, c * 0.866, 0.5]];
    this.prims = []; this.marks = []; this.lights = []; this.hairs = [];
    this.tilt = { pitch: 0, roll: 0, pivot: 0, off: [0, 0, 0] };
    /** 지금 더하는 부위의 갈래. 무기는 gear, 움직이며 공격할 때 따로 겹치는 몸은 legs와 upper */
    this.part = 'upper';
  }
  /** 몸 전체의 기울기를 적용한 방향 */
  turn([f, r, u]) {
    const { pitch, roll } = this.tilt, f2 = f * cos(pitch) - u * sin(pitch), u2 = f * sin(pitch) + u * cos(pitch);
    return [f2, r * cos(roll) - u2 * sin(roll), r * sin(roll) + u2 * cos(roll)];
  }
  dirv(v) { const w = this.turn(v); return this.view.map((m) => dot(m, w)); }
  V(p) {
    const { pivot, off } = this.tilt, q = this.turn([p[0], p[1], p[2] - pivot]);
    return this.view.map((m) => dot(m, [q[0] + off[0], q[1] + off[1], q[2] + pivot + off[2]]));
  }
  /**
   * 굵기가 변하는 둥근 기둥. o.group이 같은 부위끼리 o.k만큼 녹아 붙는다.
   * o.wide: 옆 방향 굵기 배율, o.ref: 각도 0의 기준 방향(기본은 위), o.uv: 무늬가 이어지도록 주는 [시작,끝] 값
   * o.disp(t, 각도): 표면을 밀어내는 정도. 주름과 해진 단에 쓴다
   */
  tube(a, b, ra, rb, mat, o = {}) {
    const A = this.V(a), B = this.V(b), ab = sub(B, A), len = hypot(...ab) || 0.001, w = mul(ab, 1 / len);
    let ref = this.dirv(o.ref ?? [0, 0, 1]);
    if (abs(dot(ref, w)) > 0.97) ref = this.dirv([1, 0, 0]);
    const n = unit(sub(ref, mul(w, dot(ref, w)))), m = cross(w, n);
    const wide = o.wide ?? 1, R = max(ra, rb) * max(1, wide) + 1;
    this.prims.push({ A, w, n, m, len, ra, rb, mat, group: o.group ?? 'body', k: o.k ?? 4, wide, uv: o.uv ?? [0, 1], disp: o.disp, flat: o.flat, fur: o.fur, soft: o.soft ?? 2.2, reach: R, part: this.part, box: [min(A[0], B[0]) - R, max(A[0], B[0]) + R, min(A[1], B[1]) - R, max(A[1], B[1]) + R, max(A[2], B[2]) + R, min(A[2], B[2]) - R], order: this.prims.length });
    return this;
  }
  /** 타원 덩어리. rf, rw, rh는 앞뒤, 좌우, 위아래 반지름이고 o.axis는 앞 방향 */
  blob(c, [rf, rw, rh], mat, o = {}) {
    const C = this.V(c), w = unit(this.dirv(o.axis ?? [1, 0, 0]));
    let ref = this.dirv(o.ref ?? [0, 0, 1]);
    if (abs(dot(ref, w)) > 0.97) ref = this.dirv([1, 0, 0]);
    const n = unit(sub(ref, mul(w, dot(ref, w)))), m = cross(w, n), R = max(rf, rw, rh) + 1;
    this.prims.push({ C, w, n, m, rad: [rf, rh, rw], mat, group: o.group ?? 'body', k: o.k ?? 4, uv: o.uv ?? [0, 1], disp: o.disp, fur: o.fur, soft: o.soft ?? 2.2, reach: R, part: this.part, box: [C[0] - R, C[0] + R, C[1] - R, C[1] + R, C[2] + R, C[2] - R], order: this.prims.length });
    return this;
  }
  /** 다 칠한 뒤 덧그리는 것(눈, 입, 끈). 가려지면 그려지지 않는다. draw(g, 화면 좌표들) */
  mark(pts, draw, o = {}) { this.marks.push({ pts: pts.map((p) => this.V(p)), draw, normal: o.normal && this.dirv(o.normal), slack: o.slack ?? 1.8, top: o.top, part: this.part }); return this; }
  /** 길게 늘어지는 머리카락 한 올. pts를 지나고 끝으로 갈수록 가늘어진다 */
  hair(pts, w, color, o = {}) { this.hairs.push({ pts: pts.map((p) => this.V(p)), w, color, slack: o.slack ?? 2, tip: o.tip, part: this.part }); return this; }
  light(p, draw) { const q = this.V(p); this.lights.push((g) => draw(g, q[0], q[1])); return this; }
}

/** 부위 하나까지의 거리. 무늬에 쓸 위치(t, 각도)도 함께 남긴다 */
function dist(p, x, y, z, want) {
  if (p.C) {
    const dx = x - p.C[0], dy = y - p.C[1], dz = z - p.C[2];
    const a = dx * p.w[0] + dy * p.w[1] + dz * p.w[2], b = dx * p.n[0] + dy * p.n[1] + dz * p.n[2], c = dx * p.m[0] + dy * p.m[1] + dz * p.m[2];
    const [R, H, W] = p.rad, k0 = sqrt((a / R) ** 2 + (b / H) ** 2 + (c / W) ** 2), k1 = sqrt((a / R / R) ** 2 + (b / H / H) ** 2 + (c / W / W) ** 2);
    let d = k1 < 1e-6 ? -min(R, H, W) : (k0 * (k0 - 1)) / k1;
    if (want || p.disp) { const t = clamp(a / R / 2 + 0.5), an = atan2(c / W, b / H); if (p.disp) d -= p.disp(t, an); if (want) { want.t = t; want.ang = an; want.u = lerp(p.uv[0], p.uv[1], t); } }
    return d;
  }
  const dx = x - p.A[0], dy = y - p.A[1], dz = z - p.A[2];
  const a = dx * p.w[0] + dy * p.w[1] + dz * p.w[2], b = dx * p.n[0] + dy * p.n[1] + dz * p.n[2], c = (dx * p.m[0] + dy * p.m[1] + dz * p.m[2]) / p.wide;
  const t = clamp(a / p.len), over = a - t * p.len, r = p.ra + (p.rb - p.ra) * t;
  // flat이면 끝을 둥글리지 않고 자른다. 옷단과 갓에 쓴다
  let d = p.flat ? max(sqrt(b * b + c * c) - r, abs(over) - 0.4) : sqrt(over * over + b * b + c * c) - r;
  if (want || p.disp) { const an = atan2(c, b); if (p.disp) d -= p.disp(t, an); if (want) { want.t = t; want.ang = an; want.u = lerp(p.uv[0], p.uv[1], a / p.len); } }
  return p.wide < 1 ? d * max(p.wide, 0.35) : d;
}
/** 부위를 여럿 녹이면 몸에서 먼 허공까지 겹겹이 부풀어 헛표면이 생긴다. actor.pad를 준 몸은 표면 가까이에서만 녹인다 */
let snug = false;
/** 같은 묶음은 녹여 붙이고 다른 묶음은 맞댄다 */
function field(list, x, y, z) {
  let best = 1e9, cur = 1e9, g = null;
  for (let i = 0; i < list.length; i++) {
    const p = list[i], d = dist(p, x, y, z);
    if (p.group !== g) { if (cur < best) best = cur; cur = d; g = p.group; continue; }
    const h = max(p.k - abs(cur - d), 0) / p.k;
    const lo = min(cur, d);
    cur = lo - h * h * p.k * 0.25 * (snug ? clamp(1.5 - (2 * lo) / p.k) : 1);
  }
  return cur < best ? cur : best;
}
const scratch = { t: 0, ang: 0, u: 0 };
/** 표면의 색: 닿은 부위들의 재질을 거리만큼 섞는다 */
function colour(list, x, y, z) {
  let lo = 1e9, who = null;
  const ds = [];
  for (const p of list) { const d = dist(p, x, y, z); ds.push(d); if (d < lo) { lo = d; who = p; } }
  let r = 0, g = 0, b = 0, sp = 0, sum = 0;
  list.forEach((p, i) => {
    if (p.group !== who.group) return;
    const w = max(0, 1 - (ds[i] - lo) / who.soft);
    if (w <= 0) return;
    dist(p, x, y, z, scratch);
    const c = typeof p.mat === 'function' ? p.mat(scratch) : p.mat, k = w * w;
    r += c[0] * k; g += c[1] * k; b += c[2] * k; sp += (c[3] ?? 0) * k; sum += k;
  });
  return [r / sum, g / sum, b / sum, sp / sum, who.part];
}

const KEY = unit([-0.55, -0.72, 0.62]);
const DARK = [0.34, 0.33, 0.45], LIT = [1.46, 1.38, 1.22];

/**
 * layer를 주면 몸(body), 무기(gear), 다리(legs), 윗몸(upper) 가운데 하나만 그린다. 무기는 몸에 가려진 곳이 빠진다.
 * actor.gear가 없는 몬스터와 주민은 언제나 모두 그린다.
 */
export function renderOrganic(actor, dir, info, layer) {
  const only = actor.gear ? layer : undefined, gear = only === 'gear';
  const mine = (p) => !only || gear || (only === 'body' ? p.part !== 'gear' : p.part === only);
  const c = Object.assign(document.createElement('canvas'), { width: S, height: S }), g = c.getContext('2d', { willReadFrequently: true });
  const body = new Body(dir), k = SS * (actor.scale ?? 1);
  let ox = FOOT[0] * SS, oy = FOOT[1] * SS;
  actor.pose(body, info);
  // 쓰러지며 길게 뻗은 몸이 칸 밖으로 나가 잘리지 않게, 넘친 만큼만 안으로 옮긴다
  if (info.name === 'death' && !actor.gear) {
    const over = (lo, hi, o) => max(0, (4 * SS - o - lo * k)) - max(0, hi * k + o - (S - 4 * SS)), of = (n, f) => f(...body.prims.map((p) => p.box[n]));
    ox += over(of(0, min), of(1, max), ox); oy += over(of(2, min), of(3, max), oy);
  }
  body.prims = body.prims.filter(mine);
  body.marks = body.marks.filter((p) => mine(p) && (!gear || p.part === 'gear'));
  body.hairs = gear ? [] : body.hairs.filter(mine);
  if (only && !gear) body.lights = [];
  const prims = [...body.prims].sort((a, b) => (a.group < b.group ? -1 : a.group > b.group ? 1 : a.order - b.order));
  const img = g.createImageData(S, S), px = img.data, depth = new Float32Array(S * S).fill(-1e9), lum = new Float32Array(S * S), base = new Float32Array(S * S * 3);
  // 무기만 그릴 때는 무기가 지나는 곳만 계산한다. 그 밖에는 무기의 화소가 없다
  const zone = gear && [...body.prims.filter((p) => p.part === 'gear').map((p) => p.box), ...body.marks.flatMap((m) => m.pts.map(([x, y]) => [x, x, y, y]))].map((b) => [b[0] - 4, b[1] + 4, b[2] - 4, b[3] + 4]);
  // 16px 칸마다 닿을 수 있는 부위만 추려서 계산을 줄인다
  // 크게 녹여 붙인 부위(k가 큰 것)는 제 테두리 밖의 표면까지 밀어 올린다. actor.pad만큼 넓게 보지 않으면 칸의 경계가 줄로 비친다
  const T = 16, pad = actor.pad ?? 0;
  snug = pad > 0;
  for (let ty = 0; ty < S; ty += T) for (let tx = 0; tx < S; tx += T) {
    const x0 = (tx - ox) / k, x1 = (tx + T - ox) / k, y0 = (ty - oy) / k, y1 = (ty + T - oy) / k;
    if (zone && !zone.some((b) => b[0] < x1 && b[1] > x0 && b[2] < y1 && b[3] > y0)) continue;
    const list = prims.filter((p) => p.box[0] < x1 + pad && p.box[1] > x0 - pad && p.box[2] < y1 + pad && p.box[3] > y0 - pad);
    if (!list.length) continue;
    const zTop = max(...list.map((p) => p.box[4])), zLow = min(...list.map((p) => p.box[5]));
    // 그림자와 움푹한 곳은 옆 칸의 부위까지 본다
    const near = prims.filter((p) => p.box[0] < x1 + 9 + pad && p.box[1] > x0 - 14 - pad && p.box[2] < y1 + 9 + pad && p.box[3] > y0 - 16 - pad);
    for (let j = ty; j < ty + T; j++) for (let i = tx; i < tx + T; i++) {
      const x = (i + 0.5 - ox) / k, y = (j + 0.5 - oy) / k;
      let z = zTop, hit = false;
      for (let n = 0; n < 90 && z > zLow; n++) {
        const d = field(list, x, y, z);
        if (d < 0.06) { hit = true; break; }
        z -= max(d * 0.82, 0.05);
      }
      if (!hit) continue;
      const e = 0.35, a = field(list, x + e, y - e, z - e), b = field(list, x - e, y - e, z + e), q = field(list, x - e, y + e, z - e), w = field(list, x + e, y + e, z + e);
      const nn = unit([a - b - q + w, -a - b + q + w, -a + b - q + w]);
      // 겹친 부위 사이가 자연스럽게 어두워지도록 주변의 막힌 정도를 잰다
      let ao = 0;
      for (const s of [1.5, 3.4, 6.5]) ao += max(0, s - field(near, x + nn[0] * s, y + nn[1] * s, z + nn[2] * s)) / s;
      ao = clamp(1 - ao * 0.36, 0.25);
      let shadow = 1;
      if (dot(nn, KEY) > 0) for (let s = 2.2, n = 0; n < 9 && s < 22; n++) { const d = field(near, x + KEY[0] * s, y + KEY[1] * s, z + KEY[2] * s); shadow = min(shadow, clamp(0.35 + (d * 3.2) / s)); if (shadow < 0.05) break; s += max(d, 1.3); }
      const lam = dot(nn, KEY), wrap = clamp((lam + 0.42) / 1.42), sky = 0.5 - nn[1] * 0.5;
      const m = colour(list, x, y, z), at = j * S + i;
      const v = clamp((wrap * wrap * 0.78 + wrap * 0.12) * (0.4 + 0.6 * shadow) + sky * 0.2) * (0.3 + 0.7 * ao);
      const hv = unit([KEY[0], KEY[1], KEY[2] + 1]), gl = m[3] ? max(0, dot(nn, hv)) ** (8 + m[3] * 40) * m[3] * shadow : 0;
      depth[at] = z; lum[at] = v;
      if (gear && m[4] !== 'gear') continue;
      for (let n = 0; n < 3; n++) { base[at * 3 + n] = m[n]; px[at * 4 + n] = 255 * clamp(m[n] * lerp(DARK[n], LIT[n], v) + gl * (n === 2 ? 0.95 : 1)); }
      px[at * 4 + 3] = 255;
    }
  }
  // 앞뒤로 겹친 부위의 경계만 살짝 가라앉힌다. 마디마다 검은 줄을 긋지 않는다
  for (let j = 2; j < S - 2; j++) for (let i = 2; i < S - 2; i++) {
    const at = j * S + i;
    if (depth[at] < -1e8) continue;
    const jump = max(depth[at + 2], depth[at - 2], depth[at + 2 * S], depth[at - 2 * S]) - depth[at];
    if (jump > 3.2) { const q = 1 - 0.42 * ss(3.2, 9, jump); for (let n = 0; n < 3; n++) px[at * 4 + n] *= q; }
  }
  g.putImageData(img, 0, 0);
  const scene = { g, body, prims, depth, lum, base, px: img.data, k, ox, oy };
  if (!gear) drawFur(scene);
  g.setTransform(k, 0, 0, k, ox, oy);
  drawHair(scene);
  const paint = (top) => { for (const m of body.marks) {
    if (!!m.top !== top) continue;
    if (m.normal && m.normal[2] < 0.05) continue;
    const seen = m.pts.filter((p) => shown(scene, p, m.slack));
    if (seen.length < m.pts.length * 0.6) continue;
    g.save(); m.draw(g, m.pts, m.normal?.[2] ?? 1); g.restore();
  } };
  paint(false);
  outline(c, g, actor.line ?? 'rgba(20,13,16,.85)');
  // 수염처럼 가는 것은 윤곽선이 생기지 않도록 마지막에 긋는다
  g.setTransform(k, 0, 0, k, ox, oy);
  paint(true);
  return { canvas: c, body, ox, oy };
}
const shown = ({ depth, k, ox, oy }, p, slack) => {
  const i = floor(p[0] * k + ox), j = floor(p[1] * k + oy);
  return i < 0 || j < 0 || i >= S || j >= S || p[2] >= depth[j * S + i] - slack;
};

/**
 * 털. 부위의 표면에 뿌리를 두고 결(flow)을 따라 눕는다. 뿌리의 빛과 색을 그대로 물려받아 윤곽 밖으로도 자란다.
 * fur: [{ n 올 수, len 길이, flow [f,r,u] 또는 축을 따르는 방향(1|-1), lift 곤두선 정도, w 굵기, arc 각도 범위[가운데,반폭], span [t0,t1], tint 밝기 차이, color }]
 */
function drawFur({ g, body, prims, depth, px, k, ox, oy }) {
  const list = [];
  prims.forEach((p) => (p.fur ?? []).forEach((f, fi) => {
    const r = rng(p.order * 97 + fi * 13 + 5);
    const flow = Array.isArray(f.flow) ? unit(body.dirv(f.flow)) : mul(p.w, f.flow ?? -1);
    const fall = body.dirv([0, 0, -1]);
    for (let i = 0; i < f.n; i++) {
      const t = lerp(f.span?.[0] ?? 0, f.span?.[1] ?? 1, r()), a = f.arc ? f.arc[0] + (r() * 2 - 1) * f.arc[1] : r() * PI * 2;
      const j1 = r(), j2 = r(), j3 = r(), j4 = r();
      const nn = add(mul(p.n, cos(a)), mul(p.m, sin(a)));
      let root, normal;
      if (p.C) {
        const cs = t * 2 - 1, rr = sqrt(max(0, 1 - cs * cs));
        root = add(p.C, add(mul(p.w, cs * p.rad[0]), add(mul(p.n, cos(a) * rr * p.rad[1]), mul(p.m, sin(a) * rr * p.rad[2]))));
        normal = unit(add(mul(p.w, cs / p.rad[0]), add(mul(p.n, (cos(a) * rr) / p.rad[1]), mul(p.m, (sin(a) * rr) / p.rad[2]))));
      } else {
        const rad = lerp(p.ra, p.rb, t);
        root = add(add(p.A, mul(p.w, t * p.len)), add(mul(p.n, cos(a) * rad), mul(p.m, sin(a) * rad * p.wide)));
        normal = nn;
      }
      if (normal[2] < -0.25) continue;
      // 녹아 붙은 표면 바깥에 뿌리를 둔다
      const X = floor(root[0] * k + ox), Y = floor(root[1] * k + oy);
      if (X < 1 || Y < 1 || X >= S - 1 || Y >= S - 1) continue;
      const at = Y * S + X;
      if (depth[at] < -1e8 || root[2] < depth[at] - 2.6) continue;
      const len = f.len * (0.55 + j1 * 0.8), dir = unit(add(add(mul(flow, 1), mul(normal, f.lift ?? 0.32)), add(mul(fall, f.fall ?? 0.18), [(j2 - 0.5) * (f.mess ?? 0.5), (j3 - 0.5) * (f.mess ?? 0.5), 0])));
      const mid = add(root, mul(dir, len * 0.5)), tip = add(add(root, mul(dir, len)), mul(fall, len * (f.droop ?? 0.12)));
      const v = 1 + (j4 - 0.5) * 2 * (f.tint ?? 0.24);
      const col = f.color ? f.color.map((q, n) => q * 255 * lerp(DARK[n], LIT[n], clamp(0.2 + max(0, dot(normal, KEY)) * 0.8)) * v) : [px[at * 4] * v, px[at * 4 + 1] * v, px[at * 4 + 2] * v];
      list.push([depth[at] + (f.over ?? 0), root, mid, tip, col, f.w ?? 0.75, f.alpha ?? 0.8]);
    }
  }));
  list.sort((a, b) => a[0] - b[0]);
  g.setTransform(k, 0, 0, k, ox, oy);
  g.lineCap = 'round';
  for (const [, a, b, c, col, w, al] of list) {
    const dx = c[0] - a[0], dy = c[1] - a[1], l = hypot(dx, dy) || 1, nx = (-dy / l) * w * 0.5, ny = (dx / l) * w * 0.5;
    g.fillStyle = `rgba(${col.map((v) => clamp(v, 0, 255) | 0).join(',')},${al})`;
    g.beginPath(); g.moveTo(a[0] - nx, a[1] - ny); g.quadraticCurveTo(b[0] - nx, b[1] - ny, c[0], c[1]); g.quadraticCurveTo(b[0] + nx, b[1] + ny, a[0] + nx, a[1] + ny); g.fill();
  }
}
function drawHair(sc) {
  const { g, body } = sc;
  const list = body.hairs.map((h) => ({ ...h, z: h.pts.reduce((s, p) => s + p[2], 0) / h.pts.length })).sort((a, b) => a.z - b.z);
  for (const h of list) {
    const n = h.pts.length, N = (n - 1) * 5, at = (t) => { const i = min(n - 2, floor(t)), f = t - i, q = (j) => h.pts[clamp(j, 0, n - 1)], [a, b, c, d] = [q(i - 1), q(i), q(i + 1), q(i + 2)]; return b.map((v, m) => v + 0.5 * f * (c[m] - a[m] + f * (2 * a[m] - 5 * v + 4 * c[m] - d[m] + f * (3 * (v - c[m]) + d[m] - a[m])))); };
    let prev = at(0);
    g.lineCap = 'round';
    for (let i = 1; i <= N; i++) {
      const t = i / N, q = at(t * (n - 1));
      if (shown(sc, q, h.slack)) { g.strokeStyle = h.tip ? `rgba(${mixc(h.color, h.tip, t).map((v) => (v * 255) | 0).join(',')},.95)` : `rgba(${h.color.map((v) => (v * 255) | 0).join(',')},.95)`; g.lineWidth = max(0.25, h.w * (1 - t * t * 0.85)); g.beginPath(); g.moveTo(prev[0], prev[1]); g.lineTo(q[0], q[1]); g.stroke(); }
      prev = q;
    }
  }
}
/** 배경과 떨어져 보이도록 바깥 윤곽만 가늘고 어둡게 두른다 */
function outline(c, g, color) {
  const o = Object.assign(document.createElement('canvas'), { width: S, height: S }), h = o.getContext('2d');
  for (let i = 0; i < 12; i++) h.drawImage(c, cos((i * PI) / 6) * 1.7, sin((i * PI) / 6) * 1.7);
  h.globalCompositeOperation = 'source-in'; h.fillStyle = color; h.fillRect(0, 0, S, S);
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = 'destination-over'; g.drawImage(o, 0, 0); g.globalCompositeOperation = 'source-over';
}
