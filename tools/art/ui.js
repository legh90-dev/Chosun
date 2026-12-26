import { orbArms } from './effects.js';
import { UI_IMAGES } from '/src/assets/manifest/ui.ts';
import { archer } from './archer.js';
import { grad, render } from './kit.js';
import { swordsman } from './swordsman.js';
import { Rig, capsule, ellipse, glow, poly, smooth, stroke, vol, sin, cos, PI, max } from './paint.js';

const GOLD = [[0, '#fbe7ad'], [0.35, '#c99a4b'], [0.6, '#7d5526'], [1, '#e2ba6c']];
const cut = (w, h, k) => poly([[-w / 2 + k, -h / 2], [w / 2 - k, -h / 2], [w / 2, -h / 2 + k], [w / 2, h / 2 - k], [w / 2 - k, h / 2], [-w / 2 + k, h / 2], [-w / 2, h / 2 - k], [-w / 2, -h / 2 + k]]);
/** 모서리를 깎고 금테를 두른 옻칠 판 */
function lacquer(g, w, h, k, alpha = 0.86) {
  g.fillStyle = grad(g, [[0, `rgba(38,34,44,${alpha})`], [0.5, `rgba(20,19,27,${alpha})`], [1, `rgba(12,12,18,${alpha})`]], 0, -h / 2, 0, h / 2);
  g.fill(cut(w - 5, h - 5, k)); g.strokeStyle = grad(g, GOLD, -w / 2, -h / 2, w / 2, h / 2); g.lineWidth = 2; g.stroke(cut(w - 5, h - 5, k)); stroke(g, cut(w - 12, h - 12, k * 0.8), 'rgba(226,186,108,.28)', 0.9);
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) { const x = sx * (w / 2 - k * 0.9 - 4), y = sy * (h / 2 - k * 0.9 - 4), s = k * 0.42; stroke(g, poly([[x, y - sy * s * 1.6], [x, y], [x - sx * s * 1.6, y]], false), '#dcb064', 1.4); }
}
function disc(g, r, a, b, o = {}) {
  g.shadowColor = 'rgba(0,0,0,.6)'; g.shadowBlur = 14; g.shadowOffsetY = 5; g.fillStyle = '#120f14'; g.fill(ellipse(0, 0, r - 5, r - 5)); g.shadowColor = 'transparent'; g.shadowBlur = 0; g.shadowOffsetY = 0;
  g.fillStyle = grad(g, GOLD, -r, -r, r, r); g.fill(ellipse(0, 0, r - 4, r - 4)); g.fillStyle = '#17131a'; g.fill(ellipse(0, 0, r - 8, r - 8));
  const path = ellipse(0, 0, r - 10, r - 10); g.fillStyle = grad(g, [[0, a], [1, b]], -r * 0.25, -r * 0.35, 0, 0, r * 1.05); g.fill(path);
  g.save(); g.clip(path); g.fillStyle = 'rgba(255,255,255,.13)'; g.fill(ellipse(0, -r * 0.62, r * 0.95, r * 0.62)); g.restore();
  if (o.studs !== false) for (let i = 0; i < 4; i++) { const t = i * PI / 2 + PI / 4; vol(g, ellipse(cos(t) * (r - 6), sin(t) * (r - 6), 3, 3), '#e2ba6c', 2); }
}
const bowIcon = (g, k, c = '#f6e7c1') => { g.save(); g.scale(k, k); g.rotate(-PI / 4); const b = smooth([[-6, -27], [-2, -21], [9, -11], [6, 0], [9, 11], [-2, 21], [-6, 27]], false); stroke(g, poly([[-5, -25], [-14, 0], [-5, 25]], false), '#efe8d6', 1.3); stroke(g, b, '#1a0c08', 7); stroke(g, b, c, 4.4); stroke(g, poly([[-14, 0], [24, 0]], false), '#1a0c08', 5); stroke(g, poly([[-14, 0], [24, 0]], false), '#fff7e0', 2.6); g.fillStyle = '#fff7e0'; g.fill(poly([[33, 0], [21, -6], [24, 0], [21, 6]])); g.restore(); };
const S0 = { studs: false };
const arrowIcon = (g, a, x, y, k, c) => { g.save(); g.translate(x, y); g.rotate(a); g.scale(k, k); const shaft = poly([[-22, 0], [15, 0]], false); stroke(g, shaft, '#2a120a', 6.5); stroke(g, shaft, c, 3.2); g.fillStyle = '#2a120a'; g.fill(poly([[27, 0], [9, -9.5], [13, 0], [9, 9.5]])); g.fillStyle = c; g.fill(poly([[24, 0], [11.5, -6.5], [14.5, 0], [11.5, 6.5]])); for (const s of [-1, 1]) stroke(g, poly([[-21, 0], [-27, s * 6]], false), c, 2.6); g.restore(); };
/** 끈으로 묶은 옛 책 */
const book = (g, k, page, cover) => { g.save(); g.scale(k, k); g.rotate(-0.12); vol(g, poly([[-14, -18], [16, -18], [16, 19], [-14, 19]]), page, 2); vol(g, poly([[-16, -20], [13, -20], [13, 17], [-16, 17]]), cover, 4); g.fillStyle = '#f3e6c2'; g.fillRect(1, -15, 8, 22); for (const y of [-11, -6, -1, 4]) stroke(g, poly([[3, y], [7, y]], false), '#4a2c18', 1.6); for (const y of [-14, -5, 4, 12]) stroke(g, poly([[-16, y], [-11, y]], false), '#f0dfb8', 1.6); stroke(g, poly([[-11, -20], [-11, 17]], false), '#f0dfb8', 1.4); g.restore(); };
/** 마개를 끈으로 묶은 호리병 */
const flask = (g, c) => { vol(g, smooth([[-4, -12], [4, -12], [6, -4], [16, 6], [12, 20], [-12, 20], [-16, 6], [-6, -4]]), c, 6); g.fillStyle = 'rgba(255,255,255,.55)'; g.fill(ellipse(-7, 6, 2.6, 5.4, 0.3)); vol(g, poly([[-5, -19], [5, -19], [4, -12], [-4, -12]]), '#a9743c', 2); stroke(g, poly([[-6, -11], [6, -11]], false), '#e2ba6c', 3); };
const curl = (g, r, c, w) => { for (let i = 0; i < 2; i++) { g.save(); g.rotate(i * PI); g.beginPath(); g.arc(0, 0, r, -0.35, 2.2); g.strokeStyle = c; g.lineWidth = w; g.lineCap = 'round'; g.stroke(); const a = 2.2, x = cos(a) * r, y = sin(a) * r; g.fillStyle = c; g.fill(poly([[x - w * 2.6, y - w * 0.6], [x + w * 0.9, y + w * 1.8], [x + w * 0.7, y - w * 1.9]])); g.restore(); } };

/** 비스듬히 세운 환도 */
const swordIcon = (g, k, edge = '#eef3fa', core = '#9aa6b8', guard = '#e2ba6c', wrap = '#5a2c1c') => {
  g.save(); g.scale(k, k); g.rotate(-PI / 4);
  stroke(g, poly([[-27, 0], [-12, 0]], false), '#1a0c08', 8); stroke(g, poly([[-27, 0], [-12, 0]], false), wrap, 5.4);
  for (const x of [-24, -20, -16]) stroke(g, poly([[x - 1, -2.6], [x + 1, 2.6]], false), guard, 1.3);
  vol(g, smooth([[-10, -4.4], [8, -5], [22, -4.6], [32, -7], [27, 2], [10, 3.4], [-10, 3.4]]), core, 2, { line: '#1a0c08', lw: 1.8 });
  stroke(g, smooth([[-9, -3], [8, -3.6], [22, -3.4], [30, -5.6]], false), edge, 2);
  stroke(g, poly([[-10.5, -9], [-10.5, 8]], false), '#1a0c08', 6.4); stroke(g, poly([[-10.5, -8.4], [-10.5, 7.4]], false), guard, 4);
  vol(g, ellipse(-28, 0, 3.6, 3.6), guard, 1.6); g.restore();
};
/** 칼이 지나간 자국. a0에서 a1까지 갈수록 굵어진다 */
const arcCut = (g, x, y, r, a0, a1, w, c) => {
  const outer = [], inner = [];
  for (let i = 0; i <= 18; i++) { const t = i / 18, a = a0 + (a1 - a0) * t, k = sin(PI * t) * w; outer.push([x + cos(a) * r, y + sin(a) * r]); inner.unshift([x + cos(a) * (r - k), y + sin(a) * (r - k)]); }
  g.fillStyle = c; g.fill(poly([...outer, ...inner]));
};
/** 네모 칸에 그린 전신 모습 */
const figure = (g, actor, dir, glowColor) => {
  glow(g, 0, 10, 96, glowColor);
  g.fillStyle = 'rgba(0,0,0,.45)'; g.fill(ellipse(0, 98, 46, 15));
  const rig = new Rig(dir); actor.pose(rig, { name: 'idle', i: 0, t: 0, phase: 0 });
  g.translate(-4, 98); g.scale(1.72, 1.72);
  rig.parts.sort((a, b) => a.depth - b.depth);
  for (const p of rig.parts) { g.save(); p.draw(g); g.restore(); }
  for (const l of rig.lights) l(g);
};
const portrait = (g, actor, dir, top, bottom, x, y) => {
  disc(g, 52, top, bottom); g.save(); g.clip(ellipse(0, 0, 41, 41)); glow(g, -10, -14, 44, 'rgba(255,220,150,.4)');
  const rig = new Rig(dir); actor.pose(rig, { name: 'idle', i: 0, t: 0, phase: 0 }); g.translate(x, y); g.scale(2.15, 2.15); rig.paint(g, 'body'); g.restore();
};

const DRAW = {
  uiFigureArcher(g) { figure(g, archer, 1, 'rgba(110,160,240,.5)'); },
  uiFigureSword(g) { figure(g, swordsman, 1, 'rgba(240,110,90,.5)'); },
  uiPortraitSword(g) { portrait(g, swordsman, 1, '#a86a58', '#38161a', -9, 206); },
  uiAttackSword(g) { disc(g, 76, '#d2493c', '#4a0f14'); stroke(g, ellipse(0, 0, 58, 58), 'rgba(255,214,150,.35)', 1.4); arcCut(g, -4, 6, 46, -2.5, 0.5, 13, 'rgba(255,236,200,.4)'); swordIcon(g, 1.45); },
  uiLunge(g) { disc(g, 54, '#e08a3a', '#5a1c10'); for (const [y, l] of [[-14, 20], [0, 30], [14, 20]]) { g.save(); g.rotate(-PI / 4); g.fillStyle = grad(g, [[0, 'rgba(255,240,210,0)'], [1, 'rgba(255,240,210,.75)']], -l - 6, 0, -2, 0); g.fill(poly([[-l - 6, y], [-2, y - 2.6], [-2, y + 2.6]])); g.restore(); } swordIcon(g, 0.96); },
  skFlash(g) { disc(g, 42, '#c9473a', '#3c0c12', S0); arcCut(g, -10, 14, 36, -1.9, 0.25, 9, '#fff2d6'); glow(g, 8, -8, 18, 'rgba(255,240,200,.9)'); swordIcon(g, 0.6); for (let i = 0; i < 4; i++) { const a = i * PI / 2; g.fillStyle = '#fffbe8'; g.fill(poly([[14 + cos(a) * 15, -14 + sin(a) * 15], [14 + cos(a + 0.8) * 2.6, -14 + sin(a + 0.8) * 2.6], [14 + cos(a - 0.8) * 2.6, -14 + sin(a - 0.8) * 2.6]])); } },
  skChainBlade(g) { disc(g, 42, '#d07a34', '#43200c', S0); for (const [x, y, r, a, c] of [[-12, 10, 24, -2.2, 'rgba(255,220,160,.65)'], [2, 2, 26, -1.7, '#ffe9bd'], [10, 16, 30, -2.3, '#fffaf0']]) arcCut(g, x, y, r, a, a + 2.1, 6.5, c); stroke(g, poly([[-20, -14], [18, 20]], false), 'rgba(255,250,235,.9)', 2.4); },
  skCrescent(g) { disc(g, 42, '#3f5a96', '#0d1534', S0); glow(g, 2, 0, 30, 'rgba(170,210,255,.6)'); arcCut(g, -6, 4, 32, -2.2, 1.2, 17, '#e8f4ff'); arcCut(g, -8, 6, 22, -1.9, 0.9, 6, 'rgba(150,195,255,.8)'); },
  skMuhyeong(g) {
    disc(g, 42, '#2f6fb0', '#0a1838', S0); for (const [d, r, a] of [[-19, 7, .35], [-12, 10, .5]]) stroke(g, ellipse(d, -d, r, r), `rgba(170,225,255,${a})`, 2);
    glow(g, 5, -5, 32, 'rgba(120,205,255,.8)'); g.save(); g.translate(6, -6); vol(g, ellipse(0, 0, 18, 18), '#4f9be8', 7, { shade: 'rgba(8,24,90,.75)', light: 'rgba(240,252,255,.95)', line: 'rgba(0,0,0,0)' }); g.save(); g.scale(0.4, 0.4); orbArms(g, 3, 42, 14, 1); g.restore();
    stroke(g, ellipse(0, 0, 21.5, 21.5), '#dcf6ff', 2.4); g.restore();
  },
  skIronWall(g) { disc(g, 42, '#6d7688', '#1c2130', S0); vol(g, smooth([[0, -25], [19, -17], [17, 7], [0, 25], [-17, 7], [-19, -17]]), '#4d5870', 5); for (const y of [-12, -3, 6, 14]) { const w = y > 8 ? 9 : 14; stroke(g, poly([[-w, y], [w, y]], false), 'rgba(12,16,28,.8)', 2.4); stroke(g, poly([[-w, y + 1.8], [w, y + 1.8]], false), '#94a3c0', 1); } for (const y of [-16, -7, 2, 10]) for (const x of [-7, 0, 7]) vol(g, ellipse(x, y, 1.7, 1.7), '#ecc677', 1); stroke(g, smooth([[0, -25], [19, -17], [17, 7], [0, 25], [-17, 7], [-19, -17]]), '#e2ba6c', 2); },
  skSwordAura(g) { disc(g, 42, '#7a4bb0', '#1d0f38', S0); for (const r of [24, 17, 10]) glow(g, 4, -4, r, 'rgba(210,150,255,.55)'); for (const s of [-1, 1]) { g.save(); g.rotate(-PI / 4); stroke(g, smooth([[-22, s * 6], [-6, s * 14], [10, s * 11], [30, s * 1]], false), 'rgba(232,200,255,.85)', 2.2); g.restore(); } swordIcon(g, 0.76, '#ffffff', '#c9a4f0'); },
  itSword(g) { swordIcon(g, 0.78); },
  itFlameSword(g) { glow(g, 0, 0, 27, 'rgba(255,120,30,.75)'); swordIcon(g, 0.8, '#ffe3a0', '#e0552a', '#3a1512', '#6a2012'); for (const [x, y, k] of [[4, -16, 1], [16, -20, 0.8], [-3, -4, 0.8]]) { g.fillStyle = 'rgba(255,206,80,.9)'; g.fill(smooth([[x, y - 8 * k], [x + 4 * k, y], [x, y + 4 * k], [x - 4 * k, y]])); } },
  itTigerSword(g) { glow(g, 0, 0, 27, 'rgba(150,210,255,.65)'); swordIcon(g, 0.8, '#ffffff', '#dbe6f0', '#2a2c38', '#e9e6da'); },
  itUniqueSword(g) { glow(g, 0, 0, 28, 'rgba(60,230,210,.8)'); swordIcon(g, 0.82, '#f0fffc', '#6fded0', '#e2ba6c', '#1f4a48'); },
  itScabbard(g) { g.rotate(-PI / 4); vol(g, smooth([[-25, -5], [18, -6], [26, -3], [26, 4], [18, 6], [-25, 5]]), '#3a2320', 4, { line: '#120a08', lw: 1.6 }); for (const [x, w] of [[-23, 6.4], [-6, 6.4], [2, 6.4], [22, 6]]) stroke(g, poly([[x, -w], [x, w]], false), '#e2ba6c', 3); stroke(g, smooth([[-2, 6], [-8, 15], [-1, 21], [4, 15], [0, 8]], false), '#c3483a', 2.6); },
  itHpPotion2(g) { glow(g, 0, 4, 26, 'rgba(255,130,90,.65)'); flask(g, '#e8602c'); stroke(g, smooth([[-8, 12], [-2, 4], [2, 12], [8, 5]], false), '#ffe6b0', 2.4); },
  itMpPotion2(g) { glow(g, 0, 4, 26, 'rgba(130,170,255,.65)'); flask(g, '#7a5ae0'); for (let i = 0; i < 5; i++) { const a = i * PI * 0.4; g.fillStyle = '#f4e6ff'; g.fill(ellipse(cos(a) * 4.6, 7 + sin(a) * 4.6, 2.6, 2.6)); } },
  uiStatus(g, w, h) { lacquer(g, w, h, 13); g.fillStyle = 'rgba(0,0,0,.3)'; g.fillRect(-w / 2 + 104, -h / 2 + 11, w - 118, h - 22); },
  uiPortrait(g) {
    disc(g, 52, '#5c7aa8', '#1a2438'); g.save(); g.clip(ellipse(0, 0, 41, 41));
    glow(g, -10, -14, 44, 'rgba(255,220,150,.4)');
    const rig = new Rig(1); archer.pose(rig, { name: 'idle', i: 0, t: 0, phase: 0 }); g.translate(-7, 214); g.scale(2.15, 2.15);
    for (const l of ['body', 'gear']) if (l === 'body') rig.paint(g, l); g.restore();
  },
  uiTalk(g) { disc(g, 76, '#4a8a96', '#12323c'); stroke(g, ellipse(0, 0, 58, 58), 'rgba(255,214,150,.35)', 1.4); vol(g, smooth([[-34, -6], [-26, -26], [0, -32], [26, -26], [34, -6], [24, 12], [2, 17], [-8, 18], [-24, 32], [-22, 13]]), '#f6ead0', 5, { line: '#1a0c08', lw: 2 }); for (const x of [-15, 0, 15]) vol(g, ellipse(x, -7, 4.4, 4.4), '#7a3a2a', 2); },
  uiAttack(g) { disc(g, 76, '#d2493c', '#4a0f14'); stroke(g, ellipse(0, 0, 58, 58), 'rgba(255,214,150,.35)', 1.4); bowIcon(g, 1.32); },
  uiSkill(g) { disc(g, 54, '#f0a832', '#6a2c0a'); g.save(); g.rotate(-PI / 4); g.fillStyle = grad(g, [[0, 'rgba(255,250,220,0)'], [1, '#fffbe6']], -34, 0, 26, 0); for (const s of [-1, 0, 1]) g.fill(poly([[-34, s * 11], [16, s * 11 - 4 + s * -4], [36 - Math.abs(s) * 12, s * 5], [16, s * 11 + 4 - s * 4]])); stroke(g, ellipse(6, 0, 5, 19), 'rgba(255,255,255,.75)', 2); stroke(g, ellipse(-8, 0, 4, 14), 'rgba(255,255,255,.45)', 1.6); g.restore(); },
  uiAutoOn(g) { disc(g, 46, '#4fae7d', '#0f3b30'); curl(g, 26, '#dcffe9', 3.4); glow(g, 0, 0, 42, 'rgba(150,255,200,.35)'); },
  uiAutoOff(g) { disc(g, 46, '#5a5660', '#1b1a20'); curl(g, 26, '#8f8b94', 3); },
  uiStick(g) { g.fillStyle = grad(g, [[0, 'rgba(16,18,28,.2)'], [1, 'rgba(16,18,28,.62)']], 0, 0, 0, 0, 86); g.fill(ellipse(0, 0, 84, 84)); g.strokeStyle = grad(g, GOLD, -80, -80, 80, 80); g.lineWidth = 2.4; g.stroke(ellipse(0, 0, 84, 84)); stroke(g, ellipse(0, 0, 58, 58), 'rgba(236,204,140,.25)', 1); for (let i = 0; i < 8; i++) { g.save(); g.rotate(i * PI / 4); g.fillStyle = i % 2 ? 'rgba(236,204,140,.4)' : 'rgba(250,224,170,.85)'; g.fill(poly([[77, 0], [68, -6], [68, 6]])); g.restore(); } },
  uiKnob(g) { disc(g, 40, '#e9cf98', '#5f4220', { studs: false }); stroke(g, ellipse(0, 0, 17, 17), 'rgba(60,34,14,.5)', 1.6); g.fillStyle = 'rgba(60,34,14,.55)'; for (let i = 0; i < 4; i++) { g.save(); g.rotate(i * PI / 2); g.fill(smooth([[0, 0], [6, 5], [13, 0], [6, -5]])); g.restore(); } },
  uiBar(g, w, h) { lacquer(g, w, h, 14); },
  uiMenuCharacter(g) { disc(g, 34, '#4a6796', '#16203a', { studs: false }); vol(g, ellipse(0, -4, 6.6, 7.6), '#f0dfb8', 3); vol(g, smooth([[-14, 17], [-10, 6], [0, 4], [10, 6], [14, 17]]), '#f0dfb8', 3); vol(g, ellipse(0, -9, 14, 4), '#f0dfb8', 2); vol(g, capsule([0, -10], [0, -15], 7, 5.4), '#f0dfb8', 2); },
  uiMenuSettings(g) { disc(g, 34, '#6d6a78', '#201f2a', { studs: false }); const p = []; for (let i = 0; i < 16; i++) { const r = i % 4 < 2 ? 16 : 11.5, a = (i + 0.5) * PI / 8; p.push([cos(a) * r, sin(a) * r]); } vol(g, poly(p), '#f0dfb8', 3); g.fillStyle = '#2a2833'; g.fill(ellipse(0, 0, 5.4, 5.4)); },
  uiMenuFullscreen(g) { disc(g, 34, '#4c7c68', '#152c26', { studs: false }); for (const x of [-1, 1]) for (const y of [-1, 1]) { const l = poly([[x * 14, y * 5], [x * 14, y * 12], [x * 6, y * 12]], false); stroke(g, l, '#17130f', 5.4); stroke(g, l, '#f0dfb8', 3.4); } },
  uiPanel(g, w, h) { lacquer(g, w, h, 18, 0.95); g.fillStyle = grad(g, [[0, 'rgba(160,44,48,0)'], [0.5, 'rgba(160,44,48,.75)'], [1, 'rgba(160,44,48,0)']], -w / 2, 0, w / 2, 0); g.fillRect(-w / 2 + 14, -h / 2 + 14, w - 28, 46); stroke(g, poly([[-w / 2 + 30, -h / 2 + 62], [w / 2 - 30, -h / 2 + 62]], false), 'rgba(226,186,108,.6)', 1.2); },
  uiButton(g, w, h) { g.fillStyle = grad(g, [[0, '#c04a40'], [0.5, '#8c2a2a'], [1, '#5c161c']], 0, -h / 2, 0, h / 2); g.fill(cut(w - 6, h - 6, 12)); g.strokeStyle = grad(g, GOLD, -w / 2, -h / 2, w / 2, h / 2); g.lineWidth = 2.4; g.stroke(cut(w - 6, h - 6, 12)); g.fillStyle = 'rgba(255,255,255,.12)'; g.fill(cut(w - 14, h / 2 - 8, 6)); },
  uiMapFrame(g, w, h) { const d = (k) => poly([[0, -h / 2 + k], [w / 2 - k * 2, 0], [0, h / 2 - k], [-w / 2 + k * 2, 0]]); g.fillStyle = 'rgba(12,14,20,.72)'; g.fill(d(3)); g.strokeStyle = grad(g, GOLD, -w / 2, -h / 2, w / 2, h / 2); g.lineWidth = 2.6; g.stroke(d(3)); for (const [x, y] of [[0, -h / 2 + 4], [w / 2 - 7, 0], [0, h / 2 - 4], [-w / 2 + 7, 0]]) vol(g, ellipse(x, y, 3.4, 3.4), '#e2ba6c', 2); },
  // 무공 아이콘
  skHeavyShot(g) { disc(g, 42, '#d9552f', '#4a130c', S0); arrowIcon(g, -PI / 4, 0, 0, 1.15, '#fff3d0'); for (const r of [13, 20]) { g.beginPath(); g.arc(6, -6, r, -PI * 0.75, PI * 0.25); g.strokeStyle = `rgba(255,226,150,${r === 13 ? 0.85 : 0.45})`; g.lineWidth = 1.8; g.stroke(); } },
  skVolley(g) { disc(g, 42, '#d8a13a', '#4e2c0c', S0); for (const [x, y] of [[-9, -11], [0, 0], [9, 11]]) arrowIcon(g, -PI / 4, x, y, 0.78, '#fff3d0'); },
  skInsight(g) { disc(g, 42, '#7a62c4', '#20143e', S0); const eye = smooth([[-23, 0], [-10, -10], [0, -12], [10, -10], [23, 0], [10, 10], [0, 12], [-10, 10]]); glow(g, 0, 0, 30, 'rgba(255,235,160,.45)'); g.fillStyle = '#f8f0da'; g.fill(eye); stroke(g, eye, '#2a1a10', 2.4); vol(g, ellipse(0, 0, 8.6, 8.6), '#d79a2c', 3); g.fillStyle = '#1b1020'; g.fill(ellipse(0, 0, 3.4, 5.6)); g.fillStyle = '#fff'; g.fill(ellipse(-2.6, -3, 1.8, 1.8)); for (const x of [-9, 0, 9]) stroke(g, poly([[x, -17], [x * 1.25, -23]], false), '#ffe7a6', 2); },
  skWaterGuard(g) { disc(g, 42, '#3f9ccb', '#0d2f52', S0); for (let i = 0; i < 3; i++) { const y = 11 - i * 10, w = smooth([[-24, y + 4], [-14, y - 5], [-5, y + 3], [5, y - 5], [14, y + 3], [24, y - 4]], false); stroke(g, w, 'rgba(8,30,56,.8)', 6); stroke(g, w, ['#d8f5ff', '#a5e2fb', '#74c4ea'][i], 3.6); } vol(g, ellipse(15, -18, 3.4, 3.4), '#e8fbff', 2); },
  skFullMoon(g) { disc(g, 42, '#41557f', '#0e1530', S0); glow(g, 0, 0, 34, 'rgba(255,240,190,.75)'); vol(g, ellipse(0, 0, 14, 14), '#fff0bd', 5); for (const [x, y, r] of [[-4, -4, 2.6], [5, 2, 3.2], [-3, 6, 1.8]]) { g.fillStyle = 'rgba(190,160,90,.45)'; g.fill(ellipse(x, y, r, r)); } for (const r of [20, 25.5]) stroke(g, ellipse(0, 0, r, r), `rgba(255,240,190,${r === 20 ? 0.85 : 0.4})`, 1.8); },
  skArhat(g) { disc(g, 42, '#c08a3a', '#3c200c', S0); glow(g, 0, -4, 30, 'rgba(255,230,150,.6)'); stroke(g, ellipse(0, -9, 12, 12), '#ffe9a8', 2); vol(g, smooth([[-21, 20], [-15, 8], [-6, 3], [6, 3], [15, 8], [21, 20], [0, 23]]), '#a83c2c', 4); vol(g, ellipse(0, -8, 7.4, 8.4), '#f1cd9b', 3); const hands = smooth([[-3.4, 14], [0, 2], [3.4, 14], [0, 17]]); vol(g, hands, '#f1cd9b', 2); stroke(g, poly([[-15, 10], [8, 21]], false), '#e8b850', 3); },
  skSkyStep(g) { disc(g, 42, '#55a08a', '#12362f', S0); g.save(); g.rotate(-0.25); vol(g, smooth([[-12, -14], [-3, -14], [-2, -1], [11, 5], [16, 11], [12, 14], [-13, 13]]), '#f2e6c4', 4); stroke(g, poly([[-13, 13], [14, 13]], false), '#5a3a1e', 3.4); g.restore(); for (const [y, l] of [[-9, 9], [0, 13], [9, 8]]) stroke(g, poly([[-17, y + 4], [-17 - l, y + 6]], false), 'rgba(225,255,240,.85)', 2.4); },
  skCalmMind(g) { disc(g, 42, '#6d9a52', '#1b3216', S0); glow(g, 0, 0, 30, 'rgba(220,255,190,.5)'); for (const a of [-1.15, 1.15, -0.6, 0.6, 0]) { g.save(); g.translate(0, 14); g.rotate(a); vol(g, smooth([[0, 2], [-7, -13], [0, -28], [7, -13]]), Math.abs(a) > 1 ? '#e58aa4' : a ? '#f2a8bb' : '#ffd0da', 3); g.restore(); } vol(g, ellipse(0, 16, 19, 4.4), '#4f8a4a', 2); },
  skSwiftHand(g) { disc(g, 42, '#3f98a4', '#0c2d36', S0); for (const [y, l] of [[-14, 14], [-5, 20], [4, 20], [13, 14]]) { g.fillStyle = grad(g, [[0, 'rgba(210,255,250,0)'], [1, 'rgba(225,255,250,.85)']], -30, 0, 4, 0); g.fill(poly([[-30, y], [4, y - 1.8], [4, y + 1.8]])); void l; } for (const [x, y] of [[4, -10], [9, 0], [4, 10]]) arrowIcon(g, 0, x, y, 0.62, '#eafffb'); },
  skArmorBreak(g) { disc(g, 42, '#8c5b5e', '#2b1016', S0); vol(g, smooth([[0, -24], [19, -16], [17, 6], [0, 24], [-17, 6], [-19, -16]]), '#8792a4', 5); stroke(g, smooth([[0, -19], [14, -12], [13, 5], [0, 19], [-13, 5], [-14, -12]]), 'rgba(30,34,48,.6)', 1.6); const crack = poly([[-3, -22], [3, -9], [-4, -2], [5, 8], [-1, 22]], false); stroke(g, crack, '#1a0d12', 5); stroke(g, crack, '#ffb46a', 2); arrowIcon(g, -PI / 4, 2, -2, 0.95, '#fff0cf'); },
  skEmpty(g) { g.globalAlpha = 0.72; disc(g, 42, '#3a3640', '#17151b', S0); g.globalAlpha = 1; for (const l of [poly([[-9, 0], [9, 0]], false), poly([[0, -9], [0, 9]], false)]) stroke(g, l, 'rgba(236,214,166,.55)', 3); },
  uiMenuSkill(g) { disc(g, 34, '#8a3f3a', '#2c1012', S0); book(g, 0.86, '#ecd9a8', '#a8322c'); },
  uiMenuBag(g) { disc(g, 34, '#80623a', '#2b1c0e', S0); vol(g, smooth([[-5, -7], [5, -7], [15, 6], [12, 16], [-12, 16], [-15, 6]]), '#e6c98d', 5); vol(g, smooth([[-8, -15], [0, -12], [8, -15], [5, -7], [-5, -7]]), '#d8b676', 3); stroke(g, poly([[-6, -7], [6, -7]], false), '#a8322c', 3.4); },
  uiMenuZone(g) { disc(g, 34, '#667a3c', '#1f2a12', S0); vol(g, poly([[-17, -9], [-6, -14], [6, -9], [17, -14], [17, 11], [6, 16], [-6, 11], [-17, 16]]), '#ead7a4', 3); for (const x of [-6, 6]) stroke(g, poly([[x, x < 0 ? -13 : -9], [x, x < 0 ? 11 : 15]], false), 'rgba(110,78,40,.6)', 1.4); stroke(g, poly([[-12, 8], [-4, 2], [2, 6], [10, -4]], false), '#a8322c', 2.4); g.fillStyle = '#a8322c'; g.fill(poly([[7, -9], [14, -2], [12, -9]])); g.fill(ellipse(10, -5, 3, 3)); },
  uiBossBar(g, w, h) { g.fillStyle = grad(g, [[0, 'rgba(14,8,12,0)'], [0.12, 'rgba(14,8,12,.82)'], [0.88, 'rgba(14,8,12,.82)'], [1, 'rgba(14,8,12,0)']], -w / 2, 0, w / 2, 0); g.fillRect(-w / 2, -h / 2 + 4, w, h - 8); for (const s of [-1, 1]) { stroke(g, poly([[-w / 2 + 40, s * (h / 2 - 5)], [w / 2 - 40, s * (h / 2 - 5)]], false), 'rgba(226,186,108,.55)', 1.2); vol(g, poly([[s * (w / 2 - 34), -9], [s * (w / 2 - 25), 0], [s * (w / 2 - 34), 9], [s * (w / 2 - 43), 0]]), '#b5322c', 3); } },
  uiMenuRank(g) { disc(g, 34, '#a8843a', '#33220c', S0); for (const s of [-1, 1]) vol(g, poly([[s * 2, -17], [s * 11, -17], [s * 6, 1], [s * -1, 1]]), '#c3483a', 2); vol(g, ellipse(0, 5, 11.5, 11.5), '#f2c84b', 4); stroke(g, ellipse(0, 5, 8, 8), 'rgba(110,70,16,.6)', 1.4); const p = []; for (let i = 0; i < 10; i++) { const r = i % 2 ? 2.6 : 6, a = i * PI / 5 - PI / 2; p.push([cos(a) * r, 5 + sin(a) * r]); } g.fillStyle = '#7a3f12'; g.fill(poly(p)); },
  uiMenuShop(g) { disc(g, 34, '#3f6d5c', '#12291f', S0); vol(g, poly([[-17, -5], [-12, -14], [12, -14], [17, -5]]), '#c3483a', 3); for (const x of [-7, 0, 7]) stroke(g, poly([[x * 0.8, -13], [x * 1.25, -5]], false), '#f3dfae', 1.8); vol(g, poly([[-13, -4], [13, -4], [13, 14], [-13, 14]]), '#d9b87c', 3); g.fillStyle = '#3a2413'; g.fillRect(-9, 0, 18, 7); vol(g, ellipse(0, 3.5, 3, 3), '#f2c84b', 1.5); },
  // 아이템 아이콘
  itWeapon(g) { bowIcon(g, 0.82, '#c98f4c'); },
  itQuiver(g) { g.rotate(0.35); for (const x of [-6, 0, 6]) { stroke(g, poly([[x, -4], [x, -22]], false), '#e6d3a4', 2); vol(g, poly([[x - 3, -24], [x, -21], [x + 3, -24], [x + 3, -14], [x, -11], [x - 3, -14]]), x ? '#efe9dc' : '#c3483a', 1.5); } vol(g, poly([[-11, -8], [11, -8], [8, 23], [-8, 23]]), '#8a5a30', 4); stroke(g, poly([[-10, -2], [10, -2]], false), '#e2ba6c', 2.4); stroke(g, poly([[-8, 17], [8, 17]], false), '#e2ba6c', 2.4); },
  itHelmet(g) { vol(g, smooth([[-15, 6], [-13, -8], [0, -16], [13, -8], [15, 6]]), '#6f7a8c', 5); vol(g, ellipse(0, 7, 24, 5.5), '#4a5263', 3); vol(g, poly([[-2.4, -15], [2.4, -15], [1.4, -25], [-1.4, -25]]), '#e2ba6c', 2); g.fillStyle = '#c3483a'; g.fill(smooth([[0, -25], [8, -24], [12, -15], [5, -19]])); vol(g, ellipse(0, -3, 4, 4), '#e2ba6c', 2); },
  itArmor(g) { vol(g, smooth([[-9, -20], [-19, -14], [-23, 0], [-15, 3], [-14, 21], [14, 21], [15, 3], [23, 0], [19, -14], [9, -20], [0, -14]]), '#9a3a34', 5); for (let y = -8; y < 20; y += 7) for (let x = -9; x < 10; x += 6) vol(g, ellipse(x, y, 1.6, 1.6), '#ecc677', 1); stroke(g, poly([[0, -13], [0, 21]], false), 'rgba(40,10,10,.6)', 1.6); stroke(g, poly([[-14, 9], [14, 9]], false), '#2c2230', 4); },
  itGloves(g) { for (const s of [-1, 1]) { g.save(); g.translate(s * 10, 0); g.rotate(s * 0.2); vol(g, smooth([[-7, 18], [-8, -2], [-7, -12], [0, -17], [7, -12], [8, -2], [7, 18]]), '#8f6236', 4); vol(g, capsule([s * 7, 0], [s * 11, -7], 3.4, 2.6), '#8f6236', 2); stroke(g, poly([[-7, 11], [7, 11]], false), '#e2ba6c', 2.6); g.restore(); } },
  itShoes(g) { for (const [x, y] of [[4, -8], [-5, 8]]) { g.save(); g.translate(x, y); vol(g, smooth([[-17, -4], [-9, -9], [-2, -2], [11, 0], [20, -5], [19, 5], [8, 8], [-15, 8]]), '#5d6f94', 4); stroke(g, poly([[-15, 8], [14, 8]], false), '#f0e4c6', 3); g.restore(); } },
  itNecklace(g) { for (let i = 0; i < 17; i++) { const t = PI * 0.62 + (i / 16) * PI * 1.76; vol(g, ellipse(cos(t) * 17, sin(t) * 17 - 4, 3, 3), '#7a4a26', 1.6); } vol(g, smooth([[0, 9], [7, 14], [5, 23], [-3, 23], [2, 18], [-4, 14]]), '#58b98a', 3); },
  itRing(g) { g.beginPath(); g.ellipse(0, 6, 15, 14, 0, 0, PI * 2); g.lineWidth = 7.5; g.strokeStyle = '#5b3a12'; g.stroke(); g.lineWidth = 5; g.strokeStyle = grad(g, GOLD, -15, -10, 15, 20); g.stroke(); vol(g, poly([[0, -21], [9, -13], [0, -3], [-9, -13]]), '#4aa3d8', 3); },
  itBook(g) { book(g, 1.12, '#ecd9a8', '#33507e'); },
  itHpPotion(g) { flask(g, '#d13b33'); }, itMpPotion(g) { flask(g, '#3a78d6'); },
  itHide(g) { vol(g, smooth([[-9, -19], [0, -14], [9, -19], [12, -8], [22, -10], [16, 4], [20, 17], [8, 14], [0, 22], [-8, 14], [-20, 17], [-16, 4], [-22, -10], [-12, -8]]), '#b06f3c', 6); stroke(g, smooth([[0, -10], [1, 2], [0, 14]], false), 'rgba(70,34,14,.6)', 2.4); },
  itSoulBead(g) { glow(g, 0, 0, 26, 'rgba(130,200,255,.75)'); vol(g, ellipse(0, 1, 14, 14), '#79b8f0', 6); g.fillStyle = 'rgba(255,255,255,.85)'; g.fill(ellipse(-5, -5, 3.6, 2.6, -0.6)); },
  itHorn(g) { vol(g, smooth([[-14, 18], [-13, 4], [-3, -10], [13, -21], [9, -5], [7, 10], [4, 19]]), '#d9c49a', 5); for (const y of [12, 5, -2]) stroke(g, poly([[-12 + (12 - y) * 0.5, y], [6, y + 2]], false), 'rgba(110,78,40,.65)', 2); },
  itTag(g) { g.rotate(0.16); vol(g, smooth([[-10, -16], [0, -19], [10, -16], [11, 20], [-11, 20]]), '#a5713d', 5); g.fillStyle = '#1a0c06'; g.fill(ellipse(0, -13, 2.2, 2.2)); stroke(g, poly([[0, -13], [-5, -24], [5, -24], [0, -13]], false), '#b5322c', 2.2); for (const [y, w] of [[-5, 5], [1, 6], [7, 4], [13, 6]]) stroke(g, poly([[-w, y], [w, y]], false), 'rgba(50,22,8,.7)', 2); stroke(g, poly([[-8, 12], [8, -6]], false), 'rgba(240,214,160,.7)', 1.6); },
  itVenomSac(g) { glow(g, 0, 4, 24, 'rgba(130,220,70,.45)'); vol(g, smooth([[0, -16], [7, -8], [17, 4], [12, 19], [-12, 19], [-17, 4], [-7, -8]]), '#6cae34', 7); stroke(g, poly([[-6, -11], [6, -11]], false), '#4a2c18', 3.4); vol(g, smooth([[-6, -12], [-9, -21], [0, -17], [9, -21], [6, -12]]), '#8fae4a', 2); for (const [x, y, r] of [[-6, 6, 2.6], [5, 11, 2], [4, 2, 1.6]]) { g.fillStyle = 'rgba(238,255,170,.8)'; g.fill(ellipse(x, y, r, r)); } },
  itClaw(g) { for (const [x, a] of [[-11, -0.25], [0, 0], [11, 0.25]]) { g.save(); g.translate(x, 0); g.rotate(a); vol(g, smooth([[-5, 17], [-6, 2], [2, -21], [5, -4], [5, 17]]), '#4a3e48', 4, { light: 'rgba(230,220,235,.8)' }); vol(g, ellipse(0, 17, 6.4, 4.4), '#7a3f34', 2); g.restore(); } },
  itShard(g) { vol(g, smooth([[-6, -14], [6, -14], [11, 2], [15, 14], [-15, 14], [-11, 2]]), '#b08a3a', 6); g.beginPath(); g.arc(0, -17, 4, 0, 7); g.lineWidth = 2.6; g.strokeStyle = '#7a5a20'; g.stroke(); stroke(g, poly([[-13, 9], [13, 9]], false), '#6b4c18', 2); const c = poly([[4, -13], [1, -4], [7, 2], [3, 13]], false); stroke(g, c, '#1c1208', 3); stroke(g, c, '#ffdf9a', 1); vol(g, ellipse(0, 19, 3, 3), '#7a5a20', 1.5); },
  itBeastCore(g) { glow(g, 0, 0, 27, 'rgba(255,120,50,.75)'); vol(g, ellipse(0, 0, 14, 14), '#d9552f', 6); g.fillStyle = '#ffe9a0'; g.fill(smooth([[0, -9], [4, 0], [0, 9], [-4, 0]])); for (let i = 0; i < 3; i++) { g.save(); g.rotate(i * 2.09); stroke(g, smooth([[-19, 4], [-8, 17], [9, 18]], false), 'rgba(255,190,110,.85)', 2); g.restore(); } },
  itLordCore(g) { glow(g, 0, 0, 28, 'rgba(170,110,255,.85)'); vol(g, poly([[0, -21], [14, -8], [14, 8], [0, 21], [-14, 8], [-14, -8]]), '#7d4fd0', 6); g.fillStyle = 'rgba(255,255,255,.35)'; g.fill(poly([[0, -21], [14, -8], [0, -2], [-14, -8]])); stroke(g, poly([[-14, -8], [0, -2], [14, -8]], false), 'rgba(255,240,255,.7)', 1.4); stroke(g, poly([[0, -2], [0, 21]], false), 'rgba(255,240,255,.5)', 1.4); },
  itUniqueBow(g) { glow(g, 0, 0, 28, 'rgba(60,230,210,.8)'); bowIcon(g, 0.86, '#8ff5e8'); for (const [x, y] of [[-14, -16], [16, 14]]) { g.fillStyle = '#eafffb'; g.fill(poly([[x, y - 6], [x + 1.6, y - 1.6], [x + 6, y], [x + 1.6, y + 1.6], [x, y + 6], [x - 1.6, y + 1.6], [x - 6, y], [x - 1.6, y - 1.6]])); } },
  itFur(g) { vol(g, smooth([[-17, 6], [-15, -10], [-4, -17], [10, -14], [18, -2], [15, 13], [2, 18], [-11, 16]]), '#e6d3b0', 7); for (let i = 0; i < 40; i++) { const a = i * 2.4, d = 3 + (i % 9) * 1.7, x = cos(a) * d, y = sin(a) * d * 0.95; stroke(g, poly([[x, y], [x + 3, y + 5]], false), i % 2 ? 'rgba(255,255,245,.7)' : 'rgba(140,104,64,.55)', 1.4); } },
  itFeather(g) { g.rotate(0.6); vol(g, smooth([[0, -24], [8, -12], [8, 6], [1, 14], [-7, 5], [-8, -10]]), '#d8c4a0', 4); for (let i = 0; i < 6; i++) for (const s of [-1, 1]) stroke(g, poly([[0, -13 + i * 4.4], [s * 7, -18 + i * 4.4]], false), i > 3 ? 'rgba(90,50,24,.8)' : 'rgba(120,84,50,.55)', 1.4); stroke(g, poly([[0, -21], [0, 23]], false), '#6a4426', 2.4); },
  itWakoTag(g) { g.rotate(-0.12); vol(g, poly([[-12, -17], [12, -17], [12, 19], [-12, 19]]), '#231c22', 4); stroke(g, poly([[-9, -14], [9, -14], [9, 16], [-9, 16], [-9, -14]], false), '#a8322c', 2.2); for (const s of [-1, 1]) stroke(g, poly([[-s * 6, -7], [s * 6, 8]], false), '#e2cfa0', 2.6); stroke(g, poly([[0, -17], [-5, -25], [5, -25], [0, -17]], false), '#a8322c', 2.4); },
  itFoxBead(g) { glow(g, 0, 0, 27, 'rgba(255,120,180,.8)'); vol(g, ellipse(0, 2, 13, 13), '#f08ab0', 6); g.fillStyle = 'rgba(255,255,255,.9)'; g.fill(ellipse(-4, -3, 3.4, 2.6, -0.6)); for (let i = -2; i <= 2; i++) { g.fillStyle = i % 2 ? '#ffd8a0' : '#fff2e0'; const a = i * 0.36, x = sin(a) * 22, y = 4 - cos(a) * 24; g.fill(smooth([[sin(a) * 13, 3 - cos(a) * 13], [x - 3, y + 4], [x, y - 2], [x + 3, y + 4]])); } },
  itDeathScroll(g) { glow(g, 0, 0, 26, 'rgba(140,170,255,.5)'); vol(g, poly([[-13, -18], [13, -18], [13, 18], [-13, 18]]), '#d8d4c8', 3); for (const y of [-19, 19]) vol(g, capsule([-16, y], [16, y], 3.6, 3.6), '#1c1a24', 2); for (const x of [-6, 0, 6]) for (let i = 0; i < 4; i++) stroke(g, poly([[x - 1.4, -12 + i * 7], [x + 1.6, -9 + i * 7]], false), '#1a1420', 1.7); g.fillStyle = '#b01c1c'; g.fillRect(3, 7, 7, 7); },
  // 말린 두루마리에 귀면을 그린 보스소환주문서
  itBossScroll(g) { glow(g, 0, 0, 28, 'rgba(255,70,40,.75)'); vol(g, poly([[-15, -15], [15, -15], [15, 15], [-15, 15]]), '#ecd690', 3); for (const y of [-17, 17]) { vol(g, capsule([-19, y], [19, y], 4.6, 4.6), '#8c1c1c', 3); for (const s of [-1, 1]) vol(g, ellipse(s * 21, y, 3, 4), '#e2ba6c', 1.6); } g.fillStyle = '#b01414'; for (const s of [-1, 1]) { g.fill(poly([[s * 2, -5], [s * 9, -9], [s * 8, -2]])); g.fill(poly([[s * 5, -9], [s * 11, -14], [s * 9, -8]])); g.fill(poly([[s * 3, 4], [s * 5, 11], [s * 7, 4]])); } stroke(g, smooth([[-9, 3], [0, 6], [9, 3]], false), '#b01414', 2.6); },
  // 작게 줄여도 모양만으로 가려지도록 굵고 단순하게 그린다
  mapMidBoss(g) { const d = (k) => poly([[0, -k], [k, 0], [0, k], [-k, 0]]); g.fillStyle = '#1a0c04'; g.fill(d(15)); g.fillStyle = '#ffa41f'; g.fill(d(12)); g.fillStyle = '#3a1400'; g.fill(poly([[-2.6, -8], [2.6, -8], [1.5, 2], [-1.5, 2]])); g.fill(ellipse(0, 5.4, 2.1, 2.1)); },
  mapBoss(g) { g.fillStyle = '#22040a'; for (const s of [-1, 1]) g.fill(poly([[s * 5, -9], [s * 18, -19], [s * 15, 0]])); g.fill(ellipse(0, 1, 16, 16)); g.fillStyle = '#ff2f3c'; for (const s of [-1, 1]) g.fill(poly([[s * 7, -8], [s * 15.4, -15], [s * 13, -2]])); g.fill(ellipse(0, 1, 13, 13)); g.fillStyle = '#fff3c8'; for (const s of [-1, 1]) g.fill(poly([[s * 2, 0], [s * 9, -5], [s * 8, 2]])); g.fill(poly([[-6, 6], [6, 6], [4, 10], [0, 8], [-4, 10]])); },
  itFlameBow(g) { glow(g, 0, 0, 27, 'rgba(255,120,30,.7)'); bowIcon(g, 0.82, '#ff9238'); for (const [x, y, k] of [[8, -17, 1], [15, -4, 0.8], [-3, 14, 0.8]]) { g.fillStyle = 'rgba(255,214,90,.9)'; g.fill(smooth([[x, y - 8 * k], [x + 4 * k, y], [x, y + 4 * k], [x - 4 * k, y]])); } },
  itTigerBow(g) { glow(g, 0, 0, 27, 'rgba(150,210,255,.6)'); bowIcon(g, 0.82, '#f2f6fa'); },
  itStarIron(g) { glow(g, 0, 0, 25, 'rgba(190,160,255,.6)'); vol(g, poly([[-16, 8], [-12, -8], [-1, -17], [12, -11], [17, 3], [8, 16], [-7, 17]]), '#5f6478', 5); for (const [x, y, r] of [[-4, -4, 4], [7, 2, 3], [-3, 9, 2.4]]) { g.fillStyle = '#f4e9ff'; g.fill(poly([[x, y - r * 1.6], [x + r * 0.4, y - r * 0.4], [x + r * 1.6, y], [x + r * 0.4, y + r * 0.4], [x, y + r * 1.6], [x - r * 0.4, y + r * 0.4], [x - r * 1.6, y], [x - r * 0.4, y - r * 0.4]])); } },
};
void max;
export const build = async () => render(UI_IMAGES, DRAW);
