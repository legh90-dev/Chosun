import { abs, add, capsule, column, cos, ellipse, joint, legs, lerp, limb, mix3, PI, poly, run, sin, smooth, stroke, vol, yawed } from './human.js';
import { fur, glow, surfLine } from './paint.js';

const C = {
  coat: '#7c2a2c', coatDark: '#4e1a20', inner: '#e9e0cd', plate: '#2f343f', plateLight: '#59627a', sash: '#23262f', leather: '#5a3a24', gold: '#d8ad55',
  pants: '#2c2a33', boot: '#1f1c22', skin: '#d99f7c', hair: '#17151a', band: '#c33b36', wrap: '#d9cfba',
};
const unit = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); };

/** 기본 자세: 오른손에 뽑아 든 칼을 앞으로 낮게 겨누고, 왼손은 칼집을 짚는다 */
const READY = {
  yaw: -0.2, lean: 3, hip: 55, stance: [[-9, -9, 0], [10, 8, 0]],
  L: [6, -14, 57], R: [17, 13, 62], blade: [0.8, -0.1, 0.42], flat: [0, 1, 0], flutter: 0, head: 0,
};
/** 자세를 섞는다. 칼끝은 둥글게 돌아간다 */
const mix = (a, b, t) => ({
  ...a, yaw: lerp(a.yaw, b.yaw, t), lean: lerp(a.lean, b.lean, t), hip: lerp(a.hip, b.hip, t), stance: a.stance.map((s, i) => mix3(s, b.stance[i], t)),
  L: mix3(a.L, b.L, t), R: mix3(a.R, b.R, t), blade: unit(mix3(a.blade, b.blade, t)), flutter: lerp(a.flutter, b.flutter, t), trail: undefined, power: 0,
});

export function poseOf({ name, i, phase }) {
  if (name === 'idle') {
    const b = sin(phase);
    return { ...READY, hip: 55 + b * 0.6, chest: b, L: add(READY.L, [0, 0, b * 0.6]), R: add(READY.R, [0, 0, b * 1.2]), blade: unit([0.8, -0.1, 0.42 + b * 0.02]), flutter: b * 0.25 };
  }
  if (name === 'walk') {
    // 칼은 오른쪽 뒤로 늘어뜨리고 몸을 낮춰 달린다. 왼팔만 크게 젓는다.
    const r = run(phase, 6.5), sw = r.swing;
    return {
      ...READY, ...r, yaw: 0.08 + sw * 0.22, lean: 12, chest: -2,
      L: [4 - sw * 17, -16, r.hip + 8 + abs(sw) * 6], R: [-5 + sw * 6, 18, r.hip + 1 + abs(sw) * 2], blade: unit([-0.82, 0.2 + sw * 0.06, 0.18 - sw * 0.06]),
      flutter: 1.1 + sin(phase * 2) * 0.4, drag: 10,
    };
  }
  if (name === 'attack') {
    // 오른쪽 위에서 왼쪽 아래로 크게 벤다. 세 번째 칸에서 칼이 앞을 지난다.
    const wide = [[-15, -8, 0], [18, 7, 0]];
    const up = { ...READY, yaw: 0.85, lean: -2, hip: 54, stance: [[-10, -9, 0], [9, 8, 0]], R: [-8, 20, 92], L: [16, -12, 78], blade: unit([-0.55, 0.45, 0.75]), flutter: -0.3 };
    const cut = { ...READY, yaw: 0.05, lean: 10, hip: 49, stance: wide, R: [31, 6, 74], L: [-4, -19, 68], blade: unit([0.93, 0.25, 0.05]), flutter: 1.2, trail: unit([0.35, 0.95, 0.75]) };
    const end = { ...READY, yaw: -0.85, lean: 11, hip: 48, stance: wide, R: [20, -20, 56], L: [-12, -18, 66], blade: unit([0.45, -0.85, -0.22]), flutter: 1.5, trail: unit([0.95, 0.3, 0.1]) };
    return [up, { ...mix(up, cut, 0.45), R: [14, 18, 88], blade: unit([0.35, 0.95, 0.75]), trail: unit([-0.4, 0.6, 0.8]) }, cut, end, mix(end, READY, 0.4), mix(end, READY, 0.75)][i];
  }
  if (name === 'skill') {
    // 두 손으로 머리 위까지 들어 올렸다가 온몸을 실어 내려친다.
    const deep = [[-21, -8, 0], [22, 7, 0]];
    const high = { ...READY, yaw: 0.15, lean: -7, hip: 55, stance: [[-12, -9, 0], [8, 8, 0]], R: [-2, 5, 112], L: [-3, -4, 108], blade: unit([-0.75, 0.05, 0.6]), flutter: 0.4, power: 0.7, two: true };
    const chop = { ...READY, yaw: 0, lean: 15, hip: 44, stance: deep, R: [33, 3, 70], L: [27, -4, 66], blade: unit([0.98, 0, 0.12]), flutter: 1.8, trail: unit([0.1, 0.05, 1]), power: 1, two: true };
    const low = { ...chop, lean: 18, hip: 42, R: [30, 2, 54], L: [24, -4, 52], blade: unit([0.9, -0.05, -0.32]), trail: unit([0.95, 0, 0.3]), power: 0.6, flutter: 2 };
    return [high, { ...high, lean: -9, hip: 57, blade: unit([-0.45, 0.05, 0.9]), power: 1 }, chop, low, { ...mix(low, READY, 0.35), two: false }, mix(low, READY, 0.75)][i];
  }
  if (name === 'hit') return { ...READY, lean: i ? -5 : -12, hip: 52, L: [10, -21, 70], R: [9, 22, 66], blade: unit([0.5, 0.7, 0.2]), flutter: -0.8, head: -3, wince: true };
  const k = i / 5, fall = Math.min(1, k * k * 1.15);
  return {
    ...READY, hip: lerp(53, 50, k), lean: -6 * (1 - k), pitch: fall * 1.5, drop: fall * -43 + sin(k * PI) * -9,
    stance: [[lerp(-8, 6, k), -9, 0], [lerp(10, 5, k), 10, lerp(0, 4, k)]],
    L: mix3([10, -20, 72], [6, -32, 80], k), R: mix3([16, 16, 78], [6, 33, 76], k), blade: unit(mix3([0.6, 0.5, 0.3], [0.15, 0.9, 0.1], k)), flutter: -0.5 * (1 - k), wince: true, shut: k > 0.4, slide: k * 22,
  };
}

function pose(rig, info) {
  const p = poseOf(info);
  rig.pitch = p.pitch ?? 0;
  rig.pivot = 50;
  rig.off = [(p.slide ?? 0) * (0.35 + 0.65 * abs(rig.c)), 0, p.drop ?? 0];
  const { lean, yaw: y } = p;
  const chest = [lean, 0, p.hip + 30 + (p.chest ?? 0)], neck = [lean * 1.25, 0, p.hip + 42], head = [lean * 1.4 + 1 + p.head, 0, p.hip + 52];
  const fl = p.flutter, drag = p.drag ?? 0;

  rig.part = 'legs';
  legs(rig, p, { pants: C.pants, boot: C.boot, band: C.wrap, trim: C.wrap });
  // 짧은 전복 자락: 앞이 트여 다리가 드러난다
  const spread = abs(p.stance[0][0] - p.stance[1][0]);
  const mid = (p.stance[0][0] + p.stance[1][0]) / 2;
  column(rig, [
    { c: [lean * 0.4, 0, p.hip + 9], wr: 10.5, wf: 8.4, yaw: y * 0.6 },
    { c: [-drag * 0.3, 0, p.hip - 7], wr: 14, wf: 10.5 + spread * 0.1, yaw: y * 0.4 },
    { c: [mid * 0.5 - drag * 1.1 - fl * 2.5, fl * 1.5, p.hip - 24 + abs(fl) * 2.5], wr: 17.5 + abs(fl), wf: 12 + spread * 0.18, yaw: y * 0.3 },
  ], C.coat, 6, {
    depth: rig.P([1.5, 0, p.hip - 12])[2] + 9,
    detail: (g, surf) => {
      for (let a = -PI; a < PI; a += PI / 7) {
        const w = sin(a * 5 + fl * 3), line = [surf(0, a), surf(1, a + 0.05 * w), surf(2, a + 0.12 * w + fl * 0.05)];
        surfLine(g, line, 'rgba(38,6,14,.6)', 2);
        surfLine(g, line.map((q) => Object.assign([q[0] - 1.3, q[1]], { vis: q.vis })), 'rgba(255,170,150,.25)', 1);
      }
      const hem = [], hem2 = [];
      for (let a = -PI; a <= PI; a += 0.2) { const q = surf(2, a); hem.push(q); hem2.push(Object.assign([q[0], q[1] - 3.8], { vis: q.vis })); }
      surfLine(g, hem, C.sash, 4);
      surfLine(g, hem2, C.gold, 1);
      const s = [surf(0, 0.08), surf(2, 0.42), surf(2, -0.4)];
      if (s[0].vis) { g.fillStyle = C.pants; g.fill(poly(s)); stroke(g, poly([s[1], s[0], s[2]], false), C.gold, 1); }
    },
  });

  rig.part = 'upper';
  column(rig, [
    { c: neck, wr: 5.4, wf: 5.2, yaw: y },
    { c: [neck[0], 0, neck[2] - 4], wr: 15.5, wf: 7.6, yaw: y },
    { c: chest, wr: 15.5, wf: 10.4, yaw: y },
    { c: [lean * 0.5, 0, p.hip + 8], wr: 10.6, wf: 8.3, yaw: y * 0.6 },
  ], C.coat, 6, {
    bias: 3,
    detail: (g, surf) => {
      surfLine(g, [surf(0, 0.9), surf(1, 0.35), surf(2, -0.1)], C.inner, 3.2);
      surfLine(g, [surf(0, -0.9), surf(1, -0.3), surf(2, 0.12)], C.inner, 3);
      // 찰갑 흉갑: 가로로 겹친 쇠비늘과 두정
      for (const face of [0, PI]) {
        const at = (t, a) => { const i = Math.min(2, Math.floor(t)), A = surf(i, face + a), B = surf(i + 1, face + a), k = t - i; return Object.assign([lerp(A[0], B[0], k), lerp(A[1], B[1], k)], { vis: A.vis }); };
        const row = (t) => [-1.05, -0.7, -0.35, 0, 0.35, 0.7, 1.05].map((a) => at(t, a));
        if (!surf(2, face).vis) continue;
        const [top, bottom] = [row(1.55), row(2.8)];
        g.save();
        g.fillStyle = C.plate; g.fill(smooth([...top, ...bottom.reverse()]));
        for (const t of [1.8, 2.05, 2.3, 2.55]) { surfLine(g, row(t), 'rgba(6,8,16,.85)', 1.8); surfLine(g, row(t).map((q) => Object.assign([q[0], q[1] + 1.2], { vis: q.vis })), C.plateLight, 0.8); }
        for (const t of [1.67, 1.92, 2.17, 2.42]) for (const a of [-0.8, -0.4, 0, 0.4, 0.8]) { const q = at(t, a); g.fillStyle = C.gold; g.fill(ellipse(q[0], q[1] + 0.6, 0.75, 0.75)); }
        surfLine(g, row(1.55), C.gold, 1.2);
        g.restore();
      }
    },
  });
  column(rig, [
    { c: [lean * 0.5, 0, p.hip + 12], wr: 11.4, wf: 9.2, yaw: y * 0.6 },
    { c: [lean * 0.4, 0, p.hip + 4], wr: 11.8, wf: 9.6, yaw: y * 0.6 },
  ], C.sash, 3, {
    depth: rig.P(chest)[2] + 4,
    detail: (g, surf) => {
      const ring = []; for (let a = -PI; a < PI; a += 0.3) ring.push(surf(0, a));
      surfLine(g, ring.map((q) => Object.assign([q[0], q[1] + 3.4], { vis: q.vis })), C.band, 2.2);
      const b = surf(0, 0); if (b.vis) vol(g, ellipse(b[0], b[1] + 3.6, 3, 3), C.gold, 1.4);
    },
  });

  scabbard(rig, p);

  const arm = (side, hand) => {
    const sh = add(yawed(0, side * 14.5, 0, y), [neck[0], 0, neck[2] - 5]);
    const [el, h] = joint(sh, hand, 20, 20, side < 0 ? [-0.3, -0.5, -0.8] : [-0.6, 0.6, -0.5]);
    const wr = mix3(el, h, 0.88);
    limb(rig, sh, el, 6.4, 5.4, C.coat, { bias: 2 });
    limb(rig, el, wr, 5, 3.6, C.plate, {
      bias: 2.6,
      detail: (g, A, B) => { for (const t of [0, 0.3, 0.6, 1]) { const x = lerp(A[0], B[0], t), v = lerp(A[1], B[1], t), nx = (B[1] - A[1]) * 0.4, ny = -(B[0] - A[0]) * 0.4; stroke(g, poly([[x - nx, v - ny], [x + nx, v + ny]], false), t % 1 ? C.plateLight : C.gold, 1.2); } },
    });
    const H = rig.P(h);
    rig.add(H[2] + 4.5, (g) => vol(g, ellipse(H[0], H[1], 3.2, 3.3), C.skin, 2));
    const S = rig.P(add(sh, [0, side, 1.5])), S2 = rig.P(add(mix3(sh, el, 0.45), [0, side * 2, 0]));
    rig.add((S[2] + S2[2]) / 2 + 4, (g) => vol(g, capsule(S, S2, 6.4, 7.6), C.plate, 4, {
      detail: (q) => { for (const k of [0.3, 0.7, 1.1]) { const x = lerp(S[0], S2[0], k), v = lerp(S[1], S2[1], k); stroke(q, ellipse(x, v + 1, 8, 4), C.plateLight, 0.9); } stroke(q, ellipse(S2[0], S2[1] + 3.4, 8, 4), C.band, 1.6); },
    }));
    return h;
  };
  const RH = arm(1, p.R);
  arm(-1, p.two ? add(RH, p.blade.map((v) => v * -7)) : p.L);
  sword(rig, RH, p);
  drawHead(rig, head, p, fl);
}

/** 왼쪽 허리에 찬 칼집. 칼은 늘 손에 뽑아 들고 있으므로 비어 있다 */
function scabbard(rig, p) {
  const y = p.yaw * 0.5;
  const a = yawed(9, -12, p.hip + 8, y), b = yawed(-27, -15, p.hip - 9 - p.flutter * 2, y);
  const A = rig.P(a), Q = rig.P(b);
  rig.add((A[2] + Q[2]) / 2 + (rig.facing([0, -1, 0]) > 0 ? 8 : -5), (g) => vol(g, capsule(A, Q, 2.9, 2.2), '#1c1a22', 2.4, {
    light: 'rgba(210,215,245,.5)',
    detail: (h) => { for (const t of [0.04, 0.3, 0.38, 0.97]) { const x = lerp(A[0], Q[0], t), v = lerp(A[1], Q[1], t), n = unit([-(Q[1] - A[1]), Q[0] - A[0]]); stroke(h, poly([[x - n[0] * 4, v - n[1] * 4], [x + n[0] * 4, v + n[1] * 4]], false), C.gold, 1.7); } },
  }));
}

/** 검의 모습. edge는 날, core는 칼등, guard는 코등이, wrap은 자루 */
const IRON = { edge: '#eef2f8', core: '#8d97a8', guard: C.gold, wrap: '#3a2018', length: 46, width: 1, trail: '205,222,255' };
let K = IRON, FRAME_NO = 0;

/** 환도: 살짝 휜 외날 칼 */
function sword(rig, G, p) {
  const { length: L, width: W } = K;
  const along = (d, t) => add(G, d.map((v, i) => v * t + (i === 2 ? (t / L) * (t / L) * 2.5 : 0)));
  const at = (t) => rig.P(along(p.blade, t));
  const pts = [4, 14, 24, 34, L].map(at), pommel = at(-9), collar = at(3.5), tip = pts[4];
  const depth = (rig.P(G)[2] + tip[2]) / 2 + 5;
  const n = unit([-(tip[1] - collar[1]), tip[0] - collar[0]]);
  if (p.trail) {
    // 칼이 지나온 자리에 남는 바람
    const steps = Array.from({ length: 9 }, (_, i) => unit(mix3(p.trail, p.blade, i / 8)));
    const outer = steps.map((d) => rig.P(along(d, L + 3))), inner = steps.map((d) => rig.P(along(d, L * 0.42)));
    rig.lights.push((g) => {
      for (let i = 0; i < 8; i++) { g.fillStyle = `rgba(${K.trail},${0.05 + (i / 8) * 0.3})`; g.fill(poly([outer[i], outer[i + 1], inner[i + 1], inner[i]])); }
      stroke(g, smooth(outer.slice(2), false), `rgba(255,255,255,.75)`, 1.1);
    });
  }
  if (p.power) rig.lights.push((g) => { for (let i = 1; i < 5; i++) glow(g, pts[i][0], pts[i][1], 9 * p.power, `rgba(${K.trail},.35)`); });
  if (K.glow) rig.lights.push((g) => { for (const q of pts) glow(g, q[0], q[1], K.glowSize ?? 8, `rgba(${K.glow},.3)`); });
  if (K.flame) rig.lights.push((g) => {
    for (let i = 0; i < 11; i++) {
      const q = at(6 + i * 4), t = (FRAME_NO * 0.37 + i * 0.61) % 1, x = q[0] + sin(i * 9 + FRAME_NO) * 2, v = q[1] - t * 14;
      glow(g, x, v, 5.4 * (1 - t) + 2, `rgba(255,${(190 - t * 130) | 0},40,${0.75 * (1 - t)})`); glow(g, x, v, 2.2 * (1 - t) + 0.6, 'rgba(255,244,190,.8)');
    }
  });
  rig.add(depth, (g) => {
    stroke(g, poly([pommel, collar], false), '#140b08', 5.2);
    stroke(g, poly([pommel, collar], false), K.wrap, 3.6);
    for (const t of [-7, -4, -1, 2]) { const q = at(t); stroke(g, poly([[q[0] - n[0] * 1.8, q[1] - n[1] * 1.8], [q[0] + n[0] * 1.8, q[1] + n[1] * 1.8]], false), K.guard, 0.8); }
    vol(g, ellipse(pommel[0], pommel[1], 2.3, 2.3), K.guard, 1.4);
    const w = (q, k) => [q[0] + n[0] * k * W, q[1] + n[1] * k * W];
    const blade = smooth([w(pts[0], -2.3), w(pts[1], -2.4), w(pts[2], -2.3), w(pts[3], -1.9), tip, w(pts[3], 1.5), w(pts[2], 1.8), w(pts[1], 1.9), w(pts[0], 1.9)]);
    vol(g, blade, K.core, 1.4, { light: 'rgba(255,255,255,.8)', line: 'rgba(12,14,24,.9)', lw: 0.9 });
    stroke(g, smooth(pts.map((q) => w(q, -1.1)), false), K.edge, 1.5 * W);
    if (K.stripe) for (const t of [12, 20, 28, 36]) { const q = at(t); stroke(g, poly([w(q, -2), w([q[0] + 1.6, q[1] + 1], 1.4)], false), K.stripe, 1.4); }
    const guard = [w(collar, -4.6), w(collar, 4.6)];
    stroke(g, poly(guard, false), '#1c1008', 4.2); stroke(g, poly(guard, false), K.guard, 2.8);
    if (K.wing) for (const s of [-1, 1]) { const o = w(collar, s * 4), f = at(3 + K.wing); vol(g, poly([o, w(f, s * 7), w(at(6), s * 1.6)]), K.guard, 1.4, { light: 'rgba(255,255,255,.7)' }); }
    if (K.gem) vol(g, ellipse(collar[0], collar[1], 2, 2), K.gem, 1.1, { light: 'rgba(255,255,255,.95)' });
    // 자루 끝의 술
    const t1 = [pommel[0] - 2 - p.flutter * 3, pommel[1] + 8];
    stroke(g, smooth([pommel, [(pommel[0] + t1[0]) / 2 + 1, pommel[1] + 4], t1], false), K.tassel ?? C.band, 2);
  }, 'gear');
}

function drawHead(rig, hd, p, fl) {
  const pt = (f, r, u) => rig.P([hd[0] + f, hd[1] + r, hd[2] + u]);
  const H = rig.P(hd), up = pt(0, 0, 10);
  const rot = Math.atan2((up[0] - H[0]) / 10, -(up[1] - H[1]) / 10);
  const front = rig.facing([1, 0, 0]);
  const N = rig.P([hd[0] - 0.5, 0, hd[2] - 9]);
  rig.add(N[2] + 3, (g) => vol(g, capsule(N, H, 4, 4.2), C.skin, 3));
  // 뒤로 흩날리는 긴 머리와 머리띠 끈
  const t0 = pt(-6, 0, 8), t1 = pt(-13 - fl * 4, fl * 2, 2), t2 = pt(-17 - fl * 9, fl * 4, -13 + fl * 4), t3 = pt(-15 - fl * 12, fl * 5, -25 + fl * 8);
  rig.add(t1[2] + (front > 0 ? -6 : 8), (g) => {
    vol(g, capsule(t0, t1, 4.4, 4.2), C.hair, 3); vol(g, capsule(t1, t2, 4.2, 3), C.hair, 3); vol(g, capsule(t2, t3, 3, 0.7), C.hair, 2.4);
    for (const s of [-1, 1]) stroke(g, smooth([pt(-7, s, 3), pt(-14 - fl * 6, s * 4, 0 + fl), pt(-20 - fl * 11, s * 5 + fl * 2, -8 + fl * 5)], false), C.band, 2);
  });
  rig.add(H[2] + 9, (g) => {
    const skull = ellipse(H[0], H[1], 7.8, 9.3, rot);
    if (front > 0.05 || abs(rig.c) > 0.9) {
      vol(g, skull, C.skin, 4, {
        detail: (h) => {
          for (const s of [-1, 1]) { h.fillStyle = C.hair; h.fill(capsule(pt(-3, s * 7, 3), pt(1.5, s * 7.4, -3.5), 5.4, 1.6)); }
          const b = pt(-8, 0, 2); h.fillStyle = C.hair; h.fill(ellipse(b[0], b[1], 7.5, 9.2, rot));
          for (const s of [-1, 1]) {
            if (rig.facing([1, s * 0.55, 0]) < 0.12) continue;
            const e = pt(7, s * 3.2, -0.2);
            stroke(h, poly([pt(7.6, s * 1.2, 1.5), pt(6, s * 5.6, 3.2)], false), '#17100f', 1.6);
            if (p.shut || p.wince) stroke(h, poly([pt(7.4, s * 1.8, -0.4), pt(6.4, s * 4.8, -0.2)], false), '#1b1212', 0.9);
            else {
              h.fillStyle = '#f7f0e4'; h.fill(ellipse(e[0], e[1], 1.7, 0.95));
              h.fillStyle = '#1e1310'; h.fill(ellipse(e[0], e[1], 0.95, 0.95));
            }
          }
          stroke(h, poly([pt(8.4, 0, 0.4), pt(9.3, 0.6, -2.8), pt(8.2, 1, -3.2)], false), 'rgba(120,60,40,.85)', 0.9);
          stroke(h, poly([pt(7.8, -1.9, -5.8), pt(7.9, 1.6, -5.6)], false), '#83382f', 1);
          // 왼뺨의 칼자국
          if (rig.facing([1, -0.6, 0]) > 0.1) stroke(h, poly([pt(7, -4.6, -1.6), pt(6.6, -3.6, -5)], false), 'rgba(160,60,50,.9)', 0.9);
        },
      });
    } else vol(g, skull, C.hair, 4, { detail: (h) => fur(h, 3, [H[0] - 8, H[1] - 9, 16, 18], 1.6, 6, ['rgba(120,130,170,.3)'], 14) });
    // 앞머리와 붉은 머리띠
    const cap = pt(-2.2, 0, 4.8);
    g.save(); g.clip(ellipse(H[0], H[1], 8.6, 10.2, rot));
    vol(g, ellipse(cap[0], cap[1] - 2.4, 9.4, 6.6, rot), C.hair, 3, { light: 'rgba(170,180,220,.4)' });
    g.restore();
    const band = [[-1, 5], [-0.5, 4.4], [0, 4.1], [0.5, 4.4], [1, 5]].map(([r, u]) => pt((front > 0 ? 1 : -1) * 7.6 * (1 - abs(r) * 0.75), r * 7.9, u));
    if (abs(front) > 0.05) { stroke(g, smooth(band, false), '#4e1216', 3.8); stroke(g, smooth(band, false), C.band, 2.6); }
    else { const s = [pt(7.4, 0, 4.2), pt(0, 7.8 * (rig.s > 0 ? 1 : -1), 4.6), pt(-7.4, 0, 4.6)]; stroke(g, smooth(s, false), '#4e1216', 3.8); stroke(g, smooth(s, false), C.band, 2.6); }
    if (front > 0) { const m = pt(8, 0, 4.2); vol(g, ellipse(m[0], m[1], 2, 1.9), C.gold, 1.1); }
  });
  // 상투
  const k0 = pt(-2, 0, 9), k1 = pt(-3.4, 0, 14.5);
  rig.add(H[2] + 12, (g) => {
    vol(g, capsule(k0, k1, 4, 3.7), C.hair, 3, { light: 'rgba(170,180,220,.45)' });
    const m = [(k0[0] + k1[0]) / 2, (k0[1] + k1[1]) / 2]; stroke(g, poly([[m[0] - 4, m[1]], [m[0] + 4, m[1]]], false), C.gold, 1.7);
  });
}

const swordWith = (look = {}) => {
  const own = { ...IRON, ...look };
  return { pose: (rig, info) => { K = own; FRAME_NO = info.i; pose(rig, info); }, hasSkill: true, scale: 0.95, gear: true };
};
export const swordsman = swordWith();
export const rareSword = swordWith({ core: '#3f79b8', edge: '#d8efff', guard: '#dfe8f2', wrap: '#1c2f4e', length: 49, width: 1.1, gem: '#6fd0ff', trail: '130,200,255' });
export const heroSword = swordWith({ core: '#7a45b4', edge: '#f0dcff', guard: '#f0c860', wrap: '#2a1648', length: 51, width: 1.25, wing: 5, gem: '#e06aff', glow: '180,90,255', glowSize: 8, trail: '205,140,255' });
export const legendSword = swordWith({ core: '#d9a53a', edge: '#fffbe0', guard: '#fff2c0', wrap: '#1f5a4a', length: 54, width: 1.4, wing: 7, gem: '#58f0b8', glow: '255,200,80', glowSize: 11, trail: '255,220,120' });
export const flameSword = swordWith({ core: '#c8371e', edge: '#ffd98a', guard: '#3a1512', wrap: '#5a1c12', length: 52, width: 1.35, wing: 6, gem: '#ffd84a', glow: '255,110,30', glowSize: 10, flame: true, trail: '255,150,60' });
export const tigerSword = swordWith({ core: '#dfe6ee', edge: '#ffffff', guard: '#23242e', wrap: '#e9e6da', length: 54, width: 1.4, stripe: '#1c1d28', wing: 6, gem: '#6fe8ff', glow: '140,210,255', glowSize: 11, trail: '170,235,255' });
