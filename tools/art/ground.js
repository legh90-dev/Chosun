/** 맵 데이터에서 사냥터의 지면 전체를 한 장으로 그린 뒤 조각으로 나눈다. 맵을 바꾸면 다시 만들어야 한다 */
import { GROUND_CHUNK as K, groundChunkKey } from '/src/assets/manifest/environment.ts';
import { createPlaceMap, footprint, isBuilding } from '/src/data/gameMap.ts';
import { ellipse, lerp, mix3, poly, rng, smooth, stroke, vol, sin, cos, PI, abs, max, min } from './paint.js';

const W = K.width * K.columns, H = K.height * K.rows;
const N = 256, lattice = (() => { const r = rng(99); return Float32Array.from({ length: N * N }, r); })();
const sstep = (a, b, v) => { const t = max(0, min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
function noise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y); let fx = x - xi, fy = y - yi; fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
  const a = (yi & 255) * N, b = ((yi + 1) & 255) * N, c = xi & 255, d = (xi + 1) & 255;
  return lerp(lerp(lattice[a + c], lattice[a + d], fx), lerp(lattice[b + c], lattice[b + d], fx), fy);
}
const fbm = (x, y) => noise(x, y) * 0.55 + noise(x * 2.1 + 9, y * 2.1 + 5) * 0.3 + noise(x * 4.3 + 3, y * 4.3 + 17) * 0.15;

/**
 * 사냥터별 색. grass는 어두운 풀과 밝은 풀, dry는 마른 풀, shadow는 그늘진 풀, path는 길의 어두운 색과 밝은 색,
 * water는 얕은 물과 깊은 물, blade는 풀잎의 색, leaf는 바닥에 흩어진 잎이나 재의 색과 수다.
 * paving이면 길을 돌로 깔고, light는 전체 밝기다.
 */
const PALETTES = {
  forest: { grass: [[52, 72, 34], [98, 112, 46]], dry: [128, 116, 60], shadow: [32, 50, 30], path: [[98, 76, 48], [158, 128, 84]], water: [[74, 96, 78], [22, 58, 70]], blade: [[44, 62, 26], [150, 160, 74]], leaf: null, light: 1 },
  field: { grass: [[96, 98, 42], [148, 140, 66]], dry: [182, 158, 88], shadow: [66, 72, 34], path: [[108, 84, 58], [172, 142, 102]], water: [[74, 96, 78], [22, 58, 70]], blade: [[84, 84, 34], [206, 188, 98]], leaf: null, light: 1.02 },
  valley: { grass: [[36, 74, 56], [78, 118, 76]], dry: [112, 128, 92], shadow: [22, 46, 44], path: [[92, 88, 66], [150, 146, 112]], water: [[70, 116, 104], [14, 66, 82]], blade: [[30, 66, 46], [128, 172, 112]], leaf: null, light: 0.98 },
  blackwood: { grass: [[34, 42, 38], [62, 74, 56]], dry: [84, 80, 66], shadow: [18, 24, 28], path: [[62, 52, 48], [112, 98, 82]], water: [[50, 72, 78], [12, 34, 48]], blade: [[28, 38, 34], [104, 118, 86]], leaf: [['#2c2830', '#4a3a3c', '#5d4a3a'], 5200], light: 0.9 },
  stronghold: { grass: [[70, 66, 40], [108, 98, 56]], dry: [132, 108, 70], shadow: [44, 42, 32], path: [[104, 78, 52], [162, 128, 88]], water: [[74, 96, 78], [22, 58, 70]], blade: [[62, 58, 30], [150, 136, 74]], leaf: [['#2a2420', '#5a4a3a', '#8a6a42'], 2600], light: 0.94 },
  coast: { grass: [[118, 112, 74], [168, 156, 108]], dry: [198, 180, 128], shadow: [82, 88, 58], path: [[142, 118, 82], [200, 176, 130]], water: [[86, 142, 146], [18, 70, 104]], blade: [[80, 90, 46], [186, 178, 108]], leaf: [['#2c2826', '#4a4440', '#6a5a4a'], 2800], light: 0.98 },
  graves: { grass: [[44, 50, 42], [82, 84, 60]], dry: [106, 98, 70], shadow: [26, 32, 38], path: [[78, 70, 62], [126, 114, 98]], water: [[50, 72, 78], [12, 34, 48]], blade: [[36, 44, 36], [138, 134, 96]], leaf: [['#3a3432', '#5a5048', '#7a6e5c'], 3000], light: 0.88 },
  wraithvale: { grass: [[30, 50, 44], [58, 88, 64]], dry: [88, 100, 68], shadow: [16, 32, 34], path: [[72, 74, 58], [118, 120, 92]], water: [[96, 168, 92], [18, 74, 58]], blade: [[24, 48, 38], [112, 160, 98]], leaf: [['#2a3428', '#4a5a3c', '#3a4a4a'], 1800], light: 0.86 },
  ghostwood: { grass: [[46, 36, 50], [80, 62, 74]], dry: [106, 76, 78], shadow: [26, 20, 36], path: [[80, 62, 60], [128, 104, 94]], water: [[70, 60, 96], [22, 18, 52]], blade: [[42, 30, 48], [146, 104, 120]], leaf: [['#5a1a24', '#8a2c34', '#4a2a4a'], 5200], light: 0.86 },
  cheongun: { grass: [[62, 84, 38], [112, 128, 54]], dry: [146, 134, 76], shadow: [38, 58, 34], path: [[126, 104, 74], [180, 154, 112]], water: [[78, 110, 98], [24, 70, 90]], blade: [[52, 72, 30], [166, 174, 88]], leaf: [['#e8a8b8', '#f4ccd6', '#d98a9c'], 2600], light: 1.04, paving: true },
  jongno: { grass: [[104, 94, 58], [142, 124, 80]], dry: [170, 146, 102], shadow: [76, 70, 44], path: [[136, 112, 80], [190, 164, 124]], water: [[84, 104, 92], [34, 64, 74]], blade: [[70, 78, 38], [170, 168, 96]], leaf: [['#7a6a48', '#a08a5c', '#5e5238'], 1400], light: 1.03 },
  sungnyemun: { grass: [[70, 84, 42], [118, 128, 62]], dry: [156, 140, 86], shadow: [46, 60, 36], path: [[132, 108, 76], [186, 160, 118]], water: [[78, 104, 88], [28, 66, 76]], blade: [[56, 74, 32], [168, 172, 92]], leaf: [['#7a6a48', '#a08a5c', '#5e5238'], 1200], light: 1.03, paving: true },
  hangang: { grass: [[78, 88, 46], [128, 130, 70]], dry: [178, 158, 108], shadow: [54, 64, 40], path: [[150, 126, 88], [204, 180, 136]], water: [[92, 134, 132], [22, 74, 98]], blade: [[62, 80, 36], [178, 176, 100]], leaf: [['#8a7a54', '#b09a68', '#6a5c40'], 1000], light: 1.04 },
  yukjo: { grass: [[84, 86, 50], [130, 122, 74]], dry: [168, 148, 104], shadow: [58, 62, 42], path: [[146, 124, 92], [198, 174, 134]], water: [[78, 104, 88], [28, 66, 76]], blade: [[62, 76, 36], [170, 168, 98]], leaf: [['#7a6a48', '#a08a5c', '#5e5238'], 900], light: 1.04, paving: true },
  hunryeon: { grass: [[72, 84, 42], [120, 126, 62]], dry: [164, 144, 92], shadow: [48, 60, 36], path: [[142, 114, 78], [196, 166, 120]], water: [[78, 104, 88], [28, 66, 76]], blade: [[56, 74, 32], [168, 170, 92]], leaf: [['#7a6a48', '#a08a5c', '#5e5238'], 1200], light: 1.03, paving: true },
  hellgate: { grass: [[42, 28, 28], [78, 48, 44]], dry: [104, 62, 48], shadow: [22, 14, 18], path: [[90, 78, 76], [138, 122, 116]], water: [[200, 80, 24], [120, 24, 14]], blade: [[40, 22, 22], [130, 70, 54]], leaf: [['#141012', '#3a2a28', '#c8502a'], 4200], light: 0.86, paving: true },
};

export async function build(zone) {
  const map = createPlaceMap(zone, 'forest'), S = map.size, T = PALETTES[zone], stones = map.town?.terrain.paved ?? [];
  // 마을은 광장과 큰길에만 돌을 깔고 나머지 길은 흙길로 둔다
  const paved = (x, y) => T.paving && (!stones.length || stones.some(([x0, y0, x1, y1]) => x > x0 - 0.2 && x < x1 + 1.2 && y > y0 - 0.2 && y < y1 + 1.2));
  const mask = (types) => { const m = Float32Array.from(map.ground, (t) => (types.includes(t) ? 1 : 0)); return (x, y) => { // 타일 중심 사이를 보간해 매끈한 경계를 만든다
    x = max(0, min(S - 1.001, x - 0.5)); y = max(0, min(S - 1.001, y - 0.5)); const i = x | 0, j = y | 0, fx = x - i, fy = y - j;
    return lerp(lerp(m[j * S + i], m[j * S + i + 1], fx), lerp(m[(j + 1) * S + i], m[(j + 1) * S + i + 1], fx), fy); }; };
  // 물은 다리 아래로도 흐르고, 길은 다리에서 끊기지 않는다
  const water = mask(['water', 'bridge', 'ford']), path = mask(['path', 'bridge', 'ford']);
  const big = Object.assign(document.createElement('canvas'), { width: W, height: H }), g = big.getContext('2d');
  const img = g.createImageData(W, H), px = img.data;
  const build3 = map.props.filter((p) => isBuilding(p.type) && p.type !== 'naruboat' && p.type !== 'dotbae').map((p) => ({ x: p.tx + 0.5, y: p.ty + 0.5, half: footprint(p.type) }));
  let o = 0;
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++, o += 4) {
    const wx = i + K.x, wy = j + K.y, gx = (wx / 48 + wy / 24) / 2, gy = (wy / 24 - wx / 48) / 2;
    const out = max(-gx, -gy, gx - S, gy - S);
    px[o + 3] = 255;
    if (out > 3.5) { px[o] = 9; px[o + 1] = 15; px[o + 2] = 13; continue; }
    const n1 = fbm(gx * 0.32, gy * 0.32), n2 = fbm(gx * 1.4 + 40, gy * 1.4), fine = noise(i * 0.42, j * 0.8), wob = (n2 - 0.5) * 0.75;
    let c = mix3(T.grass[0], T.grass[1], sstep(0.3, 0.7, n1)); c = mix3(c, T.dry, sstep(0.56, 0.78, n2) * 0.5); c = mix3(c, T.shadow, sstep(0.5, 0.25, fbm(gx * 0.7 + 90, gy * 0.7)) * 0.65);
    let shade = 0.84 + fine * 0.32;
    const w = water(gx + wob, gy + wob * 0.6), p = path(gx + wob * 0.9, gy - wob * 0.7);
    for (const b of build3) { const d = max(abs(gx - b.x) - b.half[0], abs(gy - b.y) - b.half[1]) + 1; c = mix3(c, [116, 94, 64], sstep(2.7, 1.7, d + wob) * 0.8); }
    if (p > 0.12) { const e = sstep(0.28, 0.62, p); c = mix3(c, mix3(T.path[0], T.path[1], sstep(0.25, 0.75, n2) * 0.7 + fine * 0.3), e); if (p > 0.5 && paved(gx, gy)) { // 어긋나게 깐 네모난 박석
      const v = gy * 1.25, row = Math.floor(v), u = gx * 1.25 + (row & 1) * 0.5, col = Math.floor(u), jx = min(u - col, 1 - u + col), jy = min(v - row, 1 - v + row), gap = min(jx, jy), tone = noise(col * 7.3 + 11, row * 5.1 + 3), lost = noise(col * 3.7 + 50, row * 4.9 + 70);
      if (lost > 0.24) { c = mix3(c, T.path[1], 0.25 + tone * 0.35); shade *= 0.84 + tone * 0.3; if (gap < 0.05) { c = mix3(c, [52, 48, 36], 0.75); } else if (gap < 0.09) shade *= 1.1; } else c = mix3(c, T.grass[0], 0.55);
    } c = mix3(c, [66, 56, 34], sstep(0.16, 0.36, p) * (1 - e) * 0.6); if (p > 0.6 && !paved(gx, gy)) shade *= 1 - 0.1 * abs(sin(gx * 9 + n1 * 14)); }
    if (w > 0.1) {
      c = mix3(c, [70, 58, 40], sstep(0.14, 0.42, w));
      if (w > 0.46) {
        const d = sstep(0.46, 0.98, w), rip = noise(i * 0.045 + n2 * 3, j * 0.17 + n1 * 5);
        c = mix3(T.water[0], T.water[1], d); c = mix3(c, [134, 186, 186], sstep(0.68, 0.84, rip) * 0.42); c = mix3(c, [210, 226, 212], sstep(0.535, 0.47, w) * sstep(0.35, 0.65, noise(i * 0.12, j * 0.2)) * 0.75);
        shade = 0.92 + fine * 0.14;
      }
    }
    const f = sstep(3.3, -0.6, out) * shade * (0.86 + n1 * 0.3) * T.light;
    px[o] = c[0] * f + 9 * (1 - f); px[o + 1] = c[1] * f + 15 * (1 - f); px[o + 2] = c[2] * f + 13 * (1 - f);
  }
  g.putImageData(img, 0, 0);
  g.translate(-K.x, -K.y);
  const I = (x, y) => [(x - y) * 48, (x + y) * 24], r = rng(5);
  const dab = (x, y) => { const [sx, sy] = I(x, y); return px[(((sy - K.y) | 0) * W + ((sx - K.x) | 0)) * 4 + 1]; };

  // 물체 아래 깔리는 부드러운 그늘
  for (const p of map.props) {
    if (p.type === 'rail') continue;
    const [x, y] = I(p.tx + 0.5, p.ty + 0.5), R = { pine: 74, maple: 78, oak: 88, cliff: 120, pavilion: 230, ruin: 220, hut: 210, tent: 180, watchtower: 150, hellGate: 230, boat: 110, spiritTree: 90, palisade: 52, pagoda: 84, well: 62, tomb: 66, dojang: 300, smithy: 300, store: 300, warehouse: 300, inn: 300, station: 300, stall: 170, thatch: 210, cherry: 84, bellTower: 330, giwa: 300, choga: 210, booth: 170, hangFish: 180, hangGoods: 180, hangCloth: 180, hangArms: 180, hangPaper: 180, hangGrain: 180, hangShut: 180, hangBack: 180, sideOpen: 180, sideShut: 180, matGreens: 50, matFish: 50, matPots: 50, sacks: 50, board: 80, cart: 84, lamp: 22, yeokgwan: 300, gotgan: 300, dajang: 300, cheong: 300, sacheong: 300, gwanmun: 180, seong: 190, sungnyemun: 420, gwanghwamun: 420, jeongak: 380, gungdam: 110, damx: 100, damy: 100, naruboat: 1, dotbae: 1, lotus: 1, horse: 60, gungi: 22 }[p.type] ?? 36;
    g.save(); g.translate(x + R * 0.16, y + R * 0.08); g.scale(1, 0.5); const q = g.createRadialGradient(0, 0, 0, 0, 0, R); q.addColorStop(0, 'rgba(8,16,18,.6)'); q.addColorStop(0.55, 'rgba(8,16,18,.34)'); q.addColorStop(1, 'rgba(8,16,18,0)'); g.fillStyle = q; g.fillRect(-R, -R, R * 2, R * 2); g.restore();
  }
  // 풀잎
  for (let i = 0; i < 290000; i++) {
    const x = r() * S, y = r() * S; if (water(x, y) > 0.2 || path(x, y) > 0.34) continue;
    const [sx, sy] = I(x, y), base = dab(x, y), k = base / 100, t = r(), c = mix3(T.blade[0], T.blade[1], t * t).map((v) => v * (0.45 + k * 0.6));
    const l = 3 + r() * 6; g.strokeStyle = `rgba(${c.map((v) => v | 0)},.75)`; g.lineWidth = 0.8 + r() * 0.7; g.beginPath(); g.moveTo(sx, sy); g.quadraticCurveTo(sx + 1, sy - l * 0.6, sx + (r() - 0.3) * 4, sy - l); g.stroke();
  }
  // 낙엽
  for (const p of map.props) if (p.type === 'maple') for (let i = 0; i < 46; i++) { const a = r() * 6.28, d = Math.sqrt(r()) * 2, x = p.tx + 0.5 + cos(a) * d, y = p.ty + 0.5 + sin(a) * d; if (water(x, y) > 0.4) continue; const [sx, sy] = I(x, y); g.fillStyle = ['#b9552a', '#d98a3c', '#8c3320'][(r() * 3) | 0]; g.fill(ellipse(sx, sy, 2.4, 1.2, r() * 3)); }
  // 바람에 흩어진 재와 마른 잎
  if (T.leaf) for (let i = 0; i < T.leaf[1]; i++) { const x = r() * S, y = r() * S; if (water(x, y) > 0.2) continue; const [sx, sy] = I(x, y); g.fillStyle = T.leaf[0][(r() * 3) | 0]; g.globalAlpha = 0.8; g.fill(ellipse(sx, sy, 1.6 + r() * 1.6, 1 + r() * 0.5, r() * 3)); g.globalAlpha = 1; }
  // 길의 자갈과 물가의 돌
  const pebble = (x, y, s) => { const [sx, sy] = I(x, y); g.fillStyle = 'rgba(20,16,12,.45)'; g.fill(ellipse(sx + s * 0.2, sy + s * 0.3, s, s * 0.55)); const v = 96 + r() * 66; vol(g, ellipse(sx, sy, s, s * 0.62, r() - 0.5), `rgb(${v | 0},${(v * 0.95) | 0},${(v * 0.84) | 0})`, s * 0.6, { line: 'rgba(16,12,12,.45)' }); };
  for (let i = 0; i < 30000; i++) { const x = r() * S, y = r() * S, w = water(x, y), p = path(x, y); if (w > 0.26 && w < 0.56 && p < 0.3) pebble(x, y, 2 + r() * r() * 8); else if (p > 0.3 && !paved(x, y) && w < 0.1 && r() < 0.42) pebble(x, y, 1 + r() * r() * 3.4); }
  // 징검다리
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) if (map.ground[y * S + x] === 'ford') for (const [dx, dy, s] of [[0.32, 0.3, 19], [0.72, 0.72, 17]]) { const [sx, sy] = I(x + dx, y + dy); g.fillStyle = 'rgba(8,24,30,.6)'; g.fill(ellipse(sx + 2, sy + 5, s * 1.1, s * 0.6)); vol(g, smooth(Array.from({ length: 9 }, (_, i) => { const a = i * 0.698, k = s * (0.85 + r() * 0.25); return [sx + cos(a) * k, sy + sin(a) * k * 0.55]; })), '#8c8a7e', 7, { shade: 'rgba(16,24,34,.7)' }); }
  // 나무다리 상판. 이어진 칸끼리 다리 하나로 묶는다
  const bridges = []; for (let i = 0; i < map.ground.length; i++) if (map.ground[i] === 'bridge') { const c = [i % S, (i / S) | 0], b = bridges.find((l) => l.some((o) => abs(o[0] - c[0]) + abs(o[1] - c[1]) === 1)); if (b) b.push(c); else bridges.push([c]); }
  for (const cells of bridges) {
  const x0 = min(...cells.map((c) => c[0])) - 0.02, x1 = max(...cells.map((c) => c[0])) + 1.02, y0 = min(...cells.map((c) => c[1])) - 0.5, y1 = max(...cells.map((c) => c[1])) + 1.5;
  g.fillStyle = 'rgba(4,12,16,.55)'; g.fill(poly([I(x0 + 0.25, y0 + 0.25), I(x1 + 0.35, y0 + 0.35), I(x1 + 0.35, y1 + 0.2), I(x0 + 0.25, y1 + 0.2)]));
  if (map.town?.terrain.stoneBridge) { // 넓적한 돌을 이어 깐 돌다리와 돌난간
    for (let i = 0; i < 6; i++) for (let j = 0; j < 7; j++) { const a = lerp(x0, x1, i / 6), b = lerp(x0, x1, (i + 0.97) / 6), c = lerp(y0, y1, j / 7), d = lerp(y0, y1, (j + 0.97) / 7), v = 0.84 + r() * 0.24; vol(g, poly([I(a, c), I(b, c), I(b, d), I(a, d)]), `rgb(${(164 * v) | 0},${(158 * v) | 0},${(144 * v) | 0})`, 3, { line: 'rgba(24,22,22,.75)' }); }
    for (const x of [x0 + 0.06, x1 - 0.06]) { const up = (p, z) => [p[0], p[1] - z]; stroke(g, poly([up(I(x, y0), 17), up(I(x, y1), 17)], false), 'rgba(20,18,18,.7)', 8, 'butt'); stroke(g, poly([up(I(x, y0), 18), up(I(x, y1), 18)], false), '#b3ad9c', 5, 'butt'); for (let i = 0; i <= 5; i++) { const p = I(x, lerp(y0, y1, i / 5)); vol(g, poly([[p[0] - 4, p[1]], [p[0] + 4, p[1]], [p[0] + 4, p[1] - 23], [p[0] - 4, p[1] - 23]]), '#a29c8c', 2); } }
    continue;
  }
  for (const x of [x0 + 0.05, x1 - 0.05]) { const a = I(x, y0), b = I(x, y1); stroke(g, poly([[a[0], a[1] + 8], [b[0], b[1] + 8]], false), '#2e1c12', 12, 'butt'); }
  const n = Math.round((y1 - y0) * 5.2);
  for (let i = 0; i < n; i++) {
    const a = lerp(y0, y1, i / n), b = lerp(y0, y1, (i + 0.93) / n), e = (r() - 0.5) * 0.12, q = [I(x0 + e, a), I(x1 + e, a), I(x1 + e, b), I(x0 + e, b)], v = 0.78 + r() * 0.35;
    vol(g, poly(q), `rgb(${(152 * v) | 0},${(108 * v) | 0},${(68 * v) | 0})`, 3, { line: 'rgba(24,12,8,.8)', detail: (c) => { for (let k = 0; k < 5; k++) { const t = r(), u = r() * 0.5; stroke(c, poly([mix3(mix3(q[0], q[1], u), mix3(q[3], q[2], u), t), mix3(mix3(q[0], q[1], u + 0.4), mix3(q[3], q[2], u + 0.4), t)], false), 'rgba(40,20,10,.35)', 0.8); } for (const u of [0.04, 0.96]) { const m = mix3(mix3(q[0], q[1], u), mix3(q[3], q[2], u), 0.5); c.fillStyle = '#241812'; c.fill(ellipse(m[0], m[1], 1.4, 1.1)); } } });
  }
  }
  const out = {};
  for (let row = 0; row < K.rows; row++) for (let col = 0; col < K.columns; col++) {
    const c = Object.assign(document.createElement('canvas'), { width: K.width, height: K.height, quality: 0.8 }); c.getContext('2d').drawImage(big, -col * K.width, -row * K.height); out[`${col}_${row}`] = c;
  }
  const sm = Object.assign(document.createElement('canvas'), { width: W / 4, height: H / 4 }); sm.getContext('2d').drawImage(big, 0, 0, W / 4, H / 4); window.groundPreview = sm;
  return out;
}
