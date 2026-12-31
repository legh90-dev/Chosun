import { renderOrganic } from './organic.js';
import { glow } from './paint.js';
import { poseOf } from './archerPose.js';
import { taejo } from './taejoBow.js';
import { pitch } from './runUpper.js';
import { LIGHT, abs, add, arm, cloth, cos, cross, ellipse, eyes, fallen, flesh, frame, gain, headAt, hex, legs, lerp, max, mid, min, mixc, noise, pattern, poly, robe, sin, smooth, ss, stroke, torso, turn, unit, PI } from './heroKit.js';

/**
 * 궁수. 공식 디자인(art/characters/references/archer.png)을 기준으로 그린다.
 * 초록 겉옷과 갈색 가죽, 왼쪽 어깨에만 있는 갑옷과 가슴받이, 오른쪽 허리의 화살통, 뒤로 넘긴 긴 머리와 수염.
 * 검, 칼, 칼집은 그리지 않는다. 걸음과 만작의 자리는 지금 게임의 궁수(archer.js)와 같아 화살이 나가는 때와 맞는다.
 */
const C = {
  green: hex('#456f4e'), greenDark: hex('#17281e'), slate: hex('#46515f'), pants: hex('#363f4b'), brown: hex('#5a4234'), brownLit: hex('#8a6a4c'), brownDark: hex('#2a1b13'),
  leather: hex('#8a5c3c'), leatherDark: hex('#3c2417'), brass: hex('#c39c58'), boot: hex('#5a4030'), strap: hex('#96704e'),
  skin: flesh(hex('#ecb78e')), hair: hex('#221c1a'), hairLit: hex('#5d534c'), olive: hex('#8a8648'), oliveDark: hex('#4a481f'), shaft: hex('#8f7350'), feather: hex('#cfc8bb'),
};

/** 활은 왼손에 비스듬히 늘어뜨린다. 휜 모양과 시위가 앞과 옆에서 모두 보이는 각도다 */
const REST = { bowUp: unit([-0.1, -0.62, 0.78]), bowFwd: unit([0.62, -0.62, -0.42]) };
const stand = (phase) => ({ ...poseOf({ name: 'idle', phase }), L: [19, -17, 59 + sin(phase)], R: [9, 22, 66 + sin(phase)], ...REST });
const blend = (a, b, t) => ({
  ...a, yaw: lerp(a.yaw, b.yaw, t), lean: lerp(a.lean, b.lean, t), hip: lerp(a.hip, b.hip, t), stance: a.stance.map((s, i) => mid(s, b.stance[i], t)), L: mid(a.L, b.L, t), R: mid(a.R, b.R, t),
  bowUp: turn(a.bowUp, b.bowUp, t), bowFwd: turn(a.bowFwd, b.bowFwd, t), pull: 0, vib: 0, power: 0, arrow: false, chest: 0, flutter: lerp(a.flutter, b.flutter, t),
});
/** 공격은 만작, 놓기, 여운, 오른쪽 허리의 화살통으로 손을 내리기, 활을 거두기 순서다. 화살은 지금처럼 첫 칸 뒤에 나간다 */
export function archerPose(info) {
  const idle = stand(0);
  if (info.name === 'idle') return stand(info.phase);
  // 활은 아래팔을 따라 조금만 돈다. 손목이 꺾이지 않고, 활 끝이 다리에 걸리지 않는 폭이다
  if (info.name === 'walk') { const p = poseOf(info), turned = -5 * p.foreL.lag; return { ...p, bowUp: pitch(REST.bowUp, turned), bowFwd: pitch(REST.bowFwd, turned) }; }
  if (info.name === 'attack' || info.name === 'skill') {
    const p = poseOf(info);
    if (info.i < 3) return p;
    const last = poseOf({ name: info.name, i: 2 });
    if (info.i === 3) return { ...blend(last, idle, 0.3), R: [0, 23, 78] };
    return info.i === 4 ? { ...blend(last, idle, 0.62), R: [8, 23, 66] } : blend(last, idle, 0.86);
  }
  if (info.name === 'hit') return info.i ? { ...blend(poseOf(info), idle, 0.35), wince: true, flutter: -0.4 } : poseOf(info);
  const p = poseOf(info), k = info.i / 5;
  // 활은 손에 쥔 채 땅에 눕는다
  return { ...fallen(p, p.pitch / 1.5), bowUp: turn(REST.bowUp, [0, -0.75, 0.66], k), bowFwd: turn(REST.bowFwd, [0, 0.66, 0.75], k) };
}

function pose(body, info, look) {
  const p = archerPose(info), F = frame(body, p), { U, fwd, fwdHip } = F, y = F.turn, fl = p.flutter;
  const knees = legs(body, p, C);
  robe(body, p, F, knees, { main: C.green, lining: C.slate, band: pattern(C.brown, C.brownLit), edge: C.brownDark, front: ['#1a100a', '#5e4636', 'rgba(170,134,98,.6)'] });
  torso(body, p, F, { main: C.green, collar: ['#1c110b', '#604838', 'rgba(176,140,104,.65)'], neck: C.brown, sash: C.slate, belt: C.brown });
  const nf = [cos(y), sin(y), 0.1], nb = nf.map((v) => -v);

  // 왼쪽 가슴받이
  const leather = (c = C.leather) => (x) => [...mixc(mixc(c, C.leatherDark, 0.45 * noise(x.ang * 5, x.u * 7)), C.brass, ss(0.9, 0.97, x.t) * 0.7), 0.4];
  // 가슴의 둥근 면을 따라 좁은 판 여섯 개로 나눠, 옆으로 돌아가면 뒤쪽 판부터 가려진다
  const sur = (a, u, o = 0) => U((10.4 + o) * cos(a), (13.2 + o) * sin(a), u), lowEdge = (t) => 20.5 - 1.5 * sin(t * PI) + t * 2, topEdge = (t) => 34 - 3.5 * (1 - t) ** 2 * 1.6 - t * 1.5;
  for (let i = 0; i < 6; i++) {
    const t0 = i / 6, t1 = (i + 1.12) / 6, a0 = lerp(-0.02, -1.42, t0), a1 = lerp(-0.02, -1.42, t1), am = (a0 + a1) / 2 + y;
    body.mark([sur(a0, topEdge(t0)), sur(a1, topEdge(t1)), sur(a1, lowEdge(t1)), sur(a0, lowEdge(t0)), sur((a0 + a1) / 2, lowEdge(t0) + 1.7)], (g, [a, b, c, d, r]) => {
      const q = g.createLinearGradient(a[0], a[1], d[0], d[1]), k = 1 - t0 * 0.28, col = (m, n, o) => `rgb(${m * k | 0},${n * k | 0},${o * k | 0})`;
      q.addColorStop(0, col(186, 128, 84)); q.addColorStop(0.45, col(142, 92, 58)); q.addColorStop(1, col(84, 52, 34));
      g.fillStyle = q; g.fill(poly([a, b, c, d]));
      stroke(g, poly([a, b], false), '#2a180f', 1, 'butt'); stroke(g, poly([d, c], false), '#2a180f', 1.7, 'butt'); stroke(g, poly([d, c], false), '#b48a4e', 0.8, 'butt');
      if (i === 0) stroke(g, poly([a, d], false), '#2a180f', 1.2);
      if (i % 2) { g.fillStyle = '#d6b070'; g.fill(ellipse(r[0], r[1], 0.5, 0.5)); }
    }, { normal: [cos(am), sin(am), 0.1], slack: 4 });
  }
  // 오른쪽 어깨에서 왼쪽 허리로, 가슴을 가로지르는 가죽끈과 등의 끈
  const strap = (pts, n, w = 2.6) => body.mark(pts, (g, q) => { stroke(g, smooth(q, false), '#1c100a', w + 1.1, 'butt'); stroke(g, smooth(q, false), '#80573a', w, 'butt'); stroke(g, smooth(q, false), 'rgba(206,160,112,.5)', 0.6, 'butt'); }, { normal: n, slack: 6 });
  strap([U(3.4, 9.4, 38.6), U(9.4, 5, 30), U(11, -1.4, 21.5), U(9.4, -7.6, 14)], nf);
  strap([U(7.6, 10.4, 20), U(10.8, 3, 23), U(11, -3, 26)], nf, 2.1);
  strap([U(-4.4, 9, 38), U(-9.4, 2, 28), U(-9.6, -7, 15)], nb);
  body.mark([U(10.6, 2.2, 25.6)], (g, [q]) => { stroke(g, ellipse(q[0], q[1], 1.6, 1.8), '#d2ab66', 0.9); }, { normal: nf, slack: 6 });

  // 엮은 올리브빛 허리끈과 매듭 장식
  const cord = (x) => mixc(C.olive, C.oliveDark, 0.5 + 0.5 * sin(x.ang * 22));
  body.tube(U(0, 0, 10.6), U(0, 0, 12.4), 10.4, 10.4, cord, { group: 'cord', k: 0.6, wide: 1.24, ref: fwdHip, flat: true });
  const k0 = U(10.8, 3.4, 11);
  body.blob(k0, [1.5, 2.2, 1.9], cord, { group: 'knot', k: 1 });
  for (const [r, l] of [[2.2, 15], [-2.6, 11]]) body.tube(k0, add(k0, [0.6 - fl * 2, r * 0.7 + fl, -l]), 0.9, 1.3, (x) => mixc(C.olive, C.oliveDark, 0.5 + 0.5 * sin(x.u * 40 + x.ang)), { group: 'knot', k: 0.8 });
  // 왼쪽 허리의 작은 주머니
  body.blob(U(5.4, -11.6, 5), [3, 2.4, 3.8], leather(C.brownLit), { group: 'pouch', k: 1, axis: fwdHip });

  // 오른쪽 허리의 화살통. 입구가 앞으로 기울어 화살 깃이 옆으로 보인다
  const yy = p.yaw * 0.4, Y = (f, r, u) => [f * cos(yy) - r * sin(yy), f * sin(yy) + r * cos(yy), p.hip + u];
  const qa = Y(5 - fl * 3, 18.4, 6 - fl * 0.6), qb = Y(-9 - fl * 2, 14.4, -13 + fl), up = unit(add(qa, qb.map((v) => -v)));
  body.tube(qb, qa, 3.5, 5, (x) => [...mixc(leather()(x), C.brass, max(ss(0.05, 0.02, abs(x.t - 0.5)), ss(0.09, 0.04, x.t))), 0.35], { group: 'quiver', k: 1, wide: 0.85, flat: true });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * PI * 2, o = [cos(a) * 2, sin(a) * 1.6, 0], s0 = add(add(qa, o), up.map((v) => v * -1)), s1 = add(add(qa, o.map((v) => v * 2)), up.map((v) => v * (14 + (i % 3) * 1.6)));
    body.tube(s0, s1, 0.5, 0.5, C.shaft, { group: 'arrows', k: 0.2 });
    body.tube(mid(s0, s1, 0.46), mid(s0, s1, 0.95), 0.8, 1.5, (x) => mixc(C.feather, hex('#8d8478'), (i % 2) * 0.55 + ss(0.86, 1, x.t) * 0.4), { group: `fletch${i}`, k: 0.2, wide: 0.35, flat: true });
  }

  // 팔. 갑옷은 왼쪽 어깨에만 있다
  const tone = { sleeve: C.slate, guard: C.leather, trim: C.brass, skin: C.skin };
  const la = arm(body, F, -1, p.L, p.poleL ?? [-0.2, -0.5, -0.9], tone), ra = arm(body, F, 1, p.R, p.poleR ?? (p.pull ? [-0.8, 0.5, 0.1] : [-0.6, 0.6, -0.6]), tone);
  const end = add(mid(la.sh, la.el, 0.62), [0, -1, 0]), start = add(la.sh, [0, 1.6, 1.4]);
  for (const [n, t0, t1, r] of [[2, 0.56, 1, 7.4], [1, 0.28, 0.72, 7.5], [0, -0.06, 0.44, 7.2]]) {
    const plate = (x) => { const rivet = ss(0.72, 0.9, sin(x.ang * 6)) * ss(0.1, 0.05, abs(x.t - 0.74)); return [...mixc(mixc(C.leather, C.leatherDark, 0.5 * noise(x.ang * 4 + n, x.t * 5)), C.brass, max(ss(0.84, 0.92, x.t) * 0.9, rivet)), 0.45]; };
    body.tube(mid(start, end, t0), mid(start, end, t1), r - 1, r + 0.6, plate, { group: `pauldron${n}`, k: 1, ref: [0, -1, 0.4], flat: n > 0 });
  }
  // 오른쪽은 소매가 드러난 민어깨에 갈색 단만 두른다
  body.tube(mid(ra.sh, ra.el, 0), mid(ra.sh, ra.el, 0.24), 5.7, 6.2, (x) => mixc(cloth(C.green)(x), C.brown, ss(0.66, 0.72, x.t)), { group: 'cap', k: 1, flat: true });
  for (const q of [-1.4, 0, 1.4]) { body.blob(add(la.h, add(p.bowUp.map((v) => v * q), [1.5, 0.6, 0])), [1.3, 1, 1], C.skin, { group: 'hand-1', k: 0.8 }); body.blob(add(ra.h, [1.3, -0.8, q]), [1.2, 1, 1], C.skin, { group: 'hand1', k: 0.8 }); }
  // 오른손 엄지의 흰 깍지
  body.blob(add(ra.h, [1.4, -1.8, 1.6]), [1, 1, 1], hex('#f3ead6'), { group: 'ring', k: 0.3 });

  head(body, p, U, fl);
  body.part = 'gear';
  (look.art ? taejo : hornBow)(body, p, la.h, ra.h, look, info.i, info.phase ?? 0);
}

/**
 * 각궁. 활고자가 앞으로 되휘고, 줌통에 붉은 가죽, 두 곳에 밝은 심줄을 감는다.
 * 등급이 올라도 모양은 같고 색, 장식, 기운만 달라진다. 길이는 칸을 벗어나지 않게 조금만 늘린다
 */
const HORN = { wood: hex('#8a4a2c'), horn: hex('#c9a873'), wrap: hex('#d8bd84'), grip: hex('#98382f'), half: 30, width: 1.3, power: '255,186,80' };
function hornBow(body, p, G, RH, K, frameNo) {
  const f = unit(p.bowFwd), u = unit(add(p.bowUp, f.map((v) => -v * (p.bowUp[0] * f[0] + p.bowUp[1] * f[1] + p.bowUp[2] * f[2])))), half = K.half;
  const at = (s) => { const a = abs(s), bend = -(p.pull ? 15 : 12) * a * a + (a > 0.72 ? (a - 0.72) * (p.pull ? 27 : 34) : 0) + (p.vib ?? 0) * sin(a * 6); return G.map((v, i) => v + u[i] * s * half * (p.pull ? 0.9 : 1) + f[i] * (bend + 1.5)); };
  const N = 14, w = K.width;
  const bar = (x) => (K.stripe && sin(abs(x.u) * 46) > 0.45 ? K.stripe : K.wood);
  const mat = (x) => { const a = abs(x.u); return [...(a < 0.13 ? K.grip : a > 0.8 ? K.horn : a > 0.68 && a < 0.76 ? K.wrap : bar(x)), 0.45]; };
  for (const s of [-1, 1]) for (let i = 0; i < N; i++) {
    const a = i / N, b = (i + 1) / N, r = (t) => (t < 0.13 ? 1.55 : t < 0.7 ? 1.45 : 1.45 - (t - 0.7) * 1.6) * w;
    body.tube(at(s * a), at(s * b), r(a), r(b), mat, { group: 'bow', k: 0.05, uv: [a, b], ref: f, soft: 0.6 });
  }
  // 활등의 밝은 선(입사), 줌통 앞의 구슬, 활고자의 깃 장식
  const back = (s, o) => add(at(s), f.map((v) => v * o));
  if (K.gem) body.blob(back(0, 2.2 * w), [1.5, 1.5, 1.9], [...K.gem, 0.9], { group: 'gem', k: 0.3 });
  if (K.wing) for (const s of [-1, 1]) body.tube(at(s * 0.7), add(back(s * 0.74, K.wing), u.map((v) => v * s * K.wing * 0.7)), 1.5, 0.2, [...K.horn, 0.7], { group: 'wing', k: 0.3, wide: 0.45 });
  if (K.glow) body.lights.push((g) => { for (const s of [-0.9, -0.6, -0.3, 0, 0.3, 0.6, 0.9]) { const q = body.V(at(s)); glow(g, q[0], q[1], K.glowSize, `rgba(${K.glow},.26)`); } });
  if (K.flame) body.lights.push((g) => {
    for (let i = 0; i < 11; i++) {
      const q = body.V(at(-0.92 + i * 0.184)), t = (frameNo * 0.37 + i * 0.61) % 1, x = q[0] + sin(i * 9 + frameNo) * 2, v = q[1] - t * 13;
      glow(g, x, v, 5 * (1 - t) + 2, `rgba(255,${(180 - t * 130) | 0},40,${0.7 * (1 - t)})`); glow(g, x, v, 2 * (1 - t) + 0.6, 'rgba(255,240,180,.75)');
    }
  });
  // 시위. 도막으로 나누어 몸에 가린 곳만 빠진다
  const tips = [at(0.93), at(-0.93)], hand = add(RH, [0.6, -0.8, 0]);
  const line = (a, b) => { for (let i = 0; i < 8; i++) { const q0 = mid(a, b, i / 8), q1 = mid(a, b, (i + 1) / 8); body.mark([q0, q1], (g, q) => stroke(g, poly(q, false), 'rgba(250,244,226,.95)', 0.85), { slack: p.pull ? 1.6 : 9 }); } };
  if (p.pull) { line(tips[0], hand); line(tips[1], hand); } else line(...tips);
  if (p.arrow) {
    const tip = add(G, f.map((v, i) => v * 13 + u[i] * 1.6)), d = unit(add(tip, hand.map((v) => -v)));
    body.tube(hand, tip, 0.6, 0.55, C.shaft, { group: 'arrow', k: 0.2 }).tube(tip, add(tip, d.map((v) => v * 5)), 1.3, 0.1, [...hex('#dfe6ee'), 0.7], { group: 'point', k: 0.2, wide: 0.6 });
    body.tube(add(hand, d.map((v) => v * 1.5)), add(hand, d.map((v) => v * 8)), 1.6, 1.2, C.feather, { group: 'vane', k: 0.2, wide: 0.45 });
  }
  if (p.power) { const q = body.V(add(G, f.map((v) => v * 12))); body.lights.push((g) => { glow(g, q[0], q[1], 19 * p.power, `rgba(${K.power},.55)`); glow(g, q[0], q[1], 6.5, 'rgba(255,248,215,.92)'); }); }
}

function head(body, p, U, fl) {
  const at = headAt(p, U), { H, D } = at, ax = D(1, 0, 0);
  const strands = (x) => mixc(C.hair, C.hairLit, ss(0.5, 0.85, noise(x.ang * 6, x.u * 2)) * 0.85);
  // 넓은 광대와 각진 턱. 검객보다 폭이 넓고 짧다
  body.tube(U(0.2, 0, 37), H(-1.2, 0, -5), 4.4, 4.2, C.skin, { group: 'head', k: 3 });
  body.blob(H(-0.4, 0, 1.4), [6.9, 6.4, 6.9], C.skin, { group: 'head', k: 3, axis: ax });
  body.blob(H(1.6, 0, -3.6), [5, 5.2, 4.6], C.skin, { group: 'head', k: 3, axis: ax });
  for (const s of [-1, 1]) { body.blob(H(1.4, s * 3, -5.6), [2.4, 1.9, 1.8], C.skin, { group: 'head', k: 2.4, axis: ax }); body.blob(H(-1, s * 6.5, -0.6), [1.5, 0.8, 2.1], C.skin, { group: 'head', k: 1 }); }
  body.blob(H(3.8, 0, -6), [2.2, 2.7, 1.7], C.skin, { group: 'head', k: 2.4, axis: ax });
  body.tube(H(6, 0, 1.2), H(7.6, 0, -1.8), 0.8, 1.25, mixc(C.skin, hex('#a8694a'), 0.25), { group: 'head', k: 1.5 });
  // 굵고 곧은 눈썹, 그늘진 눈
  eyes(body, p, at, { brow: [2.2, 3, 2.5, 1.2], ink: '#2a1c16', white: '#e6dccd', open: 0.5 });
  // 짧은 콧수염과 턱수염
  const beard = (pts, w, al, n = ax) => body.mark(pts, (g, q) => stroke(g, smooth(q, false), `rgba(52,34,26,${al})`, w), { normal: n, slack: 2.8 });
  beard([H(6.3, -1.9, -3.6), H(6.9, 0, -3), H(6.3, 1.9, -3.6)], 0.75, 0.6);
  body.mark([H(6.6, 0, -4.5)], (g, [q], nz) => stroke(g, poly([[q[0] - 1.2 * max(0.4, nz), q[1]], [q[0] + 1.2 * max(0.4, nz), q[1]]], false), '#8d4e3c', 0.7), { normal: ax, slack: 2.6 });
  beard([H(5.4, -2, -6.8), H(6, 0, -6.6), H(5.4, 2, -6.8)], 1.6, 0.4);
  for (const s of [-1, 1]) beard([H(4.4, s * 3.4, -6.2), H(2.4, s * 5, -4.6), H(1, s * 5.9, -1.6)], 1.3, 0.3, D(0.6, s, 0));

  // 뒤로 넘겨 어깨까지 내려온 머리
  body.blob(H(-2, 0, 6), [7.4, 6.9, 7], strands, { group: 'hair', k: 2.4, axis: ax });
  body.blob(H(-4.6, 0, -0.6), [4.4, 6.4, 6.4], strands, { group: 'hair', k: 2.6, axis: ax });
  const back = D(-1, 0, 0);
  for (const [r, l, w] of [[0, 1, 4.4], [-4, 0.86, 3.4], [4, 0.86, 3.4]]) {
    const a = H(-5.6, r, -3), b = add(a, add(back.map((v) => v * (1.6 + fl * 2.6)), [0, r * 0.12 + fl, -8 * l + abs(fl) * 1.4])), c = add(b, add(back.map((v) => v * (0.6 + fl * 4)), [0, fl * 1.4, -6 * l + abs(fl) * 3]));
    body.tube(a, b, w, w * 0.86, strands, { group: 'hair', k: 3, wide: 1.1 }).tube(b, c, w * 0.86, w * 0.3, strands, { group: 'hair', k: 3, wide: 1.1 });
  }
  // 엮은 갈색 머리띠와 짧은 초록 끈
  body.tube(H(-0.3, 0, 3.8), H(-0.9, 0, 7), 8, 7.5, (x) => mixc(C.brown, C.brownLit, ss(0.3, 0.8, 0.5 + 0.5 * sin(x.ang * 16 + (x.t > 0.5 ? 2.4 : 0)))), { group: 'band', k: 1, flat: true, wide: 0.94, ref: ax });
  const kn = H(-8, -1.4, 4.6);
  for (const [r, u, l] of [[-3, -3, 1], [1, -6, 0.8]]) {
    const m = add(kn, D((-4 - fl * 3) * l, r, u * 0.4 + fl)), e = add(kn, D((-7 - fl * 5) * l, r * 2, u + fl * 3));
    body.tube(kn, m, 0.9, 1.5, C.green, { group: 'bandk', k: 1, wide: 0.4 }).tube(m, e, 1.5, 1, C.green, { group: 'bandk', k: 1, wide: 0.4 });
  }
  const lock = (pts, w) => body.hair(pts.map((q) => H(...q)), w, C.hair, { slack: 3.4 });
  for (const s of [-1, 1]) {
    lock([[2, s * 6.4, 6], [2.2, s * 7.6, 0], [0.4 - fl, s * 7.4, -7]], 1.5);
    lock([[-0.6, s * 6.8, 4], [-1.4 - fl, s * 8.2, -4], [-3 - fl * 3, s * 8, -12]], 1.6);
  }
  lock([[3, 1, 11], [6.6, 3.4, 9], [7.4, 5, 5.4]], 0.8);
}

/** 옷이 풀숲과 같은 색 계열이라 가장자리 빛을 검객보다 따뜻하고 조금 강하게 둔다 */
const withBow = (look = {}) => { const own = { ...HORN, ...look }; return { ...LIGHT, rim: 'rgba(206,218,238,.62)', edge: 'rgba(255,240,206,.4)', render: renderOrganic, pose: (body, info) => pose(body, info, own) }; };
export const archer = withBow();
/** 등급 활. 기운의 색은 등급 환도와 같다 */
export const rareBow = withBow({ wood: hex('#2f6ea6'), horn: hex('#dbe8f3'), wrap: hex('#eef4fa'), grip: hex('#1d3a63'), width: 1.4, power: '130,200,255', glow: '90,170,255', glowSize: 5 });
export const heroBow = withBow({ wood: hex('#6b3aa6'), horn: hex('#efc566'), wrap: hex('#f0d48a'), grip: hex('#371a5e'), half: 31, width: 1.5, gem: hex('#e58aff'), wing: 5, power: '205,140,255', glow: '180,90,255', glowSize: 8 });
export const legendBow = withBow({ wood: hex('#d9a53f'), horn: hex('#fff3cc'), wrap: hex('#fff6d8'), grip: hex('#1f7a60'), half: 31, width: 1.6, gem: hex('#58f0b8'), wing: 7, power: '255,220,120', glow: '255,200,80', glowSize: 10 });
export const flameBow = withBow({ wood: hex('#b8341d'), horn: hex('#ffb347'), wrap: hex('#ffd98a'), grip: hex('#2c0a06'), half: 31, width: 1.5, gem: hex('#ffd84a'), wing: 6, power: '255,150,60', glow: '255,110,30', glowSize: 9, flame: true });
export const tigerBow = withBow({ wood: hex('#eae7dc'), horn: hex('#bfe6ff'), wrap: hex('#2a2b36'), grip: hex('#23242e'), stripe: hex('#1c1d28'), half: 31, width: 1.6, gem: hex('#6fe8ff'), wing: 6, power: '170,235,255', glow: '140,210,255', glowSize: 10 });
/** 신화: 태조의 궁. 원화를 입히므로 색은 정하지 않는다(taejoBow.js) */
export const taejoBow = withBow({ art: true, half: 32, wide: 1.9, depth: 1.25, slack: 2.4, power: '255,214,110', glow: '255,190,70' });
