import { capsule, column, ellipse, fur, glow, joint, lerp, limb, mix3, poly, smooth, stroke, surfLine, vol, sin, cos, PI, abs } from './paint.js';

const C = { robe: '#cfd9e4', robe2: '#aebccd', hair: '#0f0e15', skin: '#c3cfd8', blood: '#8c1d2b' };
const add = (a, b) => a.map((v, i) => v + b[i]);

function poseOf({ name, i, t, phase }) {
  const b = { h: 0, lean: 3, L: [15, -14, 62], R: [17, 13, 66], sway: 0, trail: 3, fire: 0, head: [0, 0, 0], fade: 0 };
  if (name === 'idle') return { ...b, h: sin(phase) * 3, sway: phase, L: add(b.L, [0, 0, sin(phase + 1) * 3]), R: add(b.R, [0, 0, sin(phase + 2) * 3]) };
  if (name === 'walk') return { ...b, h: 2 + sin(phase) * 3.5, lean: 13, trail: 21 + sin(phase) * 3, sway: phase, L: [27, -10, 76 + sin(phase) * 3], R: [30, 10, 80 + sin(phase + 1) * 3] };
  if (name === 'attack') {
    if (i < 3) { const k = [0.5, 0.85, 1][i]; return { ...b, h: 3 + k * 4, lean: -5 * k, sway: i, trail: 2, L: mix3(b.L, [13, -14, 104], k), R: mix3(b.R, [13, 14, 104], k), fire: k, head: [-1, 0, 1], scream: k }; }
    const k = [1, 0.7, 0.3][i - 3];
    return { ...b, h: 3, lean: 13 * k, sway: i, trail: 12 * k, L: mix3(b.L, [38, -7, 74], k), R: mix3(b.R, [40, 7, 76], k), burst: i === 3 ? 1 : 0, scream: k };
  }
  if (name === 'hit') return { ...b, h: 2, lean: -13 + i * 4, trail: -9, sway: 2 + i, L: [7, -29, 82], R: [7, 29, 86], head: [-5, 4, -1], scream: 1 };
  return { ...b, h: t * 16, lean: -9 * t, trail: -6, sway: i, L: mix3([7, -28, 86], [4, -20, 112], t), R: mix3([7, 28, 86], [4, 20, 112], t), head: [-4, 0, 0], scream: 1, fade: t };
}

function pose(rig, info) {
  const p = poseOf(info);
  rig.fade = p.fade;
  const h = p.h, L = p.lean;
  const nk = [L, 0, 92 + h];
  const wave = (k) => sin(p.sway + k);
  // 찢긴 소복
  column(rig, [
    { c: nk, wr: 5, wf: 5 }, { c: [L * 0.9, 0, 86 + h], wr: 14, wf: 7.5 }, { c: [L * 0.5, 0, 66 + h], wr: 10.5, wf: 8 },
    { c: [-p.trail * 0.3, wave(1), 40 + h], wr: 14.5, wf: 11 }, { c: [-p.trail, wave(0) * 4, 12 + h], wr: 14 + wave(2), wf: 11 },
  ], C.robe, 7, {
    shade: 'rgba(30,48,88,.72)', light: 'rgba(255,255,255,.6)', line: 'rgba(24,34,60,.6)',
    detail: (g, surf) => {
      for (let a = -PI; a < PI; a += PI / 8) {
        const w = wave(a * 3) * 0.12;
        const l = [surf(2, a), surf(3, a + w), surf(4, a + w * 2.4)];
        surfLine(g, l, 'rgba(50,70,115,.5)', 2.2);
        surfLine(g, l.map((q) => Object.assign([q[0] - 1.6, q[1]], { vis: q.vis })), 'rgba(255,255,255,.4)', 1);
      }
      surfLine(g, [surf(0, 0.8), surf(1, 0.35), surf(2, -0.5)], '#8493ab', 2.4);
      surfLine(g, [surf(0, -0.8), surf(1, -0.25), surf(2, 0.05)], '#8493ab', 2.2);
      const s = surf(2, 0.1); if (s.vis) { g.fillStyle = 'rgba(120,16,34,.75)'; for (const [x, y, r] of [[0, -9, 4], [2, -4, 3], [-1, 2, 2.4], [1, 8, 1.6], [0, 14, 1.1]]) g.fill(ellipse(s[0] + x, s[1] + y, r, r * 1.3)); }
      const ring = []; for (let a = -PI; a < PI; a += 0.3) ring.push(surf(2, a));
      surfLine(g, ring, '#76859f', 2);
    },
  });
  // 너풀거리는 소매와 앙상한 손
  for (const [side, hand] of [[-1, p.L], [1, p.R]]) {
    const sh = [L * 0.95, side * 12, 87 + h];
    const [el, hd] = joint(sh, add(hand, [0, 0, h]), 19, 20, [-0.3, side * 0.7, -0.7]);
    limb(rig, sh, el, 5.6, 6.4, C.robe, { bias: 2, shade: 'rgba(30,48,88,.7)' });
    const E = rig.P(el), H = rig.P(hd), D = rig.P(add(mix3(el, hd, 0.75), [-p.trail * 0.4, 0, -21 - wave(side) * 3])), D0 = rig.P(add(el, [-p.trail * 0.2, 0, -12]));
    rig.add((E[2] + H[2]) / 2 + 3, (g) => {
      vol(g, smooth([[E[0], E[1] - 5], [H[0], H[1] - 4], [H[0], H[1] + 3], [D[0] + 2, D[1]], [D[0] - 2, D[1] - 5], [D0[0], D0[1]], [E[0] - 1, E[1] + 5]]), C.robe2, 5, { shade: 'rgba(24,38,76,.75)', light: 'rgba(255,255,255,.5)', line: 'rgba(24,34,60,.6)' });
      stroke(g, poly([[H[0], H[1] + 1], [D[0], D[1] - 3]], false), 'rgba(50,70,115,.55)', 1.2);
    });
    const F = rig.P(add(hd, [7, 0, -1]));
    rig.add(H[2] + 6, (g) => {
      vol(g, ellipse(H[0], H[1], 3, 2.6), C.skin, 2);
      const a = Math.atan2(F[1] - H[1], F[0] - H[0]);
      for (const k of [-0.7, -0.25, 0.2, 0.65]) { const e = [H[0] + cos(a + k) * 8, H[1] + sin(a + k) * 8]; stroke(g, poly([H, e], false), '#26324a', 1.9); stroke(g, poly([H, e], false), C.skin, 1.1); }
    });
    if (p.fire) rig.lights.push((g) => { glow(g, H[0], H[1] - 4, 15 * p.fire, 'rgba(70,170,255,.75)'); glow(g, H[0], H[1] - 4, 6 * p.fire, 'rgba(235,252,255,1)'); });
    if (p.burst) rig.lights.push((g) => { glow(g, F[0], F[1], 19, 'rgba(90,190,255,.8)'); glow(g, F[0], F[1], 8, 'rgba(240,253,255,1)'); });
  }
  // 머리와 산발한 긴 머리카락
  const hd = add([L * 1.2 + 2, 0, 103 + h], p.head);
  const pt = (f, r, u) => rig.P([hd[0] + f, hd[1] + r, hd[2] + u]);
  const H = pt(0, 0, 0), front = rig.facing([1, 0, 0]);
  const tr = p.trail;
  const hair = (list, d) => rig.add(d, (g) => {
    for (const [r, f, len, w] of list) {
      const a = pt(f, r, 5), b = pt(f - 3 - tr * 0.2, r * 1.5 + wave(r), -len * 0.5), c = pt(f - 5 - tr * 0.8, r * 1.55 + wave(r + 1) * 3, -len);
      vol(g, capsule(a, b, w, w * 0.9), C.hair, 2.5, { light: 'rgba(130,155,205,.4)', line: 'rgba(0,0,0,0)' });
      vol(g, capsule(b, c, w * 0.9, 0.5), C.hair, 2.5, { light: 'rgba(130,155,205,.35)', line: 'rgba(0,0,0,0)' });
    }
  });
  hair([[-6, -4, 46, 4], [-3, -6, 56, 4.4], [0, -7, 60, 4.6], [3, -6, 55, 4.4], [6, -4, 48, 4]], H[2] + (front > 0.1 ? -60 : 10));
  rig.add(H[2] + 7, (g) => {
    vol(g, ellipse(H[0], H[1], 7.4, 9.2), front > -0.2 ? C.skin : C.hair, 4, {
      shade: 'rgba(16,26,60,.7)',
      detail: (k) => {
        if (front <= -0.2) return;
        for (const s of [-1, 1]) {
          if (rig.facing([1, s * 0.5, 0]) < 0.1) continue;
          const e = pt(6.6, s * 3.2, -0.2);
          k.fillStyle = '#0a0a12'; k.fill(ellipse(e[0], e[1], 2.5, 2.9));
          k.fillStyle = '#ff4453'; k.fill(ellipse(e[0], e[1] + 0.2, 0.95, 0.95));
          stroke(k, poly([[e[0], e[1] + 2], [e[0] - 0.3, e[1] + 7]], false), 'rgba(140,20,36,.8)', 0.9);
        }
        const m = pt(7.2, 0, -5.6); k.fillStyle = '#1a0a12'; k.fill(ellipse(m[0], m[1], 1.9, 0.6 + (p.scream ?? 0) * 2.6));
      },
    });
    const cap = pt(-2.5, 0, 4.4);
    vol(g, ellipse(cap[0], cap[1], 8.4, 6.6), C.hair, 3, { light: 'rgba(130,155,205,.5)' });
  });
  if (front > -0.3) hair([[-6.6, 1, 36, 3], [-5.6, 3.6, 22, 1.6], [6.6, 1, 38, 3], [5.8, 3.6, 19, 1.6]], H[2] + 11);
  if (front > 0) for (const s of [-1, 1]) if (rig.facing([1, s * 0.5, 0]) >= 0.1) { const e = pt(6.6, s * 3.2, 0); rig.lights.push((g) => glow(g, e[0], e[1], 5, 'rgba(255,60,80,.55)')); }
}
/** 발치로 갈수록 투명해지고 푸른 기운을 두른다 */
function after(g, info, rig) {
  g.save();
  g.globalCompositeOperation = 'destination-out';
  const q = g.createLinearGradient(0, -44, 0, -4);
  q.addColorStop(0, 'rgba(0,0,0,0)'); q.addColorStop(1, 'rgba(0,0,0,1)');
  g.fillStyle = q; g.fillRect(-80, -44, 160, 100);
  g.fillStyle = `rgba(0,0,0,${0.08 + rig.fade * 0.75})`; g.fillRect(-90, -140, 180, 200);
  g.globalCompositeOperation = 'destination-over';
  glow(g, -2, -58, 54, `rgba(70,140,255,${0.3 * (1 - rig.fade)})`);
  for (let i = 0; i < 4; i++) { const a = i * 1.57 + rig.dir + info.i * 0.8; glow(g, cos(a) * 22, -20 + sin(a) * 9 - ((info.i * 5 + i * 13) % 26), 7, `rgba(130,210,255,${0.6 * (1 - rig.fade * 0.6)})`); }
  g.restore();
}
export const wraith = { pose, after, rim: 'rgba(150,220,255,.9)' };
