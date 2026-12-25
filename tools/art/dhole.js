import { capsule, ellipse, fur, glow, joint, lerp, limb, mix3, poly, smooth, stroke, vol, rng, sin, cos, PI, abs, max, min } from './paint.js';

/**
 * 네발짐승의 모습. bulk는 몸통 굵기, headSize는 머리 크기, snout은 주둥이 길이의 배율이다.
 * tall: 다리 길이에 더하는 값. neck: 머리를 앞과 위로 더 내미는 값. hoof: 발굽. horn: goat|ram|bull. spots: 얼룩무늬 색
 * tailType: bushy|puff|thin|flow. tails: 꼬리 수. roundEar: 둥근 귀. disc: 납작한 돼지코. beard: 염소수염
 */
const DHOLE = {
  back: '#7c3a18', side: '#a9562a', belly: '#d9b084', leg: '#5a2a14', dark: '#2a1510', nose: '#120c0c', eye: '#ffc531',
  fur: ['rgba(230,150,90,.5)', 'rgba(60,24,10,.5)', 'rgba(190,100,50,.5)'], bulk: 1, headSize: 1, snout: 1, ear: 1, tail: 1, tall: 0, neck: [0, 0], tailType: 'bushy', tails: 1,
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
  const p = poseOf(info), B0 = C.bulk, hs = C.headSize, tall = C.tall;
  p.h += tall;
  if (p.drop) p.drop *= 1 + tall / 40;
  p.tail = p.tail.map((v) => v * C.tail);
  rig.roll = p.roll ?? 0;
  rig.pivot = 10;
  rig.off = [p.shift ?? 0, (p.roll ?? 0) * 9, (p.drop ?? 0) + (p.roll ? 24 : 0)];
  const at = (f, r, u) => [f * cos(p.pitch), r, p.h + u - f * sin(p.pitch)];
  const chest = at(14 + p.stretch, 0, 1), belly = at(0, 0, 2), hip = at(-15 - p.stretch, 0, 1);

  p.feet.forEach((ft, i) => {
    const front = i < 2, side = i % 2 ? 1 : -1;
    const top = front ? [chest[0] - 1, side * 6, chest[2] - 3] : [hip[0], side * 6, hip[2] - 1];
    const ankle = [ft[0] - (front ? 0 : 3), ft[1], ft[2] + 7 + tall * 0.12];
    const [k, an] = joint(top, ankle, max(6, 15 + tall * 0.5), max(6, 16 + tall * 0.5), front ? [-1, 0, 0.1] : [1, 0, 0.2]);
    limb(rig, top, k, (front ? 6 : 8) * B0, 4 * B0, C.side, { line: 'rgba(10,8,14,.28)', bias: side * rig.facing([0, 1, 0]) * 3, detail: (g, A) => fur(g, i, [A[0] - 9, A[1] - 6, 18, 24], 1.5, 4, FUR, 26) });
    limb(rig, k, an, 4 * B0, 2.5 * B0, C.leg, C.stripe ? { detail: (g, A, B) => { for (const t of [0.2, 0.55]) { const m = mix3(A, B, t); stroke(g, poly([[m[0] - 6, m[1] - 1], [m[0] + 6, m[1] + 1]], false), C.stripe, 1.8); } } } : {});
    limb(rig, an, [ft[0] + (C.hoof ? 0.6 : 3), ft[1], ft[2] + 2.4], (C.hoof ? 2.2 : 2.7) * B0, (C.hoof ? 3.1 : 2.8) * B0, C.dark);
  });

  // 꼬리
  const tb = at(-22 - p.stretch, 0, 4), T0 = rig.P(tb);
  for (let n = 0; n < C.tails; n++) {
    // 꼬리가 여럿이면 부채처럼 펼친다
    const u = C.tails > 1 ? n / (C.tails - 1) - 0.5 : 0, lift = C.tails > 1 ? 26 - abs(u) * 26 + sin(n * 2 + (info.phase ?? 0)) * 2 : 0, r = u * 44;
    const T1 = rig.P([tb[0] + p.tail[0] * 0.5, p.tail[1] * 0.6 + r * 0.45, tb[2] + p.tail[2] * 0.4 + 2 + lift * 0.45]);
    const T2 = rig.P([tb[0] + p.tail[0] * (1 - abs(u) * 0.3), p.tail[1] + r, tb[2] + p.tail[2] + lift]);
    const w = C.tails > 1 ? 1.25 : 1;
    rig.add((T0[2] + T2[2]) / 2 - 1 - abs(u), (g) => {
      const a = Math.atan2(T2[1] - T1[1], T2[0] - T1[0]);
      if (C.tailType === 'puff') { vol(g, ellipse(T0[0] + (T2[0] - T0[0]) * 0.16, T0[1] - 2, 5.4, 5), C.belly, 4, { detail: (h) => fur(h, 8, [T0[0] - 9, T0[1] - 9, 18, 18], a, 4, FUR, 26) }); return; }
      if (C.tailType === 'thin') { stroke(g, smooth([T0, T1, T2], false), 'rgba(10,8,14,.7)', 3.8); stroke(g, smooth([T0, T1, T2], false), C.tailColor ?? C.side, 2.6); if (C.tuft) vol(g, ellipse(T2[0], T2[1], 3, 5, a + 1.57), C.tuft, 2); return; }
      if (C.tailType === 'flow') { const T3 = [T2[0], T2[1] + 20]; vol(g, smooth([[T0[0] - 2, T0[1] - 3], [T1[0], T1[1] - 3], [T2[0] - 3, T2[1]], T3, [T2[0] + 3, T2[1] + 4], [T1[0], T1[1] + 7], [T0[0] + 2, T0[1] + 3]]), C.maneColor, 4, { detail: (h) => fur(h, 8, [min(T0[0], T2[0]) - 6, T0[1] - 6, abs(T0[0] - T2[0]) + 12, T3[1] - T0[1] + 8], 1.7, 8, ['rgba(255,220,180,.25)', 'rgba(0,0,0,.45)'], 50) }); return; }
      vol(g, capsule(T0, T1, 3 * w, 5.4 * w), C.tails > 1 ? C.side : C.back, 4);
      vol(g, capsule(T1, T2, 5.4 * w, 2), C.tailTip ?? C.dark, 4, { detail: (h) => fur(h, 8, [T1[0] - 9, T1[1] - 9, 18, 18], a, 7, C.tailTip ? FUR : ['rgba(140,80,50,.5)', 'rgba(0,0,0,.4)'], 26) });
    });
  }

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
        if (C.spots) {
          // 매화 무늬
          const q = rng(31), dx = A[0] - D[0], dy = A[1] - D[1];
          for (let i = 0; i < 46; i++) {
            const t = q() * 1.3 - 0.15, x = D[0] + dx * t + (q() - 0.5) * 6, y = D[1] + dy * t + (q() - 0.62) * 25 * B0, z = 1.5 + q() * 1.3;
            h.strokeStyle = C.spots; h.lineWidth = 1.5; h.beginPath(); h.arc(x, y, z, q() * 6, 4 + q() * 6); h.stroke();
          }
        }
        fur(h, 6, [Math.min(A[0], D[0]) - 12, Math.min(A[1], D[1]) - 15, abs(A[0] - D[0]) + 24, 9 + abs(A[1] - D[1])], ang + PI - 0.3, 6, ['rgba(20,8,6,.7)', 'rgba(150,80,40,.5)'], 50);
      },
    });
  });

  // 목과 머리
  const nk = at(20 + p.stretch, 0, 6), hd = [chest[0] + 19 + C.neck[0] + p.head[0], p.head[1], chest[2] + 14 + C.neck[1] + p.head[2]];
  const N = rig.P(nk), N0 = rig.P(chest), H = rig.P(hd);
  rig.add((N[2] + H[2]) / 2 + 1, (g) => vol(g, capsule(N0, H, 11 * B0, (C.neckWidth ?? 7.4) * hs), C.side, 6, {
    line: 'rgba(10,8,14,.3)',
    detail: (h) => { fur(h, 9, [Math.min(N0[0], H[0]) - 12, Math.min(N0[1], H[1]) - 12, abs(N0[0] - H[0]) + 24, abs(N0[1] - H[1]) + 26], Math.atan2(N0[1] - H[1], N0[0] - H[0]), 8, [...FUR, 'rgba(236,200,150,.5)'], 80); },
  }));
  const pt = (f, r, u) => rig.P([hd[0] + f * hs, hd[1] + r * hs, hd[2] + u * hs]);
  const front = rig.facing([1, 0, 0]);
  const ears = [-1, 1].map((s) => ({ s, base: pt(-3, s * 4.6, 4), tip: pt(-5 - (p.jaw || p.wince ? 4 : 0), s * 7.4, (p.wince ? 10 : 16) * C.ear), in: pt(1, s * 5, 5), out: pt(-4, s * 8, 3) }));
  const drawEar = (e) => rig.add(H[2] + 5 + (front > 0 ? -1 : 4) + e.base[2] * 0.02, (g) => {
    if (C.roundEar) {
      const m = mix3(mix3(e.in, e.out, 0.5), e.tip, 0.5), a = Math.atan2(e.tip[1] - e.base[1], e.tip[0] - e.base[0]), l = Math.hypot(e.tip[0] - e.base[0], e.tip[1] - e.base[1]) * 0.62, wd = C.roundEar * hs;
      vol(g, ellipse(m[0], m[1], max(l, wd * 0.9), wd, a), C.back, 2.5);
      if (front > 0) { g.fillStyle = C.earIn ?? '#a8685c'; g.fill(ellipse(m[0], m[1], max(l, wd) * 0.7, wd * 0.5, a)); }
      return;
    }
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
  if (C.horn) for (const s of [-1, 1]) {
    const q = { goat: [[-1, 3, 6], [-3, 5, 15], [-9, 7, 21], [-16, 8, 22]], ram: [[-1, 4, 7], [-8, 8, 12], [-14, 12, 4], [-8, 14, -5], [1, 14, -4], [3, 13, 2]], bull: [[0, 5, 5], [0, 10, 6], [2, 14, 9], [4, 14, 15]] }[C.horn].map(([f, r, u]) => pt(f * C.hornSize, s * r * (C.horn === 'bull' ? C.hornSize : 1), 5 + (u - 5) * C.hornSize));
    rig.add(H[2] + 6.5 + rig.facing([0, s, 0]) * 3, (g) => {
      const seg = 9, path = smooth(q, false);
      if (C.horn === 'bull') { for (let k = 0; k < 3; k++) { vol(g, capsule(q[k], q[k + 1], (3 - k * 0.75) * hs, (2.25 - k * 0.75) * hs), k === 2 ? (C.hornTip ?? C.hornColor) : C.hornColor, 2, { line: 'rgba(20,12,6,.5)' }); } return; }
      stroke(g, path, '#17100c', 6.6 * hs); stroke(g, path, C.hornColor, 5 * hs);
      for (let k = 1; k < seg; k++) { const t = (k / seg) * (q.length - 1), i = Math.floor(t), m = mix3(q[i], q[i + 1], t - i); g.fillStyle = 'rgba(30,18,10,.5)'; g.fill(ellipse(m[0], m[1], 0.8, 2.3 * hs, Math.atan2(q[i + 1][1] - q[i][1], q[i + 1][0] - q[i][0]))); }
      const e = q.at(-1); g.fillStyle = C.hornTip ?? '#efe3c4'; g.fill(ellipse(e[0], e[1], 1.7 * hs, 1.7 * hs));
    });
  }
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
    if (C.beard && front > -0.2) { const b = pt(12 * sn, 0, -8), e = pt(12 * sn - 2, 0, -19); vol(g, capsule(b, e, 2.8, 0.8), C.beard, 2, { line: 'rgba(0,0,0,.4)' }); }
    if (C.disc) {
      if (front > -0.1) { const d = pt(5 + 12 * sn, 0, -3.4), fw = max(0.5, front); vol(g, ellipse(d[0], d[1], 4.8 * hs * fw, 4 * hs), C.nose, 1.8); for (const k of [-1, 1]) { const q = pt(6 + 12 * sn, k * 1.7, -3.2); g.fillStyle = '#5a2a2a'; g.fill(ellipse(q[0], q[1], 0.9, 1.4)); } }
      return;
    }
    const n = pt(6.4 + 12 * sn, 0, -2.8);
    if (front > -0.1) vol(g, ellipse(n[0], n[1], (C.tusk ? 3.6 : 2.3) * hs, (C.tusk ? 3 : 1.9) * hs), C.nose, 1.5, { light: 'rgba(255,255,255,.6)' });
    if (C.tusk) for (const s of [-1, 1]) {
      if (rig.facing([0.6, s, 0]) < -0.35) continue;
      const [a, b, c, d] = [pt(3 + 9 * sn, s * 4, -6), pt(7 + 10 * sn, s * 7.5, -4), pt(8 + 10 * sn, s * 8.5, 1), pt(4 + 10 * sn, s * 8.5, -4 + 9 * C.tusk)];
      stroke(g, smooth([a, b, c, d], false), '#2a1a12', 3.6); stroke(g, smooth([a, b, c, d], false), '#f3e7c8', 2.4);
    }
  });
  if (C.maneFlow) {
    // 목을 따라 흘러내리는 말갈기
    rig.add((N[2] + H[2]) / 2 + 4, (g) => { for (let i = 0; i < 12; i++) { const q = mix3(at(6, 0, 11 * B0), [hd[0] - 1, hd[1], hd[2] + 7 * hs], i / 11), a = rig.P(q), b = rig.P([q[0] - 7, q[1] + 3, q[2] - 9]); vol(g, capsule(a, b, 3, 0.8), C.maneColor, 2, { line: 'rgba(0,0,0,.2)', light: 'rgba(255,220,180,.3)' }); } });
  }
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
const TIGER = { stripe: 'rgba(24,14,12,.88)', ear: 0.5, roundEar: 3.2, snout: 0.45, tail: 1.25 };
export const dhole = beast({});
const NO_GLOW = 'rgba(255,230,180,.12)';
const furry = (light, dark, mid) => [`rgba(${light},.45)`, `rgba(${dark},.45)`, `rgba(${mid},.5)`];
// 작은 동물의 숲
export const rabbit = beast({ back: '#a88a68', side: '#c9ad8a', belly: '#f6eee0', leg: '#c4a682', dark: '#e9dcc8', nose: '#d98a8a', eye: '#2a1414', eyeGlow: NO_GLOW, fur: furry('255,245,225', '110,84,58', '214,188,154'), bulk: 0.9, headSize: 1.12, snout: 0.45, ear: 1.75, roundEar: 2.8, earIn: '#e0a8a0', tall: -13, neck: [-3, 0], tailType: 'puff', ridge: 'rgba(130,100,70,.4)' }, { scale: 1.12, rim: 'rgba(255,240,200,.6)' });
export const rat = beast({ back: '#5e5148', side: '#7f7064', belly: '#c9baa8', leg: '#a8887a', dark: '#c79a8c', nose: '#d98a8a', eye: '#1a0a0a', eyeGlow: NO_GLOW, fur: furry('200,184,168', '40,30,24', '130,114,100'), bulk: 0.82, headSize: 0.94, snout: 1.05, ear: 0.72, roundEar: 4, earIn: '#d09a90', tall: -17, neck: [0, -5], tailType: 'thin', tailColor: '#c99a8e', tail: 1.5, ridge: 'rgba(50,40,32,.5)' }, { scale: 1.12, rim: 'rgba(255,240,200,.5)' });
export const pig = beast({ back: '#c98a80', side: '#e2a89c', belly: '#f4cdc0', leg: '#d89a8e', dark: '#6a4a44', nose: '#d98478', eye: '#2a1414', eyeGlow: NO_GLOW, fur: furry('255,226,216', '150,90,84', '226,170,160'), bulk: 1.26, headSize: 1.16, snout: 0.66, ear: 0.72, tall: -12, neck: [-2, -4], hoof: true, disc: true, tailType: 'thin', tail: 0.42, ridge: 'rgba(180,120,110,.4)' }, { rim: 'rgba(255,236,210,.6)' });
const GOAT = { horn: 'goat', hornSize: 1, hoof: true, tailType: 'puff', snout: 0.82, ear: 0.55, neck: [-3, 7] };
export const goat = beast({ ...GOAT, back: '#cfc6b4', side: '#ece5d6', belly: '#fffaf0', leg: '#ddd3c0', dark: '#4a4038', nose: '#8a6a60', eye: '#d8a83a', eyeGlow: NO_GLOW, fur: furry('255,255,250', '150,138,118', '222,212,194'), bulk: 0.96, headSize: 0.92, tall: -2, hornColor: '#9a8a6c', beard: '#f4eee0', ridge: 'rgba(170,158,138,.4)' }, { rim: 'rgba(255,246,220,.6)' });
export const blackGoat = beast({ ...GOAT, back: '#141218', side: '#2a2730', belly: '#4a4450', leg: '#17151b', dark: '#0a0a0e', nose: '#5a4848', eye: '#ffb03a', eyeGlow: 'rgba(255,160,50,.8)', fur: furry('150,146,170', '4,4,8', '70,66,84'), bulk: 1.2, headSize: 1.12, hornSize: 1.7, hornColor: '#4a4250', hornTip: '#d8c8a8', beard: '#1a181e', mane: 10, maneColor: '#1d1b22', ridge: 'rgba(0,0,0,.6)' }, { scale: 0.88, rim: 'rgba(200,190,255,.7)' });
// 산짐승의 들판
export const boar = beast({ back: '#3a2a22', side: '#5f473a', belly: '#8d7462', leg: '#2f211b', dark: '#1c1310', nose: '#b0807a', eye: '#e8d2a0', eyeGlow: 'rgba(255,220,150,.15)', fur: ['rgba(170,130,100,.45)', 'rgba(20,12,8,.5)', 'rgba(110,80,60,.5)'], bulk: 1.24, headSize: 1.16, snout: 0.95, ear: 0.7, tail: 0.5, tusk: 0.8, mane: 7 });
export const ram = beast({ ...GOAT, horn: 'ram', back: '#7a6148', side: '#9c8060', belly: '#d8c4a4', leg: '#4e3c2c', dark: '#241a14', nose: '#3a2a24', eye: '#f0c050', fur: furry('224,196,160', '56,40,26', '160,132,100'), bulk: 1.16, headSize: 1, tall: 2, hornSize: 1.05, hornColor: '#a08c68', ridge: 'rgba(60,44,30,.6)' });
export const horse = beast({ back: '#4a2616', side: '#7a4426', belly: '#a06a42', leg: '#5a301c', dark: '#1a100c', nose: '#2a1a16', eye: '#ffe0b0', eyeGlow: NO_GLOW, fur: furry('220,150,100', '40,18,8', '140,84,50'), bulk: 1.04, headSize: 0.94, snout: 1.05, ear: 0.6, tall: 14, neck: [0, 18], neckWidth: 7.6, hoof: true, maneFlow: true, maneColor: '#1c120e', tailType: 'flow' }, { scale: 0.84 });
export const bull = beast({ back: '#6e4420', side: '#96622f', belly: '#c49a62', leg: '#5c3a1c', dark: '#1e140e', nose: '#c9988a', eye: '#ffe0b0', eyeGlow: 'rgba(255,150,80,.3)', fur: furry('230,180,120', '60,34,12', '166,112,58'), bulk: 1.38, headSize: 1.2, disc: true, snout: 0.62, ear: 0.45, tall: 1, neck: [-1, -3], hoof: true, horn: 'bull', hornSize: 0.95, hornColor: '#d8c8a4', hornTip: '#3a2c22', tailType: 'thin', tuft: '#2a1a10', tail: 0.9 }, { scale: 0.9 });
export const madBeast = beast({ back: '#2a0f0e', side: '#5a201b', belly: '#8d4a3a', leg: '#220c0b', dark: '#120606', nose: '#c0584a', eye: '#ffdf4a', eyeGlow: 'rgba(255,80,30,.75)', fur: ['rgba(230,110,70,.45)', 'rgba(20,4,4,.6)', 'rgba(150,50,36,.5)'], bulk: 1.34, headSize: 1.3, snout: 0.95, ear: 0.75, tail: 0.6, tusk: 1.6, mane: 17, maneColor: '#8e1f18' }, { scale: 0.88, rim: 'rgba(255,150,90,.8)' });
export const bullKing = beast({ back: '#1d1512', side: '#3a2a22', belly: '#6a4e3c', leg: '#1a120f', dark: '#0c0806', nose: '#8a5a50', eye: '#ff7a2a', eyeGlow: 'rgba(255,110,30,.85)', fur: furry('190,140,100', '8,4,2', '90,64,48'), bulk: 1.56, headSize: 1.34, disc: true, snout: 0.62, ear: 0.45, tall: 2, neck: [-1, -3], hoof: true, horn: 'bull', hornSize: 1.35, hornColor: '#c8b68e', hornTip: '#a02a1a', mane: 13, maneColor: '#120c0a', tailType: 'thin', tuft: '#5a1a10', tail: 0.9 }, { scale: 0.8, rim: 'rgba(255,190,120,.8)' });
// 중소형 맹수의 계곡
export const fox = beast({ back: '#b8501a', side: '#e07a2c', belly: '#fbeedd', leg: '#5a2412', dark: '#26120c', nose: '#160c0a', eye: '#ffd24a', fur: furry('255,190,120', '130,50,12', '236,140,70'), bulk: 0.86, headSize: 0.94, snout: 1.08, ear: 1.25, tail: 1.2, tailTip: '#f4e6d4', ridge: 'rgba(130,50,14,.5)' });
export const wildcat = beast({ back: '#6e5c44', side: '#97805e', belly: '#e2d2b4', leg: '#7a664a', dark: '#3a2c20', nose: '#b06a60', eye: '#b8f060', fur: furry('220,200,160', '60,46,30', '150,128,94'), bulk: 0.88, headSize: 1.02, snout: 0.4, ear: 0.9, tail: 1, tall: -4, stripe: 'rgba(48,34,22,.7)' });
export const lynx = beast({ back: '#8a7a66', side: '#b3a288', belly: '#f0e6d4', leg: '#a08e74', dark: '#5a4a3a', nose: '#b87a6c', eye: '#ffe05a', fur: furry('244,232,208', '88,72,54', '184,166,138'), bulk: 1.04, headSize: 1.12, snout: 0.4, ear: 1.35, tailType: 'puff', tall: 2, spots: 'rgba(70,52,36,.6)', mane: 4, maneColor: '#d8c8ac' });
export const leopard = beast({ back: '#b07a30', side: '#dba450', belly: '#f6e6c4', leg: '#c08c40', dark: '#4a3018', nose: '#a85a50', eye: '#c8f06a', fur: furry('255,220,150', '120,76,24', '230,176,96'), bulk: 1.06, headSize: 1.08, snout: 0.4, ear: 0.5, roundEar: 3, tail: 1.35, spots: 'rgba(34,20,10,.85)', ridge: 'rgba(110,66,20,.5)' });
export const leopardLord = beast({ back: '#8fa0ac', side: '#c8d4da', belly: '#f4fafc', leg: '#a8b6be', dark: '#4a5660', nose: '#7a8a96', eye: '#6af0e0', eyeGlow: 'rgba(90,240,220,.8)', fur: furry('255,255,255', '80,100,114', '206,220,228'), bulk: 1.2, headSize: 1.22, snout: 0.4, ear: 0.5, roundEar: 3, tail: 1.5, spots: 'rgba(24,36,48,.85)', mane: 8, maneColor: '#e8f2f6', ridge: 'rgba(80,100,116,.5)' }, { scale: 0.88, rim: 'rgba(150,240,240,.9)' });
// 대형 맹수의 검은 숲
export const wolf = beast({ back: '#3e434c', side: '#6a717c', belly: '#b8bec6', leg: '#4a505a', dark: '#1c1f26', eye: '#ffd24a', fur: furry('200,210,222', '20,24,32', '120,130,144'), bulk: 1.06, headSize: 1.06, ear: 1.05, tail: 1.1, mane: 6, maneColor: '#4a505a', ridge: 'rgba(28,32,40,.6)' }, { rim: 'rgba(180,205,255,.6)' });
export const panther = beast({ back: '#101218', side: '#23262f', belly: '#3a3e4a', leg: '#15171d', dark: '#08090c', eye: '#aaff5a', eyeGlow: 'rgba(160,255,80,.6)', fur: furry('120,130,160', '2,2,6', '56,62,78'), bulk: 1.08, headSize: 1.08, snout: 0.4, ear: 0.5, roundEar: 3, tail: 1.4, spots: 'rgba(4,4,8,.6)', ridge: 'rgba(0,0,0,.6)' }, { rim: 'rgba(150,180,255,.75)' });
export const bear = beast({ back: '#2c1c14', side: '#4a3022', belly: '#7a5638', leg: '#2e1e16', dark: '#140c08', nose: '#1a100c', eye: '#ffc060', fur: furry('170,120,80', '14,8,4', '100,68,46'), bulk: 1.62, headSize: 1.38, snout: 0.74, ear: 0.5, roundEar: 3.6, tailType: 'puff', tall: -3, neck: [-2, -3], mane: 5, maneColor: '#3a2418' }, { scale: 0.84 });
export const tigerling = beast({ back: '#a45a1a', side: '#d48a34', belly: '#f1e2c4', leg: '#b9702a', dark: '#4a2612', eye: '#c8f06a', fur: ['rgba(255,200,120,.45)', 'rgba(120,60,16,.4)', 'rgba(230,150,70,.5)'], bulk: 1.16, headSize: 1.22, ridge: 'rgba(90,40,10,.5)', ...TIGER }, { scale: 0.93 });
export const whiteTiger = beast({ back: '#c4c0b8', side: '#ece8de', belly: '#ffffff', leg: '#d4cec2', dark: '#8a8478', nose: '#d08a80', eye: '#7ad0ff', fur: furry('255,255,255', '130,124,112', '216,210,198'), bulk: 1.2, headSize: 1.24, ridge: 'rgba(130,124,112,.4)', ...TIGER, stripe: 'rgba(40,36,34,.8)' }, { scale: 0.92, rim: 'rgba(210,230,255,.7)' });
export const alphaWolf = beast({ back: '#14161e', side: '#2b2f3c', belly: '#5a6072', leg: '#181a22', dark: '#0a0b10', eye: '#ff5a3a', eyeGlow: 'rgba(255,80,50,.8)', fur: furry('160,176,214', '2,2,8', '70,78,98'), bulk: 1.24, headSize: 1.2, ear: 1.1, tail: 1.3, mane: 15, maneColor: '#1c2030', ridge: 'rgba(0,0,0,.6)' }, { scale: 0.92, rim: 'rgba(160,190,255,.85)' });
export const sangun = beast({ back: '#a4420f', side: '#e07a20', belly: '#fff0d0', leg: '#b8561a', dark: '#3a160a', nose: '#c0605a', eye: '#ffe86a', eyeGlow: 'rgba(255,210,70,.85)', fur: furry('255,210,130', '110,36,6', '240,140,60'), bulk: 1.4, headSize: 1.46, mane: 10, maneColor: '#f4e2c0', ridge: 'rgba(90,30,6,.6)', ...TIGER, stripe: 'rgba(18,8,6,.92)' }, { scale: 0.86, rim: 'rgba(255,205,130,.9)' });
// 귀곡의 숲과 지옥문
const FOXY = { snout: 1.05, ear: 1.35, tail: 1.35, tails: 9 };
export const gumiho = beast({ back: '#c8b8c4', side: '#f0e6ec', belly: '#ffffff', leg: '#9a4a5a', dark: '#6a2436', nose: '#3a1420', eye: '#ff5a8a', eyeGlow: 'rgba(255,90,150,.7)', fur: furry('255,255,255', '150,110,130', '232,214,224'), bulk: 0.94, headSize: 1, tailTip: '#e07a92', ridge: 'rgba(180,140,160,.4)', ...FOXY }, { scale: 0.92, rim: 'rgba(255,170,210,.85)' });
export const elderFox = beast({ back: '#c8862a', side: '#f0b84a', belly: '#fff4d4', leg: '#a83a24', dark: '#5a1414', nose: '#3a100c', eye: '#ff3a5a', eyeGlow: 'rgba(255,60,90,.9)', fur: furry('255,244,190', '150,84,20', '250,204,110'), bulk: 1.06, headSize: 1.12, tailTip: '#ff6a3a', mane: 8, maneColor: '#ffe6a0', ridge: 'rgba(160,90,20,.5)', ...FOXY, tail: 1.6 }, { scale: 0.86, rim: 'rgba(255,220,130,.95)' });
export const fiend = beast({ back: '#1c1624', side: '#38304a', belly: '#6a4a5e', leg: '#1b1522', dark: '#0d0a12', nose: '#0a0608', eye: '#ff4040', eyeGlow: 'rgba(255,60,60,.6)', fur: ['rgba(130,110,170,.4)', 'rgba(6,4,14,.6)', 'rgba(80,60,110,.5)'], bulk: 1.14, headSize: 1.1, ear: 1.15, mane: 13, maneColor: '#5b2338', tail: 1.15, ridge: 'rgba(90,20,40,.7)' }, { scale: 0.95, rim: 'rgba(190,150,255,.6)' });
