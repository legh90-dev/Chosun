import { joint, sin, cos, PI, abs, max, stroke, smooth, ellipse, glow, lerp, rng } from './paint.js';
import { renderOrganic, hex, mixc, ss, noise, clamp } from './organic.js';

/** 한을 품은 넋. 젖은 소복과 땅까지 늘어진 머리카락, 발치에서 안개로 흩어지는 몸 */
const add = (a, b) => a.map((v, i) => v + b[i]);
const mid = (a, b, t) => a.map((v, i) => v + (b[i] - a[i]) * t);

function motion({ name, i, t, phase }) {
  const b = { h: 9, lean: 5, trail: 4, wave: 0, L: [13, -9, 54], R: [15, 9, 57], head: [0, 0, 0], tilt: 0.28, scream: 0, fire: 0, fade: 0, turn: 0 };
  if (name === 'idle') return { ...b, h: 9 + sin(phase) * 2, wave: phase, L: add(b.L, [0, 0, sin(phase + 1) * 2]), R: add(b.R, [0, 0, sin(phase + 2.2) * 2]), turn: sin(phase) * 0.06 };
  if (name === 'walk') return { ...b, h: 9 + sin(phase) * 2.4, lean: 15, trail: 22 + sin(phase) * 2.5, wave: phase, L: [28, -8, 66 + sin(phase) * 2.5], R: [31, 9, 70 + sin(phase + 1.2) * 2.5], tilt: 0.02 };
  if (name === 'attack') {
    if (i < 3) { const k = [0.5, 0.85, 1][i]; return { ...b, h: 9 + 4 * k, lean: 5 - 9 * k, trail: 4 - 6 * k, wave: i * 0.8, L: mid(b.L, [10, -17, 92], k), R: mid(b.R, [10, 17, 94], k), tilt: 0.28 - 0.4 * k, scream: k * 0.7, fire: k }; }
    const k = [1, 0.75, 0.35][i - 3];
    return { ...b, h: 9, lean: lerp(5, 21, k), trail: lerp(4, 24, k), wave: 2 + i * 0.8, L: mid(b.L, [41, -6, 66], k), R: mid(b.R, [43, 7, 70], k), tilt: 0.28 - 0.36 * k, scream: k, burst: i === 3 };
  }
  if (name === 'hit') return { ...b, lean: -10 + i * 4, trail: -10 + i * 3, wave: 1 + i, L: [6, -22, 70], R: [5, 23, 76], head: [-2, 2, 0], tilt: -0.35, scream: 1 };
  return { ...b, h: 9 + t * 13, lean: 5 - 12 * t, trail: -4 - 8 * t, wave: i * 0.8, L: mid([7, -20, 70], [2, -17, 98], t), R: mid([7, 20, 74], [2, 17, 100], t), tilt: -0.3 - 0.3 * t, scream: 1, fade: t };
}

function wraithBody(K) {
  return (body, info) => {
    const m = motion(info), h = m.h, L = m.lean;
    body.fade = m.fade;
    const W = (k) => sin(m.wave + k);
    const robe = (seed) => (s) => mixc(mixc(K.robe, K.shade, 0.55 * noise(s.ang * 2 + seed, s.u * 2.4 + seed)), K.stain, ss(0.62, 1.15, s.u + noise(s.ang * 3, seed) * 0.3) * 0.6);
    const spineAt = (u) => { const t = (u - 6) / 74; return [L * (0.25 + t * 0.85) - m.trail * max(0, 1 - t) ** 1.7, W(3 - t * 3) * 2.6 * max(0, 1 - t), u + h]; };
    // 윗몸은 여위었고, 치마는 몸에 붙었다가 발치에서 찢겨 흩날린다
    const waves = (n, amp, tw, sd) => (t, a) => amp * (0.25 + t) * (sin(a * n + tw * t + sd + m.wave) * 0.55 + sin(a * (n + 3) - tw * 1.3 * t + sd * 2) * 0.45);
    const hem = (t, a) => -ss(0.35, 1, t) * 7 * ss(0.42, 0.8, noise(a * 2.6 + 9, t * 1.6 + 4));
    const P = [56, 40, 22, 1].map(spineAt), rr = [6.4, 9, 11.6, 13.2];
    for (let i = 0; i < 3; i++) body.tube(P[i], P[i + 1], rr[i], rr[i + 1], robe(i), { group: 'robe', k: 6, wide: 1.14, ref: [1, 0, 0], uv: [i / 3, (i + 1) / 3], disp: (t, a) => waves(8, [0.7, 1.5, 2.3][i], 1.4, 0)((t + i) / 2, a) + (i === 2 ? hem(t, a) : 0) });
    body.tube(spineAt(54), spineAt(70), 6.2, 7.2, robe(5), { group: 'robe', k: 6, wide: 1.2, ref: [1, 0, 0], uv: [-0.3, 0], disp: (t, a) => 0.3 * sin(a * 6 + t * 5) });
    const sh = spineAt(75);
    body.tube(add(sh, [0, -5.8, 0]), add(sh, [0, 5.8, 0]), 4.3, 4.3, robe(6), { group: 'robe', k: 5, uv: [0, 0.2], ref: [1, 0, 0] });
    body.tube(spineAt(56.5), spineAt(59.5), 7.1, 7, K.band, { group: 'band', k: 1, wide: 1.17, ref: [1, 0, 0], flat: true, disp: (t, a) => 0.2 * sin(t * 8 + a * 3) });
    const nf = [1, 0, 0.1], c0 = (f, r, u) => add(spineAt(u), [f, r, 0]);
    body.mark([c0(2.6, -3.4, 79), c0(6.8, -0.4, 73), c0(7.4, 2.6, 66), c0(6.6, 4, 60)], (g, q) => { stroke(g, smooth(q, false), 'rgba(60,76,100,.7)', 2.3); stroke(g, smooth(q, false), '#f3f6f8', 1.5); }, { normal: nf, slack: 4 });
    body.mark([c0(2.6, 3.4, 79), c0(6.8, 1, 73), c0(7.4, -0.6, 69)], (g, q) => { stroke(g, smooth(q, false), 'rgba(60,76,100,.7)', 2.1); stroke(g, smooth(q, false), '#e4eaf0', 1.3); }, { normal: nf, slack: 4 });
    // 풀린 옷고름
    for (const [r, len] of [[-1, 17], [1.4, 22]]) body.hair([c0(7.6, r, 67), add(c0(8.4 - m.trail * 0.1, r * 2, 67), [0, W(r), -len * 0.5]), add(c0(8 - m.trail * 0.35, r * 2.6, 67), [0, W(r + 1) * 2, -len])], 1.7, K.ribbon, { tip: K.ribbon, slack: 3 });

    // 넓은 소매가 손목에서 늘어지고 앙상한 손이 나온다
    for (const [s, hand] of [[-1, m.L], [1, m.R]]) {
      const top = add(sh, [0.4, s * 7.4, -0.6]), [el, hd] = joint(top, add(hand, [0, 0, h * 0.6]), 15.5, 15.5, [-0.35, s * 0.6, -0.7]), wr = mid(el, hd, 0.72);
      const g = `arm${s}`, fall = [-m.trail * 0.22, W(s) * 0.8, 0];
      body.tube(top, el, 4.2, 4.6, robe(s + 3), { group: g, k: 4, uv: [0, 0.3], disp: (t, a) => 0.4 * sin(a * 5 + t * 6) });
      body.tube(el, wr, 4.4, 5, robe(s + 3), { group: g, k: 4, uv: [0.3, 0.5], disp: (t, a) => 0.45 * sin(a * 5 - t * 5) });
      const d0 = add(mid(el, hd, 0.35), add(fall, [0, 0, -7])), d1 = add(wr, add(fall.map((v) => v * 1.8), [-1, 0, -14 - W(s + 1)]));
      body.tube(mid(el, wr, 0.3), d0, 3.8, 3, robe(s + 3), { group: g, k: 6, wide: 0.5, ref: [1, 0, 0], uv: [0.4, 0.8] });
      body.tube(wr, d1, 4.4, 2.6, robe(s + 3), { group: g, k: 6, wide: 0.42, ref: [1, 0, 0], uv: [0.4, 1.1], disp: (t, a) => 0.6 * sin(t * 7 + a * 2) * t });
      body.tube(mid(el, hd, 0.6), hd, 1.7, 1.35, K.skin, { group: `hand${s}`, k: 1.5 }).blob(add(hd, [0.8, 0, 0]), [2, 1.8, 1.1], K.skin, { group: `hand${s}`, k: 1.4 });
      const reach = unitv(add(hd.map((v, i) => v - el[i]), [2, 0, -3 + m.scream * 5]));
      [-1.35, -0.45, 0.45, 1.35].forEach((q, j) => {
        const k1 = add(hd, add(reach.map((v) => v * 4.2), [0, q * 1.3, -abs(q) * 0.4])), k2 = add(k1, add(reach.map((v) => v * 3.2), [0, q * 0.5, -1.7]));
        body.tube(add(hd, [1, q * 0.8, 0]), k1, 0.72, 0.6, K.skin, { group: `hand${s}`, k: 0.8 }).tube(k1, k2, 0.58, 0.28, (x) => mixc(K.skin, hex('#39404e'), ss(0.55, 1, x.t)), { group: `hand${s}`, k: 0.5 });
      });
      if (m.fire) body.light(add(hd, [2, 0, 4]), (g2, x, y) => { glow(g2, x, y, 12 * m.fire, `rgba(${K.fire},.55)`); glow(g2, x, y, 4.5 * m.fire, 'rgba(230,248,255,.9)'); });
      if (m.burst) body.light(add(hd, [6, 0, 0]), (g2, x, y) => { glow(g2, x, y, 16, `rgba(${K.fire},.6)`); glow(g2, x, y, 6, 'rgba(236,252,255,.95)'); });
    }

    // 숙인 얼굴. 머리카락 사이로 핏기 없는 살과 붉게 충혈된 눈이 비친다
    const hd = add(add(spineAt(88), [2.4, 0, 0]), m.head), a = -m.tilt;
    const H = (f, r, u) => [hd[0] + f * cos(a) - u * sin(a), hd[1] + r, hd[2] + f * sin(a) + u * cos(a)], ax = [cos(a), 0, sin(a)];
    const face = (x) => mixc(K.skin, hex('#8496a6'), 0.45 * noise(x.ang * 3, x.u * 5));
    body.tube(spineAt(77), H(-1, 0, -3.5), 2.7, 2.6, K.skin, { group: 'head', k: 2.5 });
    body.blob(H(0, 0, 1), [6, 5.1, 6.2], face, { group: 'head', k: 3, axis: ax }).blob(H(1.8, 0, -3.6 - m.scream * 1.3), [3.7, 3.4, 3.4 + m.scream * 0.8], face, { group: 'head', k: 3, axis: ax });
    body.tube(H(5.4, 0, 0.8), H(6.1, 0, -1.2), 0.6, 0.95, face, { group: 'head', k: 1.4 });
    for (const s of [-1, 1]) body.mark([H(5.3, s * 2.2, 0.6), H(4.7, s * 2.2, -3.4)], (g, [q, d], nz) => {
      const w = 1.75 * max(0.4, nz);
      g.fillStyle = 'rgba(38,34,54,.72)'; g.fill(ellipse(q[0], q[1], w * 1.25, 1.75));
      g.fillStyle = 'rgba(12,8,16,.95)'; g.fill(ellipse(q[0], q[1] + 0.1, w * 0.85, 1.1));
      g.fillStyle = K.eye; g.fill(ellipse(q[0], q[1] + 0.1, 0.62, 0.62));
      stroke(g, smooth([[q[0], q[1] + 1.2], [d[0] - 0.2, d[1]]], false), 'rgba(110,20,34,.6)', 0.5);
      if (!info.quiet) glow(g, q[0], q[1], 3.2, K.eyeGlow);
    }, { normal: [ax[0], s * 0.4, ax[2]], slack: 2.4 });
    body.mark([H(5.3, 0, -3.6 - m.scream * 0.9)], (g, [q], nz) => { g.fillStyle = '#2a0c16'; g.fill(ellipse(q[0], q[1], (1.35 + m.scream * 0.2) * max(0.4, nz), 0.4 + m.scream * 2)); }, { normal: ax, slack: 2.6 });

    // 머리카락: 가르마에서 갈라져 어깨와 등을 덮고, 끝은 바람에 흩어진다
    const inkM = (x) => mixc(K.hair, K.hairLit, noise(x.ang * 11, x.u * 1.2) * 0.75);
    body.blob(H(-1.3, 0, 2.6), [6.4, 5.9, 5.9], inkM, { group: 'hair', k: 3, axis: ax });
    const drop = (f, r, u) => { const p = H(f, r, 0); return [p[0] - m.trail * (0.012 * u + 0.0002 * u * u), p[1] + W(r * 0.4 + u * 0.05) * u * 0.035, p[2] - u]; };
    body.tube(H(-3.4, 0, 1), drop(-6.4, 0, 22), 5.2, 6, inkM, { group: 'hair', k: 4, wide: 1.22, ref: [-1, 0, 0], disp: (t, q) => 0.55 * sin(q * 9 + t * 3) });
    body.tube(drop(-6.4, 0, 22), drop(-8.2, 0, 44), 5.8, 2.6, inkM, { group: 'hair', k: 4, wide: 1.6, ref: [-1, 0, 0], disp: (t, q) => 0.8 * sin(q * 9 + t * 4) - t * 1.4 * noise(q * 5, 2) });
    const r = rng(77);
    for (let i = 0; i < 130; i++) {
      const w = (r() * 2 - 1) * 1.05, back = abs(w) < 0.8, side = w * 7.4, len = back ? 40 + r() * 20 : 24 + r() * 26, f0 = -4.4 + abs(w) * 3 - r() * 2, j = (r() - 0.5) * 4;
      body.hair([H(-1 - abs(w), w * 4.8, 7 - abs(w) * 1.6), H(f0 - 1.5, side * 0.9, 1), drop(f0 - 2.6, side * 1.05 + j * 0.4, len * 0.5), drop(f0 - 3, side * 1.1 + j, len)], 0.75 + r() * 0.5, mixc(K.hair, K.hairLit, r() ** 2), { slack: 3.4 });
    }
    // 얼굴 앞으로 흘러내린 가닥
    for (let i = 0; i < 46; i++) {
      const s = i % 2 ? 1 : -1, w = 2.1 + r() * 3.6, len = 15 + r() * 24;
      body.hair([H(1.2, s * 0.7, 7.3), H(5 - w * 0.5, s * w * 0.95, 4), H(5.4 - w * 0.65, s * (w + 1), -2.4), drop(5 - w * 0.5, s * (w + 0.9 + r()), len * 0.6), drop(3.4 - w * 0.4, s * (w + 0.4 + r() * 2), len)], 0.7 + r() * 0.45, mixc(K.hair, K.hairLit, r() ** 2), { slack: 4 });
    }
  };
}
const unitv = (v) => { const l = Math.hypot(...v) || 1; return v.map((q) => q / l); };

/** 발치는 안개로 풀리고, 몸은 속이 비치며, 푸른 도깨비불이 맴돈다 */
const veil = (K) => (g, info, body) => {
  const fd = body.fade;
  g.save();
  g.globalCompositeOperation = 'destination-out';
  const q = g.createLinearGradient(0, -42, 0, 2);
  q.addColorStop(0, 'rgba(0,0,0,0)'); q.addColorStop(0.55, 'rgba(0,0,0,.42)'); q.addColorStop(1, 'rgba(0,0,0,1)');
  g.fillStyle = q; g.fillRect(-90, -42, 180, 100);
  g.fillStyle = `rgba(0,0,0,${0.06 + fd * 0.76})`; g.fillRect(-90, -140, 180, 200);
  g.globalCompositeOperation = 'destination-over';
  const al = 1 - fd, w = info.phase ?? info.i;
  // 뒤로 피어오르는 안개
  const r = rng(11 + body.dir);
  for (let i = 0; i < 11; i++) { const a = r() * 6.28, d = 6 + r() * 20, up = r() * 12; glow(g, cos(a) * d + sin(w + i) * 2, 1 + sin(a) * d * 0.42 - up, 11 + r() * 8, `rgba(${K.mist},${0.24 * al})`); }
  glow(g, 0, -52, 46, `rgba(${K.haze},${0.17 * al})`);
  for (let i = 0; i < 3; i++) {
    const a = i * 2.1 + body.dir * 0.8 + w * 0.5, x = cos(a) * 25, y = -34 + sin(a) * 10 - ((i * 17) % 34) + sin(w + i * 2) * 3;
    glow(g, x, y, 7.5, `rgba(${K.wisp},${0.5 * al})`); glow(g, x, y - 0.5, 2.6, `rgba(240,252,255,${0.9 * al})`);
    for (let j = 1; j < 4; j++) glow(g, x - cos(a) * j * 0.8, y - j * 3.2, 3.8 - j * 0.8, `rgba(${K.wisp},${0.38 * al})`);
  }
  g.restore();
};
const ghost = (K, more = {}) => ({ pose: wraithBody(K), render: renderOrganic, after: veil(K), line: 'rgba(28,36,60,.7)', rim: 'rgba(190,226,255,.5)', ...more });
export const wraith = ghost({
  robe: hex('#eef2f5'), shade: hex('#bccad8'), stain: hex('#8797ab'), band: hex('#93a1b2'), ribbon: hex('#8c2a36'), skin: hex('#c8d3d8'), hair: hex('#14131b'), hairLit: hex('#3a4156'), eye: '#ff5a5e', eyeGlow: 'rgba(255,60,70,.35)',
  fire: '90,180,255', haze: '90,150,230', mist: '170,200,232', wisp: '110,200,255',
}, { scale: 1.02 });
