import { UI_IMAGES } from '/src/assets/manifest/ui.ts';
import { archer } from './archer.js';
import { grad, render } from './kit.js';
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
const curl = (g, r, c, w) => { for (let i = 0; i < 2; i++) { g.save(); g.rotate(i * PI); g.beginPath(); g.arc(0, 0, r, -0.35, 2.2); g.strokeStyle = c; g.lineWidth = w; g.lineCap = 'round'; g.stroke(); const a = 2.2, x = cos(a) * r, y = sin(a) * r; g.fillStyle = c; g.fill(poly([[x - w * 2.6, y - w * 0.6], [x + w * 0.9, y + w * 1.8], [x + w * 0.7, y - w * 1.9]])); g.restore(); } };

const DRAW = {
  uiStatus(g, w, h) { lacquer(g, w, h, 13); g.fillStyle = 'rgba(0,0,0,.3)'; g.fillRect(-w / 2 + 104, -h / 2 + 11, w - 118, h - 22); },
  uiPortrait(g) {
    disc(g, 52, '#5c7aa8', '#1a2438'); g.save(); g.clip(ellipse(0, 0, 41, 41));
    glow(g, -10, -14, 44, 'rgba(255,220,150,.4)');
    const rig = new Rig(1); archer.pose(rig, { name: 'idle', i: 0, t: 0, phase: 0 }); g.translate(-7, 214); g.scale(2.15, 2.15);
    for (const l of ['body', 'gear']) if (l === 'body') rig.paint(g, l); g.restore();
  },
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
};
void max;
export const build = async () => render(UI_IMAGES, DRAW);
