/** 첫 화면 그림(배경, 직업 일러스트, 로고)이 함께 쓰는 붓. 빛은 오른쪽 위의 달에서 온다. */
export const P = (d) => (d instanceof Path2D ? d : new Path2D(d));
export const moved = (d, x, y) => { const p = new Path2D(); p.addPath(P(d), new DOMMatrix([1, 0, 0, 1, x, y])); return p; };
export function random(seed) {
  let a = seed;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
/** 모양의 바깥을 덮는 길. 밀어서 채우면 안쪽 가장자리에만 그늘이나 빛이 남는다 */
const around = (d, x, y) => { const p = new Path2D(); p.rect(-4000, -4000, 9000, 9000); p.addPath(P(d), new DOMMatrix([1, 0, 0, 1, x, y])); return p; };

/**
 * 부피가 있는 조각 하나를 그린다. tone은 [밝은 쪽, 바탕, 그늘], folds는 옷 주름.
 * rim은 달빛이 닿는 가장자리의 색, size는 조각의 크기에 맞춘 그늘의 너비
 */
export function piece(g, d, tone, { folds = [], rim = '#bcd0f2', rimAlpha = 0.75, size = 30, line = '#0a0b14', lineWidth = 3, box = [0, 0, 1000, 1400], fold = 1, warm = 0 } = {}) {
  const path = P(d);
  g.save();
  const fill = g.createLinearGradient(box[2], box[1], box[0], box[3]);
  fill.addColorStop(0, tone[0]); fill.addColorStop(0.45, tone[1]); fill.addColorStop(1, tone[2]);
  g.fillStyle = fill;
  g.fill(path);
  g.clip(path);
  g.filter = `blur(${size * 0.55}px)`;
  g.globalAlpha = 0.85;
  g.fillStyle = tone[2];
  g.fill(around(path, size, -size * 0.5), 'evenodd');
  g.filter = `blur(${size * 0.35}px)`;
  g.globalAlpha = 0.5;
  g.fillStyle = tone[0];
  g.fill(around(path, -size * 0.7, size * 0.35), 'evenodd');
  if (warm) {
    g.globalAlpha = warm; g.fillStyle = '#ff9a4a'; g.filter = `blur(${size * 0.16}px)`;
    g.fill(around(path, size * 0.16, -size * 0.05), 'evenodd');
  }
  for (const f of folds) {
    const [line2, w = 14] = Array.isArray(f) ? f : [f];
    g.lineCap = 'round';
    g.filter = `blur(${w * 0.4}px)`; g.globalAlpha = 0.75 * fold; g.strokeStyle = tone[2]; g.lineWidth = w; g.stroke(P(line2));
    g.filter = `blur(${w * 0.22}px)`; g.globalAlpha = 0.55 * fold; g.strokeStyle = tone[0]; g.lineWidth = w * 0.38; g.stroke(moved(line2, w * 0.6, -w * 0.1));
    g.filter = 'none'; g.globalAlpha = 0.6 * fold; g.strokeStyle = line; g.lineWidth = Math.max(1.4, w * 0.13); g.stroke(P(line2));
  }
  g.filter = 'blur(1.6px)';
  g.globalAlpha = rimAlpha;
  g.fillStyle = rim;
  g.fill(around(path, -4.5, 2.5), 'evenodd');
  g.restore();
  if (lineWidth) { g.save(); g.lineJoin = 'round'; g.strokeStyle = line; g.lineWidth = lineWidth; g.globalAlpha = 0.9; g.stroke(path); g.restore(); }
}
export function line(g, d, color, width, { alpha = 1, blur = 0, cap = 'round' } = {}) {
  g.save(); g.globalAlpha = alpha; g.filter = blur ? `blur(${blur}px)` : 'none'; g.strokeStyle = color; g.lineWidth = width; g.lineCap = cap; g.lineJoin = 'round'; g.stroke(P(d)); g.restore();
}
export function spot(g, d, color, { alpha = 1, blur = 0, mode = 'source-over' } = {}) {
  g.save(); g.globalCompositeOperation = mode; g.globalAlpha = alpha; g.filter = blur ? `blur(${blur}px)` : 'none'; g.fillStyle = color; g.fill(P(d)); g.restore();
}
export const oval = (x, y, rx, ry = rx, a = 0) => { const p = new Path2D(); p.ellipse(x, y, rx, ry, a, 0, 7); return p; };
export function glow(g, x, y, r, color, alpha = 1) {
  g.save(); g.globalCompositeOperation = 'screen'; g.globalAlpha = alpha;
  const f = g.createRadialGradient(x, y, 0, x, y, r); f.addColorStop(0, color); f.addColorStop(0.35, `${color}66`); f.addColorStop(1, `${color}00`);
  g.fillStyle = f; g.fillRect(x - r, y - r, r * 2, r * 2); g.restore();
}
/** 붓 자국과 종이결. 이미 칠한 곳에만 얹는다 */
export function grain(g, w, h, amount, seed = 5) {
  const c = new OffscreenCanvas(w, h), n = c.getContext('2d'), next = random(seed);
  const small = new OffscreenCanvas(Math.ceil(w / 2), Math.ceil(h / 2)), s = small.getContext('2d'), data = s.createImageData(small.width, small.height);
  for (let i = 0; i < data.data.length; i += 4) { const v = next() * 255; data.data[i] = data.data[i + 1] = data.data[i + 2] = v; data.data[i + 3] = 255; }
  s.putImageData(data, 0, 0);
  n.drawImage(small, 0, 0, w, h);
  g.save(); g.globalCompositeOperation = 'overlay'; g.globalAlpha = amount;
  // 투명한 곳에는 남지 않게 원래 그림의 모양으로 자른다
  const cut = new OffscreenCanvas(w, h), k = cut.getContext('2d'); k.drawImage(g.canvas, 0, 0); k.globalCompositeOperation = 'source-in'; k.drawImage(c, 0, 0);
  g.drawImage(cut, 0, 0); g.restore();
}
