import { capsule, ellipse, fur, glow, joint, lerp, limb, mix3, poly, smooth, stroke, vol, rng, sin, cos, PI, abs, max } from './paint.js';

/** 네발짐승의 모습. bulk는 몸통 굵기, headSize는 머리 크기, snout은 주둥이 길이의 배율이다 */
const DHOLE = {
  back: '#7c3a18', side: '#a9562a', belly: '#d9b084', leg: '#5a2a14', dark: '#2a1510', nose: '#120c0c', eye: '#ffc531',
  fur: ['rgba(230,150,90,.5)', 'rgba(60,24,10,.5)', 'rgba(190,100,50,.5)'], bulk: 1, headSize: 1, snout: 1, ear: 1, tail: 1,
};
/** 지금 그리는 짐승. pose와 채색은 한 번에 이어서 실행되므로 모듈 변수로 둔다 */
let C = DHOLE, FUR = C.fur;

function poseOf({ name, i, t, phase }) {
  const base = { h: 36, pitch: 0, stretch: 0, jaw: 0, head: [0, 0, 0], tail: [-24, 0, -6], feet: null, crouch: 0 };
  const stand = [[17, -6], [15, 6], [-17, -6], [-19, 6]].map(([f, r]) => [f, r, 0]);
  if (name === 'idle') {
    const b = sin(phase);
    return { ...base, h: 36 + b * 0.7, head: [0, 0, b * 1.4], tail: [-24, b * 5, -8], feet: stand };
  }
  if (name === 'walk') {
    // 질주: 앞다리와 뒷다리가 번갈아 모이고 펴진다
    const g = (o, f0, r) => { const a = phase + o; return [f0 + 19 * cos(a), r, max(0, -sin(a)) * 13]; };
    return {
      ...base, h: 36 + sin(phase) * 3.4, pitch: cos(phase) * 0.13, stretch: cos(phase) * 3, head: [3, 0, -2 + sin(phase + 1) * 2],
      tail: [-25, sin(phase) * 3, 4 + cos(phase) * 5], feet: [g(0, 17, -5), g(0.55, 17, 5), g(PI + 0.2, -17, -5), g(PI + 0.75, -17, 5)],
    };
  }
  if (name === 'attack') {
    // 0~2 웅크림, 3~5 도약해 물기
    const c = [0.5, 0.85, 1][i];
    if (i < 3) return { ...base, h: 36 - 9 * c, pitch: 0.16 * c, head: [-6 * c, 0, -5 * c], jaw: 0.3 * c, tail: [-20, 0, 9 * c], feet: [[22, -7, 0], [20, 7, 0], [-15, -7, 0], [-17, 7, 0]], shift: -7 * c };
    const k = [1, 0.75, 0.3][i - 3];
    return { ...base, h: 36 + 7 * k, pitch: -0.3 * k, stretch: 4 * k, jaw: [1, 0.15, 0][i - 3], head: [6 * k, 0, 0], tail: [-25, 0, 2], shift: 13 * k, feet: [[31 * k + 6, -6, 17 * k], [29 * k + 5, 6, 12 * k], [-24, -6, 0], [-22, 6, 0]] };
  }
  if (name === 'hit') return { ...base, h: 33 - i, pitch: -0.12, head: [-7, 5, 4], jaw: 0.6, tail: [-18, 5, -16], feet: stand, shift: -5, wince: true };
  // 사망: 옆으로 쓰러진다
  return { ...base, h: 35, roll: t * t * 1.45, drop: -25 * t * t, jaw: 0.3 * t, head: [0, 0, -3 * t], tail: [-23, 0, -10], feet: stand.map(([f, r]) => [f * (1 + 0.25 * t), r, 4 * t]), wince: t > 0.4 };
}

function pose(rig, info) {
  const p = poseOf(info), B0 = C.bulk, hs = C.headSize;
  p.tail = p.tail.map((v) => v * C.tail);
  rig.roll = p.roll ?? 0;
  rig.pivot = 10;
  rig.off = [p.shift ?? 0, (p.roll ?? 0) * 9, (p.drop ?? 0) + (p.roll ? 24 : 0)];
  const at = (f, r, u) => [f * cos(p.pitch), r, p.h + u - f * sin(p.pitch)];
  const chest = at(14 + p.stretch, 0, 1), belly = at(0, 0, 2), hip = at(-15 - p.stretch, 0, 1);

  p.feet.forEach((ft, i) => {
    const front = i < 2, side = i % 2 ? 1 : -1;
    const top = front ? [chest[0] - 1, side * 6, chest[2] - 3] : [hip[0], side * 6, hip[2] - 1];
    const ankle = [ft[0] - (front ? 0 : 3), ft[1], ft[2] + 7];
    const [k, an] = joint(top, ankle, 15, 16, front ? [-1, 0, 0.1] : [1, 0, 0.2]);
    limb(rig, top, k, (front ? 6 : 8) * B0, 4 * B0, C.side, { line: 'rgba(10,8,14,.28)', bias: side * rig.facing([0, 1, 0]) * 3, detail: (g, A) => fur(g, i, [A[0] - 9, A[1] - 6, 18, 24], 1.5, 4, FUR, 26) });
    limb(rig, k, an, 4 * B0, 2.5 * B0, C.leg, C.stripe ? { detail: (g, A, B) => { for (const t of [0.2, 0.55]) { const m = mix3(A, B, t); stroke(g, poly([[m[0] - 6, m[1] - 1], [m[0] + 6, m[1] + 1]], false), C.stripe, 1.8); } } } : {});
    limb(rig, an, [ft[0] + 3, ft[1], ft[2] + 2.4], 2.7 * B0, 2.8 * B0, C.dark);
  });

  // 꼬리
  const T0 = rig.P(at(-22 - p.stretch, 0, 4)), tb = at(-22 - p.stretch, 0, 4);
  const T1 = rig.P([tb[0] + p.tail[0] * 0.5, p.tail[1] * 0.6, tb[2] + p.tail[2] * 0.4 + 2]);
  const T2 = rig.P([tb[0] + p.tail[0], p.tail[1], tb[2] + p.tail[2]]);
  rig.add((T0[2] + T2[2]) / 2 - 1, (g) => {
    vol(g, capsule(T0, T1, 3, 5.4), C.back, 4);
    vol(g, capsule(T1, T2, 5.4, 2), C.dark, 4, { detail: (h) => fur(h, 8, [T1[0] - 9, T1[1] - 9, 18, 18], Math.atan2(T2[1] - T1[1], T2[0] - T1[0]), 7, ['rgba(140,80,50,.5)', 'rgba(0,0,0,.4)'], 26) });
  });

  // 몸통: 가슴, 허리, 엉덩이가 이어진 한 덩어리
  const A = rig.P(chest), B = rig.P(belly), D = rig.P(hip), ang = Math.atan2(A[1] - D[1], A[0] - D[0]);
  rig.add((A[2] + D[2]) / 2 + 2, (g) => {
    const [rd, rb0, ra0] = [11 * B0, 9.6 * B0, 12.6 * B0], seg = [[D, rd, B, rb0], [B, rb0, A, ra0]];
    // 이음매가 보이지 않도록 윤곽선을 먼저 한꺼번에 그린다
    for (const [a, ra, b, rb] of seg) stroke(g, capsule(a, b, ra, rb), 'rgba(10,8,14,.8)', 1.4);
    g.fillStyle = C.side;
    for (const [a, ra, b, rb] of seg) g.fill(capsule(a, b, ra, rb));
    const whole = new Path2D();
    const nx = -sin(ang), ny = cos(ang);
    const side = (k) => [[D[0] - cos(ang) * 9 * (k > 0 ? 1 : 1), D[1] - sin(ang) * 9]].concat([[D, rd], [B, rb0], [A, ra0]].map(([q, r]) => [q[0] + nx * r * k, q[1] + ny * r * k]));
    const l = side(-1), r2 = side(1);
    whole.addPath(smooth([...l, [A[0] + cos(ang) * 12 * B0, A[1] + sin(ang) * 12 * B0], ...r2.slice(1).reverse()]));
    const body = Math.hypot(A[0] - D[0], A[1] - D[1]) < 17 ? ellipse((A[0] + D[0]) / 2, (A[1] + D[1]) / 2, 13 * B0, 13 * B0 + abs(A[1] - D[1]) * 0.45) : whole;
    vol(g, body, C.side, 8, {
      detail: (h) => {
        stroke(h, smooth([[D[0], D[1] + rd], [B[0], B[1] + rb0], [A[0], A[1] + ra0]], false), C.belly, 6);
        fur(h, 5, [Math.min(A[0], D[0]) - 14, Math.min(A[1], D[1]) - 14, abs(A[0] - D[0]) + 28, abs(A[1] - D[1]) + 30], ang + PI, 5.5, FUR, 190);
        stroke(h, smooth([[D[0], D[1] - rd + 1], [B[0], B[1] - rb0 + 0.6], [A[0], A[1] - ra0 + 0.6]], false), C.ridge ?? 'rgba(50,20,10,.75)', 5);
        if (C.stripe) for (let i = 0; i < 9; i++) {
          // 등에서 배로 흘러내리는 줄무늬
          const t = (i + 0.4) / 9, m = t < 0.5 ? mix3(D, B, t * 2) : mix3(B, A, t * 2 - 1), w = (i % 2 ? 0.55 : 0.95) * 11 * B0, ux = cos(ang), uy = sin(ang);
          stroke(h, smooth([[m[0] + nx * -13 * B0, m[1] - 13 * B0 * abs(ny || 1)], [m[0] - ux * 2.4, m[1] - 5 * B0 - uy * 2], [m[0] + ux * 1.4, m[1] - 13 * B0 + w * 1.9]], false), C.stripe, 2.5);
        }
        fur(h, 6, [Math.min(A[0], D[0]) - 12, Math.min(A[1], D[1]) - 15, abs(A[0] - D[0]) + 24, 9 + abs(A[1] - D[1])], ang + PI - 0.3, 6, ['rgba(20,8,6,.7)', 'rgba(150,80,40,.5)'], 50);
      },
    });
  });

  // 목과 머리
  const nk = at(20 + p.stretch, 0, 6), hd = [chest[0] + 19 + p.head[0], p.head[1], chest[2] + 14 + p.head[2]];
  const N = rig.P(nk), N0 = rig.P(chest), H = rig.P(hd);
  rig.add((N[2] + H[2]) / 2 + 1, (g) => vol(g, capsule(N0, H, 11 * B0, 7.4 * hs), C.side, 6, {
    line: 'rgba(10,8,14,.3)',
    detail: (h) => { fur(h, 9, [Math.min(N0[0], H[0]) - 12, Math.min(N0[1], H[1]) - 12, abs(N0[0] - H[0]) + 24, abs(N0[1] - H[1]) + 26], Math.atan2(N0[1] - H[1], N0[0] - H[0]), 8, [...FUR, 'rgba(236,200,150,.5)'], 80); },
  }));
  const pt = (f, r, u) => rig.P([hd[0] + f * hs, hd[1] + r * hs, hd[2] + u * hs]);
  const front = rig.facing([1, 0, 0]);
  const ears = [-1, 1].map((s) => ({ s, base: pt(-3, s * 4.6, 4), tip: pt(-5 - (p.jaw || p.wince ? 4 : 0), s * 7.4, (p.wince ? 10 : 16) * C.ear), in: pt(1, s * 5, 5), out: pt(-4, s * 8, 3) }));
  const drawEar = (e) => rig.add(H[2] + 5 + (front > 0 ? -1 : 4) + e.base[2] * 0.02, (g) => {
    vol(g, poly([e.in, e.tip, e.out]), C.back, 2.5);
    if (front > 0) { g.fillStyle = '#3a1a14'; g.fill(poly([mix3(e.in, e.tip, 0.2), mix3(e.in, e.tip, 0.85), mix3(e.out, e.tip, 0.3)])); }
  });
  ears.forEach(drawEar);
  rig.add(H[2] + 6, (g) => vol(g, ellipse(H[0], H[1], 8.6 * hs, 8 * hs), C.side, 5, {
    detail: (h) => {
      fur(h, 11, [H[0] - 9 * hs, H[1] - 9 * hs, 18 * hs, 16 * hs], front > 0 ? -1.4 : 1.6, 4, FUR, 40);
      if (C.stripe && front > -0.2) for (const s of [-1, 0, 1]) stroke(h, poly([pt(4, s * 2.6, 8), pt(7, s * 1.8, 3.6)], false), C.stripe, 1.7);
      if (C.stripe) for (const s of [-1, 1]) for (const u of [0, -4]) stroke(h, poly([pt(2, s * 9, u + 1), pt(5, s * 6, u)], false), C.stripe, 1.5);
    },
  }));
  const sn = C.snout, S0 = pt(4, 0, -1.5), S1 = pt(4 + 12 * sn, 0, -4), J1 = pt(4 + 10 * sn, 0, -5 - p.jaw * 9), J0 = pt(4, 0, -5);
  rig.add(H[2] + (front > -0.3 ? 9 : -3), (g) => {
    if (p.jaw > 0.05) {
      vol(g, capsule(J0, J1, 4 * hs, 2.4 * hs), C.belly, 2.5);
      g.fillStyle = '#5b1016'; g.fill(poly([S0, S1, J1, J0]));
      for (const k of [0.95, 0.75, 0.55]) for (const q of [[S0, S1, 1], [J0, J1, -1]]) {
        const x = lerp(q[0][0], q[1][0], k), y = lerp(q[0][1], q[1][1], k) + q[2] * 1.6;
        g.fillStyle = '#f8f2df'; g.fill(poly([[x - 1.1, y], [x + 1.1, y], [x, y + q[2] * 3.4]]));
      }
    }
    vol(g, capsule(S0, S1, 5.2 * hs, (C.tusk ? 4 : 3) * hs), C.side, 3, { detail: (h) => stroke(h, poly([[S0[0], S0[1] + 4], [S1[0], S1[1] + 3]], false), C.belly, 3.4) });
    const n = pt(6.4 + 12 * sn, 0, -2.8);
    if (front > -0.1) vol(g, ellipse(n[0], n[1], (C.tusk ? 3.6 : 2.3) * hs, (C.tusk ? 3 : 1.9) * hs), C.nose, 1.5, { light: 'rgba(255,255,255,.6)' });
    if (C.tusk) for (const s of [-1, 1]) {
      if (rig.facing([0.6, s, 0]) < -0.35) continue;
      const [a, b, c, d] = [pt(3 + 9 * sn, s * 4, -6), pt(7 + 10 * sn, s * 7.5, -4), pt(8 + 10 * sn, s * 8.5, 1), pt(4 + 10 * sn, s * 8.5, -4 + 9 * C.tusk)];
      stroke(g, smooth([a, b, c, d], false), '#2a1a12', 3.6); stroke(g, smooth([a, b, c, d], false), '#f3e7c8', 2.4);
    }
  });
  if (C.mane) {
    // 목덜미에 곤두선 갈기
    const crest = Array.from({ length: 9 }, (_, i) => { const q = mix3(at(-8, 0, 11 * B0), [hd[0] - 2, hd[1], hd[2] + 7 * hs], i / 8), w = (0.6 + 0.4 * sin(i * 2.1)) * C.mane * (1 + p.jaw * 0.3); return [rig.P([q[0] + 3, q[1] - 2.5, q[2] - 3]), rig.P([q[0] - 6, q[1], q[2] + w]), rig.P([q[0] - 5, q[1] + 2.5, q[2] - 3])]; });
    rig.add((N[2] + H[2]) / 2 + 4, (g) => { for (const t of crest) vol(g, poly(t), C.maneColor ?? C.dark, 2.4, { line: 'rgba(0,0,0,.45)', light: 'rgba(255,230,200,.35)' }); });
  }
  for (const s of [-1, 1]) {
    if (rig.facing([0.8, s * 0.75, 0]) < 0.1) continue;
    const e = pt(6.4, s * 4.4, 2.2), e2 = pt(8, s * 2.6, 1.4);
    rig.add(H[2] + 10, (g) => {
      stroke(g, poly([e, e2], false), '#160a08', 3.2);
      if (!p.wince) { g.fillStyle = C.eye; g.fill(ellipse(e[0], e[1], 1.5, 1.3)); g.fillStyle = '#1a0a04'; g.fill(ellipse(e[0], e[1], 0.6, 1)); }
    });
    if (!p.wince) rig.lights.push((g) => glow(g, e[0], e[1], C.eyeGlow ? 7 : 4, C.eyeGlow ?? 'rgba(255,190,60,.4)'));
  }
}
const beast = (look, more = {}) => {
  const own = { ...DHOLE, ...look };
  return { pose: (rig, info) => { C = own; FUR = own.fur; pose(rig, info); }, rim: 'rgba(255,205,150,.55)', ...more };
};
const TIGER = { stripe: 'rgba(24,14,12,.88)', ear: 0.7, snout: 0.72, tail: 1.25 };
export const dhole = beast({});
export const boar = beast({ back: '#3a2a22', side: '#5f473a', belly: '#8d7462', leg: '#2f211b', dark: '#1c1310', nose: '#b0807a', eye: '#e8d2a0', eyeGlow: 'rgba(255,220,150,.15)', fur: ['rgba(170,130,100,.45)', 'rgba(20,12,8,.5)', 'rgba(110,80,60,.5)'], bulk: 1.24, headSize: 1.16, snout: 0.95, ear: 0.7, tail: 0.5, tusk: 0.8, mane: 7 });
export const fiend = beast({ back: '#1c1624', side: '#38304a', belly: '#6a4a5e', leg: '#1b1522', dark: '#0d0a12', nose: '#0a0608', eye: '#ff4040', eyeGlow: 'rgba(255,60,60,.6)', fur: ['rgba(130,110,170,.4)', 'rgba(6,4,14,.6)', 'rgba(80,60,110,.5)'], bulk: 1.14, headSize: 1.1, ear: 1.15, mane: 13, maneColor: '#5b2338', tail: 1.15, ridge: 'rgba(90,20,40,.7)' }, { scale: 0.95, rim: 'rgba(190,150,255,.6)' });
export const tigerling = beast({ back: '#a45a1a', side: '#d48a34', belly: '#f1e2c4', leg: '#b9702a', dark: '#4a2612', eye: '#c8f06a', fur: ['rgba(255,200,120,.45)', 'rgba(120,60,16,.4)', 'rgba(230,150,70,.5)'], bulk: 1.16, headSize: 1.22, ridge: 'rgba(90,40,10,.5)', ...TIGER }, { scale: 0.93 });
export const madBeast = beast({ back: '#2a0f0e', side: '#5a201b', belly: '#8d4a3a', leg: '#220c0b', dark: '#120606', nose: '#c0584a', eye: '#ffdf4a', eyeGlow: 'rgba(255,80,30,.75)', fur: ['rgba(230,110,70,.45)', 'rgba(20,4,4,.6)', 'rgba(150,50,36,.5)'], bulk: 1.34, headSize: 1.3, snout: 0.95, ear: 0.75, tail: 0.6, tusk: 1.6, mane: 17, maneColor: '#8e1f18' }, { scale: 0.88, rim: 'rgba(255,150,90,.8)' });
export const sangun = beast({ back: '#c9d0d8', side: '#eef0f0', belly: '#ffffff', leg: '#d6dbe0', dark: '#8d949e', nose: '#c98a86', eye: '#6ff0ff', eyeGlow: 'rgba(90,220,255,.8)', fur: ['rgba(255,255,255,.6)', 'rgba(110,124,146,.35)', 'rgba(200,210,226,.5)'], bulk: 1.32, headSize: 1.42, ridge: 'rgba(120,130,150,.4)', mane: 9, maneColor: '#f6f7f8', ...TIGER, stripe: 'rgba(20,22,34,.9)' }, { scale: 0.86, rim: 'rgba(160,225,255,.9)' });
