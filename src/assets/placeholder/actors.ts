import { DIRS, FOOT_X, FOOT_Y, FRAME, SHEET_COLUMNS, SLOTS, SLOTS_PER_DIR } from '../sheetLayout';

type Ctx = CanvasRenderingContext2D;

/** 시트의 한 칸을 그리는 데 필요한 자세 정보. 원점은 발 위치. */
interface Pose {
  /** 바라보는 화면 방향. fy는 쿼터뷰에 맞춰 눌려 있다 */
  fx: number;
  fy: number;
  /** 정면(카메라 쪽)이 보이는 방향인지 */
  front: boolean;
  /** 걷기 위상 -1~1 */
  stride: number;
  bob: number;
  /** 공격 단계: -1이면 공격 중 아님, 0 준비, 1 타격, 2 마무리 */
  attack: number;
  hit: boolean;
  /** 0(생존)~1(완전히 쓰러짐) */
  fall: number;
}

type DrawPose = (c: Ctx, p: Pose) => void;

/** 임시 그래픽은 96px 기준으로 그려졌으므로 새 프레임에 맞춰 키운다 */
const SCALE = 1.45;

function poseFor(dir: number, slot: number): Pose {
  const angle = dir * (Math.PI / 4);
  const pose: Pose = {
    fx: Math.cos(angle), fy: Math.sin(angle) * 0.5, front: Math.sin(angle) > -0.1,
    stride: 0, bob: 0, attack: -1, hit: false, fall: 0,
  };
  if (slot >= SLOTS.death.from) pose.fall = (slot - SLOTS.death.from + 1) / SLOTS.death.count;
  else if (slot >= SLOTS.hit.from) pose.hit = true;
  else if (slot >= SLOTS.skill.from) pose.attack = Math.floor((slot - SLOTS.skill.from) / 2);
  else if (slot >= SLOTS.attack.from) pose.attack = [0, 0, 0, 1, 2, 2][slot - SLOTS.attack.from];
  else if (slot >= SLOTS.walk.from) {
    pose.stride = Math.cos(((slot - SLOTS.walk.from) / SLOTS.walk.count) * Math.PI * 2);
    pose.bob = -2 * (1 - Math.abs(pose.stride));
  } else pose.bob = slot === 1 || slot === 2 ? -1.5 : 0;
  return pose;
}

function drawSheet(c: Ctx, draw: DrawPose): void {
  for (let i = 0; i < DIRS * SLOTS_PER_DIR; i++) {
    const pose = poseFor(Math.floor(i / SLOTS_PER_DIR), i % SLOTS_PER_DIR);
    const x = (i % SHEET_COLUMNS) * FRAME;
    const y = Math.floor(i / SHEET_COLUMNS) * FRAME;
    c.save();
    c.beginPath();
    c.rect(x, y, FRAME, FRAME);
    c.clip();
    c.translate(x + FOOT_X, y + FOOT_Y);
    c.scale(SCALE, SCALE);
    if (pose.hit) c.translate(-pose.fx * 4, -pose.fy * 4);
    if (pose.fall > 0) {
      // 바라보던 반대쪽으로 넘어진다. 눕힌 몸이 칸 밖으로 잘리지 않게 가운데로 옮긴다.
      c.translate((pose.fx >= 0 ? 1 : -1) * pose.fall * 32, 0);
      c.rotate((pose.fx >= 0 ? -1 : 1) * pose.fall * 1.35);
      c.scale(1, 1 - pose.fall * 0.2);
    }
    c.lineJoin = 'round';
    c.lineCap = 'round';
    draw(c, pose);
    c.restore();
  }
}

function ellipse(c: Ctx, x: number, y: number, rx: number, ry: number, fill: string, rot = 0): void {
  c.beginPath();
  c.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
  c.fillStyle = fill;
  c.fill();
}

function line(c: Ctx, points: number[], color: string, width: number): void {
  c.beginPath();
  c.moveTo(points[0], points[1]);
  for (let i = 2; i < points.length; i += 2) c.lineTo(points[i], points[i + 1]);
  c.strokeStyle = color;
  c.lineWidth = width;
  c.stroke();
}

function robe(c: Ctx, topY: number, bottomY: number, top: number, bottom: number, fill: string): void {
  c.beginPath();
  c.moveTo(-top, topY);
  c.quadraticCurveTo(-bottom, (topY + bottomY) / 2, -bottom, bottomY);
  c.quadraticCurveTo(0, bottomY + 5, bottom, bottomY);
  c.quadraticCurveTo(bottom, (topY + bottomY) / 2, top, topY);
  c.closePath();
  c.fillStyle = fill;
  c.fill();
  c.strokeStyle = 'rgba(20,20,25,.55)';
  c.lineWidth = 1.5;
  c.stroke();
}

function eyes(c: Ctx, p: Pose, y: number, spread: number, color: string, size = 1.7): void {
  if (!p.front) return;
  const cx = p.fx * 6;
  for (const side of [-1, 1]) {
    ellipse(c, cx + side * spread * (1 - Math.abs(p.fx) * 0.45), y + p.fy * 3, size, size * 1.2, color);
  }
}

/** 궁수: 갓과 쪽빛 두루마기, 각궁 */
const archer: DrawPose = (c, p) => {
  const y = p.bob;
  line(c, [-5, -14, -5 + p.stride * 7 * p.fx, -1 + p.stride * 5 * p.fy], '#2c2a33', 6);
  line(c, [5, -14, 5 - p.stride * 7 * p.fx, -1 - p.stride * 5 * p.fy], '#2c2a33', 6);

  const quiver = () => {
    line(c, [-p.fx * 9 - 3, -42 + y, -p.fx * 9 + 4, -22 + y], '#6d4526', 7);
    line(c, [-p.fx * 9 - 4, -47 + y, -p.fx * 9 - 3, -42 + y], '#e9e0c8', 5);
  };
  const bow = () => {
    const reach = p.attack >= 0 ? 19 : 12;
    const bx = p.fx * reach;
    const by = -30 + y + p.fy * reach;
    const pull = p.attack === 0 ? 13 : p.attack === 1 ? -2 : 2;
    line(c, [p.fy * 14, -34 + y, bx, by], '#35507c', 6);
    ellipse(c, bx, by, 3, 3, '#e8bd94');
    // 활대는 바라보는 방향에 수직으로 휘고, 시위는 뒤로 당겨진다.
    const ux = -p.fy * 0.9;
    const uy = 1;
    const tip = 17;
    c.beginPath();
    c.moveTo(bx + ux * tip - p.fx * 5, by - uy * tip - p.fy * 5);
    c.quadraticCurveTo(bx + p.fx * 9, by + p.fy * 9, bx - ux * tip - p.fx * 5, by + uy * tip - p.fy * 5);
    c.strokeStyle = '#8a4b22';
    c.lineWidth = 3.5;
    c.stroke();
    line(
      c,
      [
        bx + ux * tip - p.fx * 5, by - uy * tip - p.fy * 5,
        bx - p.fx * (5 + pull), by - p.fy * (5 + pull),
        bx - ux * tip - p.fx * 5, by + uy * tip - p.fy * 5,
      ],
      '#efe8d6',
      1.2,
    );
    if (p.attack === 0) line(c, [bx - p.fx * 18, by - p.fy * 18, bx + p.fx * 11, by + p.fy * 11], '#f6eccb', 2);
  };

  if (p.front) quiver();
  else bow();
  robe(c, -44 + y, -9, 9, 15, '#3f6296');
  if (p.front) {
    // 동정(흰 깃)과 세조대
    line(c, [-5 + p.fx * 4, -44 + y, p.fx * 5, -34 + y, 5 + p.fx * 4, -44 + y], '#f2ecdd', 2.5);
  }
  line(c, [-11, -29 + y, 11, -29 + y], '#a8343a', 3);
  ellipse(c, p.fx * 2, -53 + y, 10, 10.5, '#e8bd94');
  if (!p.front) ellipse(c, p.fx * 2, -53 + y, 10, 10, '#26222a');
  eyes(c, p, -52 + y, 4, '#26222a');
  // 갓
  ellipse(c, p.fx * 2, -60 + y, 19, 6.5, '#17161b');
  c.fillStyle = '#26252c';
  c.fillRect(p.fx * 2 - 7, -73 + y, 14, 13);
  ellipse(c, p.fx * 2, -73 + y, 7, 2.5, '#34333c');
  if (p.front) bow();
  else quiver();
};

/** 승냥이: 붉은 갈색의 들짐승 */
const dhole: DrawPose = (c, p) => {
  const lunge = p.attack === 1 ? 8 : p.attack === 0 ? -5 : 0;
  const ox = p.fx * lunge;
  const oy = p.fy * lunge + p.bob;
  const len = 15;
  for (const [along, side, phase] of [[1, -1, 1], [1, 1, -1], [-1, -1, -1], [-1, 1, 1]]) {
    const lx = p.fx * len * 0.7 * along - p.fy * 9 * side;
    const ly = p.fy * len * 0.7 * along + p.fx * 4 * side;
    line(c, [lx + ox, ly - 15 + oy, lx + p.fx * p.stride * phase * 7, ly - 2], '#6b3519', 4.5);
  }
  const head = () => {
    const hx = p.fx * 21 + ox;
    const hy = -27 + p.fy * 16 + oy + (p.attack === 0 ? 4 : 0);
    for (const side of [-1, 1]) {
      c.beginPath();
      c.moveTo(hx + side * 8, hy - 3);
      c.lineTo(hx + side * 7, hy - 15);
      c.lineTo(hx + side * 1.5, hy - 7);
      c.fillStyle = '#7d3e1c';
      c.fill();
    }
    ellipse(c, hx, hy, 9.5, 8.5, '#c06a33');
    if (p.front) {
      ellipse(c, hx + p.fx * 8, hy + 3 + p.fy * 4, 5, 4, '#ecd2ae');
      ellipse(c, hx + p.fx * 11, hy + 2 + p.fy * 5, 2, 1.8, '#1d1512');
      ellipse(c, hx + p.fx * 3 - 3.5, hy - 2, 1.7, 1.7, '#ffe14d');
      ellipse(c, hx + p.fx * 3 + 3.5, hy - 2, 1.7, 1.7, '#ffe14d');
    }
  };
  const tail = () => line(
    c,
    [-p.fx * 16 + ox, -22 - p.fy * 14 + oy, -p.fx * 25, -26 - p.fy * 18, -p.fx * 31, -20 - p.fy * 18],
    '#45210f', 6,
  );
  if (p.front) tail();
  else head();
  ellipse(c, ox, -20 + oy, 11 + Math.abs(p.fx) * 9, 11 - Math.abs(p.fx), '#a85526', Math.atan2(p.fy, p.fx || 1e-3) * 0.6);
  ellipse(c, ox, -25 + oy, 7 + Math.abs(p.fx) * 7, 4, '#8a4219');
  if (p.front) head();
  else tail();
};

/** 도깨비: 상투를 튼 거한과 나무 방망이. 우리 도깨비에는 뿔이 없다. */
const dokkaebi: DrawPose = (c, p) => {
  c.scale(0.92, 0.92); // 상투와 방망이까지 한 칸에 들어오게 한다
  const y = p.bob;
  line(c, [-8, -18, -9 + p.stride * 7 * p.fx, -2 + p.stride * 5 * p.fy], '#e5dcc3', 10);
  line(c, [8, -18, 9 - p.stride * 7 * p.fx, -2 - p.stride * 5 * p.fy], '#e5dcc3', 10);
  const club = () => {
    const hx = p.fx * 16 + 6 * (p.fx >= 0 ? 1 : -1);
    const hy = -32 + y + p.fy * 14;
    // 준비 동작에서는 머리 위로, 타격에서는 정면 아래로 휘두른다.
    const [tx, ty] = p.attack === 0
      ? [-p.fx * 12, -68 + y]
      : p.attack === 1 ? [p.fx * 36, -8 + p.fy * 26]
      : p.attack === 2 ? [p.fx * 32, -18 + p.fy * 24]
      : [hx + p.fx * 9 + 5, hy - 24];
    line(c, [p.fx * 4, -44 + y, hx, hy], '#5c8f8a', 9);
    line(c, [hx, hy, tx, ty], '#4e2f17', 7);
    line(c, [(hx + tx) / 2, (hy + ty) / 2, tx, ty], '#7a4c25', 12);
    ellipse(c, tx, ty, 3, 3, '#c79b5a');
  };
  if (!p.front) club();
  robe(c, -52 + y, -15, 17, 18, '#6fa8a1');
  // 저고리 조끼
  c.fillStyle = '#7e2f33';
  c.fillRect(-17, -51 + y, 9, 27);
  c.fillRect(8, -51 + y, 9, 27);
  if (!p.front) c.fillRect(-10, -51 + y, 20, 27);
  line(c, [-17, -22 + y, 17, -22 + y], '#d9a441', 4);
  ellipse(c, p.fx * 4, -60 + y, 13, 12, '#7dbab2');
  ellipse(c, p.fx * 4, -69 + y, 11, 5, '#2a1f1c');
  ellipse(c, p.fx * 4, -75 + y, 4.5, 5, '#2a1f1c');
  if (!p.front) ellipse(c, p.fx * 4, -62 + y, 13, 11, '#2a1f1c');
  eyes(c, p, -61 + y, 5.5, '#ffd84a', 2.6);
  if (p.front) {
    line(c, [p.fx * 7 - 6, -52 + y, p.fx * 7, -50 + y, p.fx * 7 + 6, -52 + y], '#2d1512', 2.5);
    club();
  }
};

/** 원혼: 소복 차림에 긴 머리를 늘어뜨린 넋. 발이 없다. */
const wraith: DrawPose = (c, p) => {
  const y = p.bob * 2 - 6;
  c.globalAlpha = 0.93 - p.fall * 0.5;
  c.beginPath();
  c.moveTo(-8, -48 + y);
  c.quadraticCurveTo(-17, -20 + y, -13, -4 + y);
  for (let i = 0; i < 4; i++) {
    c.lineTo(-9 + i * 6.5 - p.fx * 3, (i % 2 ? -7 : 2) + y + p.stride * 2);
  }
  c.lineTo(14 - p.fx * 3, -6 + y);
  c.quadraticCurveTo(17, -20 + y, 8, -48 + y);
  c.closePath();
  c.fillStyle = '#e6ecef';
  c.fill();
  c.strokeStyle = 'rgba(90,120,150,.8)';
  c.lineWidth = 1.5;
  c.stroke();
  const raise = p.attack === 0 ? -16 : p.attack === 1 ? -4 : 6;
  for (const side of [-1, 1]) {
    line(c, [side * 7, -42 + y, side * 10 + p.fx * 9, -34 + y + raise * 0.5 + p.fy * 8, side * 7 + p.fx * 17, -28 + y + raise + p.fy * 12], '#cfd9e0', 7);
  }
  if (p.attack === 0) {
    ellipse(c, p.fx * 18, -42 + y + p.fy * 14, 9, 9, 'rgba(90,190,255,.45)');
    ellipse(c, p.fx * 18, -42 + y + p.fy * 14, 5, 5, '#c8f3ff');
  }
  ellipse(c, p.fx * 3, -55 + y, 9.5, 10.5, p.front ? '#f3f0ea' : '#17151c');
  c.fillStyle = '#17151c';
  const hx = p.fx * 3;
  if (p.front) {
    ellipse(c, hx, -61 + y, 10.5, 6, '#17151c');
    c.fillRect(hx - 11, -61 + y, 5, 28);
    c.fillRect(hx + 6, -61 + y, 5, 28);
    eyes(c, p, -54 + y, 3.5, '#c22f3a', 1.8);
  } else c.fillRect(hx - 10, -58 + y, 20, 30);
};

export const drawArcherSheet = (c: Ctx) => drawSheet(c, archer);
export const drawDholeSheet = (c: Ctx) => drawSheet(c, dhole);
export const drawDokkaebiSheet = (c: Ctx) => drawSheet(c, dokkaebi);
export const drawWraithSheet = (c: Ctx) => drawSheet(c, wraith);
