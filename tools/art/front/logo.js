import { line, random, spot } from './brush.js';

/** 붓 자국이 있는 글씨. 먹이 모자라 갈라진 결을 글자 안에 낸다 */
function brushed(text, size, seed, tone) {
  const c = document.createElement('canvas'), g = c.getContext('2d');
  g.font = `${size}px Brush`;
  const w = Math.ceil(g.measureText(text).width + size * 0.7), h = Math.ceil(size * 1.5);
  c.width = w; c.height = h;
  g.font = `${size}px Brush`; g.textBaseline = 'alphabetic';
  g.setTransform(1, 0, -0.13, 1, size * 0.32, 0);
  const f = g.createLinearGradient(0, size * 0.3, 0, size * 1.2); tone.forEach((t, i) => f.addColorStop(i / (tone.length - 1), t));
  g.fillStyle = f; g.fillText(text, 0, size * 1.08);
  g.globalCompositeOperation = 'destination-out';
  const next = random(seed);
  g.setTransform(1, 0, 0, 1, 0, 0);
  for (let i = 0; i < w * 0.9; i++) { const x = next() * w, y = size * (0.25 + next() * 0.95), l = size * (0.03 + next() * 0.22); g.globalAlpha = 0.25 + next() * 0.6; g.lineWidth = 0.5 + next() * size * 0.009; g.beginPath(); g.moveTo(x, y); g.lineTo(x + l, y - l * 0.32); g.stroke(); }
  return c;
}
/** 1000×420 안에 그린다 */
export function logo(g) {
  const next = random(21);
  // 글씨 뒤에 번진 먹
  g.save(); g.filter = 'blur(26px)'; g.fillStyle = '#05060f';
  for (let i = 0; i < 30; i++) { g.globalAlpha = 0.35; g.beginPath(); g.ellipse(110 + next() * 780, 150 + next() * 170, 70 + next() * 90, 26 + next() * 40, -0.08, 0, 7); g.fill(); }
  g.restore();
  // 붉은 해를 그린 한 획
  g.save(); g.translate(560, 190); g.rotate(-0.15);
  for (let i = 0; i < 46; i++) { const r = 128 + i * 0.95 + next() * 3, a = Math.PI * (1.02 + next() * 0.08), b = Math.PI * (1.9 + next() * 0.14); g.strokeStyle = i % 3 ? '#a81d20' : '#d8342e'; g.globalAlpha = 0.35 + next() * 0.45; g.lineWidth = 0.8 + next() * 2; g.beginPath(); g.ellipse(0, 0, r * 1.25, r, 0, a, b); g.stroke(); }
  g.restore();
  const small = brushed('PROJECT', 92, 4, ['#fffaf0', '#d9cdb4']), big = brushed('CHOSUN RPG', 158, 8, ['#fffdf6', '#efe3c8', '#c9b48c']);
  const put = (c, x, y, w, turn) => { g.save(); g.translate(x, y); g.rotate(turn); g.shadowColor = 'rgba(0,0,0,.85)'; g.shadowBlur = 12; g.shadowOffsetY = 6; g.drawImage(c, -w / 2, 0, w, c.height * w / c.width); g.restore(); };
  put(small, 470, 34, 430, -0.05); put(big, 490, 118, 900, -0.05);
  // 밑줄로 그은 붉은 획
  for (let i = 0; i < 34; i++) { const y = 322 + (next() - 0.5) * 20, x = 190 + next() * 50; line(g, `M${x} ${y + 14}Q${450 + next() * 60} ${y - 12} ${640 + next() * 170} ${y - 30}`, i % 3 ? '#b3201f' : '#e0402f', 1 + next() * 3, { alpha: 0.75 }); }
  // 인장
  g.save(); g.translate(906, 88); g.rotate(0.05);
  spot(g, 'M-34 -52Q0 -58 36 -50Q40 0 35 54Q0 58 -36 52Q-40 0 -34 -52Z', '#a51d1c');
  g.fillStyle = '#ffeedd'; g.font = '48px Seal'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('朝', 0, -23); g.fillText('鮮', 0, 25);
  g.strokeStyle = '#ffd9c4'; g.globalAlpha = 0.6; g.lineWidth = 2; g.strokeRect(-29, -46, 58, 92);
  g.restore();
}
