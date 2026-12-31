import { joint, sin, cos, PI, abs, max, min, stroke, smooth, ellipse, glow, lerp } from './paint.js';
import { renderOrganic, hex, mixc, ss, noise, clamp } from './organic.js';
import { motion, cloth, folds, crease, unitv, cross, poly2, HIP, REST } from './folk.js';

/**
 * 사람과 도깨비 무리의 공통 골격. 산적, 왜구, 도깨비, 산귀, 수호령이 몸집, 옷, 무기, 머리에 쓴 것만 달리해 함께 쓴다.
 * 어깨와 팔, 허리와 다리가 한 덩어리로 이어지고, 천은 몸을 따라 주름지며, 갑옷은 비늘을 엮은 결을 따라 솟는다.
 * 우리 설화의 도깨비에는 뿔이 없다. 산발한 머리, 부리부리한 눈, 방망이로 위압감을 낸다.
 */
const DOKKAEBI = {
  skin: '#5b8f84', skinD: '#35605a', hair: '#1c1310', tiger: '#d08c35', cloth: '#8a2a32', rope: '#c9ab74', wood: '#6b4425', iron: '#8a909a', bead: '#8d3b22',
  nose: '#6b9c90', eye: '#ffd34a', eyeGlow: 'rgba(255,205,60,.45)', fangs: true, tattoo: 'rgba(200,54,44,.8)', pattern: true, weapon: 'club', build: 1, topknot: true, beard: true, hem: '#f0dfbb', trim: '#d8a748',
};
const add = (a, b) => a.map((v, i) => v + b[i]);
const mid = (a, b, t) => a.map((v, i) => v + (b[i] - a[i]) * t);
const frac = (v) => v - Math.floor(v);
const wave = (v) => abs(frac(v) - 0.5) * 2;

/** 무기에 맞춘 자세. 걷기, 피격, 쓰러짐은 folk.js와 같고 치는 모습만 다르다 */
function poseOf(K, info) {
  const { name, i } = info, m = motion(info), W = K.weapon, big = K.ogre;
  if (name === 'attack') {
    const wind = i < 3, k = wind ? [0.5, 0.88, 1][i] : i === 5 ? 0.5 : 1;
    if (W === 'club') {
      // 방망이를 머리 뒤로 치켜들었다가 온몸으로 내려찍는다
      if (wind) return { ...m, yaw: lerp(0.15, 0.7, k), lean: lerp(0.1, -0.16, k), L: mid(REST.L, [16, -11, 70], k), R: mid(REST.R, [-7, 13, 90], k), blade: mid(REST.blade, [-0.72, -0.1, 0.6], k), slam: false };
      return { ...m, yaw: lerp(0.15, -0.5, k), lean: lerp(0.1, 0.5, k), L: mid(REST.L, [4, -17, 46], k), R: mid(REST.R, i === 3 ? [29, 1, 50] : [27, 0, 40], k), blade: mid(REST.blade, i === 3 ? [0.9, -0.12, -0.1] : [0.8, -0.1, -0.52], k), slam: i === 3 };
    }
    if (W === 'spear' || W === 'staff') {
      // 자루를 당겨 겨누었다가 곧게 찌른다
      const q = wind ? -k : [1, 0.9, 0.4][i - 3];
      return { ...m, yaw: 0.55 - 0.35 * q, lean: 0.12 + 0.2 * max(0, q), hip: HIP - 4, feet: [[13 + 4 * q, -6.5, 0], [-12, 8, 0]], L: [16 + 9 * q, -6, 56], R: [2 + 13 * q, 11, 52], blade: [1, -0.36, 0.1], head: 0.1 };
    }
    if (W === 'bow') {
      const q = wind ? [0.45, 0.85, 1][i] : [0.1, 0, 0][i - 3];
      return { ...m, yaw: 0.85, lean: 0, hip: HIP - 2, feet: [[9, -7, 0], [-8, 7, 0]], L: [25, -5, 69], R: [19 - 21 * q, -1 + 10 * q, 69], blade: [0.04, 0, 1], head: -0.5, draw: q, loose: i === 3, flow: 0.2 };
    }
    if (W === 'none') {
      // 맨손으로 할퀸다
      if (wind) return { ...m, L: mid(REST.L, [2, -17, 78], k), R: mid(REST.R, [2, 17, 80], k), yaw: 0, lean: -0.12 * k };
      return { ...m, yaw: 0, L: mid(REST.L, [25, -4, 58], k), R: mid(REST.R, [25, 4, 54], k) };
    }
    return m;
  }
  if (name === 'hit' || name === 'death') return m;
  if (W === 'spear' || W === 'staff') return { ...m, R: add(m.R, [3, 2, 4]), blade: [0.1, 0.06, 1] };
  if (W === 'bow') return { ...m, L: add(m.L, [4, 0, 3]), blade: [0.2, 0, 1] };
  // 큰 방망이는 어깨 밖으로 비스듬히 세워 든다
  if (W === 'club') return { ...m, R: add(m.R, [1, 1, 2]), blade: [name === 'walk' ? 0.05 + (m.blade[2] + 0.35) * 0.6 : 0.05, 0.3, 0.95], lean: m.lean + 0.05 };
  return big ? { ...m, lean: m.lean + 0.05 } : m;
}

/** 비늘을 엮은 갑옷. 줄마다 엇갈리며 아래 끝이 살짝 들린다 */
const scales = (base, trim, n = 5, w = 7, dirt = 0.25) => (s) => {
  const row = s.u * n, j = Math.floor(row), f = row - j, x = frac((s.ang / PI) * w + (j % 2) * 0.5), edge = max(ss(0.1, 0, f), ss(0.12, 0.02, min(x, 1 - x)) * 0.8);
  const c = mixc(mixc(base, base.map((v) => v * 1.5 + 0.03), ss(0.35, 0.95, f) * 0.55), [0.03, 0.03, 0.04], edge * 0.75);
  return [...mixc(mixc(c, trim, ss(0.06, 0.02, abs(x - 0.5)) * ss(0.42, 0.5, f) * ss(0.72, 0.62, f) * 0.9), base.map((v) => v * 0.6), dirt * noise(s.u * 7, s.ang * 2)), 0.22];
};
const ridge = (n, amp = 0.35) => (t) => amp * (frac(t * n) - 0.5);
const flesh = (K) => { const a = hex(K.skin), b = hex(K.skinD), hot = a.map((v, i) => clamp(v * [1.2, 1.12, 1.08][i])); return (s) => { const n = noise(s.ang * 2.2 + 3, s.u * 4), q = noise(s.u * 30, s.ang * 9); return [...mixc(mixc(mixc(a, b, 0.42 * n), hot, ss(0.55, 0.9, noise(s.u * 5 + 7, s.ang * 3)) * 0.4), b, ss(0.72, 0.9, q) * 0.25), 0.07]; }; };

function figure(K) {
  const og = !!K.ogre, b = og ? K.build : (K.build / 0.78) ** 0.55;
  const D = og ? { sh: 14.4 * b, tr: 10.6 * b, ar: 6.1 * b, lr: 8 * b, hs: 1.24, a1: 17, a2: 16, fist: 1.42, hipW: 6.4 } : { sh: 10.4 * b, tr: 8 * b, ar: 4.8 * b, lr: 6.7 * b, hs: 1.05, a1: 14.6, a2: 13.6, fist: 1.04, hipW: 4.8 };
  const skin = flesh(K), skinC = hex(K.skin), skinD = hex(K.skinD), trim = [...hex(K.trim), 0.4], dress = K.torso && hex(K.torso);
  const plates = K.plates, jacket = dress && (plates ? scales(dress, hex(K.trim)) : cloth(K.torso, 0.35, 2)), sleeve = K.arm ? cloth(K.arm, 0.35, 3) : skin, legM = K.leg ? cloth(K.leg, 0.35, 7) : skin, sash = cloth(K.cloth, 0.4, 4);
  const hairC = hex(K.hair), hairL = mixc(hairC, [1, 0.9, 0.8], 0.2), hairM = (x) => mixc(hairC, hairL, noise(x.ang * 9, x.u * 2) * 0.8), rope = hex(K.rope);
  const twist = (n) => (x) => mixc(rope, rope.map((v) => v * 0.45), ss(0.45, 0.9, wave(x.u * n + x.ang * 0.32)) * 0.8);
  const crack = K.crack && hex(K.crack), pelt = hex(K.tiger);
  const tiger = (s) => { const f = wave(s.ang * 2.3 + noise(s.u * 4, s.ang * 2) * 1.6 + s.u * 1.1); return mixc(mixc(pelt, hex('#f4e4c0'), ss(0.9, 1.02, s.u)), hex('#22120b'), K.pattern ? ss(0.42, 0.22, f) * ss(0.02, 0.12, s.u) * 0.92 : 0.35 * noise(s.ang * 3, s.u * 5)); };

  return (body, info) => {
    const m = poseOf(K, info), hip = m.hip, y = m.yaw, flow = m.flow, sr = D.sh / 10.6;
    body.tilt = { pitch: m.pitch, roll: 0, pivot: hip, off: [m.slide, m.sway, m.drop] };
    const U = (f, r, u, k = 1) => { const a = y * k, q = u * m.lean; return [(f + q) * cos(a) - r * sin(a) + q * (1 - cos(a)), f * sin(a) + r * cos(a), hip + u + (u > 12 ? m.chest : 0)]; };
    const fwd = [cos(y), sin(y), 0], hands = { L: [m.L[0], m.L[1] * sr, m.L[2]], R: [m.R[0], m.R[1] * sr, m.R[2]] };
    const tuft = (n, len, flow2, more) => [{ n, len, flow: flow2, lift: 0.42, tint: 0.42, w: 0.8, mess: 0.55, ...more }];

    // ---------- 다리 ----------
    [0, 1].forEach((n) => {
      const s = n ? 1 : -1, f0 = m.feet[n], ft = [f0[0], f0[1] * (og ? 1.42 * b : 1), f0[2]], toe = m.toe[n], R = D.lr, top = [0, s * D.hipW, hip - 1], an0 = [ft[0] - 1 + toe * 2.6, ft[1], ft[2] + 5.8 - toe * 1.4];
      const [kn, an] = joint(top, an0, 19.5, 18.8, [1, s * (og ? 0.42 : 0.22), 0]);
      const wrinkle = K.leg ? (t, a) => folds(5, 0.42, 3, n)(t, a) + crease(0.95, 0.4)(t, a) : undefined;
      body.tube(top, kn, R * 1.03, R * 0.78, legM, { group: `leg${s}`, k: 6, disp: wrinkle });
      if (og && !K.leg) body.blob(add(mid(kn, an, 0.32), [-1.6, 0, 0]), [R * 0.62, R * 0.6, 6.4], skin, { group: `leg${s}`, k: 5, axis: [0.2, 0, 1] });
      if (plates) {
        // 정강이를 덮은 쇠
        body.tube(kn, an, R * 0.74, R * 0.42, legM, { group: `leg${s}`, k: 3 });
        body.tube(mid(kn, an, 0.12), mid(kn, an, 0.86), R * 0.78, R * 0.52, (x) => [...mixc(mixc(dress, dress.map((v) => v * 1.6), ss(0.5, 0.1, abs(x.ang) / PI) * 0.6), trim, ss(0.1, 0.03, min(x.u, 1 - x.u))), 0.35], { group: `greave${s}`, k: 1, ref: [1, 0, 0] });
        body.blob(add(kn, [2, 0, 0.4]), [2.6, R * 0.6, 3.2], [...hex(K.trim), 0.35], { group: `greave${s}`, k: 1.4 });
      } else {
        body.tube(kn, an, R * 0.76, R * 0.44, legM, { group: `leg${s}`, k: 4, disp: K.leg ? (t, a) => folds(6, 0.4, -3, n + 2)(1, a) * (1 - t) : undefined });
        body.tube(mid(kn, an, K.leg ? 0.42 : 0.55), mid(kn, an, 0.96), R * 0.62, R * 0.46, K.leg ? (x) => mixc(rope.map((v) => v * 0.85), rope.map((v) => v * 0.4), ss(0.62, 0.95, wave(x.u * 4.5 + x.ang * 0.16)) * 0.85) : twist(3.4), { group: `wrap${s}`, k: 1.4 });
      }
      const z = og ? 1.34 * b ** 0.5 : 1, ball = [ft[0] + 4.4 * z, ft[1] + s * 0.6, max(1.7 * z, ft[2] + 1.7 * z + toe * 1.2)], heel = [an[0] - 1.6, an[1], max(2 * z, an[2] - 3.4)];
      const bare = og && !plates && !K.leg, shoe = bare ? skin : cloth(K.skinD === '#2b2422' || K.torso ? '#3a2c22' : K.skinD, 0.3, 9);
      body.tube(heel, ball, 2.4 * z, 2.2 * z, shoe, { group: bare ? `leg${s}` : `shoe${n}`, k: bare ? 2.5 : 1.5, wide: 1.14 });
      if (bare) for (const q of [-1.5, -0.5, 0.5, 1.5]) { const t = add(ball, [2.1 * z - abs(q) * 0.4, q * 1.15 * z, -0.4]); body.blob(t, [1.5 * z, 0.75 * z, 1.05 * z], skin, { group: `leg${s}`, k: 0.8 }); body.blob(add(t, [1.2 * z, 0, 0.3]), [0.7, 0.55, 0.5], [...skinD.map((v) => v * 0.55), 0.3], { group: `nail${n}`, k: 0.3 }); }
    });
    body.blob([0, 0, hip + 0.5], [D.lr * 0.98, D.hipW + D.lr * 0.62, 6.4], legM, { group: 'pelvis', k: 5 });

    // ---------- 허리 아래 자락 ----------
    const sp = abs(m.feet[0][0] - m.feet[1][0]) * 0.1, tw = D.tr;
    const skirt = og || K.pattern ? tiger : cloth(K.tiger, 0.35, 5), drop = og ? 15 : 13;
    if (plates) {
      // 허리에서 갈라져 내린 갑옷 자락
      for (const [a, wd] of [[0.42, 1], [-0.42, 1], [1.35, 1.1], [-1.35, 1.1], [2.3, 1.1], [-2.3, 1.1]]) {
        const p = (r, u, k = 1) => [cos(a) * r * k + flow * 0.8, sin(a) * r * 1.16, hip + u], T = scales(dress, hex(K.trim), 4, 4);
        body.tube(p(tw * 0.84, 7), p(tw * 1.12 + sp * abs(cos(a)), -drop + 1), 4.6 * wd * b, 5.4 * wd * b, (x) => (x.u > 0.9 ? [...hex(K.hem), 0.35] : T(x)), { group: `tasset${a}`, k: 1, wide: 0.24, ref: [-sin(a), cos(a), 0], disp: ridge(4, 0.4) });
      }
    } else {
      const hemC = hex(K.hem);
      body.tube([0, 0, hip + 8], [-1 + flow * 1.6, 0, hip - drop], tw * 0.96, tw * 1.24 + sp, (s) => (og || K.pattern ? skirt(s) : mixc(skirt(s), hemC, ss(0.9, 0.94, s.u))), {
        group: 'skirt', k: 4, wide: 1.18, ref: [1, 0, 0], disp: (t, a) => folds(7, og ? 0.7 : 1, 1.2)(t, a) - ss(0.9, 1, t) * (og ? 3.4 : 1.4) * noise(a * 3.4, 3), fur: og || K.pattern ? tuft(520, 3.4, [0, 0, -1], { span: [0.1, 1], lift: 0.3, w: 0.7, tint: 0.3 }) : undefined,
      });
      if (og) {
        // 앞에 늘어뜨린 붉은 천
        const f = (u, w) => [tw * 0.98 + sp * 0.5 + flow * 0.4 + (u < 0 ? 1.6 : 0), w, hip + u];
        body.tube(f(7, 0), f(-drop - 1, flow), 3, 4, (x) => mixc(sash(x), hemC, ss(0.88, 0.93, x.u)), { group: 'apron', k: 1, wide: 0.3, ref: [0, 1, 0], disp: (t, a) => 0.3 * sin(t * 7 + a * 3) });
      }
    }
    // ---------- 몸통 ----------
    const T = { group: 'torso', k: 6, ref: fwd };
    if (dress) {
      const flat = plates ? { disp: ridge(5, 0.5) } : { disp: (t, a) => 0.35 * sin(t * 11 + a * 3) * max(0, 1 - t * 1.4) + folds(6, 0.4, 2, 1)(1 - t, a) };
      body.tube(U(0, 0, 5, 0.5), U(0.4, 0, 24), tw * 0.96, tw * 1.12, jacket, { ...T, wide: 1.24, ...flat });
      body.tube(U(-0.2, -D.sh * 0.7, 28.4), U(-0.2, D.sh * 0.7, 28.4), 5.4 * b, 5.4 * b, plates ? (s) => jacket({ ...s, u: s.u * 0.4 + 0.3 }) : jacket, { ...T, k: 5 });
      if (og) body.blob(U(3, 0, 11), [tw * 0.9, tw * 1.1, tw * 0.9], jacket, { group: 'torso', k: 6, disp: flat.disp });
      if (!plates) {
        const c1 = K.collar ?? '#d9cfb8', nf = [cos(y), sin(y), 0.1], q = tw / 8;
        for (const [pts, w] of [[[U(4, -4.4 * b, 32), U(8.6 * q, -1.4, 27), U(9.8 * q, 2.4, 20), U(9 * q, 4.4, 12)], 2.1], [[U(4, 4.4 * b, 32), U(8.6 * q, 1.8, 27), U(9.6 * q, -0.2, 23)], 1.9]]) body.mark(pts, (g, p) => { stroke(g, smooth(p, false), 'rgba(24,16,14,.7)', w + 0.8); stroke(g, smooth(p, false), c1, w); }, { normal: nf, slack: 5 });
      } else {
        // 가슴을 가로지르는 테두리와 여밈끈
        const q = tw * 1.16;
        for (const s of [-1, 1]) body.mark([U(q * 0.8, s * 6 * b, 30), U(q * 0.98, s * 4.4 * b, 25.4), U(q, 0, 23.8)], (g, p) => { stroke(g, smooth(p, false), 'rgba(20,14,12,.75)', 2.4); stroke(g, smooth(p, false), K.trim, 1.5); }, { normal: [cos(y), sin(y), 0.1], slack: 5 });
      }
      if (crack) for (const [r, u] of [[-4, 22], [5, 17], [-1.5, 12]]) body.mark([U(tw * 1.1, r * b, u + 5), U(tw * 1.16, (r + 1.6) * b, u + 1.4), U(tw * 1.14, (r - 0.8) * b, u - 1), U(tw * 1.1, (r + 1.2) * b, u - 5)], (g, p) => { stroke(g, poly2(...p), K.crack, 1); glow(g, p[1][0], p[1][1], 4, 'rgba(255,190,80,.18)'); }, { normal: fwd, slack: 5 });
    } else {
      // 맨몸: 가슴과 등, 옆구리의 근육이 배와 어깨로 이어진다
      body.tube(U(0.6, 0, 4, 0.5), U(0.2, 0, 21), tw * 0.96, tw * 1.05, skin, { ...T, wide: 1.2 });
      body.tube(U(-0.6, -D.sh * 0.72, 27.6), U(-0.6, D.sh * 0.72, 27.6), 6.9 * b, 6.9 * b, skin, { ...T, k: 7 });
      body.blob(U(3.4, 0, 9.4), [tw * 0.86, tw * 0.98, tw * 0.82], skin, { group: 'torso', k: 6 });
      for (const s of [-1, 1]) {
        body.blob(U(6.2 * b, s * 5.6 * b, 23.6), [4.8 * b, 6 * b, 4.6 * b], skin, { group: 'torso', k: 2.2, axis: fwd });
        body.blob(U(-5.6 * b, s * 6 * b, 23), [4.4 * b, 6.4 * b, 7], skin, { group: 'torso', k: 2.6, axis: fwd });
        body.blob(U(-1.4, s * 5 * b, 32), [5, 5 * b, 4], skin, { group: 'torso', k: 5 });
      }
      const shade2 = 'rgba(8,20,24,.42)', q = tw;
      for (const u of [16.4, 12.6]) body.mark([U(q * 0.98, -4.4, u + 0.6), U(q * 1.06, 0, u), U(q * 0.98, 4.4, u + 0.6)], (g, p) => stroke(g, smooth(p, false), shade2, 0.8), { normal: fwd, slack: 5 });
      body.mark([U(q * 1.02, 0, 21), U(q * 1.12, 0, 14), U(q * 1.12, 0, 7)], (g, p) => stroke(g, smooth(p, false), shade2, 0.8), { normal: fwd, slack: 5 });
      if (K.tattoo) for (const [f, r, u, z] of [[9 * b, 6.4 * b, 24.4, 1], [2, 14.6 * b, 25, 0.8], [-8.6 * b, -6 * b, 22, 1]]) {
        const n = unitv([f * cos(y) - r * sin(y), f * sin(y) + r * cos(y), 1]);
        body.mark([U(f, r, u)], (g, [p], nz) => { g.strokeStyle = K.tattoo; g.lineCap = 'round'; g.lineWidth = 0.95; g.beginPath(); for (let i = 0; i <= 26; i++) { const a = i * 0.36 + r, d = (0.4 + i * 0.13) * z; g[i ? 'lineTo' : 'moveTo'](p[0] + cos(a) * d * max(0.45, nz), p[1] + sin(a) * d); } g.stroke(); }, { normal: n, slack: 5 });
      }
    }
    // 허리띠: 굵게 꼰 새끼줄이나 천
    body.tube(U(0, 0, 5.4, 0.4), U(0, 0, 9, 0.4), tw * 1.07, tw * 1.06, og || plates ? (x) => mixc(rope, rope.map((v) => v * 0.42), ss(0.4, 0.9, wave(x.ang * 2.6 + x.u * 1.4)) * 0.8) : sash, { group: 'sash', k: 1, wide: 1.2, ref: [1, 0, 0], flat: true, disp: (t, a) => 0.3 * sin(t * 9 + a * 2) + (og ? 0.7 * sin(t * PI) : 0) });
    const knot = U(tw * 1.08, -3.4, 7.4, 0.4), kc = og || plates ? rope : sash;
    body.blob(knot, [1.8, 2.1, 1.8], kc, { group: 'knot', k: 1.4 }).tube(knot, add(knot, [1 + flow, -1.6, -8]), 1.2, 1.7, kc, { group: 'knot', k: 1, wide: 0.5 }).tube(knot, add(knot, [1.6 + flow * 1.4, 1.2, -10]), 1.1, 1.5, kc, { group: 'knot', k: 1, wide: 0.5 });
    if (K.bead) for (let i = 0; i < 20; i++) {
      const a = -PI + (i / 20) * PI * 2, ff = cos(a), q = og ? tw * 1.02 : tw * 1.02;
      body.blob(U(ff * q * (ff > 0 ? 1.06 : 0.8), sin(a) * q * 0.98, 33 - (ff > 0 ? ff * 9 : 0)), [1.75, 1.75, 1.75], [...hex(i % 5 === 0 ? '#d8a748' : K.bead), 0.45], { group: `bead${i % 2}`, k: 0.3 });
    }

    // ---------- 팔 ----------
    let RH, LH;
    for (const [s, hand] of [[-1, hands.L], [1, hands.R]]) {
      const sh = U(0, s * D.sh, 28), [el, h] = joint(sh, hand, D.a1, D.a2, [-0.5, s * 0.55, -0.65]), g = `arm${s}`, R = D.ar, bare = !K.arm;
      body.tube(sh, el, R * 1.02, R * 0.84, sleeve, { group: g, k: 4, disp: bare ? undefined : (t, a) => 0.35 * sin(a * 5 + t * 6) + crease(1, 0.5)(t, a) });
      if (bare) body.blob(sh, [R * 1.22, R * 1.12, R * 1.24], skin, { group: 'torso', k: 5 }).blob(add(mid(sh, el, 0.52), [1.2, 0, 0.6]), [R * 1.16, R * 0.92, R * 0.96], skin, { group: g, k: 3, axis: unitv(add(el, sh.map((v) => -v))) });
      const fore = K.fore ? cloth(K.fore, 0.3, 6) : skin;
      body.tube(el, mid(el, h, bare ? 1 : 0.55), R * 0.92, bare ? R * 0.58 : R * 0.76, bare ? skin : sleeve, { group: g, k: 4, disp: bare ? undefined : (t, a) => 0.35 * sin(a * 4 - t * 7) + crease(0, 0.5)(t, a) });
      if (bare) body.blob(mid(el, h, 0.28), [5, R * 0.92, R * 0.96], skin, { group: g, k: 3, axis: unitv(add(h, el.map((v) => -v))) });
      const strap = bare ? (x) => mixc(hex('#6a2a22'), hex('#2c1410'), ss(0.5, 0.9, wave(x.u * 3 + x.ang * 0.16))) : plates ? (x) => [...mixc(mixc(hex(K.fore), hex(K.fore).map((v) => v * 1.6), ss(0.5, 0, abs(x.ang) / PI) * 0.5), trim, ss(0.12, 0.05, min(x.u, 1 - x.u))), 0.3] : (x) => mixc(fore(x), hex(K.fore).map((v) => v * 0.45), ss(0.55, 0.9, wave(x.u * 4 + x.ang * 0.16)) * 0.7);
      body.tube(mid(el, h, bare ? 0.6 : 0.46), mid(el, h, 0.9), R * (bare ? 0.76 : 0.72), R * (bare ? 0.64 : 0.54), strap, { group: `cuff${s}`, k: 1 });
      const z = D.fist, d = unitv(m.blade), hold = K.weapon === 'none' ? false : K.weapon === 'bow' ? s < 0 : s > 0 || ((K.weapon === 'spear' || K.weapon === 'staff') && info.name === 'attack');
      body.blob(h, [2.7 * z, 2.4 * z, 2.7 * z], skin, { group: `hand${s}`, k: 1.6 });
      const g0 = hold ? d : [0.5, 0.1, -0.85];
      if (K.weapon === 'none') {
        const out = unitv(add(h, el.map((v) => -v)));
        for (const q of [-1.4, -0.45, 0.45, 1.4]) { const k1 = add(h, add(out.map((v) => v * 4.6), [0, q * 1.2, 0])); body.tube(add(h, [0, q * 0.9, 0]), k1, 1, 0.8, skin, { group: `hand${s}`, k: 0.8 }).tube(k1, add(k1, add(out.map((v) => v * 3), [0.6, 0, -1.4])), 0.7, 0.12, [...hex('#e8f4ff'), 0.4], { group: `claw${s}`, k: 0.3 }); }
      } else for (const q of [-1.5, -0.5, 0.5, 1.5]) body.blob(add(h, add(g0.map((v) => v * q * 1.05 * z), [1.5 * z, -s * 0.9 * z, 0])), [1.3 * z, 0.95 * z, 0.95 * z], skin, { group: `hand${s}`, k: 0.7 });
      if (plates) for (const [j, u] of [[0, 0], [1, -3.6], [2, -7]]) {
        // 어깨에서 늘어뜨린 쇠 조각
        const c = add(mid(sh, el, 0.02 + j * 0.2), [0, s * (1.2 + j * 0.3), 2.2 - j * 0.6]);
        body.blob(c, [R * (1.36 - j * 0.06), R * 0.92, 3.1], (x) => [...mixc(mixc(dress, dress.map((v) => v * 1.7 + 0.02), 0.35 * noise(x.ang * 2, u)), trim, ss(0.3, 0.12, abs(abs(x.ang) - 2.5) / 2)), 0.3], { group: `sode${s}${j}`, k: 1, axis: fwd });
      }
      if (s > 0) RH = h; else LH = h;
    }
    WEAPON[K.weapon]?.(body, K, m, RH, LH, D);
    head(body, info, m, U, y, flow, tuft);
  };

  // ---------- 머리 ----------
  function head(body, info, m, U, y, flow, tuft) {
    const z = D.hs, ha = y * 0.45 + (m.head ?? 0) * 0.3, hd = U(og ? 4.4 : 1.6, 0, og ? 41.4 + (b - 1) * 4 : 40.4), a = -0.1 - m.lean * 0.3;
    const H = (f, r, u) => { const f2 = (f * cos(a) - u * sin(a)) * z, u2 = (f * sin(a) + u * cos(a)) * z; return [hd[0] + f2 * cos(ha) - r * z * sin(ha), hd[1] + f2 * sin(ha) + r * z * cos(ha), hd[2] + u2]; };
    const F = (f, r, u) => H(f, r, u).map((v, i) => v - hd[i]), ax = unitv(F(1, 0, 0)), G = (rf, rr, ru) => [rf * z, rr * z, ru * z];
    const face = K.ogre ? skin : (x) => mixc(skinC, hex('#a8653f'), 0.35 * noise(x.ang * 3, x.u * 4)), J = m.jaw;
    body.tube(U(og ? 1.6 : 0.4, 0, 30), H(-1.4, 0, -4), (og ? 5.6 : 3.7) * b, 3.4 * z, skin, { group: 'head', k: 4 });
    body.blob(H(-0.4, 0, 1.4), G(6.4, 5.7, 6.4), face, { group: 'head', k: 3, axis: ax });
    body.blob(H(1.6, 0, -3.4 - J * 0.6), og ? G(5.2, 5.4, 4.2) : G(4.6, 4.5, 4), face, { group: 'head', k: 3, axis: ax });
    if (og) {
      // 튀어나온 눈두덩과 주먹코
      body.tube(H(5, -3.6, 2.7), H(5, 3.6, 2.7), 1.5 * z, 1.5 * z, face, { group: 'head', k: 2 });
      body.blob(H(7, 0, -0.9), G(1.7, 2, 1.5), [...hex(K.nose), 0.12], { group: 'head', k: 1.4 });
      for (const s of [-1, 1]) body.blob(H(6.6, s * 1.7, -1.3), G(1, 0.95, 0.9), hex(K.nose), { group: 'head', k: 0.8 });
    } else body.tube(H(5.5, 0, 1.6), H(6.9, 0, -1), 0.9 * z, 1.4 * z, hex(K.nose), { group: 'head', k: 1.6 });
    const brow = K.bald ? '#2a1c16' : K.hair;
    for (const s of [-1, 1]) {
      body.blob(H(4.3, s * 3, -0.9), G(1.9, 1.9, 1.5), face, { group: 'head', k: 2 });
      const e1 = og ? H(-1.6, s * 8, 1.6) : H(-0.8, s * 5.9, -0.2);
      body.blob(e1, og ? G(1.2, 2.4, 1.5) : G(1.5, 0.8, 2), skin, { group: 'head', k: 1.2 });
      const nz0 = F(1, s * 0.45, 0), er = og ? 1.3 : 1;
      body.mark([H(5.9, s * 2.4, 1.1), H(5.4, s * 1.1, 0.9), H(4.9, s * 3.9, 1.3)], (g, [q, p, r]) => {
        const w = max(0.7, abs(p[0] - r[0]) * 0.5) * er;
        if (m.wince) { stroke(g, poly2(p, r), '#1c0e0c', 0.9 * er); return; }
        g.fillStyle = og ? 'rgba(10,8,14,.75)' : 'rgba(70,34,22,.55)'; g.fill(ellipse(q[0], q[1], w * 1.35, 1.35 * er));
        g.fillStyle = K.eye; g.fill(ellipse(q[0], q[1] + 0.05, w, 0.8 * er));
        g.fillStyle = og ? '#6a1408' : '#1a0e0a'; g.fill(ellipse(q[0], q[1], 0.6 * er, 0.78 * er));
        stroke(g, poly2([p[0], p[1] - 0.6 * er], [q[0], q[1] - 0.8 * er], [r[0], r[1] - 0.5 * er]), '#140a0a', 0.6);
      }, { normal: nz0, slack: 2.8 });
      if (!K.blindBrow) body.mark([H(6.5, s * 0.9, 1.9), H(6.1, s * 2.6, 3.2), H(4.7, s * 4.6, og ? 4.3 : 3.2)], (g, q) => stroke(g, smooth(q, false), brow, og ? 1.9 : 1.25), { normal: nz0, slack: 3 });
      if (K.eyeGlow !== 'rgba(0,0,0,0)' && !m.wince && body.dirv(nz0)[2] > 0.1) body.light(H(6, s * 2.4, 1.1), (g, x, v) => glow(g, x, v, og ? 4.2 : 3.4, K.eyeGlow));
    }
    if (K.mask) {
      const mk = cloth(K.mask, 0.3, 8);
      body.blob(H(1.9, 0, -3 - J * 0.5), G(5.4, 5.4, 4.3), mk, { group: 'mask', k: 1.5, axis: ax }).tube(H(1, 0, -5), U(1.4, 0, 31), 4.6 * z, 5, mk, { group: 'mask', k: 3 });
    } else {
      body.mark([H(6.2, 0, -3.9)], (g, [q], nz) => {
        const w = (og ? 3.2 : 1.7) * max(0.4, nz), o = (og ? 0.7 : 0.45) + J * (og ? 1.5 : 0.9);
        g.fillStyle = '#3a0e10'; g.fill(ellipse(q[0], q[1], w, o));
        if (J > 0.4) { g.fillStyle = '#efe4cc'; g.fill(ellipse(q[0], q[1] - o * 0.6, w * 0.76, o * 0.3)); }
        if (og && !K.fangs) stroke(g, poly2([q[0] - w, q[1]], [q[0] + w, q[1]]), '#1a0a0a', 0.5);
      }, { normal: ax, slack: 3.2 });
      if (K.fangs) for (const s of [-1, 1]) body.tube(H(5.9, s * 2.2, -4.6 - J), H(6.7, s * 2.5, -1.7 - J * 0.6), 0.75 * z, 0.16, [...hex('#f8eed4'), 0.4], { group: 'fang', k: 0.3 });
      const beard = (n, len, more) => tuft(n, len, F(0.15, 0, -1), { tint: 0.5, w: 0.75, color: hairC, ...more });
      if (K.beard || (!og && K.beard !== false)) {
        body.blob(H(1.9, 0, -5.4 - J * 0.8), G(4.5, 4.5, 2.7), hairM, { group: 'beard', k: 1, axis: ax, fur: beard(240, og ? 6.4 : 4.2) });
        for (const s of [-1, 1]) body.tube(H(6, s * 0.7, -2.5), H(4.6, s * 3.5, -3.9), 0.95 * z, 0.7 * z, hairM, { group: 'beard', k: 1, fur: beard(40, 2, { flow: F(0, s, -0.6) }) }).tube(H(0.4, s * 5.4, -0.5), H(1.4, s * 4.6, -4), 0.9 * z, 1.7 * z, hairM, { group: 'beard', k: 1.5, fur: beard(60, 2.6) });
      }
    }
    if (!K.bald && K.hat !== 'hood') {
      const wild = og ? 1.5 : 1;
      body.blob(H(-1.4, 0, 3.6), G(6.8, 6.2, 5.6), hairM, { group: 'hair', k: 2, axis: ax, fur: tuft(190, 3.4 * wild, F(-0.7, 0, -0.5), { lift: 0.3, tint: 0.6, arc: [PI, 2.5] }) });
      body.blob(H(-4.4, 0, -0.6), G(3.4, 5.3, 4.8), hairM, { group: 'hair', k: 2, fur: tuft(170, 5 * wild, F(-0.3, 0, -1), { lift: 0.35, tint: 0.6 }) });
      if (og) {
        // 어깨를 덮은 산발
        const sway = flow * 1.4;
        body.tube(H(-4.6, 0, 0), add(U(-9.4 * b, 0, 24), [sway, 0, 0]), 5.4 * z, 4.8, hairM, { group: 'hair', k: 4, wide: 1.25, ref: [-1, 0, 0], disp: (t, q) => 0.7 * sin(q * 8 + t * 4), fur: tuft(330, 7.5, [-0.25, 0, -1], { lift: 0.4, tint: 0.55, w: 0.9 }) });
      }
      if (K.topknot || (!og && !K.hat)) body.tube(H(-2.6, 0, 8.2), H(-3.4, 0, 11.6), 1.7 * z, 2.7 * z, hairM, { group: 'bun', k: 2, fur: tuft(80, 3.4 * wild, 1, { lift: 0.8, tint: 0.6, mess: 1 }) }).tube(H(-2.4, 0, 7.8), H(-2.7, 0, 9.4), 2.2 * z, 2.1 * z, hex('#b0282e'), { group: 'tie', k: 0.6 });
    }
    HATS[K.hat]?.(body, { K, H, F, G, ax, z, flow, m, tuft, D });
  }
}

/** 칼. 날은 얇으므로 면으로 그리되, 몸에 가려진 토막은 빼고 그린다 */
function blade(body, d, at, { len, w, curve, iron, edge }) {
  const e = unitv(cross(cross(d, [0, 0, 1]), d)), N = 18, back = (t) => at(4.8 + t * len, curve * t * t), wide = (t) => w * (t < 0.8 ? 1 - t * 0.12 : ((1 - t) / 0.2) * 0.9), body2 = hex(iron).map((v) => (v * 200) | 0), lit = hex(iron).map((v) => min(255, v * 275) | 0);
  for (let i = 0; i < N; i++) {
    const t0 = i / N, t1 = min(1, (i + 1.15) / N), c = [back(t0), back(t1)], q = [wide(t0), max(0, wide(t1))], pt = (n, k) => add(c[n], e.map((v) => v * q[n] * k));
    body.mark([mid(c[0], c[1], 0.5), pt(0, 1), pt(1, 1), pt(1, -1), pt(0, -1), pt(0, -0.35), pt(1, -0.35), pt(0, 0.4), pt(1, 0.4)], (g, [, a, b2, c2, d2, f0, f1, u0, u1]) => {
      const thin = abs((a[0] - d2[0]) * (b2[1] - a[1]) - (a[1] - d2[1]) * (b2[0] - a[0])) < 1.6;
      g.fillStyle = `rgb(${body2})`; g.fill(poly2(a, b2, c2, d2));
      stroke(g, poly2(a, b2), '#4a525e', thin ? 1.1 : 0.7);
      g.fillStyle = `rgb(${lit})`; g.fill(poly2(f0, f1, c2, d2));
      stroke(g, poly2(u0, u1), edge ?? 'rgba(70,80,94,.55)', edge ? 0.8 : 0.4);
    }, { slack: 1.5 });
  }
}
const WEAPON = {
  blade(body, K, m, RH) {
    const d = unitv(m.blade), at = (k, b = 0) => add(RH, d.map((v, i) => v * k + (i === 2 ? b : 0))), len = (K.bladeLen ?? 56) * 0.72, w = 1.4 + (K.bladeWidth ?? 5) * 0.3, metal = [...hex(K.trim), 0.45];
    body.tube(at(-7.5), at(4), 1.2, 1.3, (x) => mixc(hex('#2e1c14'), hex(K.trim).map((v) => v * 0.7), ss(0.5, 0.8, wave(x.u * 6 + x.ang * 0.32))), { group: 'grip', k: 0.8 });
    body.blob(at(-7.8), [1.3, 1.5, 1.5], metal, { group: 'metal2', k: 0.6, axis: d }).blob(at(4.4), [0.8, 2.4 + w * 0.3, 2.4 + w * 0.3], metal, { group: 'metal2', k: 0.6, axis: d });
    blade(body, d, at, { len, w, curve: w > 3 ? 7 : 5, iron: K.iron, edge: K.edge });
  },
  club(body, K, m, RH, LH, D) {
    // 쇠테를 두르고 징을 박은 도깨비방망이
    const z = D.fist * 0.86, d = unitv(m.blade), at = (k) => add(RH, d.map((v) => v * k * z)), wood = hex(K.wood), iron = [...hex(K.iron), 0.5], n = unitv(cross(d, [0.3, 0.2, 1])), q = cross(d, n);
    const grain = (x) => mixc(mixc(wood, wood.map((v) => v * 1.5), noise(x.ang * 5, x.u * 3) * 0.6), wood.map((v) => v * 0.4), ss(0.6, 0.85, noise(x.ang * 9 + 4, x.u * 2)) * 0.7);
    body.tube(at(-6), at(7), 1.7 * z, 2.1 * z, (x) => mixc(hex(K.rope), hex(K.rope).map((v) => v * 0.45), ss(0.5, 0.9, wave(x.u * 6 + x.ang * 0.3))), { group: 'club', k: 2 });
    body.tube(at(6), at(33), 2.4 * z, 5.4 * z, grain, { group: 'club', k: 2.4, disp: (t, a) => 0.3 * sin(a * 3 + t * 5) });
    for (const t of [13, 25.5]) { const r = 2.4 + ((t - 6) / 27) * 3; body.tube(at(t - 1.1), at(t + 1.1), (r + 0.35) * z, (r + 0.6) * z, iron, { group: `ring${t}`, k: 0.6, flat: true }); }
    for (const [t, off] of [[19.4, 0], [30.6, 0.5]]) for (let i = 0; i < 6; i++) { const a = ((i + off) / 6) * PI * 2, r = (2.4 + ((t - 6) / 27) * 3) * z, v = n.map((c, j) => c * cos(a) + q[j] * sin(a)); body.tube(add(at(t), v.map((c) => c * r * 0.9)), add(at(t), v.map((c) => c * (r + 1.9 * z))), 1.15 * z, 0.3 * z, iron, { group: 'stud', k: 0.3 }); }
    if (m.slam) body.light(at(33), (g, x, y) => { glow(g, x, y + 3, 15, 'rgba(255,196,110,.42)'); });
  },
  spear(body, K, m, RH) {
    const d = unitv(m.blade), at = (k) => add(RH, d.map((v) => v * k)), wood = hex(K.wood), iron = [...hex(K.iron), 0.55], ref = cross(d, [0, 1, 0]);
    body.tube(at(-26), at(37), 1.1, 1.1, (x) => mixc(wood, wood.map((v) => v * 1.5), noise(x.ang * 4, x.u * 9) * 0.6), { group: 'shaft', k: 1 });
    body.tube(at(36), at(41), 2.3, 2.5, iron, { group: 'tip', k: 1.4, wide: 0.42, ref }).tube(at(41), at(51), 2.5, 0.15, iron, { group: 'tip', k: 1.4, wide: 0.42, ref });
    body.blob(at(35), [1.8, 1.8, 1.8], hex(K.cloth), { group: 'tassel', k: 1, fur: [{ n: 90, len: 6, flow: [-0.2, 0, -1], lift: 0.3, tint: 0.4, w: 0.8 }] });
  },
  staff(body, K, m, RH) {
    // 고리를 단 석장
    const d = unitv(m.blade), at = (k) => add(RH, d.map((v) => v * k)), n = unitv(cross(d, [0, 1, 0])), gold = [...hex(K.trim), 0.55], c = at(45);
    body.tube(at(-26), at(39), 1.15, 1.15, hex(K.wood), { group: 'shaft', k: 1 }).tube(at(36), at(40), 1.7, 1.5, gold, { group: 'cap', k: 0.6 });
    const ring = (o, r, w, g) => { const p = (i) => { const a = (i / 10) * PI * 2; return add(o, d.map((v, j) => v * cos(a) * r + n[j] * sin(a) * r)); }; for (let i = 0; i < 10; i++) body.tube(p(i), p(i + 1), w, w, gold, { group: g, k: 0.4 }); };
    ring(c, 5, 0.85, 'ringA'); for (const s of [-1, 1]) ring(add(c, add(n.map((v) => v * s * 5), [0, 0, -2])), 1.9, 0.45, `ringB${s}`);
  },
  bow(body, K, m, RH, LH) {
    // 왼손의 활과, 당긴 시위에 걸린 화살
    const k0 = m.draw ?? 0, wood = hex(K.wood), at = (u, f) => add(LH, [f, 0, u]), pts = [[-23, -8.5 - k0 * 5], [-19, -4 - k0 * 3], [-9, 0.8], [0, 0.4], [9, 0.8], [19, -4 - k0 * 3], [23, -8.5 - k0 * 5]].map(([u, f]) => at(u * (1 - k0 * 0.06), f)), r = [0.5, 0.95, 1.35, 1.5, 1.35, 0.95, 0.5];
    for (let i = 0; i < 6; i++) body.tube(pts[i], pts[i + 1], r[i], r[i + 1], (x) => mixc(wood, hex(K.trim), i === 2 || i === 3 ? 0.55 * ss(0.4, 0.8, wave(x.u * 5)) : 0), { group: 'bow', k: 1 });
    const nock = m.draw ? add(RH, [1.4, -1, 0]) : null, str = nock ? [pts[0], nock, pts[6]] : [pts[0], mid(pts[0], pts[6], 0.5), pts[6]];
    body.mark(str, (g, q) => stroke(g, poly2(...q), 'rgba(244,238,220,.9)', 0.55), { slack: 30 });
    if (m.draw > 0.2) { const tip = add(LH, [7, 0, 1.4]); body.tube(add(nock, [-1, 0, 0]), tip, 0.55, 0.55, hex('#cdb07c'), { group: 'arrow', k: 0.4 }).tube(tip, add(tip, [3.6, 0, 0]), 1.1, 0.15, [...hex(K.iron), 0.5], { group: 'arrowtip', k: 0.4 }); }
    // 등에 멘 화살통
    const q0 = [-9.5, 5, HIP + 12], q1 = [-11, 8.5, HIP + 30];
    body.tube(q0, q1, 2.6, 3, cloth('#5a3a24', 0.3, 5), { group: 'quiver', k: 1 });
    for (const j of [-1.2, 0, 1.2]) body.tube(add(q1, [j * 0.6, j, 0]), add(q1, [j * 0.6 - 1, j + 1, 6]), 0.4, 0.9, hex('#e8e0d0'), { group: 'fletch', k: 0.5, wide: 0.4 });
  },
};

const straw = (n) => (x) => mixc(hex('#cda862'), hex('#7c5a2a'), ss(0.45, 0.9, wave(x.ang * n)) * 0.45 + ss(0.5, 0.95, wave(x.u * 6)) * 0.35);
/** 투구의 골. 정수리에서 아래로 내려오는 이음매가 보인다 */
const helmet = (c, trim) => (x) => [...mixc(mixc(c, c.map((v) => v * 1.7 + 0.03), ss(0.7, 0.2, wave(x.ang * 1.6)) * 0.4), trim, ss(0.14, 0.04, wave(x.ang * 1.6)) * 0.6), 0.45];
const HATS = {
  // 산적의 해진 패랭이
  straw(body, { K, H, ax, z, F }) {
    const up = unitv(F(0, 0, 1));
    body.tube(H(-0.8, 0, 4.4), H(-0.9, 0, 5.4), 12.6 * z, 11 * z, straw(6), { group: 'hat', k: 2, flat: true, ref: ax, disp: (t, a) => 0.5 * sin(a * 3 + 1) - noise(a * 6, 2) * 0.8 });
    body.tube(H(-0.9, 0, 5.4), H(-1.2, 0, 11.2), 6.6 * z, 4.9 * z, straw(4), { group: 'hat', k: 3, ref: ax }).tube(H(-0.9, 0, 5.8), H(-0.95, 0, 7.4), 6.9 * z, 6.6 * z, hex(K.cloth), { group: 'hatband', k: 0.6, flat: true, ref: ax });
    void up;
  },
  band(body, { K, H, F, z, ax, flow }) {
    const c = cloth(K.cloth, 0.4, 4), kn = H(-7.6, 0.6, 4);
    body.tube(H(-0.7, 0, 2.9), H(-1, 0, 5.6), 7.05 * z, 6.9 * z, c, { group: 'band', k: 1, flat: true, wide: 0.93, ref: ax, disp: (t, q) => 0.18 * sin(t * 8 + q * 2) });
    body.blob(kn, [1.5, 1.7, 1.5], c, { group: 'bandk', k: 1 }).tube(kn, add(kn, F(-5 - abs(flow) * 1.8, -2.4, -5 + flow)), 1, 1.5, c, { group: 'bandk', k: 1, wide: 0.45 }).tube(kn, add(kn, F(-3.6 - abs(flow) * 2.2, 2.8, -7 + flow)), 1, 1.4, c, { group: 'bandk', k: 1, wide: 0.45 });
  },
  // 옻칠한 넓은 전립
  jingasa(body, { K, H, z, ax }) {
    const c = hex(K.hatColor), mat = (x) => [...mixc(mixc(c, c.map((v) => v * 1.9 + 0.05), ss(0.6, 0.1, abs(x.ang) / PI) * 0.5), hex(K.trim), ss(0.1, 0.05, x.u)), 0.5];
    body.tube(H(-0.6, 0, 3.6), H(-0.8, 0, 10.6), 11.6 * z, 1.4 * z, mat, { group: 'hat', k: 1, flat: true, ref: ax });
    body.mark([H(7.4, 0, 6)], (g, [q], nz) => { g.fillStyle = K.trim; g.fill(ellipse(q[0], q[1], 1.7 * max(0.3, nz), 1.7)); g.fillStyle = K.hatColor; g.fill(ellipse(q[0], q[1], 0.8 * max(0.3, nz), 0.8)); }, { normal: ax, slack: 4 });
  },
  // 앞에 뿔 장식을 단 투구와 목가리개
  kabuto(body, { K, H, G, z, ax }) {
    const c = hex(K.hatColor), gold = [...hex(K.trim), 0.55], cs = K.crestSize ?? 1;
    body.blob(H(-1, 0, 3.8), G(7.5, 7, 6.6), helmet(c, hex(K.trim)), { group: 'helm', k: 1, axis: ax });
    // 목을 덮어 층층이 퍼진 자락
    for (const [j, u] of [[0, 1.6], [1, -0.8], [2, -3.2]]) body.tube(H(-2.2, 0, u + 1.6), H(-3 - j * 0.3, 0, u - 0.8), (7.1 + j * 0.9) * z, (7.9 + j * 0.9) * z, (x) => [...mixc(c.map((v) => v * 1.25), hex(K.trim), ss(0.8, 0.9, x.u) * 0.7), 0.35], { group: `neck${j}`, k: 0.6, flat: true, ref: ax, disp: (t, a) => (abs(a) < 1.15 ? -9 : 0) });
    body.tube(H(4.4, -4.6, 4), H(4.4, 4.6, 4), 1.1 * z, 1.1 * z, c, { group: 'peak', k: 1 }).blob(H(6.6, 0, 5.4), G(0.8, 1.9, 1.9), gold, { group: 'crest', k: 0.6, axis: ax });
    for (const s of [-1, 1]) { const p = [H(6.6, s * 0.8, 5.8), H(6.9, s * 3.4, 9.4), H(6.4, s * 4.8 * cs, 13 * cs), H(5.8, s * 4.4 * cs, 16.4 * cs)]; for (let i = 0; i < 3; i++) body.tube(p[i], p[i + 1], [1.25, 1.15, 0.85][i] * z, [1.15, 0.85, 0.2][i] * z, gold, { group: `crest${s}`, k: 0.8, wide: 0.5, ref: [0, 1, 0] }); }
  },
  // 머리를 감싼 복면
  hood(body, { K, H, F, G, ax, flow }) {
    const c = cloth(K.mask, 0.3, 8), kn = H(-7.2, 0, 2.4);
    body.blob(H(-1.6, 0, 3.2), G(7, 6.5, 6.4), c, { group: 'hood', k: 2, axis: ax, disp: (t, a) => 0.25 * sin(a * 6 + t * 5) }).tube(H(-3, 0, 1), H(-3.4, 0, -5), G(5.4, 0, 0)[0], G(5.2, 0, 0)[0], c, { group: 'hood', k: 3 });
    body.blob(kn, [1.4, 1.6, 1.4], c, { group: 'hoodk', k: 1 }); for (const s of [-1, 1]) body.tube(kn, add(kn, F(-5 - abs(flow) * 2, s * 3, -5 + flow * 2 + s)), 0.9, 1.3, c, { group: 'hoodk', k: 1, wide: 0.45 });
  },
  horns(body, { K, H, z }) {
    const c = hex(K.horn), mat = (x) => [...mixc(mixc(c, hex('#f0e2c4'), ss(0.45, 1, x.u)), c.map((v) => v * 0.4), ss(0.55, 0.95, wave(x.u * 9)) * 0.4), 0.3];
    for (const s of [-1, 1]) { const p = [H(2.4, s * 3.4, 5.6), H(3, s * 5.8, 9.4), H(4, s * 6.6, 13.4), H(6, s * 5.8, 16.8)]; for (let i = 0; i < 3; i++) body.tube(p[i], p[i + 1], [2, 1.6, 1.05][i] * z, [1.6, 1.05, 0.2][i] * z, mat, { group: `horn${s}`, k: 1, uv: [i / 3, (i + 1) / 3] }); }
  },
  // 절을 지키던 신장의 투구
  helm(body, { K, H, G, z, ax }) {
    const c = hex(K.torso), gold = [...hex(K.trim), 0.5], gem = hex(K.crack ?? '#6ad0ff');
    body.blob(H(-1, 0, 4), G(7.6, 7, 6.8), helmet(c, hex(K.trim)), { group: 'helm', k: 1, axis: ax }).tube(H(-0.8, 0, 2.6), H(-0.9, 0, 4.4), 7.9 * z, 7.7 * z, gold, { group: 'rim', k: 0.8, flat: true, ref: ax, wide: 0.93 });
    body.tube(H(-1.2, 0, 10), H(-1.4, 0, 15), 1.1 * z, 0.5 * z, gold, { group: 'spike', k: 0.8 }).blob(H(-1.4, 0, 15.8), G(1.4, 1.4, 1.8), [...gem, 0.4], { group: 'gem', k: 0.4 });
    for (const s of [-1, 1]) { for (const [f, u, l] of [[-1, 6, 7], [-2.4, 4.6, 6], [-3.8, 3.2, 5]]) body.tube(H(f, s * 6.6, u), H(f - 3.4, s * (6.6 + l * 0.7), u + l), 1.5 * z, 0.35 * z, gold, { group: `wing${s}`, k: 0.6, wide: 0.45, ref: [1, 0, 0] }); body.tube(H(-1.4, s * 6.8, 2), H(-0.6, s * 6, -5), 2.4 * z, 2.9 * z, c, { group: `cheek${s}`, k: 1, wide: 0.35, ref: [1, 0, 0] }); }
    body.blob(H(6.8, 0, 4.6), G(1.1, 1.8, 2), [...gem, 0.6], { group: 'gem', k: 0.4, axis: ax });
  },
  // 구슬을 박은 금띠. 도깨비에게는 뿔을 달지 않는다
  kingBand(body, { K, H, G, z, ax }) {
    const gold = [...hex(K.trim), 0.6];
    body.tube(H(-0.7, 0, 3.2), H(-1, 0, 5.8), 7.3 * z, 7.1 * z, (x) => [...mixc(hex(K.trim), hex(K.trim).map((v) => v * 0.45), ss(0.5, 0.85, wave(x.ang * 3)) * 0.5), 0.6], { group: 'band', k: 1, flat: true, wide: 0.93, ref: ax });
    body.blob(H(6.4, 0, 5), G(1.5, 2.3, 2.5), gold, { group: 'mount', k: 0.6, axis: ax }).blob(H(7.4, 0, 5), G(1.2, 1.6, 1.8), [...hex('#4fe0ff'), 0.7], { group: 'gem', k: 0.4, axis: ax });
    for (const s of [-1, 1]) body.tube(H(5.4, s * 2.6, 5.4), H(4, s * 4.6, 9.6), 1.2 * z, 0.3 * z, gold, { group: 'leaf', k: 0.6, wide: 0.45, ref: [0, 1, 0] });
  },
  crown(body, o) {
    HATS.horns(body, o);
    const { K, H, z, ax } = o, gold = [...hex(K.trim), 0.6];
    body.tube(H(-0.7, 0, 3.2), H(-1, 0, 5.4), 7.3 * z, 7.2 * z, gold, { group: 'band', k: 1, flat: true, wide: 0.93, ref: ax });
    for (const a of [-1.3, -0.65, 0, 0.65, 1.3]) { const p = (r, u) => H(-0.8 + cos(a) * r, sin(a) * r * 0.93, u); body.tube(p(7, 5), p(7.6, 10.6 - abs(a) * 1.6), 1.3 * z, 0.2 * z, gold, { group: 'crown', k: 0.8, wide: 0.6 }).blob(p(7.5, 5), [0.9 * z, 0.9 * z, 0.9 * z], [...hex('#d02a2a'), 0.6], { group: 'ruby', k: 0.2 }); }
  },
};
const brute = (look, more = {}) => { const K = { ...DOKKAEBI, ...look }; return { pose: figure(K), render: renderOrganic, pad: 5, scale: 0.95, ...more }; };
const HUMAN = { skin: '#c99a74', skinD: '#2b2422', nose: '#d3a27c', eye: '#f7f0e4', eyeGlow: 'rgba(0,0,0,0)', fangs: false, tattoo: null, bead: null, lineDark: 'rgba(60,30,20,.6)' };
const WILD = { ogre: true, tattoo: null, bead: null, pattern: false, topknot: false };
export const dokkaebi = brute({ ogre: true });
const PERSON = { ...HUMAN, pattern: false, beard: false, build: 0.72, topknot: false };
export const thief = brute({ ...PERSON, torso: '#2f3a34', arm: '#2f3a34', fore: '#4a3a2a', leg: '#262c2a', tiger: '#3a3428', cloth: '#5a6a3a', hem: '#22261e', weapon: 'blade', bladeWidth: 3.4, bladeLen: 38, iron: '#b8c0c8', hat: 'band', mask: '#5a4a34' }, { scale: 1.00 });
export const banditArcher = brute({ ...PERSON, torso: '#6a5636', arm: '#5a4a32', fore: '#7a4a2a', leg: '#3a3228', tiger: '#4a3a26', cloth: '#8c5a24', hem: '#2e2418', weapon: 'bow', wood: '#7a4a24', iron: '#c0c4c8', hat: 'straw' }, { scale: 1.00 });
export const thiefAssassin = brute({ ...PERSON, torso: '#1e1c26', arm: '#1e1c26', fore: '#4a1c24', leg: '#17161e', tiger: '#232030', cloth: '#6a1a28', hem: '#120f18', collar: '#6a1a28', weapon: 'blade', bladeWidth: 2.8, bladeLen: 34, iron: '#9ad08a', edge: 'rgba(80,200,60,.8)', hat: 'hood', mask: '#1a1822', eye: '#ffd0a0' }, { scale: 1.00, rim: 'rgba(200,150,220,.6)' });
export const campGuard = brute({ ...HUMAN, torso: '#4a3a30', arm: '#3a322c', fore: '#5a4030', leg: '#302a26', plates: true, tiger: '#3a2a20', cloth: '#7a2420', trim: '#a8824a', hem: '#5a4024', pattern: false, build: 0.88, weapon: 'spear', wood: '#5a3a20', iron: '#c8ced6', topknot: true }, { scale: 0.98 });
export const banditChief = brute({ ...HUMAN, torso: '#5a1f22', arm: '#2f2a30', fore: '#7a5630', leg: '#2c282e', collar: '#e4c890', cloth: '#8c1f24', build: 0.94, weapon: 'blade', bladeWidth: 7.5, iron: '#bcc4cf', hat: 'band' }, { scale: 0.98 });
export const banditKing = brute({ ...HUMAN, torso: '#1f3a2a', arm: '#2a2420', fore: '#8a6a34', leg: '#262220', plates: true, crack: '#e8c050', cloth: '#1f5a34', trim: '#e0b04a', hem: '#e0b04a', build: 1.06, weapon: 'blade', bladeWidth: 9.5, bladeLen: 60, iron: '#d0d6de', edge: 'rgba(40,120,70,.8)', hair: '#2a1c16' }, { scale: 0.90, rim: 'rgba(255,215,130,.85)' });
// 바다를 건너온 침략군. 조선의 군졸과 헷갈리지 않게 검붉은 갑옷과 짙은 남색으로 통일한다
const WAKO = { ...PERSON, trim: '#b8862e', rope: '#8a7a5a' };
export const wakoSoldier = brute({ ...WAKO, torso: '#2a2c3a', arm: '#4a4a5a', fore: '#6a2424', leg: '#5a5448', plates: true, tiger: '#2a2c3a', cloth: '#7a1c20', hem: '#7a1c20', weapon: 'spear', wood: '#3a2418', iron: '#c4ccd6', hat: 'jingasa', hatColor: '#1c1c26' }, { scale: 1.00 });
export const wakoArcher = brute({ ...WAKO, torso: '#4a2a28', arm: '#7a7060', fore: '#3a3a4a', leg: '#4a4438', tiger: '#3a2a2a', cloth: '#2a3458', hem: '#2a3458', collar: '#d8ccb0', weapon: 'bow', wood: '#2a1614', iron: '#c4ccd6', hat: 'jingasa', hatColor: '#5a1a1c' }, { scale: 1.00 });
export const ninja = brute({ ...WAKO, torso: '#1a2238', arm: '#1a2238', fore: '#0e1424', leg: '#141a2c', tiger: '#1a2238', cloth: '#0e1424', hem: '#0e1424', collar: '#2a3658', weapon: 'blade', bladeWidth: 2.4, bladeLen: 36, iron: '#c8d4e4', hat: 'hood', mask: '#141c30', build: 0.68 }, { scale: 1.00, rim: 'rgba(140,170,255,.7)' });
export const armedAssassin = brute({ ...WAKO, torso: '#3a1c2a', arm: '#2a1620', fore: '#6a5a48', leg: '#241822', tiger: '#4a2434', cloth: '#a02a34', hem: '#a02a34', collar: '#a02a34', weapon: 'blade', bladeWidth: 3, bladeLen: 50, iron: '#dce4ec', hat: 'band', mask: '#4a1a24' }, { scale: 1.00, rim: 'rgba(255,150,160,.6)' });
export const wakoMonk = brute({ ...WAKO, bald: true, torso: '#8a5a24', arm: '#d8d0bc', fore: '#c09a70', leg: '#3a3430', tiger: '#e0d8c4', cloth: '#8a5a24', hem: '#8a7a5a', collar: '#efe8d4', bead: '#4a2416', weapon: 'staff', wood: '#4a2c18', trim: '#d8a83a', build: 0.84 }, { scale: 0.99 });
export const samurai = brute({ ...WAKO, torso: '#5a1418', arm: '#2a2430', fore: '#3a1418', leg: '#2a2430', plates: true, tiger: '#4a1216', cloth: '#1c1c28', hem: '#b8862e', weapon: 'blade', bladeWidth: 3.2, bladeLen: 58, iron: '#e0e8f0', hat: 'kabuto', hatColor: '#1c1a24', mask: '#3a1014', build: 0.88 }, { scale: 0.98, rim: 'rgba(255,170,150,.6)' });
export const wakoCaptain = brute({ ...WAKO, torso: '#1c2c50', arm: '#2a2a38', fore: '#1c2c50', leg: '#262634', plates: true, tiger: '#1a2440', cloth: '#a81c24', hem: '#d8a83a', trim: '#d8a83a', weapon: 'blade', bladeWidth: 4, bladeLen: 62, iron: '#e4ecf4', hat: 'kabuto', hatColor: '#16203c', mask: '#0e1424', eye: '#ffb04a', eyeGlow: 'rgba(255,150,50,.5)', build: 0.98 }, { scale: 0.94, rim: 'rgba(160,190,255,.8)' });
export const wakoWarlord = brute({ ...WAKO, torso: '#17141a', arm: '#5a1216', fore: '#17141a', leg: '#241a20', plates: true, crack: '#e02a24', tiger: '#17141a', cloth: '#b01a1c', hem: '#e8b84a', trim: '#e8b84a', weapon: 'blade', bladeWidth: 5, bladeLen: 66, iron: '#f0e4e0', edge: 'rgba(200,30,30,.8)', hat: 'kabuto', hatColor: '#6a1014', crestSize: 1.35, mask: '#17080a', eye: '#ff4a2a', eyeGlow: 'rgba(255,70,40,.8)', build: 1.08 }, { scale: 0.88, rim: 'rgba(255,170,120,.9)' });
export const mountainGhost = brute({ ...WILD, skin: '#6d7f56', skinD: '#3f4c30', nose: '#81946a', hair: '#2f3d20', tiger: '#5e5130', cloth: '#4d5a2a', hem: '#8a9a50', trim: '#8a9a50', rope: '#7d6a3e', eye: '#e8ffb0', eyeGlow: 'rgba(200,255,120,.5)', wood: '#4a3a22', iron: '#6d7a42', lineDark: 'rgba(26,36,16,.75)', lineLit: 'rgba(220,240,180,.3)' }, { rim: 'rgba(200,240,170,.55)' });
export const demon = brute({ ...WILD, skin: '#5a3452', skinD: '#331c32', nose: '#7a4a6c', hair: '#130a14', tiger: '#2c2430', cloth: '#571c44', hem: '#8a6a9a', trim: '#a88ac0', eye: '#ff5a5a', eyeGlow: 'rgba(255,60,80,.6)', wood: '#33262c', iron: '#8a8494', hat: 'horns', horn: '#8d7a74', beard: false, lineDark: 'rgba(24,8,26,.8)', lineLit: 'rgba(230,190,240,.28)' }, { rim: 'rgba(210,150,255,.6)' });
export const rakshasa = brute({ ...WILD, skin: '#a5402e', skinD: '#662319', nose: '#c0543c', hair: '#e0d6c8', tiger: '#3b2a24', cloth: '#d08a2c', hem: '#d8a748', eye: '#ffe86a', build: 0.95, weapon: 'blade', bladeWidth: 6, iron: '#9aa2ae', edge: 'rgba(200,60,30,.7)', hat: 'horns', horn: '#3a2a26', lineDark: 'rgba(60,10,8,.75)', lineLit: 'rgba(255,210,170,.3)' });
export const guardian = brute({ ...WILD, skin: '#8d8f8c', skinD: '#5a5c5c', nose: '#9c9e9a', hair: '#4b4d50', torso: '#6b6f70', arm: '#7d807f', fore: '#5c605f', leg: '#747876', plates: true, tiger: '#565a5c', cloth: '#7a3a2c', trim: '#c2a25a', hem: '#c2a25a', rope: '#a38a50', eye: '#8fe8ff', eyeGlow: 'rgba(110,220,255,.7)', fangs: false, hat: 'helm', wood: '#6b6459', iron: '#c2a25a', build: 1.05 }, { rim: 'rgba(170,215,240,.65)' });
export const miasmaGhost = brute({ ...WILD, skin: '#54506e', skinD: '#2f2c44', nose: '#6b6688', hair: '#2f7a4a', tiger: '#2f3f34', cloth: '#3f6b2e', hem: '#8fd860', trim: '#8fd860', rope: '#5a7a3a', eye: '#c8ff5a', eyeGlow: 'rgba(170,255,70,.8)', wood: '#2f3a2a', iron: '#7fd04a', hat: 'horns', horn: '#6a8a4a', build: 1.1, lineDark: 'rgba(16,14,32,.8)', lineLit: 'rgba(170,255,150,.3)' }, { scale: 0.90, rim: 'rgba(170,255,120,.8)' });
export const rakshasaKing = brute({ ...WILD, skin: '#7d1f1c', skinD: '#430f10', nose: '#9c3428', hair: '#f2ead8', torso: '#2a1a1e', arm: '#8c2a22', fore: '#3a2226', leg: '#6d1b1a', plates: true, tiger: '#2a1618', cloth: '#c8761e', trim: '#ecb84a', hem: '#ecb84a', rope: '#c8963a', eye: '#fff07a', eyeGlow: 'rgba(255,190,40,.85)', weapon: 'blade', bladeWidth: 9, iron: '#c8ccd6', edge: 'rgba(255,90,20,.9)', hat: 'crown', horn: '#26181a', build: 1.1 }, { scale: 0.88, rim: 'rgba(255,170,90,.85)' });
export const ruinGuardian = brute({ ...WILD, skin: '#4a4c58', skinD: '#2a2c36', nose: '#5c5e6c', hair: '#20222a', torso: '#383b48', arm: '#4a4d5a', fore: '#2f323e', leg: '#414450', plates: true, crack: '#ffb03a', tiger: '#2e303c', cloth: '#5a1f26', trim: '#e6b84e', hem: '#e6b84e', rope: '#c8a040', eye: '#ffd06a', eyeGlow: 'rgba(255,180,60,.9)', fangs: false, hat: 'helm', wood: '#3a3430', iron: '#e6b84e', build: 1.2 }, { scale: 0.83, rim: 'rgba(255,215,140,.85)' });

export const nightThief = brute({ ...WILD, skin: '#4a6a8a', skinD: '#2a3c54', nose: '#5c80a0', hair: '#d8e8f4', tiger: '#2a3448', cloth: '#6a8aa8', hem: '#3a4a62', rope: '#8a7a5a', eye: '#eaffff', eyeGlow: 'rgba(200,250,255,.95)', weapon: 'none', build: 0.62, beard: false, fangs: true, lineDark: 'rgba(10,20,36,.75)', lineLit: 'rgba(200,240,255,.35)' }, { scale: 1.02, rim: 'rgba(170,230,255,.85)' });
export const tombGuard = brute({ ...WILD, skin: '#6a6a64', skinD: '#3c3e3a', nose: '#74746c', hair: '#8a8a80', torso: '#5a5c50', arm: '#4c4e46', fore: '#3e4038', leg: '#4a4c44', plates: true, crack: '#7ad0b0', tiger: '#3a3c34', cloth: '#4a2a28', trim: '#8a7a4a', hem: '#8a7a4a', rope: '#6a6040', eye: '#9affd8', eyeGlow: 'rgba(120,255,210,.8)', fangs: false, hat: 'helm', weapon: 'spear', wood: '#3a3228', iron: '#8a9a8a', build: 0.92 }, { rim: 'rgba(150,230,200,.7)' });
export const dueoksini = brute({ ...WILD, skin: '#3a2a3a', skinD: '#1c141e', nose: '#5a3a4a', hair: '#5a1a1c', tiger: '#241a24', cloth: '#7a1c1c', hem: '#5a3a2a', trim: '#8a5a3a', rope: '#6a4a34', eye: '#ffb02a', eyeGlow: 'rgba(255,140,30,.9)', wood: '#2a1c1a', iron: '#7a6a60', hat: 'horns', horn: '#5a4a40', build: 1.24, lineDark: 'rgba(8,4,10,.85)', lineLit: 'rgba(255,190,150,.28)' }, { scale: 0.88, rim: 'rgba(255,160,110,.7)' });
export const dokkaebiKing = brute({ ogre: true, skin: '#1f5a6a', skinD: '#10343f', nose: '#2c7484', hair: '#f0e8dc', tiger: '#e0a030', cloth: '#6a1c8a', hem: '#ffe0a0', trim: '#f0c04a', bead: '#e8c050', eye: '#fff07a', eyeGlow: 'rgba(120,230,255,.9)', wood: '#6a3a18', iron: '#e8c050', tattoo: 'rgba(120,240,255,.8)', build: 1.2, hat: 'kingBand' }, { scale: 0.86, rim: 'rgba(130,230,255,.95)' });
