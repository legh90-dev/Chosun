import { capsule, column, ellipse, fur, glow, joint, lerp, limb, mix3, poly, smooth, stroke, surfLine, vol, rng, sin, cos, PI, abs, max } from './paint.js';

// 우리 설화의 도깨비에는 뿔이 없다. 산발한 머리, 부리부리한 눈, 방망이로 위압감을 낸다.
const C = { skin: '#4d7a72', skinD: '#2f5450', hair: '#1c1310', tiger: '#c5822f', cloth: '#6b2027', rope: '#c9ab74', wood: '#5b371d', iron: '#6f747d', bead: '#8d3b22' };
const add = (a, b) => a.map((v, i) => v + b[i]);
const yawed = (f, r, u, y) => [f * cos(y) - r * sin(y), f * sin(y) + r * cos(y), u];
const READY = { yaw: 0.1, lean: 6, hip: 40, feet: [[7, -12, 0], [-6, 12, 0]], L: [17, -27, 42], R: [17, 26, 46], club: [0.35, 0.5, 0.95], jaw: 0.2 };

function poseOf({ name, i, t, phase }) {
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

function pose(rig, info) {
  const p = poseOf(info), y = p.yaw;
  rig.pitch = p.pitch ?? 0; rig.pivot = 40; rig.off = [(p.slide ?? 0) * (0.35 + 0.65 * abs(rig.c)), p.sway ?? 0, p.drop ?? 0];
  const L = p.lean, ch = [L, 0, p.hip + 34 + (p.chest ?? 0)], nk = [L * 1.35 + 2, 0, p.hip + 48];
  [-1, 1].forEach((s, i) => {
    const ft = p.feet[i], h = [0, s * 8, p.hip - 1];
    const [k, an] = joint(h, [ft[0] - 1, ft[1], ft[2] + 7], 20, 19, [1, s * 0.35, 0]);
    limb(rig, h, k, 10.5, 8, C.skin);
    limb(rig, k, an, 8, 6, C.skin, { bias: 0.4, detail: (g, A, B) => { for (const t of [0.35, 0.6, 0.85]) stroke(g, poly([[lerp(A[0], B[0], t) - 9, lerp(A[1], B[1], t) - 2], [lerp(A[0], B[0], t) + 9, lerp(A[1], B[1], t) + 2]], false), t === 0.6 ? '#8d744c' : C.rope, 2.4); } });
    limb(rig, [an[0] - 2, an[1], an[2] - 3], [an[0] + 10, an[1], an[2] - 4], 5.4, 4.6, C.skinD, { bias: 0.5 });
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
        if (q0.vis && q2.vis) for (let k = 0; k < 3; k++) { const m = mix3(k ? q1 : q0, q2, r() * 0.8); stroke(g, smooth([[m[0] - 4, m[1] - 1.5], [m[0], m[1] + 1.2], [m[0] + 4, m[1] - 0.6]], false), '#2a150b', 1.8); }
      }
      const hem = []; for (let a = -PI; a <= PI; a += 0.2) hem.push(surf(2, a));
      surfLine(g, hem, '#f0dfbb', 3.4);
      const fl = [surf(0, 0.34), surf(2, 0.36), surf(2, -0.36), surf(0, -0.34)];
      if (fl[0].vis && fl[3].vis) { g.fillStyle = C.cloth; g.fill(poly(fl)); stroke(g, poly([fl[1], fl[2]], false), '#d8a748', 3.4); stroke(g, poly([mix3(fl[0], fl[3], 0.5), mix3(fl[1], fl[2], 0.5)], false), 'rgba(30,4,10,.6)', 1.6); }
    },
  });
  // 상체: 떡 벌어진 어깨와 배
  column(rig, [
    { c: [nk[0], 0, nk[2] + 1], wr: 9, wf: 8, yaw: y }, { c: [nk[0], 0, nk[2] - 7], wr: 23, wf: 11.5, yaw: y }, { c: ch, wr: 24, wf: 15, yaw: y },
    { c: [L * 0.6, 0, p.hip + 17], wr: 18.5, wf: 15, yaw: y * 0.6 }, { c: [L * 0.3, 0, p.hip + 7], wr: 17, wf: 13, yaw: y * 0.4 },
  ], C.skin, 9, {
    bias: 3,
    detail: (g, surf) => {
      const dark = 'rgba(12,34,36,.75)', lit = 'rgba(190,232,214,.32)';
      for (const s of [-1, 1]) {
        surfLine(g, [surf(2, s * 0.06), surf(2, s * 0.5), surf(2, s * 0.95), surf(1, s * 1.15)].map((q, i) => Object.assign([q[0], q[1] + (i < 3 ? 4 : 2)], { vis: q.vis })), dark, 2);
        surfLine(g, [surf(1, s * 0.3), surf(1, s * 0.7)].map((q) => Object.assign([q[0], q[1] + 5], { vis: q.vis })), lit, 4);
        surfLine(g, [surf(2, PI + s * 0.2), surf(3, PI + s * 0.5)], dark, 1.8);
      }
      surfLine(g, [surf(1, 0), surf(2, 0), surf(3, 0), surf(4, 0)], dark, 1.5);
      surfLine(g, [surf(1, PI), surf(2, PI), surf(3, PI), surf(4, PI)], dark, 2);
      for (const k of [0.25, 0.65]) surfLine(g, [-0.5, 0, 0.5].map((a) => { const q = surf(3, a); return Object.assign([q[0], q[1] - 9 + k * 15], { vis: q.vis }); }), dark, 1.2);
      // 소용돌이 문신
      for (const a of [0.75, PI - 0.7, PI + 0.7]) { const q = surf(2, a); if (q.vis) for (const r of [5, 2.6]) { g.strokeStyle = 'rgba(210,60,50,.75)'; g.lineWidth = 1.4; g.beginPath(); g.arc(q[0], q[1] - 6, r, 0.5, 5.4); g.stroke(); } }
      surfLine(g, Array.from({ length: 21 }, (_, i) => { const q = surf(4, -PI + (i * PI) / 10); return Object.assign([q[0], q[1] - 1], { vis: q.vis }); }), C.rope, 4);
    },
  });
  // 굵은 염주
  const bd = rig.P(ch)[2] + 9;
  for (let i = 0; i < 18; i++) {
    const a = -PI + (i / 18) * PI * 2, ff = cos(a), drop = ff > 0 ? ff * 13 : 0;
    const q = [nk[0] + cos(y + a) * 13, sin(y + a) * 14, nk[2] - 3 - drop];
    if (rig.facing([cos(y + a), sin(y + a), 0]) < -0.1) continue;
    const Q = rig.P(q); rig.add(bd, (g) => vol(g, ellipse(Q[0], Q[1], 2.7, 2.7), i % 6 === 3 ? '#d8a748' : C.bead, 2));
  }
  let RH;
  for (const [s, hand] of [[-1, p.L], [1, p.R]]) {
    const sh = add(yawed(0, s * 22, 0, y), [nk[0], 0, nk[2] - 9]);
    const [el, h] = joint(sh, hand, 24, 23, [-0.6, s * 0.7, -0.4]);
    limb(rig, sh, el, 10.5, 8.2, C.skin, { bias: 4, detail: (g, A, B) => { stroke(g, capsule(mix3(A, B, 0.15), mix3(A, B, 0.6), 4, 3), 'rgba(190,232,214,.18)', 3); } });
    limb(rig, el, h, 8.4, 6, C.skin, { bias: 5, detail: (g, A, B) => { for (const t of [0.5, 0.62, 0.74, 0.86]) { const x = lerp(A[0], B[0], t), v = lerp(A[1], B[1], t), nx = (B[1] - A[1]) * 0.5, ny = -(B[0] - A[0]) * 0.5; stroke(g, poly([[x - nx, v - ny], [x + nx, v + ny]], false), t === 0.62 ? '#2f1a10' : '#7d2a26', 2.2); } } });
    const H = rig.P(h);
    rig.add(H[2] + 7, (g) => vol(g, ellipse(H[0], H[1], 6.2, 5.8), C.skin, 3, { detail: (k) => { for (const o of [-2.4, 0, 2.4]) stroke(k, poly([[H[0] + o, H[1] - 2], [H[0] + o, H[1] + 5]], false), 'rgba(12,34,36,.6)', 0.9); } }));
    if (s > 0) RH = h;
  }
  // 쇠테와 징을 박은 도깨비방망이
  const n = Math.hypot(...p.club), dir = p.club.map((v) => v / n);
  const at = (k) => rig.P(RH.map((v, i) => v + dir[i] * k));
  const K0 = at(-10), K1 = at(14), K2 = at(48);
  rig.add((K0[2] + K2[2]) / 2 + 5, (g) => {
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
  if (p.slam) rig.lights.push((g) => { glow(g, K2[0], K2[1] + 4, 20, 'rgba(255,190,90,.5)'); });

  // 머리
  const hd = [nk[0] + 5, 0, nk[2] + 9], front = rig.facing([1, 0, 0]);
  const pt = (f, r, u) => rig.P([hd[0] + f, hd[1] + r, hd[2] + u]);
  const H = pt(0, 0, 0);
  const lock = (f, r, u, len, w, spread) => { const a = pt(f, r, u), b = pt(f - 6 - len * 0.3, r * spread, u - len); return (g) => vol(g, capsule(a, b, w, 0.8), C.hair, 3, { light: 'rgba(200,150,110,.4)', line: 'rgba(0,0,0,.4)' }); };
  const mane = [[-6, -9, 4, 20, 5, 1.7], [-8, -5, 5, 25, 5.4, 1.6], [-9, 0, 5, 28, 6, 1], [-8, 5, 5, 25, 5.4, 1.6], [-6, 9, 4, 20, 5, 1.7]].map((a) => lock(...a));
  rig.add(H[2] + (front > 0 ? -4 : 14), (g) => mane.forEach((m) => m(g)));
  rig.add(H[2] + 9, (g) => {
    vol(g, ellipse(H[0], H[1], 11.4, 12), front > -0.2 ? C.skin : C.hair, 6, {
      detail: (k) => {
        if (front <= -0.2) return;
        // 사나운 눈썹, 주먹코, 송곳니
        for (const s of [-1, 1]) {
          if (rig.facing([1, s * 0.55, 0]) < 0.08) continue;
          const e = pt(10, s * 4.8, 1);
          k.fillStyle = 'rgba(8,20,22,.9)'; k.fill(ellipse(e[0], e[1], 3.8, 3));
          if (p.wince) stroke(k, poly([[e[0] - 2.5, e[1]], [e[0] + 2.5, e[1]]], false), '#ffd34a', 1);
          else { k.fillStyle = '#ffd34a'; k.fill(ellipse(e[0], e[1], 2.4, 1.9)); k.fillStyle = '#7a1608'; k.fill(ellipse(e[0], e[1], 0.9, 1.4)); }
          stroke(k, poly([pt(11.5, s * 1.6, 2.6), pt(9.4, s * 8.2, 6.2)], false), C.hair, 3.2);
        }
      },
    });
    if (front > -0.2) {
      const m = pt(10.4, 0, -6.2), o = p.jaw * 3.6, wd = 5.6 * max(0.45, front);
      g.fillStyle = '#2a0a0c'; g.fill(ellipse(m[0], m[1], wd, 1.6 + o * 0.7));
      for (const s of [-1, 1]) { const x = m[0] + s * wd * 0.62; g.fillStyle = '#f6ecd2'; g.fill(poly([[x - 1.4, m[1] + 1.6 + o * 0.4], [x + 1.4, m[1] + 1.6 + o * 0.4], [x + s * 0.5, m[1] - 4.2]])); }
      const beard = [-7, -3.6, 0, 3.6, 7].map((r) => [pt(8, r, -9), pt(8, r * 0.7, -20 + abs(r) * 0.7)]);
      for (const [a, b] of beard) vol(g, capsule(a, b, 3, 0.7), C.hair, 2, { light: 'rgba(200,150,110,.4)', line: 'rgba(0,0,0,.35)' });
      const ns = pt(13, 0, -1.4); vol(g, ellipse(ns[0], ns[1], 3.4, 2.7), '#5d8b80', 2);
    }
    const cap = pt(-3, 0, 7); vol(g, ellipse(cap[0], cap[1], 12, 7.4), C.hair, 4, { light: 'rgba(200,150,110,.45)' });
    // 느슨한 상투와 붉은 끈
    const t0 = pt(-3, 0, 13), t1 = pt(-5, 0, 22);
    vol(g, capsule(t0, t1, 4, 5), C.hair, 3, { light: 'rgba(200,150,110,.45)' });
    stroke(g, poly([[t0[0] - 4, t0[1]], [t0[0] + 4, t0[1]]], false), '#b02a30', 2.6);
    for (const s of [-1, 0.2, 1]) { const e = pt(-9 - abs(s) * 2, s * 7, 27 - abs(s) * 4); stroke(g, poly([t1, e], false), C.hair, 2.4); }
  });
  if (front > -0.1 && !p.wince) for (const s of [-1, 1]) if (rig.facing([1, s * 0.55, 0]) >= 0.08) { const e = pt(10, s * 4.8, 1); rig.lights.push((g) => glow(g, e[0], e[1], 6, 'rgba(255,205,60,.45)')); }
}
export const dokkaebi = { pose, scale: 0.8, rim: 'rgba(255,180,120,.55)' };
