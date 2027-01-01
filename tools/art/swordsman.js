import { glow } from './paint.js';
import { poseOf } from './swordsmanPose.js';
import { LIGHT, abs, add, cross, ellipse, gain, hex, lerp, max, mid, min, mixc, poly, sin, smooth, ss, stroke, turn, unit } from './heroKit.js';
import { load, puppet } from './puppet/puppet.js';

/**
 * 검객. 몸은 Muse 원화(art/characters/references/muse/swordsman)를 부위로 나눈 층을 관절에 맞춰 움직인 것이다(puppet/puppet.js).
 * 칸의 수, 발의 걸음, 칼이 지나는 때는 리뉴얼 전과 같다. 무기는 몸과 따로 그려 장비에 따라 바뀐다.
 */
const C = { brass: hex('#c9a052'), cord: hex('#2f4a9c') };

// ---------- 자세 ----------
/** 원화의 선 자세. 두 팔을 내리고 칼끝을 바닥 쪽으로 늘어뜨린다. rest는 원화에 가까운 정도(puppet.js) */
const stand = (phase) => { const b = sin(phase); return { ...poseOf({ name: 'idle', phase }), yaw: 0, lean: 0, rest: 1, hip: 55 + b * 0.35, stance: [[3, -10, 0], [-3, 10, 0]], L: [3, -17, 55 + b * 0.5], R: [5, 17, 55 + b * 0.5], blade: unit([0.4, 0.3, -0.85]) }; };
/** a에서 b로 t만큼. 칼끝은 둥글게 돌고, 빛의 자취는 남기지 않는다 */
const blend = (a, b, t) => ({
  ...a, yaw: lerp(a.yaw, b.yaw, t), lean: lerp(a.lean, b.lean, t), hip: lerp(a.hip, b.hip, t), stance: a.stance.map((s, i) => mid(s, b.stance[i], t)),
  L: mid(a.L, b.L, t), R: mid(a.R, b.R, t), blade: turn(a.blade, b.blade, t), flutter: lerp(a.flutter, b.flutter, t), rest: lerp(a.rest ?? 0, b.rest ?? 0, t), chest: 0, trail: undefined, power: 0,
});
/**
 * 공격과 무공은 게임의 시간에 맞춰 여섯 칸이다. 세 번째 칸에서 칼이 앞을 지나며, 그때 피해가 들어간다.
 * 들어 올리는 첫 칸은 대기에서, 거두는 마지막 두 칸은 대기로 이어진다.
 */
export function heroPose(info) {
  const idle = stand(0);
  if (info.name === 'idle') return stand(info.phase);
  if (info.name === 'attack') {
    const cut = poseOf({ name: 'attack', i: 2 }), end = poseOf({ name: 'attack', i: 3 });
    const top = { ...idle, rest: 0, yaw: 0.85, lean: -3, hip: 53, stance: [[-12, -9, 0], [11, 8, 0]], R: [-7, 19, 94], L: [17, -10, 74], blade: unit([-0.5, 0.5, 0.75]), flutter: -0.4 };
    const lift = { ...blend(idle, top, 0.6), R: [7, 22, 82], blade: unit([0.12, 0.66, 0.62]) };
    return [lift, top, { ...cut, trail: unit([0.05, 0.85, 0.75]) }, end, { ...blend(end, idle, 0.4), R: [22, -3, 55], flutter: 0.8 }, { ...blend(end, idle, 0.8), flutter: 0.2 }][info.i];
  }
  if (info.name === 'skill') {
    const p = poseOf(info);
    // 칼끝이 칸 밖으로 나가지 않게 머리 위의 손을 조금 낮춘다
    if (info.i < 2) return { ...p, R: [-3, 5, 104], L: [-4, -4, 100], blade: turn(p.blade, [-1, 0.05, 0.35], 0.12) };
    if (info.i < 4) return p;
    const low = poseOf({ name: 'skill', i: 3 });
    return info.i === 4 ? { ...blend(low, idle, 0.42), two: false, flutter: 1 } : { ...blend(low, idle, 0.82), two: false, flutter: 0.3 };
  }
  // 맞는 순간 상체가 젖혀지고 무릎이 꺾였다가 돌아온다
  if (info.name === 'hit') return info.i ? { ...blend(poseOf(info), idle, 0.35), wince: true, head: -1, flutter: -0.4 } : { ...poseOf(info), lean: -10, hip: 51, stance: [[-12, -9, 0], [11, 9, 0]], blade: unit([0.45, 0.75, 0.05]), flutter: -1 };
  if (info.name === 'death') {
    // 무릎이 꺾이며 등 쪽으로 눕고, 칼은 손에서 힘이 빠지며 바닥에 놓인다
    const k = info.i / 5, hurt = { ...poseOf({ name: 'hit', i: 0 }), lean: -8 };
    return { ...blend(hurt, idle, 0.3 + k * 0.5), hip: 55 - 9 * sin(min(1, k * 1.5) * Math.PI), blade: turn([0.5, 0.65, 0.1], [0.35, 0.3, -0.88], min(1, k * 1.3)), flutter: lerp(-0.8, 0, k), fall: [5, 20, 46, 74, 88, 86][info.i] };
  }
  return poseOf(info);
}

/**
 * 장검. 원화의 칼처럼 길고 곧은 외날에 금빛 코등이와 술을 단다. 등급이 올라도 모양은 같고 쇠의 색, 장식, 기운만 달라진다.
 * steel은 날의 [칼등, 옆면, 날끝, 밝은 선]
 */
const IRON = { steel: ['#475061', '#8e99a8', '#f3f7fb', '#dfe7f0'], brass: C.brass, grip: hex('#2b3a72'), gripDark: hex('#121a38'), cord: C.cord, length: 46, width: 1.8, trail: '196,214,255' };
function longSword(body, p, RH, K, n) {
  const L = K.length;
  /** 칼등 쪽. 날은 이쪽으로 아주 조금 휜다 */
  const back = (v) => { const e = cross(cross(v, [0, 0, 1]), v); return Math.hypot(...e) < 0.05 ? [0, 0, 1] : unit(e); };
  const along = (v, k) => { const e = back(v); return add(RH, v.map((q, i) => q * k + e[i] * (max(0, k) / L) ** 2 * (K.curve ?? 1))); };
  const d = unit(p.blade), at = (k) => along(d, k), e = back(d);
  body.tube(at(-8), at(3), 1.5, 1.55, (x) => mixc(K.grip, K.gripDark, ss(0.7, 0.95, abs(sin(x.u * 16)))), { group: 'grip', k: 0.6 });
  body.tube(at(-9.6), at(-7.6), 1.75, 1.7, [...K.brass, 0.6], { group: 'pommel', k: 0.5 });
  body.blob(at(3.6), [1.2, K.guard ?? 4.2, 1.7], [...K.brass, 0.6], { group: 'guard', k: 0.5, axis: d, ref: cross(d, VIEW(body)) });
  if (K.collar) body.tube(at(4), at(4 + K.collar), 1.5, 1.3, [...K.brass, 0.7], { group: 'collar', k: 0.4, wide: 0.8 });
  // 자루 구멍에 드리운 술
  const t0 = at(-7), t1 = add(t0, [-1.4 - p.flutter * 2, 0, -5]), t2 = add(t0, [-2.2 - p.flutter * 5, p.flutter, -13 + abs(p.flutter) * 2]);
  body.tube(t0, t1, 0.45, 0.45, K.cord, { group: 'cord', k: 0.8 }).tube(t1, t2, 0.6, 1.1, (x) => mixc(K.cord, gain(K.cord, 0.5), 0.5 + 0.5 * sin(x.ang * 5)), { group: 'cord', k: 0.8 });
  const N = 14, wide = (t) => K.width * (t < 0.8 ? 1 - t * 0.1 : ((1 - t) / 0.2) * 0.92), [spine, side, edge, shine] = K.steel;
  for (let i = 0; i < N; i++) {
    const a = i / N, b = min(1, (i + 1.3) / N), A = at(4 + a * (L - 4)), B = at(4 + b * (L - 4));
    const pt = (o, w, k) => add(o, e.map((v) => v * w * k));
    body.mark([mid(A, B, 0.5), pt(A, wide(a), 1), pt(B, wide(b), 1), pt(B, wide(b), -1), pt(A, wide(a), -1), pt(A, wide(a), -0.25), pt(B, wide(b), -0.25)], (g, [c, a1, b1, b2, a2, m1, m2]) => {
      g.fillStyle = side; g.fill(poly([a1, b1, b2, a2]));
      g.fillStyle = edge; g.fill(poly([m1, m2, b2, a2]));
      stroke(g, poly([a1, b1], false), spine, 0.6, 'butt'); stroke(g, poly([a2, b2], false), shine, 0.5, 'butt');
      // 전설의 금 입사(무늬 선), 호랑이의 줄무늬
      if (K.inlay && i > 0 && i < 9) stroke(g, poly([mid(a1, m1, 0.5), mid(b1, m2, 0.5)], false), K.inlay, 0.7, 'butt');
      if (K.stripe && i % 2 && i < 12) stroke(g, poly([a1, c], false), K.stripe, 1);
    }, { slack: 1.6 });
  }
  const V = (k) => body.V(at(k));
  if (K.gem) body.mark([at(3.6)], (g, [q]) => { g.fillStyle = '#17100c'; g.fill(ellipse(q[0], q[1], 1.7, 1.7)); g.fillStyle = K.gem; g.fill(ellipse(q[0], q[1], 1.25, 1.25)); g.fillStyle = 'rgba(255,255,255,.85)'; g.fill(ellipse(q[0] - 0.4, q[1] - 0.4, 0.4, 0.4)); }, { slack: 4 });
  if (K.glow) body.lights.push((g) => { for (let k = 8; k <= L; k += 6) { const q = V(k); glow(g, q[0], q[1], K.glowSize, `rgba(${K.glow},.26)`); } });
  if (K.flame) body.lights.push((g) => {
    for (let i = 0; i < 11; i++) {
      const q = V(7 + i * (L - 7) / 11), t = (n * 0.37 + i * 0.61) % 1, x = q[0] + sin(i * 9 + n) * 2, v = q[1] - t * 13;
      glow(g, x, v, 5 * (1 - t) + 2, `rgba(255,${(180 - t * 130) | 0},40,${0.7 * (1 - t)})`); glow(g, x, v, 2 * (1 - t) + 0.6, 'rgba(255,240,180,.75)');
    }
  });
  if (p.power) body.lights.push((g) => { for (const k of [10, 18, 26, 34, L]) { const q = V(k); glow(g, q[0], q[1], 8 * p.power, `rgba(${K.trail},.32)`); } });
  sweep(body, p, K, along);
}
/** 보는 쪽. 코등이의 넓은 면이 늘 보이게 한다 */
const VIEW = (body) => body.view[2];
/** 벨 때 칼끝을 따라 남는 빛의 자취 */
function sweep(body, p, K, along) {
  if (!p.trail) return;
  const L = K.length, steps = Array.from({ length: 11 }, (_, i) => turn(p.trail, p.blade, i / 10));
  const outer = steps.map((v) => body.V(along(v, L + 2))), inner = steps.map((v) => body.V(along(v, L * 0.45)));
  body.lights.push((g) => {
    for (let i = 0; i < 10; i++) { g.fillStyle = `rgba(${K.trail},${0.04 + (i / 10) * 0.32})`; g.fill(poly([outer[i], outer[i + 1], inner[i + 1], inner[i]])); }
    stroke(g, smooth(outer.slice(3), false), 'rgba(255,255,255,.8)', 1);
  });
}

/**
 * 칠지도. 공식 원화(art/characters/references/chiljido.png)에서 떼어 낸 그림을 칼의 자세에 맞춰 눕혀 입힌다.
 * 모양과 색을 새로 그리지 않으므로 일곱 날, 금 장식, 보석이 원화 그대로다. 청록 기운만 칸마다 움직이게 따로 그린다.
 * 날의 넓은 면은 늘 보는 쪽으로 돌려 어느 방향에서도 가지가 보인다.
 */
const ART = { cx: 80.5, tip: 7, guard: 848, pommel: 1087, grip: 948 };
const chilArt = typeof Image === 'undefined' ? null : await (async () => {
  const i = new Image(); i.src = '/art/weapons/chiljido.png'; await i.decode();
  // 다섯 배 넘게 줄여 그리므로 미리 반으로 줄여 결이 깨지지 않게 한다
  const c = Object.assign(document.createElement('canvas'), { width: i.width / 2, height: i.height / 2 }), g = c.getContext('2d');
  g.imageSmoothingQuality = 'high'; g.filter = 'brightness(1.12) contrast(1.08) saturate(1.7)'; g.drawImage(i, 0, 0, c.width, c.height);
  return { c, w: i.width, h: i.height };
})();
function sevenBlades(body, p, RH, K, n, phase) {
  const d = unit(p.blade), per = K.span / (ART.pommel - ART.tip), wide = per * K.wide;
  // 몸 좌표로 옮긴 보는 쪽. 날의 옆 방향은 칼과 보는 쪽 모두에 수직이다
  const eye = [[1, 0, 0], [0, 1, 0], [0, 0, 1]].map((v) => body.dirv(v)[2]), e = unit(cross(d, eye));
  /** 원화의 화소가 놓이는 자리. 손은 자루의 가운데를 쥔다 */
  const at = (x, y) => add(RH, d.map((v, i) => v * (ART.grip - y) * per + e[i] * (x - ART.cx) * wide));
  const along = (v, k) => add(RH, v.map((q) => q * k));
  // 자루는 손가락에 가려져야 하므로 둥근 기둥으로 두고, 나머지는 원화를 조각조각 입힌다
  body.tube(at(ART.cx, 1015), at(ART.cx, 880), 1.35, 1.35, (x) => mixc(hex('#242126'), C.brass, ss(0.9, 0.97, abs(sin(x.u * 13 + x.ang)))), { group: 'grip', k: 0.6 });
  const strip = (y0, y1, xs) => {
    for (const [x0, x1] of xs) body.mark([at((x0 + x1) / 2, (y0 + y1) / 2), at(x0, y0), at(x1, y0), at(x1, y1), at(x0, y1)], (g) => {
      const [o, px, py] = [at(0, 0), at(1, 0), at(0, 1)].map((q) => body.V(q));
      g.transform(px[0] - o[0], px[1] - o[1], py[0] - o[0], py[1] - o[1], o[0], o[1]);
      // 이웃 조각과 살짝 겹쳐 틈을 없앤다
      const [a, b] = [Math.max(0, x0 - 4), Math.max(0, y0 - 4)], [w, h] = [Math.min(chilArt.w, x1 + 4) - a, Math.min(chilArt.h, y1 + 4) - b];
      g.imageSmoothingQuality = 'high'; g.drawImage(chilArt.c, a / 2, b / 2, w / 2, h / 2, a, b, w, h);
    }, { slack: 2.2 });
  };
  const all = [[0, 54], [54, 107], [107, 160]];
  for (let y = 0; y < 840; y += 42) strip(y, y + 42, all);
  strip(840, 890, all); strip(1005, 1050, [[40, 120]]); strip(1050, 1094, [[40, 120]]);
  // 빛은 몸에 가려진 자리에서 비치지 않도록 덧그림으로 얹는다
  const shine = (pts, draw) => body.mark(pts, draw, { slack: 3, top: true });
  for (let k = 0; k < 7; k++) shine([at(ART.cx, 90 + k * 118)], (g, [q]) => glow(g, q[0], q[1], K.glowSize, `rgba(${K.glow},.055)`));
  // 푸른 보석 셋
  for (const y of [327, 515, 705]) shine([at(ART.cx, y)], (g, [q]) => { glow(g, q[0], q[1], 2.6, 'rgba(60,120,255,.95)'); glow(g, q[0], q[1], 0.9, 'rgba(210,230,255,.9)'); });
  // 날을 감고 오르는 청록 기운. 칼 뒤로 돌아간 부분은 긋지 않는다
  const turn = (t) => t * 15 + phase + n * 1.05, wisp = (t) => at(ART.cx + sin(turn(t)) * 36, lerp(820, 60, t));
  for (let i = 0; i < 44; i++) {
    const t = i / 44, beat = max(0, sin(t * 12 + n * 1.3 + phase) - 0.1);
    if (Math.cos(turn(t)) < -0.2 || beat <= 0) continue;
    shine([wisp(t), wisp((i + 1) / 44)], (g, [q, w]) => { stroke(g, poly([q, w], false), `rgba(40,225,205,${0.42 * beat})`, 1.5); stroke(g, poly([q, w], false), `rgba(190,255,244,${0.8 * beat})`, 0.55); });
  }
  if (p.power) body.lights.push((g) => { for (const y of [60, 220, 400, 580, 760]) { const q = body.V(at(ART.cx, y)); glow(g, q[0], q[1], 7 * p.power, `rgba(${K.trail},.2)`); } });
  sweep(body, p, K, along);
}

const rig = await load('swordsman');
const withSword = (look = {}) => { const own = { ...IRON, ...look }; return { ...LIGHT, rim: 'rgba(176,204,255,.55)', edge: 'rgba(236,232,255,.34)', ...puppet(rig, heroPose, (body, p, RH, n, phase) => (own.art ? sevenBlades : longSword)(body, p, RH, own, n, phase)) }; };
export const swordsman = withSword();
const metal = (h) => hex(h);
/** 등급 무기. 기운의 색은 지금 게임의 다섯 등급과 같다 */
export const rareSword = withSword({ steel: ['#1f4568', '#5d9ccc', '#e6f7ff', '#ffffff'], brass: metal('#c9d6e2'), grip: metal('#24446c'), gripDark: metal('#10203a'), cord: metal('#3f8fd8'), length: 46, width: 2, trail: '130,200,255', glow: '90,170,255', glowSize: 5 });
export const heroSword = withSword({ steel: ['#3d2263', '#8f63c8', '#f4e6ff', '#ffffff'], brass: metal('#e0b250'), grip: metal('#40206a'), gripDark: metal('#1d0d36'), cord: metal('#a24ae0'), length: 46, width: 2.15, guard: 4.5, collar: 3, gem: '#e58aff', trail: '205,140,255', glow: '180,90,255', glowSize: 8 });
export const legendSword = withSword({ steel: ['#8a5f1c', '#e2bc5c', '#fffbe4', '#ffffff'], brass: metal('#ffe08a'), grip: metal('#1f6a56'), gripDark: metal('#0d3128'), cord: metal('#2fae86'), length: 46, width: 2.3, guard: 4.8, collar: 4, inlay: '#1f7a60', gem: '#58f0b8', trail: '255,220,120', glow: '255,200,80', glowSize: 10 });
export const flameSword = withSword({ steel: ['#5a120c', '#d8482a', '#ffe6a0', '#fff6d8'], brass: metal('#4a2420'), grip: metal('#7a2114'), gripDark: metal('#2c0a06'), cord: metal('#ff8a2a'), length: 46, width: 2.2, guard: 4.6, collar: 3, gem: '#ffd84a', trail: '255,150,60', glow: '255,110,30', glowSize: 9, flame: true });
export const tigerSword = withSword({ steel: ['#5c6470', '#e6ebf0', '#ffffff', '#ffffff'], brass: metal('#3a3b48'), grip: metal('#e9e6da'), gripDark: metal('#6c6a66'), cord: metal('#7fdcff'), length: 46, width: 2.3, guard: 4.7, collar: 3, stripe: '#1c1d28', gem: '#6fe8ff', trail: '170,235,255', glow: '140,210,255', glowSize: 10 });
/** 신화. length는 손에서 칼끝까지, span은 칼 전체의 길이(칸의 1px), wide는 작은 화면에서도 가지가 보이도록 옆으로만 넓힌 배율 */
const mythic = withSword({ art: true, span: 49.5, length: 43, wide: 1.7, trail: '70,190,235', glow: '40,205,200', glowSize: 9 });
// 가지가 가늘어 몸과 같은 역광을 두르면 흑철색이 묻힌다
export const chiljido = { ...mythic, rim: 'rgba(150,200,235,.22)', edge: 'rgba(255,236,190,.16)' };
