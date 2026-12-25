import { capsule, column, ellipse, fur, glow, joint, lerp, limb, mix3, poly, smooth, stroke, surfLine, vol, sin, cos, PI, abs } from './paint.js';

const WRAITH = {
  robe: '#cfd9e4', robe2: '#aebccd', hair: '#0f0e15', skin: '#c3cfd8', shade: 'rgba(30,48,88,.72)', fold: 'rgba(50,70,115,.5)', light: 'rgba(255,255,255,.6)', band: '#76859f', collar: '#8493ab', eye: '#ff4453',
  /** 손끝의 불, 몸을 두른 기운, 떠다니는 불티의 색 */
  fire: '70,170,255', fire2: '90,190,255', haze: '70,140,255', wisp: '130,210,255', blood: true,
};
let C = WRAITH;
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
    shade: C.shade, light: C.light, line: 'rgba(24,34,60,.6)',
    detail: (g, surf) => {
      for (let a = -PI; a < PI; a += PI / 8) {
        const w = wave(a * 3) * 0.12;
        const l = [surf(2, a), surf(3, a + w), surf(4, a + w * 2.4)];
        surfLine(g, l, C.fold, 2.2);
        surfLine(g, l.map((q) => Object.assign([q[0] - 1.6, q[1]], { vis: q.vis })), 'rgba(255,255,255,.4)', 1);
      }
      surfLine(g, [surf(0, 0.8), surf(1, 0.35), surf(2, -0.5)], C.collar, 2.4);
      surfLine(g, [surf(0, -0.8), surf(1, -0.25), surf(2, 0.05)], C.collar, 2.2);
      if (C.trim) { const hem = []; for (let a = -PI; a <= PI; a += 0.2) hem.push(surf(4, a)); for (const o of [-22, -16]) surfLine(g, hem.map((q) => Object.assign([q[0], q[1] + o], { vis: q.vis })), C.trim, 1.6); }
      const s = surf(2, 0.1); if (C.blood && s.vis) { g.fillStyle = 'rgba(120,16,34,.75)'; for (const [x, y, r] of [[0, -9, 4], [2, -4, 3], [-1, 2, 2.4], [1, 8, 1.6], [0, 14, 1.1]]) g.fill(ellipse(s[0] + x, s[1] + y, r, r * 1.3)); }
      const ring = []; for (let a = -PI; a < PI; a += 0.3) ring.push(surf(2, a));
      surfLine(g, ring, C.band, C.trim ? 4 : 2);
    },
  });
  // 너풀거리는 소매와 앙상한 손
  for (const [side, hand] of [[-1, p.L], [1, p.R]]) {
    const sh = [L * 0.95, side * 12, 87 + h];
    const [el, hd] = joint(sh, add(hand, [0, 0, h]), 19, 20, [-0.3, side * 0.7, -0.7]);
    limb(rig, sh, el, 5.6, 6.4, C.robe, { bias: 2, shade: C.shade });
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
    if (p.fire) rig.lights.push((g) => { glow(g, H[0], H[1] - 4, 15 * p.fire, `rgba(${C.fire},.75)`); glow(g, H[0], H[1] - 4, 6 * p.fire, 'rgba(235,252,255,1)'); });
    if (p.burst) rig.lights.push((g) => { glow(g, F[0], F[1], 19, `rgba(${C.fire2},.8)`); glow(g, F[0], F[1], 8, 'rgba(240,253,255,1)'); });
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
  if (!C.short) hair([[-6, -4, 46, 4], [-3, -6, 56, 4.4], [0, -7, 60, 4.6], [3, -6, 55, 4.4], [6, -4, 48, 4]], H[2] + (front > 0.1 ? -60 : 10));
  rig.add(H[2] + 7, (g) => {
    vol(g, ellipse(H[0], H[1], C.blank ? 9 : 7.4, C.blank ? 11.4 : 9.2), front > -0.2 ? C.skin : C.hair, 4, {
      shade: 'rgba(16,26,60,.7)',
      detail: (k) => {
        if (front <= -0.2) return;
        // 달걀귀신은 눈도 코도 입도 없다
        if (C.blank) return;
        for (const s of [-1, 1]) {
          if (rig.facing([1, s * 0.5, 0]) < 0.1) continue;
          const e = pt(6.6, s * 3.2, -0.2);
          k.fillStyle = '#0a0a12'; k.fill(ellipse(e[0], e[1], 2.5, 2.9));
          k.fillStyle = C.eye; k.fill(ellipse(e[0], e[1] + 0.2, 0.95, 0.95));
          stroke(k, poly([[e[0], e[1] + 2], [e[0] - 0.3, e[1] + 7]], false), 'rgba(140,20,36,.8)', 0.9);
        }
        const m = pt(7.2, 0, -5.6); k.fillStyle = '#1a0a12'; k.fill(ellipse(m[0], m[1], 1.9, 0.6 + (p.scream ?? 0) * 2.6));
      },
    });
    const cap = pt(-2.5, 0, 4.4);
    if (!C.blank) vol(g, ellipse(cap[0], cap[1], 8.4, 6.6), C.hair, 3, { light: 'rgba(130,155,205,.5)' });
  });
  if (C.stripe) for (const [r, u] of [[-9, 80], [8, 74], [-6, 62], [7, 56], [-8, 46], [9, 40]]) rig.add(rig.P([L * 0.6 + 8, r, u + h])[2] + 9, (g) => { if (front < 0) return; const a = rig.P([L * 0.6 + 7, r - 4, u + h + 2]), b = rig.P([L * 0.6 + 9, r, u + h - 1]), c = rig.P([L * 0.6 + 7, r + 4, u + h + 1]); stroke(g, smooth([a, b, c], false), C.stripe, 2.2); });
  if (C.pin) rig.add(H[2] + 12, (g) => { const a = pt(-5, -12, 6), b = pt(-5, 12, 8); stroke(g, poly([a, b], false), '#3a220c', 3); stroke(g, poly([a, b], false), C.pin, 1.8); vol(g, ellipse(b[0], b[1], 2.4, 2.4), '#d03040', 1); });
  if (C.hat) rig.add(H[2] + 13, (g) => {
    const b = pt(-1, 0, 7), t = pt(-1, 0, 19);
    if (C.hat === 'gat') {
      // 검은 갓
      vol(g, ellipse(b[0], b[1], 18, 7.4), '#14131a', 3, { light: 'rgba(170,180,220,.4)' }); vol(g, capsule(b, t, 7.4, 6.4), '#1a1922', 4, { light: 'rgba(170,180,220,.45)' });
      return;
    }
    // 금관: 나뭇가지처럼 솟은 세움 장식
    stroke(g, ellipse(b[0], b[1] + 1, 9.4, 4), '#3a220c', 5); stroke(g, ellipse(b[0], b[1] + 1, 9.4, 4), '#e8b84a', 3.6);
    for (const r of [-8, 0, 8]) { const a = pt(3, r, 8), c = pt(3, r * 1.2, 24 - abs(r) * 0.4); stroke(g, poly([a, c], false), '#3a220c', 3.8); stroke(g, poly([a, c], false), '#f2c95c', 2.4); for (const u of [0.45, 0.8]) { const m = mix3(a, c, u); stroke(g, smooth([[m[0] - 4, m[1] - 4], [m[0], m[1]], [m[0] + 4, m[1] - 4]], false), '#f2c95c', 1.7); } vol(g, ellipse(c[0], c[1], 1.8, 2.2), '#4fd0a0', 1); }
  });
  if (front > -0.3 && !C.short) hair([[-6.6, 1, 36, 3], [-5.6, 3.6, 22, 1.6], [6.6, 1, 38, 3], [5.8, 3.6, 19, 1.6]], H[2] + 11);
  if (front > 0 && !C.blank) for (const s of [-1, 1]) if (rig.facing([1, s * 0.5, 0]) >= 0.1) { const e = pt(6.6, s * 3.2, 0); rig.lights.push((g) => glow(g, e[0], e[1], C.eyeSize ?? 5, C.eyeGlow ?? 'rgba(255,60,80,.55)')); }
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
  glow(g, -2, -58, 54, `rgba(${C.haze},${0.3 * (1 - rig.fade)})`);
  for (let i = 0; i < 4; i++) { const a = i * 1.57 + rig.dir + info.i * 0.8; glow(g, cos(a) * 22, -20 + sin(a) * 9 - ((info.i * 5 + i * 13) % 26), 7, `rgba(${C.wisp},${0.6 * (1 - rig.fade * 0.6)})`); }
  g.restore();
}
const ghost = (look, more = {}) => {
  const own = { ...WRAITH, ...look };
  return { pose: (rig, info) => { C = own; pose(rig, info); }, after, rim: 'rgba(150,220,255,.9)', ...more };
};
export const wraith = ghost({});
const DARK = { shade: 'rgba(4,2,12,.78)', light: 'rgba(190,180,230,.3)', fold: 'rgba(6,4,16,.6)', blood: false };
export const eggGhost = ghost({ robe: '#d8d0c0', robe2: '#b8ae9c', shade: 'rgba(50,40,50,.7)', fold: 'rgba(90,76,80,.5)', band: '#8a3a44', collar: '#8a3a44', skin: '#f2e8da', hair: '#e4d8c6', blank: true, short: true, fire: '255,240,210', fire2: '255,240,210', haze: '200,190,170', wisp: '240,230,210', blood: false }, { rim: 'rgba(255,245,225,.9)' });
export const maidenGhost = ghost({ robe: '#f0f0f4', robe2: '#a82a3a', band: '#a82a3a', collar: '#a82a3a', trim: '#c84a5a', skin: '#e0e6ea', pin: '#d8b84a', fire: '255,110,150', fire2: '255,130,170', haze: '220,90,140', wisp: '255,170,200' }, { rim: 'rgba(255,200,225,.95)' });
export const shade = ghost({ ...DARK, robe: '#4a5260', robe2: '#363e4c', band: '#2a303c', collar: '#7a8494', skin: '#8a94a0', hair: '#20242c', eye: '#9ae8ff', eyeGlow: 'rgba(120,230,255,.7)', fire: '110,200,220', fire2: '120,220,240', haze: '90,150,170', wisp: '160,220,230' }, { rim: 'rgba(170,220,240,.85)' });
export const tigerSlave = ghost({ robe: '#b87a34', robe2: '#8a5a26', shade: 'rgba(40,16,6,.75)', light: 'rgba(255,220,160,.45)', fold: 'rgba(60,28,8,.55)', band: '#3a1c10', collar: '#3a1c10', stripe: 'rgba(30,14,8,.85)', skin: '#a8b0a0', eye: '#ffd23a', eyeGlow: 'rgba(255,200,50,.7)', fire: '255,190,80', fire2: '255,200,90', haze: '220,150,50', wisp: '255,210,120' }, { rim: 'rgba(255,215,140,.85)' });
export const geuseundae = ghost({ ...DARK, robe: '#16141e', robe2: '#0e0c16', band: '#2a2438', collar: '#2a2438', skin: '#15131c', hair: '#08070c', eye: '#ff3a3a', eyeSize: 9, eyeGlow: 'rgba(255,50,40,.95)', light: 'rgba(130,110,190,.35)', fire: '190,60,255', fire2: '200,80,255', haze: '80,30,130', wisp: '150,90,220' }, { scale: 1.06, rim: 'rgba(150,110,230,.75)' });
export const darkling = ghost({ ...DARK, robe: '#2c1a40', robe2: '#1f1230', band: '#6a3aa0', collar: '#6a3aa0', skin: '#5a4a7a', hair: '#140a20', eye: '#e8b0ff', eyeSize: 8, eyeGlow: 'rgba(220,130,255,.9)', trim: '#6a3aa0', fire: '200,110,255', fire2: '210,130,255', haze: '120,50,190', wisp: '200,140,255' }, { rim: 'rgba(200,150,255,.9)' });
export const reaper = ghost({ ...DARK, robe: '#17161c', robe2: '#101015', band: '#8a1c24', collar: '#e8e4dc', trim: '#3a3844', skin: '#dcdcd8', hair: '#0a0a0e', eye: '#2a2a34', eyeGlow: 'rgba(160,190,255,.5)', fire: '120,170,255', fire2: '140,190,255', haze: '70,90,150', wisp: '170,200,255', hat: 'gat', short: true }, { rim: 'rgba(190,205,255,.85)' });
export const specter = ghost({ robe: '#7a3a30', robe2: '#5a2622', shade: 'rgba(30,6,8,.75)', light: 'rgba(255,190,140,.45)', fold: 'rgba(40,8,8,.6)', band: '#2a1412', collar: '#2a1412', hair: '#241010', skin: '#b8a498', eye: '#ffb13a', fire: '255,120,40', fire2: '255,140,60', haze: '255,90,40', wisp: '255,170,80' }, { rim: 'rgba(255,180,110,.9)' });
export const wraithElder = ghost({ robe: '#4a5f96', robe2: '#36477a', shade: 'rgba(10,14,50,.72)', light: 'rgba(200,220,255,.5)', fold: 'rgba(14,20,60,.55)', band: '#e2ddd0', collar: '#e2ddd0', hair: '#dfe4ee', skin: '#d3dde6', eye: '#6ff4ff', fire: '60,230,255', fire2: '90,240,255', haze: '60,200,255', wisp: '140,245,255', trim: '#c8d4f0' }, { scale: 0.96, rim: 'rgba(170,240,255,1)' });
export const wraithLord = ghost({ robe: '#2a1a2e', robe2: '#1f1222', shade: 'rgba(4,0,10,.8)', light: 'rgba(240,170,200,.35)', fold: 'rgba(4,0,8,.65)', band: '#e0ac48', collar: '#a01f34', hair: '#120a14', skin: '#d9ccd2', eye: '#ff3a5a', fire: '255,50,90', fire2: '255,80,120', haze: '230,40,90', wisp: '255,120,150', trim: '#e0ac48', hat: 'crown', blood: false }, { scale: 0.9, rim: 'rgba(255,150,180,.95)' });
