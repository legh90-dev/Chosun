import { joint, sin, cos, PI, abs, max, min, stroke, smooth, ellipse, poly, lerp, mix3 } from './paint.js';
import { renderOrganic, hex, mixc, ss, noise } from './organic.js';
import { poseOf } from './swordsman.js';

/**
 * 공식 디자인의 검객 시제품. art/characters/references/swordsman.png를 기준으로 그린다. 아직 게임에 쓰지 않는다.
 * 자세와 발의 위치는 지금 게임의 검객(swordsman.js)과 같아서 달리는 거리와 손의 위치가 맞는다.
 * 칼은 조선 전기의 환도다: 짧고 크게 휜 날, 놋쇠 칼머리, 자루의 붉은 술, 검게 칠한 칼집과 고리 두 개(docs/CHARACTER_DESIGN_GUIDE.md).
 */
const add = (a, b) => a.map((v, i) => v + b[i]);
const mid = (a, b, t) => mix3(a, b, t);
const unit = (v) => { const l = Math.hypot(...v) || 1; return v.map((q) => q / l); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** 원본에서 잰 색을 작은 화면에서도 구분되도록 조금 밝힌 것 */
const C = {
  ink: hex('#43424f'), inkDark: hex('#1d1c22'), navy: hex('#3b4b80'), navyDark: hex('#1d2646'), trim: hex('#5a6ca8'), pants: hex('#2b375f'),
  plate: hex('#5b595f'), plateDark: hex('#2a292e'), bronze: hex('#96734d'), leather: hex('#4a352a'), boot: hex('#43372f'), strap: hex('#74573f'),
  skin: hex('#f2c3a2'), hair: hex('#1c1716'), hairLit: hex('#4a403c'), band: hex('#50505f'), brass: hex('#b8924c'), tassel: hex('#3f57a8'), red: hex('#a5342c'),
};
const cloth = (c, lit = 0.16) => (s) => mixc(c, c.map((v) => v * 1.25), (noise(s.u * 30, s.ang * 7) - 0.4) * lit);
const folds = (n, amp, tw = 0, seed = 0) => (t, a) => amp * (sin(a * n + tw * t + seed) * 0.62 + sin(a * (n * 0.5 + 0.7) - tw * 1.7 * t + seed * 2.3) * 0.38) * (0.25 + 0.75 * t);
/** 구름 무늬를 흉내 낸 띠 */
const pattern = (s) => mixc(C.navy, C.trim, ss(0.45, 0.75, 0.5 + 0.5 * sin(s.ang * 13 + sin(s.u * 26) * 1.6)) * 0.8);

function pose(body, info, shortBlade = true) {
  const p = poseOf(info);
  // 서 있을 때는 칼끝을 오른쪽 앞으로 낮게 늘어뜨려 어느 방향에서도 칼이 보이게 한다
  if (info.name === 'idle') { const b = sin(info.phase); p.R = [9, 18, 58 + b * 1.1]; p.blade = unit([0.62, 0.42, -0.4 + b * 0.02]); }
  const { hip, yaw: y, lean, flutter: fl } = p, drag = p.drag ?? 0;
  const { c } = { c: body.view[0][0] };
  body.tilt = { pitch: p.pitch ?? 0, roll: 0, pivot: 50, off: [(p.slide ?? 0) * (0.35 + 0.65 * abs(c)), 0, p.drop ?? 0] };
  /** 허리를 기준으로 앞 f, 오른쪽 r, 위 u. 위로 갈수록 기울고 돌아간다 */
  const U = (f, r, u) => { const k = min(1, max(0.35, u / 26)), a = y * k; return [lean * (u / 30) + f * cos(a) - r * sin(a), f * sin(a) + r * cos(a), hip + u + (u > 14 && u < 34 ? (p.chest ?? 0) : 0)]; };
  const fwd = [cos(y), sin(y), 0], fwdHip = [cos(y * 0.4), sin(y * 0.4), 0];

  // ---------- 다리: 남색 바지와 끈을 엇갈려 묶은 가죽 장화 ----------
  body.part = 'legs';
  const knees = [];
  [0, 1].forEach((n) => {
    const s = n ? 1 : -1, ft = p.stance[n], toe = p.toe?.[n] ?? 0;
    const top = [-sin(y * 0.4) * s * 5.6, cos(y * 0.4) * s * 5.6, hip - 2], [kn, an] = joint(top, [ft[0], ft[1], ft[2] + 7 + max(0, -toe) * 3.5], 27, 26, [1, s * 0.18, 0.1]);
    knees.push([kn, top, s]);
    body.tube(top, kn, 7.4, 6.4, cloth(C.pants), { group: `leg${s}`, k: 4, disp: folds(5, 0.4, 3, n) });
    body.tube(kn, mid(kn, an, 0.3), 6.4, 6, cloth(C.pants), { group: `leg${s}`, k: 4, disp: (t, a) => 0.45 * sin(a * 6 - t * 4 + n) });
    // 엇갈린 끈
    const lace = (x) => { const q = abs(((x.u * 3 + (x.ang / PI) * 0.5) % 1 + 1) % 1 - 0.5), w = abs(((x.u * 3 - (x.ang / PI) * 0.5) % 1 + 1) % 1 - 0.5); return [...mixc(C.boot, C.strap, max(ss(0.4, 0.47, q), ss(0.4, 0.47, w), ss(0.13, 0.06, x.u)) * 0.9), 0.12]; };
    body.tube(mid(kn, an, 0.26), an, 5.4, 4, lace, { group: `boot${s}`, k: 2, ref: [1, 0, 0] });
    const heel = [an[0] - 1.6, an[1], an[2] - 3.6], ball = [an[0] + 8.2, an[1] + s * 0.8, an[2] - 4.6 + toe * 4];
    body.tube(heel, ball, 3.5, 2.7, [...C.boot, 0.16], { group: `boot${s}`, k: 3, wide: 1.1 });
  });

  // 긴 겉옷 자락. 앞과 옆이 트여 남색 안감이 보이고, 앞자락은 허벅지를 따라 움직인다
  const skirt = (s) => {
    const a = abs(s.ang), side = ss(0.3, 0.12, abs(a - 1.62)) * ss(0.12, 0.4, s.t);
    if (s.t > 0.87) return mixc(pattern(s), C.navyDark, ss(0.885, 0.87, s.t));
    return mixc(cloth(C.ink)(s), C.navy, side);
  };
  const hem = p.hip - 29 + abs(fl) * 1.8, sweep = -drag * 1.15 - fl * 2.6;
  const midF = (p.stance[0][0] + p.stance[1][0]) / 2;
  body.tube(U(0, 0, 9), [midF * 0.35 + sweep, fl * 1.2, hem], 8.6, 14.6, skirt, { group: 'robe', k: 4, wide: 1.16, ref: fwdHip, soft: 0.8, flat: true, disp: (t, a) => folds(6, 1.1, 0.8, fl)(t, a) });
  // 트인 옆자락의 끝이 밖으로 벌어진다
  for (const s of [-1, 1]) body.tube([-1, s * 9, p.hip + 3], [midF * 0.2 - 3 + sweep * 1.15, s * (19 + abs(fl)) + fl * 1.2, hem - 1], 4, 6.4, skirt, { group: 'robe', k: 5, wide: 0.5, ref: [1, 0, 0], soft: 0.8, flat: true });
  for (const [kn, top, s] of knees) {
    const a = mid(top, kn, 0.1), b = add(mid(top, kn, 0.98), [2.2, s * 0.6, -2]);
    body.tube(add(a, [0.6, 0, 0]), b, 8.4, 9, (x) => (x.t > 0.88 ? mixc(pattern(x), C.navyDark, ss(0.9, 0.88, x.t)) : cloth(C.ink)(x)), { group: 'robe', k: 6, flat: true, soft: 0.8, ref: fwdHip, disp: (t, q) => folds(5, 0.6, 1, s)(t, q) });
  }
  // 앞자락의 남색 띠
  const f0 = U(10.2, -1, 4), lead = knees[0][0][0] > knees[1][0][0] ? knees[0][0] : knees[1][0];
  const f1 = [max(lead[0] + 6.5, midF * 0.35 + 12), -2.6, hem + 13], f2 = [max(lead[0] + 6, midF * 0.35 + 14 + sweep * 0.4), -3 + fl, hem + 1];
  body.mark([f0, mid(f0, f1, 0.5), f1, f2], (g, q) => { stroke(g, smooth(q, false), '#141a30', 5, 'butt'); stroke(g, smooth(q, false), '#36457a', 3.9, 'butt'); stroke(g, smooth(q, false), 'rgba(120,138,195,.5)', 0.9, 'butt'); }, { normal: [1, -0.1, 0.1], slack: 7 });

  // ---------- 윗몸 ----------
  body.part = 'upper';
  const vest = cloth(C.ink, 0.12);
  body.tube(U(0, 0, 9), U(0.3, 0, 31), 8.4, 9.6, vest, { group: 'vest', k: 5, wide: 1.3, ref: fwd, disp: (t, a) => 0.3 * sin(t * 10 + a * 3) * max(0, 1 - t * 1.5) });
  body.tube(U(-0.4, -9.4, 35.2), U(-0.4, 9.4, 35.2), 5.3, 5.3, vest, { group: 'vest', k: 5, ref: fwd });
  const nf = [cos(y), sin(y), 0.1];
  // 흰 속깃 위로 넓은 남색 깃
  const collar = (pts, w) => {
    body.mark(pts, (g, q) => { stroke(g, smooth(q, false), '#131830', w + 1.2); stroke(g, smooth(q, false), '#38487f', w); stroke(g, smooth(q, false), 'rgba(135,152,205,.55)', 0.8); }, { normal: nf, slack: 4 });
  };
  // 목을 두른 깃
  body.tube(U(-1.4, 0, 36.6), U(-0.9, 0, 40.2), 6.6, 5.3, C.navy, { group: 'neck', k: 1, wide: 1.06, ref: fwd, flat: true, disp: (t, a) => (abs(a) < 0.75 ? -5 : 0) });
  body.mark([U(5.4, 3, 37.6), U(9, 0.4, 32)], (g, q) => stroke(g, poly(q, false), '#efe8da', 2.6), { normal: nf, slack: 6 });
  body.mark([U(5.4, -3, 37.6), U(9, -0.2, 32)], (g, q) => stroke(g, poly(q, false), '#efe8da', 2.6), { normal: nf, slack: 6 });
  collar([U(4.2, 5.4, 36.8), U(8.8, 2.8, 31), U(10.4, 0.6, 26)], 3.3);
  collar([U(4.2, -5.4, 36.8), U(8.9, -2.8, 31), U(10.8, 2, 24), U(10, 6, 14)], 3.6);

  // 남색 허리천, 가죽 띠, 놋쇠 고리, 남색 매듭 장식
  body.tube(U(0, 0, 5.4), U(0, 0, 13), 9.5, 9.2, cloth(C.navy), { group: 'sash', k: 1, wide: 1.24, ref: fwdHip, flat: true, disp: (t, a) => 0.25 * sin(t * 12 + a * 2) });
  body.tube(U(0, 0, 6.8), U(0, 0, 11), 10.1, 10, [...C.leather, 0.15], { group: 'belt', k: 1, wide: 1.24, ref: fwdHip, flat: true });
  body.mark([U(10.4, -1, 9)], (g, [q]) => { g.fillStyle = '#20160e'; g.fill(ellipse(q[0], q[1], 2.9, 2.5)); g.fillStyle = '#c9a259'; g.fill(ellipse(q[0], q[1], 2.1, 1.8)); }, { normal: fwdHip, slack: 4 });
  const k0 = U(9.6, 5.2, 7);
  body.blob(k0, [1.3, 1.6, 1.6], C.tassel, { group: 'tassel', k: 1 }).tube(add(k0, [0.6, 0, -2]), add(k0, [0.8 - fl * 1.6, fl, -11]), 1, 1.9, (x) => mixc(C.tassel, C.navyDark, 0.5 + 0.5 * sin(x.ang * 6)), { group: 'tassel', k: 1.4 });

  // 팔: 풍성한 남색 소매, 무늬를 새긴 팔 보호구, 두 어깨의 비늘 갑옷
  let RH;
  const arm = (s, hand) => {
    const sh = U(0, s * 13, 35.5), [el, h] = joint(sh, hand, 20, 20, s < 0 ? [-0.3, -0.5, -0.8] : [-0.6, 0.6, -0.5]);
    const cl = cloth(C.navy);
    body.tube(sh, el, 5.2, 5.6, cl, { group: `arm${s}`, k: 4, disp: (t, a) => 0.45 * sin(a * 5 + t * 7) * t });
    body.tube(el, mid(el, h, 0.34), 5.7, 4.4, cl, { group: `arm${s}`, k: 4, disp: (t, a) => 0.45 * sin(a * 5 - t * 8) });
    body.tube(mid(el, h, 0.3), mid(el, h, 0.88), 4.3, 3.3, (x) => [...mixc(C.plate, C.bronze, max(ss(0.12, 0.05, x.t), ss(0.88, 0.95, x.t), ss(0.8, 1, sin(x.ang * 4 + x.u * 14)) * 0.45)), 0.45], { group: `guard${s}`, k: 1 });
    body.blob(h, [2.9, 2.6, 3], C.skin, { group: `hand${s}`, k: 1.6 });
    // 겹쳐 내려오는 어깨 비늘. 위 단이 아래 단을 덮는다
    const end = add(mid(sh, el, 0.64), [0, s * 0.8, 0]), start = add(sh, [0, s * -0.6, 0.6]);
    for (const [n, t0, t1, r] of [[2, 0.56, 1, 6.6], [1, 0.3, 0.74, 6.6], [0, 0, 0.46, 6.3]]) {
      const scales = (x) => { const q = ((x.ang * 2.1 + n * 0.5) % 1 + 1) % 1; return [...mixc(mixc(C.plate, C.plateDark, ss(0.34, 0.5, abs(q - 0.5)) * 0.9), C.bronze, ss(0.8, 0.9, x.t) * 0.95), 0.4]; };
      body.tube(mid(start, end, t0), mid(start, end, t1), r - 0.8, r + 0.5, scales, { group: `scale${s}${n}`, k: 1, ref: [0, s, 0.4], flat: n > 0 });
    }
    return h;
  };
  RH = arm(1, p.R);
  const LH = arm(-1, p.two ? add(RH, p.blade.map((v) => v * -6)) : p.L);
  // 주먹의 손가락
  for (const q of [-1.4, 0, 1.4]) { const d = p.blade; body.blob(add(RH, add(d.map((v) => v * q), [1.3, -0.9, 0])), [1.3, 1, 1], C.skin, { group: 'hand1', k: 0.8 }); body.blob(add(LH, [1.3, 0.7, q]), [1.2, 1, 1], C.skin, { group: 'hand-1', k: 0.8 }); }

  // 왼쪽 허리의 검은 칼집. 놋쇠 고리 두 개에 끈을 꿰어 띠에 맨다
  const yy = y * 0.4, Y = (f, r, u) => [f * cos(yy) - r * sin(yy), f * sin(yy) + r * cos(yy), hip + u];
  const sc = [Y(12, -14, 9), Y(-6, -16.4, 3.4 - fl), Y(-24, -17.4, -6 - fl * 2)];
  const lac = (x) => { const r = max(ss(0.07, 0.03, x.u), ss(0.93, 0.97, x.u), ss(0.035, 0.015, abs(x.u - 0.24)), ss(0.035, 0.015, abs(x.u - 0.5))); return [...mixc(hex('#201d24'), C.brass, r), 0.5]; };
  body.tube(sc[0], sc[1], 2.5, 2.4, lac, { group: 'sheath', k: 2, uv: [0, 0.5], wide: 0.8 }).tube(sc[1], sc[2], 2.4, 2, lac, { group: 'sheath', k: 2, uv: [0.5, 1], wide: 0.8 });

  head(body, p, U, fl);

  // ---------- 칼 ----------
  body.part = 'gear';
  hwando(body, p, RH, shortBlade ? 41 : 46);
}

function hwando(body, p, RH, L) {
  /** 칼등 쪽. 날은 이쪽으로 휜다 */
  const back = (v) => { const e = cross(cross(v, [0, 0, 1]), v); return Math.hypot(...e) < 0.05 ? [0, 0, 1] : unit(e); };
  const along = (v, k) => { const e = back(v); return add(RH, v.map((q, i) => q * k + e[i] * (max(0, k) / L) ** 2 * 6)); };
  const d = unit(p.blade), at = (k) => along(d, k), e = back(d);
  // 붉은 칠을 한 자루와 놋쇠 칼머리, 작고 둥근 코등이. 마름모꼴로 감지 않는다
  body.tube(at(-8), at(3), 1.5, 1.55, (x) => mixc(hex('#5a2a22'), hex('#2a120f'), ss(0.7, 0.95, abs(sin(x.u * 16)))), { group: 'grip', k: 0.6 });
  body.tube(at(-9.6), at(-7.6), 1.75, 1.7, [...C.brass, 0.6], { group: 'pommel', k: 0.5 });
  body.blob(at(3.6), [0.9, 3, 3], [...C.brass, 0.6], { group: 'guard', k: 0.5, axis: d });
  // 자루 구멍에 드리운 붉은 술
  const t0 = at(-7), t1 = add(t0, [-1.4 - p.flutter * 2, 0, -5]), t2 = add(t0, [-2.2 - p.flutter * 5, p.flutter, -13 + abs(p.flutter) * 2]);
  body.tube(t0, t1, 0.45, 0.45, C.red, { group: 'cord', k: 0.8 }).tube(t1, t2, 0.6, 1.1, (x) => mixc(C.red, hex('#5e1612'), 0.5 + 0.5 * sin(x.ang * 5)), { group: 'cord', k: 0.8 });
  // 날. 끝으로 갈수록 위로 크게 휜다
  const N = 14, wide = (t) => 1.9 * (t < 0.8 ? 1 - t * 0.1 : ((1 - t) / 0.2) * 0.92);
  for (let i = 0; i < N; i++) {
    const a = i / N, b = min(1, (i + 1.3) / N), A = at(4 + a * (L - 4)), B = at(4 + b * (L - 4));
    const pt = (o, w, k) => add(o, e.map((v) => v * w * k));
    body.mark([mid(A, B, 0.5), pt(A, wide(a), 1), pt(B, wide(b), 1), pt(B, wide(b), -1), pt(A, wide(a), -1), pt(A, wide(a), -0.25), pt(B, wide(b), -0.25)], (g, [, a1, b1, b2, a2, m1, m2]) => {
      g.fillStyle = '#8e99a8'; g.fill(poly([a1, b1, b2, a2]));
      g.fillStyle = '#f3f7fb'; g.fill(poly([m1, m2, b2, a2]));
      stroke(g, poly([a1, b1], false), '#475061', 0.6, 'butt'); stroke(g, poly([a2, b2], false), '#dfe7f0', 0.5, 'butt');
    }, { slack: 1.6 });
  }
  if (!p.trail) return;
  const steps = Array.from({ length: 11 }, (_, i) => unit(mid(p.trail, p.blade, i / 10)));
  const outer = steps.map((v) => body.V(along(v, L + 2))), inner = steps.map((v) => body.V(along(v, L * 0.45)));
  body.lights.push((g) => {
    for (let i = 0; i < 10; i++) { g.fillStyle = `rgba(196,214,255,${0.04 + (i / 10) * 0.32})`; g.fill(poly([outer[i], outer[i + 1], inner[i + 1], inner[i]])); }
    stroke(g, smooth(outer.slice(3), false), 'rgba(255,255,255,.8)', 1);
  });
}

function head(body, p, U, fl) {
  const y = p.yaw, ha = y * 0.55, tip = -0.06 - p.lean * 0.004, hd = U(1.4 + p.head * 0.6, 0, 50.5);
  const H = (f, r, u) => { const f2 = f * cos(tip) - u * sin(tip), u2 = f * sin(tip) + u * cos(tip); return [hd[0] + f2 * cos(ha) - r * sin(ha), hd[1] + f2 * sin(ha) + r * cos(ha), hd[2] + u2]; };
  const F = (f, r, u) => H(f, r, u).map((v, i) => v - hd[i]), ax = F(1, 0, 0);
  const strands = (x) => mixc(C.hair, C.hairLit, ss(0.55, 0.9, noise(x.ang * 7, x.u * 2.4)) * 0.8);
  // 갸름한 얼굴과 날카로운 턱
  body.tube(U(0.2, 0, 37), H(-1.2, 0, -5), 4, 3.7, C.skin, { group: 'head', k: 3 });
  body.blob(H(-0.4, 0, 1.6), [6.9, 6, 7], C.skin, { group: 'head', k: 3, axis: ax });
  body.blob(H(1.9, 0, -4), [4.6, 3.9, 4.6], C.skin, { group: 'head', k: 4, axis: ax });
  body.blob(H(4, 0, -6.6), [2, 1.9, 1.7], C.skin, { group: 'head', k: 2.5, axis: ax });
  body.tube(H(6, 0, 1.4), H(7.4, 0, -2), 0.7, 1, mixc(C.skin, hex('#c07f60'), 0.25), { group: 'head', k: 1.5 });
  for (const s of [-1, 1]) {
    body.blob(H(-1, s * 6.1, -0.6), [1.5, 0.8, 2.1], C.skin, { group: 'head', k: 1 });
    const nz = F(1, s * 0.42, 0);
    body.mark([H(6.3, s * 2.7, 0.5), H(6.1, s * 1.2, 0.2), H(5.2, s * 4.4, 0.9)], (g, [q, a, b]) => {
      if (p.wince || p.shut) { stroke(g, poly([a, b], false), '#241512', 0.9); return; }
      const w = max(0.7, abs(a[0] - b[0]) * 0.5);
      g.fillStyle = '#f4ece0'; g.fill(ellipse(q[0], q[1] + 0.1, w, 0.62));
      g.fillStyle = '#1c110d'; g.fill(ellipse(q[0], q[1] + 0.05, 0.75, 0.68));
      stroke(g, poly([[a[0], a[1] - 0.5], [q[0], q[1] - 0.6], [b[0], b[1] - 0.6]], false), '#1a100d', 0.7);
    }, { normal: nz, slack: 2.6 });
    // 안쪽으로 내려간 곧은 눈썹
    body.mark([H(6.9, s * 0.9, 1.7), H(6.2, s * 3, 2.9), H(5, s * 4.9, 3)], (g, q) => stroke(g, smooth(q, false), '#1b1210', 1.1), { normal: nz, slack: 2.6 });
  }
  body.mark([H(6.6, 0, -4.1)], (g, [q], nz) => stroke(g, poly([[q[0] - 1.6 * max(0.4, nz), q[1]], [q[0] + 1.6 * max(0.4, nz), q[1]]], false), '#9a5a4a', 0.8), { normal: ax, slack: 2.6 });

  // 위로 틀어 올린 머리와 상투, 가로로 꽂은 비녀
  const up = F(-0.6, 0, 1);
  body.blob(H(-2.6, 0, 4.6), [6.8, 6.5, 6.2], strands, { group: 'hair', k: 2.4, axis: ax });
  body.blob(H(-4.4, 0, -0.4), [4, 5.9, 5.6], strands, { group: 'hair', k: 2.4, axis: ax });
  body.tube(H(-2.2, 0, 9.4), H(-2.6, 0, 11.4), 2.4, 2.6, C.band, { group: 'tie', k: 1 });
  body.blob(H(-2.8, 0, 14), [3.7, 3.8, 3.4], strands, { group: 'bun', k: 1.4, fur: [{ n: 26, len: 1.6, flow: up, lift: 0.6, tint: 0.5, w: 0.7, mess: 1 }] });
  body.tube(H(-2.6, -7, 11.8), H(-2.6, 7, 12.4), 0.6, 0.6, [...hex('#9a917f'), 0.6], { group: 'pin', k: 0.5 });
  // 먹색 머리띠와 뒤로 날리는 끈
  body.tube(H(-0.3, 0, 4), H(-0.9, 0, 7.4), 7.7, 7.1, (x) => mixc(C.band, hex('#7d7e92'), 0.5 * noise(x.ang * 3, x.u * 6)), { group: 'band', k: 1, flat: true, wide: 0.92, ref: ax });
  const kn = H(-7.6, -0.8, 5);
  for (const [a, b, l] of [[-2.4, -4, 1], [2, -7.5, 0.8]]) {
    const m = add(kn, F((-6 - fl * 3) * l, a, b * 0.5 + fl * 1.4)), e = add(kn, F((-11 - fl * 7) * l, a * 2 + fl * 2, b * 1.7 + fl * 4.4));
    body.tube(kn, m, 0.9, 1.4, C.band, { group: 'bandk', k: 1, wide: 0.4 }).tube(m, e, 1.4, 1.1, C.band, { group: 'bandk', k: 1, wide: 0.4 });
  }
  // 이마와 귀 앞으로 흩어진 머리
  const lock = (pts, w) => body.hair(pts.map((q) => H(...q)), w, C.hair, { slack: 3.4 });
  for (const s of [-1, 1]) {
    lock([[2, s * 6, 6], [2.4, s * 7, 1], [1.8 - fl, s * 6.8, -4.5]], 1.5);
    lock([[0, s * 6.4, 4], [-0.4 - fl, s * 7.6, -1], [-2 - fl * 2, s * 7.6, -7]], 1.2);
  }
  lock([[5, -0.6, 9], [7.8, -1.6, 6], [7.8, -2.4, 3.6]], 0.9);
}

const make = (more) => ({ pose, render: renderOrganic, scale: 0.95, gear: true, hasSkill: true, rim: 'rgba(165,195,255,.72)', line: 'rgba(12,10,18,.88)', ...more });
export const swordsmanNew = make();
