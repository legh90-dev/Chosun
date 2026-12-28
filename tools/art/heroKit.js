import { joint, sin, cos, PI, abs, max, min, stroke, smooth, ellipse, poly, lerp, mix3, HERO_CELL } from './paint.js';
import { hex, mixc, ss, noise } from './organic.js';

/**
 * 두 직업(swordsman.js, archer.js)이 함께 쓰는 몸과 옷.
 * 비율, 천의 주름, 빛, 구두를 같이 써서 화풍을 맞춘다. 얼굴, 머리, 갑옷, 무기는 직업마다 따로 그린다.
 */
export const add = (a, b) => a.map((v, i) => v + b[i]);
export const mid = (a, b, t) => mix3(a, b, t);
export const unit = (v) => { const l = Math.hypot(...v) || 1; return v.map((q) => q / l); };
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** 작은 얼굴이 머리띠 그늘에 묻히지 않게 살빛의 붉은 기를 더 올린다. 1을 넘는 값은 빛을 곱한 뒤에 잘린다 */
export const flesh = (c) => c.map((v, i) => v * [1.34, 1.2, 1.08][i]);
export const gain = (c, k) => c.map((v) => Math.min(1, v * k));
/** 두 방향 사이를 둥글게 돈다. 길이가 줄지 않아 칼끝과 활 끝이 튀지 않는다 */
export function turn(a, b, t) {
  const A = unit(a), B = unit(b), w = Math.acos(max(-1, min(1, A[0] * B[0] + A[1] * B[1] + A[2] * B[2])));
  if (w < 0.01) return B;
  return A.map((v, i) => (v * sin((1 - t) * w) + B[i] * sin(t * w)) / sin(w));
}
/**
 * 천. lit은 올의 얼룩, fold는 주름의 명암이다. 옷 전체를 밝히지 않고 주름의 마루와 골만 벌려 어두운 바탕에서도 모양이 보이게 한다.
 */
export const cloth = (c, lit = 0.16, fold = 0.55, n = 5) => (s) => {
  const w = sin(s.ang * n + sin(s.u * 5) * 1.3 + noise(s.ang * 1.6 + 9, s.u * 2.6) * 4), base = mixc(c, gain(c, 1.25), (noise(s.u * 30, s.ang * 7) - 0.4) * lit);
  return mixc(base, w > 0 ? gain(c, 1.62) : gain(c, 0.55), w * w * fold);
};
export const folds = (n, amp, tw = 0, seed = 0) => (t, a) => amp * (sin(a * n + tw * t + seed) * 0.62 + sin(a * (n * 0.5 + 0.7) - tw * 1.7 * t + seed * 2.3) * 0.38) * (0.25 + 0.75 * t);
/** 구름 무늬를 흉내 낸 띠 */
export const pattern = (a, b) => (s) => mixc(a, b, ss(0.45, 0.75, 0.5 + 0.5 * sin(s.ang * 13 + sin(s.u * 26) * 1.6)) * 0.8);

/** 몸의 기울기를 정하고, 허리를 기준으로 앞 f, 오른쪽 r, 위 u인 점을 돌려주는 함수를 만든다 */
export function frame(body, p) {
  const { hip, yaw: y, lean } = p;
  body.tilt = { pitch: p.pitch ?? 0, roll: 0, pivot: 50, off: [(p.slide ?? 0) - (p.shift ?? 0) * -body.view[0][1], 0, p.drop ?? 0] };
  const U = (f, r, u) => { const k = min(1, max(0.35, u / 26)), a = y * k; return [lean * (u / 30) + f * cos(a) - r * sin(a), f * sin(a) + r * cos(a), hip + u + (u > 14 && u < 34 ? (p.chest ?? 0) : 0)]; };
  return { U, fwd: [cos(y), sin(y), 0], fwdHip: [cos(y * 0.4), sin(y * 0.4), 0] };
}

/** 바지와, 끈을 엇갈려 묶은 가죽 장화. 무릎의 자리를 돌려준다 */
export function legs(body, p, { pants, boot, strap }) {
  body.part = 'legs';
  const { hip, yaw: y } = p, knees = [];
  [0, 1].forEach((n) => {
    const s = n ? 1 : -1, ft = p.stance[n], toe = p.toe?.[n] ?? 0;
    const top = [-sin(y * 0.4) * s * 5.6, cos(y * 0.4) * s * 5.6, hip - 2], [kn, an] = joint(top, [ft[0], ft[1], ft[2] + 7 + max(0, -toe) * 3.5], 27, 26, [1, s * 0.18, 0.1]);
    knees.push([kn, top, s]);
    body.tube(top, kn, 7.4, 6.4, cloth(pants), { group: `leg${s}`, k: 4, disp: folds(5, 0.4, 3, n) });
    body.tube(kn, mid(kn, an, 0.3), 6.4, 6, cloth(pants), { group: `leg${s}`, k: 4, disp: (t, a) => 0.45 * sin(a * 6 - t * 4 + n) });
    const lace = (x) => { const q = abs(((x.u * 3 + (x.ang / PI) * 0.5) % 1 + 1) % 1 - 0.5), w = abs(((x.u * 3 - (x.ang / PI) * 0.5) % 1 + 1) % 1 - 0.5); return [...mixc(boot, strap, max(ss(0.4, 0.47, q), ss(0.4, 0.47, w), ss(0.13, 0.06, x.u)) * 0.9), 0.2]; };
    body.tube(mid(kn, an, 0.26), an, 5.4, 4, lace, { group: `boot${s}`, k: 2, ref: [1, 0, 0] });
    const heel = [an[0] - 1.6, an[1], an[2] - 3.6], ball = [an[0] + 8.2, an[1] + s * 0.8, an[2] - 4.6 + toe * 4];
    body.tube(heel, ball, 3.5, 2.7, [...boot, 0.24], { group: `boot${s}`, k: 3, wide: 1.1 });
  });
  return knees;
}

/** 앞과 옆이 트인 긴 겉옷 자락. 앞자락은 허벅지를 따라 움직인다. band는 밑단, front는 앞자락 띠의 [어두운 선, 바탕, 밝은 선] */
export function robe(body, p, F, knees, { main, lining, band, edge, front }) {
  const { flutter: fl } = p, { U, fwdHip } = F, drag = p.drag ?? 0, cl = cloth(main, 0.16, 0.6, 7);
  // 자락의 밑면은 안쪽 그늘이다
  const inside = gain(edge, 0.55);
  const skirt = (s) => {
    if (s.t > 0.995) return inside;
    const side = ss(0.3, 0.12, abs(abs(s.ang) - 1.62)) * ss(0.12, 0.4, s.t);
    if (s.t > 0.87) return mixc(band(s), edge, ss(0.885, 0.87, s.t));
    return mixc(cl(s), lining, side);
  };
  const hem = p.hip - 29 + abs(fl) * 1.8, sweep = -drag * 1.15 - fl * 2.6, midF = (p.stance[0][0] + p.stance[1][0]) / 2;
  body.tube(U(0, 0, 9), [midF * 0.35 + sweep, fl * 1.2, hem], 8.6, 14.6, skirt, { group: 'robe', k: 4, wide: 1.16, ref: fwdHip, soft: 0.8, flat: true, disp: (t, a) => folds(6, 1.25, 0.8, fl)(t, a) });
  for (const s of [-1, 1]) body.tube([-1, s * 9, p.hip + 3], [midF * 0.2 - 3 + sweep * 1.15, s * (19 + abs(fl)) + fl * 1.2, hem - 1], 4, 6.4, skirt, { group: 'robe', k: 5, wide: 0.5, ref: [1, 0, 0], soft: 0.8, flat: true });
  for (const [kn, top, s] of knees) {
    const a = mid(top, kn, 0.1), b = add(mid(top, kn, 0.98), [2.2, s * 0.6, -3]);
    body.tube(add(a, [0.6, 0, 0]), b, 8.4, 8.2, (x) => (x.t > 0.995 ? inside : x.t > 0.88 ? mixc(band(x), edge, ss(0.9, 0.88, x.t)) : cl(x)), { group: 'robe', k: 6, flat: true, soft: 0.8, ref: fwdHip, disp: (t, q) => folds(4, 0.9, 1, s)(t, q) });
  }
  const f0 = U(10.2, -1, 4), lead = knees[0][0][0] > knees[1][0][0] ? knees[0][0] : knees[1][0];
  const f1 = [max(lead[0] + 6.5, midF * 0.35 + 12), -2.6, hem + 13], f2 = [max(lead[0] + 6, midF * 0.35 + 14 + sweep * 0.4), -3 + fl, hem + 1];
  body.mark([f0, mid(f0, f1, 0.5), f1, f2], (g, q) => { stroke(g, smooth(q, false), front[0], 5, 'butt'); stroke(g, smooth(q, false), front[1], 3.9, 'butt'); stroke(g, smooth(q, false), front[2], 0.9, 'butt'); }, { normal: [1, -0.1, 0.1], slack: 7 });
}

/** 가슴, 흰 속깃과 넓은 겉깃, 허리천과 가죽 띠 */
export function torso(body, p, F, { main, collar, neck, sash, belt }) {
  body.part = 'upper';
  const { U, fwd, fwdHip } = F, y = p.yaw, vest = cloth(main, 0.12, 0.42, 4);
  body.tube(U(0, 0, 9), U(0.3, 0, 31), 8.4, 9.6, vest, { group: 'vest', k: 5, wide: 1.3, ref: fwd, disp: (t, a) => 0.45 * sin(t * 10 + a * 3) * max(0, 1 - t * 1.4) });
  body.tube(U(-0.4, -9.4, 35.2), U(-0.4, 9.4, 35.2), 5.3, 5.3, vest, { group: 'vest', k: 5, ref: fwd });
  const nf = [cos(y), sin(y), 0.1];
  const lapel = (pts, w) => body.mark(pts, (g, q) => { stroke(g, smooth(q, false), collar[0], w + 1.2, 'butt'); stroke(g, smooth(q, false), collar[1], w, 'butt'); stroke(g, smooth(q, false), collar[2], 0.8, 'butt'); }, { normal: nf, slack: 4 });
  body.tube(U(-1.4, 0, 36.6), U(-0.9, 0, 40.2), 6.6, 5.3, neck, { group: 'neck', k: 1, wide: 1.06, ref: fwd, flat: true, disp: (t, a) => (abs(a) < 0.75 ? -5 : 0) });
  body.mark([U(5.4, 3, 37.6), U(9, 0.4, 32)], (g, q) => stroke(g, poly(q, false), '#f4eee2', 2.6), { normal: nf, slack: 6 });
  body.mark([U(5.4, -3, 37.6), U(9, -0.2, 32)], (g, q) => stroke(g, poly(q, false), '#f4eee2', 2.6), { normal: nf, slack: 6 });
  lapel([U(4.2, 5.4, 36.8), U(8.8, 2.8, 31), U(10.4, 0.6, 26)], 3.3);
  lapel([U(4.2, -5.4, 36.8), U(8.9, -2.8, 31), U(10.8, 2, 24), U(10, 6, 14)], 3.6);
  body.tube(U(0, 0, 5.4), U(0, 0, 13), 9.5, 9.2, cloth(sash), { group: 'sash', k: 1, wide: 1.24, ref: fwdHip, flat: true, disp: (t, a) => 0.25 * sin(t * 12 + a * 2) });
  body.tube(U(0, 0, 6.8), U(0, 0, 11), 10.1, 10, [...belt, 0.25], { group: 'belt', k: 1, wide: 1.24, ref: fwdHip, flat: true });
}

/** 풍성한 소매와 팔 보호구, 손. 어깨와 팔꿈치의 자리를 돌려준다 */
export function arm(body, F, s, hand, pole, { sleeve, guard, trim, skin }) {
  const sh = F.U(0, s * 13, 35.5), [el, h] = joint(sh, hand, 20, 20, pole), cl = cloth(sleeve, 0.16, 0.7, 4);
  body.tube(sh, el, 5.2, 5.7, cl, { group: `arm${s}`, k: 4, disp: (t, a) => 0.6 * sin(a * 4 + t * 7) * t });
  body.tube(el, mid(el, h, 0.34), 5.8, 3.9, cl, { group: `arm${s}`, k: 4, disp: (t, a) => 0.6 * sin(a * 4 - t * 8) * (1 - t) });
  body.tube(mid(el, h, 0.3), mid(el, h, 0.88), 4.3, 3.3, (x) => [...mixc(guard, trim, max(ss(0.12, 0.05, x.t), ss(0.88, 0.95, x.t), ss(0.8, 1, sin(x.ang * 4 + x.u * 14)) * 0.45)), 0.55], { group: `guard${s}`, k: 1 });
  body.blob(h, [2.9, 2.6, 3], skin, { group: `hand${s}`, k: 1.6 });
  return { sh, el, h };
}

/**
 * 뒤로 쓰러지는 몸. 발이 땅을 디딘 채 넘어가고, 끝에는 등이 땅에 닿는다. t는 넘어간 정도(0~1)
 * shift는 앞뒤로 누울 때 머리와 발이 칸 밖으로 나가지 않게 가운데로 당기는 거리다
 */
export function fallen(p, t) {
  const pitch = t * 1.5;
  return { ...p, pitch, lay: t, drop: max(9, 50 * cos(pitch) + 1) - 50 - (t ? 0 : 1), slide: 3 * t, shift: 23 * t };
}
/** 머리의 자리. H는 점, D는 방향 */
export function headAt(p, U) {
  const y = p.yaw, ha = y * (p.look ?? 0.55), tip = -0.06 - p.lean * 0.004, hd = U(1.4 + p.head * 0.6, 0, 50.5);
  const H = (f, r, u) => { const f2 = f * cos(tip) - u * sin(tip), u2 = f * sin(tip) + u * cos(tip); return [hd[0] + f2 * cos(ha) - r * sin(ha), hd[1] + f2 * sin(ha) + r * cos(ha), hd[2] + u2]; };
  const D = (f, r, u) => H(f, r, u).map((v, i) => v - hd[i]);
  return { H, D };
}
/** 눈과 눈썹. brow는 [안쪽 높이, 가운데 높이, 바깥 높이, 굵기], eye는 눈동자의 폭 */
export function eyes(body, p, { H, D }, { brow, ink, white = '#f4ece0', open = 0.62 }) {
  for (const s of [-1, 1]) {
    const nz = D(1, s * 0.42, 0);
    body.mark([H(6.3, s * 2.7, 0.5), H(6.1, s * 1.2, 0.2), H(5.2, s * 4.4, 0.9)], (g, [q, a, b]) => {
      if (p.wince || p.shut) { stroke(g, poly([a, b], false), '#241512', 0.9); return; }
      const w = max(0.7, abs(a[0] - b[0]) * 0.5);
      g.fillStyle = white; g.fill(ellipse(q[0], q[1] + 0.1, w, open));
      g.fillStyle = '#1c110d'; g.fill(ellipse(q[0], q[1] + 0.05, 0.75, open + 0.06));
      stroke(g, poly([[a[0], a[1] - 0.5], [q[0], q[1] - 0.6], [b[0], b[1] - 0.6]], false), '#1a100d', 0.7);
    }, { normal: nz, slack: 2.6 });
    body.mark([H(6.9, s * 0.9, brow[0]), H(6.2, s * 3, brow[1]), H(5, s * 4.9, brow[2])], (g, q) => stroke(g, smooth(q, false), ink, brow[3]), { normal: nz, slack: 2.6 });
  }
}
/** 두 직업이 같이 쓰는 빛: 오른쪽은 찬 역광, 왼쪽 위는 옅은 달빛 */
export const LIGHT = { rim: 'rgba(170,198,255,.78)', edge: 'rgba(236,232,255,.42)', line: 'rgba(10,8,16,.9)', scale: 0.95, gear: true, hasSkill: true, cell: HERO_CELL };
export { hex, mixc, ss, noise, lerp, sin, cos, PI, abs, max, min, stroke, smooth, ellipse, poly };
