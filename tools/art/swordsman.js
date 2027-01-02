import { glow } from './paint.js';
import { poseOf } from './swordsmanPose.js';
import { LIGHT, abs, add, cross, ellipse, gain, hex, lerp, max, mid, min, mixc, poly, sin, smooth, ss, stroke, turn, unit } from './heroKit.js';
import { load, puppet } from './puppet/puppet.js';
import { SWORDS, bowOf, shapeOf } from './swords.js';

/**
 * 검객. 몸은 Muse 원화(art/characters/references/muse/swordsman-armor)를 부위로 나눈 층을 관절에 맞춰 움직인 것이다(puppet/puppet.js).
 * 칸의 수, 발의 걸음, 칼이 지나는 때는 리뉴얼 전과 같다. 무기는 몸과 따로 그려 장비에 따라 바뀐다. 무기마다의 생김새는 swords.js에 있다.
 */

/**
 * 장검. 원화의 칼처럼 길고 곧은 양날검이다. 날개 모양의 금빛 코등이와 두 손으로 쥘 수 있는 긴 자루, 술을 단다.
 * 날은 휘지 않는다. 등급이 올라도 모양은 같고 쇠의 색, 장식, 기운만 달라진다.
 * 손은 코등이 바로 밑을 쥐고, 남는 자루는 왼손의 자리다. 값의 뜻은 swords.js에 있다
 */
const HILT = { guard: 4.4, end: -11.5 };
function longSword(body, p, RH, K, n) {
  const L = K.length, d = unit(p.blade), at = (k) => add(RH, d.map((q) => q * k)), eye = VIEW(body);
  /** 날의 넓은 면은 늘 보는 쪽으로 돌린다. side는 화면에서 날에 수직인 쪽 */
  const e = cross(d, eye), side = Math.hypot(...e) < 0.05 ? [0, 0, 1] : unit(e);
  body.tube(at(HILT.end), at(HILT.guard), 1.35, 1.45, (x) => mixc(K.grip, K.gripDark, ss(0.7, 0.95, abs(sin(x.u * 22)))), { group: 'grip', k: 0.6 });
  body.tube(at(HILT.end - 2), at(HILT.end + 0.4), 1.9, 1.6, [...K.brass, 0.6], { group: 'pommel', k: 0.5 });
  // 자루 끝에 드리운 술
  const t0 = at(HILT.end - 1), t1 = add(t0, [-1.4 - p.flutter * 2, 0, -5]), t2 = add(t0, [-2.2 - p.flutter * 5, p.flutter, -12 + abs(p.flutter) * 2]);
  body.tube(t0, t1, 0.4, 0.4, K.cord, { group: 'cord', k: 0.8 }).tube(t1, t2, 0.55, 1, (x) => mixc(K.cord, gain(K.cord, 0.5), 0.5 + 0.5 * sin(x.ang * 5)), { group: 'cord', k: 0.8 });
  const N = 12, from = HILT.guard + 1, wide = (t) => K.width * (t < 0.86 ? 1 - t * 0.18 : ((1 - t) / 0.14) * 0.845), [rim, shade, light, ridge] = K.steel;
  const pt = (o, w) => add(o, side.map((v) => v * w));
  for (let i = 0; i < N; i++) {
    const a = i / N, b = min(1, (i + 1.25) / N), A = at(from + a * (L - from)), B = at(from + b * (L - from));
    body.mark([mid(A, B, 0.5), pt(A, wide(a)), pt(B, wide(b)), pt(B, -wide(b)), pt(A, -wide(a)), A, B], (g, [c, a1, b1, b2, a2, m1, m2]) => {
      // 등마루를 사이에 두고 위쪽 면은 밝고 아래쪽 면은 그늘진다
      const up = a1[1] + b1[1] < a2[1] + b2[1];
      g.fillStyle = up ? light : shade; g.fill(poly([a1, b1, m2, m1]));
      g.fillStyle = up ? shade : light; g.fill(poly([m1, m2, b2, a2]));
      stroke(g, poly([a1, b1], false), rim, 0.45, 'butt'); stroke(g, poly([a2, b2], false), rim, 0.45, 'butt');
      stroke(g, poly([m1, m2], false), K.inlay && i < 8 ? K.inlay : ridge, K.inlay && i < 8 ? 0.8 : 0.4, 'butt');
      if (K.stripe && i % 2 && i < 10) stroke(g, poly([a1, c], false), K.stripe, 1);
    }, { slack: 1.6 });
  }
  // 코등이는 칼끝 쪽으로 살짝 벌어진 두 날개와 가운데 꽃판이다. 작은 화면에서도 손과 날의 경계가 보인다
  const w = K.guard ?? 4.4, B = K.brass.map((v) => (v * 255) | 0), gold = `rgb(${B})`, dark = `rgb(${B.map((v) => (v * 0.42) | 0)})`, bright = `rgb(${B.map((v) => min(255, v * 1.35 + 20) | 0)})`;
  const wing = (k) => [pt(at(HILT.guard - 0.9), 0), pt(at(HILT.guard - 0.5), w * 0.55 * k), pt(at(HILT.guard + 1.1), w * k), pt(at(HILT.guard + 1.5), w * 0.8 * k), pt(at(HILT.guard + 1.1), w * 0.45 * k), pt(at(HILT.guard + 1.9), 0)];
  body.mark([at(HILT.guard), ...wing(1), ...wing(-1)], (g, [, ...q]) => {
    for (const s of [q.slice(0, 6), q.slice(6)]) { stroke(g, poly(s), dark, 1); g.fillStyle = gold; g.fill(poly(s)); }
    for (const s of [q.slice(0, 6), q.slice(6)]) stroke(g, poly(s.slice(2, 6), false), bright, 0.5);
  }, { slack: 4 });
  if (K.collar) body.tube(at(HILT.guard + 1), at(HILT.guard + 1 + K.collar), 1.5, 1.25, [...K.brass, 0.7], { group: 'collar', k: 0.4, wide: 0.8 });
  const V = (k) => body.V(at(k));
  if (K.gem) body.mark([at(HILT.guard + 0.5)], (g, [q]) => { g.fillStyle = '#17100c'; g.fill(ellipse(q[0], q[1], 1.7, 1.7)); g.fillStyle = K.gem; g.fill(ellipse(q[0], q[1], 1.25, 1.25)); g.fillStyle = 'rgba(255,255,255,.85)'; g.fill(ellipse(q[0] - 0.4, q[1] - 0.4, 0.4, 0.4)); }, { slack: 4 });
  if (K.glow) body.lights.push((g) => { for (let k = 8; k <= L; k += 6) { const q = V(k); glow(g, q[0], q[1], K.glowSize, `rgba(${K.glow},.26)`); } });
  if (K.flame) body.lights.push((g) => {
    for (let i = 0; i < 11; i++) {
      const q = V(7 + i * (L - 7) / 11), t = (n * 0.37 + i * 0.61) % 1, x = q[0] + sin(i * 9 + n) * 2, v = q[1] - t * 13;
      glow(g, x, v, 5 * (1 - t) + 2, `rgba(255,${(180 - t * 130) | 0},40,${0.7 * (1 - t)})`); glow(g, x, v, 2 * (1 - t) + 0.6, 'rgba(255,240,180,.75)');
    }
  });
  if (p.power) body.lights.push((g) => { for (const k of [10, 18, 26, 34, L]) { const q = V(k); glow(g, q[0], q[1], 8 * p.power, `rgba(${K.trail},.32)`); } });
  sweep(body, p, K, (v, k) => add(RH, v.map((q) => q * k)));
}
/**
 * 환도. 원화의 칼처럼 가늘고 등 쪽으로 살짝 휜 외날 칼이다. 둥근 코등이와 짙은 남색 자루, 붉은 술을 단다.
 * 휘는 쪽은 늘 칼등(위와 뒤)이고, 손에서 칼끝까지의 길이와 지나는 자리는 장검과 같다
 */
function hwando(body, p, RH, K, n) {
  const L = K.length, d = unit(p.blade), eye = VIEW(body), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const back = (() => { const u = [-0.55, 0, 0.84], k = dot(u, d); return unit(u.map((v, i) => v - d[i] * k)); })();
  // 칼이 보는 쪽으로 누워 짧게 보일수록 휨도 줄인다
  const flat = Math.hypot(...cross(d, unit(eye))) ** 1.5;
  const at = (k) => { const t = max(0, k - HILT.guard) / (L - HILT.guard); return add(RH, d.map((q, i) => q * k + back[i] * flat * bowOf(K, t))); };
  const e = cross(d, eye), s0 = Math.hypot(...e) < 0.05 ? [0, 0, 1] : unit(e), side = dot(s0, back) < 0 ? s0.map((v) => -v) : s0;
  body.tube(at(HILT.end), at(HILT.guard), 1.2, 1.3, (x) => mixc(K.grip, K.brass, 0.55 * ss(0.93, 0.99, abs(sin(x.u * 11)))), { group: 'grip', k: 0.6 });
  body.tube(at(HILT.end - 1.6), at(HILT.end + 0.6), 1.5, 1.5, [...K.brass, 0.6], { group: 'pommel', k: 0.5 });
  const t0 = at(HILT.end - 1), t1 = add(t0, [-1.2 - p.flutter * 2, 0, -4]), t2 = add(t0, [-2 - p.flutter * 5, p.flutter, -10 + abs(p.flutter) * 2]);
  body.tube(t0, t1, 0.35, 0.35, K.cord, { group: 'cord', k: 0.8 }).tube(t1, t2, 0.5, 0.95, (x) => mixc(K.cord, gain(K.cord, 0.5), 0.5 + 0.5 * sin(x.ang * 5)), { group: 'cord', k: 0.8 });
  const N = 14, from = HILT.guard + 0.6, wide = (t) => K.width * (t < 0.88 ? 1 - t * 0.12 : ((1 - t) / 0.12) * 0.894), [rim, shade, light, edge] = K.steel;
  const pt = (o, w) => add(o, side.map((v) => v * w));
  for (let i = 0; i < N; i++) {
    const a = i / N, b = min(1, (i + 1.25) / N), A = at(from + a * (L - from)), B = at(from + b * (L - from));
    // 칼등 쪽은 그늘지고 날 쪽은 밝다. 칼끝은 칼등으로 모인다
    body.mark([mid(A, B, 0.5), pt(A, K.width), pt(B, K.width), pt(B, K.width - 2 * wide(b)), pt(A, K.width - 2 * wide(a)), pt(A, K.width - 0.9 * wide(a)), pt(B, K.width - 0.9 * wide(b))], (g, [, a1, b1, b2, a2, m1, m2]) => {
      g.fillStyle = shade; g.fill(poly([a1, b1, m2, m1])); g.fillStyle = light; g.fill(poly([m1, m2, b2, a2]));
      stroke(g, poly([a1, b1], false), rim, 0.5, 'butt'); stroke(g, poly([a2, b2], false), edge, 0.35, 'butt');
    }, { slack: 1.6 });
  }
  // 둥근 코등이. 옆에서 보이는 얇은 판으로 그린다
  body.mark([at(HILT.guard), pt(at(HILT.guard), 2.9), pt(at(HILT.guard), -2.9)], (g, [, a, b]) => { stroke(g, poly([a, b], false), '#2a1f12', 2.1); stroke(g, poly([a, b], false), '#b0925a', 1.1); }, { slack: 4 });
  const V = (k) => body.V(at(k));
  if (p.power) body.lights.push((g) => { for (const k of [10, 18, 26, 34, L]) { const q = V(k); glow(g, q[0], q[1], 8 * p.power, `rgba(${K.trail},.32)`); } });
  sweep(body, p, K, (v, k) => add(RH, v.map((q) => q * k)));
}
/** 몸 좌표로 옮긴 보는 쪽. 날과 코등이의 넓은 면이 늘 보이게 한다 */
const VIEW = (body) => [[1, 0, 0], [0, 1, 0], [0, 0, 1]].map((v) => body.dirv(v)[2]);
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
  const eye = VIEW(body), e = unit(cross(d, eye));
  /** 원화의 화소가 놓이는 자리. 손은 자루의 가운데를 쥔다 */
  const at = (x, y) => add(RH, d.map((v, i) => v * (ART.grip - y) * per + e[i] * (x - ART.cx) * wide));
  const along = (v, k) => add(RH, v.map((q) => q * k));
  // 자루는 손가락에 가려져야 하므로 둥근 기둥으로 두고, 나머지는 원화를 조각조각 입힌다
  body.tube(at(ART.cx, 1015), at(ART.cx, 880), 1.35, 1.35, (x) => mixc(hex('#242126'), hex('#c9a052'), ss(0.9, 0.97, abs(sin(x.u * 13 + x.ang)))), { group: 'grip', k: 0.6 });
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

const rig = await load('swordsman'), SHAPES = { longSword, hwando, sevenBlades };
const withSword = (name) => { const own = SWORDS[name], draw = SHAPES[shapeOf(own)]; return { ...LIGHT, rim: 'rgba(176,204,255,.55)', edge: 'rgba(236,232,255,.34)', ...puppet(rig, poseOf, (body, p, RH, n, phase) => draw(body, p, RH, own, n, phase)) }; };
export const swordsman = withSword('swordsman'), rareSword = withSword('rareSword'), heroSword = withSword('heroSword'), legendSword = withSword('legendSword'), flameSword = withSword('flameSword'), tigerSword = withSword('tigerSword');
// 가지가 가늘어 몸과 같은 역광을 두르면 흑철색이 묻힌다
export const chiljido = { ...withSword('chiljido'), rim: 'rgba(150,200,235,.22)', edge: 'rgba(255,236,190,.16)' };
