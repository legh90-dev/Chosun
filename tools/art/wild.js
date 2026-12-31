import { joint, sin, cos, PI, abs, max, stroke, smooth, ellipse, glow } from './paint.js';
import { hex, mixc, ss, noise, clamp } from './organic.js';
import { add, mid, motion, settle, spine, headAt, eye, line, beast, stripes } from './beasts.js';

/**
 * 네발짐승의 공통 골격. 갯과, 고양잇과, 발굽이 있는 짐승, 곰, 쥐가 몸통의 비율과 머리만 달리해 함께 쓴다.
 * 어깨와 엉덩이가 몸통에 녹아 붙고 다리는 그 근육에서 뻗어 나온다. 동작은 beasts.js의 motion을 그대로 따른다.
 */
const { floor, hypot } = Math;
const frac = (v) => v - floor(v);

// ---------- 털색 ----------
/** 매화 무늬. 흩어 놓은 점마다 끊긴 고리를 두른다 */
const rosettes = (u, ang, n, w) => {
  const x = u * n, y = (ang / PI) * w, i = floor(x), j = floor(y);
  let best = 9, id = 0;
  for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) { const cx = i + a + 0.2 + noise(i + a + 3.1, j + b + 7.7) * 0.6, cy = j + b + 0.2 + noise(i + a + 9.3, j + b + 1.9) * 0.6, d = hypot(x - cx, y - cy); if (d < best) { best = d; id = noise(i + a + 5, j + b + 5); } }
  return [ss(0.44, 0.36, best) * ss(0.16, 0.25, best), ss(0.3, 0.1, best), id];
};
/** K: { back, side, belly, leg, dark } 등, 옆구리, 배, 다리, 발의 색. mark: 무늬 */
function furOf(K) {
  const [back, side, belly, leg, dark] = [K.back, K.side, K.belly, K.leg, K.dark].map(hex), ink = K.ink && hex(K.ink), lo = K.low ?? [0.68, 0.88];
  const plain = (s) => { const a = abs(s.ang) / PI, n = noise(s.u * 18, s.ang * 5) - 0.5, b = noise(s.u * 5 + 2, s.ang * 1.6) - 0.5; return mixc(mixc(back, side, ss(0.04, K.saddle ?? 0.42, a + n * 0.18 + b * 0.12)), belly, ss(lo[0], lo[1], a + n * 0.12)); };
  const mark = (c, s) => {
    if (K.mark === 'stripe') return mixc(c, ink, stripes(s.u, s.ang, K.bands ?? 11, K.reach) * (K.markA ?? 0.94));
    if (K.mark === 'rosette') { const [ring, core] = rosettes(s.u, s.ang, 11, 9), fade = 1 - ss(0.62, 0.86, abs(s.ang) / PI); return mixc(mixc(c, back, core * 0.55 * fade), ink, ring * fade * (K.markA ?? 0.9)); }
    if (K.mark === 'fleck') { const n = noise(s.u * 34, s.ang * 9); return mixc(c, ink, ss(0.7, 0.86, n) * (1 - ss(0.6, 0.8, abs(s.ang) / PI)) * (K.markA ?? 0.6)); }
    if (K.mark === 'crack') { const n = abs(noise(s.u * 13, s.ang * 3) - 0.5); return mixc(c, ink, ss(0.035, 0.008, n) * (K.markA ?? 0.9)); }
    return c;
  };
  return {
    plain, trunk: (s) => mark(plain(s), s), back, side, belly, legc: leg, dark, ink,
    leg: (from, to, off = 0) => (s) => {
      const u = from + (to - from) * s.u, c = mixc(mixc(plain({ u: off * 0.2 + s.u * 0.3, ang: s.ang * 0.6 + 0.9 }), leg, ss(0.15, 0.75, u)), dark, ss(K.sock ?? 0.82, 1, u) * 0.9);
      if (K.mark === 'stripe') { const f = abs(frac(u * 7 + off * 0.37 + noise(s.ang * 1.3 + off, u * 3) * 0.7) - 0.5) * 2; return mixc(c, ink, ss(0.4, 0.24, f) * (1 - ss(0.62, 0.8, u)) * 0.85); }
      if (K.mark === 'rosette' || K.mark === 'fleck') return mixc(c, ink, ss(0.66, 0.8, noise(s.ang * 2.4 + off * 3, u * 11)) * (1 - ss(0.75, 0.95, u)) * 0.85);
      return c;
    },
  };
}

// ---------- 몸 ----------
const hairs = (K, n, len, more) => [{ n: (n * (K.fluff?.[1] ?? 1)) | 0, len: len * (K.fluff?.[0] ?? 1), flow: -1, tint: K.tint ?? 0.26, w: 0.68, lift: 0.26, mess: 0.4, ...more }];
/** 목덜미에서 허리까지 곤두선 갈기. 성나면 더 선다 */
function crest(body, K, m, from, to, w = 2) {
  if (!K.mane) return;
  body.tube(from, to, w * 0.7, w, K.maneC, { k: 5, uv: [0, 1], fur: [{ n: 260 + K.mane * 16, len: K.mane * (1 + m.jaw * 0.3) * (1 - 0.65 * Math.min(1, m.roll)), flow: -0.75, lift: 1.05, arc: [0, 0.75], tint: 0.45, w: 0.95, mess: 0.35, fall: 0, droop: 0.06, over: 2, color: K.maneC }] });
}
function limbs(body, K, F, S, m, at) {
  const { shoulder, haunch, up = 1, hoof } = K, th = K.thick ?? 1;
  [0, 1, 2, 3].forEach((n) => {
    const s = n % 2 ? 1 : -1, ft = m.feet[n], front = n < 2, toe = m.toe[n], hh = (hoof ? 4.4 : 4.6) * up;
    if (front) {
      const top = at(shoulder[0], s * shoulder[1], shoulder[2]), rest = hypot(S.h + shoulder[2] - hh, 3) * 1.045, r = K.fore ?? 0.5;
      const wr = [ft[0] - (hoof ? 0.4 : 1) + toe * 2.4, ft[1], ft[2] + hh - toe], [el, an] = joint(top, wr, rest * r, rest * (1 - r), [-1, s * 0.1, 0]);
      body.tube(top, el, 6 * th, 3.9 * th, F.leg(0, 0.45, n), { k: 7, wide: 0.78, fur: hairs(K, 130, 2.8) });
      // 발굽이 있는 짐승은 앞무릎이 도드라지고 정강이가 가늘다
      if (hoof) { const kn = mid(el, an, 0.5); body.tube(el, kn, 3.5 * th, 2.5 * th, F.leg(0.4, 0.62, n), { k: 3.4, fur: hairs(K, 60, 2, { flow: 1 }) }).blob(kn, [2.5 * th, 2.4 * th, 2.7 * th], F.leg(0.62, 0.66, n), { k: 2 }).tube(kn, an, 2.1 * th, 1.8 * th, F.leg(0.62, 0.95, n), { k: 2, fur: hairs(K, 40, 1.6, { flow: 1 }) }); }
      else body.tube(el, an, 3.8 * th, 2.7 * th, F.leg(0.4, 0.95, n), { k: 4, fur: hairs(K, 100, 2.1, { flow: 1 }) });
      foot(an, ft, toe, n);
    } else {
      const hip = at(haunch[0], s * haunch[1], haunch[2]), hu = (K.hock ?? 8.4) * up, hk = [ft[0] - 4.2 * up + toe * 2.6, ft[1], ft[2] + hu - toe * 2];
      const rest = hypot(S.h + haunch[2] - hu, 4) * 1.09, [kn, an] = joint(hip, hk, rest * 0.52, rest * 0.48, [1, s * 0.18, 0.1]);
      body.tube(hip, kn, 7.6 * th, 4.5 * th, F.leg(0, 0.4, n), { k: 8, wide: 0.78, fur: hairs(K, 190, 3) }).tube(kn, an, 4.1 * th, 2.4 * th, F.leg(0.35, 0.7, n), { k: 4.4, fur: hairs(K, 80, 2.4, { flow: 1 }) });
      const b = [ft[0] - 0.6, ft[1], ft[2] + (hoof ? 4 * up : 2.6)];
      body.tube(an, b, (hoof ? 2.1 : 2.4) * th, (hoof ? 1.8 : 2.2) * th, F.leg(0.7, 0.95, n), { k: 2.6, fur: hairs(K, 44, 1.9, { flow: 1 }) });
      foot(b, ft, toe, n);
    }
  });
  function foot(an, ft, toe, n) {
    if (hoof) {
      const horn = hex(K.hoofC ?? '#1c1614'), z = ft[2];
      body.tube(an, [ft[0] + 1, ft[1], z + 2.6], 1.9 * th, 2.1 * th, F.leg(0.95, 1, n), { k: 1.8, fur: K.feather ? hairs(K, 50, 3, { flow: [0, 0, -1] }) : undefined });
      if (K.solid) body.tube([ft[0] + 1.1, ft[1], z + 2.7], [ft[0] + 2, ft[1], z + 0.7], 2 * th, 2.6 * th, [...horn, 0.25], { group: `hoof${n}`, k: 0.6 });
      else for (const q of [-0.95, 0.95]) body.tube([ft[0] + 1.1, ft[1] + q * th, z + 2.6], [ft[0] + 2.5, ft[1] + q * th, z + 0.8], 1.5 * th, 1.15 * th, [...horn, 0.25], { group: `hoof${n}`, k: 0.7 });
      return;
    }
    const pz = K.paw ?? 1, c = [ft[0] + 1.8, ft[1], max(2 * pz, ft[2] + 2 * pz)], col = K.pawC ? hex(K.pawC) : F.leg(0.9, 1, n);
    body.tube(an, c, 2.45 * pz, 2.6 * pz, col, { k: 3, wide: 1.1, fur: hairs(K, 34, 1.5, { flow: 1 }) });
    for (const q of [-1.45, 0, 1.45]) {
      const t = [c[0] + (2 - abs(q) * 0.25) * pz, c[1] + q * pz, c[2] - 0.5 * pz];
      body.blob(t, [1.65 * pz, 1.05 * pz, 1.35 * pz], col, { k: 0.8, group: `toe${n}` });
      if (K.claw) body.tube(add(t, [1.1 * pz, 0, 0]), add(t, [1.1 * pz + K.claw, 0, -0.9 * pz]), 0.42 * pz, 0.1, [...hex(K.clawC ?? '#2a211c'), 0.35], { k: 0.3, group: `claw${n}` });
    }
  }
}
/** 이어진 마디로 굽은 관을 그린다. r은 마디마다의 굵기 */
const chain = (body, pts, r, mat, o = {}) => { const n = pts.length - 1; for (let i = 0; i < n; i++) body.tube(pts[i], pts[i + 1], r[i], r[i + 1], mat, { k: 2.4, ...o, uv: [i / n, (i + 1) / n] }); };
const TAILS = {
  // 늑대와 여우의 북슬한 꼬리. 여럿이면 부채처럼 펼친다
  bushy(body, K, F, m, at, o) {
    const N = K.tails ?? 1, L = K.tail ?? 1, tip = hex(K.tip ?? K.dark);
    for (let q = 0; q < N; q++) {
      const v = N > 1 ? q / (N - 1) - 0.5 : 0, w = m.tail * 1.6 + (N > 1 ? sin(q * 2.1 + m.tail) : 0), up = N > 1 ? 24 - abs(v) * 34 : 0, r = v * 46, g = N > 1 ? 1.12 : 1;
      const p = [o, add(o, [-6 * L, r * 0.2 + w * 0.4, 0.5 + up * 0.3 + m.jaw * 2]), add(o, [-13 * L, r * 0.6 + w, -3 + up * 0.75 + m.jaw * 3]), add(o, [-19 * L * (1 - abs(v) * 0.3), r * 0.9 + w * 1.7, -6.5 + up * 1.1 + m.jaw * 3]), add(o, [-23 * L * (1 - abs(v) * 0.3), r + w * 2.2, -8 + up * 1.3 + m.jaw * 3])];
      const mat = (s) => mixc(mixc(F.back, F.side, ss(0.1, 0.6, abs(s.ang) / PI)), tip, ss(K.tipAt ?? 0.72, (K.tipAt ?? 0.72) + 0.16, s.u + (noise(s.ang * 3, s.u * 6) - 0.5) * 0.16));
      chain(body, p, [2.3 * g, 3.6 * g, 4.7 * g, 3.8 * g, 1.2], mat, { group: N > 1 ? `tail${q}` : 'tail', k: 4, fur: hairs(K, N > 1 ? 60 : 110, 5, { flow: 1, lift: 0.42, w: 0.8 }) });
    }
  },
  // 고양잇과의 길고 굽은 꼬리
  long(body, K, F, m, at, o) {
    const L = K.tail ?? 1, w = m.tail, p = [o, add(o, [-7 * L, w, -3]), add(o, [-13 * L, w * 2.4, -8 + abs(w)]), add(o, [-19 * L, w * 3.4, -9 + abs(w) * 2]), add(o, [-23 * L, w * 4, -4 + abs(w) * 3])], t = K.tailR ?? 1;
    const ring = (s) => { const q = abs(frac(s.u * 8) - 0.5) * 2; return mixc(mixc(F.back, F.belly, ss(0.55, 0.9, abs(s.ang) / PI) * 0.7), F.ink ?? F.dark, F.ink ? (s.u > 0.88 ? 1 : ss(0.5, 0.36, q)) : ss(0.7, 1, s.u) * 0.6); };
    chain(body, p, [2.7 * t, 2.5 * t, 2.3 * t, 2.1 * t, 1.7 * t], ring, { group: 'tail', k: 3, fur: hairs(K, 80, 2.4, { flow: 1, lift: 0.4 }) });
  },
  stub(body, K, F, m, at, o) { body.blob(add(o, [-1.4, m.tail * 0.6, 1]), [3, 2.4, 2.6], K.tip ? hex(K.tip) : F.back, { k: 2, fur: hairs(K, 90, 3.4, { flow: [-1, 0, 0.3], lift: 0.8 }) }); },
  bare(body, K, F, m, at, o) {
    const c = hex(K.tailC), w = m.tail * 2, p = [o, add(o, [-4.6, w * 0.4 + 1.4, -4]), add(o, [-8.4, w * 1.2 + 5, -6.6]), add(o, [-9.6, w * 0.8 + 11, -6.4]), add(o, [-7, w * 1.2 + 17, -5])];
    chain(body, p, [1.9, 1.5, 1.2, 0.85, 0.4], (s) => mixc(c, c.map((v) => v * 0.72), ss(0.3, 0.8, abs(frac(s.u * 34) - 0.5) * 2) * 0.8), { group: 'tail', k: 2 });
  },
  curl(body, K, F, m, at, o) { const p = [...Array(9)].map((_, i) => add(o, [-1 - i * 0.55, sin(i * 0.95 + m.tail * 0.3) * 1.9, 1 + cos(i * 0.95) * 1.9])); chain(body, p, p.map((_, i) => 1.15 - i * 0.09), F.side, { group: 'tail', k: 0.6 }); },
  // 소의 가는 꼬리와 끝의 털 뭉치
  tuft(body, K, F, m, at, o) {
    const w = m.tail * 2.4, L = K.tail ?? 1, p = [o, add(o, [-3.4, w * 0.3, -4 * L]), add(o, [-4.4, w * 0.8, -10 * L]), add(o, [-4.8, w * 1.3, -16 * L])];
    chain(body, p, [1.7, 1.25, 1, 0.9], F.side, { group: 'tail', k: 2 });
    body.blob(add(p[3], [0, 0, -2]), [1.6, 1.6, 3], hex(K.tuft), { group: 'tail', k: 2, fur: [{ n: 130, len: 5, flow: [0, 0, -1], lift: 0.2, tint: 0.4, w: 0.8 }] });
  },
  // 말총
  flow(body, K, F, m, at, o) {
    const c = K.maneC, w = m.tail * 2.2;
    body.tube(o, add(o, [-4, w * 0.3, -1]), 2.2, 2.4, c, { group: 'tail', k: 2 }).tube(add(o, [-4, w * 0.3, -1]), add(o, [-7, w, -13]), 2.5, 2.8, c, { group: 'tail', k: 3 }).tube(add(o, [-7, w, -13]), add(o, [-7.4, w * 1.5, -24]), 2.8, 0.8, c, { group: 'tail', k: 3 });
    for (let i = 0; i < 46; i++) { const a = noise(i, 1) - 0.5, b = noise(i, 7) - 0.5; body.hair([add(o, [-1, a * 2, 1]), add(o, [-5 + b * 2, w * 0.4 + a * 5, -4]), add(o, [-7.5 + b * 3, w + a * 6, -15]), add(o, [-7.6 + b * 4, w * 1.6 + a * 6, -26 - b * 6])], 0.9, mixc(c, K.maneL ?? c.map((v) => v * 1.9), noise(i, 3)), { slack: 3 }); }
  },
};

// ---------- 뿔 ----------
const ivory = (a, b, n = 0) => (s) => [...mixc(mixc(hex(a), hex(b), ss(0.55, 1, s.u)), [0.1, 0.07, 0.05], n ? ss(0.55, 0.95, abs(frac(s.u * n) - 0.5) * 2) * 0.55 : 0), 0.32];
const HORNS = {
  goat(body, K, H, s) { const z = K.hornS ?? 1, p = [[-0.6, 2.2, 5], [-1.6, 3 * z ** 0.5, 5 + 6 * z], [-4.6 * z, 4 * z ** 0.7, 5 + 11.5 * z], [-9.6 * z, 5.2 * z ** 0.7, 5 + 14.5 * z], [-15 * z, 6.4 * z ** 0.7, 5 + 14.5 * z]].map((q) => H(q[0], s * q[1], q[2])), r = K.hornR ?? 1; chain(body, p, [2, 1.75, 1.4, 1, 0.3].map((v) => v * r), ivory(K.hornC, K.hornT ?? K.hornC, 13), { group: `horn${s}`, k: 1, disp: (t) => 0.16 * r * sin(t * 26) }); },
  ram(body, K, H, s) { const p = [...Array(12)].map((_, i) => { const a = 1.9 - i * 0.52, R = 6.6 - i * 0.28; return H(-2.6 + cos(a + PI) * -R * 0.95 - 2, s * (4.4 + i * 0.42), 0.5 + sin(a) * R); }); chain(body, p, p.map((_, i) => 2.7 - i * 0.2), ivory(K.hornC, K.hornT ?? K.hornC, 22), { group: `horn${s}`, k: 1, disp: (t) => 0.2 * sin(t * 13) }); },
  bull(body, K, H, s) { const z = K.hornS ?? 1, p = [[-0.6, 3.8, 4.8], [-0.4, 3.8 + 4 * z, 5.2], [1.4, 3.8 + 7.2 * z, 5 + 2.6 * z], [3.6, 3.8 + 7.6 * z, 5 + 8 * z]].map((q) => H(q[0], s * q[1], q[2])); chain(body, p, [2.3, 2, 1.4, 0.25].map((v) => v * (0.7 + z * 0.35)), ivory(K.hornC, K.hornT), { group: `horn${s}`, k: 1.4 }); },
};

// ---------- 머리 ----------
/** 두 눈의 빛. 얼굴이 뒤를 보면 그리지 않는다 */
function gaze(body, H, m, K, p) { if (!K.glow || m.wince) return; for (const s of [-1, 1]) { const n = [H(1, s * 0.8, 0)[0] - H(0, 0, 0)[0], s * 0.8, 0]; if (body.dirv(n)[2] > 0.12) body.light(H(p[0] + 0.6, s * p[1], p[2]), (g, x, y) => glow(g, x, y, K.glowR ?? 3.4, K.glow)); } }
function fangs(body, H, m, f0, w, u, len, drop, count = 1) {
  const c = [...hex('#fbf4e0'), 0.4];
  for (const s of [-1, 1]) {
    body.tube(H(f0, s * w, u), H(f0 + 0.1, s * w * 0.95, u - len), 0.5, 0.12, c, { group: 'fang', k: 0.2 }).tube(H(f0 - 1.2, s * w * 0.92, u - drop - 0.6), H(f0 - 1, s * w * 0.92, u - drop + len * 0.6), 0.44, 0.12, c, { group: 'fang', k: 0.2 });
    for (let i = 1; i <= count; i++) body.tube(H(f0 - 1 - i * 1.7, s * (w + i * 0.22), u - 0.2), H(f0 - 1 - i * 1.7, s * (w + i * 0.22), u - len * 0.55), 0.4, 0.12, c, { group: 'fang', k: 0.2 });
  }
}
function erectEar(body, K, F, H, m, s, o) {
  // 앞이 트인 잎 모양의 귀. 달리거나 성나면 뒤로 눕는다
  const l = o.len, b = m.ear, e0 = H(o.at[0], s * o.at[1], o.at[2]), e1 = H(o.at[0] - 0.6 - b * l * 0.28, s * (o.at[1] + 0.9), o.at[2] + l * (0.5 - b * 0.08)), e2 = H(o.at[0] - 1.2 - b * l * 0.62, s * (o.at[1] + 1.5), o.at[2] + l * (1 - b * 0.3)), inn = hex(o.inner ?? '#5a3a34'), tip = hex(o.tip ?? K.dark);
  const mat = (x) => mixc(mixc(F.back, inn, ss(0.42, 0.28, abs(x.ang) / PI)), tip, ss(0.72, 1, x.u) * 0.7), r = o.w ?? 2.6, op = { group: `ear${s}`, k: 2, wide: 0.42, ref: [1, s * 0.55, 0.1] };
  body.tube(e0, e1, r, r * 0.86, mat, { ...op, uv: [0, 0.5], fur: hairs(K, 34, 1.8, { flow: 1, arc: [PI, 1.8] }) }).tube(e1, e2, r * 0.86, 0.3, mat, { ...op, uv: [0.5, 1], fur: hairs(K, 34, 1.8, { flow: 1, arc: [PI, 1.8] }) });
  if (o.lynx) body.tube(e2, add(e2, [-0.8, s * 0.4, 3.2]), 0.35, 0.15, tip, { group: `ear${s}`, k: 0.6, fur: [{ n: 26, len: 3, flow: 1, lift: 0.2, tint: 0.3, w: 0.7 }] });
}
function roundEar(body, K, F, H, m, s, o, ax) {
  const ex = [ax[0] * 0.9, s * 0.35, 0.2], c = H(o.at[0] - m.ear * 1.6, s * o.at[1], o.at[2] - m.ear * 1.4), r = o.w, inn = o.inner ?? 'rgba(238,206,176,.85)';
  body.blob(c, [r * 0.52, r * 0.96, r * 1.08], (x) => mixc(hex(o.tip ?? K.dark), F.side, ss(0.5, 0.75, x.t) * 0.6), { group: `ear${s}`, k: 1, axis: ex, fur: hairs(K, 44, 1.6, { flow: [-0.2, 0, 1] }) });
  body.mark([add(c, ex.map((v) => v * r * 0.5))], (g, [q], nz) => { if (nz < 0.4) return; g.fillStyle = inn; g.fill(ellipse(q[0], q[1], r * 0.56 * nz, r * 0.6)); g.fillStyle = 'rgba(70,34,28,.5)'; g.fill(ellipse(q[0], q[1] + r * 0.12, r * 0.33 * nz, r * 0.36)); }, { normal: ex, slack: 2.4 });
}
const HEADS = {
  canine(body, K, F, H, m, a, ax) {
    const sn = K.snout ?? 1, L = 6 + 7.4 * sn, muz = F.side, light = K.cheek ? hex(K.cheek) : F.belly;
    const skull = (s) => mixc(F.plain({ ...s, ang: s.ang * 0.92 }), F.dark, ss(0.2, 0, abs(s.ang) / PI) * 0.25 * ss(0.2, 0.8, s.u));
    body.blob(H(0, 0, 0), [6.9, 5.7, 5.7], skull, { axis: ax, k: 4, fur: hairs(K, 190, 2.4) });
    body.tube(H(3, 0, -0.4), H(L, 0, -2.4), 3.9, 2, (s) => mixc(mixc(mixc(muz, F.back, 0.35), light, ss(0.5, 0.72, abs(s.ang) / PI)), F.dark, ss(0.75, 1, s.u) * 0.35), { k: 4.4, wide: 0.92, fur: hairs(K, 90, 1.5) });
    for (const s of [-1, 1]) {
      // 볼을 덮은 긴 털이 얼굴을 넓혀 준다
      body.blob(H(-1.4, s * 4.3, -2.6), [4.2, 2.6, 4], mixc(F.side, light, 0.55), { k: 3.4, fur: hairs(K, 120, 4.4 * (K.ruff ?? 1), { flow: [-0.75, s * 0.5, -0.5], lift: 0.42 }) });
      erectEar(body, K, F, H, m, s, { at: [-1.8, 3.1, 4], len: 9 * (K.ear ?? 1), w: 2.7 * (K.earW ?? 1), inner: K.inner, tip: K.earT });
      if (K.brow) body.mark([H(4.6, s * 2.3, 3.3)], (g, [q], nz) => { g.fillStyle = K.brow; g.fill(ellipse(q[0], q[1], 1.4 * nz, 0.8)); }, { normal: [ax[0], s * 0.5, 0.35], slack: 2.6 });
      eye(body, H, [4.3, s * 3.2, 1.35], 1.1, { iris: K.eye, rim: '#120a08', pupil: 0.45, shut: m.wince, look: [0.85], brow: true });
      line(body, [H(L - 0.4, s * 1.5, -3.1), H(L * 0.62, s * 2.6, -3.3), H(3.6, s * 3.4, -2.5)], 'rgba(24,12,10,.8)', 0.55, [0.55, s, -0.2]);
    }
    const d = m.jaw * 3.4;
    body.tube(H(2.4, 0, -3.4), H(L - 1.6, 0, -4 - d), 2.7, 1.35, light, { group: 'jaw', k: 2, fur: hairs(K, 44, 1.4) });
    if (m.jaw > 0.25) { body.tube(H(4, 0, -3 - d * 0.25), H(L - 2.4, 0, -3.4 - d * 0.6), 1.7, 1.15, hex('#6a1a1e'), { group: 'mouth', k: 1 }); fangs(body, H, m, L - 1.6, 1.25, -3.3, 2.3, d, 2); }
    body.blob(H(L + 1.2, 0, -1.7), [1.25, 1.5, 1.25], [...hex(K.nose ?? '#120c0c'), 0.4], { axis: ax, group: 'nose', k: 0.8 });
    gaze(body, H, m, K, [4.3, 3.2, 1.35]);
  },
  feline(body, K, F, H, m, a, ax) {
    const white = F.belly, side = F.side;
    const brow = (s) => { const x = abs(s.ang) / PI, c = mixc(F.plain({ ...s, ang: s.ang * 0.9 }), white, ss(0.86, 1, s.u) * 0.3); if (!F.ink) return c; if (K.mark !== 'stripe') return mixc(c, F.ink, ss(0.72, 0.84, noise(s.u * 16, s.ang * 5)) * (1 - ss(0.3, 0.5, x)) * 0.8); const f = abs(frac(s.u * 7.5 + x * 1.6) - 0.5) * 2; return mixc(c, F.ink, ss(0.42, 0.24, f) * (1 - ss(0.25, 0.4, x)) * (1 - ss(0.86, 0.95, s.u)) * 0.9); };
    body.blob(H(0, 0, 0), [7.4, 7, 6.8], brow, { axis: ax, k: 4, fur: hairs(K, 200, 2.2) });
    body.tube(H(4.6, 0, 0.6), H(8, 0, -0.4), 3, 2.3, mixc(side, F.back, 0.3), { k: 3.4, fur: hairs(K, 40, 1.2) });
    for (const s of [-1, 1]) {
      body.blob(H(7.6, s * 1.5, -2.3), [2.7, 2.3, 2.1], mixc(white, side, K.muzzle ?? 0), { axis: ax, k: 2.4, fur: hairs(K, 36, 1.4) });
      const ruff = (x) => mixc(mixc(side, white, K.ruffW ?? 0.72), F.ink ?? F.back, K.mark === 'stripe' ? ss(0.45, 0.25, abs(frac(x.u * 3.2 + abs(x.ang) * 0.35) - 0.5) * 2) * 0.75 : 0.06);
      body.blob(H(-0.6, s * 5.2, -2.2), [4.2, 2.8, 4.8], ruff, { k: 3.4, fur: hairs(K, 150, 4 * (K.ruff ?? 1), { flow: [-0.6, s * 0.7, -0.6], lift: 0.5, w: 0.75 }) });
      if (K.ear) erectEar(body, K, F, H, m, s, { at: [-2, 4.2, 4.4], len: 8.4 * K.ear, w: 2.9, inner: '#c99a84', tip: K.earT, lynx: K.lynx });
      else roundEar(body, K, F, H, m, s, { at: [-2.8, 5, 5.8], w: 2.7, inner: K.earIn, tip: K.ink }, ax);
      body.mark([H(6, s * 3.6, 3.1)], (g, [q], nz) => { g.fillStyle = K.browC ?? 'rgba(250,240,220,.8)'; g.fill(ellipse(q[0], q[1], 1.9 * nz, 1.1)); }, { normal: [1, s * 0.5, 0.3], slack: 2.6 });
      eye(body, H, [6.5, s * 3.1, 1.5], 1.3, { iris: K.eye, rim: '#140a08', pupil: 0.42, shut: m.wince, look: [0.9] });
      line(body, [H(6.6, s * 2.4, 0.4), H(7.6, s * 2.2, -1.2)], 'rgba(20,10,8,.7)', 0.6, [1, s * 0.4, 0]);
      for (const u of [-0.5, 0.5]) line(body, [H(9.4, s * 2.6, -2.2), H(9.4, s * 6, -2 + u), H(8, s * 8.6, -3 + u * 2.4)], 'rgba(255,252,244,.7)', 0.32, [0.8, s * 0.5, 0], 30, true);
      line(body, [H(9.8, 0, -2.2), H(9.6, s * 1.4, -3.4), H(8.2, s * 3, -3.4)], 'rgba(40,18,14,.85)', 0.55, [1, s * 0.3, 0]);
      if (K.sabre) body.tube(H(8.8, s * 1.9, -2.8), H(9, s * 1.9, -3.2 - K.sabre), 0.75, 0.15, [...hex('#fbf4e0'), 0.45], { group: 'fang', k: 0.2 });
    }
    body.blob(H(4.4, 0, -4.4 - m.jaw * 2.2), [4.4, 2.9, 2], mixc(white, side, (K.muzzle ?? 0) * 1.2), { axis: [cos(a - m.jaw * 0.5), 0, sin(a - m.jaw * 0.5)], group: 'jaw', k: 2, fur: hairs(K, 50, 1.6) });
    if (m.jaw > 0.3) { body.blob(H(6.4, 0, -3.5 - m.jaw * 0.7), [2.6, 2, 1.1 + m.jaw * 0.5], hex('#6a1a1e'), { axis: ax, group: 'mouth', k: 1 }); fangs(body, H, m, 9, 1.5, -3.2, 2.4, m.jaw * 2 + 0.6, 0); }
    body.mark([H(10.3, 0, -0.7)], (g, [q], nz) => { g.fillStyle = K.nose; g.fill(ellipse(q[0], q[1], 1.6 * max(0.5, nz), 1)); g.fillStyle = 'rgba(30,10,10,.6)'; g.fill(ellipse(q[0], q[1] + 0.5, 1 * max(0.5, nz), 0.35)); }, { normal: [1, 0, 0.2], slack: 2.5 });
    if (K.king) for (const u of [0, 1.5, 3]) line(body, [H(7.2 - u * 0.75, -1.5, 3.6 + u * 0.85), H(7.5 - u * 0.75, 0, 3.7 + u * 0.85), H(7.2 - u * 0.75, 1.5, 3.6 + u * 0.85)], K.king, 0.8, [1, 0, 0.5], 3);
    if (K.king) line(body, [H(7.5, 0, 3.5), H(5.2, 0, 6.6)], K.king, 0.8, [1, 0, 0.5], 3);
    gaze(body, H, m, K, [6.5, 3.1, 1.5]);
  },
  bear(body, K, F, H, m, a, ax) {
    body.blob(H(0, 0, 0), [7.6, 7.4, 7], (s) => F.plain({ ...s, ang: s.ang * 0.7 }), { axis: ax, k: 5, fur: hairs(K, 260, 3.2) });
    const muz = hex(K.muz);
    body.tube(H(4.2, 0, -1.4), H(11.4, 0, -2.8), 4.4, 2.9, (s) => mixc(mixc(F.side, muz, ss(0.25, 0.7, s.u)), muz, ss(0.6, 0.8, abs(s.ang) / PI)), { k: 4, fur: hairs(K, 90, 1.6) });
    for (const s of [-1, 1]) {
      body.blob(H(-1.4, s * 5, -2.6), [4.6, 3.2, 4.8], F.side, { k: 4, fur: hairs(K, 130, 4.2, { flow: [-0.6, s * 0.5, -0.7], lift: 0.4 }) });
      roundEar(body, K, F, H, m, s, { at: [-3, 5.6, 6], w: 3, inner: 'rgba(120,84,64,.8)' }, ax);
      eye(body, H, [5.6, s * 3.5, 1.7], 1, { iris: K.eye, rim: '#0c0706', pupil: 0.55, shut: m.wince, brow: true });
      line(body, [H(11.4, s * 1.6, -3.6), H(8, s * 3, -4), H(5, s * 3.8, -3.2)], 'rgba(20,10,8,.8)', 0.6, [0.6, s, -0.2]);
    }
    const d = m.jaw * 3.4;
    body.tube(H(3.4, 0, -4.4), H(9.8, 0, -4.8 - d), 3.4, 2, mixc(F.side, muz, 0.5), { group: 'jaw', k: 2, fur: hairs(K, 50, 1.8) });
    if (m.jaw > 0.25) { body.tube(H(5, 0, -4 - d * 0.25), H(9.4, 0, -4.4 - d * 0.55), 2.1, 1.6, hex('#6a1a1e'), { group: 'mouth', k: 1 }); fangs(body, H, m, 10.4, 1.7, -4, 2.6, d, 1); }
    body.blob(H(12.6, 0, -1.7), [1.6, 2, 1.5], [...hex('#120c0a'), 0.4], { axis: ax, group: 'nose', k: 0.8 });
    gaze(body, H, m, K, [5.6, 3.5, 1.7]);
  },
  // 소: 넓은 이마와 뭉툭한 콧잔등
  cow(body, K, F, H, m, a, ax) {
    const muz = hex(K.muz);
    body.blob(H(0, 0, 0.4), [6.4, 6, 6.4], (s) => F.plain({ ...s, ang: s.ang * 0.75 }), { axis: ax, k: 4, fur: hairs(K, 170, 2.2) });
    body.tube(H(2.4, 0, -0.6), H(11, 0, -3.4), 5, 3.8, (s) => mixc(mixc(F.side, F.back, 0.2), muz, ss(0.62, 0.82, s.u)), { k: 4, fur: hairs(K, 110, 1.4, { span: [0, 0.7] }) });
    body.blob(H(11.6, 0, -3.8), [2.6, 3.9, 3], [...muz, 0.3], { axis: ax, k: 2.4 });
    body.tube(H(3, 0, -4.4), H(9.8, 0, -6.2 - m.jaw * 2), 3, 2.2, mixc(F.side, muz, 0.3), { group: 'jaw', k: 2.4, fur: hairs(K, 50, 1.6) });
    // 이마의 곱슬한 털
    body.blob(H(1.2, 0, 5.4), [2.8, 3.6, 2], F.back, { k: 2.4, fur: hairs(K, 150, 3 + (K.mane ?? 0) * 0.12, { flow: [0.6, 0, -0.2], lift: 0.7, tint: 0.4 }) });
    for (const s of [-1, 1]) {
      const e = [H(-2, s * 4.8, 2.6), H(-3 - m.ear * 2, s * 8.4, 2 - m.ear), H(-3.6 - m.ear * 3, s * 11.4, 0.4 - m.ear)];
      const mat = (x) => mixc(F.side, hex('#b5857a'), ss(0.42, 0.25, abs(x.ang) / PI) * 0.7), op = { group: `ear${s}`, k: 2, wide: 0.5, ref: [1, 0, 0.1] };
      body.tube(e[0], e[1], 1.5, 2.3, mat, { ...op, fur: hairs(K, 40, 2.4, { flow: 1 }) }).tube(e[1], e[2], 2.3, 0.6, mat, { ...op, fur: hairs(K, 40, 2.4, { flow: 1 }) });
      eye(body, H, [3.6, s * 5, 1.6], 1.35, { iris: K.eye, rim: '#120a08', pupil: 0.6, shut: m.wince, brow: true });
      body.mark([H(13.6, s * 1.9, -3.2)], (g, [q], nz) => { g.fillStyle = '#1c0e0c'; g.fill(ellipse(q[0], q[1], 1.05 * max(0.45, nz), 0.8)); }, { normal: [ax[0], s * 0.5, 0], slack: 2.4 });
      line(body, [H(13.4, 0, -5.4), H(11.6, s * 3, -5.8), H(8.4, s * 3.9, -5.2)], 'rgba(30,14,12,.7)', 0.55, [0.7, s * 0.7, -0.2]);
      if (K.horn) HORNS[K.horn](body, K, H, s);
    }
    if (K.ring) for (let i = 0; i < 8; i++) { const p = (q) => { const t = (q / 8) * PI * 2; return H(14.4 + abs(sin(t / 2)) * 0.6, sin(t) * 1.7, -5.6 + cos(t) * 1.7); }; body.tube(p(i), p(i + 1), 0.45, 0.45, [...hex(K.ring), 0.6], { group: 'ring', k: 0.3 }); }
    gaze(body, H, m, K, [3.6, 5, 1.6]);
  },
  // 염소와 산양: 좁고 긴 얼굴, 옆으로 누운 귀
  goat(body, K, F, H, m, a, ax) {
    const muz = K.muz ? hex(K.muz) : F.side;
    body.blob(H(0, 0, 0.4), [5.4, 4.5, 5.2], (s) => F.plain({ ...s, ang: s.ang * 0.7 }), { axis: ax, k: 4, fur: hairs(K, 140, 2) });
    body.tube(H(2, 0, -0.6), H(10.6, 0, -3.6), 4, 2.2, (s) => mixc(F.plain({ ...s, ang: s.ang * 0.7 }), muz, ss(0.6, 0.95, s.u) * 0.8), { k: 4, fur: hairs(K, 90, 1.4) });
    body.tube(H(2.6, 0, -3.6), H(9.4, 0, -5 - m.jaw * 2.2), 2.5, 1.5, F.side, { group: 'jaw', k: 2.4, fur: hairs(K, 40, 1.5) });
    if (K.beard) body.tube(H(7.4, 0, -5.8 - m.jaw * 2), H(5.6, 0, -8.6 - m.jaw * 2), 1.4, 0.8, hex(K.beard), { group: 'beard', k: 1, fur: [{ n: 120, len: 7 * (K.beardL ?? 1), flow: [-0.25, 0, -1], lift: 0.12, tint: 0.3, w: 0.8, mess: 0.3 }] });
    for (const s of [-1, 1]) {
      const e = [H(-1.8, s * 3.6, 2.4), H(-3 - m.ear * 1.6, s * 7, 2.2 - m.ear), H(-3.8 - m.ear * 2.6, s * 10, 0.4 - m.ear)], mat = (x) => mixc(F.side, hex('#b98a7c'), ss(0.42, 0.25, abs(x.ang) / PI) * 0.7), op = { group: `ear${s}`, k: 2, wide: 0.45, ref: [1, 0, 0.1] };
      body.tube(e[0], e[1], 1.1, 1.8, mat, { ...op, fur: hairs(K, 26, 1.6, { flow: 1 }) }).tube(e[1], e[2], 1.8, 0.4, mat, { ...op, fur: hairs(K, 26, 1.6, { flow: 1 }) });
      eye(body, H, [2.8, s * 4, 1.3], 1.25, { iris: K.eye, rim: '#140c0a', pupil: 0.7, shut: m.wince, brow: !!K.glow });
      body.mark([H(12.1, s * 1.1, -3.2)], (g, [q], nz) => { g.fillStyle = 'rgba(50,24,20,.9)'; g.fill(ellipse(q[0], q[1], 0.75 * max(0.45, nz), 0.5)); }, { normal: [ax[0], s * 0.5, 0], slack: 2.2 });
      line(body, [H(12, 0, -4.6), H(10, s * 1.8, -4.8), H(7, s * 2.6, -4.2)], 'rgba(60,34,28,.65)', 0.5, [0.7, s * 0.7, -0.2]);
      if (K.horn) HORNS[K.horn](body, K, H, s);
    }
    gaze(body, H, m, K, [2.8, 4, 1.3]);
  },
  horse(body, K, F, H, m, a, ax) {
    body.blob(H(0, 0, 0), [5.8, 4.1, 5.6], (s) => F.plain({ ...s, ang: s.ang * 0.7 }), { axis: ax, k: 4, fur: hairs(K, 110, 1.3) });
    body.tube(H(1.6, 0, -0.6), H(13, 0, -2.4), 4.3, 2.4, (s) => mixc(F.plain({ ...s, ang: s.ang * 0.7 }), F.dark, ss(0.6, 1, s.u) * 0.7), { k: 4, wide: 0.86, fur: hairs(K, 90, 1) });
    body.blob(H(-0.6, 0, -2.8), [4, 3.4, 3.8], F.side, { k: 3, fur: hairs(K, 50, 1.2) });
    body.blob(H(14, 0, -2.8), [2.1, 2.5, 2.3], mixc(F.dark, F.side, 0.25), { axis: ax, k: 2 });
    body.tube(H(4, 0, -3.8), H(12.4, 0, -4.6 - m.jaw * 2), 2.2, 1.5, mixc(F.side, F.dark, 0.4), { group: 'jaw', k: 2 });
    line(body, [H(4.6, 0, 3.4), H(9, 0, 1.6), H(12.4, 0, 0.6)], 'rgba(240,228,208,.85)', 1.3, [ax[0], 0, 0.8], 2.6);
    for (const s of [-1, 1]) {
      erectEar(body, K, F, H, m, s, { at: [-2.8, 1.9, 4.6], len: 6, w: 1.6 });
      eye(body, H, [2.8, s * 3.7, 1.3], 1.25, { iris: K.eye, rim: '#100807', pupil: 0.7, shut: m.wince });
      body.mark([H(15.2, s * 1.4, -2.2)], (g, [q], nz) => { g.fillStyle = '#0d0706'; g.fill(ellipse(q[0], q[1], 0.95 * max(0.45, nz), 0.75)); }, { normal: [ax[0], s * 0.6, 0], slack: 2.2 });
    }
  },
  pig(body, K, F, H, m, a, ax) {
    const nose = hex(K.nose);
    body.blob(H(0, 0, 0), [7, 6.6, 6.6], (s) => F.plain({ ...s, ang: s.ang * 0.7 }), { axis: ax, k: 5, fur: hairs(K, 90, 1.3) });
    body.tube(H(3.4, 0, -1.2), H(9.4, 0, -2.4), 4.6, 3.1, (s) => mixc(F.side, nose, ss(0.5, 1, s.u) * 0.5), { k: 4, fur: hairs(K, 40, 1), disp: (t) => 0.18 * sin(t * 22) });
    body.blob(H(10.4, 0, -2.5), [1.2, 3, 2.7], [...nose, 0.2], { axis: ax, group: 'snout', k: 1 });
    body.mark([H(11.6, -1.1, -2.4), H(11.6, 1.1, -2.4)], (g, q) => { g.fillStyle = '#5a2826'; for (const p of q) g.fill(ellipse(p[0], p[1], 0.62, 0.85)); }, { normal: ax, slack: 2 });
    body.tube(H(2.4, 0, -4.4), H(8, 0, -5 - m.jaw * 2.4), 3.3, 1.9, F.belly, { group: 'jaw', k: 2.4 });
    for (const s of [-1, 1]) {
      body.blob(H(1.6, s * 4.2, -2.6), [4, 2.8, 3.6], F.side, { k: 3.4 });
      // 앞으로 접힌 넓은 귀
      const e = [H(-1.6, s * 4.6, 4.8), H(-0.6 - m.ear * 3, s * 7, 8.4), H(2.6 - m.ear * 6, s * 8.2, 6.6 + m.ear)], mat = (x) => mixc(F.side, hex('#d08478'), ss(0.45, 0.25, abs(x.ang) / PI) * 0.7), op = { group: `ear${s}`, k: 2.4, wide: 0.38, ref: [1, s * 0.3, -0.4] };
      body.tube(e[0], e[1], 2, 2.9, mat, op).tube(e[1], e[2], 2.9, 0.6, mat, op);
      eye(body, H, [4.6, s * 4.4, 1.7], 1.1, { iris: '#3a1c16', rim: '#2a1210', pupil: 0.7, shut: m.wince });
      line(body, [H(9.4, s * 1.4, -4.6), H(6.6, s * 3.6, -4.6), H(4.8, s * 4.8, -3.4)], 'rgba(120,50,46,.7)', 0.55, [0.6, s, -0.2]);
    }
  },
  rat(body, K, F, H, m, a, ax) {
    body.blob(H(0, 0, 0), [6, 4.6, 4.7], (s) => F.plain({ ...s, ang: s.ang * 0.85 }), { axis: ax, k: 4, fur: hairs(K, 150, 2) });
    body.tube(H(2.6, 0, -0.6), H(11, 0, -2.6), 3.5, 1.2, (s) => mixc(mixc(F.side, F.belly, ss(0.5, 0.75, abs(s.ang) / PI)), hex(K.nose), ss(0.88, 1, s.u) * 0.5), { k: 4, fur: hairs(K, 80, 1.4) });
    body.blob(H(11.6, 0, -2.5), [0.9, 1, 0.9], [...hex(K.nose), 0.3], { group: 'nose', k: 0.6 });
    body.tube(H(3, 0, -3), H(9, 0, -3.8 - m.jaw * 2), 1.8, 0.8, F.belly, { group: 'jaw', k: 1.6 });
    for (const s of [-1, 1]) {
      roundEar(body, K, F, H, m, s, { at: [-3, 4.1, 5], w: 3.2, inner: 'rgba(216,150,140,.95)', tip: '#8a6a60' }, ax);
      eye(body, H, [4.2, s * 3.1, 1.1], 1.05, { iris: '#1a0c0a', rim: '#0c0605', pupil: 0.8, shut: m.wince });
      for (const u of [-0.8, 0, 0.8]) line(body, [H(9.8, s * 1.2, -2.2), H(9.6, s * 5, -2 + u * 1.4), H(7.6, s * 8.6, -2.8 + u * 3)], 'rgba(250,244,234,.6)', 0.3, [0.7, s * 0.6, 0], 30, true);
      if (m.jaw > 0.2) body.tube(H(10, s * 0.35, -3), H(10, s * 0.35, -5), 0.4, 0.25, [...hex('#f0dfae'), 0.4], { group: 'fang', k: 0.2 });
    }
  },
};

// ---------- 짐승 ----------
/**
 * trunk: [엉덩이, 허리, 가슴] 저마다 [앞뒤 자리, 높이, 앞뒤, 좌우, 위아래 반지름]. head: [앞, 위, 숙임, 크기]. neck: [뿌리 앞, 위, 굵기, 끝 굵기]
 */
function wild(S, K) {
  const F = furOf(K); K.maneC = hex(K.mane0 ?? K.dark);
  return (body, info) => {
    const m = motion(S, info), at = spine(m), b = m.breath * 0.3, [hip, waist, chest] = K.trunk;
    settle(body, m, S);
    const part = ([f, u, rf, rw, rh], uv, n, len, br = 0) => body.blob(at(f, 0, u), [rf, rw + br, rh + br], F.trunk, { uv, k: 9, fur: hairs(K, n, len) });
    part(hip, [0, 0.36], 340, 3.2); part(waist, [0.2, 0.74], 430, 3.3, b); part(chest, [0.62, 1], 370, 3.6, b * 0.6);
    limbs(body, K, F, S, m, at);
    crest(body, K, m, at(hip[0] + 4, 0, hip[1] + hip[4] - 0.8), at(chest[0], 0, chest[1] + chest[4] - 0.4), K.maneR ?? 2);
    TAILS[K.tailT](body, K, F, m, at, at(hip[0] - hip[2] + (K.tailIn ?? 2), 0, hip[1] + hip[4] * (K.tailU ?? 0.4)));
    const [hf, hu, tilt, size] = K.head, a = m.nod + tilt, hd = add(at(hf, 0, hu), m.head), H = headAt(hd, a, size), ax = [cos(a), 0, sin(a)], [nf, nu, n0, n1] = K.neck;
    const root = at(nf, 0, nu), top = H(-1.6, 0, -0.8);
    body.tube(root, top, n0, n1, F.trunk, { k: 8, uv: [0.86, 1.1], fur: hairs(K, 230, 3.8 * (K.scruff ?? 1)) });
    if (K.mane) crest(body, K, m, add(root, [0, 0, n0 * 0.82]), H(-2.6, 0, 4.4), K.maneR ?? 2);
    if (K.dewlap) body.tube(add(root, [2, 0, -n0 * 0.9]), H(1, 0, -5), 2.6, 1.8, F.side, { k: 5, wide: 0.55 });
    if (K.maneFlow) for (let i = 0; i < 70; i++) { const t = i / 69, p = mid(add(root, [-1, 0, n0 * 0.92]), H(0.6, 0, 5), t), j = noise(i, 2) - 0.5, side = i % 3 ? 1 : -1; body.hair([p, add(p, [-1.6, side * 3, 0.4]), add(p, [-3 - m.stretch * 0.2, side * (4.6 + j), -4.5]), add(p, [-4.5 - m.stretch * 0.5 + j * 2, side * (4.6 + j * 2), -9.5 - j * 4])], 1.15, mixc(K.maneC, K.maneC.map((v) => v * 2 + 0.05), noise(i, 9)), { slack: 4 }); }
    HEADS[K.kind](body, K, F, H, m, a, ax);
    K.extra?.(body, { m, at, H, F, info });
  };
}
const make = (S, K, more) => beast(wild(S, K), { pad: 7, ...more });

// ---------- 갯과 ----------
const DOG_S = { h: 31, front: 14.5, back: -16, wide: 4, stride: 19, lift: 10, bound: 5, flex: 0.28, body: 8.6, lunge: 1 };
const DOG = {
  kind: 'canine', tailT: 'bushy', trunk: [[-14, 0.4, 9.6, 5.9, 7.4], [-1, 0.8, 13.5, 5.4, 6.4], [12, -0.4, 9.6, 6.6, 9.4]], shoulder: [12.5, 4.2, 0], haunch: [-14, 3.9, 0.6], neck: [13, 2.4, 7.4, 5.4], head: [26, 10.5, -0.16, 1.04], thick: 0.7, claw: 1, paw: 0.9,
};
const dog = (S, K, more) => make({ ...DOG_S, ...S }, { ...DOG, ...K }, more);
export const dhole = dog({}, { back: '#8a4420', side: '#c8713a', belly: '#f0d8b4', leg: '#b0622f', dark: '#3a1c12', eye: '#ffc531', fluff: [0.8, 1], tip: '#1c0f0c' });
export const wolf = dog({}, { back: '#474d57', side: '#929aa5', belly: '#e6e8ea', leg: '#a9aeb5', dark: '#33373f', eye: '#ffd24a', cheek: '#eef0f1', inner: '#6a5a58', fluff: [1.2, 1.1], scruff: 1.5, ruff: 1.35, mane: 5, mane0: '#353a44', maneR: 1.6, sock: 1.2, brow: 'rgba(222,226,232,.75)', trunk: [[-14, 0.4, 10, 6.4, 8], [-1, 0.8, 13.5, 6, 7], [12, -0.2, 10.4, 7.6, 10.4]], thick: 0.78, paw: 1 }, { scale: 1.02, rim: 'rgba(190,210,245,.42)' });
export const fox = dog({ h: 27, front: 13, back: -14.5, body: 7 }, { back: '#c05a1e', side: '#ee8a38', belly: '#fff4e4', leg: '#7a3a1c', dark: '#241210', eye: '#ffc83a', snout: 0.92, ear: 1.2, earW: 1.15, inner: '#e8c8a8', cheek: '#fff6e8', ruff: 1.15, tail: 1.18, tip: '#fdf3e2', tipAt: 0.74, sock: 0.55, fluff: [0.95, 1], thick: 0.6, paw: 0.78, trunk: [[-12.5, 0.4, 8.4, 5, 6.4], [-1, 0.6, 12, 4.7, 5.6], [10.5, -0.2, 8.4, 5.6, 7.6]], shoulder: [11, 3.6, 0], haunch: [-12.5, 3.4, 0.6], neck: [11.5, 2, 6, 4.6], head: [22.5, 9, -0.16, 0.95] }, { scale: 1.04 });
export const alphaWolf = dog({ body: 10 }, { back: '#1d212c', side: '#4a5164', belly: '#8d95a8', leg: '#3a4052', dark: '#12141b', eye: '#ff6a3a', glow: 'rgba(255,80,40,.7)', cheek: '#7d869c', inner: '#5a2a2a', fluff: [1.45, 1.25], scruff: 1.7, ruff: 1.6, mane: 11, mane0: '#161924', maneR: 2.4, sock: 1.2, claw: 1.6, trunk: [[-14, 0.4, 10.6, 7.4, 8.8], [-1, 0.8, 14, 7, 7.8], [12.5, 0.4, 11.4, 9.2, 12]], neck: [13, 3.4, 9.4, 7], head: [27, 11, -0.18, 1.18], thick: 0.94, paw: 1.15, tail: 1.2 }, { rim: 'rgba(160,190,255,.6)' });
const NINE = { snout: 0.92, ear: 1.35, earW: 1.15, tails: 9, tail: 1.5, ruff: 1.3, tipAt: 0.62, sock: 0.6, fluff: [1.05, 1], thick: 0.62, paw: 0.85, claw: 1.4, neck: [12, 2.4, 6.6, 4.8] };
export const gumiho = dog({ h: 30, body: 8 }, { ...NINE, back: '#d8ccd4', side: '#faf2f6', belly: '#ffffff', leg: '#e8c8d2', dark: '#8a3a50', nose: '#3a1420', eye: '#ff4a86', glow: 'rgba(255,90,150,.55)', inner: '#e8a0b2', earT: '#c8607a', tip: '#e0708c' }, { scale: 0.88, rim: 'rgba(255,190,220,.6)' });
export const elderFox = dog({ h: 31, body: 9 }, { ...NINE, back: '#d08c2c', side: '#f7c65c', belly: '#fff6da', leg: '#c86a34', dark: '#6a1c14', nose: '#3a100c', eye: '#ff3a4a', glow: 'rgba(255,60,80,.75)', inner: '#f0b070', earT: '#8a2a1c', tip: '#ff6432', mane: 7, mane0: '#ffe6a4', ruff: 1.6, trunk: [[-14, 0.4, 10, 6.6, 7.8], [-1, 0.8, 13.5, 6, 6.8], [12, 0, 10.2, 7.6, 10]], thick: 0.72, head: [26.5, 11, -0.16, 1.14], tail: 1.7 }, { scale: 0.84, rim: 'rgba(255,226,150,.65)' });
export const fiend = dog({ body: 10 }, { back: '#1f1826', side: '#443852', belly: '#6e4a58', leg: '#2a2234', dark: '#120e18', nose: '#0a0608', eye: '#ff4a3a', glow: 'rgba(255,60,40,.7)', inner: '#7a2230', mark: 'crack', ink: '#ff5a2a', markA: 0.75, fluff: [0.75, 0.8], mane: 10, mane0: '#7a2236', maneR: 2.2, sock: 0.5, claw: 2, snout: 1.05, earW: 0.9, trunk: [[-14, 0.4, 10, 6.8, 8], [-1, 1, 13.5, 5.8, 6.6], [12.5, 0.4, 11, 8.6, 11.2]], neck: [13, 3, 8.6, 6.2], head: [27, 10, -0.18, 1.12], thick: 0.86, paw: 1.1 }, { scale: 0.96, rim: 'rgba(200,160,255,.5)' });

// ---------- 고양잇과 ----------
const CAT_S = { h: 27, front: 15, back: -16.5, wide: 4.5, stride: 19, lift: 9, bound: 5, flex: 0.32, body: 9.4, lunge: 1 };
const CAT = {
  kind: 'feline', tailT: 'long', trunk: [[-15, 0.2, 11, 7, 8.6], [-1, -0.2, 14.5, 6.6, 7.4], [13, 0, 10.2, 7.6, 9.6]], shoulder: [13.5, 4.8, 0.8], haunch: [-15.5, 4.2, 0.6], neck: [14, 2, 7.6, 5.8], head: [25, 7, -0.12, 0.92], thick: 0.84, paw: 1.06, tailU: 0.5,
};
const cat = (S, K, more) => make({ ...CAT_S, ...S }, { ...CAT, ...K }, more);
export const wildcat = cat({ h: 23, front: 12, back: -13, wide: 3.8, stride: 15, body: 8 }, { back: '#7a674c', side: '#ab9470', belly: '#f0e4ca', leg: '#a28a66', dark: '#5a4632', ink: '#3c2c1e', mark: 'fleck', markA: 0.85, eye: '#b8e860', nose: '#b06a60', ear: 0.78, earT: '#3a2c20', ruff: 1.1, tail: 0.86, tailR: 1.1, trunk: [[-12, 0.2, 9, 5.8, 7], [-1, 0, 12, 5.6, 6.2], [10.5, 0, 8.4, 6.2, 7.8]], shoulder: [11, 3.9, 0.6], haunch: [-12.5, 3.6, 0.6], neck: [11.5, 1.8, 6.4, 5], head: [20.5, 6.6, -0.12, 0.9], thick: 0.7, paw: 0.9 }, { scale: 1.08 });
export const lynx = cat({ h: 27.5, front: 13, back: -14 }, { back: '#927f66', side: '#c4b092', belly: '#fbf4e6', leg: '#c2ad8e', dark: '#7d6a52', ink: '#4a3828', mark: 'fleck', markA: 0.7, eye: '#ffd84a', nose: '#b87a6c', ear: 1, earT: '#2a1e18', lynx: true, ruff: 1.7, ruffW: 0.8, fluff: [1.15, 1.1], tailT: 'stub', tip: '#2a1e18', paw: 1.3, thick: 0.86, trunk: [[-12.5, 0.8, 10, 6.8, 8.6], [-1, 0, 13, 6.6, 7.4], [11, 0, 9.6, 7.2, 9.4]], shoulder: [11.5, 4.4, 0.6], haunch: [-13, 4.2, 1], neck: [12, 2, 7.4, 5.8], head: [22.5, 7.6, -0.12, 0.96] }, { scale: 1.02 });
export const leopard = cat({}, { back: '#b67c30', side: '#e8b45c', belly: '#fdf1d8', leg: '#e0b060', dark: '#c89850', ink: '#2c1a0e', mark: 'rosette', eye: '#c8e86a', nose: '#a85a50', tail: 1.12 });
export const leopardLord = cat({ body: 10.5 }, { back: '#93a6b4', side: '#dbe5ea', belly: '#ffffff', leg: '#ccd8df', dark: '#aebcc6', ink: '#22323f', mark: 'rosette', eye: '#5af0dc', nose: '#7a8a96', glow: 'rgba(90,240,220,.65)', tail: 1.3, tailR: 1.2, ruff: 1.7, mane: 6, mane0: '#eef6f9', sabre: 2.6, claw: 1.5, fluff: [1.2, 1.1], trunk: [[-15, 0.4, 11.6, 7.8, 9.4], [-1, 0, 15, 7.4, 8.2], [13.5, 0.4, 11, 8.8, 10.8]], head: [26, 7.8, -0.12, 1.08], neck: [14, 2.4, 8.8, 6.8], thick: 1, paw: 1.2 }, { scale: 0.94, rim: 'rgba(170,240,245,.65)' });
export const panther = cat({}, { back: '#14161d', side: '#363b49', belly: '#525868', leg: '#2a2e3a', dark: '#15171e', ink: '#0a0b10', mark: 'rosette', markA: 0.55, eye: '#a8ff50', glow: 'rgba(150,255,80,.5)', nose: '#2a2024', ruffW: 0.2, muzzle: 0.5, browC: 'rgba(110,120,146,.4)', earIn: 'rgba(110,90,100,.75)', tail: 1.2, fluff: [0.8, 1] }, { rim: 'rgba(165,190,255,.6)' });
const BIG = { mark: 'stripe', trunk: [[-15, 0.4, 11.4, 8.4, 10], [-1, -0.2, 15, 8.4, 9.4], [13.5, 0.6, 10.8, 9.2, 11.2]], shoulder: [13.5, 5.6, 1], haunch: [-15.5, 4.8, 0.6], neck: [15, 2.6, 9.6, 7.2], head: [26.5, 8, -0.12, 1.12], thick: 1.02, paw: 1.22, tailR: 1.15 };
export const whiteTiger = cat({ body: 11 }, { ...BIG, back: '#d2cec6', side: '#f7f4ec', belly: '#ffffff', leg: '#efebe2', dark: '#ddd8cc', ink: '#33302f', eye: '#66c8ff', nose: '#d08a80', claw: 1.2, ruff: 1.15 }, { scale: 0.98, rim: 'rgba(215,232,255,.5)' });
export const sangun = cat({ h: 28, body: 12 }, { ...BIG, back: '#a8480f', side: '#ec8a2a', belly: '#fff4da', leg: '#d8742a', dark: '#8a3a12', ink: '#1c0c08', markA: 0.97, eye: '#ffe45a', glow: 'rgba(255,205,60,.7)', nose: '#c0605a', king: '#1c0c08', claw: 2, sabre: 2, ruff: 1.9, mane: 8, mane0: '#fbe8c0', maneR: 2.6, fluff: [1.25, 1.15], trunk: [[-15, 0.4, 11.8, 9, 10.6], [-1, 0, 15.2, 9, 10], [13.5, 1.2, 11.4, 10.4, 12.6]], neck: [15, 3.6, 11, 8.2], head: [27.5, 9.6, -0.12, 1.3], thick: 1.14, paw: 1.4, tailR: 1.35, tail: 1.1 }, { scale: 0.92, rim: 'rgba(255,214,140,.6)' });

// ---------- 곰, 쥐, 돼지 ----------
export const bear = make({ h: 28, front: 14, back: -14.5, wide: 6.4, stride: 15, lift: 7, bound: 3, flex: 0.18, body: 14, lunge: 0.7 }, {
  kind: 'bear', tailT: 'stub', back: '#38241a', side: '#6e4a34', belly: '#7d583e', leg: '#4c3222', dark: '#2a1b14', eye: '#ffc060', muz: '#b08a62', trunk: [[-12, 0.6, 12.6, 11.4, 12.4], [0, 0.4, 14.5, 11.6, 12.6], [12, 2.6, 11.4, 10.8, 13.4]], shoulder: [12, 7, 1], haunch: [-12, 6.6, 0], neck: [13, 3.4, 11.4, 8.4], head: [27, 6.6, -0.14, 1.12], thick: 1.26, paw: 1.45, claw: 2.2, clawC: '#d8cbb0', hock: 6.4, fluff: [1.6, 1.25], scruff: 1.5, tint: 0.34, low: [1.2, 1.4],
}, { scale: 0.98 });
export const rat = make({ h: 11.5, front: 9, back: -9, wide: 3.8, stride: 10, lift: 4, bound: 2.5, flex: 0.24, body: 7.5, lunge: 0.9 }, {
  kind: 'rat', tailT: 'bare', back: '#5c5047', side: '#94857a', belly: '#d8ccbc', leg: '#a8968a', dark: '#d8a698', tailC: '#d6a294', eye: '#1a0a0a', nose: '#dc9490', trunk: [[-8.5, 0.6, 9.6, 7.4, 7.8], [0, 0.4, 10.4, 6.8, 7], [8.5, -0.2, 7, 5.6, 6]], shoulder: [8.6, 3.8, -1.4], haunch: [-8.4, 4.6, -0.6], neck: [9, 0.8, 5.4, 4.4], head: [17, 2.6, -0.14, 1], thick: 0.56, up: 0.52, paw: 0.62, claw: 0.8, clawC: '#e8c8bc', hock: 6, fluff: [0.95, 0.9], tailU: 0.1, tailIn: 3,
}, { scale: 1.3 });
export const pig = make({ h: 17.5, front: 11, back: -11.5, wide: 5.4, stride: 10, lift: 5, bound: 2, flex: 0.12, body: 12, lunge: 0.4, gore: true }, {
  kind: 'pig', tailT: 'curl', hoof: true, hoofC: '#6a4a40', back: '#d0948a', side: '#eebbb0', belly: '#fbdcd2', leg: '#e2a89c', dark: '#c98c80', nose: '#d98a80', trunk: [[-9.5, 1, 11.6, 10.4, 10.8], [0, 0.2, 13, 10.8, 11.2], [10, 0.6, 10, 9.6, 10.6]], shoulder: [10, 5.6, -2], haunch: [-10, 5.4, -1.4], neck: [11, 1.6, 9.6, 7.4], head: [21, 3.4, -0.18, 1.04], thick: 0.82, up: 0.72, hock: 7, fluff: [0.42, 0.5], tint: 0.16, tailU: 0.5, tailIn: 0.6,
}, { scale: 1.1 });

// ---------- 발굽이 있는 짐승 ----------
const GOAT_S = { h: 30, front: 12, back: -13.5, wide: 4.4, stride: 15, lift: 9, bound: 4, flex: 0.18, body: 9.4, lunge: 0.75, gore: true };
const GOAT = {
  kind: 'goat', hoof: true, tailT: 'stub', horn: 'goat', trunk: [[-11.5, 0.6, 9.8, 6.8, 8], [0, 0, 12.4, 7, 7.8], [10.5, 0.4, 8.8, 7, 9.2]], shoulder: [10.8, 4.6, -0.6], haunch: [-11.8, 4.2, 0.4], neck: [11.5, 3.4, 6.8, 4.8], head: [19.5, 15, -0.3, 1.04], thick: 0.7, fluff: [1.25, 1], tailU: 0.6, tint: 0.2,
};
const goatly = (S, K, more) => make({ ...GOAT_S, ...S }, { ...GOAT, ...K }, more);
export const goat = goatly({}, { back: '#dcd4c4', side: '#f8f4ea', belly: '#ffffff', leg: '#ebe4d6', dark: '#a59884', nose: '#8a6a60', eye: '#d8a83a', muz: '#e6cfc0', hornC: '#a8977a', hornT: '#6a5c48', beard: '#f8f3e6' });
export const blackGoat = goatly({ body: 11 }, { back: '#17151b', side: '#3b3742', belly: '#57515e', leg: '#26232b', dark: '#0e0d11', eye: '#ffb03a', glow: 'rgba(255,165,50,.7)', hornC: '#5c5462', hornT: '#d8c8a8', hornS: 1.75, hornR: 1.5, beard: '#211e26', beardL: 1.5, mane: 8, mane0: '#121016', fluff: [1.9, 1.3], scruff: 1.5, trunk: [[-11.5, 0.6, 10.6, 8, 9.2], [0, 0, 13, 8.2, 9], [10.8, 1, 9.8, 8.6, 11]], neck: [11.5, 4.2, 8.6, 6], head: [20, 16, -0.3, 1.18], thick: 0.88 }, { scale: 0.92, rim: 'rgba(205,195,255,.55)' });
export const ram = goatly({ h: 29 }, { back: '#8a6e50', side: '#b99a74', belly: '#ecdcc0', leg: '#8a6a4a', dark: '#4a3626', eye: '#f0c050', horn: 'ram', hornC: '#b39d76', hornT: '#7a6648', fluff: [1.7, 1.2], scruff: 1.5, trunk: [[-11.5, 0.8, 10.4, 7.8, 9], [0, 0.4, 13, 8, 8.8], [10.8, 1, 9.8, 8.2, 10.6]], neck: [11.5, 3.6, 8.4, 6], head: [20, 13, -0.34, 1.12], thick: 0.82 }, { scale: 1.02 });
export const horse = make({ h: 41, front: 16, back: -18, wide: 4.6, stride: 21, lift: 12, bound: 5, flex: 0.16, body: 11, lunge: 0.7 }, {
  kind: 'horse', hoof: true, solid: true, tailT: 'flow', back: '#5a2f1a', side: '#96582f', belly: '#a06a42', leg: '#5a321e', dark: '#1e120e', sock: 0.5, eye: '#3a1c10', mane0: '#1c120e', maneFlow: true, trunk: [[-15, 1, 11.6, 8.4, 10], [0, 0, 15.5, 8.6, 9.8], [14, 0.6, 10.6, 8.2, 11]], shoulder: [14, 5.2, -1], haunch: [-15.4, 4.8, 0.4], neck: [15.5, 4.6, 9, 5.2], head: [29, 22, -0.52, 1.12], thick: 0.92, up: 1.3, hock: 9.6, fluff: [0.42, 1], tint: 0.14, low: [0.9, 1.1], tailU: 0.7, tailIn: 1.4,
}, { scale: 0.84 });
const COW_S = { h: 32, front: 15, back: -16.5, wide: 6, stride: 15, lift: 8, bound: 2.6, flex: 0.1, body: 14, lunge: 0.4, gore: true };
const COW = {
  kind: 'cow', hoof: true, tailT: 'tuft', horn: 'bull', trunk: [[-14, 1, 12, 10.4, 11.6], [0, -0.4, 16, 11, 12], [14, 1.6, 11.6, 10.4, 13.4]], shoulder: [14, 6.4, -2], haunch: [-14.4, 6, 0], neck: [15, 3.4, 11.4, 7.8], head: [29, 5.6, -0.42, 1.14], thick: 1.06, up: 1.02, hock: 9, dewlap: true, fluff: [0.6, 1], tailU: 0.7, tailIn: 0.8,
};
export const bull = make(COW_S, { ...COW, back: '#8a5524', side: '#c08544', belly: '#dcb176', leg: '#a56c36', dark: '#5c3a1e', eye: '#2a140c', muz: '#e0b8a4', tuft: '#3a2214', hornC: '#e0d2b0', hornT: '#3a2c22', hornS: 0.9, ring: '#c89a48' }, { scale: 0.88 });
export const bullKing = make({ ...COW_S, h: 33, body: 16 }, { ...COW, back: '#211814', side: '#54402f', belly: '#6e5440', leg: '#2e221b', dark: '#130d0a', eye: '#ff7a2a', glow: 'rgba(255,120,40,.75)', muz: '#8a6258', tuft: '#8a2a18', hornC: '#d2c29c', hornT: '#a83020', hornS: 1.6, ring: '#d8a838', mane: 10, mane0: '#17100d', maneR: 3.4, fluff: [1.3, 1.2], scruff: 1.6, trunk: [[-14, 1, 12.4, 11.4, 12.4], [0, 0, 16.4, 12, 13], [14, 3.6, 12.6, 12.4, 16]], neck: [15.4, 5, 14, 9.4], head: [31, 6, -0.44, 1.32], thick: 1.26, feather: true }, { scale: 0.8, rim: 'rgba(255,200,130,.55)' });
