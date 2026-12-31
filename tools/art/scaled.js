import { joint, sin, cos, PI, abs, max, min, stroke, smooth, ellipse, glow, lerp } from './paint.js';
import { renderOrganic, hex, mixc, ss, noise } from './organic.js';
import { unitv, cross } from './folk.js';

/** 날짐승과 비늘짐승. 깃과 비늘을 몸에 이어 붙이고, 뱀 몸은 끊긴 마디 없이 하나로 굽는다 */
const { floor, hypot } = Math;
const add = (a, b) => a.map((v, i) => v + b[i]);
const mid = (a, b, t) => a.map((v, i) => v + (b[i] - a[i]) * t);
const frac = (v) => v - floor(v);
const wave = (v) => abs(frac(v) - 0.5) * 2;
const glare = (body, p, n, r, c) => { if (body.dirv(n)[2] > 0.1) body.light(p, (g, x, y) => glow(g, x, y, r, c)); };

// ---------- 새 ----------
function birdPose(C, { name, i, t, phase }) {
  const b = { h: 0, pitch: 0, flap: 0, fold: C.fly ? 0 : 1, beak: 0, feet: [[3, -5, 0], [-1, 5, 0]], head: [0, 0, 0], shift: 0, roll: 0 }, air = C.fly ? { h: 34, feet: [[-7, -4, 23], [-8, 4, 23]] } : {};
  if (name === 'idle') return { ...b, ...air, h: (air.h ?? 0) + sin(phase) * (C.fly ? 3 : 0.5), flap: C.fly ? 0.15 + sin(phase) * 0.75 : 0, head: C.fly ? [0, 0, 0] : [sin(phase) * 1.5, 0, -max(0, sin(phase)) * 2] };
  if (name === 'walk') {
    if (C.fly) return { ...b, ...air, h: 36 - sin(phase * 2) * 4, pitch: 0.2, flap: 0.1 + cos(phase * 2) * 0.95 };
    const foot = (a, r) => [9 * cos(a), r, max(0, -sin(a)) * 7];
    return { ...b, h: abs(sin(phase)) * 2, feet: [foot(phase, -4.4), foot(phase + PI, 4.4)], head: [cos(phase * 2) * 3, 0, 0], fold: 0.9, flap: sin(phase * 2) * 0.2 };
  }
  if (name === 'attack') {
    if (i < 3) { const k = [0.5, 0.85, 1][i]; return { ...b, h: (C.fly ? 36 : 0) + 13 * k, pitch: -0.45 * k, flap: 1 * k, fold: 1 - k, ...(C.fly && { fold: 0 }), beak: k, shift: -7 * k, feet: C.fly ? [[4, -4, 25 + 8 * k], [3, 4, 25 + 8 * k]] : [[4, -4, 6 * k], [-4, 4, 0]] }; }
    const k = [1, 0.8, 0.35][i - 3];
    return { ...b, h: C.fly ? 34 - 18 * k : 8 * k, pitch: 0.36 * k, flap: C.fly ? 0.5 * k : 0.75 * k, fold: C.fly ? 0 : 1 - k, beak: 1 - k * 0.4, shift: 14 * k, feet: C.fly ? [[18 * k, -5, 13 - 5 * k], [17 * k, 5, 13 - 5 * k]] : [[17 * k, -4, 12 * k], [12 * k, 4, 8 * k]], claw: i === 3 };
  }
  if (name === 'hit') return { ...b, ...air, pitch: -0.35, flap: 0.8 - i * 0.5, fold: C.fly ? 0 : 0.4, beak: 1, shift: -5, wince: true };
  return { ...b, h: C.fly ? 34 * (1 - t * t) + 1 * t : 0, roll: t * t * 1.35, flap: 0.5 * (1 - t), fold: lerp(C.fly ? 0 : 0.6, 0.86, t), beak: 0.7, wince: t > 0.3, feet: C.fly ? air.feet.map(([f, r, u]) => [f, r, u * (1 - t) + 3]) : b.feet };
}
/** 깃 하나. 깃대를 가운데 두고 끝이 둥근 얇은 잎이다 */
function feather(body, a, b, w, nrm, c, tip, group, z = 0) {
  const d = unitv(add(b, a.map((v) => -v))), side = unitv(cross(d, nrm)), up = nrm.map((v) => v * z), A = add(a, up), B = add(b, up), at = (t, k) => add(mid(A, B, t), side.map((v) => v * w * k)), css = (v) => `rgb(${v.map((q) => max(0, min(255, q * 255)) | 0)})`;
  body.mark([mid(A, B, 0.6), A, at(0.3, 0.85), at(0.75, 1), B, at(0.75, -1), at(0.3, -0.85), at(0.6, 0)], (g, [, p0, p1, p2, p3, p4, p5]) => {
    const q = g.createLinearGradient(p0[0], p0[1], p3[0], p3[1]); q.addColorStop(0, css(c)); q.addColorStop(0.6, css(c)); q.addColorStop(1, css(tip));
    g.fillStyle = q; const s = smooth([p0, p1, p2, p3, p4, p5]); g.fill(s); stroke(g, s, 'rgba(12,8,10,.5)', 0.5);
    g.globalAlpha = 0.32; stroke(g, smooth([p0, p3], false), css(c.map((v) => v * 1.9 + 0.12)), 0.5);
  }, { slack: 40 });
}
function birdBody(C0) {
  const C = { size: 1, span: 1, neck: 12, tailUp: 14, ...C0 }, c = Object.fromEntries(['body', 'wing', 'edge', 'tail', 'breast', 'head', 'beak', 'leg'].map((k) => [k, hex(C[k])])), lit = (v, k) => v.map((q) => q * k);
  const down = (n, len, more) => [{ n, len, flow: -1, lift: 0.22, tint: 0.4, w: 1.15, mess: 0.25, ...more }];
  return (body, info) => {
    const p = birdPose(C, info), S = C.size, base = 20 * S + p.h, cp = cos(p.pitch), sp = sin(p.pitch);
    body.tilt = { pitch: 0, roll: p.roll, pivot: 7, off: [p.shift, p.roll * 5, 0] };
    const at = (f, r, u) => [(f * cp + u * sp) * S, r * S, base + (u * cp - f * sp) * S];
    // 다리와 발톱
    p.feet.forEach((ft, i) => {
      const s = i ? 1 : -1, top = at(-1, s * 4, -5), end = [ft[0] * S, ft[1] * S, ft[2] + 2.6], [k, an] = joint(top, end, 8.6 * S, 9 * S, [-1, 0, 0]);
      body.tube(top, k, 4.4 * S, 2 * S, c.body, { k: 5, fur: down(60, 3, { flow: 1 }) });
      body.tube(k, an, 1.25 * S, 1.05 * S, (x) => mixc(c.leg, lit(c.leg, 0.5), ss(0.5, 0.9, wave(x.u * 7)) * 0.6), { group: `shank${s}`, k: 1 });
      const dz = p.claw || ft[2] > 14 ? -4 : -1.6;
      for (const [f, r] of [[6, -2.8], [6.8, 0], [6, 2.8], [-3.6, 0]]) { const e = add(an, [f * S, r * S, dz]); body.tube(an, e, 1.1 * S, 0.75 * S, c.leg, { group: `shank${s}`, k: 0.9 }).tube(e, add(e, [sign(f) * 1.6, r * 0.15, -1.3]), 0.6 * S, 0.12, [0.12, 0.09, 0.08, 0.4], { group: `nail${s}`, k: 0.3 }); }
    });
    // 몸통: 가슴이 앞으로 부풀고 꼬리로 갈수록 좁아진다
    const coat = (s) => { const a = abs(s.ang) / PI, f = wave(s.u * 9 + (floor(s.ang * 3) % 2) * 0.5); return mixc(mixc(mixc(c.body, c.breast, ss(0.45, 0.72, a)), lit(c.body, 0.55), ss(0.6, 1, f) * 0.35 * (1 - ss(0.5, 0.7, a))), c.breast, ss(0.8, 1, s.u) * 0.45); };
    body.blob(at(1.6, 0, 0.6), [12.4 * S, 7.8 * S, 8.4 * S], coat, { k: 6, axis: [cp, 0, -sp], fur: down(330, 3.6) });
    body.blob(at(7.4, 0, -0.4), [7 * S, 7 * S, 7.8 * S], coat, { k: 6, uv: [0.6, 1], fur: down(200, 3.2) });
    body.tube(at(-7, 0, 1), at(-15, 0, 2 + C.tailUp * 0.18), 5.6 * S, 2.4 * S, c.body, { k: 6, fur: down(120, 3.4, { flow: 1 }) });
    // 꼬리깃
    const tl = C.fly ? 21 : C.tailL ?? 14, nT = C.fly ? 7 : C.tailN ?? 7;
    for (let k = 0; k < nT; k++) {
      const v = (k / (nT - 1) - 0.5) * 2, a = at(-13, v * 1.8, 2 + C.tailUp * 0.14);
      if (C.sickle) {
        // 낫처럼 휘어 넘어가는 장닭의 꼬리깃. 안쪽일수록 짧고 낮게 휜다
        const q = 0.45 + 0.55 * ((k * 5) % nT) / (nT - 1), T = C.tailUp, shine = mixc(c.tail, lit(c.tail, 0.4), (k % 3) / 2.4);
        body.hair([a, at(-17 - q * 4, v * 3, 4 + T * 0.55 * q), at(-22 - q * 8, v * 5, 3 + T * 0.82 * q), at(-27 - q * 9, v * 6.6, 1 + T * 0.45 * q), at(-29 - q * 8, v * 7.4, -4 + T * 0.02)], 3.1 * S, shine, { tip: lit(shine, 1.5), slack: 40 });
      } else feather(body, a, at(-13 - tl * (1 - abs(v) * 0.16), v * (C.fly ? 11 : 5), 2 + C.tailUp * (1 - abs(v) * 0.24)), 2.3 * S, [0.1, v * 0.3, 1], c.tail, lit(c.tail, C.fly ? 0.45 : 1.4), 'tail');
    }
    // 날개: 접으면 몸 옆에 겹겹이 붙고, 펴면 손가락처럼 갈라진 깃이 벌어진다
    for (const s of [-1, 1]) {
      const n = 1 - p.fold;
      if (n < 0.25) {
        body.blob(at(-1.6, s * 7, 1.4), [11 * S, 2.6 * S, 6 * S], (x) => mixc(c.wing, c.edge, ss(0.5, 0.95, x.u) * 0.7), { k: 3, group: `wing${s}`, axis: [cp, s * -0.1, -sp - 0.05], fur: down(150, 5, { flow: [-1, 0, -0.12], lift: 0.1, w: 1.7, tint: 0.6 }) });
        for (const [u, l] of [[2.4, 15], [0, 14], [-2.4, 11.6]]) body.tube(at(-5, s * 7.8, u), at(-5 - l, s * 4.6, u + 1.6), 2.1 * S, 0.7 * S, (x) => mixc(c.wing, lit(c.wing, 0.5), x.u * 0.7), { group: `wing${s}`, k: 1, wide: 0.5, ref: [0, 0, 1] });
        continue;
      }
      const L = 36 * C.span * n + 6, a1 = p.flap * 0.75, a2 = p.flap * 1.1 - 0.12, sh = at(5, s * 6, 4), el = add(sh, [-1.5 * S, s * cos(a1) * L * 0.42 * S, sin(a1) * L * 0.42 * S]), wr = add(el, [3.4 * S, s * cos(a2) * L * 0.34 * S, sin(a2) * L * 0.34 * S]), tip = add(wr, [-4 * S, s * cos(a2) * L * 0.36 * S, sin(a2) * L * 0.36 * S]);
      const up = unitv([0.05, -s * sin((a1 + a2) / 2), cos((a1 + a2) / 2)]), out = unitv(add(tip, wr.map((v) => -v)));
      const N = 9, M = 9;
      // 안쪽 둘째날개깃과 바깥 첫째날개깃
      for (let k = 0; k < M; k++) { const t = k / M, a = t < 0.5 ? mid(sh, el, t * 2) : mid(el, wr, t * 2 - 1); feather(body, a, add(a, [-(15.5 + t * 2) * S, s * t * 2.4 * S, -1.2]), 3.1 * S, up, mixc(c.wing, lit(c.wing, 1.35), (k % 2) * 0.6), lit(c.wing, 0.5), `w${s}`); }
      for (let k = 0; k < N; k++) { const t = k / (N - 1), a = mid(wr, tip, t * 0.35), ang = 0.15 + t * 1.25, l = (17 + sin(t * PI) * 4 + t * 2) * S * (0.5 + 0.5 * n), d = add([-cos(ang) * l, 0, 0], out.map((v) => v * sin(ang) * l)); feather(body, a, add(a, d), 2.3 * S, up, mixc(c.wing, lit(c.wing, 1.35), (k % 2) * 0.5), lit(c.wing, 0.4), `w${s}`); }
      // 뼈대를 덮은 작은 깃
      for (let k = 0; k < 11; k++) { const t = k / 10, a = t < 0.5 ? mid(sh, el, t * 2) : mid(el, wr, t * 2 - 1); feather(body, a, add(a, [-8.4 * S, s * t * 1.6 * S, 0]), 2.5 * S, up, mixc(c.wing, c.edge, 0.42 + (k % 2) * 0.18), mixc(c.wing, c.edge, 0.1), `w${s}`, 0.6); }
      const arm = { group: `arm${s}`, k: 3, wide: 0.62, ref: [1, 0, 0] }, skin = (x) => mixc(c.edge, c.wing, 0.35 * noise(x.ang * 3, x.u * 7));
      body.tube(sh, el, 3.2 * S, 2.5 * S, skin, { ...arm, fur: down(60, 3, { flow: [-1, 0, 0] }) }).tube(el, wr, 2.5 * S, 2 * S, skin, { ...arm, fur: down(60, 3, { flow: [-1, 0, 0] }) }).tube(wr, mid(wr, tip, 0.4), 2 * S, 0.9 * S, skin, { ...arm, fur: down(30, 2.4, { flow: [-1, 0, 0] }) });
    }
    // 목과 머리
    const hd = at(C.fly ? 19 : 14.5 + p.head[0], 0, 5 + C.neck + p.head[2]), z = S * (C.headS ?? 1), H = (f, r, u) => [hd[0] + f * z, hd[1] + r * z, hd[2] + u * z];
    body.tube(at(9, 0, 4), H(-1, 0, -1.4), 6.4 * S, 4 * z, (x) => mixc(mixc(c.breast, c.body, 0.5), c.head, ss(0.05, 0.4, x.u)), { k: 6, fur: down(190, C.hackle ?? 3.6, { lift: 0.26 }) });
    body.blob(H(0, 0, 0.4), [5 * z, 4.1 * z, 4.3 * z], c.head, { k: 3, fur: down(80, 1.8) });
    if (C.crest) for (let i = 0; i < 9; i++) body.hair([H(-2, (i - 4) * 0.7, 3), H(-6, (i - 4) * 1.1, 4.6), H(-10 - (i % 3) * 2, (i - 4) * 1.4, 4 + (i % 2) * 2)], 1.6 * z, mixc(hex(C.crest), lit(hex(C.crest), 0.7), (i % 3) / 3), { slack: 6 });
    const o = p.beak, bk = (x) => [...mixc(c.beak, lit(c.beak, 0.45), ss(0.7, 1, x.u) * 0.7), 0.4];
    if (C.fly) {
      // 갈고리처럼 굽은 부리
      body.tube(H(3.4, 0, 0.4), H(8, 0, 0.6), 2.4 * z, 1.7 * z, bk, { group: 'beak', k: 1.6, uv: [0, 0.5], wide: 0.8 }).tube(H(8, 0, 0.6), H(9.8, 0, -2.8), 1.6 * z, 0.25 * z, bk, { group: 'beak', k: 1.2, uv: [0.5, 1], wide: 0.8 }).tube(H(3.4, 0, -1.4), H(7.4, 0, -1.6 - o * 2.6), 1.5 * z, 0.7 * z, bk, { group: 'beak2', k: 1 });
    } else {
      body.tube(H(3.6, 0, 0.4), H(9, 0, -0.8 + o * 0.6), 1.9 * z, 0.35 * z, bk, { group: 'beak', k: 1 }).tube(H(3.6, 0, -0.9), H(7.8, 0, -1.6 - o * 2.6), 1.3 * z, 0.35 * z, bk, { group: 'beak2', k: 1 });
    }
    if (C.comb) {
      const red = [...hex(C.comb), 0.2], cz = C.combS ?? 1;
      for (const [f, u] of [[4, 5.6], [2, 7.6], [-0.6, 8.4], [-3.2, 7.4], [-5, 5.2]]) body.tube(H(f * 0.7, 0, 3), H(f * 1.05, 0, 3.4 + (u - 3) * cz), 1.5 * z, 0.8 * z, red, { group: 'comb', k: 1.4, wide: 0.55, ref: [0, 0, 1] });
      for (const s of [-1, 1]) body.blob(H(3, s * 1.5, -4.6 * cz), [1.4 * z, 1 * z, 2.6 * z * cz], red, { group: 'comb', k: 1 });
      for (const s of [-1, 1]) body.blob(H(2.4, s * 3.4, 0.6), [2.2 * z, 0.8 * z, 1.9 * z], red, { group: 'face', k: 0.6 });
    }
    for (const s of [-1, 1]) {
      const n = [0.45, s, 0.1];
      body.mark([H(2.4, s * 4, 1), H(5, s * 2.6, 1.8), H(0, s * 4.2, 2.8)], (g, [q, b0, b1], nz) => {
        const w = 1.35 * z * max(0.5, nz);
        if (p.wince) { stroke(g, smooth([[q[0] - w, q[1]], [q[0] + w, q[1]]], false), '#160a08', 0.9); return; }
        g.fillStyle = '#170b08'; g.fill(ellipse(q[0], q[1], w * 1.25, 1.6 * z)); g.fillStyle = C.eye; g.fill(ellipse(q[0], q[1], w * 0.92, 1.2 * z)); g.fillStyle = '#0e0605'; g.fill(ellipse(q[0], q[1], w * 0.5, 0.75 * z)); g.fillStyle = 'rgba(255,255,255,.9)'; g.fill(ellipse(q[0] - 0.3, q[1] - 0.5, 0.35, 0.35));
        if (C.fly) stroke(g, smooth([b0, [(b0[0] + b1[0]) / 2, (b0[1] + b1[1]) / 2 + 0.3], b1], false), `rgb(${lit(c.head, 0.4).map((v) => (v * 255) | 0)})`, 1.4);
      }, { normal: n, slack: 3 });
      if (C.eyeGlow && !p.wince) glare(body, H(2.6, s * 4.2, 1), n, 4.4, C.eyeGlow);
    }
  };
}
const sign = (v) => (v < 0 ? -1 : 1);
const bird = (K, more = {}) => ({ pose: birdBody(K), render: renderOrganic, pad: 6, scale: 1, rim: 'rgba(255,240,200,.4)', ...more });
export const hen = bird({ body: '#b86a30', wing: '#8a4a20', edge: '#c98444', tail: '#3a2618', breast: '#e4aa68', head: '#c87c3a', beak: '#e4b448', leg: '#d8a238', comb: '#c8262a', eye: '#f0a030' }, { scale: 1.08 });
export const fightingCock = bird({ body: '#6a2014', wing: '#3a1614', edge: '#d8822a', tail: '#14463e', breast: '#241820', head: '#e0902a', beak: '#d8b060', leg: '#c89a3a', comb: '#e02428', combS: 1.4, eye: '#ffb030', eyeGlow: 'rgba(255,120,40,.55)', tailUp: 26, sickle: true, tailN: 11, hackle: 7, neck: 17, size: 1.14 }, { rim: 'rgba(255,190,110,.55)' });
export const eagle = bird({ fly: true, body: '#5e3c22', wing: '#573820', edge: '#a67c4c', tail: '#e6dcc6', breast: '#7c5530', head: '#f2ead8', beak: '#e8b030', leg: '#dca428', crest: '#f2ead8', eye: '#ffc830', span: 1.1, tailUp: 1, neck: 4, headS: 1.1 }, { scale: 0.98 });
export const eagleKing = bird({ fly: true, body: '#2c2632', wing: '#282230', edge: '#c8963a', tail: '#4a3c52', breast: '#4a3c50', head: '#dcae4e', beak: '#f0dcae', leg: '#d8a83a', crest: '#f6cf6c', eye: '#ff8a2a', eyeGlow: 'rgba(255,190,60,.7)', span: 1.3, tailUp: 1, neck: 5, size: 1.1, headS: 1.16 }, { scale: 0.92, rim: 'rgba(255,215,140,.6)' });

// ---------- 이무기 ----------
const IM = { back: hex('#1d5046'), side: hex('#37806c'), belly: hex('#d6dca8'), fin: hex('#a03848'), horn: hex('#dccca4') };
function imugiPose({ name, i, t, phase }) {
  const b = { rise: 58, lean: 8, jaw: 0.15, wave: 0, slide: 0 };
  if (name === 'idle') return { ...b, rise: 58 + sin(phase) * 2.5, wave: sin(phase) * 0.35, jaw: 0.12 + max(0, sin(phase)) * 0.25 };
  if (name === 'walk') return { ...b, rise: 50 + sin(phase * 2) * 2, lean: 16, wave: phase, slide: 1 };
  if (name === 'attack') {
    if (i < 3) { const k = [0.5, 0.85, 1][i]; return { ...b, rise: 58 + 12 * k, lean: 8 - 16 * k, jaw: k, wave: 0.3 * k }; }
    const k = [1, 0.75, 0.3][i - 3];
    return { ...b, rise: 58 - 32 * k, lean: 8 + 26 * k, jaw: [1, 0.4, 0.2][i - 3], spit: i === 3 };
  }
  if (name === 'hit') return { ...b, rise: 50 - i * 4, lean: -8, jaw: 1, wave: 0.8, wince: true };
  return { ...b, rise: 58 * (1 - t * t * 0.92), lean: 8 + 22 * t, jaw: 0.7 * (1 - t * 0.5), wave: t, wince: t > 0.6 };
}
function imugiBody(body, info) {
  const p = imugiPose(info), N = 30;
  const seg = (t) => {
    if (t < 0.62) { const q = t / 0.62, a = PI * 0.9 + q * PI * 2.35 + (p.slide ? sin(p.wave + t * 9) * 0.14 : p.wave * 0.12), R = 31 - q * 17; return [cos(a) * R - 5, sin(a) * R * 1.05, 6.5 + q * q * 9]; }
    const u = (t - 0.62) / 0.38; return [-9 + u * p.lean + sin(u * PI) * -5 + u * 11, sin(u * PI * 1.4 + p.wave) * 4 * (1 - u), 15.5 + p.rise * (1 - (1 - u) ** 1.6) - 1.5 * u];
  };
  const w = (t) => (t < 0.62 ? 2 + 8.8 * min(1, t / 0.42) ** 0.8 : 10.8 - (t - 0.62) * 9), P = [...Array(N)].map((_, k) => seg(k / (N - 1)));
  // 비늘: 엇갈린 줄마다 아래가 밝고 테두리가 어둡다
  const scale = (n0) => (s) => {
    const a = s.ang / PI, bell = ss(0.66, 0.74, abs(a)), row = s.u * 92, j = floor(row), x = frac(a * 9 + (j % 2) * 0.5), f = row - j, e = max(ss(0.22, 0.02, f), ss(0.2, 0.04, min(x, 1 - x)) * ss(0.5, 0.1, f));
    const back = mixc(mixc(IM.back, IM.side, ss(0.1, 0.55, abs(a) + 0.25 * (noise(s.u * 14, a * 4) - 0.5))), IM.back.map((v) => v * 0.45), e * 0.7), plate = mixc(IM.belly, IM.belly.map((v) => v * 0.5), ss(0.3, 0.02, frac(s.u * 46)) * 0.8);
    void n0; return [...mixc(back, plate, bell), 0.22];
  };
  for (let k = 0; k < N - 1; k++) {
    const t0 = k / (N - 1), t1 = (k + 1) / (N - 1), d = unitv(add(P[k + 1], P[k].map((v) => -v)));
    // 등의 방향: 땅에서는 위, 몸을 세우면 뒤
    const ref = unitv(add([0, 0, 1 - abs(d[2])], [-abs(d[2]) * 1.6, 0, 0]));
    body.tube(P[k], P[k + 1], w(t0), w(t1), scale(k), { group: t0 < 0.3 ? 'coil0' : t0 < 0.6 ? 'coil1' : 'neck', k: 2.4, ref, uv: [t0, t1], wide: 1.04 });
    if (k > 3) { const a = mid(P[k], P[k + 1], 0.5), r = w(t0), hgt = 3.2 + 3.4 * sin(t0 * PI); body.tube(add(a, ref.map((v) => v * r * 0.8)), add(a, add(ref.map((v) => v * (r + hgt)), d.map((v) => v * -3.4))), 2.3, 0.3, (x) => mixc(IM.fin.map((v) => v * 0.6), IM.fin.map((v) => v * 1.35), x.u), { group: 'fin', k: 1.2, wide: 0.42, ref: d }); }
  }
  const hd = add(P[N - 1], [1, 0, 1]), H = (f, r, u) => [hd[0] + f, hd[1] + r, hd[2] + u], hide = (s) => { const n = noise(s.u * 26, s.ang * 7); return [...mixc(mixc(IM.back, IM.side, ss(0.15, 0.6, abs(s.ang) / PI)), IM.back.map((v) => v * 0.5), ss(0.55, 0.8, n) * 0.5), 0.25]; };
  const j = p.jaw * 8;
  body.blob(H(2, 0, 3), [9.4, 8, 7.8], hide, { group: 'neck', k: 4 }).tube(H(6, 0, 2), H(20, 0, 0), 6, 4, hide, { group: 'neck', k: 4 }).blob(H(21, 0, 0.4), [3.2, 4, 3], hide, { group: 'neck', k: 2.6 });
  body.tube(H(4, 0, -3.4), H(18, 0, -4 - j), 4.8, 2.7, (s) => [...mixc(IM.side, IM.belly, ss(0.4, 0.7, abs(s.ang) / PI)), 0.2], { group: 'jaw', k: 2.4 });
  if (p.jaw > 0.2) {
    body.tube(H(6, 0, -2.6 - j * 0.2), H(16, 0, -3 - j * 0.62), 3.6, 2.2, hex('#7a1826'), { group: 'mouth', k: 1.4 });
    for (const s of [-1, 1]) for (const [f, l] of [[20, 4.6], [16, 2.4], [12.6, 2]]) body.tube(H(f, s * 2.9, -2), H(f - 0.4, s * 2.8, -2 - l), 0.9, 0.15, [...hex('#fbf4e0'), 0.45], { group: 'fang', k: 0.3 }).tube(H(f - 2.4, s * 2.1, -3 - j * 0.86), H(f - 2.2, s * 2.2, -0.6 - j * 0.86 + l * 0.2), 0.7, 0.15, [...hex('#fbf4e0'), 0.45], { group: 'fang', k: 0.3 });
  }
  for (const s of [-1, 1]) {
    body.tube(H(9, s * 4.4, 6.6), H(1, s * 6.6, 8.4), 1.9, 2.3, hide, { group: 'neck', k: 2 });
    const h = [H(-1, s * 4.8, 8), H(-7, s * 7.6, 13), H(-12, s * 8.4, 19), H(-14, s * 7, 26)], ivory = (x) => [...mixc(IM.horn, IM.horn.map((v) => v * 0.45), max(ss(0.5, 0.95, wave(x.u * 11)) * 0.4, ss(0.3, 0, x.u) * 0.5)), 0.35];
    for (let i = 0; i < 3; i++) body.tube(h[i], h[i + 1], [2.3, 1.9, 1.3][i], [1.9, 1.3, 0.3][i], ivory, { group: `horn${s}`, k: 1, uv: [i / 3, (i + 1) / 3] });
    body.tube(h[1], add(h[1], [-7, s * 3, 1.4]), 1.4, 0.25, ivory, { group: `horn${s}`, k: 1 });
    // 뺨에서 뒤로 뻗은 갈기와 긴 수염
    for (let i = 0; i < 16; i++) { const v = noise(i, s + 4), q = noise(i + 9, s); body.hair([H(-2, s * 6, 3 - i * 0.6), H(-8 - v * 3, s * (9 + q * 3), 2 - i * 0.7), H(-14 - v * 7, s * (10 + q * 5), -2 - i * 1 + sin(p.wave * 2 + i) * 1.5)], 1.5, mixc(IM.fin, hex('#e87a6a'), v), { slack: 7 }); }
    body.hair([H(20, s * 3.6, -0.6), H(23, s * 10, 2 + sin(p.wave * 2) * 3), H(16, s * 17, -4), H(6, s * 21, 0 + sin(p.wave * 2 + 1) * 3), H(-1, s * 22, -6)], 1.3, hex('#eef0d8'), { slack: 7 });
    body.mark([H(23.4, s * 2.2, 1.6)], (g, [q], nz) => { g.fillStyle = '#081412'; g.fill(ellipse(q[0], q[1], 1.1 * max(0.4, nz), 0.8)); }, { normal: [1, s * 0.4, 0.4], slack: 3 });
    const n = [0.55, s, 0.25];
    body.mark([H(8.6, s * 6, 4.6), H(12, s * 4.6, 5.4), H(5, s * 7.4, 7)], (g, [q, a, b], nz) => {
      const v = 2.1 * max(0.45, nz);
      if (p.wince) { stroke(g, smooth([[q[0] - v, q[1]], [q[0] + v, q[1] + 0.4]], false), '#06100e', 1.2); return; }
      g.fillStyle = '#06100e'; g.fill(ellipse(q[0], q[1], v * 1.35, 2.3)); g.fillStyle = '#ffe04a'; g.fill(ellipse(q[0], q[1], v, 1.7)); g.fillStyle = '#1a0a04'; g.fill(ellipse(q[0], q[1], 0.55, 1.6)); stroke(g, smooth([a, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + 0.5], b], false), '#0c2a24', 1.7);
    }, { normal: n, slack: 4 });
    if (!p.wince) glare(body, H(8.8, s * 6.2, 4.6), n, 6, 'rgba(255,230,80,.55)');
  }
  body.hair([H(16, 0, -6 - j), H(15, 0, -12 - j), H(12, 0, -17 - j)], 2.4, hex('#eef0d8'), { slack: 8 });
  if (p.spit) body.light(H(27, 0, -5), (g, x, y) => { glow(g, x, y, 19, 'rgba(110,255,150,.6)'); glow(g, x, y, 8, 'rgba(220,255,225,.8)'); });
}
export const imugi = { pose: imugiBody, render: renderOrganic, pad: 4, scale: 0.95, rim: 'rgba(150,255,210,.55)' };

// ---------- 지네 ----------
const CE = { shell: hex('#7a2c20'), shell2: hex('#a5492a'), edge: hex('#e0a83e'), leg: hex('#cf8630'), head: hex('#b23a22'), jaw: hex('#d8bc62') };
function centipedePose({ name, i, t, phase }) {
  const b = { wave: 5, rise: 7, jaw: 0.3, step: 0, phase: 0, forward: 0, roll: 0, curl: 0 };
  if (name === 'idle') return { ...b, phase: sin(phase) * 0.4, rise: 8 + sin(phase) * 1.4, jaw: 0.3 + max(0, sin(phase)) * 0.3 };
  if (name === 'walk') return { ...b, phase, step: phase, wave: 7, rise: 6 };
  if (name === 'attack') {
    if (i < 3) { const k = [0.5, 0.85, 1][i]; return { ...b, rise: 8 + 32 * k, jaw: 0.3 + k * 0.8, forward: -9 * k, phase: 0.4 }; }
    const k = [1, 0.7, 0.3][i - 3];
    return { ...b, rise: 7 + (1 - k) * 4, jaw: [0, 0.2, 0.3][i - 3], forward: 6 * k, spit: i === 3 };
  }
  if (name === 'hit') return { ...b, rise: 20 - i * 5, forward: -8, wave: 9, phase: 1.4, jaw: 1 };
  return { ...b, roll: t * t * PI * 0.9, rise: 7 * (1 - t), wave: 5 + 7 * t, phase: 1 + t, jaw: 0.8, curl: t };
}
function centipedeBody(body, info) {
  const p = centipedePose(info), N = 13;
  body.tilt = { pitch: 0, roll: p.roll, pivot: 7, off: [0, 0, p.roll * 1.4] };
  const seg = [...Array(N)].map((_, k) => { const lift = max(0, 1 - k / 5); return [26 - k * 5.5 * (1 - p.curl * 0.25) + p.forward * lift - (p.rise > 20 ? lift * 6 : 0), sin(p.phase + k * 0.62) * p.wave * (0.35 + k * 0.07), 8 + p.rise * lift ** 1.5]; });
  const wd = (k) => (k === N - 1 ? 5.4 : 8.6 - abs(k - 5) * 0.28);
  for (let k = 1; k < N; k++) {
    const q = seg[k], d = unitv(add(seg[k - 1], q.map((v) => -v))), up = unitv(cross(d, cross([0, 0, 1], d))), c = k % 2 ? CE.shell : CE.shell2, W = wd(k);
    // 겹친 등딱지. 앞 마디가 뒤 마디를 덮고 뒤 테두리가 금빛으로 닳았다
    const plate = (s) => { const a = abs(s.ang) / PI; return [...mixc(mixc(mixc(c, c.map((v) => v * 1.5), ss(0.16, 0.02, a) * 0.5), CE.edge, ss(0.24, 0.1, s.u + noise(s.ang * 5, k) * 0.05)), CE.jaw.map((v) => v * 0.7), ss(0.6, 0.72, a)), 0.55]; };
    body.blob(q, [4.9, W, 5.2], plate, { group: `seg${k}`, k: 1, axis: d, ref: up, disp: (t, a) => 0.7 * ss(0.34, 0.08, t) + 0.25 * sin(a * 6) });
    body.blob(add(q, up.map((v) => v * -1)), [5.6, W * 0.62, 3.6], CE.jaw.map((v) => v * 0.55), { group: 'core', k: 3, axis: d });
    for (const s of [-1, 1]) {
      const a = p.step + k * 0.9 + (s > 0 ? PI : 0), high = q[2] > 14, side = unitv(cross(up, d)).map((v) => v * s), top = add(q, add(side.map((v) => v * W * 0.75), up.map((v) => v * -1.4)));
      const end = [q[0] - 2 + cos(a) * (p.step ? 5 : 1.5), q[1] + s * (high ? 15 : 18.5), high ? q[2] - 10 : max(0.6, -sin(a) * (p.step ? 5 : 0))], [kn, tp] = joint(top, end, 8.6, 12, [0, s * 0.6, 1]), m = (x) => [...mixc(CE.leg, CE.leg.map((v) => v * 0.35), ss(0.65, 1, x.u)), 0.4];
      body.tube(top, kn, 1.7, 1.35, CE.leg, { group: `leg${s}${k}`, k: 1 }).tube(kn, tp, 1.3, 0.25, m, { group: `leg${s}${k}`, k: 1 });
    }
  }
  for (const s of [-1, 1]) { const q = seg[N - 1], a = add(q, [-8, s * 5, 1]); body.tube(add(q, [-2, s * 2.6, 0]), a, 1.7, 1.3, CE.leg, { group: `tail${s}`, k: 1 }).tube(a, add(a, [-9, s * 1.5, -3]), 1.3, 0.2, CE.leg, { group: `tail${s}`, k: 1 }); }
  const hd = seg[0], H = (f, r, u) => [hd[0] + f, hd[1] + r, hd[2] + u], shell = (s) => [...mixc(mixc(CE.head, CE.head.map((v) => v * 1.6), ss(0.2, 0.02, abs(s.ang) / PI) * 0.4), CE.shell.map((v) => v * 0.6), ss(0.55, 0.8, noise(s.u * 9, s.ang * 4)) * 0.5), 0.6];
  body.blob(H(0, 0, 0), [7.6, 7.8, 5.8], shell, { group: 'head', k: 2 }).blob(H(5, 0, -0.6), [4, 5.4, 3.8], shell, { group: 'head', k: 2.4 });
  for (const s of [-1, 1]) {
    body.hair([H(6, s * 3, 3.4), H(13, s * 7, 11), H(21, s * 11, 11 + sin(p.phase + s) * 2), H(28, s * 14, 6 + sin(p.phase + s) * 3)], 1.9, CE.leg, { tip: CE.shell, slack: 30 });
    const o = p.jaw, a = H(4.6, s * 4.6, -2.8), b = H(11.4, s * (6.4 + o * 4.6), -4), e = H(16.6, s * (0.9 + o * 4), -5.4);
    body.tube(a, b, 2.5, 2.1, [...CE.jaw, 0.4], { group: `jaw${s}`, k: 1.6 }).tube(b, e, 2.1, 0.25, (x) => [...mixc(CE.jaw, [0.1, 0.06, 0.05], ss(0.3, 0.9, x.u)), 0.5], { group: `jaw${s}`, k: 1.6 });
    const n = [0.6, s, 0.5];
    body.mark([H(6.4, s * 4.2, 1.8)], (g, [q], nz) => { const v = 1.5 * max(0.5, nz); g.fillStyle = '#12080a'; g.fill(ellipse(q[0], q[1], v * 1.3, 1.8)); g.fillStyle = '#9be84a'; g.fill(ellipse(q[0], q[1], v * 0.85, 1.15)); g.fillStyle = 'rgba(255,255,255,.85)'; g.fill(ellipse(q[0] - 0.4, q[1] - 0.4, 0.4, 0.4)); }, { normal: n, slack: 3 });
    glare(body, H(6.4, s * 4.2, 1.8), n, 4, 'rgba(150,240,70,.4)');
    body.light(e, (g, x, y) => glow(g, x, y, p.spit ? 11 : 3.4, `rgba(150,240,70,${p.spit ? 0.6 : 0.3})`));
  }
}
export const centipede = { pose: centipedeBody, render: renderOrganic, pad: 3, scale: 1.02, rim: 'rgba(200,245,140,.45)' };
