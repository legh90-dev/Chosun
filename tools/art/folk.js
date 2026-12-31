import { joint, sin, cos, PI, abs, max, min, stroke, smooth, ellipse, lerp } from './paint.js';
import { renderOrganic, hex, mixc, ss, noise, clamp } from './organic.js';

/** 사람의 몸. 실제 비율(일곱 등신에 가깝게)로 세우고 천은 몸을 따라 주름지게 한다 */
const add = (a, b) => a.map((v, i) => v + b[i]);
const mid = (a, b, t) => a.map((v, i) => v + (b[i] - a[i]) * t);
const HIP = 43;
const REST = { yaw: 0.15, lean: 0.06, hip: HIP - 1.5, chest: 0, feet: [[6, -6.5, 0], [-6, 7, 0]], toe: [0, 0], L: [10, -13, 47], R: [11, 14, 46], blade: [0.72, 0.28, 0.42], head: 0, jaw: 0, pitch: 0, drop: 0, slide: 0, sway: 0, flow: 0 };

function motion({ name, i, t, phase }) {
  if (name === 'idle') { const b = sin(phase); return { ...REST, hip: REST.hip + b * 0.35, chest: b * 0.4, L: add(REST.L, [0, 0, b * 0.7]), R: add(REST.R, [0, 0, b * 0.7]), flow: b * 0.3 }; }
  if (name === 'walk') {
    // 무릎을 굽혀 내딛고, 반대쪽 팔이 앞으로 나온다
    const st = (a, r) => [13 * cos(a), r, max(0, -sin(a)) * 7.5], s = cos(phase);
    return { ...REST, yaw: 0.12 - s * 0.26, lean: 0.17, hip: HIP - 2.2 + abs(sin(phase)) * 1.8, feet: [st(phase, -5.4), st(phase + PI, 5.4)], toe: [phase, phase + PI].map((a) => -max(0, -sin(a - 0.5)) * 0.8), L: [5 - s * 10, -13, 49 + abs(s) * 2], R: [8 + s * 6, 13.5, 48], blade: [0.5, 0.35, -0.35 + s * 0.08], sway: s * 0.7, flow: -1 };
  }
  if (name === 'attack') {
    // 0~2 칼을 어깨 뒤로 넘겨 힘을 모으고, 3 비껴 베고, 4~5 따라간 몸을 거둔다
    if (i < 3) { const k = [0.5, 0.88, 1][i]; return { ...REST, yaw: lerp(0.15, 0.75, k), lean: lerp(0.06, -0.12, k), hip: HIP - 2 - k, feet: [[10, -6.5, 0], [-9, 7.5, 0]], L: mid(REST.L, [16, -7, 66], k), R: mid(REST.R, [-5, 14, 80], k), blade: mid(REST.blade, [-0.75, 0.2, 0.62], k), head: 0.3 * k, jaw: k * 0.8, flow: 0.5 * k }; }
    const k = i === 5 ? 0.5 : 1;
    return { ...REST, yaw: lerp(0.15, -0.7, k), lean: lerp(0.06, 0.38, k), hip: HIP - 2 - 5 * k, feet: [[17, -6, 0], [-12, 8, 0]], L: mid(REST.L, [-3, -16, 52], k), R: mid(REST.R, i === 3 ? [25, -1, 55] : [21, -8, 44], k), blade: mid(REST.blade, i === 3 ? [0.95, -0.2, 0.05] : [0.62, -0.72, -0.4], k), head: -0.3 * k, jaw: k, flow: -1.4 * k };
  }
  if (name === 'hit') return { ...REST, yaw: -0.3, lean: -0.2 + i * 0.07, hip: HIP - 3, feet: [[8, -7, 0], [-8, 7, 0]], L: [11, -17, 62], R: [3, 19, 54], blade: [0.2, 0.7, 0.65], head: 0.2, jaw: 0.7, wince: true, flow: 1 };
  // 무릎이 풀리고 뒤로 넘어간다
  const e = ss(0, 0.9, t);
  return { ...REST, pitch: e * 1.46, drop: -e * (HIP - 8.5), slide: e * 17, lean: -0.05, hip: HIP - 1.5, feet: [[7 + e * 2, -6, 0], [-1 + e * 5, 8, e * 5]], L: mid(REST.L, [-1, -23, 58], e), R: mid(REST.R, [2, 23, 56], e), blade: mid(REST.blade, [0.05, 0.98, 0.1], e), jaw: 0.6, wince: t > 0.3, head: -0.15 * e, flow: 0.6 * e };
}

const poly2 = (...pts) => { const p = new Path2D(); pts.forEach((q, i) => (i ? p.lineTo(q[0], q[1]) : p.moveTo(q[0], q[1]))); return p; };
/** 거친 베. 올의 결과 얼룩, 닳은 자리를 넣는다 */
const cloth = (h, dirt = 0.18, seed = 0) => { const c = typeof h === 'string' ? hex(h) : h, d = c.map((v) => v * 0.6); return (s) => mixc(mixc(c, d, dirt * noise(s.u * 5 + seed, s.ang * 1.6 + seed)), c.map((v) => v * 1.16), (noise(s.u * 46, s.ang * 9) - 0.4) * 0.22); };
/** 천의 주름. n은 주름 수, amp는 깊이 */
const folds = (n, amp, tw = 0, seed = 0) => (t, a) => amp * (sin(a * n + tw * t + seed) * 0.6 + sin(a * (n * 0.5 + 0.7) - tw * 1.7 * t + seed * 2.3) * 0.4) * (0.35 + 0.65 * t);
/** 관절에 몰리는 가로 주름 */
const crease = (at, amp, n = 3) => (t, a) => amp * sin((t - at) * n * 9 + a * 0.8) * max(0, 1 - abs(t - at) * 3);

function bandit(body, info) {
  const m = motion(info), hip = m.hip, y = m.yaw;
  body.tilt = { pitch: m.pitch, roll: 0, pivot: hip, off: [m.slide, m.sway, m.drop] };
  // 윗몸: 허리 위로 갈수록 기울고 돌아간다
  const U = (f, r, u, k = 1) => { const a = y * k, q = f + (u - 0) * m.lean; return [q * 1 * cos(a) - r * sin(a) + (u * m.lean) * (1 - cos(a)), (f) * sin(a) + r * cos(a), hip + u + (u > 12 ? m.chest : 0)]; };
  const fwd = [cos(y), sin(y), 0];
  const skin = hex('#c98f68'), jacket = cloth('#9a8560', 0.4, 2), pants = cloth('#5d564a', 0.4, 7), wrap = hex('#a89470'), straw = hex('#c2a05e');

  // 아랫도리: 통 넓은 바지를 행전으로 동여매고 짚신을 신었다
  [0, 1].forEach((n) => {
    const s = n ? 1 : -1, ft = m.feet[n], toe = m.toe[n], top = [0, s * 4.6, hip - 1], [kn, an] = joint(top, [ft[0] - 1 + toe * 2.6, ft[1], ft[2] + 5.6 - toe * 1.4], 19.5, 18.8, [1, s * 0.22, 0]);
    body.tube(top, kn, 6.9, 5.6, pants, { group: 'leg', k: 5, disp: (t, a) => folds(5, 0.42, 3, n)(t, a) + crease(0.95, 0.4)(t, a) });
    body.tube(kn, mid(kn, an, 0.42), 5.4, 5.2, pants, { group: 'leg', k: 4, disp: (t, a) => folds(6, 0.45, -3, n + 2)(1, a) + crease(1, 0.4)(t, a) });
    const band = (x) => mixc(wrap, hex('#5e4e36'), ss(0.62, 0.95, abs(((x.u * 4.5 + x.ang * 0.16) % 1 + 1) % 1 - 0.5) * 2) * 0.85);
    body.tube(mid(kn, an, 0.42), an, 4, 2.8, band, { group: 'leg', k: 1.6 });
    const ball = [ft[0] + 4.6, ft[1] + s * 0.5, max(1.7, ft[2] + 1.7 + toe * 1.2)], heel = [an[0] - 1.6, an[1], an[2] - 3.4];
    body.tube(heel, ball, 2.4, 2.3, (x) => mixc(straw, hex('#6b5228'), ss(0.4, 0.8, abs(((x.u * 7) % 1 + 1) % 1 - 0.5) * 2) * 0.6), { group: `shoe${n}`, k: 1.5, wide: 1.12 });
    body.mark([add(mid(heel, ball, 0.5), [0, 0, 2.2])], (g, [q]) => { g.fillStyle = 'rgba(232,218,190,.9)'; g.fill(ellipse(q[0], q[1], 1.9, 1.1)); }, { normal: [0.3, 0, 1], slack: 2.5 });
  });
  body.blob([0, 0, hip + 0.5], [6.6, 8.4, 6], pants, { group: 'leg', k: 5 });

  // 저고리와 허리 아래로 퍼진 자락
  const flow = m.flow;
  body.tube(U(0, 0, 9, 0.5), [-1 + flow * 1.6, 0, hip - 10], 7.4, 10.6, jacket, { group: 'coat', k: 4, wide: 1.2, flat: false, ref: [1, 0, 0], disp: (t, a) => folds(7, 1, 1.2)(t, a) - (abs(a) < 0.2 ? 0.8 * t : 0) - ss(0.93, 1, t) * 1.4 * noise(a * 4, 3) });
  body.tube(U(0, 0, 10, 0.6), U(0.4, 0, 24), 7.6, 9, jacket, { group: 'coat', k: 5, wide: 1.24, ref: fwd, disp: (t, a) => 0.35 * sin(t * 11 + a * 3) * max(0, 1 - t * 1.4) });
  body.tube(U(-0.2, -7.4, 28.6), U(-0.2, 7.4, 28.6), 5.4, 5.4, jacket, { group: 'coat', k: 5, ref: fwd });
  // 짐승 털가죽 배자. 앞이 트여 저고리가 보인다
  const hide = hex('#6f4a2e'), hideD = hex('#3c2618');
  const fur = (n, len = 3.4, more) => [{ n, len, flow: [0, 0, -1], lift: 0.42, tint: 0.42, w: 0.8, mess: 0.6, over: 0.3, ...more }];
  const pelt = (s) => mixc(hide, hideD, 0.75 * noise(s.ang * 2.2, s.u * 5 + 3));
  body.tube(U(-0.9, 0, 11.5, 0.7), U(-0.9, 0, 25), 8.4, 9.6, pelt, { group: 'vest', k: 4, wide: 1.2, ref: fwd, disp: (t, a) => (abs(a) < 0.62 - t * 0.12 ? -6 : 0), fur: fur(520, 3.4, { arc: [PI, 2.45], color: hide }) });
  for (const s of [-1, 1]) body.blob(U(-0.5, s * 9.8, 28.8), [5.7, 4.6, 5.2], pelt, { group: 'vest', k: 4, axis: fwd, fur: fur(170, 3.8, { flow: [0, s * 0.5, -0.8], color: hide }) });
  // 여민 깃과 고름
  const col = 'rgba(232,220,190,.95)', nf = [cos(y), sin(y), 0.1];
  body.mark([U(4, -4.4, 32), U(8.4, -1.4, 27), U(9.6, 2.4, 20), U(8.8, 4.4, 13)], (g, q) => { stroke(g, smooth(q, false), 'rgba(50,36,22,.7)', 2.7); stroke(g, smooth(q, false), col, 1.9); }, { normal: nf, slack: 5 });
  body.mark([U(4, 4.4, 32), U(8.4, 1.8, 27), U(9.4, -0.2, 23.6)], (g, q) => { stroke(g, smooth(q, false), 'rgba(50,36,22,.7)', 2.5); stroke(g, smooth(q, false), col, 1.7); }, { normal: nf, slack: 5 });
  // 붉은 허리띠와 늘어진 끝자락
  const red = cloth('#8e2f26', 0.4, 4);
  body.tube(U(0, 0, 7.6, 0.5), U(0, 0, 10.6, 0.5), 8.4, 8.3, red, { group: 'sash', k: 1, wide: 1.19, ref: [1, 0, 0], flat: true, disp: (t, a) => 0.25 * sin(t * 9 + a * 2) });
  const knot = U(8.3, -3.4, 8.8, 0.5);
  body.blob(knot, [1.8, 2, 1.8], red, { group: 'knot', k: 1.4 }).tube(knot, add(knot, [0.8 + flow, -1.6, -8]), 1.3, 1.9, red, { group: 'knot', k: 1, wide: 0.45 }).tube(knot, add(knot, [1.4 + flow * 1.4, 1.2, -10.5]), 1.2, 1.7, red, { group: 'knot', k: 1, wide: 0.45 });

  // 팔: 소매가 팔꿈치에서 접히고 손목은 가죽으로 감았다
  let RH;
  for (const [s, hand] of [[-1, m.L], [1, m.R]]) {
    const sh = U(0, s * 10.6, 28), [el, h] = joint(sh, hand, 14.6, 13.6, [-0.5, s * 0.55, -0.65]);
    body.tube(sh, el, 5, 4.5, jacket, { group: `arm${s}`, k: 4, disp: (t, a) => 0.35 * sin(a * 5 + t * 6) + crease(1, 0.5)(t, a) });
    body.tube(el, mid(el, h, 0.52), 4.5, 3.7, jacket, { group: `arm${s}`, k: 4, disp: (t, a) => 0.35 * sin(a * 4 - t * 7) + crease(0, 0.5)(t, a) });
    body.tube(mid(el, h, 0.5), mid(el, h, 0.9), 3.1, 2.5, (x) => mixc(hex('#5a3a26'), hex('#2c1a10'), ss(0.55, 0.9, abs(((x.u * 4 + x.ang * 0.16) % 1 + 1) % 1 - 0.5) * 2)), { group: `cuff${s}`, k: 1 });
    // 주먹: 손등과 말아 쥔 손가락
    body.blob(h, [2.7, 2.4, 2.7], skin, { group: `hand${s}`, k: 1.6 });
    const d = unitv(m.blade), g0 = s > 0 ? d : [0.5, 0.1, -0.85];
    for (const q of [-1.5, -0.5, 0.5, 1.5]) body.blob(add(h, add(g0.map((v) => v * q * 1.05), [1.5, -s * 0.9, 0])), [1.3, 0.95, 0.95], skin, { group: `hand${s}`, k: 0.7 });
    if (s > 0) RH = h;
  }
  // 환도. 자루를 끈으로 감고 날은 완만하게 휜다
  const d = unitv(m.blade), at = (k, b = 0) => add(RH, d.map((v, i) => v * k + (i === 2 ? b : 0)));
  body.tube(at(-6.5), at(4), 1.15, 1.2, (x) => mixc(hex('#3a2418'), hex('#8a6a40'), ss(0.5, 0.8, abs(((x.u * 6 + x.ang * 0.32) % 1 + 1) % 1 - 0.5) * 2)), { group: 'grip', k: 0.8 });
  body.blob(at(-6.8), [1.2, 1.4, 1.4], [...hex('#9a7a3a'), 0.4], { group: 'metal2', k: 0.6, axis: d });
  body.blob(at(4.4), [0.8, 2.7, 2.7], [...hex('#9a7a3a'), 0.4], { group: 'metal2', k: 0.6, axis: d });
  // 날은 얇으므로 면으로 그리되, 몸에 가려진 토막은 빼고 그린다
  const e = unitv(cross(cross(d, [0, 0, 1]), d)), N = 18, spineOf = (t) => at(4.8 + t * 33, 5 * t * t), wide = (t) => 2 * (t < 0.82 ? 1 - t * 0.12 : (1 - t) / 0.18 * 0.9);
  for (let i = 0; i < N; i++) {
    const t0 = i / N, t1 = (i + 1.15) / N, c = [spineOf(t0), spineOf(min(1, t1))], w = [wide(t0), max(0, wide(min(1, t1)))];
    const pt = (n, k) => add(c[n], e.map((v) => v * w[n] * k));
    body.mark([mid(c[0], c[1], 0.5), pt(0, 1), pt(1, 1), pt(1, -1), pt(0, -1), pt(0, -0.35), pt(1, -0.35), pt(0, 0.4), pt(1, 0.4)], (g, [, a, b, c2, d2, f0, f1, u0, u1]) => {
      const thin = abs((a[0] - d2[0]) * (b[1] - a[1]) - (a[1] - d2[1]) * (b[0] - a[0])) < 1.6;
      g.fillStyle = '#a3adb8'; g.fill(poly2(a, b, c2, d2));
      stroke(g, poly2(a, b), '#5d6672', thin ? 1.1 : 0.7);
      g.fillStyle = '#eef3f7'; g.fill(poly2(f0, f1, c2, d2));
      stroke(g, poly2(u0, u1), 'rgba(70,80,94,.55)', 0.4);
    }, { slack: 1.5 });
  }

  // 목과 머리
  const ha = y * 0.45 + (m.head ?? 0) * 0.3, hd = add(U(1.6, 0, 40.4), [0, 0, 0]), a = -0.1 - m.lean * 0.3;
  const H = (f, r, u) => { const f2 = f * cos(a) - u * sin(a), u2 = f * sin(a) + u * cos(a); return [hd[0] + f2 * cos(ha) - r * sin(ha), hd[1] + f2 * sin(ha) + r * cos(ha), hd[2] + u2]; };
  const F = (f, r, u) => { const p = H(f, r, u); return p.map((v, i) => v - hd[i]); }, ax = F(1, 0, 0);
  const hair = hex('#1d1512'), hairM = (x) => mixc(hair, hex('#43322a'), noise(x.ang * 9, x.u * 2) * 0.7);
  body.tube(U(0.4, 0, 31), H(-1.4, 0, -4), 3.7, 3.4, skin, { group: 'head', k: 3 });
  const tan = (x) => mixc(skin, hex('#a8653f'), 0.35 * noise(x.ang * 3, x.u * 4));
  body.blob(H(-0.4, 0, 1.4), [6.4, 5.7, 6.4], tan, { group: 'head', k: 3, axis: ax });
  body.blob(H(1.6, 0, -3.4 - m.jaw * 0.6), [4.6, 4.5, 4], tan, { group: 'head', k: 3, axis: ax });
  body.tube(H(5.5, 0, 1.6), H(6.9, 0, -1), 0.9, 1.45, mixc(skin, hex('#b0623e'), 0.4), { group: 'head', k: 1.6 });
  for (const s of [-1, 1]) {
    body.blob(H(4.5, s * 2.8, -0.9), [1.9, 1.9, 1.5], mixc(skin, hex('#b86a48'), 0.3), { group: 'head', k: 2 });
    body.blob(H(-0.8, s * 5.9, -0.2), [1.5, 0.8, 2], skin, { group: 'head', k: 1 });
    // 눈두덩 아래로 그늘진 눈과 치켜 올라간 눈썹
    const nz0 = F(1, s * 0.45, 0);
    body.mark([H(5.7, s * 2.4, 1.1), H(5.3, s * 1.2, 1), H(4.9, s * 3.8, 1.2)], (g, [q, p, r]) => {
      const w = max(0.7, abs(p[0] - r[0]) * 0.5);
      if (m.wince) { stroke(g, poly2(p, r), '#241410', 0.9); return; }
      g.fillStyle = 'rgba(70,34,22,.55)'; g.fill(ellipse(q[0], q[1], w * 1.35, 1.35));
      g.fillStyle = '#f3e9da'; g.fill(ellipse(q[0], q[1] + 0.05, w, 0.72));
      g.fillStyle = '#1a0e0a'; g.fill(ellipse(q[0], q[1], 0.66, 0.72));
      stroke(g, poly2([p[0], p[1] - 0.6], [q[0], q[1] - 0.75], [r[0], r[1] - 0.5]), '#1a0e0a', 0.55);
    }, { normal: nz0, slack: 2.4 });
    body.mark([H(6.1, s * 1, 2.1), H(5.8, s * 2.6, 3.1), H(4.6, s * 4.4, 3.1)], (g, q) => stroke(g, smooth(q, false), '#1d1310', 1.25), { normal: nz0, slack: 2.4 });
  }
  // 덥수룩한 수염
  const beard = (n, len, more) => [{ n, len, flow: F(0.15, 0, -1), lift: 0.35, tint: 0.5, w: 0.7, mess: 0.7, color: hex('#2a1e18'), ...more }];
  body.blob(H(1.9, 0, -5.2 - m.jaw * 0.8), [4.5, 4.4, 2.9], hairM, { group: 'beard', k: 1, axis: ax, fur: beard(230, 4.2) });
  for (const s of [-1, 1]) body.tube(H(5.9, s * 0.5, -2.5), H(4.6, s * 3.2, -3.9), 0.95, 0.7, hairM, { group: 'beard', k: 1, fur: beard(36, 1.8, { flow: F(0, s, -0.6) }) }).tube(H(0.4, s * 5.3, -0.5), H(1.4, s * 4.4, -4), 0.9, 1.6, hairM, { group: 'beard', k: 1.5, fur: beard(50, 2) });
  body.mark([H(6, 0, -3.7)], (g, [q], nz) => { g.fillStyle = '#5a1a16'; g.fill(ellipse(q[0], q[1], 1.7 * max(0.4, nz), 0.45 + m.jaw * 0.9)); if (m.jaw > 0.4) { g.fillStyle = '#efe4cc'; g.fill(ellipse(q[0], q[1] - 0.35, 1.3 * max(0.4, nz), 0.35)); } }, { normal: ax, slack: 2.5 });
  // 두건으로 질끈 맨 머리와 헝클어진 상투
  body.blob(H(-1.4, 0, 3.6), [6.8, 6.2, 5.6], hairM, { group: 'hair', k: 2, axis: ax, disp: (t, q) => (H ? 0 : q), fur: [{ n: 170, len: 3.4, flow: F(-0.7, 0, -0.5), lift: 0.3, tint: 0.6, w: 0.7, mess: 0.7, arc: [PI, 2.5] }] });
  body.blob(H(-4.4, 0, -0.6), [3.4, 5.2, 4.8], hairM, { group: 'hair', k: 2, fur: [{ n: 150, len: 5, flow: F(-0.3, 0, -1), lift: 0.35, tint: 0.6, w: 0.75, mess: 0.7 }] });
  body.tube(H(-2.6, 0, 8.2), H(-3.4, 0, 11.6), 1.7, 2.7, hairM, { group: 'bun', k: 2, fur: [{ n: 70, len: 3.4, flow: 1, lift: 0.8, tint: 0.6, w: 0.7, mess: 1 }] });
  body.tube(H(-0.7, 0, 3.1), H(-1, 0, 5.7), 7, 6.85, red, { group: 'band', k: 1, flat: true, wide: 0.93, ref: ax, disp: (t, q) => 0.18 * sin(t * 8 + q * 2) });
  const kn = H(-7.4, 0.6, 4);
  body.blob(kn, [1.4, 1.6, 1.4], red, { group: 'bandk', k: 1 }).tube(kn, add(kn, F(-4.5 - abs(flow) * 1.5, -2.2, -5 + flow)), 0.9, 1.4, red, { group: 'bandk', k: 1, wide: 0.45 }).tube(kn, add(kn, F(-3.2 - abs(flow) * 2, 2.6, -6.5 + flow)), 0.9, 1.3, red, { group: 'bandk', k: 1, wide: 0.45 });
}
const unitv = (v) => { const l = Math.hypot(...v) || 1; return v.map((q) => q / l); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const banditActor = { pose: bandit, render: renderOrganic, scale: 1.02, rim: 'rgba(255,222,180,.3)' };
export { banditActor as bandit, motion, cloth, folds, crease, unitv, cross, poly2, HIP, REST };
