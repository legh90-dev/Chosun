import { capsule, ellipse, fur, glow, joint, lerp, limb, mix3, poly, smooth, stroke, vol, rng, sin, cos, PI, abs, max } from './paint.js';

/** 날짐승. 닭은 걸어 다니고, 맹금(fly)은 날개를 치며 떠다닌다 */
const HEN = {
  body: '#c8783a', wing: '#8f4c22', tail: '#3a2418', breast: '#e8b06c', head: '#d08a48', beak: '#e8b43a', leg: '#d8a030', comb: '#d02a2a', eye: '#1a0a06', eyeGlow: null,
  size: 1, fly: false, span: 1, tailUp: 14, neck: 12,
};
let C = HEN;

function poseOf({ name, i, t, phase }) {
  const b = { h: 0, pitch: 0, flap: 0, fold: C.fly ? 0 : 1, beak: 0, feet: [[3, -5, 0], [-1, 5, 0]], head: [0, 0, 0], shift: 0 };
  const air = C.fly ? { h: 34, feet: [[-6, -5, 22], [-7, 5, 22]] } : {};
  if (name === 'idle') return { ...b, ...air, h: (air.h ?? 0) + sin(phase) * (C.fly ? 3 : 0.5), flap: C.fly ? sin(phase) * 0.8 : 0, head: C.fly ? [0, 0, 0] : [sin(phase) * 1.5, 0, -max(0, sin(phase)) * 2] };
  if (name === 'walk') {
    if (C.fly) return { ...b, ...air, h: 36 - sin(phase * 2) * 4, pitch: 0.2, flap: cos(phase * 2) * 1.05 };
    const foot = (a, r) => [9 * cos(a), r, max(0, -sin(a)) * 7];
    return { ...b, h: abs(sin(phase)) * 2, feet: [foot(phase, -5), foot(phase + PI, 5)], head: [cos(phase * 2) * 3, 0, 0], fold: 0.85, flap: sin(phase * 2) * 0.2 };
  }
  if (name === 'attack') {
    if (i < 3) { const k = [0.5, 0.85, 1][i]; return { ...b, h: (C.fly ? 36 : 0) + 14 * k, pitch: -0.45 * k, flap: 1.1 * k, fold: 0, beak: k, shift: -7 * k, feet: C.fly ? [[4, -5, 24 + 8 * k], [3, 5, 24 + 8 * k]] : [[4, -5, 6 * k], [-4, 5, 0]] }; }
    const k = [1, 0.8, 0.35][i - 3];
    return { ...b, h: C.fly ? 34 - 20 * k : 8 * k, pitch: 0.4 * k, flap: -0.7 * k, fold: 0, beak: 1 - k * 0.4, shift: 15 * k, feet: C.fly ? [[18 * k, -6, 14 - 6 * k], [17 * k, 6, 14 - 6 * k]] : [[17 * k, -5, 12 * k], [12 * k, 5, 8 * k]], claw: i === 3 };
  }
  if (name === 'hit') return { ...b, ...air, pitch: -0.35, flap: 0.9 - i * 0.6, fold: 0.1, beak: 1, shift: -5, wince: true };
  return { ...b, h: C.fly ? 34 * (1 - t * t) - 2 * t : 0, roll: t * t * 1.5, flap: 0.6 * (1 - t), fold: 0.35, beak: 0.7, wince: t > 0.3, feet: C.fly ? air.feet.map(([f, r, u]) => [f, r, u * (1 - t) + 2]) : b.feet };
}

function pose(rig, info) {
  const p = poseOf(info), S = C.size, base = 22 * S + p.h;
  rig.roll = p.roll ?? 0; rig.pivot = 8; rig.off = [p.shift, (p.roll ?? 0) * 6, 0];
  const at = (f, r, u) => [(f * cos(p.pitch) + u * sin(p.pitch)) * S, r * S, base + (u * cos(p.pitch) - f * sin(p.pitch)) * S];
  const P = (f, r, u) => rig.P(at(f, r, u));
  p.feet.forEach((ft, i) => {
    const s = i ? 1 : -1, top = at(-2, s * 5, -7), end = [ft[0] * S, ft[1] * S, ft[2] + 3];
    const [k, an] = joint(top, end, 9 * S, 9 * S, [-1, 0, 0]);
    limb(rig, top, k, 4.4 * S, 2 * S, C.body); limb(rig, k, an, 1.8 * S, 1.6 * S, C.leg);
    for (const [f, r] of [[7, -3.4], [8, 0], [7, 3.4], [-4, 0]]) limb(rig, an, [an[0] + f * S, an[1] + r * S, an[2] - (p.claw ? 5 : 2)], 1.5 * S, 0.7, C.leg);
  });
  // 꼬리깃
  const tail = [-2, -1, 0, 1, 2].map((k) => [P(-13, k * 1.4, 2), P(-27 - (C.fly ? 6 : 0) + abs(k), k * (C.fly ? 5.4 : 3), C.tailUp - abs(k) * 3)]);
  rig.add(tail[2][1][2] + (rig.c > 0 ? -2 : 6), (g) => { for (const [a, b] of tail) vol(g, smooth([[a[0] - 1, a[1] - 2], mix3(a, b, 0.6), b, [mix3(a, b, 0.7)[0] + 3, mix3(a, b, 0.7)[1] + 4]]), C.tail, 2.6, { light: 'rgba(200,230,220,.4)' }); });
  // 몸통
  const A = P(11, 0, 3), B = P(-11, 0, 0), M = P(0, 0, 0);
  rig.add(M[2] + 3, (g) => {
    const path = capsule(B, A, 9.6 * S, 10.6 * S);
    vol(g, path, C.body, 6, { detail: (h) => { h.fillStyle = C.breast; h.fill(ellipse(A[0], A[1] + 5 * S, 9 * S, 8 * S)); fur(h, 5, [M[0] - 24 * S, M[1] - 16 * S, 48 * S, 34 * S], Math.atan2(B[1] - A[1], B[0] - A[0]) + 0.3, 5, ['rgba(255,230,180,.45)', 'rgba(40,16,6,.45)'], 150); } });
  });
  // 날개: 접으면 몸에 붙고, 펴면 깃이 벌어진다
  for (const s of [-1, 1]) {
    const L = 34 * C.span * (1 - p.fold) + 7, up = sin(p.flap) * L * 0.9;
    const sh = [5, s * 8, 5], wr = [2 - p.fold * 7, s * (9 + L * 0.5), 5 + up * 0.55 - p.fold * 1], tip = [-6 - p.fold * 9, s * (9 + L * (1 - p.fold * 0.8)), 4 + up - p.fold * 3];
    const n = 7, edge = Array.from({ length: n }, (_, i) => { const t = i / (n - 1), q = mix3(sh, tip, t); return [q[0] - 17 + abs(t - 0.4) * 8 - (i % 2) * 2.4, q[1], q[2] - 1.5]; });
    const pts = [sh, wr, tip].map((q) => P(...q)), low = edge.map((q) => P(...q));
    rig.add(mix3(P(...wr), M, 0.5)[2] + rig.facing([0, s, 0.4]) * 9 + (p.fold > 0.5 ? 7 : 2), (g) => {
      vol(g, poly([...pts, ...low.reverse()]), C.wing, 4, {
        light: 'rgba(255,230,190,.5)',
        detail: (h) => {
          for (let i = 0; i < n; i++) { const t = i / (n - 1), a = P(...mix3(sh, tip, t)); stroke(h, poly([a, low[n - 1 - i]], false), 'rgba(10,6,6,.5)', 1.3); }
          stroke(h, smooth(pts, false), C.wingEdge ?? C.breast, 4.5 * S);
        },
      });
    });
  }
  // 목과 머리
  const nk = at(13, 0, 6), hd = at(17 + p.head[0], 0, 6 + C.neck + p.head[2]);
  const N0 = rig.P(nk), H = rig.P(hd), front = rig.facing([1, 0, 0]);
  const pt = (f, r, u) => rig.P([hd[0] + f * S, hd[1] + r * S, hd[2] + u * S]);
  rig.add((N0[2] + H[2]) / 2 + 5, (g) => vol(g, capsule(N0, H, 7.6 * S, 5.4 * S), C.head, 4, { line: 'rgba(10,8,14,.35)', detail: (h) => fur(h, 9, [min2(N0[0], H[0]) - 9, H[1] - 9, abs(N0[0] - H[0]) + 18, N0[1] - H[1] + 18], 1.6, 6, ['rgba(255,240,200,.5)', 'rgba(60,24,10,.4)'], 60) }));
  if (C.comb) {
    const c = [[-5, 4], [-5, 9], [-2, 7], [0, 11], [2, 7.5], [5, 9], [5, 3]].map(([f, u]) => pt(f, 0, u));
    rig.add(H[2] + 8, (g) => vol(g, smooth(c), C.comb, 2));
    rig.add(H[2] + (front > -0.1 ? 9 : 3), (g) => { const w = pt(6, 0, -7); vol(g, ellipse(w[0], w[1], 2.2 * S, 3.4 * S), C.comb, 1.6); });
  }
  if (C.crest) rig.add(H[2] + 5, (g) => { for (const r of [-3, 0, 3]) { const a = pt(-2, r, 4), b = pt(-14, r * 1.8, 8 + abs(r)); vol(g, capsule(a, b, 2.4, 0.8), C.crest, 2); } });
  rig.add(H[2] + 7, (g) => vol(g, ellipse(H[0], H[1], 6.4 * S, 6 * S), C.head, 4));
  rig.add(H[2] + (front > -0.2 ? 10 : 2), (g) => {
    const a = pt(4, 0, 1.6), b = pt(4, 0, -1.6), up = pt(C.fly ? 13 : 12, 0, C.fly ? -3 : -1 + p.beak), lo = pt(10, 0, -3 - p.beak * 4);
    if (p.beak > 0.2) vol(g, poly([b, lo, pt(4, 0, -3.4)]), C.beak, 1.4);
    vol(g, smooth([a, pt(9, 0, 1.8), up, b]), C.beak, 1.8, { light: 'rgba(255,255,230,.7)' });
  });
  for (const s of [-1, 1]) {
    if (rig.facing([0.5, s, 0]) < 0.05) continue;
    const e = pt(3, s * 4.6, 1.6);
    rig.add(H[2] + 11, (g) => { if (p.wince) { stroke(g, poly([[e[0] - 2, e[1]], [e[0] + 2, e[1]]], false), '#1a0a06', 1.2); return; } g.fillStyle = C.eyeRing ?? '#f8e8b0'; g.fill(ellipse(e[0], e[1], 1.9 * S, 1.8 * S)); g.fillStyle = '#140a06'; g.fill(ellipse(e[0], e[1], 1 * S, 1 * S)); if (C.fly) stroke(g, poly([pt(5.5, s * 3.4, 2.4), pt(0, s * 5, 4.4)], false), C.wing, 1.8); });
    if (C.eyeGlow && !p.wince) rig.lights.push((g) => glow(g, e[0], e[1], 6, C.eyeGlow));
  }
}
const min2 = (a, b) => (a < b ? a : b);
const bird = (look, more = {}) => { const own = { ...HEN, ...look }; return { pose: (rig, info) => { C = own; pose(rig, info); }, rim: 'rgba(255,240,200,.6)', ...more }; };
export const hen = bird({});
export const fightingCock = bird({ body: '#4a1410', wing: '#2a0f12', wingEdge: '#e0862a', tail: '#123a34', breast: '#1c1216', head: '#e89a2a', comb: '#f02a2a', eyeGlow: 'rgba(255,120,40,.7)', tailUp: 26, neck: 17, size: 1.16 }, { scale: 0.96, rim: 'rgba(255,190,110,.8)' });
export const eagle = bird({ fly: true, body: '#6a4426', wing: '#4a2e1a', wingEdge: '#a87a48', tail: '#d8cbb0', breast: '#8f6238', head: '#efe6d4', comb: null, crest: '#efe6d4', span: 1.1, tailUp: 1, neck: 5, size: 1 }, { scale: 0.95 });
export const eagleKing = bird({ fly: true, body: '#1e1a22', wing: '#14121a', wingEdge: '#c8963a', tail: '#3a3040', breast: '#3a3040', head: '#d8a848', comb: null, crest: '#f0c860', eyeGlow: 'rgba(255,190,60,.85)', eyeRing: '#ff9a2a', span: 1.3, tailUp: 1, neck: 6, size: 1.12 }, { scale: 0.9, rim: 'rgba(255,215,140,.85)' });
