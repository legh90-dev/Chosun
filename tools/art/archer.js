import { capsule, column, ellipse, fur, glow, joint, lerp, limb, mix3, poly, smooth, stroke, surfLine, vol, sin, cos, PI, abs, max } from './paint.js';

const C = {
  coat: '#2c4a7c', coatDark: '#1f3559', inner: '#e8e0cc', sash: '#a32634', leather: '#6a4326', gold: '#d8ad55',
  pants: '#34323d', boot: '#211e24', skin: '#dca983', hair: '#1a1719', felt: '#24222a', wood: '#8a4d26',
};
const add = (a, b) => a.map((v, i) => v + b[i]);
const yawed = (f, r, u, y) => [f * cos(y) - r * sin(y), f * sin(y) + r * cos(y), u];

/** 기본 자세: 활을 왼손에 들고 살짝 낮춘 전투 준비 자세 */
const READY = {
  yaw: 0.25, lean: 2, hip: 57, stance: [[7, -8, 0], [-8, 9, 0]],
  L: [15, -17, 60], R: [9, 17, 58], bowUp: [0.35, -0.1, 0.93], bowFwd: [0.93, -0.1, -0.35], pull: 0, flutter: 0, head: 0,
};
/** 만작: 왼팔을 뻗고 오른손을 턱까지 당긴다 */
const DRAWN = {
  yaw: 1.05, lean: 0, hip: 55, stance: [[15, -7, 0], [-13, 8, 0]],
  L: [37, -3, 93], R: [-3, 9, 96], bowUp: [0, 0.06, 1], bowFwd: [1, 0, 0], pull: 1, flutter: 0.3, head: 0,
};
const mixPose = (a, b, t) => ({
  yaw: lerp(a.yaw, b.yaw, t), lean: lerp(a.lean, b.lean, t), hip: lerp(a.hip, b.hip, t),
  stance: a.stance.map((s, i) => mix3(s, b.stance[i], t)), L: mix3(a.L, b.L, t), R: mix3(a.R, b.R, t),
  bowUp: mix3(a.bowUp, b.bowUp, t), bowFwd: mix3(a.bowFwd, b.bowFwd, t), pull: 0, flutter: lerp(a.flutter, b.flutter, t), head: 0,
});

function poseOf({ name, i, phase }) {
  if (name === 'idle') {
    const b = sin(phase);
    return { ...READY, hip: 57 + b * 0.6, chest: b * 1.0, L: add(READY.L, [0, 0, b]), R: add(READY.R, [0, 0, b]), flutter: b * 0.25 };
  }
  if (name === 'walk') {
    const foot = (p, r) => [17 * cos(p), r, max(0, -sin(p)) * 11];
    const sw = cos(phase);
    return {
      ...READY, yaw: 0.12 + sw * 0.16, lean: 7, hip: 56 + abs(sin(phase)) * 2.4 - 1,
      stance: [foot(phase, -6), foot(phase + PI, 6)], toe: [-sin(phase), sin(phase)].map((v) => max(0, v)),
      L: [12 - sw * 7, -17, 63 + sw], R: [6 + sw * 15, 16, 64 + abs(sw) * 5], flutter: 1 + sin(phase * 2) * 0.35, drag: 7,
    };
  }
  if (name === 'attack') {
    const release = { ...DRAWN, R: [-15, 14, 95], pull: 0, L: [38, -4, 92] };
    return [
      { ...DRAWN, arrow: true }, { ...release, vib: 1.4 }, { ...release, R: [-13, 17, 88], vib: -0.8 },
      { ...mixPose(DRAWN, READY, 0.25), R: [-8, 9, 106] }, { ...mixPose(DRAWN, READY, 0.55), R: [0, 13, 92] }, mixPose(DRAWN, READY, 0.82),
    ][i];
  }
  if (name === 'skill') {
    const low = { ...DRAWN, hip: 45, lean: -5, stance: [[22, -9, 0], [-20, 9, 0]], flutter: 1.4, L: [36, -4, 86], R: [-7, 9, 88] };
    const shot = { ...low, pull: 0, lean: 6, R: [-23, 16, 84], L: [38, -4, 84], flutter: 1.9 };
    return [
      { ...low, arrow: true, power: 0.7 }, { ...low, arrow: true, power: 1, hip: 44 }, { ...shot, vib: 2, power: 0.6 },
      { ...shot, vib: -1.2, power: 0.25 }, { ...mixPose(shot, READY, 0.35), flutter: 1.1 }, mixPose(shot, READY, 0.75),
    ][i];
  }
  if (name === 'hit') return { ...READY, lean: i ? -5 : -11, hip: 54, L: [11, -23, 66], R: [13, 17, 80], flutter: -0.8, head: -3, wince: true };
  // 사망: 무릎이 꺾이며 뒤로 쓰러진다
  const k = i / 5, fall = Math.min(1, k * k * 1.15);
  return {
    ...READY, hip: lerp(54, 50, k), lean: -6 * (1 - k), pitch: fall * 1.5, drop: fall * -43 + sin(k * PI) * -9,
    stance: [[lerp(8, 4, k), -9, lerp(0, 1, k)], [lerp(-4, 8, k), 10, lerp(0, 4, k)]],
    L: mix3([14, -20, 70], [4, -33, 72], k), R: mix3([16, 14, 82], [6, 32, 82], k), flutter: -0.5 * (1 - k), wince: true, shut: k > 0.4,
    slide: k * 22,
  };
}

function pose(rig, info) {
  const p = poseOf(info);
  rig.pitch = p.pitch ?? 0;
  rig.pivot = 50;
  rig.off = [(p.slide ?? 0) * (0.35 + 0.65 * abs(rig.c)), 0, p.drop ?? 0];
  const lean = p.lean;
  const hip = [0, 0, p.hip];
  const chest = [lean, 0, p.hip + 30 + (p.chest ?? 0)];
  const neck = [lean * 1.25, 0, p.hip + 42];
  const head = [lean * 1.4 + 1 + p.head, 0, p.hip + 52];
  const y = p.yaw;

  // 다리
  [-1, 1].forEach((side, i) => {
    const h = add(hip, yawed(0, side * 6, -2, y * 0.4));
    h[2] = p.hip - 2;
    const foot = p.stance[i];
    const lift = (p.toe?.[i] ?? 0) * 0.7;
    const ankle = [foot[0], foot[1], foot[2] + 7 + lift * 3];
    const [knee, an] = joint(h, ankle, 27, 26, [1, side * 0.18, 0.1]);
    limb(rig, h, knee, 7, 5.6, C.pants);
    limb(rig, knee, an, 5.8, 4.4, C.boot, {
      bias: 0.3,
      detail: (g, A, B) => {
        for (const t of [0.12, 0.42, 0.72]) stroke(g, poly([[lerp(A[0], B[0], t) - 6, lerp(A[1], B[1], t) - 1], [lerp(A[0], B[0], t) + 6, lerp(A[1], B[1], t) + 1]], false), t < 0.2 ? C.gold : '#5a3c28', 1.3);
      },
    });
    limb(rig, [an[0] - 2, an[1], an[2] - 3], [an[0] + 8, an[1], an[2] - 4.5 - lift * 4], 4, 3, C.boot, { bias: 0.4 });
  });

  // 철릭 자락: 걸음에 맞춰 벌어지고 뒤로 날린다
  const fl = p.flutter, drag = p.drag ?? 0;
  const spread = abs(p.stance[0][0] - p.stance[1][0]);
  const hemU = p.hip - 34 + abs(fl) * 2;
  const mid = (p.stance[0][0] + p.stance[1][0]) / 2;
  column(rig, [
    { c: [lean * 0.4, 0, p.hip + 9], wr: 10, wf: 8, yaw: y * 0.6 },
    { c: [-drag * 0.3, 0, p.hip - 8], wr: 13.5, wf: 10 + spread * 0.12, yaw: y * 0.4 },
    { c: [mid * 0.6 - drag - fl * 2.5, fl * 1.5, hemU], wr: 17 + abs(fl), wf: 12 + spread * 0.26, yaw: y * 0.3 },
  ], C.coat, 6, {
    depth: rig.P([1.5, 0, p.hip - 12])[2] + 9,
    detail: (g, surf) => {
      for (let a = -PI; a < PI; a += PI / 9) {
        const w = sin(a * 5 + fl * 3);
        const line = [surf(0, a), surf(1, a + 0.05 * w), surf(2, a + 0.12 * w + fl * 0.05)];
        surfLine(g, line, 'rgba(10,18,44,.55)', 2);
        surfLine(g, line.map((q) => Object.assign([q[0] - 1.3, q[1]], { vis: q.vis })), 'rgba(140,175,235,.3)', 1);
      }
      const hem = [], hem2 = [];
      for (let a = -PI; a <= PI; a += 0.2) { hem.push(surf(2, a)); const q = surf(2, a); hem2.push(Object.assign([q[0], q[1] - 3.6], { vis: q.vis })); }
      surfLine(g, hem, C.sash, 4);
      surfLine(g, hem2, C.gold, 1);
      // 앞트임 사이로 보이는 흰 안감
      const s = [surf(0, 0.1), surf(2, 0.24), surf(2, -0.02)];
      if (s[0].vis) { g.fillStyle = C.inner; g.fill(poly(s)); stroke(g, poly(s, false), 'rgba(20,20,40,.7)', 0.9); }
    },
  });

  // 몸통
  column(rig, [
    { c: neck, wr: 5, wf: 5, yaw: y },
    { c: [neck[0], 0, neck[2] - 4], wr: 14, wf: 7, yaw: y },
    { c: chest, wr: 14, wf: 9.5, yaw: y },
    { c: [lean * 0.5, 0, p.hip + 8], wr: 10, wf: 7.8, yaw: y * 0.6 },
  ], C.coat, 6, {
    bias: 3,
    detail: (g, surf) => {
      // 교차하는 깃, 가죽 흉대, 금빛 선
      surfLine(g, [surf(0, 0.9), surf(1, 0.35), surf(2, -0.1), surf(3, -0.6)], C.inner, 3.4);
      surfLine(g, [surf(0, -0.9), surf(1, -0.3), surf(2, 0.12)], C.inner, 3);
      surfLine(g, [surf(0, 1.2), surf(1, 0.62), surf(2, 0.15), surf(3, -0.35)], C.gold, 0.9);
      const strap = (o) => [surf(1, -1.0 + o), surf(2, -0.1 + o), surf(3, 0.95 + o)];
      surfLine(g, strap(0), '#2a1a10', 4); surfLine(g, strap(0), C.leather, 2.9);
      const back = [surf(1, PI + 1.0), surf(2, PI + 0.1), surf(3, PI - 0.95)];
      surfLine(g, back, '#2a1a10', 4); surfLine(g, back, C.leather, 2.9);
      surfLine(g, [surf(1, PI), surf(2, PI), surf(3, PI)], 'rgba(10,18,44,.5)', 1.3);
    },
  });
  // 전대(붉은 허리띠)와 노리개
  column(rig, [
    { c: [lean * 0.5, 0, p.hip + 11.5], wr: 10.8, wf: 8.6, yaw: y * 0.6 },
    { c: [lean * 0.4, 0, p.hip + 5], wr: 11.2, wf: 9, yaw: y * 0.6 },
  ], C.sash, 3, {
    depth: rig.P(chest)[2] + 4,
    detail: (g, surf) => {
      const ring = []; for (let a = -PI; a < PI; a += 0.3) ring.push(surf(0, a));
      surfLine(g, ring.map((q) => Object.assign([q[0], q[1] + 2.6], { vis: q.vis })), C.gold, 1);
    },
  });
  const knot = rig.P(yawed(9.5, 6, p.hip + 7, y * 0.6));
  const tail = rig.P(add(yawed(10 - fl * 3, 8, p.hip - 14, y * 0.6), [-drag * 0.5, 0, 0]));
  const tail2 = rig.P(add(yawed(9 - fl * 4, 11, p.hip - 9, y * 0.6), [-drag * 0.7, 0, 0]));
  if (rig.facing([0.8, 0.5, 0]) > -0.1) rig.add(knot[2] + 7, (g) => {
    vol(g, capsule(knot, tail, 1.4, 2.4), C.sash, 2); vol(g, capsule(knot, tail2, 1.4, 2), C.sash, 2);
    vol(g, ellipse(knot[0], knot[1], 2.8, 2.4), C.gold, 1.6);
    g.fillStyle = '#6fd0b4'; g.fill(ellipse(knot[0], knot[1], 1.2, 1.1));
  });

  // 화살통: 등 뒤
  const qa = add(yawed(-11, 7, chest[2] + 9, y), [lean, 0, 0]), qb = add(yawed(-10, -5, p.hip + 4, y), [0, 0, 0]);
  const QA = rig.P(qa), QB = rig.P(qb);
  rig.add((QA[2] + QB[2]) / 2 + (rig.facing([-1, 0, 0]) > 0 ? 6 : -4), (g) => {
    const ux = (QA[0] - QB[0]) * 0.35, uy = (QA[1] - QB[1]) * 0.35;
    for (let i = 0; i < 5; i++) {
      const ox = (i - 2) * 1.8, oy = abs(i - 2) * 0.9;
      stroke(g, poly([[QA[0] + ox * 0.6, QA[1]], [QA[0] + ux + ox, QA[1] + uy + oy]], false), '#b98f5a', 0.9);
      stroke(g, poly([[QA[0] + ux * 0.55 + ox, QA[1] + uy * 0.55 + oy], [QA[0] + ux * 1.1 + ox, QA[1] + uy * 1.1 + oy]], false), i % 2 ? '#c8424a' : '#f3ecda', 2.3);
    }
    vol(g, capsule(QA, QB, 5.2, 4), C.leather, 4, {
      detail: (h) => { for (const t of [0.05, 0.5, 0.92]) { const x = lerp(QA[0], QB[0], t), v = lerp(QA[1], QB[1], t); stroke(h, poly([[x - 7, v - 1.5], [x + 7, v + 1.5]], false), t === 0.5 ? C.sash : C.gold, 1.7); } },
    });
  }, 'gear');

  // 팔: 소매, 비갑(손목 보호대), 손
  const arm = (side, hand) => {
    const sh = add(yawed(0, side * 13.5, 0, y), [neck[0], 0, neck[2] - 5]);
    const [el, h] = joint(sh, hand, 20, 20, side < 0 ? [-0.2, -0.5, -0.9] : p.pull ? [-0.8, 0.5, 0.1] : [-0.6, 0.6, -0.6]);
    const wr = mix3(el, h, 0.88);
    limb(rig, sh, el, 6, 5.2, C.coat, { bias: 2 });
    limb(rig, el, wr, 4.8, 3.3, C.leather, {
      bias: 2.6,
      detail: (g, A, B) => { for (const t of [0, 0.35, 0.7, 1]) { const x = lerp(A[0], B[0], t), v = lerp(A[1], B[1], t); const nx = (B[1] - A[1]) * 0.4, ny = -(B[0] - A[0]) * 0.4; stroke(g, poly([[x - nx, v - ny], [x + nx, v + ny]], false), t % 1 ? '#3b2415' : C.gold, 1.2); } },
    });
    const H = rig.P(h);
    rig.add(H[2] + 4, (g) => vol(g, ellipse(H[0], H[1], 3, 3.1), C.skin, 2));
    // 어깨 갑옷
    const S = rig.P(add(sh, [0, side * 1, 1])), S2 = rig.P(add(mix3(sh, el, 0.4), [0, side * 1.5, 0]));
    rig.add((S[2] + S2[2]) / 2 + 4, (g) => vol(g, capsule(S, S2, 5.6, 6.6), C.coatDark, 4, {
      detail: (h2) => { for (const k of [0.45, 0.85, 1.25]) { const x = lerp(S[0], S2[0], k), v = lerp(S[1], S2[1], k); stroke(h2, ellipse(x, v + 1, 7, 3.6), C.gold, 0.9); } },
    }));
    return h;
  };
  const LH = arm(-1, p.L);
  const RH = arm(1, p.R);

  bow(rig, LH, RH, p);
  drawHead(rig, head, p, fl);
}

/** 활의 모습. wrap은 감은 끈, line은 활등을 따라 난 밝은 선, tip은 고자(활 끝)의 장식 */
const HORN_BOW = { wood: C.wood, line: '#e0a765', wrap: C.sash, tip: C.gold, half: 27, width: 1 };
let B = HORN_BOW, FRAME_NO = 0;

/** 각궁: 끝이 앞으로 되휘는 짧은 활 */
function bow(rig, G, RH, p) {
  const n = 12, half = B.half, pts = [];
  for (let i = -n; i <= n; i++) {
    const s = i / n, a = abs(s);
    const bend = -(p.pull ? 15 : 9) * a * a + (a > 0.72 ? (a - 0.72) * 26 : 0) + (p.vib ?? 0) * sin(a * 6);
    pts.push(rig.P(G.map((v, k) => v + p.bowUp[k] * s * half * (p.pull ? 0.9 : 1) + p.bowFwd[k] * (bend + 2))));
  }
  const mid = pts[n];
  const tips = [pts[2], pts[n * 2 - 2]];
  const hand = rig.P(RH);
  const depth = mid[2] + 6;
  if (p.power) {
    const t = rig.P(G.map((v, k) => v + p.bowFwd[k] * 12));
    rig.lights.push((g) => { glow(g, t[0], t[1], 20 * p.power, 'rgba(255,180,70,.6)'); glow(g, t[0], t[1], 7, 'rgba(255,248,215,.95)'); });
  }
  if (B.glow) rig.lights.push((g) => { for (const k of [2, 7, 12, 17, 22]) glow(g, pts[k][0], pts[k][1], B.glowSize ?? 8, `rgba(${B.glow},.3)`); });
  if (B.flame) rig.lights.push((g) => {
    // 활대를 타고 오르는 불꽃
    for (let i = 0; i < 11; i++) {
      const k = 1 + i * 2.2, a = pts[Math.min(n * 2, Math.round(k))], t = ((FRAME_NO * 0.37 + i * 0.61) % 1), x = a[0] + sin(i * 9 + FRAME_NO) * 2, y = a[1] - t * 15;
      glow(g, x, y, 5.6 * (1 - t) + 2, `rgba(255,${(190 - t * 130) | 0},40,${0.75 * (1 - t)})`); glow(g, x, y, 2.2 * (1 - t) + 0.6, 'rgba(255,244,190,.8)');
    }
  });
  rig.add(depth, (g) => {
    const string = p.pull ? [tips[0], hand, tips[1]] : [tips[0], tips[1]];
    stroke(g, poly(string, false), 'rgba(245,236,210,.95)', 0.8);
    const path = smooth(pts, false);
    stroke(g, path, '#1c0f08', 4.6 * B.width);
    stroke(g, path, B.wood, 3.2 * B.width);
    stroke(g, smooth(pts.map((q) => [q[0] - 0.7, q[1] - 0.5]), false), B.line, 0.9 * B.width);
    for (const k of [4, 8, 16, 20]) stroke(g, poly([pts[k], pts[k + 1]], false), B.wrap, 3.8 * B.width, 'butt');
    if (B.stripe) for (const k of [2, 5, 6, 10, 14, 18, 19, 22]) { const [a, b] = [pts[k], pts[k + 1]], m = mix3(a, b, 0.5), l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; stroke(g, poly([[m[0] - ((b[1] - a[1]) / l) * 2.2, m[1] + ((b[0] - a[0]) / l) * 2.2], [m[0] + ((b[1] - a[1]) / l) * 1.2, m[1] - ((b[0] - a[0]) / l) * 1.2]], false), B.stripe, 1.3); }
    if (B.wing) for (const [k, d] of [[3, -1], [21, 1]]) {
      // 활등에서 뻗은 깃 모양 장식
      const q = pts[k], f = rig.P(G.map((v, i) => v + p.bowUp[i] * (d * half * 0.98) + p.bowFwd[i] * B.wing)), c = pts[k - d * 3];
      vol(g, poly([q, f, c]), B.tip, 1.6, { light: 'rgba(255,255,255,.7)' });
    }
    stroke(g, smooth(pts.slice(n - 2, n + 3), false), '#231712', 4.4);
    for (const t of [pts[0], pts[n * 2]]) { g.fillStyle = B.tip; g.fill(ellipse(t[0], t[1], 1.6 * B.width, 1.6 * B.width)); }
    if (B.gem) { const m = rig.P(G.map((v, i) => v + p.bowFwd[i] * 3)); vol(g, ellipse(m[0], m[1], 2.2, 2.2), B.gem, 1.2, { light: 'rgba(255,255,255,.95)' }); }
    if (p.arrow) {
      const F = p.bowFwd, tip = rig.P(G.map((v, k) => v + F[k] * 12 + (k === 2 ? 1 : 0)));
      stroke(g, poly([hand, tip], false), '#1c0f08', 2.2);
      stroke(g, poly([hand, tip], false), '#e2c48d', 1.3);
      const dx = tip[0] - hand[0], dy = tip[1] - hand[1], l = Math.hypot(dx, dy) || 1, ux = dx / l, uy = dy / l;
      g.fillStyle = '#eef3f8';
      g.fill(poly([[tip[0] + ux * 5, tip[1] + uy * 5], [tip[0] - uy * 2, tip[1] + ux * 2], [tip[0] + uy * 2, tip[1] - ux * 2]]));
      stroke(g, poly([[hand[0] + ux * 1, hand[1] + uy], [hand[0] + ux * 7, hand[1] + uy * 7]], false), '#c8424a', 2.8, 'butt');
      
    }
  }, 'gear');
}

function drawHead(rig, hd, p, fl) {
  const H = rig.P(hd);
  const up = rig.P(add(hd, [0, 0, 10]));
  const ux = (up[0] - H[0]) / 10, uy = (up[1] - H[1]) / 10; // 머리의 위쪽 방향(쓰러질 때 함께 기운다)
  const rot = Math.atan2(ux, -uy);
  const pt = (f, r, u) => rig.P([hd[0] + f, hd[1] + r, hd[2] + u]);
  const front = rig.facing([1, 0, 0]);
  const N = rig.P([hd[0] - 0.5, 0, hd[2] - 9]);
  rig.add(N[2] + 3, (g) => vol(g, capsule(N, H, 3.6, 4), C.skin, 3));

  // 묶어 늘어뜨린 머리
  const t0 = pt(-6, 0, 2), t1 = pt(-10 - fl * 3, fl * 2, -11), t2 = pt(-10 - fl * 7, fl * 4, -26);
  rig.add(t1[2] + (front > 0 ? -5 : 7), (g) => {
    vol(g, capsule(t0, t1, 3.6, 3.2), C.hair, 3); vol(g, capsule(t1, t2, 3.2, 0.8), C.hair, 3);
    stroke(g, poly([[t0[0] - 2.6, t0[1] + 3], [t0[0] + 2.6, t0[1] + 3]], false), C.sash, 2);
  });

  rig.add(H[2] + 9, (g) => {
    const skull = ellipse(H[0], H[1], 7.6, 9.2, rot);
    if (front > 0.05 || abs(rig.c) > 0.9) {
      vol(g, skull, C.skin, 4, {
        detail: (h) => {
          // 옆머리와 뒤통수
          for (const s of [-1, 1]) {
            const e = pt(-3, s * 7, 2), j = pt(1.5, s * 7.2, -4);
            h.fillStyle = C.hair; h.fill(capsule(e, j, 5.4, 1.4));
          }
          const b = pt(-8, 0, 2); h.fillStyle = C.hair; h.fill(ellipse(b[0], b[1], 7.5, 9, rot));
          // 그늘진 눈매, 코, 입
          for (const s of [-1, 1]) {
            if (rig.facing([1, s * 0.55, 0]) < 0.12) continue;
            const e = pt(7, s * 3.2, 0.2), br0 = pt(7.4, s * 1.3, 2.2), br1 = pt(6, s * 5.4, 3.3);
            stroke(h, poly([br0, br1], false), '#1b1212', 1.25);
            if (p.shut || p.wince) stroke(h, poly([pt(7.4, s * 1.8, 0), pt(6.4, s * 4.8, 0.2)], false), '#1b1212', 0.9);
            else {
              h.fillStyle = '#f7f0e4'; h.fill(ellipse(e[0], e[1], 1.7, 1.05));
              h.fillStyle = '#1e1310'; h.fill(ellipse(e[0], e[1], 0.95, 1.05));
              stroke(h, poly([pt(7.4, s * 1.5, 1), pt(6.2, s * 5, 1)], false), '#1b1212', 0.75);
            }
          }
          stroke(h, poly([pt(8.4, 0, 0.6), pt(9.2, 0.6, -2.6), pt(8.2, 1, -3)], false), 'rgba(120,64,44,.8)', 0.8);
          stroke(h, poly([pt(7.8, -1.7, -5.4), pt(7.8, 1.7, -5.4)], false), '#8a4038', 0.95);
        },
      });
    } else vol(g, skull, C.hair, 4, { detail: (h) => fur(h, 3, [H[0] - 8, H[1] - 9, 16, 18], 1.6, 6, ['rgba(120,130,170,.3)'], 14) });
  });

  // 전립: 넓은 챙, 붉은 상모, 옥로와 꿩깃
  const brim = pt(0, 0, 6.5), brimUp = pt(0, 0, 9), crown = pt(-0.5, 0, 11), top = pt(-0.5, 0, 17);
  rig.add(H[2] + 13, (g) => {
    const flat = Math.max(0.36, abs(sin((rig.pitch ?? 0))) * 0.8);
    vol(g, ellipse(brim[0], brim[1], 16, 16 * flat, rot), '#17151b', 4, { light: 'rgba(200,205,235,.4)' });
    stroke(g, ellipse(brim[0], brim[1], 15, 15 * flat, rot), C.gold, 0.9);
    vol(g, capsule(brimUp, top, 8.6, 6.6), C.felt, 5, { light: 'rgba(210,215,245,.42)' });
    g.save(); g.clip(capsule(brimUp, top, 8.6, 6.6));
    stroke(g, smooth([[brimUp[0] - 9 * -uy, brimUp[1] - 9 * ux], [brimUp[0] - ux * 2.5, brimUp[1] - uy * 2.5 + 2.4], [brimUp[0] + 9 * -uy, brimUp[1] + 9 * ux]], false), C.sash, 3);
    g.restore();
    const f0 = pt(-2, 5, 14), f1 = pt(-13 - fl * 3, 9, 27), f2 = pt(-26 - fl * 5, 11 + fl, 25);
    const quill = smooth([f0, f1, f2], false);
    stroke(g, quill, '#23160e', 3.4); stroke(g, quill, '#b5762f', 2.3); stroke(g, quill, '#f0d9a0', 0.6);
    const tz = pt(-0.5, 0, 22), tt = pt(-9 - fl * 5, 0, 18);
    vol(g, capsule(top, tz, 1.4, 2), C.gold, 1.5);
    stroke(g, smooth([tz, [(tz[0] + tt[0]) / 2, tz[1] - 2], tt], false), '#5e1118', 4);
    stroke(g, smooth([tz, [(tz[0] + tt[0]) / 2, tz[1] - 2], tt], false), '#d23a45', 2.4);
    // 구슬 갓끈
    if (front > 0.05 && !p.pitch) for (const s of [-1, 1]) for (let k = 0; k < 5; k++) {
      const q = pt(4 + k * 0.4, s * (7.4 - k * 0.9), 4 - k * 4);
      g.fillStyle = k % 2 ? '#e8b64c' : '#58b89d'; g.fill(ellipse(q[0], q[1], 1, 1));
    }
  });
}

const archerWith = (look = {}) => {
  const own = { ...HORN_BOW, ...look };
  return { pose: (rig, info) => { B = own; FRAME_NO = info.i; pose(rig, info); }, hasSkill: true, scale: 0.95, gear: true };
};
export const archer = archerWith();
export const rareBow = archerWith({ wood: '#1f4f86', line: '#9fd2ff', wrap: '#e8edf4', tip: '#dfe8f2', half: 29, width: 1.15, gem: '#6fd0ff' });
export const heroBow = archerWith({ wood: '#4b2478', line: '#d9a8ff', wrap: '#e0b04a', tip: '#f0c860', half: 31, width: 1.25, wing: 9, gem: '#e06aff', glow: '180,90,255', glowSize: 7 });
export const legendBow = archerWith({ wood: '#c8912c', line: '#fff0b0', wrap: '#1f8a6a', tip: '#fff2c0', half: 33, width: 1.4, wing: 13, gem: '#58f0b8', glow: '255,200,80', glowSize: 11 });
export const flameBow = archerWith({ wood: '#3a1512', line: '#ff8a3a', wrap: '#c8371e', tip: '#ffb347', half: 32, width: 1.3, wing: 10, gem: '#ffd84a', glow: '255,110,30', glowSize: 10, flame: true });
export const tigerBow = archerWith({ wood: '#e9e6da', line: '#ffffff', wrap: '#23242e', tip: '#bfe6ff', half: 33, width: 1.4, stripe: '#1c1d28', wing: 11, gem: '#6fe8ff', glow: '140,210,255', glowSize: 11 });
