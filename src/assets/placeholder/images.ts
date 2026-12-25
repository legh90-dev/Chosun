import { TILE_H, TILE_W } from '../../systems/iso';
import { seededRandom } from '../../systems/math';

type Ctx = CanvasRenderingContext2D;

function diamond(c: Ctx, fill: string): void {
  // 타일 사이로 배경이 비치지 않게 1px 넉넉히 칠한다.
  c.beginPath();
  c.moveTo(TILE_W / 2, -1);
  c.lineTo(TILE_W + 2, TILE_H / 2);
  c.lineTo(TILE_W / 2, TILE_H + 1);
  c.lineTo(-2, TILE_H / 2);
  c.closePath();
  c.fillStyle = fill;
  c.fill();
  c.clip();
}

function specks(c: Ctx, seed: number, count: number, colors: string[], draw: (x: number, y: number) => void): void {
  const r = seededRandom(seed);
  for (let i = 0; i < count; i++) {
    c.strokeStyle = c.fillStyle = colors[Math.floor(r() * colors.length)];
    draw(r() * TILE_W, r() * TILE_H);
  }
}

const grass = (seed: number, base: string, flowers: boolean) => (c: Ctx) => {
  diamond(c, base);
  c.lineWidth = 1.5;
  specks(c, seed, 26, ['#56763b', '#6c8f49', '#4a6834'], (x, y) => {
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x + 1.5, y - 5);
    c.stroke();
  });
  if (flowers) specks(c, seed + 9, 4, ['#f0e6c8', '#d98cab'], (x, y) => c.fillRect(x, y, 3, 2.5));
};

const path = (c: Ctx) => {
  diamond(c, '#a48a5e');
  specks(c, 5, 22, ['#b59b6e', '#8f764d', '#97805a'], (x, y) => {
    c.beginPath();
    c.ellipse(x, y, 4, 1.8, 0, 0, 7);
    c.fill();
  });
};

const water = (c: Ctx) => {
  diamond(c, '#3a6f86');
  c.lineWidth = 1.6;
  specks(c, 7, 9, ['#5b93a6', '#7fb2bd'], (x, y) => {
    c.beginPath();
    c.moveTo(x, y);
    c.quadraticCurveTo(x + 7, y - 3, x + 14, y);
    c.stroke();
  });
};

const bridge = (c: Ctx) => {
  diamond(c, '#8d8a80');
  specks(c, 11, 12, ['#a5a297', '#77746b', '#98958a'], (x, y) => {
    c.beginPath();
    c.ellipse(x, y, 11, 5, 0, 0, 7);
    c.fill();
  });
};

function blob(c: Ctx, x: number, y: number, rx: number, ry: number, fill: string): void {
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  c.fillStyle = fill;
  c.fill();
}

function shadow(c: Ctx, x: number, y: number, rx: number): void {
  blob(c, x, y, rx, rx * 0.45, 'rgba(10,20,10,.32)');
}

// 소나무 128x176, 밑동 (64, 160)
const pine = (c: Ctx) => {
  shadow(c, 64, 160, 34);
  c.strokeStyle = '#6d4127';
  c.lineCap = 'round';
  c.lineWidth = 12;
  c.beginPath();
  c.moveTo(64, 158);
  c.bezierCurveTo(52, 130, 78, 108, 62, 60);
  c.stroke();
  c.lineWidth = 6;
  c.beginPath();
  c.moveTo(66, 108);
  c.lineTo(94, 88);
  c.moveTo(66, 98);
  c.lineTo(36, 82);
  c.stroke();
  for (const [x, y, rx] of [[34, 78, 30], [94, 82, 30], [64, 52, 40], [58, 28, 28]]) {
    blob(c, x, y + 5, rx, rx * 0.46, '#1f3a27');
    blob(c, x, y, rx, rx * 0.44, '#2f5537');
    blob(c, x - rx * 0.2, y - 4, rx * 0.6, rx * 0.22, '#43704a');
  }
};

// 단풍나무 128x160, 밑동 (64, 146)
const maple = (c: Ctx) => {
  shadow(c, 64, 146, 32);
  c.strokeStyle = '#59402c';
  c.lineCap = 'round';
  c.lineWidth = 11;
  c.beginPath();
  c.moveTo(64, 144);
  c.lineTo(63, 80);
  c.stroke();
  for (const [x, y, r] of [[36, 72, 26], [92, 74, 26], [64, 84, 28], [64, 46, 36]]) {
    blob(c, x, y + 4, r, r * 0.85, '#7e3420');
    blob(c, x, y, r, r * 0.8, '#ac4f2a');
    blob(c, x - r * 0.25, y - r * 0.3, r * 0.5, r * 0.35, '#cd7236');
  }
};

// 바위 96x72, 바닥 중심 (48, 52)
const rock = (c: Ctx) => {
  shadow(c, 48, 54, 40);
  const poly = (pts: number[], fill: string) => {
    c.beginPath();
    c.moveTo(pts[0], pts[1]);
    for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
    c.closePath();
    c.fillStyle = fill;
    c.fill();
  };
  poly([12, 54, 18, 28, 40, 10, 66, 14, 84, 34, 82, 56, 48, 68], '#6d6f70');
  poly([18, 28, 40, 10, 66, 14, 56, 32, 32, 36], '#9a9c99');
  poly([66, 14, 84, 34, 82, 56, 58, 60, 56, 32], '#55585b');
};

// 장승 64x144, 밑동 (32, 132)
const jangseung = (c: Ctx) => {
  shadow(c, 32, 132, 20);
  c.fillStyle = '#86562f';
  c.fillRect(20, 30, 24, 102);
  c.fillStyle = '#6a4023';
  c.fillRect(37, 30, 7, 102);
  c.fillStyle = '#1e1b1d';
  c.fillRect(12, 24, 40, 8);
  c.fillRect(19, 10, 26, 15);
  blob(c, 25, 46, 5.5, 5, '#f1e7cd');
  blob(c, 39, 46, 5.5, 5, '#f1e7cd');
  blob(c, 26, 47, 2.4, 2.4, '#1e1b1d');
  blob(c, 38, 47, 2.4, 2.4, '#1e1b1d');
  blob(c, 32, 57, 5, 6, '#a5683a');
  c.fillStyle = '#9c2f2c';
  c.fillRect(23, 67, 18, 9);
  c.fillStyle = '#f1e7cd';
  for (let i = 0; i < 4; i++) c.fillRect(24.5 + i * 4.3, 68, 3, 4);
  c.fillStyle = '#e9dcba';
  c.fillRect(25, 84, 13, 40);
  c.strokeStyle = '#2a2320';
  c.lineWidth = 2;
  for (let i = 0; i < 4; i++) c.strokeRect(28.5, 88 + i * 9, 6, 5);
};

const arrow = (color: string, glow: string | null) => (c: Ctx) => {
  if (glow) {
    const g = c.createLinearGradient(0, 0, 64, 0);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, glow);
    c.fillStyle = g;
    c.beginPath();
    c.ellipse(34, 8, 30, 7, 0, 0, 7);
    c.fill();
  }
  c.fillStyle = color;
  c.fillRect(12, 7, 42, 2.4);
  c.beginPath();
  c.moveTo(63, 8);
  c.lineTo(52, 3.5);
  c.lineTo(52, 12.5);
  c.fill();
  c.fillStyle = '#c8433c';
  c.fillRect(10, 4, 9, 3);
  c.fillRect(10, 9.4, 9, 3);
};

const ghostFire = (c: Ctx) => {
  const g = c.createRadialGradient(20, 20, 2, 20, 20, 20);
  g.addColorStop(0, '#f0fdff');
  g.addColorStop(0.35, '#7fd8ff');
  g.addColorStop(1, 'rgba(40,90,220,0)');
  c.fillStyle = g;
  c.fillRect(0, 0, 40, 40);
};

// 엽전
const coin = (c: Ctx) => {
  blob(c, 12, 12, 11, 11, '#7d5a14');
  blob(c, 12, 11, 10, 10, '#e8bb3f');
  c.fillStyle = '#7d5a14';
  c.fillRect(8.5, 7.5, 7, 7);
};

const expOrb = (c: Ctx) => {
  const g = c.createRadialGradient(12, 12, 1, 12, 12, 12);
  g.addColorStop(0, '#ffffff');
  g.addColorStop(0.4, '#9cf07c');
  g.addColorStop(1, 'rgba(70,190,70,0)');
  c.fillStyle = g;
  c.fillRect(0, 0, 24, 24);
};

const actorShadow = (c: Ctx) => blob(c, 28, 13, 26, 11, 'rgba(8,16,8,.36)');

const tuft = (w: number, h: number, color: string) => (c: Ctx) => {
  c.strokeStyle = color;
  c.lineWidth = 3;
  for (let i = -3; i <= 3; i++) {
    c.beginPath();
    c.moveTo(w / 2 + i * 2, h - 6);
    c.lineTo(w / 2 + (i * w) / 8, h * (0.2 + Math.abs(i) * 0.1));
    c.stroke();
  }
};

/** 3x3 타일 크기의 건물 자리 */
const building = (w: number, h: number, foot: number) => (c: Ctx) => {
  const face = (pts: number[], fill: string) => {
    c.beginPath();
    for (let i = 0; i < pts.length; i += 2) c.lineTo(w / 2 + pts[i], foot + pts[i + 1]);
    c.fillStyle = fill;
    c.fill();
  };
  void h;
  face([-144, 0, 0, 72, 0, -40, -144, -110], '#8a7355');
  face([144, 0, 0, 72, 0, -40, 144, -110], '#6b5842');
  face([-170, -100, 0, -15, 170, -100, 0, -190], '#474b52');
};

const radial = (c: Ctx, r: number, squash: number, stops: [number, string][]) => {
  c.save();
  c.scale(1, squash);
  const g = c.createRadialGradient(r, r, 0, r, r, r);
  for (const [at, color] of stops) g.addColorStop(at, color);
  c.fillStyle = g;
  c.fillRect(0, 0, r * 2, r * 2);
  c.restore();
};
const softGlow = (c: Ctx) => radial(c, 32, 1, [[0, 'rgba(255,255,255,1)'], [1, 'rgba(255,255,255,0)']]);
const spark = (c: Ctx) => {
  c.fillStyle = '#ffffff';
  c.fillRect(2, 4, 36, 2);
};
const ring = (c: Ctx) => {
  const { width: w, height: h } = c.canvas;
  c.strokeStyle = '#ffe2a0';
  c.lineWidth = 3;
  c.beginPath();
  c.ellipse(w / 2, h / 2, w / 2 - 4, h / 2 - 3, 0, 0, 7);
  c.stroke();
};
const burst = (c: Ctx) => {
  const r = c.canvas.width / 2;
  c.strokeStyle = '#fff2c8';
  c.lineWidth = 3;
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    c.beginPath();
    c.moveTo(r + Math.cos(a) * r * 0.2, r + Math.sin(a) * r * 0.2);
    c.lineTo(r + Math.cos(a) * r * 0.85, r + Math.sin(a) * r * 0.85);
    c.stroke();
  }
};
const pillar = (c: Ctx) => {
  const { width: w, height: h } = c.canvas;
  const g = c.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, 'rgba(255,230,160,0)');
  g.addColorStop(1, 'rgba(255,230,160,.6)');
  c.fillStyle = g;
  c.fillRect(w * 0.25, 0, w * 0.5, h);
};
const leaf = (c: Ctx) => blob(c, 8, 6, 6, 3, '#c0632e');
const panel = (w: number, h: number) => (c: Ctx) => {
  c.fillStyle = 'rgba(20,17,16,.8)';
  c.fillRect(2, 2, w - 4, h - 4);
  c.strokeStyle = '#b08d4f';
  c.lineWidth = 2;
  c.strokeRect(2, 2, w - 4, h - 4);
};
const disc = (size: number, color: string) => (c: Ctx) => {
  blob(c, size / 2, size / 2, size / 2 - 3, size / 2 - 3, color);
  c.strokeStyle = '#b08d4f';
  c.lineWidth = 4;
  c.stroke();
};

const rail = (c: Ctx) => {
  c.strokeStyle = '#6e4a2c';
  c.lineWidth = 5;
  c.beginPath();
  c.moveTo(56, 14);
  c.lineTo(8, 38);
  c.moveTo(56, 14);
  c.lineTo(56, 38);
  c.moveTo(8, 38);
  c.lineTo(8, 62);
  c.stroke();
};

export const draw = {
  white: (c: Ctx) => {
    c.fillStyle = '#fff';
    c.fillRect(0, 0, 4, 4);
  },
  tuft, building, rail, softGlow, spark, ring, burst, pillar, leaf, panel, disc,
  grass0: grass(1, '#5f8140', false),
  grass1: grass(2, '#5b7c3e', false),
  grass2: grass(3, '#628442', true),
  path, water, bridge, pine, maple, rock, jangseung,
  arrow: arrow('#e9d9ae', null),
  piercingArrow: arrow('#fff3c0', 'rgba(255,196,64,.85)'),
  ghostFire, coin, expOrb, actorShadow,
};
