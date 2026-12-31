import { EFFECTS } from '/src/assets/manifest/effects.ts';
import { grad, render } from './kit.js';
import { capsule, ellipse, glow, lerp, poly, rng, smooth, stroke, vol, sin, cos, PI, abs } from './paint.js';

const shaft = (g, x0, x1, w) => { stroke(g, poly([[x0, 0], [x1, 0]], false), '#2a160c', w + 1.4); stroke(g, poly([[x0, -0.3], [x1, -0.3]], false), '#e8cf9a', w); g.fillStyle = '#eef4fa'; g.fill(poly([[x1 + 9, 0], [x1 - 1, -3.4], [x1 + 1.5, 0], [x1 - 1, 3.4]])); for (const s of [-1, 1]) { g.fillStyle = s < 0 ? '#e4525a' : '#b52f3a'; g.fill(poly([[x0 - 3, s * 4], [x0 + 9, s * 3.4], [x0 + 13, 0], [x0, 0]])); } };
const star = (g, n, r0, r1, w, color, seed) => { const r = rng(seed); g.fillStyle = color; for (let i = 0; i < n; i++) { const a = (i / n) * PI * 2 + (r() - 0.5) * 0.4, l = r1 * (0.55 + r() * 0.45), p = w * (0.6 + r() * 0.7); g.fill(poly([[cos(a) * l, sin(a) * l], [cos(a + 1.57) * p, sin(a + 1.57) * p], [cos(a + 3.14) * r0, sin(a + 3.14) * r0], [cos(a - 1.57) * p, sin(a - 1.57) * p]])); } };
const ringBand = (g, rx, ry, color, w, blur) => { g.shadowColor = color; g.shadowBlur = blur * 3; stroke(g, ellipse(0, 0, rx, ry), color, w); stroke(g, ellipse(0, 0, rx, ry), color, w * 0.6); g.shadowBlur = 0; };

/** 가운데로 말려 드는 기운의 갈래. 태극(둘)과 삼태극(셋)의 물결을 따른다 */
export const orbArms = (g, arms, r, width, alpha) => { for (let k = 0; k < arms; k++) { g.save(); g.rotate((k * PI * 2) / arms); const a = [], b = []; for (let i = 0; i <= 48; i++) { const t = i / 48, q = t * 2.7, d = 3 + (r - 3) * t, w = sin(PI * Math.pow(t, 0.8)) * width * 0.5; a.push([cos(q) * d - sin(q) * w, sin(q) * d + cos(q) * w]); b.unshift([cos(q) * d + sin(q) * w * 0.35, sin(q) * d - cos(q) * w * 0.35]); } g.shadowColor = `rgba(255,255,255,${alpha})`; g.shadowBlur = 10; g.fillStyle = `rgba(255,255,255,${alpha * 0.8})`; g.fill(poly([...a, ...b])); g.restore(); } g.shadowBlur = 0; };

const DRAW = {
  arrow(g) { g.fillStyle = grad(g, [[0, 'rgba(190,225,255,0)'], [1, 'rgba(215,238,255,.75)']], -48, 0, 22, 0); g.fill(poly([[-48, 0], [22, -3.2], [22, 3.2]])); shaft(g, 2, 36, 1.8); },
  piercingArrow(g) {
    g.fillStyle = grad(g, [[0, 'rgba(255,120,30,0)'], [0.6, 'rgba(255,150,40,.55)'], [1, 'rgba(255,214,110,.95)']], -95, 0, 74, 0);
    for (const s of [-1, 1]) g.fill(smooth([[-95, s * 3], [-30, s * 21], [40, s * 19], [88, 0], [30, s * 5], [-30, s * 5]]));
    g.fillStyle = grad(g, [[0, 'rgba(255,240,200,0)'], [1, 'rgba(255,252,232,1)']], -90, 0, 70, 0); g.fill(poly([[-90, 0], [70, -4.5], [92, 0], [70, 4.5]]));
    glow(g, 66, 0, 27, 'rgba(255,220,130,.85)'); shaft(g, 20, 76, 2.6);
  },
  ghostFire(g) { glow(g, 0, 0, 30, 'rgba(60,130,255,.7)'); for (const [r, c] of [[15, 'rgba(70,160,255,.8)'], [10, 'rgba(140,220,255,.95)'], [5.5, '#f2feff']]) { g.fillStyle = c; g.fill(smooth([[0, -r * 1.65], [r * 0.7, -r * 0.3], [r * 0.85, r * 0.5], [0, r], [-r * 0.85, r * 0.5], [-r * 0.45, -r * 0.4]])); } g.fillStyle = '#1b2f6b'; for (const s of [-1, 1]) g.fill(ellipse(s * 4, 1, 1.7, 2.4)); },
  soulFire(g) { glow(g, 0, 0, 30, 'rgba(170,60,255,.7)'); for (const [r, c] of [[15, 'rgba(150,50,240,.85)'], [10, 'rgba(255,110,220,.95)'], [5.5, '#fff0fb']]) { g.fillStyle = c; g.fill(smooth([[0, -r * 1.65], [r * 0.7, -r * 0.3], [r * 0.85, r * 0.5], [0, r], [-r * 0.85, r * 0.5], [-r * 0.45, -r * 0.4]])); } g.fillStyle = '#3a0a4a'; for (const s of [-1, 1]) g.fill(poly([[s * 2, 0], [s * 7, -3], [s * 6, 3]])); g.fill(ellipse(0, 7, 2.4, 3)); },
  enemyArrow(g) { g.fillStyle = grad(g, [[0, 'rgba(255,120,90,0)'], [1, 'rgba(255,150,110,.7)']], -42, 0, 20, 0); g.fill(poly([[-42, 0], [20, -3.4], [20, 3.4]])); stroke(g, poly([[-6, 0], [28, 0]], false), '#160a08', 3.6); stroke(g, poly([[-6, 0], [28, 0]], false), '#8a5a3a', 2); g.fillStyle = '#d8dce4'; g.fill(poly([[39, 0], [26, -4.4], [29, 0], [26, 4.4]])); for (const s of [-1, 1]) { g.fillStyle = '#2a2228'; g.fill(poly([[-9, s * 5], [4, s * 4], [8, 0], [-5, 0]])); } },
  shuriken(g) { glow(g, 0, 0, 14, 'rgba(170,200,255,.5)'); for (let i = 0; i < 4; i++) { g.save(); g.rotate(i * PI / 2); vol(g, poly([[0, -13], [4, -3], [0, 0], [-3, -4]]), '#9aa6b8', 1.5, { light: 'rgba(255,255,255,.95)' }); g.restore(); } g.fillStyle = '#1a1e2a'; g.fill(ellipse(0, 0, 2.2, 2.2)); },
  redMoon(g) { glow(g, 0, 0, 100, 'rgba(255,60,40,.5)'); vol(g, ellipse(0, 0, 50, 50), '#c8382a', 22, { shade: 'rgba(50,0,10,.6)', light: 'rgba(255,190,140,.6)', line: 'rgba(0,0,0,0)' }); const r = rng(77); for (let i = 0; i < 16; i++) { const a = r() * 6.28, d = Math.sqrt(r()) * 38; g.fillStyle = 'rgba(90,10,14,.28)'; g.fill(ellipse(cos(a) * d, sin(a) * d, 3 + r() * 10, 2 + r() * 8)); } },
  venom(g) { glow(g, 0, 0, 27, 'rgba(120,220,70,.6)'); vol(g, smooth([[0, -13], [10, -7], [13, 3], [6, 12], [-6, 12], [-13, 3], [-10, -7]]), '#6cae34', 6, { light: 'rgba(240,255,180,.9)' }); for (const [x, y, r] of [[-4, -4, 3], [5, 3, 2.4], [-3, 6, 1.8]]) { g.fillStyle = 'rgba(232,255,160,.85)'; g.fill(ellipse(x, y, r, r)); } for (const [x, y, r] of [[-17, 9, 3], [16, -12, 2.6], [15, 13, 2]]) vol(g, ellipse(x, y, r, r), '#8fcf48', 2); },
  explosion(g) {
    const r = rng(41); glow(g, 0, 0, 84, 'rgba(255,90,20,.65)');
    for (const [n, d, s, c] of [[15, 44, 23, 'rgba(196,40,14,.85)'], [13, 32, 22, 'rgba(255,112,24,.9)'], [11, 19, 19, 'rgba(255,190,60,.95)'], [7, 8, 14, 'rgba(255,246,206,1)']]) for (let i = 0; i < n; i++) { const a = (i / n) * PI * 2 + r() * 0.5, l = d * (0.7 + r() * 0.5), z = s * (0.7 + r() * 0.5); g.save(); g.translate(cos(a) * l, sin(a) * l); g.rotate(a); g.fillStyle = c; g.fill(smooth([[-z * 0.8, 0], [-z * 0.2, -z * 0.62], [z * 0.6, -z * 0.4], [z * 1.25, 0], [z * 0.6, z * 0.4], [-z * 0.2, z * 0.62]])); g.restore(); }
    star(g, 13, 10, 82, 3.4, 'rgba(255,220,130,.9)', 12); glow(g, 0, 0, 26, 'rgba(255,255,255,1)');
  },
  dangerZone(g) { g.fillStyle = grad(g, [[0, 'rgba(255,255,255,.16)'], [0.8, 'rgba(255,255,255,.3)'], [1, 'rgba(255,255,255,.5)']], 0, 0, 0, 0, 90); g.save(); g.scale(1, 0.5); g.fill(ellipse(0, 0, 90, 90)); g.restore(); stroke(g, ellipse(0, 0, 89, 44.5), 'rgba(255,255,255,.95)', 2.6); stroke(g, ellipse(0, 0, 80, 40), 'rgba(255,255,255,.45)', 1.2); },
  coin(g) { vol(g, ellipse(0, 0, 10, 10), '#e0a83a', 4, { shade: 'rgba(90,40,0,.7)', light: 'rgba(255,250,200,.9)' }); stroke(g, ellipse(0, 0, 7.6, 7.6), '#8a5a14', 0.9); g.fillStyle = '#5a3a10'; g.fillRect(-2.8, -2.8, 5.6, 5.6); for (const [x, y] of [[0, -5.3], [0, 5.3], [-5.3, 0], [5.3, 0]]) { g.fillStyle = '#8a5a14'; g.fill(ellipse(x, y, 1.1, 1.1)); } },
  expOrb(g) { glow(g, 0, 0, 15, 'rgba(90,230,140,.75)'); glow(g, 0, 0, 8, 'rgba(200,255,190,1)'); star(g, 4, 0, 12, 1.3, 'rgba(255,255,255,.95)', 2); g.fillStyle = '#fff'; g.fill(ellipse(0, 0, 3, 3)); },
  actorShadow(g) { g.scale(1, 0.5); g.fillStyle = grad(g, [[0, 'rgba(4,8,12,.62)'], [0.5, 'rgba(4,8,12,.4)'], [1, 'rgba(4,8,12,0)']], 0, 0, 0, 0, 32); g.fillRect(-32, -32, 64, 64); },
  playerRing(g) { ringBand(g, 35, 17, 'rgba(255,214,120,.65)', 1.5, 4); for (let i = 0; i < 4; i++) { const a = i * PI / 2 + PI / 4; g.fillStyle = 'rgba(255,232,170,.95)'; g.fill(ellipse(cos(a) * 35, sin(a) * 17, 2.6, 1.7)); } },
  glow(g) { glow(g, 0, 0, 32, 'rgba(255,255,255,.55)'); glow(g, 0, 0, 16, 'rgba(255,255,255,.9)'); },
  spark(g) { g.fillStyle = grad(g, [[0, 'rgba(255,255,255,0)'], [0.75, '#ffffff'], [1, 'rgba(255,255,255,0)']], -20, 0, 20, 0); g.fill(poly([[-20, 0], [10, -2.6], [20, 0], [10, 2.6]])); },
  hitBurst(g) { glow(g, 0, 0, 40, 'rgba(255,200,110,.6)'); star(g, 11, 5, 45, 3.2, 'rgba(255,206,110,.95)', 4); star(g, 7, 4, 32, 3.2, '#fffbe6', 9); glow(g, 0, 0, 15, 'rgba(255,255,255,1)'); },
  critBurst(g) { glow(g, 0, 0, 74, 'rgba(255,90,40,.6)'); star(g, 17, 8, 73, 5, 'rgba(255,92,40,.95)', 14); star(g, 12, 7, 58, 5, 'rgba(255,196,70,1)', 19); star(g, 7, 6, 42, 5, '#fffdf0', 24); ringBand(g, 46, 46, 'rgba(255,190,90,.7)', 2, 5); glow(g, 0, 0, 24, 'rgba(255,255,255,1)'); },
  slashArc(g) {
    // 꼬리(위)에서 칼끝(아래)으로 갈수록 두껍고 밝다
    const crescent = (r, w, from, to, c) => { const a = [], b = []; for (let i = 0; i <= 60; i++) { const t = i / 60, q = from + (to - from) * t, k = Math.pow(sin(PI * Math.pow(t, 1.5)), 0.8) * w; a.push([cos(q) * r, sin(q) * r]); b.unshift([cos(q) * (r - k), sin(q) * (r - k)]); } g.fillStyle = c; g.fill(poly([...a, ...b])); };
for (let i = 0; i < 18; i++) crescent(93 - i * 0.08, 36 * Math.pow(1 - i / 18, 1.7) + 1.5, -1.38 + i * 0.022, 1.24 - i * 0.004, `rgba(255,255,255,${0.05 + i * 0.012})`);
  },
  // 칼끝이 그린 얇고 날카로운 선. 안쪽으로 결이 흐른다
  bladeEdge(g) {
    const arc = (r, w, from, to, c, pow = 1.7) => { const a = [], b = []; for (let i = 0; i <= 64; i++) { const t = i / 64, q = from + (to - from) * t, k = Math.pow(sin(PI * Math.pow(t, pow)), 0.9) * w; a.push([cos(q) * r, sin(q) * r]); b.unshift([cos(q) * (r - k), sin(q) * (r - k)]); } g.fillStyle = c; g.fill(poly([...a, ...b])); };
    const r = rng(31);
    for (let i = 0; i < 16; i++) { const d = 60 + r() * 28, s = -1.2 + r() * 1.1; arc(d, 1 + r() * 2.2, s, s + 0.7 + r() * 0.9, `rgba(255,255,255,${0.12 + r() * 0.22})`, 1.2); }
    g.shadowColor = 'rgba(255,255,255,.95)'; g.shadowBlur = 12; arc(92, 7, -1.5, 1.36, 'rgba(255,255,255,.95)'); g.shadowBlur = 5; arc(92.5, 3.6, -1.3, 1.34, '#fff'); g.shadowBlur = 0;
    glow(g, cos(1.12) * 90, sin(1.12) * 90, 11, 'rgba(255,255,255,.95)');
  },
  // 속이 찬 반달. 바깥은 또렷하고 안쪽은 물결처럼 풀린다
  bladeMoon(g) {
    const moon = (r, w, half, c) => { const a = [], b = []; for (let i = 0; i <= 64; i++) { const t = i / 64, q = -half + half * 2 * t, k = Math.pow(sin(PI * t), 0.85) * w; a.push([cos(q) * r, sin(q) * r]); b.unshift([cos(q) * (r - k), sin(q) * (r - k)]); } g.fillStyle = c; g.fill(poly([...a, ...b])); };
    for (let i = 0; i < 16; i++) moon(92 - i * 0.1, 54 * (1 - i / 17) + 2, 1.42 - i * 0.012, `rgba(255,255,255,${0.035 + i * 0.008})`);
    const r = rng(57);
    for (let i = 0; i < 22; i++) { const d = 58 + r() * 30, s = (r() - 0.5) * 1.3, p = []; for (let k = 0; k <= 16; k++) { const t = k / 16, q = s + (t - 0.5) * 0.75; p.push([cos(q) * (d + sin(t * PI) * 5), sin(q) * (d + sin(t * PI) * 5)]); } stroke(g, poly(p, false), `rgba(255,255,255,${0.1 + r() * 0.24})`, 0.7 + r() * 1.6); }
    g.shadowColor = 'rgba(255,255,255,.9)'; g.shadowBlur = 10; moon(92, 5, 1.46, 'rgba(255,255,255,.95)'); g.shadowBlur = 0;
  },
  // 칼을 뽑은 순간의 한 줄기 빛
  bladeLance(g) {
    const beam = (w, c) => { g.fillStyle = grad(g, [[0, 'rgba(255,255,255,0)'], [0.5, c], [0.86, c], [1, 'rgba(255,255,255,0)']], -118, 0, 118, 0); g.fill(smooth([[-118, 0], [-20, -w * 0.62], [66, -w], [118, 0], [66, w], [-20, w * 0.62]])); };
    beam(17, 'rgba(255,255,255,.2)'); beam(10, 'rgba(255,255,255,.4)'); beam(4.6, 'rgba(255,255,255,.95)'); beam(2, '#fff');
    glow(g, 72, 0, 18, 'rgba(255,255,255,.55)');
  },
  // 태조의 궁의 화살. 가운데는 금빛이고 둘레에 옅은 청색이 감돈다. 화살촉의 자리는 보통 화살과 같다
  bowRoyal(g) {
    const tail = (w, from, c, k = 1) => { g.fillStyle = grad(g, [[0, c.replace('A', 0)], [0.55, c.replace('A', 0.55 * k)], [0.8, c.replace('A', 0.95 * k)], [1, c.replace('A', 0.95 * k)]], from, 0, 34, 0); g.fill(smooth([[from, 0], [(from + 34) / 2, -w * 0.62], [24, -w], [36, 0], [24, w], [(from + 34) / 2, w * 0.62]])); };
    g.shadowColor = 'rgba(60,150,255,.9)'; g.shadowBlur = 8; tail(5.8, -82, 'rgba(70,150,255,A)', 0.5); g.shadowBlur = 0;
    tail(4.8, -74, 'rgba(255,184,58,A)'); tail(2, -58, 'rgba(255,238,170,A)');
    // 감기는 두 줄기 금빛
    for (const s of [-1, 1]) stroke(g, smooth(Array.from({ length: 12 }, (_, i) => [-66 + i * 7.6, sin(i * 0.95) * s * (2 + i * 0.42)]), false), 'rgba(255,206,96,.75)', 1);
    // 깃, 살대, 촉
    for (const s of [-1, 1]) { g.fillStyle = 'rgba(150,196,255,.95)'; g.fill(poly([[-24, s * 0.8], [-31, s * 6], [-19, s * 5.4], [-10, s * 0.8]])); }
    stroke(g, poly([[-28, 0], [30, 0]], false), '#8a5a14', 3.4); stroke(g, poly([[-28, 0], [30, 0]], false), '#fff1b8', 1.8);
    g.shadowColor = 'rgba(255,200,80,1)'; g.shadowBlur = 7; const head = poly([[42, 0], [26, -6.4], [30, 0], [26, 6.4]]); stroke(g, head, '#8a5a14', 1.6); g.fillStyle = grad(g, [[0, '#ffc94e'], [1, '#fffbe6']], 26, 0, 42, 0); g.fill(head); g.shadowBlur = 0;
    glow(g, 34, 0, 9, 'rgba(255,236,176,.55)');
  },
  // 태조의 궁이 맞은 자리. 활의 휜 모양 그대로 앞으로 퍼지는 금빛 충격파와, 그 가운데를 꿰뚫고 나간 화살의 빛
  bowRoyalHit(g) {
    glow(g, 6, 0, 58, 'rgba(255,176,50,.36)');
    // 각궁의 선: 줌통에서 뒤로 휘었다가 활고자가 앞으로 되휜다
    const bow = (x, h, w, c) => {
      const at = (t) => { const k = abs(t); return [x - 30 * k * k + (k > 0.7 ? (k - 0.7) * 62 : 0), t * h]; }, a = [], b = [];
      for (let i = 0; i <= 60; i++) { const t = i / 30 - 1, [px, py] = at(t), k = w * (0.18 + 0.82 * Math.pow(cos(t * PI * 0.5), 0.7)); a.push([px + k * 0.62, py]); b.unshift([px - k * 0.38, py]); }
      g.fillStyle = c; g.fill(poly([...a, ...b]));
    };
    g.shadowColor = 'rgba(60,150,255,1)'; g.shadowBlur = 9; bow(33, 60, 5, 'rgba(110,184,255,.6)');
    g.shadowColor = 'rgba(255,180,60,1)'; g.shadowBlur = 10; bow(21, 62, 13, 'rgba(255,190,74,.95)'); g.shadowBlur = 0; bow(22.5, 57, 5.4, 'rgba(255,247,208,.98)');
    g.shadowColor = 'rgba(255,180,60,.9)'; g.shadowBlur = 6; bow(-4, 42, 5, 'rgba(255,196,84,.6)'); g.shadowBlur = 0;
    // 앞으로 튀는 빛 여섯
    for (const [q, r, l] of [[-0.95, 40, 17], [-0.6, 47, 19], [-0.27, 50, 16], [0.27, 50, 16], [0.6, 47, 19], [0.95, 40, 17]]) { const at = (d, n) => [cos(q) * d - sin(q) * n, sin(q) * d + cos(q) * n]; g.fillStyle = 'rgba(255,226,140,.95)'; g.fill(poly([at(r, 0), at(r + l * 0.4, -2), at(r + l, 0), at(r + l * 0.4, 2)])); }
    g.shadowColor = 'rgba(255,190,70,1)'; g.shadowBlur = 8; g.fillStyle = 'rgba(255,214,112,.95)'; g.fill(poly([[-66, 0], [16, -4.6], [74, 0], [16, 4.6]])); g.shadowBlur = 0; g.fillStyle = '#fffdf0'; g.fill(poly([[-46, 0], [16, -2], [64, 0], [16, 2]]));
    glow(g, 12, 0, 17, 'rgba(255,250,224,.9)');
  },
  // 칠지도의 검기. 청색 초승달 하나에서 안팎으로 번갈아 여섯 갈래가 돋아 모두 일곱 날이 된다. 닿는 거리(92)를 넘지 않는다
  bladeSeven(g) {
    const at = (q, r) => [cos(q) * r, sin(q) * r];
    const crescent = (r, w, from, to, c) => { const a = [], b = []; for (let i = 0; i <= 60; i++) { const t = i / 60, q = lerp(from, to, t), k = Math.pow(sin(PI * Math.pow(t, 1.5)), 0.8) * w; a.push(at(q, r + k * 0.3)); b.unshift(at(q, r - k * 0.7)); } g.fillStyle = c; g.fill(poly([...a, ...b])); };
    for (let i = 0; i < 12; i++) crescent(78, 40 * Math.pow(1 - i / 12, 1.6) + 2, -1.36 + i * 0.02, 1.26, `rgba(${36 + i * 6},${120 + i * 9},255,${0.1 + i * 0.016})`);
    // 갈래: 큰 날에서 비스듬히 나와 칼끝 쪽으로 굽는다
    [-0.86, -0.56, -0.24, 0.1, 0.44, 0.78].forEach((q, i) => {
      const out = i % 2 ? 1 : -1, len = 0.34 + i * 0.022, w = 2.6 + i * 0.5, reach = out > 0 ? 13.5 : 24, a = [], b = [];
      for (let k = 0; k <= 20; k++) { const t = k / 20, r = 78 + out * reach * Math.pow(sin(t * PI * 0.5), 0.8), h = w * (1 - t) * (0.4 + t * 1.6) + 0.25; a.push(at(q + t * len, r + h)); b.unshift(at(q + t * len, r - h)); }
      const hook = poly([...a, ...b]);
      g.shadowColor = 'rgba(50,170,255,.95)'; g.shadowBlur = 9; g.fillStyle = 'rgba(96,206,255,.9)'; g.fill(hook); g.shadowBlur = 0;
      stroke(g, poly(a.map((p, k) => p.map((v, n) => (v + b[b.length - 1 - k][n]) / 2)), false), 'rgba(255,226,140,.95)', 1.5);
    });
    g.shadowColor = 'rgba(60,180,255,1)'; g.shadowBlur = 10; crescent(79, 9, -1.3, 1.34, 'rgba(120,214,255,.95)');
    g.shadowColor = 'rgba(255,190,70,.95)'; g.shadowBlur = 6; crescent(80, 4.6, -1.16, 1.34, 'rgba(255,214,112,.98)'); g.shadowBlur = 0; crescent(80.4, 1.9, -0.9, 1.33, '#fffbe8');
    glow(g, ...at(1.16, 79), 13, 'rgba(255,240,190,.9)');
  },
  // 맞은 자리의 빛. 곧은 날 하나와 좌우로 어긋난 여섯 가지, 칠지도의 실루엣이다. 칼끝이 오른쪽이다
  bladeSevenHit(g) {
    g.save(); g.scale(1.7, 1); glow(g, 0, 0, 40, 'rgba(40,140,255,.38)'); g.restore();
    const blade = (w, c) => { g.fillStyle = c; g.fill(poly([[-76, 0], [-60, -w * 0.7], [56, -w], [80, 0], [56, w], [-60, w * 0.7]])); };
    const branch = (x, s, w, c) => { const p = [[x, 0], [x + 12, s * 9], [x + 17, s * 20], [x + 34, s * 33]]; g.fillStyle = c; g.fill(smooth([p[0], [p[1][0] - w, p[1][1] + s * w * 0.5], [p[2][0] - w, p[2][1] + s * w * 0.4], p[3], [p[2][0] + w * 1.1, p[2][1] - s * w * 0.6], [p[1][0] + w * 1.2, p[1][1] - s * w]])); };
    const roots = [[-56, 1], [-40, -1], [-22, 1], [-6, -1], [12, 1], [28, -1]];
    g.shadowColor = 'rgba(50,160,255,1)'; g.shadowBlur = 14; for (const [x, s] of roots) branch(x, s, 3.6, 'rgba(70,180,255,.9)'); blade(6.6, 'rgba(80,190,255,.95)');
    g.shadowColor = 'rgba(255,190,70,.9)'; g.shadowBlur = 5; for (const [x, s] of roots) branch(x, s, 1.7, 'rgba(255,222,130,.95)'); blade(3.6, 'rgba(255,220,126,1)'); g.shadowBlur = 0; blade(1.7, '#fffdf0');
    glow(g, 4, 0, 13, 'rgba(255,252,230,.8)');
  },
  // 발치에서 위로 타오르는 기운의 갈래
  bladeAura(g) {
    const r = rng(12); g.filter = 'blur(5px)';
    for (let i = 0; i < 20; i++) { const x = (r() - 0.5) * 62, h = 70 + r() * 78, w = 4 + r() * 8, b = (r() - 0.5) * 20, y = 74 - Math.abs(x) * 0.25, a = 0.12 + r() * 0.2; g.fillStyle = grad(g, [[0, 'rgba(255,255,255,0)'], [0.28, `rgba(255,255,255,${a})`], [1, 'rgba(255,255,255,0)']], 0, y, 0, y - h); g.fill(smooth([[x - w * 0.5, y], [x - w + b * 0.4, y - h * 0.4], [x * 0.7 + b, y - h], [x + w + b * 0.5, y - h * 0.45], [x + w * 0.5, y]])); }
    g.filter = 'none'; g.save(); g.scale(1, 1.7); glow(g, 0, 8, 38, 'rgba(255,255,255,.2)'); g.restore();
    // 네모나게 잘려 보이지 않도록 좌우와 아래를 풀어 준다
    g.globalCompositeOperation = 'destination-in'; g.save(); g.scale(1, 1.65); g.fillStyle = grad(g, [[0, '#000'], [0.3, 'rgba(0,0,0,.9)'], [0.7, 'rgba(0,0,0,.4)'], [1, 'rgba(0,0,0,0)']], 0, 0, 0, 0, 50); g.fillRect(-60, -60, 120, 120); g.restore();
  },
  // 화살을 감싸고 뒤로 흩날리는 빛. 머리는 오른쪽 끝에 있다
  bowComet(g) {
    const r = rng(71);
    const body = (w, back, c) => { g.fillStyle = grad(g, [[0, 'rgba(255,255,255,0)'], [0.7, c], [1, c]], back, 0, 96, 0); g.fill(smooth([[back, 0], [10, -w * 0.72], [74, -w], [104, 0], [74, w], [10, w * 0.72]])); };
    body(24, -112, 'rgba(255,255,255,.16)'); body(15, -104, 'rgba(255,255,255,.28)'); body(7, -96, 'rgba(255,255,255,.6)'); body(3, -80, '#fff');
    for (let i = 0; i < 16; i++) { const y = (r() - 0.5) * 34, x = 40 - r() * 60, l = 40 + r() * 60, p = []; for (let k = 0; k <= 10; k++) { const t = k / 10; p.push([x - l * t, y * (1 + t * 0.35) + sin(t * 5 + i) * 2.4]); } g.strokeStyle = '#fff'; stroke(g, poly(p, false), `rgba(255,255,255,${0.1 + r() * 0.25})`, 0.7 + r() * 1.5); }
    glow(g, 86, 0, 26, 'rgba(255,255,255,.75)');
  },
  // 화살이 바람을 꿰뚫으며 남긴 고리를 옆에서 본 것
  bowRing(g) {
    g.shadowColor = '#fff'; g.shadowBlur = 12; stroke(g, ellipse(0, 0, 14, 54), 'rgba(255,255,255,.9)', 3.4); g.shadowBlur = 4; stroke(g, ellipse(0, 0, 14, 54), '#fff', 1.4); g.shadowBlur = 0;
    stroke(g, ellipse(-4, 0, 11, 44), 'rgba(255,255,255,.4)', 1.4); stroke(g, ellipse(4, 0, 17, 61), 'rgba(255,255,255,.22)', 1.2);
  },
  // 보름달. 바다의 얼룩이 비치고 테두리가 밝다
  bowMoon(g) {
    glow(g, 0, 0, 99, 'rgba(255,255,255,.42)');
    g.fillStyle = grad(g, [[0, 'rgba(255,255,255,.5)'], [0.7, 'rgba(255,255,255,.62)'], [1, 'rgba(255,255,255,.95)']], -16, -18, 0, 0, 74); g.fill(ellipse(0, 0, 72, 72));
    g.save(); g.clip(ellipse(0, 0, 72, 72)); g.globalCompositeOperation = 'destination-out'; g.filter = 'blur(5px)';
    for (const [x, y, a, b, k] of [[-22, -24, 24, 17, 0.42], [12, -34, 15, 11, 0.34], [-34, 12, 15, 21, 0.36], [22, 6, 20, 15, 0.38], [-4, 34, 24, 12, 0.32], [42, 30, 11, 9, 0.28]]) { g.fillStyle = `rgba(0,0,0,${k})`; g.fill(ellipse(x, y, a, b)); }
    g.restore(); g.shadowColor = '#fff'; g.shadowBlur = 9; stroke(g, ellipse(0, 0, 72, 72), 'rgba(255,255,255,.9)', 2); g.shadowBlur = 0;
  },
  // 몸을 둘러싼 물의 막. 가운데는 비치고 가장자리에 물결이 흐른다
  bowShell(g) {
    const shell = ellipse(0, 0, 74, 94);
    g.fillStyle = grad(g, [[0, 'rgba(255,255,255,.02)'], [0.66, 'rgba(255,255,255,.08)'], [0.9, 'rgba(255,255,255,.3)'], [1, 'rgba(255,255,255,.6)']], 0, 0, 0, 0, 90); g.save(); g.scale(0.8, 1); g.fill(ellipse(0, 0, 92, 94)); g.restore();
    g.save(); g.clip(shell); const r = rng(83);
    for (let i = 0; i < 9; i++) { const y = -78 + i * 20, p = []; for (let k = 0; k <= 30; k++) { const t = k / 15 - 1; p.push([t * 76, y + (1 - t * t) * 15 + sin(t * 7 + i * 1.7) * 4]); } stroke(g, poly(p, false), `rgba(255,255,255,${0.14 + r() * 0.24})`, 1 + r() * 2.4); }
    g.restore(); g.shadowColor = '#fff'; g.shadowBlur = 10; stroke(g, shell, 'rgba(255,255,255,.6)', 2); g.shadowBlur = 0;
    g.fillStyle = 'rgba(255,255,255,.55)'; g.filter = 'blur(2px)'; g.fill(smooth([[-46, -58], [-24, -78], [-30, -66], [-50, -36], [-56, -30]])); g.filter = 'none';
  },
  // 위에서 내려다본 연꽃. 바닥에 눕혀 쓴다
  bowLotus(g) {
    glow(g, 0, 0, 92, 'rgba(255,255,255,.2)');
    for (const [n, r0, r1, w, turn, a] of [[12, 34, 91, 17, 0, 0.34], [10, 22, 70, 15, 0.3, 0.44], [8, 8, 47, 12, 0.1, 0.58]]) for (let i = 0; i < n; i++) {
      g.save(); g.rotate(turn + (i / n) * PI * 2); const petal = smooth([[r0, 0], [lerp(r0, r1, 0.4), -w], [lerp(r0, r1, 0.78), -w * 0.72], [r1, 0], [lerp(r0, r1, 0.78), w * 0.72], [lerp(r0, r1, 0.4), w]]);
      g.fillStyle = grad(g, [[0, 'rgba(255,255,255,.05)'], [1, `rgba(255,255,255,${a})`]], r0, 0, r1, 0); g.fill(petal); stroke(g, petal, `rgba(255,255,255,${a + 0.3})`, 1.3);
      for (const s of [-0.35, 0, 0.35]) stroke(g, poly([[r0 + 5, s * w], [r1 - 9, s * w * 0.5]], false), `rgba(255,255,255,${a * 0.5})`, 0.8); g.restore(); }
    glow(g, 0, 0, 20, 'rgba(255,255,255,.9)');
  },
  // 바람으로 이루어진 한쪽 날개. 어깨는 오른쪽 아래이고 깃은 왼쪽 위로 뻗는다
  bowWing(g) {
    const r = rng(97);
    for (let i = 0; i < 13; i++) { const t = i / 12, a = PI + 0.12 + t * 1.02, l = lerp(118, 186, sin(t * 2.5)) * (0.94 + r() * 0.08), w = 6 + t * 5, dx = cos(a), dy = sin(a), nx = -dy, ny = dx, ox = 98, oy = 36, bend = 13 * (1 - t), at = (k, s) => [ox + dx * l * k + nx * s + 0, Math.max(-61, oy + dy * l * k * 0.66 + ny * s + sin(k * PI) * bend)];
      const f = smooth([at(0.06, 0), at(0.4, -w * 0.7), at(0.8, -w), at(1, 0), at(0.8, w * 0.6), at(0.4, w * 0.5)]); g.fillStyle = grad(g, [[0, 'rgba(255,255,255,.4)'], [0.55, 'rgba(255,255,255,.22)'], [1, 'rgba(255,255,255,.05)']], ox, oy, ox + dx * l, oy + dy * l * 0.66); g.fill(f); stroke(g, poly([at(0.05, 0), at(0.35, 0), at(0.7, 0), at(0.97, 0)], false), 'rgba(255,255,255,.6)', 1.1); }
    glow(g, 92, 33, 18, 'rgba(255,255,255,.6)');
  },
  // 무형검: 안에서 밝고 가장자리로 갈수록 짙어지다, 테두리에서 다시 빛나는 기운의 공
  swordOrb(g) {
    glow(g, 0, 0, 63, 'rgba(70,160,255,.6)');
    g.fillStyle = grad(g, [[0, 'rgba(240,252,255,.96)'], [0.26, 'rgba(150,218,255,.86)'], [0.62, 'rgba(56,128,232,.74)'], [0.9, 'rgba(22,58,160,.8)'], [1, 'rgba(90,180,255,.7)']], -5, -7, 0, 0, 46); g.fill(ellipse(0, 0, 46, 46));
    g.save(); g.clip(ellipse(0, 0, 46, 46)); const r = rng(23); g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 26; i++) { const a = r() * 6.28, d = 12 + r() * 32, sweep = 0.7 + r() * 1.3, p = []; for (let k = 0; k <= 14; k++) { const t = k / 14, q = a + t * sweep, e = d * (1 - t * 0.28); p.push([cos(q) * e, sin(q) * e]); } stroke(g, poly(p, false), `rgba(${130 + r() * 90 | 0},${205 + r() * 50 | 0},255,${0.12 + r() * 0.22})`, 0.8 + r() * 2.6); }
    g.fillStyle = grad(g, [[0, 'rgba(130,220,255,0)'], [0.76, 'rgba(130,220,255,0)'], [1, 'rgba(180,238,255,.8)']], -5, -7, 0, 0, 50); g.fillRect(-46, -46, 92, 92); g.restore();
    glow(g, -4, -6, 20, 'rgba(255,255,255,.75)');
  },
  orbSwirl(g) { orbArms(g, 2, 45, 27, 0.95); },
  orbTrine(g) { orbArms(g, 3, 46, 17, 1); },
  // 온전한 원에 칼날 같은 꼬리 셋을 얹어, 어느 순간에 보아도 둥글다
  orbEdge(g) {
    g.shadowColor = 'rgba(255,255,255,.9)'; g.shadowBlur = 9; stroke(g, ellipse(0, 0, 58, 58), 'rgba(255,255,255,.6)', 2); g.shadowBlur = 0;
    for (let k = 0; k < 3; k++) { g.save(); g.rotate((k * PI * 2) / 3); const a = [], b = []; for (let i = 0; i <= 40; i++) { const t = i / 40, q = t * 1.9, w = Math.pow(t, 1.6) * 10 * (t > 0.9 ? (1 - t) * 10 : 1); a.push([cos(q) * (58 + w * 0.75), sin(q) * (58 + w * 0.75)]); b.unshift([cos(q) * (58 - w * 0.55), sin(q) * (58 - w * 0.55)]); } g.fillStyle = 'rgba(255,255,255,.88)'; g.fill(poly([...a, ...b])); g.restore(); }
  },
  orbWave(g) { g.shadowColor = '#fff'; g.shadowBlur = 16; stroke(g, ellipse(0, 0, 60, 60), 'rgba(255,255,255,.95)', 4); stroke(g, ellipse(0, 0, 60, 60), 'rgba(255,255,255,.7)', 2); g.shadowBlur = 0; stroke(g, ellipse(0, 0, 51, 51), 'rgba(255,255,255,.32)', 1.4); },
  // 두 줄의 고리 사이에 놓인 팔괘. 대성한 무형검과 그 주인의 발밑에 쓴다
  orbRunes(g) {
    g.shadowColor = '#fff'; g.shadowBlur = 7; stroke(g, ellipse(0, 0, 90, 90), 'rgba(255,255,255,.9)', 2.2); stroke(g, ellipse(0, 0, 63, 63), 'rgba(255,255,255,.6)', 1.4);
    [7, 3, 5, 1, 0, 4, 2, 6].forEach((bits, k) => { g.save(); g.rotate((k * PI) / 4); g.fillStyle = 'rgba(255,255,255,.95)'; for (let i = 0; i < 3; i++) { const y = -83 + i * 6.4; if ((bits >> i) & 1) g.fillRect(-13, y, 26, 3.4); else { g.fillRect(-13, y, 10.5, 3.4); g.fillRect(2.5, y, 10.5, 3.4); } } g.restore(); }); g.shadowBlur = 0;
  },
  smoke(g) { const r = rng(6); for (let i = 0; i < 26; i++) { const a = r() * 6.28, d = r() * 17, s = 8 + r() * 9; glow(g, cos(a) * d, sin(a) * d, s, `rgba(${220 + r() * 35 | 0},${225 + r() * 30 | 0},255,.32)`); } },
  shockRing(g) { ringBand(g, 78, 37, 'rgba(255,206,110,.9)', 5, 9); ringBand(g, 70, 32, 'rgba(255,250,225,.9)', 1.6, 4); },
  pillar(g) { g.fillStyle = grad(g, [[0, 'rgba(255,226,140,0)'], [0.75, 'rgba(255,214,110,.55)'], [1, 'rgba(255,240,190,.9)']], 0, -130, 0, 118); g.fill(poly([[-22, -130], [22, -130], [42, 112], [0, 124], [-42, 112]])); g.globalCompositeOperation = 'destination-in'; g.fillStyle = grad(g, [[0, 'rgba(0,0,0,0)'], [0.3, 'rgba(0,0,0,1)'], [0.7, 'rgba(0,0,0,1)'], [1, 'rgba(0,0,0,0)']], -46, 0, 46, 0); g.fillRect(-60, -130, 120, 260); g.globalCompositeOperation = 'source-over'; const r = rng(3); for (let i = 0; i < 26; i++) glow(g, (r() - 0.5) * 70, (r() - 0.5) * 230, 2 + r() * 5, 'rgba(255,250,215,.95)'); },
  crack(g) { const r = rng(8); g.scale(1, 0.5); glow(g, 0, 0, 74, 'rgba(20,12,10,.6)'); for (let i = 0; i < 10; i++) { let a = i * 0.628 + r() * 0.3, x = 0, y = 0; const p = [[0, 0]]; for (let k = 0; k < 5; k++) { a += (r() - 0.5) * 0.8; x += cos(a) * 14; y += sin(a) * 14; p.push([x, y]); } stroke(g, poly(p, false), 'rgba(12,8,8,.85)', 5); stroke(g, poly(p, false), 'rgba(255,150,60,.75)', 1.6); } },
  leaf(g) { vol(g, smooth([[-7, 0], [0, -4], [7, 0], [0, 4]]), '#c8642c', 2); stroke(g, poly([[-7, 0], [6, 0]], false), 'rgba(90,30,10,.7)', 0.6); },
  glint(g) { g.fillStyle = grad(g, [[0, 'rgba(220,250,255,0)'], [0.5, 'rgba(235,252,255,.95)'], [1, 'rgba(220,250,255,0)']], -24, 0, 24, 0); g.fill(ellipse(0, 0, 24, 1.8)); g.fill(ellipse(0, 0, 3, 5)); },
  vignette(g, w, h) { g.scale(w / 2, h / 2); g.fillStyle = grad(g, [[0, 'rgba(6,10,20,0)'], [0.62, 'rgba(6,10,20,0)'], [1, 'rgba(6,10,20,.62)']], 0, 0, 0, 0, 1.42); g.fillRect(-1, -1, 2, 2); },
};
export const build = async () => render(EFFECTS, DRAW);
