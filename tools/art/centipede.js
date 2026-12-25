import { capsule, ellipse, glow, joint, lerp, limb, poly, smooth, stroke, vol, sin, cos, PI, max } from './paint.js';

/** 독충: 마디마다 다리가 달린 큰 지네 */
const C = { shell: '#6b2a22', shell2: '#8d3a26', edge: '#d8a03a', leg: '#c47a2a', head: '#a5341f', belly: '#c9b45a', venom: '#9be84a' };
const N = 11;

function poseOf({ name, i, t, phase }) {
  const base = { wave: 5, shift: 0, rise: 7, jaw: 0.3, step: 0, flat: 0, phase: 0, forward: 0 };
  if (name === 'idle') return { ...base, phase: sin(phase) * 0.4, rise: 8 + sin(phase) * 1.4, jaw: 0.3 + max(0, sin(phase)) * 0.3 };
  if (name === 'walk') return { ...base, phase, step: phase, wave: 7, rise: 6 };
  if (name === 'attack') {
    // 0~2 상체를 세우고, 3~5 내리꽂아 문다
    if (i < 3) { const k = [0.5, 0.85, 1][i]; return { ...base, rise: 8 + 34 * k, jaw: 0.3 + k, forward: -9 * k, phase: 0.4 }; }
    const k = [1, 0.7, 0.3][i - 3];
    return { ...base, rise: 7 + (1 - k) * 4, jaw: [0, 0.2, 0.3][i - 3], forward: 15 * k, spit: i === 3 };
  }
  if (name === 'hit') return { ...base, rise: 20 - i * 5, forward: -8, wave: 9, phase: 1.4, jaw: 1 };
  return { ...base, roll: t * t * PI * 0.92, rise: 7 * (1 - t), wave: 5 + 7 * t, phase: 1 + t, jaw: 0.8, curl: t };
}

function pose(rig, info) {
  const p = poseOf(info);
  rig.roll = p.roll ?? 0; rig.pivot = 6; rig.off = [0, 0, (p.roll ?? 0) * 1.6];
  // 머리(0)에서 꼬리(N-1)까지의 마디 중심
  const seg = Array.from({ length: N }, (_, k) => {
    const lift = max(0, 1 - k / 4.4);
    const f = 27 - k * 6.4 * (1 - (p.curl ?? 0) * 0.25) + p.forward * lift, r = sin(p.phase + k * 0.75) * p.wave * (0.35 + k * 0.08);
    return [f - (p.rise > 20 ? lift * 6 : 0), r, 8 + p.rise * lift ** 1.5 * (k ? 1 : 1.06)];
  });
  const w = (k) => (k === 0 ? 8.5 : k === N - 1 ? 6 : 9.6 - Math.abs(k - 4) * 0.35);
  for (let k = 1; k < N; k++) {
    const [f, r, u] = seg[k];
    for (const s of [-1, 1]) {
      const a = p.step + k * 0.9 + (s > 0 ? PI : 0), raised = u > 14;
      const top = [f, r + s * 6, u - 1], end = [f - 2 + cos(a) * (p.step ? 5 : 1.5), r + s * (raised ? 15 : 19), raised ? u - 10 : max(0, -sin(a)) * (p.step ? 5 : 0)];
      const [knee, tip] = joint(top, end, 9, 12, [0, s * 0.6, 1]);
      limb(rig, top, knee, 2.5, 2, C.leg, { bias: -2 }); limb(rig, knee, tip, 1.9, 0.7, C.leg, { bias: -2 });
    }
  }
  for (let k = N - 1; k >= 1; k--) {
    const A = rig.P(seg[k]), next = rig.P(seg[k - 1]), L = rig.P([seg[k][0], seg[k][1] - w(k), seg[k][2]]), R = rig.P([seg[k][0], seg[k][1] + w(k), seg[k][2]]);
    const top = rig.P([seg[k][0], seg[k][1], seg[k][2] + 6.5]);
    rig.add(A[2] + 4 + (N - k) * 0.02, (g) => {
      const rx = max(6.8, Math.hypot(R[0] - L[0], R[1] - L[1]) / 2), rot = Math.atan2(R[1] - L[1], R[0] - L[0]);
      vol(g, ellipse(A[0], A[1] - 1, rx, 6.6, rot), k % 2 ? C.shell : C.shell2, 5, {
        light: 'rgba(255,210,170,.6)',
        detail: (h) => { stroke(h, ellipse(lerp(A[0], next[0], -0.12), A[1] - 0.5, rx * 0.94, 6, rot), C.edge, 1.5); stroke(h, poly([[top[0] - 2, top[1] + 1], [top[0] + 2, top[1] + 1]], false), 'rgba(255,220,180,.5)', 1.6); },
      });
    });
  }
  // 꼬리의 긴 갈고리
  for (const s of [-1, 1]) { const q = seg[N - 1]; limb(rig, [q[0] - 3, q[1] + s * 3, q[2]], [q[0] - 15, q[1] + s * 8, q[2] - 4], 2.2, 0.7, C.leg); }
  const hd = seg[0], pt = (f, r, u) => rig.P([hd[0] + f, hd[1] + r, hd[2] + u]), H = pt(0, 0, 0);
  rig.add(H[2] + 6, (g) => vol(g, ellipse(H[0], H[1] - 1, 9.6, 8.2), C.head, 5, { light: 'rgba(255,220,180,.6)', detail: (h) => stroke(h, ellipse(H[0], H[1] + 2, 8, 6), C.edge, 1.1) }));
  for (const s of [-1, 1]) {
    // 더듬이와 독니
    const a = [pt(4, s * 4, 5), pt(15, s * 9, 13), pt(26, s * 13, 7 + sin(p.phase + s) * 3)];
    rig.add(a[1][2] + 5, (g) => { stroke(g, smooth(a, false), '#2a100c', 2.6); stroke(g, smooth(a, false), C.leg, 1.5); });
    const j = [pt(6, s * 5, -3), pt(14, s * (6 + p.jaw * 6), -5), pt(19, s * (1 + p.jaw * 4), -7)];
    rig.add(H[2] + (rig.facing([1, 0, 0]) > -0.2 ? 9 : -4), (g) => { stroke(g, smooth(j, false), '#1c0a08', 5); stroke(g, smooth(j, false), C.belly, 3.4); stroke(g, poly([j[1], j[2]], false), '#2a1a10', 1.8); });
    if (rig.facing([0.8, s * 0.6, 0]) > 0) { const e = pt(6, s * 5.4, 2.4); rig.add(H[2] + 10, (g) => { g.fillStyle = '#12080a'; g.fill(ellipse(e[0], e[1], 2, 1.8)); g.fillStyle = C.venom; g.fill(ellipse(e[0], e[1], 1.1, 1)); }); rig.lights.push((g) => glow(g, e[0], e[1], 5, 'rgba(150,240,70,.5)')); }
    rig.lights.push((g) => glow(g, j[2][0], j[2][1], p.spit ? 12 : 4, `rgba(150,240,70,${p.spit ? 0.7 : 0.35})`));
  }
}
export const centipede = { pose, rim: 'rgba(200,245,140,.6)' };
