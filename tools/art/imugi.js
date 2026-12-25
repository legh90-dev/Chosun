import { capsule, ellipse, fur, glow, poly, smooth, stroke, vol, sin, cos, PI, max, abs } from './paint.js';

/** 용이 되지 못한 큰 뱀, 이무기. 똬리를 틀고 상체를 세운다 */
const C = { back: '#1d4a44', side: '#2f7264', belly: '#c8d49a', edge: '#0e2826', fin: '#7a2a3a', eye: '#ffe04a', horn: '#d8c8a0', beard: '#e8ecd8' };
const N = 26;

function poseOf({ name, i, t, phase }) {
  const b = { rise: 58, lean: 8, jaw: 0.2, wave: 0, sink: 0, slide: 0 };
  if (name === 'idle') return { ...b, rise: 58 + sin(phase) * 2.5, wave: sin(phase) * 0.35, jaw: 0.2 + max(0, sin(phase)) * 0.25 };
  if (name === 'walk') return { ...b, rise: 50 + sin(phase * 2) * 2, lean: 16, wave: phase, slide: 1 };
  if (name === 'attack') {
    if (i < 3) { const k = [0.5, 0.85, 1][i]; return { ...b, rise: 58 + 14 * k, lean: 8 - 16 * k, jaw: k, wave: 0.3 * k }; }
    const k = [1, 0.75, 0.3][i - 3];
    return { ...b, rise: 58 - 32 * k, lean: 8 + 26 * k, jaw: [1, 0.3, 0.2][i - 3], spit: i === 3 };
  }
  if (name === 'hit') return { ...b, rise: 50 - i * 4, lean: -8, jaw: 1, wave: 0.8 };
  return { ...b, rise: 58 * (1 - t * t * 0.92), lean: 8 + 22 * t, jaw: 0.7, wave: t };
}

function pose(rig, info) {
  const p = poseOf(info);
  // 0은 꼬리, N-1은 머리. 앞쪽 3분의 1은 솟구치고 나머지는 땅에 똬리를 튼다
  const seg = Array.from({ length: N }, (_, k) => {
    const t = k / (N - 1);
    if (t < 0.62) {
      const a = PI * 0.9 + (t / 0.62) * PI * 2.35 + (p.slide ? sin(p.wave + t * 9) * 0.14 : p.wave * 0.12), R = 31 - (t / 0.62) * 17;
      return [cos(a) * R - 5, sin(a) * R * 1.05, 6 + (t / 0.62) * 5 + (t > 0.45 ? 3 : 0)];
    }
    const u = (t - 0.62) / 0.38;
    return [-9 + u * p.lean + sin(u * PI) * -5 + u * 11, sin(u * PI * 1.4 + p.wave) * 4 * (1 - u), 14 + p.rise * (1 - (1 - u) ** 1.6)];
  });
  const w = (k) => { const t = k / (N - 1); return t < 0.62 ? 3 + 7.6 * Math.min(1, t / 0.42) : 10.6 - (t - 0.62) * 7; };
  for (let k = 0; k < N - 1; k++) {
    const A = rig.P(seg[k]), B = rig.P(seg[k + 1]), ra = w(k), rb = w(k + 1), up = k > N * 0.62;
    const dx = B[0] - A[0], dy = B[1] - A[1], l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l;
    rig.add((A[2] + B[2]) / 2 + (up ? 6 : 0), (g) => {
      vol(g, capsule(A, B, ra, rb), k % 2 ? C.side : C.back, 5, {
        line: 'rgba(6,16,16,.55)', light: 'rgba(200,255,220,.4)',
        detail: (h) => {
          if (up && rig.facing([1, 0, 0]) > -0.1) { const f = rig.P([seg[k][0] + 8, seg[k][1], seg[k][2]]); h.fillStyle = C.belly; h.fill(ellipse(f[0], f[1], ra * 0.72, ra * 0.62)); stroke(h, ellipse(f[0], f[1], ra * 0.72, ra * 0.62), 'rgba(40,60,30,.55)', 0.9); }
          for (const o of [-0.5, 0, 0.5]) { const x = A[0] + nx * ra * o, y = A[1] + ny * ra * o; stroke(h, poly([[x - 2, y], [x, y + 2.4], [x + 2, y]], false), 'rgba(150,230,190,.45)', 1); }
        },
      });
      // 등지느러미
      if (k % 2 === 0 && k > 3) { const q = rig.P([seg[k][0] - (up ? ra + 7 : 0), seg[k][1], seg[k][2] + (up ? 3 : ra + 7)]); vol(g, poly([[A[0] - dx * 0.4, A[1] - dy * 0.4 - (up ? 0 : ra * 0.7)], q, [B[0], B[1] - (up ? 0 : rb * 0.7)]]), C.fin, 2); }
    });
  }
  const hd = seg[N - 1], front = rig.facing([1, 0, 0]);
  const pt = (f, r, u) => rig.P([hd[0] + f, hd[1] + r, hd[2] + u]), H = pt(4, 0, 3);
  for (const s of [-1, 1]) {
    const horn = [pt(-1, s * 5, 8), pt(-9, s * 9, 15), pt(-13, s * 8, 25)];
    rig.add(H[2] + 11, (g) => { stroke(g, smooth(horn, false), '#1a120c', 5.4); stroke(g, smooth(horn, false), C.horn, 3.8); });
    const wh = [pt(17, s * 5, 0), pt(20, s * 14, 3 + sin(p.wave * 2) * 3), pt(12, s * 23, -5), pt(4, s * 27, 3)];
    rig.add(H[2] + 16, (g) => stroke(g, smooth(wh, false), C.beard, 1.5));
  }
  rig.add(H[2] + 9, (g) => vol(g, ellipse(H[0], H[1], 11, 9.6), C.back, 5, { light: 'rgba(200,255,220,.5)', detail: (h) => fur(h, 3, [H[0] - 12, H[1] - 11, 24, 22], front > 0 ? -1.5 : 1.5, 3, ['rgba(160,240,200,.5)', 'rgba(4,20,18,.5)'], 50) }));
  const S0 = pt(8, 0, 2), S1 = pt(23, 0, 0), J0 = pt(7, 0, -4), J1 = pt(20, 0, -5 - p.jaw * 10);
  rig.add(H[2] + (front > -0.3 ? 13 : 1), (g) => {
    vol(g, capsule(J0, J1, 5, 3), C.belly, 3);
    if (p.jaw > 0.25) { g.fillStyle = '#6a1020'; g.fill(poly([S0, S1, J1, J0])); for (const k of [0.6, 0.95]) { const x = S0[0] + (S1[0] - S0[0]) * k, y = S0[1] + (S1[1] - S0[1]) * k + 2; g.fillStyle = '#fbf4e0'; g.fill(poly([[x - 1.6, y], [x + 1.6, y], [x, y + 6]])); } }
    vol(g, capsule(S0, S1, 7.4, 4.6), C.side, 4, { light: 'rgba(200,255,220,.5)' });
    for (const s of [-1, 1]) { const n = pt(26, s * 2, 2); if (front > 0) { g.fillStyle = '#0a1614'; g.fill(ellipse(n[0], n[1], 1, 0.9)); } }
  });
  for (const s of [-1, 1]) if (rig.facing([0.7, s * 0.7, 0]) > 0) {
    const e = pt(9, s * 6.6, 6.4);
    rig.add(H[2] + 15, (g) => { g.fillStyle = '#0a1210'; g.fill(ellipse(e[0], e[1], 3.2, 2.6)); g.fillStyle = C.eye; g.fill(ellipse(e[0], e[1], 2.2, 1.7)); g.fillStyle = '#1a0a04'; g.fill(ellipse(e[0], e[1], 0.7, 1.6)); });
    rig.lights.push((g) => glow(g, e[0], e[1], 8, 'rgba(255,230,80,.75)'));
  }
  if (p.spit) rig.lights.push((g) => { glow(g, S1[0], S1[1], 20, 'rgba(110,255,150,.75)'); });
}
export const imugi = { pose, scale: 0.92, rim: 'rgba(150,255,210,.8)' };
