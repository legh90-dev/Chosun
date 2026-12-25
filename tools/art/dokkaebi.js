import { capsule, column, ellipse, fur, glow, joint, lerp, limb, mix3, poly, smooth, stroke, surfLine, vol, rng, sin, cos, PI, abs, max } from './paint.js';

// 우리 설화의 도깨비에는 뿔이 없다. 산발한 머리, 부리부리한 눈, 방망이로 위압감을 낸다.
const DOKKAEBI = {
  skin: '#4d7a72', skinD: '#2f5450', hair: '#1c1310', tiger: '#c5822f', cloth: '#6b2027', rope: '#c9ab74', wood: '#5b371d', iron: '#6f747d', bead: '#8d3b22',
  nose: '#5d8b80', eye: '#ffd34a', eyeGlow: 'rgba(255,205,60,.45)', fangs: true, tattoo: 'rgba(210,60,50,.75)', pattern: true, weapon: 'club', build: 1, topknot: true, beard: true, hem: '#f0dfbb', trim: '#d8a748',
};
/**
 * 지금 그리는 거한이나 사람. weapon: club|blade|spear|staff|bow|none, bladeLen은 칼이나 창의 길이, mask는 얼굴을 가린 천의 색, bald는 삭발.
 * torso, arm, leg를 정하면 그 부위에 살 대신 옷이나 갑옷을 입힌다
 */
let C = DOKKAEBI;
const add = (a, b) => a.map((v, i) => v + b[i]);
const yawed = (f, r, u, y) => [f * cos(y) - r * sin(y), f * sin(y) + r * cos(y), u];
const READY = { yaw: 0.1, lean: 6, hip: 40, feet: [[7, -12, 0], [-6, 12, 0]], L: [17, -27, 42], R: [17, 26, 46], club: [0.35, 0.5, 0.95], jaw: 0.2 };

function poseOf(info) {
  const p = clubPose(info), { name, i } = info;
  if (C.weapon === 'bow') {
    // 활은 왼손에 들고, 공격할 때 오른손으로 시위를 당긴다
    const aim = name === 'attack', k = aim ? (i < 3 ? [0.45, 0.85, 1][i] : [0.1, 0, 0][i - 3]) : 0;
    if (aim) return { ...READY, yaw: 0.75, lean: 2, feet: [[9, -12, 0], [-9, 12, 0]], L: [33, -12, 78], R: [24 - 28 * k, -4 + 16 * k, 78], club: [0.05, -0.1, 1], jaw: 0, draw: k, loose: i === 3 };
    return { ...p, L: add(p.L, [5, 0, 8]), club: [0.25, 0, 1] };
  }
  if (['spear', 'staff'].includes(C.weapon) && name === 'attack') {
    // 뒤로 당겼다가 곧게 찌른다
    const k = i < 3 ? -[0.5, 0.85, 1][i] : [1, 0.9, 0.4][i - 3];
    return { ...READY, yaw: 0.5 - 0.3 * k, lean: 7 + 7 * k, hip: 38, feet: [[15, -12, 0], [-13, 12, 0]], L: [23 + 9 * k, -12, 60], R: [8 + 17 * k, 14, 56], club: [1, -0.32, 0.06], jaw: 0.2 };
  }
  if (['spear', 'staff'].includes(C.weapon) && ['idle', 'walk'].includes(name)) return { ...p, club: [0.12, 0.1, 1] };
  return p;
}
function clubPose({ name, i, t, phase }) {
  if (name === 'idle') { const b = sin(phase); return { ...READY, hip: 40 + b * 0.8, chest: b * 1.5, L: add(READY.L, [0, 0, b]), R: add(READY.R, [0, 0, b]) }; }
  if (name === 'walk') {
    const foot = (a, r) => [15 * cos(a), r, max(0, -sin(a)) * 9], s = cos(phase);
    return { ...READY, yaw: s * 0.22, lean: 9, hip: 40 + abs(sin(phase)) * 2.6 - 1, sway: s * 2.5, feet: [foot(phase, -11), foot(phase + PI, 11)], L: [15 - s * 13, -27, 44], R: [17 + s * 8, 26, 47], club: [0.2 + s * 0.12, 0.45, 1] };
  }
  if (name === 'attack') {
    // 0~2 방망이를 머리 뒤로 치켜들고, 3 내려찍고, 4~5 충격을 버틴다
    if (i < 3) { const k = [0.55, 0.9, 1][i]; return { ...READY, yaw: 0.65 * k, lean: 6 - 13 * k, hip: 40 + 2 * k, feet: [[13, -12, 0], [-11, 12, 0]], L: mix3(READY.L, [24, -18, 78], k), R: mix3(READY.R, [-1, 21, 108], k), club: mix3(READY.club, [-0.85, 0.05, 0.62], k), jaw: k }; }
    const k = i === 5 ? 0.55 : 1;
    return { ...READY, yaw: -0.55 * k, lean: lerp(6, 21, k), hip: lerp(40, 33, k), feet: [[21, -13, 0], [-15, 13, 0]], L: [6, -30, 52], R: mix3(READY.R, [35, 5, i === 3 ? 40 : 34], k), club: mix3(READY.club, [0.92, -0.05, i === 3 ? -0.3 : -0.5], k), jaw: k, slam: i === 3 };
  }
  if (name === 'hit') return { ...READY, lean: -7 + i * 3, yaw: -0.35, hip: 39, L: [4, -33, 62], R: [7, 31, 58], club: [-0.2, 0.7, 0.75], jaw: 0.8, wince: true };
  const f = Math.min(1, t * t * 1.1);
  return { ...READY, pitch: f * 1.5, drop: f * -30, lean: -4, slide: f * 26, feet: [[8, -12, 0], [2, 14, f * 5]], L: mix3([4, -33, 66], [0, -40, 62], t), R: mix3([7, 32, 62], [0, 40, 62], t), club: mix3([0.1, 0.7, 0.75], [0, 0.95, 0.3], t), jaw: 0.6, wince: t > 0.3 };
}

const k3 = (o) => (o === 5 ? 'rgba(255,240,210,.18)' : 'rgba(6,8,14,.5)');
function pose(rig, info) {
  const p = poseOf(info), y = p.yaw, W = C.build;
  rig.pitch = p.pitch ?? 0; rig.pivot = 40; rig.off = [(p.slide ?? 0) * (0.35 + 0.65 * abs(rig.c)), p.sway ?? 0, p.drop ?? 0];
  const L = p.lean, ch = [L, 0, p.hip + 34 + (p.chest ?? 0)], nk = [L * 1.35 + 2, 0, p.hip + 48];
  [-1, 1].forEach((s, i) => {
    const ft = p.feet[i], h = [0, s * 8, p.hip - 1];
    const [k, an] = joint(h, [ft[0] - 1, ft[1], ft[2] + 7], 20, 19, [1, s * 0.35, 0]);
    limb(rig, h, k, 10.5 * W, 8 * W, C.leg ?? C.skin);
    limb(rig, k, an, 8 * W, 6 * W, C.leg ?? C.skin, { bias: 0.4, detail: (g, A, B) => { for (const t of [0.35, 0.6, 0.85]) stroke(g, poly([[lerp(A[0], B[0], t) - 9, lerp(A[1], B[1], t) - 2], [lerp(A[0], B[0], t) + 9, lerp(A[1], B[1], t) + 2]], false), t === 0.6 ? '#8d744c' : C.rope, 2.4); } });
    limb(rig, [an[0] - 2, an[1], an[2] - 3], [an[0] + 10, an[1], an[2] - 4], 5.4 * W, 4.6 * W, C.skinD, { bias: 0.5 });
  });
  // 호피 치마와 붉은 천
  const sp = abs(p.feet[0][0] - p.feet[1][0]);
  column(rig, [
    { c: [L * 0.3, 0, p.hip + 9], wr: 17, wf: 13 }, { c: [0, 0, p.hip - 5], wr: 19, wf: 14 + sp * 0.1 }, { c: [-2, 0, p.hip - 19], wr: 20, wf: 14 + sp * 0.22 },
  ], C.tiger, 7, {
    depth: rig.P([1, 0, p.hip - 5])[2] + 10,
    detail: (g, surf) => {
      const r = rng(4);
      for (let a = -PI; a < PI; a += 0.32) {
        const q0 = surf(0, a), q1 = surf(1, a + 0.12), q2 = surf(2, a);
        if (!C.pattern) surfLine(g, [q0, q1, q2], 'rgba(8,6,10,.45)', 1.8);
        else if (q0.vis && q2.vis) for (let k = 0; k < 3; k++) { const m = mix3(k ? q1 : q0, q2, r() * 0.8); stroke(g, smooth([[m[0] - 4, m[1] - 1.5], [m[0], m[1] + 1.2], [m[0] + 4, m[1] - 0.6]], false), '#2a150b', 1.8); }
      }
      const hem = []; for (let a = -PI; a <= PI; a += 0.2) hem.push(surf(2, a));
      surfLine(g, hem, C.hem, 3.4);
      const fl = [surf(0, 0.34), surf(2, 0.36), surf(2, -0.36), surf(0, -0.34)];
      if (fl[0].vis && fl[3].vis) { g.fillStyle = C.cloth; g.fill(poly(fl)); stroke(g, poly([fl[1], fl[2]], false), C.trim, 3.4); stroke(g, poly([mix3(fl[0], fl[3], 0.5), mix3(fl[1], fl[2], 0.5)], false), 'rgba(30,4,10,.6)', 1.6); }
    },
  });
  // 상체: 떡 벌어진 어깨와 배
  column(rig, [
    { c: [nk[0], 0, nk[2] + 1], wr: 9 * W, wf: 8, yaw: y }, { c: [nk[0], 0, nk[2] - 7], wr: 23 * W, wf: 11.5, yaw: y }, { c: ch, wr: 24 * W, wf: 15, yaw: y },
    { c: [L * 0.6, 0, p.hip + 17], wr: 18.5 * W, wf: 15, yaw: y * 0.6 }, { c: [L * 0.3, 0, p.hip + 7], wr: 17 * W, wf: 13, yaw: y * 0.4 },
  ], C.torso ?? C.skin, 9, {
    bias: 3,
    detail: (g, surf) => {
      const dark = C.lineDark ?? 'rgba(12,34,36,.75)', lit = C.lineLit ?? 'rgba(190,232,214,.32)';
      if (C.torso) {
        if (C.plates) {
          // 비늘처럼 엮은 갑옷
          for (const i of [1, 2, 3]) for (const o of [0, 5, 10]) surfLine(g, Array.from({ length: 25 }, (_, k) => { const q = surf(i, -PI + (k * PI) / 12); return Object.assign([q[0], q[1] + o + (k % 2) * 2.4], { vis: q.vis }); }), k3(o), 1.2);
          surfLine(g, [surf(1, 0.1), surf(2, 0), surf(3, 0), surf(4, 0)], C.trim, 2.6);
          surfLine(g, Array.from({ length: 21 }, (_, k) => surf(1, -PI + (k * PI) / 10)), C.trim, 2.4);
          if (C.crack) for (const a of [0.5, -0.8, PI + 0.4]) surfLine(g, [surf(1, a), surf(2, a + 0.25), surf(2, a - 0.05), surf(3, a + 0.2)].map((q, i) => Object.assign([q[0], q[1] + i * 3], { vis: q.vis })), C.crack, 1.6);
        } else {
          // 엇갈려 여민 저고리
          surfLine(g, [surf(0, 0.9), surf(1, 0.4), surf(2, 0.05), surf(3, -0.5)], C.collar ?? '#d9cfb8', 3);
          surfLine(g, [surf(0, -0.9), surf(1, -0.35), surf(2, 0)], C.collar ?? '#d9cfb8', 3);
          for (const a of [0.9, -0.9, PI, PI - 0.8, PI + 0.8]) surfLine(g, [surf(1, a), surf(2, a), surf(3, a)], 'rgba(8,8,14,.4)', 1.5);
        }
        surfLine(g, Array.from({ length: 21 }, (_, i) => { const q = surf(4, -PI + (i * PI) / 10); return Object.assign([q[0], q[1] - 1], { vis: q.vis }); }), C.rope, 5);
        return;
      }
      for (const s of [-1, 1]) {
        surfLine(g, [surf(2, s * 0.06), surf(2, s * 0.5), surf(2, s * 0.95), surf(1, s * 1.15)].map((q, i) => Object.assign([q[0], q[1] + (i < 3 ? 4 : 2)], { vis: q.vis })), dark, 2);
        surfLine(g, [surf(1, s * 0.3), surf(1, s * 0.7)].map((q) => Object.assign([q[0], q[1] + 5], { vis: q.vis })), lit, 4);
        surfLine(g, [surf(2, PI + s * 0.2), surf(3, PI + s * 0.5)], dark, 1.8);
      }
      surfLine(g, [surf(1, 0), surf(2, 0), surf(3, 0), surf(4, 0)], dark, 1.5);
      surfLine(g, [surf(1, PI), surf(2, PI), surf(3, PI), surf(4, PI)], dark, 2);
      for (const k of [0.25, 0.65]) surfLine(g, [-0.5, 0, 0.5].map((a) => { const q = surf(3, a); return Object.assign([q[0], q[1] - 9 + k * 15], { vis: q.vis }); }), dark, 1.2);
      // 소용돌이 문신
      if (C.tattoo) for (const a of [0.75, PI - 0.7, PI + 0.7]) { const q = surf(2, a); if (q.vis) for (const r of [5, 2.6]) { g.strokeStyle = C.tattoo; g.lineWidth = 1.4; g.beginPath(); g.arc(q[0], q[1] - 6, r, 0.5, 5.4); g.stroke(); } }
      surfLine(g, Array.from({ length: 21 }, (_, i) => { const q = surf(4, -PI + (i * PI) / 10); return Object.assign([q[0], q[1] - 1], { vis: q.vis }); }), C.rope, 4);
    },
  });
  // 굵은 염주
  const bd = rig.P(ch)[2] + 9;
  for (let i = 0; C.bead && i < 18; i++) {
    const a = -PI + (i / 18) * PI * 2, ff = cos(a), drop = ff > 0 ? ff * 13 : 0;
    const q = [nk[0] + cos(y + a) * 13, sin(y + a) * 14, nk[2] - 3 - drop];
    if (rig.facing([cos(y + a), sin(y + a), 0]) < -0.1) continue;
    const Q = rig.P(q); rig.add(bd, (g) => vol(g, ellipse(Q[0], Q[1], 2.7, 2.7), i % 6 === 3 ? '#d8a748' : C.bead, 2));
  }
  let RH;
  for (const [s, hand] of [[-1, p.L], [1, p.R]]) {
    const sh = add(yawed(0, s * 22 * W, 0, y), [nk[0], 0, nk[2] - 9]);
    const [el, h] = joint(sh, hand, 24, 23, [-0.6, s * 0.7, -0.4]);
    limb(rig, sh, el, 10.5 * W, 8.2 * W, C.arm ?? C.skin, { bias: 4, detail: (g, A, B) => { stroke(g, capsule(mix3(A, B, 0.15), mix3(A, B, 0.6), 4, 3), 'rgba(190,232,214,.18)', 3); } });
    limb(rig, el, h, 8.4 * W, 6 * W, C.fore ?? C.skin, { bias: 5, detail: (g, A, B) => { for (const t of [0.5, 0.62, 0.74, 0.86]) { const x = lerp(A[0], B[0], t), v = lerp(A[1], B[1], t), nx = (B[1] - A[1]) * 0.5, ny = -(B[0] - A[0]) * 0.5; stroke(g, poly([[x - nx, v - ny], [x + nx, v + ny]], false), t === 0.62 ? '#2f1a10' : '#7d2a26', 2.2); } } });
    const H = rig.P(h);
    rig.add(H[2] + 7, (g) => vol(g, ellipse(H[0], H[1], 6.2, 5.8), C.skin, 3, { detail: (k) => { for (const o of [-2.4, 0, 2.4]) stroke(k, poly([[H[0] + o, H[1] - 2], [H[0] + o, H[1] + 5]], false), 'rgba(12,34,36,.6)', 0.9); } }));
    if (C.plates) { const S = rig.P([sh[0], sh[1] + s * 2, sh[2] + 3]); rig.add(S[2] + 12, (g) => { for (const o of [6, 0]) vol(g, ellipse(S[0], S[1] + o, 12 - o * 0.3, 7.4), C.torso, 4, { detail: (k) => stroke(k, ellipse(S[0], S[1] + o, 10, 5.4), C.trim, 1.2) }); }); }
    if (s > 0) RH = h;
  }
  if (C.weapon === 'bow') drawBow(rig, p);
  else if (C.weapon !== 'none') {
  // 쇠테와 징을 박은 도깨비방망이
  const n = Math.hypot(...p.club), dir = p.club.map((v) => v / n);
  const at = (k) => rig.P(RH.map((v, i) => v + dir[i] * k));
  const pole = C.weapon === 'spear' || C.weapon === 'staff';
  const K0 = at(pole ? -34 : -10), K1 = at(14), K2 = at(C.weapon === 'blade' ? (C.bladeLen ?? 56) : pole ? 58 : 48);
  rig.add((K0[2] + K2[2]) / 2 + 5, (g) => {
    if (pole) {
      const n0 = Math.atan2(K2[1] - K1[1], K2[0] - K1[0]), ox = -sin(n0), oy = cos(n0), T = at(77);
      vol(g, capsule(K0, K2, 2.1, 2.1), C.wood, 1.8);
      if (C.weapon === 'spear') { vol(g, poly([[K2[0] + ox * 3.6, K2[1] + oy * 3.6], T, [K2[0] - ox * 3.6, K2[1] - oy * 3.6]]), C.iron, 1.8, { light: 'rgba(255,255,255,.9)' }); stroke(g, poly([[K2[0] + ox * 4, K2[1] + oy * 4], [K2[0] - ox * 4, K2[1] - oy * 4]], false), C.cloth, 3.4); }
      else { g.strokeStyle = '#2a1c0c'; g.lineWidth = 3.4; g.beginPath(); g.arc(T[0], T[1], 6.4, 0, 7); g.stroke(); g.strokeStyle = C.trim; g.lineWidth = 2.2; g.stroke(); }
      return;
    }
    if (C.weapon === 'blade') {
      // 칼날이 넓은 큰 칼
      const lx = K2[0] - K1[0], ly = K2[1] - K1[1], ll = Math.hypot(lx, ly) || 1, ox = -ly / ll, oy = lx / ll, bw = C.bladeWidth ?? 5;
      const e = (t, o) => [lerp(K1[0], K2[0], t) + ox * o, lerp(K1[1], K2[1], t) + oy * o];
      vol(g, capsule(K0, at(10), 2.6, 2.8), C.wood, 2.4, { detail: (h) => { for (const t of [-6, -1, 4]) { const q = at(t); stroke(h, poly([[q[0] - ox * 4, q[1] - oy * 4], [q[0] + ox * 4, q[1] + oy * 4]], false), C.trim, 1.2); } } });
      vol(g, smooth([e(-0.08, -bw * 0.6), e(0.5, -bw * 0.7), e(1, -bw * 0.1), e(0.86, bw), e(0.45, bw * 0.9), e(-0.08, bw * 0.55)]), C.iron, 2.6, { light: 'rgba(255,255,255,.85)', detail: (h) => stroke(h, smooth([e(0, bw * 0.2), e(0.5, bw * 0.3), e(0.92, bw * 0.45)], false), C.edge ?? 'rgba(20,24,34,.5)', 1.3) });
      vol(g, capsule(e(-0.1, -bw), e(-0.1, bw), 2, 2), C.trim, 1.6);
      return;
    }
    vol(g, capsule(K0, K1, 2.9, 4), C.wood, 3);
    vol(g, capsule(K1, K2, 5, 9.6), C.wood, 7, {
      detail: (h) => {
        const nx = -(K2[1] - K1[1]), ny = K2[0] - K1[0], l = Math.hypot(nx, ny) || 1;
        for (const o of [-0.5, 0.1, 0.6]) stroke(h, poly([[K1[0] + (nx / l) * o * 5, K1[1] + (ny / l) * o * 5], [K2[0] + (nx / l) * o * 10, K2[1] + (ny / l) * o * 10]], false), 'rgba(24,10,4,.6)', 1);
        for (const t of [0.25, 0.7]) { const x = lerp(K1[0], K2[0], t), v = lerp(K1[1], K2[1], t); stroke(h, poly([[x - (nx / l) * 11, v - (ny / l) * 11], [x + (nx / l) * 11, v + (ny / l) * 11]], false), C.iron, 3.6, 'butt'); }
      },
    });
    const nx = -(K2[1] - K1[1]), ny = K2[0] - K1[0], l = Math.hypot(nx, ny) || 1;
    for (const [t, o] of [[0.47, -0.6], [0.47, 0.6], [0.95, -0.75], [0.95, 0], [0.95, 0.75]]) { const x = lerp(K1[0], K2[0], t) + (nx / l) * o * 9, v = lerp(K1[1], K2[1], t) + (ny / l) * o * 9; vol(g, ellipse(x, v, 2.3, 2.3), '#aeb4bd', 1.6, { light: 'rgba(255,255,255,.8)' }); }
  });
  if (p.slam && C.weapon === 'club') rig.lights.push((g) => { glow(g, K2[0], K2[1] + 4, 20, 'rgba(255,190,90,.5)'); });
  }

  // 머리
  const hd = [nk[0] + 5, 0, nk[2] + 9], front = rig.facing([1, 0, 0]);
  const pt = (f, r, u) => rig.P([hd[0] + f, hd[1] + r, hd[2] + u]);
  const H = pt(0, 0, 0);
  const lock = (f, r, u, len, w, spread) => { const a = pt(f, r, u), b = pt(f - 6 - len * 0.3, r * spread, u - len); return (g) => vol(g, capsule(a, b, w, 0.8), C.hair, 3, { light: 'rgba(200,150,110,.4)', line: 'rgba(0,0,0,.4)' }); };
  const mane = (C.bald || C.shortHair ? [] : [[-6, -9, 4, 20, 5, 1.7], [-8, -5, 5, 25, 5.4, 1.6], [-9, 0, 5, 28, 6, 1], [-8, 5, 5, 25, 5.4, 1.6], [-6, 9, 4, 20, 5, 1.7]]).map((a) => lock(...a));
  rig.add(H[2] + (front > 0 ? -4 : 14), (g) => mane.forEach((m) => m(g)));
  rig.add(H[2] + 9, (g) => {
    vol(g, ellipse(H[0], H[1], 11.4, 12), front > -0.2 || C.bald ? C.skin : C.hair, 6, {
      detail: (k) => {
        if (front <= -0.2) return;
        // 사나운 눈썹, 주먹코, 송곳니
        for (const s of [-1, 1]) {
          if (rig.facing([1, s * 0.55, 0]) < 0.08) continue;
          const e = pt(10, s * 4.8, 1);
          k.fillStyle = 'rgba(8,20,22,.9)'; k.fill(ellipse(e[0], e[1], 3.8, 3));
          if (p.wince) stroke(k, poly([[e[0] - 2.5, e[1]], [e[0] + 2.5, e[1]]], false), C.eye, 1);
          else { k.fillStyle = C.eye; k.fill(ellipse(e[0], e[1], 2.4, 1.9)); k.fillStyle = '#7a1608'; k.fill(ellipse(e[0], e[1], 0.9, 1.4)); }
          stroke(k, poly([pt(11.5, s * 1.6, 2.6), pt(9.4, s * 8.2, 6.2)], false), C.hair, 3.2);
        }
      },
    });
    if (C.mask && front > -0.2) {
      // 눈만 남기고 얼굴을 가린 천
      const l = pt(6, -10, -2), m = pt(12, 0, -3), q = pt(6, 10, -2), b = pt(5, 0, -13);
      vol(g, smooth([l, m, q, b]), C.mask, 3);
    } else if (front > -0.2) {
      const m = pt(10.4, 0, -6.2), o = p.jaw * 3.6, wd = 5.6 * max(0.45, front);
      g.fillStyle = '#2a0a0c'; g.fill(ellipse(m[0], m[1], wd, 1.6 + o * 0.7));
      if (C.fangs) for (const s of [-1, 1]) { const x = m[0] + s * wd * 0.62; g.fillStyle = '#f6ecd2'; g.fill(poly([[x - 1.4, m[1] + 1.6 + o * 0.4], [x + 1.4, m[1] + 1.6 + o * 0.4], [x + s * 0.5, m[1] - 4.2]])); }
      const beard = (C.beard ? [-7, -3.6, 0, 3.6, 7] : []).map((r) => [pt(8, r, -9), pt(8, r * 0.7, -20 + abs(r) * 0.7)]);
      for (const [a, b] of beard) vol(g, capsule(a, b, 3, 0.7), C.hair, 2, { light: 'rgba(200,150,110,.4)', line: 'rgba(0,0,0,.35)' });
      const ns = pt(13, 0, -1.4); vol(g, ellipse(ns[0], ns[1], 3.4, 2.7), C.nose, 2);
    }
    const cap = pt(-3, 0, 7); if (!C.bald) vol(g, ellipse(cap[0], cap[1], 12, 7.4), C.hair, 4, { light: 'rgba(200,150,110,.45)' });
    if (C.topknot) {
      // 느슨한 상투와 붉은 끈
      const t0 = pt(-3, 0, 13), t1 = pt(-5, 0, 22);
      vol(g, capsule(t0, t1, 4, 5), C.hair, 3, { light: 'rgba(200,150,110,.45)' });
      stroke(g, poly([[t0[0] - 4, t0[1]], [t0[0] + 4, t0[1]]], false), '#b02a30', 2.6);
      for (const s of [-1, 0.2, 1]) { const e = pt(-9 - abs(s) * 2, s * 7, 27 - abs(s) * 4); stroke(g, poly([t1, e], false), C.hair, 2.4); }
    }
    if (C.hat) HATS[C.hat](g, pt, front);
  });
  if (front > -0.1 && !p.wince) for (const s of [-1, 1]) if (rig.facing([1, s * 0.55, 0]) >= 0.08) { const e = pt(10, s * 4.8, 1); rig.lights.push((g) => glow(g, e[0], e[1], 6, C.eyeGlow)); }
}
/** 왼손의 활과, 당긴 시위에 걸린 화살 */
function drawBow(rig, p) {
  const h = p.L, y = p.draw === undefined ? 0 : 0.1, tip = (s, k) => rig.P([h[0] - 7 * k - (p.draw ?? 0) * 4 * k, h[1] + y, h[2] + s * k * 30]);
  const M = rig.P(h), up = [tip(1, 0.5), tip(1, 1)], dn = [tip(-1, 0.5), tip(-1, 1)], hand = p.draw ? rig.P(p.R) : null;
  up[0][0] += 3 * rig.c; dn[0][0] += 3 * rig.c;
  rig.add(M[2] + 9, (g) => {
    stroke(g, poly(hand ? [up[1], hand, dn[1]] : [up[1], dn[1]], false), 'rgba(240,232,210,.9)', 0.9);
    const path = smooth([up[1], up[0], M, dn[0], dn[1]], false);
    stroke(g, path, '#170d08', 5); stroke(g, path, C.wood, 3.4); stroke(g, smooth([up[0], M, dn[0]], false), C.trim, 1.3);
    if (hand) { const e = rig.P([h[0] + 14, h[1], h[2]]); stroke(g, poly([hand, e], false), '#2a1a10', 2.6); stroke(g, poly([hand, e], false), '#c8a878', 1.5); vol(g, ellipse(e[0], e[1], 2.2, 1.8), C.iron, 1); }
  });
}
/** 머리에 쓰거나 돋은 것 */
const HATS = {
  // 산적의 해진 패랭이
  straw(g, pt) {
    const b = pt(-1, 0, 7), t = pt(-1, 0, 19);
    vol(g, ellipse(b[0], b[1], 19, 9), '#b08c4e', 4, { detail: (k) => { for (let a = 0; a < 6.28; a += 0.35) stroke(k, poly([b, [b[0] + cos(a) * 19, b[1] + sin(a) * 9]], false), 'rgba(70,46,18,.55)', 1); } });
    vol(g, capsule(b, t, 9.4, 6.6), '#c09c5c', 5, { detail: (k) => { for (const o of [2, 6, 10]) stroke(k, poly([[b[0] - 11, b[1] - o], [b[0] + 11, b[1] - o]], false), 'rgba(70,46,18,.5)', 1); } });
    stroke(g, poly([[b[0] - 9.4, b[1] - 2], [b[0] + 9.4, b[1] - 2]], false), C.cloth, 3);
  },
  band(g, pt) {
    const a = pt(4, -11, 6), m = pt(11, 0, 6), b = pt(4, 11, 6), k = pt(-11, 0, 6);
    stroke(g, smooth([a, m, b], false), '#2a0a0c', 6); stroke(g, smooth([a, m, b], false), C.cloth, 4.4);
    for (const s of [-3, 3]) { const e = pt(-24, s * 2, 1 + s); stroke(g, smooth([k, pt(-17, s, 8), e], false), C.cloth, 3); }
  },
  // 짚을 엮은 삿갓 모양의 전투용 갓
  jingasa(g, pt) {
    const b = pt(-1, 0, 6), t = pt(-1, 0, 17);
    vol(g, smooth([[b[0] - 18, b[1] + 2], [b[0] - 9, b[1] - 7], [t[0], t[1] - 1], [b[0] + 9, b[1] - 7], [b[0] + 18, b[1] + 2], [b[0], b[1] + 8]]), C.hatColor, 5, { light: 'rgba(255,255,255,.4)', detail: (k) => { for (const a of [-14, -7, 0, 7, 14]) stroke(k, poly([t, [b[0] + a, b[1] + 6]], false), 'rgba(0,0,0,.3)', 1); } });
    const m = pt(9, 0, 9); if (rig0(pt) > 0) { g.fillStyle = C.trim; g.fill(ellipse(m[0], m[1], 2.6, 2.6)); }
  },
  // 앞에 뿔 장식을 단 투구와 목가리개
  kabuto(g, pt) {
    const b = pt(-1, 0, 4), front = rig0(pt);
    vol(g, smooth([[b[0] - 15, b[1] + 9], [b[0] - 13, b[1] - 6], [b[0], b[1] - 15], [b[0] + 13, b[1] - 6], [b[0] + 15, b[1] + 9], [b[0] + 9, b[1] + (front > 0 ? 2 : 10)], [b[0] - 9, b[1] + (front > 0 ? 2 : 10)]]), C.hatColor, 5, { detail: (k) => { for (const a of [-8, 0, 8]) stroke(k, poly([[b[0], b[1] - 14], [b[0] + a, b[1] + 6]], false), 'rgba(0,0,0,.4)', 1.1); } });
    stroke(g, poly([[b[0] - 13, b[1]], [b[0] + 13, b[1]]], false), C.trim, 2);
    if (front > -0.1) for (const s of [-1, 1]) { const q = [pt(11, s * 2, 9), pt(12, s * 8, 17), pt(10, s * 10, 29 * (C.crestSize ?? 1))]; stroke(g, smooth(q, false), '#241808', 4.4); stroke(g, smooth(q, false), C.trim, 3); }
  },
  // 머리를 감싼 복면
  hood(g, pt) {
    const c = pt(-2, 0, 4), front = rig0(pt);
    vol(g, front > 0 ? smooth([[c[0] - 12.4, c[1] + 6], [c[0] - 11, c[1] - 8], [c[0], c[1] - 13], [c[0] + 11, c[1] - 8], [c[0] + 12.4, c[1] + 6], [c[0] + 8, c[1] - 1], [c[0] - 8, c[1] - 1]]) : ellipse(c[0], c[1], 13, 13), C.mask, 4);
    const k = pt(-12, 0, 4); for (const s of [-1, 1]) { const e = pt(-22, s * 5, -2 + s * 3); stroke(g, smooth([k, pt(-17, s * 3, 5), e], false), C.mask, 3.2); }
  },
  horns(g, pt) {
    for (const s of [-1, 1]) {
      const q = [pt(4, s * 6, 9), pt(5, s * 12, 17), pt(8, s * 13, 27)];
      stroke(g, smooth(q, false), '#140c0c', 7); stroke(g, smooth(q, false), C.horn, 5.2); stroke(g, smooth([mix3(q[1], q[2], 0.2), q[2]], false), '#f4e8cc', 2.6);
    }
  },
  // 절을 지키던 신장의 투구
  helm(g, pt, front) {
    const b = pt(-1, 0, 5), t = pt(-1, 0, 16), z = pt(-1, 0, 28);
    vol(g, capsule(b, t, 12.6, 8.4), C.torso, 6); stroke(g, ellipse(b[0], b[1], 12.8, 6), C.trim, 2.6);
    stroke(g, poly([t, z], false), C.trim, 3); vol(g, ellipse(z[0], z[1], 3, 4), C.crack ?? '#b9343a', 2);
    for (const s of [-1, 1]) { const w = [pt(-2, s * 11, 8), pt(-6, s * 21, 20), pt(-3, s * 13, 17)]; vol(g, poly(w), C.trim, 2.4); }
    if (front > 0) { const j = pt(12, 0, 10); vol(g, ellipse(j[0], j[1], 2.8, 3.2), C.crack ?? '#6ad0ff', 1.6, { light: 'rgba(255,255,255,.9)' }); }
  },
  // 구슬을 박은 금띠. 도깨비에게는 뿔을 달지 않는다
  kingBand(g, pt) {
    const l = [pt(2, -12, 7), pt(11, -4, 7), pt(11, 4, 7), pt(2, 12, 7)];
    stroke(g, smooth(l, false), '#3a220c', 7); stroke(g, smooth(l, false), C.trim, 5);
    if (rig0(pt) > 0) { const m = pt(12, 0, 8); vol(g, ellipse(m[0], m[1], 3.6, 3.8), '#4fe0ff', 1.6, { light: 'rgba(255,255,255,.9)' }); }
  },
  crown(g, pt, front) {
    HATS.horns(g, pt);
    const q = [-1, -0.5, 0, 0.5, 1].map((s) => [pt(9 - abs(s) * 6, s * 11, 6), pt(9 - abs(s) * 6, s * 12, 17 - abs(s) * 3)]);
    if (front > -0.3) for (const [a, b] of q) { stroke(g, poly([a, b], false), '#3a220c', 5.4, 'butt'); stroke(g, poly([a, b], false), C.trim, 3.8, 'butt'); }
    stroke(g, smooth(q.map(([a]) => a), false), '#3a220c', 6); stroke(g, smooth(q.map(([a]) => a), false), C.trim, 4.2);
  },
};
/** 얼굴이 화면 쪽을 보는 정도 */
const rig0 = (pt) => pt(10, 0, 0)[2] - pt(0, 0, 0)[2];
const brute = (look, more = {}) => {
  const own = { ...DOKKAEBI, ...look };
  return { pose: (rig, info) => { C = own; pose(rig, info); }, scale: 0.8, rim: 'rgba(255,180,120,.55)', ...more };
};
const HUMAN = { skin: '#c99a74', skinD: '#2b2422', nose: '#d3a27c', eye: '#f7f0e4', eyeGlow: 'rgba(0,0,0,0)', fangs: false, tattoo: null, bead: null, lineDark: 'rgba(60,30,20,.6)' };
const WILD = { tattoo: null, bead: null, pattern: false, topknot: false };
export const dokkaebi = brute({});
export const bandit = brute({ ...HUMAN, torso: '#4a4438', arm: '#4a4438', fore: '#6a4a30', leg: '#3a352e', tiger: '#5a4a38', cloth: '#7d2a26', pattern: false, hem: '#3a2c20', build: 0.78, weapon: 'blade', iron: '#aeb6c0', topknot: false, hat: 'straw' }, { scale: 0.84 });
const PERSON = { ...HUMAN, pattern: false, beard: false, build: 0.72, topknot: false };
export const thief = brute({ ...PERSON, torso: '#2f3a34', arm: '#2f3a34', fore: '#4a3a2a', leg: '#262c2a', tiger: '#3a3428', cloth: '#5a6a3a', hem: '#22261e', weapon: 'blade', bladeWidth: 3.4, bladeLen: 38, iron: '#b8c0c8', hat: 'band', mask: '#5a4a34' }, { scale: 0.84 });
export const banditArcher = brute({ ...PERSON, torso: '#6a5636', arm: '#5a4a32', fore: '#7a4a2a', leg: '#3a3228', tiger: '#4a3a26', cloth: '#8c5a24', hem: '#2e2418', weapon: 'bow', wood: '#7a4a24', iron: '#c0c4c8', hat: 'straw' }, { scale: 0.84 });
export const thiefAssassin = brute({ ...PERSON, torso: '#1e1c26', arm: '#1e1c26', fore: '#4a1c24', leg: '#17161e', tiger: '#232030', cloth: '#6a1a28', hem: '#120f18', collar: '#6a1a28', weapon: 'blade', bladeWidth: 2.8, bladeLen: 34, iron: '#9ad08a', edge: 'rgba(80,200,60,.8)', hat: 'hood', mask: '#1a1822', eye: '#ffd0a0' }, { scale: 0.84, rim: 'rgba(200,150,220,.6)' });
export const campGuard = brute({ ...HUMAN, torso: '#4a3a30', arm: '#3a322c', fore: '#5a4030', leg: '#302a26', plates: true, tiger: '#3a2a20', cloth: '#7a2420', trim: '#a8824a', hem: '#5a4024', pattern: false, build: 0.88, weapon: 'spear', wood: '#5a3a20', iron: '#c8ced6', topknot: true }, { scale: 0.82 });
export const banditChief = brute({ ...HUMAN, torso: '#5a1f22', arm: '#2f2a30', fore: '#7a5630', leg: '#2c282e', collar: '#e4c890', cloth: '#8c1f24', build: 0.94, weapon: 'blade', bladeWidth: 7.5, iron: '#bcc4cf', hat: 'band' }, { scale: 0.82 });
export const banditKing = brute({ ...HUMAN, torso: '#1f3a2a', arm: '#2a2420', fore: '#8a6a34', leg: '#262220', plates: true, crack: '#e8c050', cloth: '#1f5a34', trim: '#e0b04a', hem: '#e0b04a', build: 1.06, weapon: 'blade', bladeWidth: 9.5, bladeLen: 60, iron: '#d0d6de', edge: 'rgba(40,120,70,.8)', hair: '#2a1c16' }, { scale: 0.76, rim: 'rgba(255,215,130,.85)' });
// 바다를 건너온 침략군. 조선의 군졸과 헷갈리지 않게 검붉은 갑옷과 짙은 남색으로 통일한다
const WAKO = { ...PERSON, trim: '#b8862e', rope: '#8a7a5a' };
export const wakoSoldier = brute({ ...WAKO, torso: '#2a2c3a', arm: '#4a4a5a', fore: '#6a2424', leg: '#5a5448', plates: true, tiger: '#2a2c3a', cloth: '#7a1c20', hem: '#7a1c20', weapon: 'spear', wood: '#3a2418', iron: '#c4ccd6', hat: 'jingasa', hatColor: '#1c1c26' }, { scale: 0.84 });
export const wakoArcher = brute({ ...WAKO, torso: '#4a2a28', arm: '#7a7060', fore: '#3a3a4a', leg: '#4a4438', tiger: '#3a2a2a', cloth: '#2a3458', hem: '#2a3458', collar: '#d8ccb0', weapon: 'bow', wood: '#2a1614', iron: '#c4ccd6', hat: 'jingasa', hatColor: '#5a1a1c' }, { scale: 0.84 });
export const ninja = brute({ ...WAKO, torso: '#1a2238', arm: '#1a2238', fore: '#0e1424', leg: '#141a2c', tiger: '#1a2238', cloth: '#0e1424', hem: '#0e1424', collar: '#2a3658', weapon: 'blade', bladeWidth: 2.4, bladeLen: 36, iron: '#c8d4e4', hat: 'hood', mask: '#141c30', build: 0.68 }, { scale: 0.84, rim: 'rgba(140,170,255,.7)' });
export const armedAssassin = brute({ ...WAKO, torso: '#3a1c2a', arm: '#2a1620', fore: '#6a5a48', leg: '#241822', tiger: '#4a2434', cloth: '#a02a34', hem: '#a02a34', collar: '#a02a34', weapon: 'blade', bladeWidth: 3, bladeLen: 50, iron: '#dce4ec', hat: 'band', mask: '#4a1a24' }, { scale: 0.84, rim: 'rgba(255,150,160,.6)' });
export const wakoMonk = brute({ ...WAKO, bald: true, torso: '#8a5a24', arm: '#d8d0bc', fore: '#c09a70', leg: '#3a3430', tiger: '#e0d8c4', cloth: '#8a5a24', hem: '#8a7a5a', collar: '#efe8d4', bead: '#4a2416', weapon: 'staff', wood: '#4a2c18', trim: '#d8a83a', build: 0.84 }, { scale: 0.83 });
export const samurai = brute({ ...WAKO, torso: '#5a1418', arm: '#2a2430', fore: '#3a1418', leg: '#2a2430', plates: true, tiger: '#4a1216', cloth: '#1c1c28', hem: '#b8862e', weapon: 'blade', bladeWidth: 3.2, bladeLen: 58, iron: '#e0e8f0', hat: 'kabuto', hatColor: '#1c1a24', mask: '#3a1014', build: 0.88 }, { scale: 0.82, rim: 'rgba(255,170,150,.6)' });
export const wakoCaptain = brute({ ...WAKO, torso: '#1c2c50', arm: '#2a2a38', fore: '#1c2c50', leg: '#262634', plates: true, tiger: '#1a2440', cloth: '#a81c24', hem: '#d8a83a', trim: '#d8a83a', weapon: 'blade', bladeWidth: 4, bladeLen: 62, iron: '#e4ecf4', hat: 'kabuto', hatColor: '#16203c', mask: '#0e1424', eye: '#ffb04a', eyeGlow: 'rgba(255,150,50,.5)', build: 0.98 }, { scale: 0.79, rim: 'rgba(160,190,255,.8)' });
export const wakoWarlord = brute({ ...WAKO, torso: '#17141a', arm: '#5a1216', fore: '#17141a', leg: '#241a20', plates: true, crack: '#e02a24', tiger: '#17141a', cloth: '#b01a1c', hem: '#e8b84a', trim: '#e8b84a', weapon: 'blade', bladeWidth: 5, bladeLen: 66, iron: '#f0e4e0', edge: 'rgba(200,30,30,.8)', hat: 'kabuto', hatColor: '#6a1014', crestSize: 1.35, mask: '#17080a', eye: '#ff4a2a', eyeGlow: 'rgba(255,70,40,.8)', build: 1.08 }, { scale: 0.74, rim: 'rgba(255,170,120,.9)' });
export const mountainGhost = brute({ ...WILD, skin: '#6d7f56', skinD: '#3f4c30', nose: '#81946a', hair: '#2f3d20', tiger: '#5e5130', cloth: '#4d5a2a', hem: '#8a9a50', trim: '#8a9a50', rope: '#7d6a3e', eye: '#e8ffb0', eyeGlow: 'rgba(200,255,120,.5)', wood: '#4a3a22', iron: '#6d7a42', lineDark: 'rgba(26,36,16,.75)', lineLit: 'rgba(220,240,180,.3)' }, { rim: 'rgba(200,240,170,.55)' });
export const demon = brute({ ...WILD, skin: '#5a3452', skinD: '#331c32', nose: '#7a4a6c', hair: '#130a14', tiger: '#2c2430', cloth: '#571c44', hem: '#8a6a9a', trim: '#a88ac0', eye: '#ff5a5a', eyeGlow: 'rgba(255,60,80,.6)', wood: '#33262c', iron: '#8a8494', hat: 'horns', horn: '#8d7a74', beard: false, lineDark: 'rgba(24,8,26,.8)', lineLit: 'rgba(230,190,240,.28)' }, { rim: 'rgba(210,150,255,.6)' });
export const rakshasa = brute({ ...WILD, skin: '#a5402e', skinD: '#662319', nose: '#c0543c', hair: '#e0d6c8', tiger: '#3b2a24', cloth: '#d08a2c', hem: '#d8a748', eye: '#ffe86a', build: 0.95, weapon: 'blade', bladeWidth: 6, iron: '#9aa2ae', edge: 'rgba(200,60,30,.7)', hat: 'horns', horn: '#3a2a26', lineDark: 'rgba(60,10,8,.75)', lineLit: 'rgba(255,210,170,.3)' });
export const guardian = brute({ ...WILD, skin: '#8d8f8c', skinD: '#5a5c5c', nose: '#9c9e9a', hair: '#4b4d50', torso: '#6b6f70', arm: '#7d807f', fore: '#5c605f', leg: '#747876', plates: true, tiger: '#565a5c', cloth: '#7a3a2c', trim: '#c2a25a', hem: '#c2a25a', rope: '#a38a50', eye: '#8fe8ff', eyeGlow: 'rgba(110,220,255,.7)', fangs: false, hat: 'helm', wood: '#6b6459', iron: '#c2a25a', build: 1.05 }, { rim: 'rgba(170,215,240,.65)' });
export const miasmaGhost = brute({ ...WILD, skin: '#54506e', skinD: '#2f2c44', nose: '#6b6688', hair: '#2f7a4a', tiger: '#2f3f34', cloth: '#3f6b2e', hem: '#8fd860', trim: '#8fd860', rope: '#5a7a3a', eye: '#c8ff5a', eyeGlow: 'rgba(170,255,70,.8)', wood: '#2f3a2a', iron: '#7fd04a', hat: 'horns', horn: '#6a8a4a', build: 1.1, lineDark: 'rgba(16,14,32,.8)', lineLit: 'rgba(170,255,150,.3)' }, { scale: 0.76, rim: 'rgba(170,255,120,.8)' });
export const rakshasaKing = brute({ ...WILD, skin: '#7d1f1c', skinD: '#430f10', nose: '#9c3428', hair: '#f2ead8', torso: '#2a1a1e', arm: '#8c2a22', fore: '#3a2226', leg: '#6d1b1a', plates: true, tiger: '#2a1618', cloth: '#c8761e', trim: '#ecb84a', hem: '#ecb84a', rope: '#c8963a', eye: '#fff07a', eyeGlow: 'rgba(255,190,40,.85)', weapon: 'blade', bladeWidth: 9, iron: '#c8ccd6', edge: 'rgba(255,90,20,.9)', hat: 'crown', horn: '#26181a', build: 1.1 }, { scale: 0.74, rim: 'rgba(255,170,90,.85)' });
export const ruinGuardian = brute({ ...WILD, skin: '#4a4c58', skinD: '#2a2c36', nose: '#5c5e6c', hair: '#20222a', torso: '#383b48', arm: '#4a4d5a', fore: '#2f323e', leg: '#414450', plates: true, crack: '#ffb03a', tiger: '#2e303c', cloth: '#5a1f26', trim: '#e6b84e', hem: '#e6b84e', rope: '#c8a040', eye: '#ffd06a', eyeGlow: 'rgba(255,180,60,.9)', fangs: false, hat: 'helm', wood: '#3a3430', iron: '#e6b84e', build: 1.2 }, { scale: 0.7, rim: 'rgba(255,215,140,.85)' });

export const nightThief = brute({ ...WILD, skin: '#4a6a8a', skinD: '#2a3c54', nose: '#5c80a0', hair: '#d8e8f4', tiger: '#2a3448', cloth: '#6a8aa8', hem: '#3a4a62', rope: '#8a7a5a', eye: '#eaffff', eyeGlow: 'rgba(200,250,255,.95)', weapon: 'none', build: 0.62, beard: false, fangs: true, lineDark: 'rgba(10,20,36,.75)', lineLit: 'rgba(200,240,255,.35)' }, { scale: 0.86, rim: 'rgba(170,230,255,.85)' });
export const tombGuard = brute({ ...WILD, skin: '#6a6a64', skinD: '#3c3e3a', nose: '#74746c', hair: '#8a8a80', torso: '#5a5c50', arm: '#4c4e46', fore: '#3e4038', leg: '#4a4c44', plates: true, crack: '#7ad0b0', tiger: '#3a3c34', cloth: '#4a2a28', trim: '#8a7a4a', hem: '#8a7a4a', rope: '#6a6040', eye: '#9affd8', eyeGlow: 'rgba(120,255,210,.8)', fangs: false, hat: 'helm', weapon: 'spear', wood: '#3a3228', iron: '#8a9a8a', build: 0.92 }, { rim: 'rgba(150,230,200,.7)' });
export const dueoksini = brute({ ...WILD, skin: '#3a2a3a', skinD: '#1c141e', nose: '#5a3a4a', hair: '#5a1a1c', tiger: '#241a24', cloth: '#7a1c1c', hem: '#5a3a2a', trim: '#8a5a3a', rope: '#6a4a34', eye: '#ffb02a', eyeGlow: 'rgba(255,140,30,.9)', wood: '#2a1c1a', iron: '#7a6a60', hat: 'horns', horn: '#5a4a40', build: 1.24, lineDark: 'rgba(8,4,10,.85)', lineLit: 'rgba(255,190,150,.28)' }, { scale: 0.74, rim: 'rgba(255,160,110,.7)' });
export const dokkaebiKing = brute({ skin: '#1f5a6a', skinD: '#10343f', nose: '#2c7484', hair: '#f0e8dc', tiger: '#e0a030', cloth: '#6a1c8a', hem: '#ffe0a0', trim: '#f0c04a', bead: '#e8c050', eye: '#fff07a', eyeGlow: 'rgba(120,230,255,.9)', wood: '#6a3a18', iron: '#e8c050', tattoo: 'rgba(120,240,255,.8)', build: 1.2, hat: 'kingBand' }, { scale: 0.72, rim: 'rgba(130,230,255,.95)' });
