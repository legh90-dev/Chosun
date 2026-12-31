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
    // 호랑이에게 매인 창귀의 옷에는 호랑이 줄무늬가 번진다
    const cloth = !K.stripe ? robe : (seed) => (s) => { const f = abs(((s.ang * 1.5 + s.u * 4.6 + noise(s.ang * 1.7 + seed, s.u * 4) * 1.5) % 1 + 1) % 1 - 0.5) * 2; return mixc(robe(seed)(s), K.stripe, ss(0.4, 0.2, f) * 0.9); };
    const skirt = !K.trim ? cloth : (seed) => (s) => mixc(cloth(seed)(s), K.trim, s.u > 0.6 ? ss(0.035, 0.015, abs(s.u - 0.78)) + ss(0.02, 0.008, abs(s.u - 0.85)) : 0);
    const spineAt = (u) => { const t = (u - 6) / 74; return [L * (0.25 + t * 0.85) - m.trail * max(0, 1 - t) ** 1.7, W(3 - t * 3) * 2.6 * max(0, 1 - t), u + h]; };
    // 윗몸은 여위었고, 치마는 몸에 붙었다가 발치에서 찢겨 흩날린다
    const waves = (n, amp, tw, sd) => (t, a) => amp * (0.25 + t) * (sin(a * n + tw * t + sd + m.wave) * 0.55 + sin(a * (n + 3) - tw * 1.3 * t + sd * 2) * 0.45);
    const hem = (t, a) => -ss(0.35, 1, t) * 7 * ss(0.42, 0.8, noise(a * 2.6 + 9, t * 1.6 + 4));
    const P = [56, 40, 22, 1].map(spineAt), rr = [6.4, 9, 11.6, 13.2];
    for (let i = 0; i < 3; i++) body.tube(P[i], P[i + 1], rr[i], rr[i + 1], skirt(i), { group: 'robe', k: 6, wide: 1.14, ref: [1, 0, 0], uv: [i / 3, (i + 1) / 3], disp: (t, a) => waves(8, [0.7, 1.5, 2.3][i], 1.4, 0)((t + i) / 2, a) + (i === 2 ? hem(t, a) : 0) });
    body.tube(spineAt(54), spineAt(70), 6.2, 7.2, cloth(5), { group: 'robe', k: 6, wide: 1.2, ref: [1, 0, 0], uv: [-0.3, 0], disp: (t, a) => 0.3 * sin(a * 6 + t * 5) });
    const sh = spineAt(75);
    body.tube(add(sh, [0, -5.8, 0]), add(sh, [0, 5.8, 0]), 4.3, 4.3, cloth(6), { group: 'robe', k: 5, uv: [0, 0.2], ref: [1, 0, 0] });
    body.tube(spineAt(56.5), spineAt(59.5), 7.1, 7, K.band, { group: 'band', k: 1, wide: 1.17, ref: [1, 0, 0], flat: true, disp: (t, a) => 0.2 * sin(t * 8 + a * 3) });
    const nf = [1, 0, 0.1], c0 = (f, r, u) => add(spineAt(u), [f, r, 0]);
    body.mark([c0(2.6, -3.4, 79), c0(6.8, -0.4, 73), c0(7.4, 2.6, 66), c0(6.6, 4, 60)], (g, q) => { stroke(g, smooth(q, false), 'rgba(60,76,100,.7)', 2.3); stroke(g, smooth(q, false), K.collar ?? '#f3f6f8', 1.5); }, { normal: nf, slack: 4 });
    body.mark([c0(2.6, 3.4, 79), c0(6.8, 1, 73), c0(7.4, -0.6, 69)], (g, q) => { stroke(g, smooth(q, false), 'rgba(60,76,100,.7)', 2.1); stroke(g, smooth(q, false), K.collar ?? '#e4eaf0', 1.3); }, { normal: nf, slack: 4 });
    // 풀린 옷고름
    for (const [r, len] of [[-1, 17], [1.4, 22]]) body.hair([c0(7.6, r, 67), add(c0(8.4 - m.trail * 0.1, r * 2, 67), [0, W(r), -len * 0.5]), add(c0(8 - m.trail * 0.35, r * 2.6, 67), [0, W(r + 1) * 2, -len])], 1.7, K.ribbon, { tip: K.ribbon, slack: 3 });

    // 넓은 소매가 손목에서 늘어지고 앙상한 손이 나온다
    for (const [s, hand] of [[-1, m.L], [1, m.R]]) {
      const top = add(sh, [0.4, s * 7.4, -0.6]), [el, hd] = joint(top, add(hand, [0, 0, h * 0.6]), 15.5, 15.5, [-0.35, s * 0.6, -0.7]), wr = mid(el, hd, 0.72);
      const g = `arm${s}`, fall = [-m.trail * 0.22, W(s) * 0.8, 0];
      body.tube(top, el, 4.2, 4.6, cloth(s + 3), { group: g, k: 4, uv: [0, 0.3], disp: (t, a) => 0.4 * sin(a * 5 + t * 6) });
      body.tube(el, wr, 4.4, 5, cloth(s + 3), { group: g, k: 4, uv: [0.3, 0.5], disp: (t, a) => 0.45 * sin(a * 5 - t * 5) });
      const d0 = add(mid(el, hd, 0.35), add(fall, [0, 0, -7])), d1 = add(wr, add(fall.map((v) => v * 1.8), [-1, 0, -14 - W(s + 1)]));
      body.tube(mid(el, wr, 0.3), d0, 3.8, 3, cloth(s + 3), { group: g, k: 6, wide: 0.5, ref: [1, 0, 0], uv: [0.4, 0.8] });
      body.tube(wr, d1, 4.4, 2.6, cloth(s + 3), { group: g, k: 6, wide: 0.42, ref: [1, 0, 0], uv: [0.4, 1.1], disp: (t, a) => 0.6 * sin(t * 7 + a * 2) * t });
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
    if (K.blank) {
      // 달걀귀신은 눈도 코도 입도 없다. 매끈한 얼굴에 눈자리만 어렴풋이 꺼져 있다
      const shell = (x) => [...mixc(mixc(K.skin, hex('#b8a48e'), 0.3 * noise(x.ang * 2, x.u * 3)), hex('#8a6e62'), ss(0.72, 0.8, noise(x.ang * 7, x.u * 9)) * 0.18), 0.35];
      body.blob(H(0.6, 0, 1.6 + m.scream * 0.6), [7.2, 6.8, 9.4 + m.scream * 0.8], shell, { group: 'head', k: 3 });
      for (const s of [-1, 1]) body.mark([H(7, s * 2.6, 2.4)], (g, [q], nz) => { g.fillStyle = 'rgba(92,70,72,.3)'; g.fill(ellipse(q[0], q[1], 1.9 * max(0.4, nz), 2.2)); g.fillStyle = 'rgba(60,40,48,.22)'; g.fill(ellipse(q[0], q[1] + 0.3, 1.1 * max(0.4, nz), 1.3)); }, { normal: [ax[0], s * 0.4, ax[2]], slack: 3 });
      return;
    }
    body.blob(H(0, 0, 1), [6, 5.1, 6.2], face, { group: 'head', k: 3, axis: ax }).blob(H(1.8, 0, -3.6 - m.scream * 1.3), [3.7, 3.4, 3.4 + m.scream * 0.8], face, { group: 'head', k: 3, axis: ax });
    body.tube(H(5.4, 0, 0.8), H(6.1, 0, -1.2), 0.6, 0.95, face, { group: 'head', k: 1.4 });
    for (const s of [-1, 1]) body.mark([H(5.3, s * 2.2, 0.6), H(4.7, s * 2.2, -3.4)], (g, [q, d], nz) => {
      const w = 1.75 * max(0.4, nz);
      g.fillStyle = 'rgba(38,34,54,.72)'; g.fill(ellipse(q[0], q[1], w * 1.25, 1.75));
      g.fillStyle = 'rgba(12,8,16,.95)'; g.fill(ellipse(q[0], q[1] + 0.1, w * 0.85, 1.1));
      g.fillStyle = K.eye; g.fill(ellipse(q[0], q[1] + 0.1, 0.62 * (K.eyeS ?? 1), 0.62 * (K.eyeS ?? 1)));
      if (K.tears !== false) stroke(g, smooth([[q[0], q[1] + 1.2], [d[0] - 0.2, d[1]]], false), 'rgba(110,20,34,.6)', 0.5);
      if (!info.quiet) glow(g, q[0], q[1], 3.2 * (K.eyeS ?? 1), K.eyeGlow);
    }, { normal: [ax[0], s * 0.4, ax[2]], slack: 2.4 });
    body.mark([H(5.3, 0, -3.6 - m.scream * 0.9)], (g, [q], nz) => { g.fillStyle = '#2a0c16'; g.fill(ellipse(q[0], q[1], (1.35 + m.scream * 0.2) * max(0.4, nz), 0.4 + m.scream * 2)); }, { normal: ax, slack: 2.6 });

    // 머리카락: 가르마에서 갈라져 어깨와 등을 덮고, 끝은 바람에 흩어진다
    const inkM = (x) => mixc(K.hair, K.hairLit, noise(x.ang * 11, x.u * 1.2) * 0.75);
    body.blob(H(-1.3, 0, 2.6), [6.4, 5.9, 5.9], inkM, { group: 'hair', k: 3, axis: ax });
    hat(body, K, H, ax);
    if (K.short) {
      // 상투를 틀어 올려 목덜미만 덮는다
      body.blob(H(-3.4, 0, -1.6), [3.6, 5, 4.6], inkM, { group: 'hair', k: 3 });
      return;
    }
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
/** 머리에 쓰는 것: 저승사자의 갓, 원귀 군주의 금관, 처녀귀신의 비녀 */
function hat(body, K, H, ax) {
  const gold = [...hex('#e8b84a'), 0.6];
  if (K.hat === 'gat') {
    const ink = [...hex('#15141b'), 0.3];
    body.tube(H(-0.6, 0, 5.6), H(-0.6, 0, 6.4), 14.4, 14, ink, { group: 'gat', k: 1, flat: true, ref: ax, disp: (t, a) => 0.35 * sin(a * 2) }).tube(H(-0.7, 0, 6.2), H(-1, 0, 15.5), 6, 5, ink, { group: 'gat', k: 1.6, flat: true, ref: ax }).tube(H(-0.7, 0, 6.6), H(-0.75, 0, 8.2), 6.3, 6.1, hex(K.cord ?? '#5a1a20'), { group: 'gatband', k: 0.5, flat: true, ref: ax });
    // 턱 밑으로 늘어진 갓끈
    for (const s of [-1, 1]) body.mark([H(1.4, s * 5.6, 4.6), H(3, s * 4.4, -3), H(3.8, 0.4, -8.6), H(4.6, s * 0.8, -17)], (g, q) => stroke(g, smooth(q, false), K.cord ?? '#5a1a20', 1.1), { slack: 5 });
  }
  if (K.hat === 'crown') {
    body.tube(H(-1, 0, 5), H(-1.1, 0, 7.2), 6.7, 6.6, gold, { group: 'crown', k: 0.8, flat: true, ref: ax });
    for (const s of [-1, 0, 1]) {
      const p = (r, u) => H(4.8 - abs(s) * 2.6, s * 4.6 + r, u), top = 18 - abs(s) * 1.6;
      body.tube(p(0, 6), p(s * 1.2, top), 0.85, 0.6, gold, { group: `twig${s}`, k: 0.8 });
      for (const u of [10.4, 14]) for (const d of [-1, 1]) body.tube(p(s * 0.5, u), p(s * 0.5 + d * 2.1, u + 0.8), 0.55, 0.5, gold, { group: `twig${s}`, k: 0.6 }).tube(p(s * 0.5 + d * 2.1, u + 0.8), p(s * 0.5 + d * 2.1, u + 2.6), 0.5, 0.3, gold, { group: `twig${s}`, k: 0.4 });
      body.blob(p(s * 1.2, top + 0.6), [0.9, 0.9, 1.2], [...hex('#4fd0a0'), 0.6], { group: 'jade', k: 0.3 });
    }
  }
  if (K.pin) body.tube(H(-4.6, -9, 3), H(-4.6, 9, 4.4), 0.6, 0.6, [...hex(K.pin), 0.6], { group: 'pin', k: 0.4 }).blob(H(-4.6, 9.6, 4.6), [1.3, 1.3, 1.3], [...hex('#d03040'), 0.5], { group: 'pinhead', k: 0.4 });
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

/** 넋마다 다른 옷과 기운. 빛깔은 이전 그림에서 그대로 이어받는다 */
const kin = ({ robe, shade, stain, band, ribbon, skin, hair, lit, trim, stripe, ...K }, more) => ghost({ robe: hex(robe), shade: hex(shade), stain: hex(stain), band: hex(band), ribbon: hex(ribbon ?? band), skin: hex(skin), hair: hex(hair), hairLit: hex(lit), trim: trim && hex(trim), stripe: stripe && hex(stripe), ...K }, more);
export const eggGhost = kin({ robe: '#ded6c6', shade: '#a39a8a', stain: '#6f6660', band: '#8a3a44', skin: '#f6ecdf', hair: '#e4d8c6', lit: '#ffffff', collar: '#8a3a44', blank: true, eye: '#000000', eyeGlow: 'rgba(0,0,0,0)', fire: '255,240,210', haze: '200,190,170', mist: '222,214,198', wisp: '240,230,210' }, { rim: 'rgba(255,245,225,.55)' });
export const maidenGhost = kin({ robe: '#f4f2f6', shade: '#c8b6c4', stain: '#a83a4c', band: '#a82a3a', skin: '#e0e6ea', hair: '#120f16', lit: '#4a3a48', trim: '#b83a4c', collar: '#b8303f', pin: '#e2bc4c', eye: '#ff4453', eyeGlow: 'rgba(255,60,80,.4)', fire: '255,110,150', haze: '220,90,140', mist: '236,190,208', wisp: '255,170,200' }, { rim: 'rgba(255,200,225,.55)' });
export const shade = kin({ robe: '#5a6474', shade: '#363e4c', stain: '#20262f', band: '#2a303c', skin: '#8f9aa6', hair: '#1c2028', lit: '#56606e', collar: '#8a94a4', eye: '#b4f0ff', eyeS: 1.3, tears: false, eyeGlow: 'rgba(120,230,255,.55)', fire: '110,200,220', haze: '90,150,170', mist: '120,140,156', wisp: '160,220,230' }, { rim: 'rgba(170,220,240,.5)' });
export const tigerSlave = kin({ robe: '#c98a3e', shade: '#8a5422', stain: '#3c1e0e', band: '#3a1c10', skin: '#a8b0a0', hair: '#17100c', lit: '#5a4230', collar: '#3a1c10', stripe: '#24110a', eye: '#ffd23a', eyeS: 1.2, eyeGlow: 'rgba(255,200,50,.55)', fire: '255,190,80', haze: '220,150,50', mist: '214,176,120', wisp: '255,210,120' }, { rim: 'rgba(255,215,140,.5)' });
export const geuseundae = kin({ robe: '#262235', shade: '#100e18', stain: '#07060b', band: '#352d48', skin: '#1c1926', hair: '#08070c', lit: '#2e2844', collar: '#3c3454', tears: false, eye: '#ff5a4a', eyeS: 2, eyeGlow: 'rgba(255,50,40,.85)', fire: '190,60,255', haze: '80,30,130', mist: '58,44,86', wisp: '150,90,220' }, { scale: 1.1, rim: 'rgba(150,110,230,.6)' });
export const darkling = kin({ robe: '#4a2e6a', shade: '#281740', stain: '#120a20', band: '#8a52c8', skin: '#6e5c92', hair: '#140a20', lit: '#4c3470', collar: '#8a52c8', trim: '#8a52c8', tears: false, eye: '#f2ccff', eyeS: 1.7, eyeGlow: 'rgba(220,130,255,.75)', fire: '200,110,255', haze: '120,50,190', mist: '112,76,160', wisp: '200,140,255' }, { rim: 'rgba(200,150,255,.6)' });
export const reaper = kin({ robe: '#24232c', shade: '#131218', stain: '#08080b', band: '#8a1c24', skin: '#dcdcd8', hair: '#0a0a0e', lit: '#2c2c36', collar: '#e8e4dc', trim: '#4a4858', hat: 'gat', short: true, tears: false, eye: '#c4d8ff', eyeGlow: 'rgba(160,190,255,.5)', fire: '120,170,255', haze: '70,90,150', mist: '88,96,130', wisp: '170,200,255' }, { rim: 'rgba(190,205,255,.55)' });
export const specter = kin({ robe: '#8e4636', shade: '#54231e', stain: '#1e0a0a', band: '#2a1412', skin: '#bca89c', hair: '#241010', lit: '#6a342a', collar: '#2a1412', eye: '#ffb13a', eyeS: 1.3, eyeGlow: 'rgba(255,150,50,.6)', fire: '255,120,40', haze: '255,90,40', mist: '196,104,72', wisp: '255,170,80' }, { rim: 'rgba(255,180,110,.55)' });
export const wraithElder = kin({ robe: '#5a72ae', shade: '#34467c', stain: '#182244', band: '#e2ddd0', skin: '#d3dde6', hair: '#c6cede', lit: '#ffffff', collar: '#e2ddd0', trim: '#c8d4f0', eye: '#8ff8ff', eyeS: 1.4, tears: false, eyeGlow: 'rgba(90,240,255,.6)', fire: '60,230,255', haze: '60,200,255', mist: '130,170,226', wisp: '140,245,255' }, { scale: 1, rim: 'rgba(170,240,255,.65)' });
export const wraithLord = kin({ robe: '#4a2c4e', shade: '#24142a', stain: '#0e0610', band: '#e0ac48', ribbon: '#a01f34', skin: '#d9ccd2', hair: '#120a14', lit: '#4e2c46', collar: '#c02a40', trim: '#e0ac48', hat: 'crown', eye: '#ff4a66', eyeS: 1.4, eyeGlow: 'rgba(255,50,90,.6)', fire: '255,50,90', haze: '230,40,90', mist: '150,64,100', wisp: '255,120,150' }, { scale: 0.96, rim: 'rgba(255,150,180,.6)' });
