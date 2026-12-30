import { grad } from './kit.js';
import { disc } from './ui.js';
import { PI, ellipse, glow, poly, sin, smooth, stroke } from './paint.js';

/**
 * 두 직업의 초상과 정보 창 전신, 환도 아이콘. ui.js가 함께 그린다.
 * 초상과 전신은 선택 화면의 그림(art/characters/select)에서 자르고, 칼은 환도의 모양으로 그린다.
 */
const load = async (name) => { const i = new Image(); i.src = `/art/characters/select/${name}.webp`; await i.decode(); return i; };

/** 환도: 크게 휜 외날, 둥근 코등이, 칼머리의 술. 왼쪽 아래에서 오른쪽 위로 놓는다 */
export function hwando(g, k, { side = '#98a4b4', edge = '#f6fafd', brass = '#c9a052', dark = '#6f5426', grip = '#6a2c25', cord = '#b23a30', inlay } = {}) {
  g.save(); if (k < 1) g.translate(1.5, -3.5); g.scale(k, k); g.rotate(-0.12);
  const spine = [[-6, 5.5], [4, -4.5], [13, -14], [20, -22.5], [25, -31]], back = [[25, -31], [22.5, -19], [16.5, -9.5], [7.5, 0.5], [-2.5, 10]];
  const blade = smooth([...spine, ...back.slice(1)]);
  stroke(g, blade, '#10131c', 3); g.fillStyle = side; g.fill(blade);
  g.save(); g.clip(blade); stroke(g, smooth(back, false), edge, 4.6); stroke(g, smooth(spine, false), 'rgba(20,26,44,.45)', 1.6); if (inlay) stroke(g, smooth([[0, 2.5], [9, -6], [17, -15.5]], false), inlay, 1.2); g.restore();
  // 자루와 비스듬한 감개
  const h = [[-6, 9], [-13, 15.4], [-21, 21]];
  stroke(g, smooth(h, false), '#120a08', 9); stroke(g, smooth(h, false), grip, 6.4); stroke(g, smooth(h.map(([x, y]) => [x - 0.9, y - 1.3]), false), 'rgba(255,190,160,.3)', 1.2);
  for (const t of [0.2, 0.42, 0.64]) { const x = -6 - 15 * t, y = 9 + 12.4 * t; stroke(g, poly([[x - 3, y - 2], [x + 1.6, y + 3.4]], false), 'rgba(18,8,6,.75)', 1.2); }
  stroke(g, poly([[-20, 20.4], [-23, 22.4]], false), '#140d06', 9.6); stroke(g, poly([[-20, 20.4], [-23, 22.4]], false), brass, 7);
  const guard = ellipse(-4.6, 7.6, 3, 7.4, -0.72 + PI / 2 - 0.02 - PI / 2); g.lineWidth = 2.4; g.strokeStyle = '#140d06'; g.stroke(guard); g.fillStyle = grad(g, [[0, '#f4dc9a'], [0.5, brass], [1, dark]], -9, 1, 0, 14); g.fill(guard);
  // 붉은 술
  stroke(g, smooth([[-19, 21], [-20, 26], [-17.4, 28.5]], false), '#120a08', 3); stroke(g, smooth([[-19, 21], [-20, 26], [-17.4, 28.5]], false), cord, 1.6);
  const t = smooth([[-19, 28], [-15.6, 28], [-14, 37], [-20.6, 37]]); stroke(g, t, '#120a08', 2); g.fillStyle = cord; g.fill(t); for (const x of [-18.6, -17, -15.6]) stroke(g, poly([[x + 0.6, 29.5], [x, 36]], false), 'rgba(40,6,6,.45)', 0.7);
  g.restore();
}
/** 원 안의 얼굴. at은 그림에서 가운데 둘 자리, w는 담을 폭 */
function portrait(g, img, [x, y, w], a, b) {
  disc(g, 52, a, b);
  g.save(); g.clip(ellipse(0, 0, 41.5, 41.5));
  g.imageSmoothingQuality = 'high'; g.drawImage(img, x - w / 2, y - w / 2, w, w, -42, -42, 84, 84);
  g.fillStyle = grad(g, [[0, 'rgba(0,0,0,0)'], [0.72, 'rgba(0,0,0,0)'], [1, 'rgba(8,6,14,.55)']], 0, 0, 0, 0, 42); g.fillRect(-42, -42, 84, 84);
  g.restore();
}
/** 정보 창의 전신. 무릎 위까지 담는다 */
function figure(g, img, [x, y, w], light) {
  glow(g, 0, -6, 104, light);
  g.imageSmoothingQuality = 'high'; g.drawImage(img, x - w / 2, y, w, w * 1.2, -100, -120, 200, 240);
  g.globalCompositeOperation = 'destination-in'; g.fillStyle = grad(g, [[0, '#000'], [0.86, '#000'], [1, 'rgba(0,0,0,0)']], 0, -120, 0, 120); g.fillRect(-100, -120, 200, 240); g.globalCompositeOperation = 'source-over';
}
const flame = (g) => { for (const [x, y, k] of [[9, -15, 0.9], [18, -20, 0.7], [1, -5, 0.7]]) { g.fillStyle = 'rgba(255,206,90,.9)'; g.fill(smooth([[x, y - 8 * k], [x + 3.6 * k, y], [x, y + 3.6 * k], [x - 3.6 * k, y]])); } };

export async function heroDraw() {
  const [sword, bow] = await Promise.all([load('swordsman'), load('archer')]);
  const seven = new Image(); seven.src = '/art/weapons/chiljido.png'; await seven.decode();
  const royal = new Image(); royal.src = '/art/weapons/taejoBow.png'; await royal.decode();
  return {
    uiPortraitSword(g) { portrait(g, sword, [474, 208, 330], '#5f74ac', '#151b36'); },
    uiFigureSword(g) { figure(g, sword, [520, 40, 800], 'rgba(96,124,214,.5)'); },
    uiAttackSword(g) { disc(g, 76, '#5068ac', '#141a38'); stroke(g, ellipse(0, 0, 58, 58), 'rgba(196,210,255,.35)', 1.4); g.strokeStyle = 'rgba(214,226,255,.32)'; g.lineWidth = 9; g.lineCap = 'round'; g.beginPath(); g.arc(-4, 8, 46, -2.3, 0.35); g.stroke(); hwando(g, 1.36); },
    itSword(g) { hwando(g, 0.68); },
    itUniqueSword(g) { glow(g, 0, 0, 28, 'rgba(60,230,210,.8)'); hwando(g, 0.68, { side: '#7fdccf', edge: '#f2fffd', grip: '#1f4a48', cord: '#2fae9a', inlay: '#1c7a6c' }); },
    itFlameSword(g) { glow(g, 0, 0, 27, 'rgba(255,120,30,.75)'); hwando(g, 0.68, { side: '#d8482a', edge: '#ffe6a0', brass: '#7a4030', dark: '#2a100a', grip: '#7a2114', cord: '#ff8a2a' }); flame(g); },
    itTigerSword(g) { glow(g, 0, 0, 27, 'rgba(150,210,255,.65)'); hwando(g, 0.68, { side: '#dbe6f0', edge: '#ffffff', brass: '#5a5c6c', dark: '#1e2030', grip: '#e9e6da', cord: '#7fdcff' }); },
    // 칠지도는 원화에서 떼어 낸 그림을 그대로 눕힌다. 작은 칸에서도 가지가 보이게 옆으로만 넓힌다
    itChiljido(g) {
      glow(g, 0, 0, 28, 'rgba(40,190,220,.7)'); g.rotate(PI / 4); g.imageSmoothingQuality = 'high';
      const half = Object.assign(document.createElement('canvas'), { width: seven.width / 3, height: seven.height / 3 }), h = half.getContext('2d'); h.imageSmoothingQuality = 'high'; h.filter = 'brightness(1.3) saturate(1.5)'; h.drawImage(seven, 0, 0, half.width, half.height);
      g.shadowColor = 'rgba(190,240,255,.9)'; g.shadowBlur = 2; g.drawImage(half, -8.4, -35, 16.8, 70); g.shadowBlur = 0;
      for (const y of [-14.6, -2.6, 9.6]) glow(g, 0, y, 2.6, 'rgba(70,130,255,.9)');
    },
    // 태조의 궁도 떼어 낸 원화를 그대로 비스듬히 놓고 금빛 시위만 건다
    itTaejoBow(g) {
      glow(g, 0, 0, 28, 'rgba(255,190,70,.6)'); g.rotate(PI / 4); g.translate(-3, 0); g.imageSmoothingQuality = 'high';
      const k = 72 / royal.height, w = royal.width * k * 1.5, half = Object.assign(document.createElement('canvas'), { width: royal.width / 4, height: royal.height / 4 }), h = half.getContext('2d'); h.imageSmoothingQuality = 'high'; h.filter = 'brightness(1.35) saturate(1.4)'; h.drawImage(royal, 0, 0, half.width, half.height);
      const x = 253 * k * 1.5 - w / 2, line = poly([[x, -36 + 92 * k], [x, -36 + 1300 * k]], false); stroke(g, line, '#4a2c08', 2.4); stroke(g, line, '#ffe08e', 1.3);
      g.shadowColor = 'rgba(255,226,150,.95)'; g.shadowBlur = 2.4; g.drawImage(half, -w / 2, -36, w, 72); g.shadowBlur = 0;
      glow(g, 72 * k * 1.5 - w / 2, 0, 5, 'rgba(70,130,255,.75)');
    },
    itScabbard(g) {
      // 검은 칠을 한 휜 칼집. 놋쇠 고리 두 개와 끈
      g.rotate(-0.72);
      const top = [[-25, -7], [-8, -4.6], [10, -5.4], [25, -10.4]], low = [[27, -3], [11, 2.6], [-8, 4], [-25, 2.4]], shell = smooth([...top, ...low]);
      stroke(g, smooth([[-9, -6], [-4, -16], [4, -15], [8, -7]], false), '#0f1226', 3.6); stroke(g, smooth([[-9, -6], [-4, -16], [4, -15], [8, -7]], false), '#4a62ac', 2);
      stroke(g, shell, '#0c0a0e', 3); g.fillStyle = grad(g, [[0, '#6a6270'], [0.35, '#332d37'], [1, '#17141a']], 0, -9, 0, 5); g.fill(shell);
      g.save(); g.clip(shell); for (const [x, w] of [[-23.5, 5], [-9, 3], [8, 3], [25, 4.6]]) { g.fillStyle = grad(g, [[0, '#f4dc9a'], [0.45, '#c9a052'], [1, '#6f5426']], 0, -9, 0, 4); g.fillRect(x - w / 2, -14, w, 24); } g.restore();
      for (const [x, y] of [[-9, -6.4], [8, -7]]) stroke(g, ellipse(x, y, 2, 2), '#e2ba6c', 1.3);
    },
    uiPortrait(g) { portrait(g, bow, [508, 218, 330], '#6f9268', '#16251a'); },
    uiFigureArcher(g) { figure(g, bow, [500, 60, 800], 'rgba(120,190,110,.42)'); },
  };
}
