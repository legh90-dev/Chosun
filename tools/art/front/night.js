import { P, glow, grain, line, oval, random, spot } from './brush.js';

/** 한양의 밤. 산과 성곽, 두 층 문루와 기와집을 앞에서 본 모습으로 그린다. */

const mix = (a, b, t) => { const n = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)); const [x, y] = [n(a), n(b)]; return `#${x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('')}`; };

/** 들쭉날쭉한 산등성이 */
function ridge(next, w, base, height, rough, peaks) {
  const pts = [];
  for (let x = -20; x <= w + 20; x += 8) {
    let y = 0;
    for (const [px, ph, pw] of peaks) y = Math.max(y, ph * Math.exp(-(((x - px) / pw) ** 2)) + ph * 0.18 * Math.exp(-Math.abs(x - px) / (pw * 0.35)));
    pts.push([x, base - y * height]);
  }
  for (let step = 32, amp = rough; step >= 1; step /= 2, amp *= 0.55) for (let i = 0; i < pts.length; i += step) { const d = (next() - 0.5) * amp; for (let j = i; j < Math.min(pts.length, i + step); j++) pts[j][1] += d * (1 - (j - i) / step); }
  return pts;
}
function mountain(g, pts, h, top, bottom, light) {
  const path = new Path2D(`M${pts.map((p) => p.join(' ')).join('L')}L${pts.at(-1)[0]} ${h}L${pts[0][0]} ${h}Z`);
  const high = Math.min(...pts.map((p) => p[1]));
  const f = g.createLinearGradient(0, high, 0, high + 420);
  f.addColorStop(0, top); f.addColorStop(1, bottom);
  g.save(); g.fillStyle = f; g.fill(path); g.clip(path);
  // 바위의 결: 봉우리에서 아래로 흐르는 달빛
  g.globalCompositeOperation = 'screen';
  for (let i = 3; i < pts.length - 3; i += 2) {
    const [x, y] = pts[i], slope = pts[i + 2][1] - pts[i - 2][1];
    if (slope <= 1) continue;
    const s = g.createLinearGradient(0, y, 0, y + 150); s.addColorStop(0, light); s.addColorStop(1, 'rgba(0,0,0,0)');
    g.strokeStyle = s; g.lineWidth = 9; g.filter = 'blur(5px)'; g.globalAlpha = Math.min(0.3, slope / 60);
    g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 10 + (i % 7) * 4, y + 70, x + (i % 5) * 9 - 6, y + 150); g.stroke();
  }
  g.restore();
}
function mist(g, next, w, y, h, color, n, alpha) {
  g.save(); g.filter = 'blur(34px)'; g.fillStyle = color;
  for (let i = 0; i < n; i++) { g.globalAlpha = alpha * (0.4 + next() * 0.6); g.beginPath(); g.ellipse(next() * w, y + (next() - 0.5) * h, 130 + next() * 260, 12 + next() * h * 0.4, 0, 0, 7); g.fill(); }
  g.restore();
}

/** 앞에서 본 팔작지붕. y는 처마, w는 처마의 너비 */
function roof(g, x, y, w, h, tone, haze, detail) {
  const e = w / 2, r = w * 0.27, up = h * 0.34;
  const shape = P(`M${x - e} ${y - up}Q${x - e * 0.62} ${y - h * 0.12} ${x - r} ${y - h}L${x + r} ${y - h}Q${x + e * 0.62} ${y - h * 0.12} ${x + e} ${y - up}Q${x + e * 0.7} ${y + h * 0.05} ${x} ${y + h * 0.06}Q${x - e * 0.7} ${y + h * 0.05} ${x - e} ${y - up}Z`);
  const c = (v) => mix(v, tone, haze);
  const f = g.createLinearGradient(x + e * 0.5, y - h, x - e * 0.4, y);
  f.addColorStop(0, c('#5d6f9a')); f.addColorStop(0.35, c('#2f3b5c')); f.addColorStop(1, c('#141a2d'));
  g.save(); g.fillStyle = f; g.fill(shape); g.clip(shape);
  const n = Math.max(8, Math.round(w / detail));
  for (let i = 0; i <= n; i++) {
    const t = i / n * 2 - 1, tx = x + t * r * 1.02, bx = x + t * e * 1.02;
    g.strokeStyle = c('#0c101d'); g.globalAlpha = 0.75; g.lineWidth = Math.max(0.8, w / n * 0.36);
    g.beginPath(); g.moveTo(tx, y - h); g.quadraticCurveTo(x + t * (r + (e - r) * 0.3), y - h * 0.42, bx, y + h * 0.06); g.stroke();
    g.strokeStyle = c('#8da0cc'); g.globalAlpha = 0.32; g.lineWidth = Math.max(0.5, w / n * 0.13);
    g.beginPath(); g.moveTo(tx + w / n * 0.3, y - h); g.quadraticCurveTo(x + t * (r + (e - r) * 0.3) + w / n * 0.3, y - h * 0.42, bx + w / n * 0.3, y + h * 0.06); g.stroke();
  }
  g.restore();
  // 용마루, 내림마루, 처마 끝
  const thick = Math.max(1.6, h * 0.085);
  line(g, `M${x - r - thick} ${y - h - thick * 0.9}Q${x} ${y - h + thick * 0.5} ${x + r + thick} ${y - h - thick * 0.9}`, c('#0f1424'), thick * 1.7);
  line(g, `M${x - r - thick} ${y - h - thick * 1.5}Q${x} ${y - h - thick * 0.1} ${x + r + thick} ${y - h - thick * 1.5}`, c('#aebde0'), thick * 0.36, { alpha: 0.85 });
  for (const s of [-1, 1]) {
    line(g, `M${x + s * r} ${y - h}Q${x + s * e * 0.62} ${y - h * 0.14} ${x + s * e} ${y - up - thick * 0.3}`, c('#0f1424'), thick * 1.1);
    line(g, `M${x + s * r} ${y - h - thick * 0.4}Q${x + s * e * 0.62} ${y - h * 0.14 - thick * 0.5} ${x + s * e} ${y - up - thick * 0.8}`, c(s > 0 ? '#b9c7ea' : '#6d7da8'), thick * 0.3, { alpha: 0.8 });
    spot(g, oval(x + s * (r + thick * 0.8), y - h - thick * 1.8, thick * 0.9, thick * 1.3), c('#1c2338'));
  }
  line(g, `M${x - e} ${y - up}Q${x - e * 0.7} ${y + h * 0.05} ${x} ${y + h * 0.06}Q${x + e * 0.7} ${y + h * 0.05} ${x + e} ${y - up}`, c('#7888b4'), Math.max(1, thick * 0.4), { alpha: 0.75 });
}
/** 기둥과 불 켜진 창이 있는 몸채. 처마 밑은 등불을 받아 붉게 보인다 */
function body(g, x, y, w, h, bays, tone, haze, lit, dan = true) {
  const c = (v) => mix(v, tone, haze * 0.8), bay = w / bays;
  g.fillStyle = c('#1c1418'); g.fillRect(x - w / 2, y - h, w, h);
  for (let i = 0; i < bays; i++) {
    const bx = x - w / 2 + i * bay, on = lit(i);
    const f = g.createLinearGradient(0, y - h, 0, y);
    f.addColorStop(0, on ? c('#a8521c') : c('#2a1c1c')); f.addColorStop(0.45, on ? c('#ffc566') : c('#33241f')); f.addColorStop(1, on ? c('#e0832e') : c('#1c1414'));
    g.fillStyle = f; g.fillRect(bx + bay * 0.12, y - h * 0.8, bay * 0.76, h * 0.72);
    if (bay > 9) {
      g.strokeStyle = c('#4a2310'); g.lineWidth = Math.max(0.7, bay * 0.035); g.globalAlpha = 0.85;
      g.beginPath();
      const k = bay > 34 ? 6 : 3;
      for (let j = 1; j < k; j++) { const lx = bx + bay * (0.12 + 0.76 * j / k); g.moveTo(lx, y - h * 0.8); g.lineTo(lx, y - h * 0.24); }
      for (let j = 0; j < (bay > 34 ? 5 : 2); j++) { const ly = y - h * (0.7 - j * 0.12); g.moveTo(bx + bay * 0.12, ly); g.lineTo(bx + bay * 0.88, ly); }
      g.stroke(); g.globalAlpha = 1;
    }
  }
  if (dan) {
    // 단청을 칠한 창방과 공포
    g.fillStyle = c('#1f4a48'); g.fillRect(x - w / 2 - 2, y - h, w + 4, h * 0.15);
    g.fillStyle = c('#c2542e');
    for (let i = 0, n = Math.round(w / Math.max(7, h * 0.2)); i <= n; i++) g.fillRect(x - w / 2 + i * w / n - h * 0.03, y - h * 0.98, h * 0.06, h * 0.12);
    g.fillStyle = c('#d8a04a'); g.fillRect(x - w / 2 - 2, y - h * 0.86, w + 4, Math.max(0.8, h * 0.025));
  }
  for (let i = 0; i <= bays; i++) {
    const cx = x - w / 2 + i * bay, cw = Math.max(1.6, bay * 0.13);
    const f = g.createLinearGradient(cx - cw / 2, 0, cx + cw / 2, 0); f.addColorStop(0, c('#5c1a16')); f.addColorStop(0.6, c('#a83a26')); f.addColorStop(1, c('#4a1412'));
    g.fillStyle = f; g.fillRect(cx - cw / 2, y - h * 0.86, cw, h * 0.86);
  }
}
function house(g, next, x, y, w, tone, haze) {
  const h = w * (0.2 + next() * 0.03), bays = Math.max(3, Math.round(w / 26));
  const on = Array.from({ length: bays }, () => next() < 0.72);
  body(g, x, y, w * 0.72, h * 0.95, bays, tone, haze, (i) => on[i], false);
  g.fillStyle = mix('#4a4654', tone, haze); g.fillRect(x - w * 0.39, y, w * 0.78, w * 0.025);
  roof(g, x, y - h * 0.68, w, w * 0.23, tone, haze, 6.5);
  glow(g, x, y - h * 0.3, w * 0.5, '#ff9a3c', 0.22 * (1 - haze));
}
/** 성벽의 돌. 아래로 갈수록 큰 돌을 쓴다 */
function stones(g, next, x0, x1, top, bottom, tone, haze, keep) {
  const c = (v) => mix(v, tone, haze);
  g.save();
  const area = new Path2D(); area.rect(x0, top, x1 - x0, bottom - top); if (keep) area.addPath(keep);
  g.clip(area, 'evenodd');
  g.fillStyle = c('#1b2032'); g.fillRect(x0, top, x1 - x0, bottom - top);
  for (let y = top, row = 0; y < bottom; row++) {
    const h = 15 + (y - top) / (bottom - top) * 15;
    for (let x = x0 - next() * 30; x < x1;) {
      const w = h * (1.4 + next() * 1.5), v = 0.35 + next() * 0.65;
      const f = g.createLinearGradient(x + w, y, x, y + h);
      f.addColorStop(0, c(mix('#48536f', '#7684a8', v))); f.addColorStop(1, c(mix('#262d43', '#3c4661', v)));
      g.fillStyle = f; g.beginPath(); g.roundRect(x + 1, y + 1, w - 2, h - 2, 3); g.fill();
      x += w;
    }
    y += h;
  }
  const shade = g.createLinearGradient(0, top, 0, bottom); shade.addColorStop(0, 'rgba(8,10,24,0)'); shade.addColorStop(1, 'rgba(6,8,18,.72)');
  g.fillStyle = shade; g.fillRect(x0, top, x1 - x0, bottom - top);
  g.restore();
}
function parapet(g, x0, x1, top, h, tone, haze) {
  const c = (v) => mix(v, tone, haze), w = h * 2.1;
  for (let x = x0; x < x1; x += w + 3) {
    const f = g.createLinearGradient(0, top - h, 0, top); f.addColorStop(0, c('#7f8cb0')); f.addColorStop(1, c('#353f59'));
    g.fillStyle = f; g.fillRect(x, top - h, w, h);
    g.fillStyle = c('#c3cfec'); g.globalAlpha = 0.7; g.fillRect(x, top - h, w, 1.6); g.globalAlpha = 1;
    g.fillStyle = c('#0d111f'); for (const k of [0.18, 0.5, 0.82]) g.fillRect(x + w * k - 2, top - h * 0.62, 4, h * 0.34);
  }
}
/** 두 층 문루가 선 성문. y는 땅, s는 배율 */
function gate(g, next, x, y, s, tone, haze) {
  const wall = 200 * s, half = 330 * s, arch = P(`M${x - 62 * s} ${y}V${y - 92 * s}A${62 * s} ${62 * s} 0 0 1 ${x + 62 * s} ${y - 92 * s}V${y}Z`);
  stones(g, next, x - half, x + half, y - wall, y, tone, haze, arch);
  const f = g.createLinearGradient(0, y - 150 * s, 0, y); f.addColorStop(0, '#3a1408'); f.addColorStop(0.5, '#b2531c'); f.addColorStop(1, '#ffb555');
  g.save(); g.fillStyle = f; g.fill(arch); g.clip(arch);
  // 열린 문짝과 안쪽의 빛
  g.fillStyle = '#4a130d'; g.fillRect(x - 62 * s, y - 160 * s, 26 * s, 160 * s); g.fillRect(x + 36 * s, y - 160 * s, 26 * s, 160 * s);
  g.fillStyle = '#d89a42'; for (const sx of [-1, 1]) for (let j = 0; j < 5; j++) for (const k of [42, 55]) { g.beginPath(); g.arc(x + sx * k * s, y - (20 + j * 24) * s, 2 * s, 0, 7); g.fill(); }
  g.restore();
  line(g, `M${x - 68 * s} ${y}V${y - 92 * s}A${68 * s} ${68 * s} 0 0 1 ${x + 68 * s} ${y - 92 * s}V${y}`, mix('#8e9bc0', tone, haze), 9 * s, { alpha: 0.9, cap: 'butt' });
  parapet(g, x - half, x + half - 10, y - wall, 24 * s, tone, haze);
  const f1 = y - wall - 4 * s;
  body(g, x, f1, 440 * s, 66 * s, 7, tone, haze, () => true);
  roof(g, x, f1 - 50 * s, 620 * s, 78 * s, tone, haze, 7);
  body(g, x, f1 - 104 * s, 330 * s, 48 * s, 5, tone, haze, () => true);
  roof(g, x, f1 - 140 * s, 510 * s, 104 * s, tone, haze, 7);
  glow(g, x, f1 - 30 * s, 330 * s, '#ff9438', 0.42);
  glow(g, x, y - 50 * s, 190 * s, '#ffa24a', 0.6);
}
export function blossoms(g, next, branches, flowers, size, tint = ['#ffd9e6', '#f3a0c0', '#b45c86']) {
  for (const [d, w] of branches) { line(g, d, '#0b0a12', w); line(g, d, '#5a4a66', w * 0.22, { alpha: 0.7 }); }
  for (const [x, y, k = 1] of flowers) {
    const r = size * k * (0.75 + next() * 0.5), turn = next() * 7;
    for (let i = 0; i < 5; i++) {
      const a = turn + i * 1.2566, px = x + Math.cos(a) * r * 0.62, py = y + Math.sin(a) * r * 0.56;
      const f = g.createRadialGradient(px + r * 0.2, py - r * 0.25, 0, px, py, r * 0.75); f.addColorStop(0, tint[0]); f.addColorStop(0.55, tint[1]); f.addColorStop(1, tint[2]);
      g.fillStyle = f; g.globalAlpha = 0.95; g.beginPath(); g.ellipse(px, py, r * 0.56, r * 0.46, a, 0, 7); g.fill();
    }
    g.globalAlpha = 1; g.fillStyle = '#7a2348'; g.beginPath(); g.arc(x, y, r * 0.16, 0, 7); g.fill();
    g.fillStyle = '#ffe08a'; for (let i = 0; i < 5; i++) { const a = turn + 0.6 + i * 1.2566; g.beginPath(); g.arc(x + Math.cos(a) * r * 0.32, y + Math.sin(a) * r * 0.3, r * 0.065, 0, 7); g.fill(); }
  }
}
/** 가지를 따라 꽃을 흩뿌린 자리 */
export function along(next, pts, n, spread) {
  return Array.from({ length: n }, () => { const t = next() * (pts.length - 1), i = Math.floor(t), k = t - i; const [a, b] = [pts[i], pts[Math.min(pts.length - 1, i + 1)]]; return [a[0] + (b[0] - a[0]) * k + (next() - 0.5) * spread, a[1] + (b[1] - a[1]) * k + (next() - 0.5) * spread, 0.7 + next() * 0.6]; });
}
export function lantern(g, x, y, s) {
  line(g, `M${x} ${y - 60 * s}V${y - 34 * s}`, '#14101a', 3 * s);
  glow(g, x, y, 170 * s, '#ff9a3a', 0.75);
  const f = g.createRadialGradient(x, y, 0, x, y, 34 * s); f.addColorStop(0, '#fff0b8'); f.addColorStop(0.5, '#ffb84a'); f.addColorStop(1, '#b84a1a');
  g.fillStyle = f; g.beginPath(); g.roundRect(x - 20 * s, y - 28 * s, 40 * s, 56 * s, 8 * s); g.fill();
  g.strokeStyle = '#3a130c'; g.lineWidth = 3 * s; g.stroke(); g.beginPath(); for (const k of [-8, 8]) { g.moveTo(x + k * s, y - 28 * s); g.lineTo(x + k * s, y + 28 * s); } g.lineWidth = 1.6 * s; g.stroke();
  g.fillStyle = '#241016'; g.fillRect(x - 25 * s, y - 35 * s, 50 * s, 8 * s); g.fillRect(x - 22 * s, y + 27 * s, 44 * s, 6 * s);
  line(g, `M${x} ${y + 33 * s}v${26 * s}`, '#b8302a', 5 * s);
}

/** 문 앞의 너른 돌바닥. 가운데는 캐릭터가 설 자리라 빛이 모인다 */
function floor(g, next, w, h, gx, gy, dusk) {
  const deep = h - gy;
  for (let y = gy, row = 0; y < h; row++) {
    const k = (y - gy) / deep, rh = 7 + k * 40, rw = 34 + k * 190;
    for (let x = gx - Math.ceil(gx / rw) * rw - (row % 2) * rw / 2; x < w; x += rw) {
      const v = next(); g.fillStyle = mix(mix('#252b44', dusk ? '#6a4a56' : '#46507a', v * 0.7), '#0a0c18', k * 0.35);
      g.beginPath(); g.roundRect(x + 1 + k * 2, y + 1, rw - 2 - k * 4, rh - 2 - k * 2, 2 + k * 7); g.fill();
    }
    y += rh;
  }
  spot(g, oval(gx, gy + deep * 0.62, w * 0.24, deep * 0.34), dusk ? '#ffb070' : '#9fb8f0', { alpha: 0.3, blur: 40 });
  for (const [k, a] of [[1, 0.5], [0.86, 0.32]]) { g.strokeStyle = '#d9b468'; g.globalAlpha = a; g.lineWidth = 3; g.beginPath(); g.ellipse(gx, gy + deep * 0.62, w * 0.185 * k, deep * 0.27 * k, 0, 0, 7); g.stroke(); }
  g.globalAlpha = 1;
}
/** options: w, h, moon [x, y, r], gate [x, y, 배율]. dusk이면 해가 막 진 노을 빛 */
export function night(g, { w, h, moon, gate: [gx, gy, gs], dusk = false, seed = 11, court = false }) {
  const next = random(seed), far = dusk ? '#6d4a68' : '#3a466e', land = gy - 250 * gs;
  const sky = g.createLinearGradient(0, 0, 0, land);
  for (const [t, c] of dusk ? [[0, '#141433'], [0.35, '#3a2c5c'], [0.65, '#8a4a68'], [0.88, '#e08a5c'], [1, '#ffc27a']] : [[0, '#050817'], [0.35, '#0f1a38'], [0.7, '#2a3a68'], [1, '#5a6494']]) sky.addColorStop(t, c);
  g.fillStyle = sky; g.fillRect(0, 0, w, h);
  g.fillStyle = '#e8eeff';
  for (let i = 0; i < 230; i++) { const y = next() ** 1.6 * land * 0.8; g.globalAlpha = (0.2 + next() * 0.7) * (1 - y / land); const r = 0.5 + next() ** 4 * 1.7; g.beginPath(); g.arc(next() * w, y, r, 0, 7); g.fill(); }
  g.globalAlpha = 1;
  const [mx, my, mr] = moon;
  if (dusk) { glow(g, mx, my, mr * 9, '#ffb066', 0.8); glow(g, mx, my, mr * 3, '#fff0c0', 1); g.fillStyle = '#fff3cf'; g.beginPath(); g.arc(mx, my, mr, 0, 7); g.fill(); } else {
    glow(g, mx, my, mr * 7, '#8fb0f0', 0.5); glow(g, mx, my, mr * 2.6, '#dfe8ff', 0.75);
    const f = g.createRadialGradient(mx - mr * 0.25, my - mr * 0.25, mr * 0.1, mx, my, mr); f.addColorStop(0, '#fffdf2'); f.addColorStop(0.75, '#efe9d2'); f.addColorStop(1, '#c9cbd6');
    const disc = oval(mx, my, mr); g.fillStyle = f; g.fill(disc); g.save(); g.clip(disc); g.filter = `blur(${mr * 0.07}px)`; g.fillStyle = '#9aa0b8'; g.globalAlpha = 0.42;
    for (const [a, b, r] of [[-0.35, -0.3, 0.3], [0.12, -0.42, 0.2], [0.3, 0.02, 0.27], [-0.15, 0.2, 0.22], [0.12, 0.52, 0.24], [-0.55, 0.12, 0.13]]) { g.beginPath(); g.ellipse(mx + a * mr, my + b * mr, r * mr, r * mr * 0.8, a, 0, 7); g.fill(); }
    g.restore();
  }
  // 달빛을 받은 구름
  g.save();
  for (let i = 0; i < 26; i++) {
    const cx = next() * w, cy = land * (0.12 + next() * 0.62), len = 120 + next() * 330, near = Math.max(0, 1 - Math.hypot(cx - mx, cy - my) / (w * 0.45));
    g.filter = 'blur(13px)'; g.fillStyle = dusk ? mix('#5c3a60', '#ffae78', near) : mix('#1a2548', '#a8bae4', near); g.globalAlpha = 0.16 + near * 0.26;
    for (let k = 0; k < 9; k++) { g.beginPath(); g.ellipse(cx + (next() - 0.5) * len, cy + (next() - 0.5) * 22, len * (0.12 + next() * 0.2), 5 + next() * 11, -0.04, 0, 7); g.fill(); }
  }
  g.restore();
  // 멀리 삼각산, 가운데 백악과 인왕, 앞의 숲
  mountain(g, ridge(next, w, land + 30, h * 0.33, 34, [[w * 0.2, 0.8, w * 0.12], [w * 0.33, 1, w * 0.07], [w * 0.4, 0.86, w * 0.05], [w * 0.62, 0.55, w * 0.14], [w * 0.9, 0.78, w * 0.13]]), h, mix('#2c3a66', far, dusk ? 0.6 : 0.25), far, dusk ? '#ffb27a' : '#8ea6dc');
  mist(g, next, w, land - 40, 90, dusk ? '#e09a80' : '#7384b8', 16, 0.32);
  mountain(g, ridge(next, w, land + 50, h * 0.22, 26, [[w * 0.05, 1, w * 0.12], [w * 0.5, 0.72, w * 0.1], [w * 0.75, 0.9, w * 0.09], [w, 0.7, w * 0.1]]), h, dusk ? '#2f2444' : '#18233f', dusk ? '#5a3a58' : '#2d3a60', dusk ? '#c87a68' : '#5f78b4');
  mist(g, next, w, land + 10, 70, dusk ? '#c98078' : '#5c6da0', 18, 0.35);
  // 산등성이를 타는 도성
  const wallLine = (x) => land + 26 - 58 * Math.exp(-(((x - w * 0.06) / (w * 0.1)) ** 2)) - 46 * Math.exp(-(((x - w * 0.78) / (w * 0.09)) ** 2)) + Math.sin(x / 70) * 3;
  for (let x = 0; x < w; x += 9) { g.fillStyle = dusk ? '#7a5468' : '#4a5a88'; const y = wallLine(x); g.fillRect(x, y, 7, 12); g.fillStyle = dusk ? '#c98a78' : '#8c9dca'; g.fillRect(x, y, 7, 1.6); }
  // 기와집: 먼 줄부터 그린다
  const front = gy - 96 * gs;
  for (let row = 0; row < 7; row++) {
    const t = row / 6, y = land + 46 + (front - land - 40) * t ** 1.25, size = 58 + 170 * t ** 1.35, haze = 0.62 * (1 - t) ** 1.2;
    const list = []; for (let x = -size * next(); x < w + size; x += size * (0.8 + next() * 0.45)) list.push(x);
    for (const x of list) { if (t > 0.35 && Math.abs(x - gx) < 300 * gs) continue; house(g, next, x, y + (next() - 0.5) * 14, size * (0.85 + next() * 0.35), far, haze); }
    if (row < 6) mist(g, next, w, y, 26, dusk ? '#a86a70' : '#4a5a8c', 6, 0.16);
  }
  // 앞의 성벽과 문
  const top = gy - 128 * gs;
  stones(g, next, 0, w, top, gy, far, 0.04); parapet(g, 0, w, top, 22 * gs, far, 0.04);
  gate(g, next, gx, gy, gs, far, 0.02);
  // 성 밖의 길
  const ground = g.createLinearGradient(0, gy, 0, h); ground.addColorStop(0, '#262638'); ground.addColorStop(1, '#090a14');
  g.fillStyle = ground; g.fillRect(0, gy, w, h - gy);
  spot(g, `M${gx - 60 * gs} ${gy}L${gx + 60 * gs} ${gy}L${gx + 420 * gs} ${h}L${gx - 420 * gs} ${h}Z`, '#d07a36', { alpha: 0.34, blur: 26 });
  if (court) floor(g, next, w, h, gx, gy, dusk);
  else for (let i = 0; i < 240; i++) { const y = gy + next() ** 1.4 * (h - gy), k = (y - gy) / (h - gy); g.fillStyle = next() < 0.5 ? '#3f4260' : '#12131f'; g.globalAlpha = 0.5; g.beginPath(); g.ellipse(next() * w, y, 5 + k * 26, 1.5 + k * 6, 0, 0, 7); g.fill(); }
  g.globalAlpha = 1;
  for (const s of [-1, 1]) for (const k of [150, 420, 700]) lantern(g, gx + s * k * gs, gy - 34 * gs, 0.62 * gs + (k === 150 ? 0.1 : 0));
}
/** 화면 모서리를 채우는 매화 */
export function corners(g, w, h, seed = 3, size = 17) {
  const next = random(seed);
  const a = [[w + 20, h * 0.02], [w * 0.93, h * 0.07], [w * 0.86, h * 0.08], [w * 0.8, h * 0.13], [w * 0.74, h * 0.12]], b = [[w * 0.93, h * 0.07], [w * 0.9, h * 0.17], [w * 0.85, h * 0.23]];
  const c = [[-20, h * 0.04], [w * 0.06, h * 0.1], [w * 0.13, h * 0.1], [w * 0.2, h * 0.17]], d = [[w * 0.06, h * 0.1], [w * 0.09, h * 0.2], [w * 0.07, h * 0.28]];
  const path = (p) => `M${p.map((q) => q.join(' ')).join('L')}`;
  blossoms(g, next, [[path(a), 13], [path(b), 8], [path(c), 14], [path(d), 8]], [...along(next, a, 46, h * 0.08), ...along(next, b, 26, h * 0.07), ...along(next, c, 40, h * 0.08), ...along(next, d, 22, h * 0.07)], size);
  g.save(); g.fillStyle = '#f7b8d0'; for (let i = 0; i < 46; i++) { g.globalAlpha = 0.35 + next() * 0.5; g.beginPath(); g.ellipse(next() * w, next() * h, 3 + next() * 5, 2 + next() * 3, next() * 7, 0, 7); g.fill(); } g.restore();
}
export function finish(g, w, h, dark = 0.6, rough = 0.1) {
  const v = g.createRadialGradient(w / 2, h * 0.46, h * 0.35, w / 2, h * 0.5, w * 0.68); v.addColorStop(0, 'rgba(4,5,14,0)'); v.addColorStop(1, `rgba(4,5,14,${dark})`);
  g.fillStyle = v; g.fillRect(0, 0, w, h);
  if (rough) grain(g, w, h, rough);
}
