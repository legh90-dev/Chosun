import { glow, stroke, poly } from './paint.js';
import { add, cross, hex, lerp, max, mid, sin, ss, unit } from './heroKit.js';

/**
 * 태조의 궁. 공식 원화(art/characters/references/taejo-bow.webp)에서 떼어 낸 활대를 활의 자세에 맞춰 입힌다.
 * 모양과 색을 새로 그리지 않으므로 용 문양, 왕실 장식, 푸른 보석이 원화 그대로다. 시위와 금빛 기운만 칸마다 움직이게 따로 그린다.
 */
const ART = { h: 1390, grip: 692, string: 253, top: 92, bottom: 1300 };
const art = typeof Image === 'undefined' ? null : await (async () => {
  const i = new Image(); i.src = '/art/weapons/taejoBow.png'; await i.decode();
  const c = Object.assign(document.createElement('canvas'), { width: i.width / 2, height: i.height / 2 }), g = c.getContext('2d', { willReadFrequently: true });
  g.imageSmoothingQuality = 'high'; g.filter = 'brightness(1.22) contrast(1.06) saturate(1.45)'; g.drawImage(i, 0, 0, c.width, c.height);
  // 줄마다 활대의 가운데. 굵기는 이 선에서 옆으로만 넓힌다
  const { data } = g.getImageData(0, 0, c.width, c.height), raw = [];
  for (let y = 0; y < c.height; y++) { let a = 0, b = 0; for (let x = 0; x < c.width; x++) if (data[(y * c.width + x) * 4 + 3] > 128) { a ||= x + 1; b = x + 1; } raw.push(a ? a + b : raw.at(-1) ?? null); }
  const first = raw.find((v) => v !== null), line = raw.map((v) => v ?? first);
  const center = (y) => { let s = 0; for (let k = -12; k <= 12; k++) s += line[Math.min(line.length - 1, max(0, Math.round(y / 2) + k))]; return s / 25; };
  return { c, w: i.width, h: i.height, center };
})();

/** K.half: 줌통에서 활고자까지, K.wide: 작은 화면에서도 문양이 보이도록 굵기만 넓힌 배율, K.depth: 활이 휜 깊이의 배율 */
export function taejo(body, p, G, RH, K, n, phase) {
  const f = unit(p.bowFwd), u = unit(add(p.bowUp, f.map((v) => -v * (p.bowUp[0] * f[0] + p.bowUp[1] * f[1] + p.bowUp[2] * f[2]))));
  const per = (K.half * 2) / ART.h, flex = p.pull ? 9 : 0, tall = p.pull ? 0.94 : 1, base = art.center(ART.grip);
  const eye = [[1, 0, 0], [0, 1, 0], [0, 0, 1]].map((v) => body.dirv(v)[2]);
  // 굵기는 늘 보는 쪽에 수직으로 펴서, 활이 화면 안쪽을 향해도 가는 줄로 사라지지 않는다
  let e = unit(cross(u, eye)); if (e[0] * f[0] + e[1] * f[1] + e[2] * f[2] < 0) e = e.map((v) => -v);
  const s = (y) => (ART.grip - y) / (ART.h / 2);
  const spine = (y, fwd = (base - art.center(y)) * per * K.depth) => { const a = Math.abs(s(y)), o = 1.2 + fwd - flex * a * a + (p.vib ?? 0) * sin(a * 6); return G.map((v, i) => v + u[i] * s(y) * K.half * tall + f[i] * o); };
  const at = (x, y) => add(spine(y), e.map((v) => v * (art.center(y) - x) * per * K.wide));

  // 손에 잡히는 줌통은 손가락에 가려져야 하므로 둥근 기둥을 받친다
  body.tube(spine(585), spine(800), 1.5, 1.5, [...hex('#24407e'), 0.6], { group: 'bow', k: 0.05 });
  const H = 20;
  for (let y = 0; y < ART.h; y += H) {
    const y1 = Math.min(ART.h, y + H), m = (y + y1) / 2, c = art.center(m);
    body.mark([spine(m), at(c - 24, y), at(c + 24, y), at(c + 24, y1), at(c - 24, y1)], (g) => {
      // 조각마다 가운데 선의 기울기까지 맞춘다
      const [o, px, py] = [at(0, y), at(1, y), at(0, y1)].map((q) => body.V(q)), k = y1 - y;
      const d = [(py[0] - o[0]) / k, (py[1] - o[1]) / k];
      g.transform(px[0] - o[0], px[1] - o[1], d[0], d[1], o[0] - d[0] * y, o[1] - d[1] * y);
      const b = max(0, y - 3), h = Math.min(art.h, y1 + 3) - b;
      g.imageSmoothingQuality = 'high'; g.drawImage(art.c, 0, b / 2, art.w / 2, h / 2, 0, b, art.w, h);
    }, { slack: K.slack });
  }

  const shine = (pts, draw, slack = 3) => body.mark(pts, draw, { slack, top: true });
  // 줌통 가운데의 푸른 보석과 활고자 용머리의 빛
  shine([spine(692)], (g, [q]) => { glow(g, q[0], q[1], 4, 'rgba(50,110,255,.75)'); glow(g, q[0], q[1], 1.2, 'rgba(200,225,255,.85)'); });
  for (const y of [30, 1360]) shine([spine(y)], (g, [q]) => glow(g, q[0], q[1], 4.5, `rgba(${K.glow},.35)`));

  // 금색 시위. 도막으로 나누어 몸에 가린 곳만 빠진다
  const tie = (y) => spine(y, (base - ART.string) * per * K.depth), tips = [tie(ART.top), tie(ART.bottom)], hand = add(RH, [0.6, -0.8, 0]);
  const line = (a, b) => {
    for (let i = 0; i < 10; i++) {
      const t = i / 10, pulse = ss(0.5, 1, sin(t * 7 + n * 1.2 + phase));
      body.mark([mid(a, b, t), mid(a, b, (i + 1) / 10)], (g, q) => { stroke(g, poly(q, false), `rgba(${K.glow},${0.22 + pulse * 0.3})`, 2.6); stroke(g, poly(q, false), '#ffdf8c', 0.95); if (pulse > 0.3) stroke(g, poly(q, false), 'rgba(255,252,226,.95)', 0.6); }, { slack: p.pull ? 1.6 : 9 });
    }
  };
  if (p.pull) { line(tips[0], hand); line(tips[1], hand); } else line(...tips);

  // 활대와 시위를 감고 도는 금빛 기운
  const turn = (t) => t * 13 + phase + n * 1.05, wisp = (t) => { const y = lerp(150, 1240, t); return add(spine(y), e.map((v) => v * sin(turn(t)) * 3.4)); };
  for (let i = 0; i < 40; i++) {
    const t = i / 40, beat = max(0, sin(t * 10 + n * 1.3 + phase) - 0.15);
    if (Math.cos(turn(t)) < -0.2 || beat <= 0) continue;
    shine([wisp(t), wisp((i + 1) / 40)], (g, [a, b]) => { stroke(g, poly([a, b], false), `rgba(${K.glow},${0.4 * beat})`, 1.6); stroke(g, poly([a, b], false), `rgba(255,244,196,${0.75 * beat})`, 0.5); });
  }

  // 메긴 화살도 금빛이다
  if (p.arrow) {
    const tip = add(G, f.map((v, i) => v * 13 + u[i] * 1.6)), d = unit(add(tip, hand.map((v) => -v)));
    body.lights.push((g) => { const [a, b] = [body.V(hand), body.V(add(tip, d.map((v) => v * 6)))]; g.lineCap = 'round'; stroke(g, poly([a, b], false), 'rgba(80,150,255,.14)', 5); stroke(g, poly([a, b], false), 'rgba(255,196,80,.5)', 2.2); stroke(g, poly([a, b], false), 'rgba(255,246,206,.75)', 0.7); });
    body.tube(hand, tip, 0.7, 0.65, [...hex('#ffd873'), 0.9], { group: 'arrow', k: 0.2 }).tube(tip, add(tip, d.map((v) => v * 6)), 1.6, 0.1, [...hex('#fff2c0'), 0.95], { group: 'point', k: 0.2, wide: 0.6 });
    body.tube(add(hand, d.map((v) => v * 1.5)), add(hand, d.map((v) => v * 8)), 1.6, 1.2, [...hex('#8fb8ff'), 0.6], { group: 'vane', k: 0.2, wide: 0.45 });
    const q = body.V(tip); body.lights.push((g) => glow(g, q[0], q[1], 9, `rgba(${K.glow},.5)`));
  }
  if (p.power) { const q = body.V(add(G, f.map((v) => v * 12))); body.lights.push((g) => { glow(g, q[0], q[1], 19 * p.power, `rgba(${K.power},.5)`); glow(g, q[0], q[1], 6.5, 'rgba(255,248,215,.92)'); }); }
}
