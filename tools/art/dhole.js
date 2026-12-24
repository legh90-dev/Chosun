import { capsule, ellipse, fur, glow, joint, lerp, limb, mix3, poly, smooth, stroke, vol, rng, sin, cos, PI, abs, max } from './paint.js';

const C = { back: '#7c3a18', side: '#a9562a', belly: '#d9b084', leg: '#5a2a14', dark: '#2a1510', nose: '#120c0c' };
const FUR = ['rgba(230,150,90,.5)', 'rgba(60,24,10,.5)', 'rgba(190,100,50,.5)'];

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
  const p = poseOf(info);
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
    limb(rig, top, k, front ? 6 : 8, 4, C.side, { line: 'rgba(10,8,14,.28)', bias: side * rig.facing([0, 1, 0]) * 3, detail: (g, A) => fur(g, i, [A[0] - 9, A[1] - 6, 18, 24], 1.5, 4, FUR, 26) });
    limb(rig, k, an, 4, 2.5, C.leg);
    limb(rig, an, [ft[0] + 3, ft[1], ft[2] + 2.4], 2.7, 2.8, C.dark);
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
    const seg = [[D, 11, B, 9.6], [B, 9.6, A, 12.6]];
    // 이음매가 보이지 않도록 윤곽선을 먼저 한꺼번에 그린다
    for (const [a, ra, b, rb] of seg) stroke(g, capsule(a, b, ra, rb), 'rgba(10,8,14,.8)', 1.4);
    const whole = new Path2D();
    const nx = -sin(ang), ny = cos(ang);
    const side = (k) => [[D[0] - cos(ang) * 9 * (k > 0 ? 1 : 1), D[1] - sin(ang) * 9]].concat([[D, 11], [B, 9.6], [A, 12.6]].map(([q, r]) => [q[0] + nx * r * k, q[1] + ny * r * k]));
    const l = side(-1), r2 = side(1);
    whole.addPath(smooth([...l, [A[0] + cos(ang) * 12, A[1] + sin(ang) * 12], ...r2.slice(1).reverse()]));
    const body = Math.hypot(A[0] - D[0], A[1] - D[1]) < 17 ? ellipse((A[0] + D[0]) / 2, (A[1] + D[1]) / 2, 13, 13 + abs(A[1] - D[1]) * 0.45) : whole;
    vol(g, body, C.side, 8, {
      detail: (h) => {
        stroke(h, smooth([[D[0], D[1] + 11], [B[0], B[1] + 10], [A[0], A[1] + 13]], false), C.belly, 6);
        fur(h, 5, [Math.min(A[0], D[0]) - 14, Math.min(A[1], D[1]) - 14, abs(A[0] - D[0]) + 28, abs(A[1] - D[1]) + 30], ang + PI, 5.5, FUR, 190);
        stroke(h, smooth([[D[0], D[1] - 10], [B[0], B[1] - 9], [A[0], A[1] - 12]], false), 'rgba(50,20,10,.75)', 5);
        fur(h, 6, [Math.min(A[0], D[0]) - 12, Math.min(A[1], D[1]) - 15, abs(A[0] - D[0]) + 24, 9 + abs(A[1] - D[1])], ang + PI - 0.3, 6, ['rgba(20,8,6,.7)', 'rgba(150,80,40,.5)'], 50);
      },
    });
  });

  // 목과 머리
  const nk = at(20 + p.stretch, 0, 6), hd = [chest[0] + 19 + p.head[0], p.head[1], chest[2] + 14 + p.head[2]];
  const N = rig.P(nk), N0 = rig.P(chest), H = rig.P(hd);
  rig.add((N[2] + H[2]) / 2 + 1, (g) => vol(g, capsule(N0, H, 11, 7.4), C.side, 6, {
    line: 'rgba(10,8,14,.3)',
    detail: (h) => { fur(h, 9, [Math.min(N0[0], H[0]) - 12, Math.min(N0[1], H[1]) - 12, abs(N0[0] - H[0]) + 24, abs(N0[1] - H[1]) + 26], Math.atan2(N0[1] - H[1], N0[0] - H[0]), 8, [...FUR, 'rgba(236,200,150,.5)'], 80); },
  }));
  const pt = (f, r, u) => rig.P([hd[0] + f, hd[1] + r, hd[2] + u]);
  const front = rig.facing([1, 0, 0]);
  const ears = [-1, 1].map((s) => ({ s, base: pt(-3, s * 4.6, 4), tip: pt(-5 - (p.jaw || p.wince ? 4 : 0), s * 7.4, p.wince ? 10 : 16), in: pt(1, s * 5, 5), out: pt(-4, s * 8, 3) }));
  const drawEar = (e) => rig.add(H[2] + 5 + (front > 0 ? -1 : 4) + e.base[2] * 0.02, (g) => {
    vol(g, poly([e.in, e.tip, e.out]), C.back, 2.5);
    if (front > 0) { g.fillStyle = '#3a1a14'; g.fill(poly([mix3(e.in, e.tip, 0.2), mix3(e.in, e.tip, 0.85), mix3(e.out, e.tip, 0.3)])); }
  });
  ears.forEach(drawEar);
  rig.add(H[2] + 6, (g) => vol(g, ellipse(H[0], H[1], 8.6, 8), C.side, 5, {
    detail: (h) => { fur(h, 11, [H[0] - 9, H[1] - 9, 18, 16], front > 0 ? -1.4 : 1.6, 4, FUR, 40); },
  }));
  const S0 = pt(4, 0, -1.5), S1 = pt(16, 0, -4), J1 = pt(14, 0, -5 - p.jaw * 9), J0 = pt(4, 0, -5);
  rig.add(H[2] + (front > -0.3 ? 9 : -3), (g) => {
    if (p.jaw > 0.05) {
      vol(g, capsule(J0, J1, 4, 2.4), C.belly, 2.5);
      g.fillStyle = '#5b1016'; g.fill(poly([S0, S1, J1, J0]));
      for (const k of [0.95, 0.75, 0.55]) for (const q of [[S0, S1, 1], [J0, J1, -1]]) {
        const x = lerp(q[0][0], q[1][0], k), y = lerp(q[0][1], q[1][1], k) + q[2] * 1.6;
        g.fillStyle = '#f8f2df'; g.fill(poly([[x - 1.1, y], [x + 1.1, y], [x, y + q[2] * 3.4]]));
      }
    }
    vol(g, capsule(S0, S1, 5.2, 3), C.side, 3, { detail: (h) => stroke(h, poly([[S0[0], S0[1] + 4], [S1[0], S1[1] + 3]], false), C.belly, 3.4) });
    const n = pt(18.4, 0, -2.8);
    if (front > -0.1) vol(g, ellipse(n[0], n[1], 2.3, 1.9), C.nose, 1.5, { light: 'rgba(255,255,255,.6)' });
  });
  for (const s of [-1, 1]) {
    if (rig.facing([0.8, s * 0.75, 0]) < 0.1) continue;
    const e = pt(6.4, s * 4.4, 2.2), e2 = pt(8, s * 2.6, 1.4);
    rig.add(H[2] + 10, (g) => {
      stroke(g, poly([e, e2], false), '#160a08', 3.2);
      if (!p.wince) { g.fillStyle = '#ffc531'; g.fill(ellipse(e[0], e[1], 1.5, 1.3)); g.fillStyle = '#1a0a04'; g.fill(ellipse(e[0], e[1], 0.6, 1)); }
    });
    if (!p.wince) rig.lights.push((g) => glow(g, e[0], e[1], 4, 'rgba(255,190,60,.4)'));
  }
}
export const dhole = { pose, rim: 'rgba(255,205,150,.55)' };
