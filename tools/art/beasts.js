import { joint, sin, cos, PI, abs, max, stroke, smooth, ellipse, glow } from './paint.js';
import { renderOrganic, hex, mixc, ss, noise, clamp } from './organic.js';

/** 실제 골격을 따르는 짐승들. 어깨와 엉덩이의 근육이 몸통과 한 덩어리로 이어지고, 털이 결을 따라 눕는다 */
const add = (a, b) => a.map((v, i) => v + b[i]);
const mid = (a, b, t) => a.map((v, i) => v + (b[i] - a[i]) * t);

/**
 * 네발짐승의 움직임. 발과 등뼈의 위치만 정하고 생김새는 각 짐승이 맡는다.
 * S: { h 등 높이, front/back 발의 앞뒤 위치, wide 발 너비, stride 보폭, lift 발 드는 높이, bound 뛰는 높이, body 몸통 반지름, hop 두 발을 모아 뛴다 }
 */
function motion(S, { name, i, t, phase }) {
  const stand = [[S.front + 1.5, -S.wide], [S.front - 1, S.wide], [S.back + 1.5, -S.wide], [S.back - 1.5, S.wide]].map(([f, r]) => [f, r, 0]);
  const b = { h: S.h, shift: 0, bend: 0, stretch: 0, head: [0, 0, 0], nod: 0, jaw: 0, tail: 0, ear: 0, feet: stand, toe: [0, 0, 0, 0], roll: 0, drop: 0, wince: false, breath: 0 };
  if (name === 'idle') { const s = sin(phase); return { ...b, h: S.h + s * 0.35, breath: s, head: [0, 0, s * 0.8], tail: s, ear: i === 2 ? 0.5 : 0 }; }
  if (name === 'walk') {
    // 앞다리로 땅을 당기고 뒷다리로 민다. 등이 굽었다 펴지며 속도가 붙는다
    const gait = (o, f0, r) => { const a = phase + o; return [f0 + S.stride * cos(a), r, max(0, -sin(a)) * S.lift]; }, d = S.hop ? 0.15 : 0.6;
    const air = S.hop ? max(0, sin(phase + 0.5)) : (1 + sin(phase * 1 + 0.6)) / 2;
    return {
      ...b, h: S.h + S.bound * air, bend: cos(phase + 0.35) * S.flex, stretch: cos(phase + 0.35) * S.flex * 14, head: [2, 0, -1 + sin(phase + 1) * 1.2], nod: -0.1 + sin(phase + 1) * 0.06, tail: cos(phase), ear: 0.6 + air * 0.4,
      feet: [gait(0, S.front + 1, -S.wide), gait(d, S.front + 1, S.wide), gait(PI + 0.25, S.back, -S.wide), gait(PI + 0.25 + d, S.back, S.wide)].map((f) => [f[0], f[1], f[2] + (S.hop ? air * S.bound * 0.75 : 0)]),
      toe: [0, d, PI + 0.25, PI + 0.25 + d].map((o) => -max(0, -sin(phase + o)) * 0.9),
    };
  }
  if (name === 'attack') {
    if (i < 3) { const k = [0.5, 0.85, 1][i]; return { ...b, h: S.h * (1 - 0.2 * k), shift: -6 * k, bend: -0.22 * k * S.lunge, head: [-3 * k, 0, -2 * k], nod: -0.1 * k, jaw: 0.35 * k, ear: k, tail: 1.2 * k, feet: stand.map(([f, r, u], n) => [f + (n < 2 ? 4 : 1) * k, r * (1 + 0.12 * k), u]) }; }
    const k = [1, 0.75, 0.3][i - 3];
    return { ...b, h: S.h * (1 + 0.14 * k * S.lunge), shift: 12 * k, bend: 0.3 * k * S.lunge, stretch: 4 * k, head: [4 * k, 0, 0], nod: S.gore ? 0.35 * k : -0.12 * k, jaw: [1, 0.35, 0.1][i - 3], ear: 1, tail: -k, toe: [-0.8 * k * S.lunge, -0.8 * k * S.lunge, 0, 0], feet: [[S.front + 10 * k, -S.wide, 13 * k * S.lunge], [S.front + 8 * k, S.wide * 1.1, 9 * k * S.lunge], [S.back - 7 * k, -S.wide, 0], [S.back - 4 * k, S.wide, 0]] };
  }
  if (name === 'hit') return { ...b, h: S.h * 0.94, shift: -5 + i * 2, bend: 0.1, head: [-4, 3 - i, 2], nod: 0.3, jaw: 0.5, ear: 1, tail: -1.2, wince: true, feet: stand };
  // 다리가 풀리며 옆으로 눕는다
  const e = ss(0, 0.85, t);
  return { ...b, h: S.h * (1 - 0.18 * ss(0, 0.4, t) * (1 - e)), roll: e * 1.42, drop: -(S.h - S.body * 0.95) * e, head: [-1 * e, 0, -3 * e], nod: -0.25 * e, jaw: 0.25 * e, ear: e, tail: 0.6 * e, wince: t > 0.35, feet: stand.map(([f, r, u], n) => [f + (n < 2 ? 3 : -3) * e, r * (1 - 0.4 * e), u + 5 * e]) };
}
function settle(body, m, S) {
  body.tilt = { pitch: 0, roll: m.roll, pivot: m.h, off: [m.shift, m.roll * S.body * 0.25, m.drop] };
}
/** 허리를 축으로 앞뒤가 굽는 등뼈 위의 점 */
const spine = (m) => (f, r, u) => { const a = m.bend * (f / 16); return [f * cos(a) + (f > 0 ? 1 : -1) * m.stretch * abs(f / 16) * 0.6, r, m.h + u + f * sin(a) * 0.9 - abs(f / 16) * m.stretch * 0.12]; };
/** 머리의 자리와 숙인 각도에 맞춘 점 */
const headAt = (c, a, k = 1) => (f, r, u) => [c[0] + (f * cos(a) - u * sin(a)) * k, c[1] + r * k, c[2] + (f * sin(a) + u * cos(a)) * k];

/** 눈: 젖은 눈알과 눈꺼풀, 빛 한 점 */
function eye(body, H, p, r, o) {
  const s = p[1] > 0 ? 1 : -1, c = H(...p);
  body.mark([c], (g, [q], nz) => {
    const w = r * max(0.45, nz + 0.25);
    if (o.shut) { stroke(g, smooth([[q[0] - w * 1.1, q[1] - 0.2], [q[0], q[1] + r * 0.55], [q[0] + w * 1.1, q[1] - 0.2]], false), o.rim, 0.9); return; }
    g.fillStyle = o.rim; g.fill(ellipse(q[0], q[1], w * 1.35, r * 1.2));
    g.fillStyle = o.iris; g.fill(ellipse(q[0], q[1] + 0.05, w, r * 0.92));
    g.fillStyle = '#0a0606'; g.fill(ellipse(q[0], q[1], w * (o.pupil ?? 0.6), r * 0.72));
    g.fillStyle = 'rgba(255,255,255,.95)'; g.fill(ellipse(q[0] - w * 0.35, q[1] - r * 0.4, r * 0.27, r * 0.27));
    if (o.brow) stroke(g, poly2([q[0] - w * 1.5, q[1] - r * 1.05], [q[0] + w * 1.4, q[1] - r * 1.0]), o.rim, 0.8);
  }, { normal: [H(o.look?.[0] ?? 0.55, s, 0.25)[0] - H(0, 0, 0)[0], s, 0.25], slack: 2.6 });
}
const poly2 = (a, b) => { const p = new Path2D(); p.moveTo(...a); p.lineTo(...b); return p; };
const line = (body, pts, color, w, normal, slack = 2, top) => body.mark(pts, (g, q) => stroke(g, smooth(q, false), color, w), { normal, slack, top });
const beast = (pose, more = {}) => ({ pose, render: renderOrganic, rim: 'rgba(255,226,180,.32)', ...more });

// ---------- 토끼 ----------
const HARE = { h: 15, front: 9, back: -8, wide: 4.4, stride: 11, lift: 5, bound: 9, flex: 0.5, body: 10, lunge: 0.9, hop: true };
const hareFur = (() => {
  const back = hex('#8d7052'), side = hex('#b99a74'), belly = hex('#f1e7d6');
  return (s) => {
    const a = abs(s.ang) / PI, n = noise(s.u * 26, s.ang * 5) - 0.5, tick = noise(s.u * 60, s.ang * 14);
    return mixc(mixc(mixc(back, side, ss(0.05, 0.5, a + n * 0.16)), belly, ss(0.66, 0.84, a + n * 0.1)), hex('#4e3a2a'), tick > 0.72 ? 0.22 * (1 - a) : 0);
  };
})();
function hare(body, info) {
  const S = HARE, m = motion(S, info), at = spine(m), cream = hex('#efe4d2'), tan = hex('#b5956f'), paw = hex('#e2d3bc');
  settle(body, m, S);
  const coat = (n, len, more) => [{ n, len, flow: -1, tint: 0.26, w: 0.7, ...more }];
  const b = m.breath * 0.25;
  // 둥글게 솟은 엉덩이와 굽은 등, 가는 가슴
  body.blob(at(-8, 0, -1), [12, 9.6 + b, 10.8 + b], hareFur, { uv: [0, 0.5], k: 7, fur: coat(620, 4.6) });
  body.blob(at(2, 0, -1.6), [11, 7.8, 8.4 + b], hareFur, { uv: [0.3, 0.8], k: 7, fur: coat(420, 4.4) });
  body.blob(at(10, 0, -1.4), [6.6, 6.6, 7.4], (s) => mixc(hareFur(s), cream, ss(0.55, 0.8, abs(s.ang) / PI)), { uv: [0.7, 1], k: 6, fur: coat(260, 4) });
  [0, 1].forEach((n) => {
    // 앞다리는 가늘고 짧다
    const s = n ? 1 : -1, ft = m.feet[n], top = at(9.5, s * 4, -3), [el, an] = joint(top, [ft[0] - 0.5, ft[1] * 0.75, ft[2] + 1.8], 6.4, 6.6, [-1, 0, 0]);
    body.tube(top, el, 3.6, 2.5, tan, { k: 4, group: 'body', fur: coat(60, 2.6) }).tube(el, an, 2.3, 1.7, tan, { k: 2.5, fur: coat(50, 2) }).tube(an, [an[0] + 2.6, an[1], an[2] - 0.4], 1.9, 1.7, paw, { k: 2, fur: coat(24, 1.6, { flow: 1 }) });
  });
  [2, 3].forEach((n) => {
    // 뒷다리는 접힌 허벅지와 길쭉한 발
    const s = n === 3 ? 1 : -1, ft = m.feet[n], hip = at(-8, s * 5.4, -1), push = clamp((-ft[0] + S.back) / 11);
    const heel = [ft[0] - 4.5 + push * 1.5, ft[1] * 1.45, ft[2] + 2 + push * 4], [kn, hl] = joint(hip, heel, 9, 9.4, [1, s * 0.35, 0.15]);
    body.tube(hip, kn, 7.4, 4.9, hareFur, { k: 5, uv: [0.1, 0.4], wide: 0.72, fur: coat(230, 3.8) }).tube(kn, hl, 3.8, 2, tan, { k: 3.4, fur: coat(70, 2.4) });
    body.tube(hl, [hl[0] + 8.6, hl[1] + s * 0.4, max(1.8, ft[2] + 1.6 - push * 3)], 2, 2.3, paw, { k: 2.4, fur: coat(70, 1.8, { flow: 1 }) });
  });
  body.blob(at(-20, 0, 2.5), [4, 4, 4.4], hex('#fbf6ec'), { k: 2, group: 'body', fur: [{ n: 190, len: 4.6, flow: [-1, 0, 0.35], lift: 1.1, tint: 0.12, w: 0.8 }] });

  const hd = add(at(15, 0, 6.5), m.head), H = headAt(hd, m.nod - 0.12, 1.04), ax = [cos(m.nod - 0.12), 0, sin(m.nod - 0.12)];
  body.tube(at(9.5, 0, 1.5), H(-2, 0, -1), 6.4, 5.2, hareFur, { k: 5, uv: [0.75, 1], fur: coat(170, 3.6) });
  const face = (s) => mixc(hareFur(s), cream, ss(0.62, 0.8, abs(s.ang) / PI));
  body.blob(H(0, 0, 0), [7, 5.8, 6], face, { axis: ax, k: 4, uv: [0.6, 0.9], fur: coat(230, 2.8, { mess: 0.35 }) });
  body.blob(H(5.2, 0, -1.5), [4.3, 3.7, 3.6], (s) => mixc(mixc(tan, cream, 0.35), cream, ss(0.35, 0.6, abs(s.ang) / PI)), { axis: ax, k: 3.6, fur: coat(110, 1.9, { mess: 0.3 }) });
  for (const s of [-1, 1]) {
    body.blob(H(1.8, s * 3.6, -2.4), [3.6, 2.6, 3.2], mixc(tan, cream, 0.45), { k: 3, fur: coat(70, 2.6) });
    // 귀: 얇은 잎사귀처럼 서고, 달릴 때는 뒤로 눕는다
    const bk = m.ear, e0 = H(-2.6, s * 2.5, 4.4), e1 = H(-5.2 - bk * 6, s * (4 + (s > 0 ? 0.6 : 0)), 13 - bk * 3.4), e2 = H(-8.4 - bk * 11, s * 5, 22 - bk * 8.5);
    const ear = (x) => mixc(mixc(hareFur({ ...x, ang: 0.8 }), hex('#d99a90'), ss(0.62, 0.35, abs(x.ang) / PI)), hex('#3c2a20'), ss(0.78, 1, x.u) * 0.6);
    body.tube(e0, e1, 1.8, 3, ear, { group: `ear${s}`, k: 3, wide: 0.42, ref: [1, s * 0.5, 0.2], uv: [0, 0.5], fur: [{ n: 40, len: 1.8, flow: 1, tint: 0.2, arc: [PI, 1.6] }] });
    body.tube(e1, e2, 3, 0.9, ear, { group: `ear${s}`, k: 3, wide: 0.42, ref: [1, s * 0.5, 0.2], uv: [0.5, 1], fur: [{ n: 50, len: 1.8, flow: 1, tint: 0.2, arc: [PI, 1.6] }] });
    body.mark([H(3.4, s * 4.9, 1.1)], (g, [q], nz) => { g.fillStyle = 'rgba(244,234,216,.75)'; g.fill(ellipse(q[0], q[1], 2.5 * max(0.4, nz), 2.2)); }, { normal: [0.45, s, 0.2], slack: 2.8 });
    eye(body, H, [3.5, s * 5.1, 1.2], 1.55, { iris: '#4a2a1a', rim: '#1c100c', pupil: 0.72, shut: m.wince });
    for (const u of [-0.6, 0.3]) line(body, [H(7.6, s * 2.2, -1.8), H(8, s * 6.5, -1.6 + u * 2), H(6.6, s * 9.4, -2.4 + u * 3)], 'rgba(255,250,240,.55)', 0.32, [0.7, s * 0.6, 0], 30, true);
  }
  body.mark([H(9.4, 0, -0.5)], (g, [q]) => { g.fillStyle = '#c9787a'; g.fill(ellipse(q[0], q[1], 1.3, 0.95)); g.fillStyle = 'rgba(70,24,26,.7)'; g.fill(ellipse(q[0], q[1] + 0.45, 0.7, 0.3)); }, { normal: [1, 0, 0.2], slack: 2.5 });
  line(body, [H(9.2, 0, -1.3), H(8.9, 0, -2.6), H(8, 1, -3.1)], 'rgba(80,44,36,.65)', 0.5, [1, 0, -0.1]);
}
export const rabbit = beast(hare, { scale: 1.36 });

// ---------- 멧돼지 ----------
const BOAR = { h: 24, front: 13, back: -15, wide: 5.2, stride: 14, lift: 7, bound: 3, flex: 0.16, body: 13, lunge: 0.45, gore: true };
const boarHide = (...colors) => {
  const [back, side, belly, leg] = colors.map(hex);
  const f = (s) => { const a = abs(s.ang) / PI, n = noise(s.u * 22, s.ang * 6) - 0.5; return mixc(mixc(back, side, ss(0.06, 0.46, a + n * 0.22)), belly, ss(0.72, 0.95, a + n * 0.1) * 0.6); };
  f.leg = (s) => mixc(f({ ...s, ang: 1.3 }), leg, ss(0.1, 0.8, s.u)); f.dark = leg;
  return f;
};
const boarOf = (K) => (body, info) => {
  const boarHide = K.hide;
  const S = BOAR, m = motion(S, info), at = spine(m), hoof = hex('#1a1412');
  settle(body, m, S);
  const coat = (n, len, more) => [{ n, len, flow: -1, tint: 0.36, w: 0.72, lift: 0.36, ...more }];
  const b = m.breath * 0.3;
  // 어깨가 가장 높고 엉덩이로 갈수록 낮아진다. 가슴은 깊고 허리는 짧다
  body.blob(at(-13, 0, 0), [12, 9.4 + b, 11.4], boarHide, { uv: [0, 0.4], k: 8, fur: coat(420, 5) });
  body.blob(at(0, 0, 0.4), [14, 10.4 + b, 12.4 + b], boarHide, { uv: [0.25, 0.75], k: 8, fur: coat(480, 5.2) });
  body.blob(at(12, 0, 1.8), [11.5, 10, 13.8], boarHide, { uv: [0.6, 1], k: 8, fur: coat(440, 5.4) });
  // 등줄기를 따라 선 억센 갈기
  body.tube(at(-15, 0, 9.4), at(13, 0, 14.2), 1.6, 2.4, hex(K.mane), { k: 5, uv: [0, 1], fur: [{ n: 330, len: K.maneL + m.jaw * 2.4, flow: -0.7, lift: 1.25, color: K.maneC && hex(K.maneC), arc: [0, 0.7], tint: 0.5, w: 0.95, mess: 0.3, fall: 0, droop: 0.05, over: 2 }] });
  [0, 1, 2, 3].forEach((n) => {
    const s = n % 2 ? 1 : -1, ft = m.feet[n], front = n < 2, toe = m.toe[n];
    const top = front ? at(12, s * 5.2, -2) : at(-13.5, s * 5, -1), an = [ft[0] + toe * 3.4, ft[1], ft[2] + 6.2 - toe * 1.2];
    const [k, w] = joint(top, an, front ? 9.6 : 10.4, front ? 9 : 9.4, front ? [-1, 0, 0] : [1, s * 0.15, 0]);
    body.tube(top, k, front ? 6.6 : 7.6, front ? 4.2 : 4.6, boarHide, { k: 6, uv: [0.3, 0.6], wide: 0.8, fur: coat(170, 4.4) });
    body.tube(k, w, front ? 4 : 4.2, 2.3, boarHide.leg, { k: 4, fur: coat(90, 3, { flow: 1 }) });
    body.tube(w, [ft[0] + 0.6, ft[1], ft[2] + 2.8], 2.1, 2.2, boarHide.dark, { k: 2, fur: coat(40, 2, { flow: 1 }) });
    for (const q of [-0.9, 0.9]) body.tube([ft[0] + 0.8, ft[1] + q, ft[2] + 2.6], [ft[0] + 2.2, ft[1] + q, ft[2] + 0.9], 1.5, 1.1, hoof, { group: `hoof${n}`, k: 0.8 });
  });
  const t0 = at(-24, 0, 4), t1 = at(-28, m.tail * 1.5, 0), t2 = at(-29, m.tail * 3, -6);
  body.tube(t0, t1, 1.7, 1.1, boarHide.dark, { k: 2 }).tube(t1, t2, 1.1, 0.9, boarHide.dark, { k: 2, fur: [{ n: 70, len: 5, flow: 1, lift: 0.3, tint: 0.4, w: 0.8, span: [0.5, 1] }] });

  // 쐐기처럼 긴 머리가 목 없이 어깨에서 바로 이어진다
  const a = m.nod - 0.3, hd = add(at(24.5, 0, 2.6), m.head), H = headAt(hd, a, 1.12), ax = [cos(a), 0, sin(a)];
  const face = (s) => mixc(boarHide(s), hex(K.face), 0.45);
  body.tube(at(13, 0, 2), H(-1, 0, 0.5), 11.6, 8, boarHide, { k: 7, uv: [0.8, 1], fur: coat(260, 5.4) });
  body.blob(H(0, 0, 0), [8.4, 6.7, 7.4], face, { axis: ax, k: 5, uv: [0.5, 0.8], fur: coat(200, 3.4) });
  body.tube(H(4, 0, -0.6), H(14.5, 0, -1.8), 5.4, 3.1, (s) => mixc(face(s), hex('#8d6f5c'), ss(0.4, 1, s.t) * 0.6), { k: 5, uv: [0.7, 1], fur: coat(120, 2.2) });
  body.tube(H(3, 0, -4.4), H(12, 0, -4.6 - m.jaw * 3.4), 3.9, 1.9, (s) => mixc(face(s), hex('#7a6250'), 0.35), { group: 'jaw', k: 2, fur: coat(70, 2.4) });
  body.blob(H(15.2, 0, -1.7), [1.5, 3.1, 2.7], [...hex('#b07c70'), 0.18], { axis: ax, group: 'snout', k: 1 });
  body.mark([H(16.7, -1.15, -1.6), H(16.7, 1.15, -1.6)], (g, q) => { g.fillStyle = '#2a1412'; for (const p of q) g.fill(ellipse(p[0], p[1], 0.62, 0.8)); }, { normal: ax, slack: 2 });
  for (const s of [-1, 1]) {
    const e0 = H(-3.2, s * 4.2, 4.8), e1 = H(-4.6 - m.ear * 3, s * 7.4, 12 - m.ear * 3);
    body.tube(e0, mid(e0, e1, 0.55), 1.6, 2.5, (x) => mixc(boarHide.dark, hex('#6a4a3c'), ss(0.45, 0.2, abs(x.ang) / PI) * 0.6), { group: `ear${s}`, wide: 0.45, ref: [1, s * 0.6, 0], k: 2, fur: coat(50, 3, { flow: 1, arc: [PI, 1.8] }) });
    body.tube(mid(e0, e1, 0.55), e1, 2.5, 0.5, boarHide.dark, { group: `ear${s}`, wide: 0.45, ref: [1, s * 0.6, 0], k: 2, fur: coat(40, 3, { flow: 1, arc: [PI, 1.8] }) });
    // 윗입술을 밀고 올라온 엄니
    const z = K.tusk, ivory = (x) => [...mixc(hex('#c8b48c'), hex('#fbf3dc'), clamp(x.u)), 0.35];
    const q = [H(9.8, s * 2.8, -3.4), H(9.8 + 1.4 * z, s * (2.8 + 2 * z), -3.4 + 0.8 * z), H(9.8 + 1.2 * z, s * (2.8 + 2.7 * z), -3.4 + 4 * z), H(9.8 - 0.2 * z, s * (2.8 + 2.4 * z), -3.4 + 6.4 * z)];
    for (let i = 0; i < 3; i++) body.tube(q[i], q[i + 1], (1.05 - i * 0.28) * z ** 0.6, (0.78 - i * 0.28) * z ** 0.6, ivory, { group: `tusk${s}`, k: 0.8, uv: [i / 3, (i + 1) / 3] });
    eye(body, H, [4.6, s * 4.9, 2.7], 1.3, { iris: K.eye, rim: '#120a08', pupil: 0.5, shut: m.wince, brow: true });
    if (K.glow && !m.wince && body.dirv([cos(a), s * 0.8, sin(a)])[2] > 0.12) body.light(H(5, s * 5, 2.7), (g, x, y) => glow(g, x, y, 4.4, K.glow));
  }
};
export { add, mid, motion, settle, spine, headAt, eye, line, beast, stripes };
export const boar = beast(boarOf({ hide: boarHide('#45332a', '#8f6f54', '#a08468', '#33261f'), face: '#6a4f3d', mane: '#241a15', maneL: 7.5, tusk: 1, eye: '#a8642a' }), { scale: 1.06 });
/** 피 냄새에 미친 큰 멧돼지. 붉은 갈기가 서고 엄니가 눈까지 휘어 올라온다 */
export const madBeast = beast(boarOf({ hide: boarHide('#2e100e', '#6e281f', '#8d4a3a', '#220c0b'), face: '#4a1c16', mane: '#5a1410', maneC: '#5e1712', maneL: 13, tusk: 1.75, eye: '#ffdf4a', glow: 'rgba(255,90,30,.7)' }), { scale: 1.12, rim: 'rgba(255,150,90,.55)' });

// ---------- 호랑이 ----------
const TIGER = { h: 25.5, front: 15, back: -16, wide: 4.8, stride: 18, lift: 9, bound: 5, flex: 0.3, body: 11, lunge: 1 };
/** 등에서 배로 흘러내리며 끝이 뾰족해지는 줄무늬. 짝수 줄은 짧게 갈라진다 */
const stripes = (u, ang, n, reach = 0.62, off = 0) => {
  const a = abs(ang) / PI, side = ang > 0 ? 3.1 : 7.7, w = noise(a * 5 + side + off, u * n * 0.35) - 0.5, q = u * n + w * 1.25 + a * 0.8 + off, i = Math.floor(q), f = abs(q - i - 0.5) * 2;
  const long = i % 2 ? 1 : 0.72, wid = 0.44 * (1 - ss(reach * long * 0.45, reach * long, a)) * (0.75 + 0.5 * noise(i * 3.7 + side, a * 7));
  return ss(wid + 0.12, wid - 0.06, f) * (a < reach * long ? 1 : 0);
};
const tigerSkin = ({ back, side, white, ink }) => {
  const plain = (s) => { const a = abs(s.ang) / PI, n = noise(s.u * 18, s.ang * 5) - 0.5; return mixc(mixc(back, side, ss(0.04, 0.4, a + n * 0.16)), white, ss(0.66, 0.86, a + n * 0.12)); };
  const trunk = (s) => mixc(plain(s), ink, stripes(s.u, s.ang, 11) * 0.94);
  const leg = (n, off) => (s) => { const c = mixc(mixc(side, white, ss(0.75, 1, s.u) * 0.4), white, ss(0.7, 1, abs(s.ang) / PI) * 0.3), q = s.u * n + off + noise(s.ang * 1.3 + off, s.u * 3) * 0.7, f = abs(q - Math.floor(q) - 0.5) * 2; return mixc(c, ink, ss(0.4, 0.24, f) * (1 - ss(0.62, 0.8, s.u)) * 0.9); };
  return { plain, trunk, leg, back, side, white, ink };
};
function tigerBody(K) {
  const skin = tigerSkin(K);
  return (body, info) => {
    const S = TIGER, m = motion(S, info), at = spine(m), b = m.breath * 0.3;
    settle(body, m, S);
    const coat = (n, len, more) => [{ n, len, flow: -1, tint: 0.2, w: 0.66, lift: 0.22, mess: 0.35, ...more }];
    // 처진 허리, 솟은 어깨뼈, 탄탄한 엉덩이
    body.blob(at(-15, 0, 0.4), [11.4, 8.2, 9.8], skin.trunk, { uv: [0, 0.36], k: 8, fur: coat(360, 3) });
    body.blob(at(-1, 0, -0.4), [15, 8.2 + b, 9.2 + b], skin.trunk, { uv: [0.2, 0.74], k: 8, fur: coat(460, 3.2) });
    body.blob(at(13.5, 0, 0.4), [10.6, 8.8, 10.8], skin.trunk, { uv: [0.62, 1], k: 8, fur: coat(380, 3.4) });
    [0, 1, 2, 3].forEach((n) => {
      const s = n % 2 ? 1 : -1, ft = m.feet[n], front = n < 2, toe = m.toe[n];
      if (front) {
        const top = at(13.5, s * 5.6, 1), wr = [ft[0] - 1 + toe * 2.4, ft[1], ft[2] + 4.6 - toe], [el, an] = joint(top, wr, 12, 11.6, [-1, s * 0.1, 0]);
        body.tube(top, el, 6.4, 4.4, skin.leg(2.4, n), { k: 6, wide: 0.78, uv: [0, 0.45], fur: coat(150, 2.8) }).tube(el, an, 4.2, 3, skin.leg(5, n + 0.4), { k: 4, uv: [0.2, 0.85], fur: coat(120, 2.2, { flow: 1 }) });
        paw(an, ft, toe, n);
      } else {
        const hip = at(-15.5, s * 4.6, 0.6), hk = [ft[0] - 4.4 + toe * 2.6, ft[1], ft[2] + 8.4 - toe * 2], [kn, an] = joint(hip, hk, 12, 11, [1, s * 0.18, 0.1]);
        body.tube(hip, kn, 8, 5, skin.leg(3, n), { k: 7, wide: 0.78, uv: [0, 0.5], fur: coat(210, 3) }).tube(kn, an, 4.5, 2.6, skin.leg(4, n + 0.7), { k: 4, uv: [0.25, 0.8], fur: coat(90, 2.4, { flow: 1 }) });
        body.tube(an, [ft[0] - 0.6, ft[1], ft[2] + 2.6], 2.5, 2.4, skin.leg(3, n), { k: 2.6, uv: [0.6, 1], fur: coat(50, 2, { flow: 1 }) });
        paw([ft[0] - 0.6, ft[1], ft[2] + 2.6], ft, toe, n);
      }
    });
    function paw(an, ft, toe, n) {
      const c = [ft[0] + 2, ft[1], max(2.1, ft[2] + 2.1)];
      body.tube(an, c, 2.7, 2.9, mixc(skin.side, skin.white, 0.45), { k: 3, wide: 1.12, fur: coat(40, 1.6, { flow: 1 }) });
      for (const q of [-1.6, 0, 1.6]) body.blob([c[0] + 2.1 - abs(q) * 0.25, c[1] + q, c[2] - 0.5], [1.7, 1.15, 1.5], mixc(skin.side, skin.white, 0.6), { k: 0.9, group: `toe${n}` });
    }
    // 끝이 살짝 말린 긴 꼬리
    const w = m.tail, T = [at(-24, 0, 4), at(-31, w * 1, 1), at(-37, w * 2.4, -4 + abs(w)), at(-43, w * 3.4, -5 + abs(w) * 2), at(-47, w * 4, 0 + abs(w) * 3)];
    const ring = (s) => { const q = s.u * 8, f = abs(q - Math.floor(q) - 0.5) * 2; return mixc(mixc(skin.back, skin.white, ss(0.55, 0.9, abs(s.ang) / PI) * 0.7), skin.ink, s.u > 0.88 ? 1 : ss(0.5, 0.36, f)); };
    for (let i = 0; i < 4; i++) body.tube(T[i], T[i + 1], 2.7 - i * 0.22, 2.48 - i * 0.22, ring, { group: 'tail', k: 3, uv: [i / 4, (i + 1) / 4], fur: coat(80, 2.4, { flow: 1, lift: 0.4 }) });

    // 크고 둥근 머리, 짧은 주둥이, 볼을 덮은 흰 갈기
    const a = m.nod - 0.12, hd = add(at(26, 0, 7.4), m.head), H = headAt(hd, a, 1.06), ax = [cos(a), 0, sin(a)];
    body.tube(at(15, 0, 2.6), H(-2, 0, -0.5), 9.2, 7, skin.trunk, { k: 7, uv: [0.86, 1.1], fur: coat(230, 3.6) });
    const brow = (s) => { const x = abs(s.ang) / PI, f = abs((s.u * 7.5 + x * 1.6) % 1 - 0.5) * 2; return mixc(mixc(skin.plain({ ...s, ang: s.ang * 0.9 }), skin.white, ss(0.86, 1, s.u) * 0.3), skin.ink, ss(0.42, 0.24, f) * (1 - ss(0.25, 0.4, x)) * (1 - ss(0.86, 0.95, s.u)) * 0.9); };
    body.blob(H(0, 0, 0), [7.4, 7, 6.8], brow, { axis: ax, k: 4, uv: [0, 1], fur: coat(200, 2.2) });
    body.tube(H(4.6, 0, 0.6), H(8, 0, -0.4), 3, 2.3, mixc(skin.side, skin.back, 0.3), { k: 3.4, fur: coat(40, 1.2) });
    for (const s of [-1, 1]) {
      body.blob(H(7.6, s * 1.5, -2.3), [2.7, 2.3, 2.1], skin.white, { axis: ax, k: 2.4, fur: coat(36, 1.4) });
      const ruff = (x) => mixc(mixc(skin.side, skin.white, 0.72), skin.ink, ss(0.45, 0.25, abs((x.u * 3.2 + abs(x.ang) * 0.35) % 1 - 0.5) * 2) * 0.75);
      body.blob(H(-0.6, s * 5.2, -2.2), [4.2, 2.8, 4.8], ruff, { k: 3.4, fur: [{ n: 150, len: 4, flow: [-0.6, s * 0.7, -0.6], lift: 0.5, tint: 0.2, w: 0.75 }] });
      // 귀는 바깥이 검고 앞쪽만 밝은 속털이 보인다
      const ear = (x) => mixc(skin.ink, skin.side, ss(0.5, 0.75, x.t) * 0.55), ex = [cos(a) * 0.9, s * 0.35, 0.2];
      body.blob(H(-2.8 - m.ear * 1.6, s * 5, 5.8 - m.ear * 1.4), [1.4, 2.6, 2.9], ear, { group: `ear${s}`, k: 1, axis: ex, fur: coat(40, 1.5, { flow: [-0.2, 0, 1] }) });
      body.mark([H(-1.5 - m.ear * 1.6, s * 5.1, 5.8 - m.ear * 1.4)], (g, [q], nz) => { if (nz < 0.4) return; g.fillStyle = 'rgba(238,206,176,.85)'; g.fill(ellipse(q[0], q[1], 1.55 * nz, 1.6)); g.fillStyle = 'rgba(120,70,56,.6)'; g.fill(ellipse(q[0], q[1] + 0.3, 0.9 * nz, 1)); }, { normal: ex, slack: 2.4 });
      body.mark([H(6, s * 3.6, 3.1)], (g, [q], nz) => { g.fillStyle = 'rgba(250,240,220,.85)'; g.fill(ellipse(q[0], q[1], 1.9 * nz, 1.1)); }, { normal: [1, s * 0.5, 0.3], slack: 2.6 });
      eye(body, H, [6.5, s * 3.1, 1.5], 1.25, { iris: K.eye, rim: '#140a08', pupil: 0.42, shut: m.wince, look: [0.9] });
      for (const u of [-0.5, 0.5]) line(body, [H(9.4, s * 2.6, -2.2), H(9.4, s * 6, -2 + u), H(8, s * 8.6, -3 + u * 2.4)], 'rgba(255,252,244,.7)', 0.32, [0.8, s * 0.5, 0], 30, true);
      line(body, [H(9.8, 0, -2.2), H(9.6, s * 1.4, -3.4), H(8.2, s * 3, -3.4)], 'rgba(40,18,14,.85)', 0.55, [1, s * 0.3, 0]);
    }
    body.blob(H(4.4, 0, -4.4 - m.jaw * 2.2), [4.4, 2.9, 2], skin.white, { axis: [cos(a - m.jaw * 0.5), 0, sin(a - m.jaw * 0.5)], group: 'jaw', k: 2, fur: coat(50, 1.6) });
    if (m.jaw > 0.3) {
      body.blob(H(6.4, 0, -3.5 - m.jaw * 0.7), [2.6, 2, 1.1 + m.jaw * 0.5], hex('#6a1a1e'), { axis: ax, group: 'mouth', k: 1 });
      for (const s of [-1, 1]) body.tube(H(9, s * 1.5, -3.2), H(9.1, s * 1.45, -5.6), 0.55, 0.15, [...hex('#fff8e6'), 0.4], { group: 'fang', k: 0.2 }).tube(H(7.8, s * 1.4, -4.8 - m.jaw * 2.2), H(8, s * 1.4, -3.2 - m.jaw * 2), 0.45, 0.15, hex('#fff8e6'), { group: 'fang', k: 0.2 });
    }
    body.mark([H(10.3, 0, -0.7)], (g, [q], nz) => { g.fillStyle = K.nose; g.fill(ellipse(q[0], q[1], 1.6 * max(0.5, nz), 1)); g.fillStyle = 'rgba(40,14,14,.6)'; g.fill(ellipse(q[0], q[1] + 0.5, 1 * max(0.5, nz), 0.35)); }, { normal: [1, 0, 0.2], slack: 2.5 });
  };
}
export const tigerling = beast(tigerBody({ back: hex('#b9591a'), side: hex('#e08a35'), white: hex('#f8ecd6'), ink: hex('#22130e'), eye: '#c9b23c', nose: '#b8635a' }), { scale: 1.04 });
