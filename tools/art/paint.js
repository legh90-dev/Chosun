/**
 * 2D 캐릭터 채색 도구.
 * 관절 위치만 쿼터뷰로 투영하고, 각 부위는 캔버스 도형에 명암을 입혀 뒤에서 앞으로 겹쳐 그린다.
 * 좌표: f=앞, r=오른쪽, u=위 (단위는 160px 프레임의 1px)
 */
export const SS = 3; // 크게 그린 뒤 줄여서 가장자리를 매끄럽게 한다
export const FRAME = 160;
export const FOOT = [80, 134];
/** 주인공의 한 칸. 늘 화면 가운데에 크게 보이므로 몬스터(FRAME)보다 촘촘하게 뽑는다. 그리는 좌표는 같다 */
export const HERO_CELL = 240;

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const lerp = (a, b, t) => a + (b - a) * t;
export const mix3 = (a, b, t) => a.map((v, i) => lerp(v, b[i], t));
export const { sin, cos, PI, hypot, abs, max, min } = Math;

export class Rig {
  constructor(dir) {
    const a = (dir * PI) / 4;
    this.c = cos(a);
    this.s = sin(a);
    this.dir = dir;
    this.parts = [];
    /** 지금 그리는 부위가 윗몸인지 다리인지. 움직이며 공격할 때 둘을 따로 겹친다 */
    this.part = 'upper';
    this.lights = []; // 명암 처리가 끝난 뒤 더해 그리는 빛
    this.pitch = 0; // 뒤로 넘어가는 각도
    this.roll = 0;
    this.pivot = 0;
    this.off = [0, 0, 0];
  }
  /** 지면에 붙은 점을 [화면x, 화면y, 앞뒤 깊이]로 */
  raw(f, r, u) {
    const gx = f * this.c - r * this.s;
    const gy = f * this.s + r * this.c;
    return [gx, gy * 0.5 - u * 0.87, gy * 0.87 + u * 0.3];
  }
  P([f, r, u]) {
    const cp = cos(this.pitch), sp = sin(this.pitch);
    const du = u - this.pivot;
    const f2 = f * cp - du * sp;
    let u2 = f * sp + du * cp;
    const cr = cos(this.roll), sr = sin(this.roll);
    const r2 = r * cr - u2 * sr;
    u2 = r * sr + u2 * cr;
    return this.raw(f2 + this.off[0], r2 + this.off[1], u2 + this.pivot + this.off[2]);
  }
  /** 방향 벡터 v의 카메라 쪽 성분. 양수면 보이는 면 */
  facing([f, r, u]) {
    const o = this.P([0, 0, 0]);
    return this.P([f, r, u])[2] - o[2];
  }
  add(depth, draw, layer = 'body') {
    this.parts.push({ depth, draw, layer, part: this.part });
  }
  /** layer에 속한 부위만 그리고, 앞을 가리는 다른 부위 모양은 도려낸다 */
  paint(g, layer) {
    this.parts.sort((a, b) => a.depth - b.depth);
    if (layer === 'legs' || layer === 'upper') {
      for (const p of this.parts) if (p.layer === 'body' && p.part === layer) { g.save(); p.draw(g); g.restore(); }
      return;
    }
    for (const p of this.parts) {
      g.save();
      if (p.layer !== layer) {
        if (layer === 'body') { g.restore(); continue; }
        g.globalCompositeOperation = 'destination-out';
      }
      p.draw(g);
      g.restore();
    }
  }
}

// ---------- 도형 ----------
export function capsule(a, b, ra, rb) {
  const p = new Path2D();
  const d = hypot(b[0] - a[0], b[1] - a[1]);
  if (d <= abs(ra - rb) + 0.01) {
    const [c, r] = ra > rb ? [a, ra] : [b, rb];
    p.arc(c[0], c[1], r, 0, PI * 2);
    return p;
  }
  const t = Math.atan2(b[1] - a[1], b[0] - a[0]);
  const k = Math.acos((ra - rb) / d);
  p.arc(a[0], a[1], ra, t + k, t - k + PI * 2);
  p.arc(b[0], b[1], rb, t - k, t + k);
  p.closePath();
  return p;
}
export function ellipse(x, y, rx, ry, rot = 0) {
  const p = new Path2D();
  p.ellipse(x, y, max(rx, 0.1), max(ry, 0.1), rot, 0, PI * 2);
  return p;
}
export function poly(pts, close = true) {
  const p = new Path2D();
  pts.forEach((q, i) => (i ? p.lineTo(q[0], q[1]) : p.moveTo(q[0], q[1])));
  if (close) p.closePath();
  return p;
}
/** 점들을 부드럽게 지나는 닫힌/열린 곡선 */
export function smooth(pts, close = true) {
  const p = new Path2D();
  const n = pts.length;
  const at = (i) => (close ? pts[(i + n) % n] : pts[max(0, min(n - 1, i))]);
  p.moveTo(pts[0][0], pts[0][1]);
  for (let i = 0; i < (close ? n : n - 1); i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    p.bezierCurveTo(b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6, c[0] - (d[0] - b[0]) / 6, c[1] - (d[1] - b[1]) / 6, c[0], c[1]);
  }
  if (close) p.closePath();
  return p;
}

// ---------- 채색 ----------
function inner(g, path, color, dx, dy, blur) {
  const inv = new Path2D();
  inv.rect(-6000, -6000, 12000, 12000);
  const px = g.getTransform().a; // 그림자 값은 변환의 영향을 받지 않으므로 배율을 곱한다
  inv.addPath(path);
  g.shadowColor = color;
  g.shadowBlur = blur * px;
  g.shadowOffsetX = dx * px;
  g.shadowOffsetY = dy * px;
  g.fillStyle = '#000';
  g.fill(inv, 'evenodd');
  g.shadowColor = 'transparent';
}
/** 왼쪽 위에서 빛을 받는 입체감 있는 면을 칠한다. k는 부위의 두께 */
export function vol(g, path, base, k = 4, o = {}) {
  g.fillStyle = base;
  g.fill(path);
  g.save();
  g.clip(path);
  inner(g, path, o.shade ?? 'rgba(8,8,24,.62)', -k * 0.55, -k * 0.5, k * 1.1);
  inner(g, path, o.light ?? 'rgba(255,236,196,.42)', k * 0.32, k * 0.38, k * 0.6);
  o.detail?.(g);
  g.restore();
  g.strokeStyle = o.line ?? 'rgba(10,8,14,.72)';
  g.lineWidth = o.lw ?? 0.7;
  g.stroke(path);
}
export function stroke(g, path, color, w, cap = 'round') {
  g.strokeStyle = color;
  g.lineWidth = w;
  g.lineCap = cap;
  g.lineJoin = 'round';
  g.stroke(path);
}
export function glow(g, x, y, r, color) {
  const q = g.createRadialGradient(x, y, 0, x, y, r);
  q.addColorStop(0, color);
  q.addColorStop(1, color.replace(/[\d.]+\)$/, '0)'));
  g.fillStyle = q;
  g.fillRect(x - r, y - r, r * 2, r * 2);
}

// ---------- 부위 ----------
/** 두 관절을 잇는 팔다리 한 마디 */
export function limb(rig, a, b, ra, rb, color, o = {}) {
  const A = rig.P(a), B = rig.P(b);
  rig.add((A[2] + B[2]) / 2 + (o.bias ?? 0), (g) => {
    vol(g, capsule(A, B, ra, rb), color, (ra + rb) / 2, { ...o, detail: o.detail && ((h) => o.detail(h, A, B)) });
  }, o.layer);
}
/**
 * 몸통, 치마, 모자처럼 앞뒤로 납작한 기둥. levels: {c:[f,r,u], wr:좌우 반폭, wf:앞뒤 반폭, yaw}
 * surf(i, 각도): i번째 단의 표면 위 점(각도 0=정면). 무늬를 붙일 때 쓴다
 */
export function column(rig, levels, color, k, o = {}) {
  const edge = (lv, sx) => {
    const y = lv.yaw ?? 0;
    const fx = cos(y), fr = sin(y);
    const F = rig.P([lv.c[0] + fx * lv.wf, lv.c[1] + fr * lv.wf, lv.c[2]]);
    const R = rig.P([lv.c[0] - fr * lv.wr, lv.c[1] + fx * lv.wr, lv.c[2]]);
    const C = rig.P(lv.c);
    const vx = [F[0] - C[0], R[0] - C[0]], vy = [F[1] - C[1], R[1] - C[1]];
    const w = hypot(...vx) || 0.01;
    // 화면 가로 방향으로 가장 바깥에 놓이는 표면 점
    return [C[0] + sx * w, C[1] + (sx * (vx[0] * vy[0] + vx[1] * vy[1])) / w, C, w, hypot(...vy)];
  };
  const surf = (i, a) => {
    const lv = levels[i], y = (lv.yaw ?? 0) + a;
    const base = lv.yaw ?? 0;
    const cf = cos(a) * lv.wf, cr = sin(a) * lv.wr;
    const p = rig.P([lv.c[0] + cos(base) * cf - sin(base) * cr, lv.c[1] + sin(base) * cf + cos(base) * cr, lv.c[2]]);
    p.vis = rig.facing([cos(y), sin(y), 0]) > -0.05;
    return p;
  };
  const L = levels.map((l) => edge(l, -1)), R = levels.map((l) => edge(l, 1));
  const n = levels.length - 1;
  const bow = (e) => [e[2][0], e[2][1] + e[4]];
  const pts = [...L, ...(o.flat ? [] : [bow(L[n])]), ...R.reverse()];
  const path = smooth(pts);
  const depth = o.depth ?? L.reduce((s, e) => s + e[2][2], 0) / L.length + (o.bias ?? 0);
  rig.add(depth, (g) => vol(g, path, color, k, { ...o, detail: (h) => o.detail?.(h, surf, path) }), o.layer);
  return surf;
}
/** 보이는 표면 위로만 선을 긋는다 */
export function surfLine(g, pts, color, w) {
  let run = [];
  const flush = () => { if (run.length > 1) stroke(g, smooth(run, false), color, w); run = []; };
  for (const p of pts) (p.vis === false ? flush() : run.push(p));
  flush();
}
/** 두 마디 관절: 어깨-손, 골반-발 사이의 팔꿈치/무릎 위치 */
export function joint(a, b, l1, l2, pole) {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  let len = hypot(...d);
  const reach = (l1 + l2) * 0.995;
  if (len > reach) { const k = reach / len; b = a.map((v, i) => v + d[i] * k); len = reach; }
  const n = d.map((v) => v / hypot(...d));
  const x = (l1 * l1 - l2 * l2 + len * len) / (2 * len);
  const h = Math.sqrt(max(0, l1 * l1 - x * x));
  const dot = pole[0] * n[0] + pole[1] * n[1] + pole[2] * n[2];
  const p = pole.map((v, i) => v - n[i] * dot);
  const pl = hypot(...p) || 1;
  return [a.map((v, i) => v + n[i] * x + (p[i] / pl) * h), b];
}
/** 털이나 머리카락 결 */
export function fur(g, seed, box, ang, len, colors, n, w = 0.6) {
  const r = rng(seed);
  g.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    const x = box[0] + r() * box[2], y = box[1] + r() * box[3];
    const a = ang + (r() - 0.5) * 0.7, l = len * (0.6 + r() * 0.8);
    g.strokeStyle = colors[(r() * colors.length) | 0];
    g.lineWidth = w;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + cos(a) * l, y + sin(a) * l);
    g.stroke();
  }
}

// ---------- 시트 ----------
/** 한 방향 32칸. src/assets/sheetLayout.ts와 같아야 한다 */
export const SLOTS = [['idle', 4], ['walk', 8], ['attack', 6], ['skill', 6], ['hit', 2], ['death', 6]];
export function slotInfo(slot) {
  for (const [name, count] of SLOTS) {
    if (slot < count) return { name, i: slot, t: count > 1 ? slot / (count - 1) : 0, phase: (slot / count) * PI * 2 };
    slot -= count;
  }
}
const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });

function finish(src, o) {
  // 발치로 갈수록 가라앉는 색과, 오른쪽 가장자리의 차가운 역광
  const g = src.getContext('2d');
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = 'source-atop';
  const S = FRAME * SS;
  const q = g.createLinearGradient(0, S * 0.12, 0, S * 0.86);
  q.addColorStop(0, 'rgba(255,226,170,.13)');
  q.addColorStop(0.45, 'rgba(0,0,0,0)');
  q.addColorStop(1, 'rgba(10,14,34,.34)');
  g.fillStyle = q;
  g.fillRect(0, 0, S, S);
  const rim = canvas(S, S), r = rim.getContext('2d'), plain = o.edge && canvas(S, S);
  plain?.getContext('2d').drawImage(src, 0, 0);
  r.drawImage(src, 0, 0);
  r.globalCompositeOperation = 'destination-out';
  r.drawImage(src, -1.1 * SS, 0.5 * SS);
  r.globalCompositeOperation = 'source-in';
  r.fillStyle = o.rim ?? 'rgba(150,200,255,.6)';
  r.fillRect(0, 0, S, S);
  g.drawImage(rim, 0, 0);
  if (o.edge) {
    // 왼쪽 위 가장자리의 옅은 빛. 어두운 바탕에서 양쪽 윤곽이 모두 보이게 한다
    r.globalCompositeOperation = 'source-over'; r.clearRect(0, 0, S, S); r.drawImage(plain, 0, 0);
    r.globalCompositeOperation = 'destination-out'; r.drawImage(plain, 0.8 * SS, 0.6 * SS);
    r.globalCompositeOperation = 'source-in'; r.fillStyle = o.edge; r.fillRect(0, 0, S, S);
    g.drawImage(rim, 0, 0);
  }
  g.globalCompositeOperation = 'source-over';
}
/** 칸 끝에 닿는 빛이 반듯하게 잘려 보이지 않게 가장자리 4px에서 서서히 지운다 */
function soften(g) {
  const S = FRAME * SS;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = 'destination-in';
  for (const [x, y] of [[S, 0], [0, S]]) {
    const q = g.createLinearGradient(0, 0, x, y);
    for (const [at, a] of [[1, 0], [5, 1], [FRAME - 5, 1], [FRAME - 1, 0]]) q.addColorStop(at / FRAME, `rgba(0,0,0,${a})`);
    g.fillStyle = q; g.fillRect(0, 0, S, S);
  }
  g.globalCompositeOperation = 'source-over';
}
export function renderFrame(actor, dir, slot, layer) {
  const S = FRAME * SS;
  const c = canvas(S, S), g = c.getContext('2d');
  const info = slotInfo(slot);
  if (info.name === 'skill' && !actor.hasSkill) return c;
  if (actor.render) {
    const { canvas: o, body, ox = FOOT[0] * SS, oy = FOOT[1] * SS } = actor.render(actor, dir, info, layer), h = o.getContext('2d'), q = SS * (actor.scale ?? 1);
    finish(o, actor);
    h.setTransform(q, 0, 0, q, ox, oy);
    actor.before?.(h, info, body);
    for (const l of body.lights) l(h);
    actor.after?.(h, info, body);
    if (actor.cell) soften(h);
    return o;
  }
  const k = SS * (actor.scale ?? 1); // 무기가 큰 캐릭터는 작게 그리고 게임에서 키운다
  g.setTransform(k, 0, 0, k, FOOT[0] * SS, FOOT[1] * SS);
  const rig = new Rig(dir);
  actor.pose(rig, info);
  rig.paint(g, layer);
  finish(c, actor);
  g.setTransform(k, 0, 0, k, FOOT[0] * SS, FOOT[1] * SS);
  if (layer === (actor.gear ? 'gear' : 'body')) for (const l of rig.lights) l(g);
  actor.after?.(g, info, rig, layer);
  return c;
}
export function renderSheet(actor, layer, dirs = [0, 1, 2, 3, 4, 5, 6, 7], slots = [...Array(32).keys()], cols = 16) {
  const n = dirs.length * slots.length, F = actor.cell ?? FRAME;
  const out = canvas(cols * F, Math.ceil(n / cols) * F), g = out.getContext('2d');
  g.imageSmoothingQuality = 'high';
  let i = 0;
  for (const d of dirs) for (const s of slots) {
    const layers = layer === 'both' ? ['body', ...(actor.gear ? ['gear'] : [])] : [layer];
    for (const l of layers) g.drawImage(renderFrame(actor, d, s, l), (i % cols) * F, ((i / cols) | 0) * F, F, F);
    i++;
  }
  return out;
}
