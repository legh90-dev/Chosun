import { FOOT, FRAME, SS, joint, lerp, sin, cos, max, min, abs } from '../paint.js';
import { renderOrganic } from '../organic.js';
import { bodyPoint } from '../runUpper.js';

/**
 * 방향별 원화에서 나눈 층(layers.py)을 관절에 맞춰 움직인다. 그림체는 원화 그대로이고, 자세와 칸은 코드로 그린 캐릭터와 같다.
 * 관절의 자리는 몸 좌표(f 앞, r 오른쪽, u 위)로 정해 화면에 옮기고, 층마다 잘게 나눈 그물을 그 자리로 당긴다.
 */
const N = 512, S = FRAME * SS, PARTS = ['head', 'torso', 'skirt', 'armR', 'armL', 'bootR', 'bootL'], DIRS = ['e', 'se', 's', 'sw', 'w', 'nw', 'n', 'ne'];
/** 원화 1px의 칸 안 크기, 몸 좌표 1의 원화 크기. 둘을 곱한 값이 발이 땅을 딛는 걸음의 길이(heroKit.js의 배율 0.95)와 맞아야 미끄러지지 않는다 */
const PX = 0.262, UNIT = 0.95 / PX, HIGH = 0.866;
const ease = (a, b, x) => { const t = max(0, min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const add = (a, b, k = 1) => a.map((v, i) => v + b[i] * k), sub = (a, b) => a.map((v, i) => v - b[i]), len = (v) => Math.hypot(...v);
const canvas = () => Object.assign(document.createElement('canvas'), { width: S, height: S });

/** 뼈대 a→b에 붙은 그림을 A→B로 옮긴다. 길이만 늘고 줄며, hold를 넘은 끝(손, 발)은 줄지 않는다 */
function bone(a, b, A, B, hold = 1) {
  const d = sub(b, a), D = sub(B, A), l = len(d), L = len(D) || 0.01, [dx, dy] = d.map((v) => v / l), [Dx, Dy] = D.map((v) => v / L), k = max(0.3, min(1.3, L / l));
  return ([x, y]) => {
    const s = (x - a[0]) * dx + (y - a[1]) * dy, w = (y - a[1]) * dx - (x - a[0]) * dy, e = l * hold, t = s < 0 ? s : s < e ? s * k : e * k + (s - e);
    return [A[0] + Dx * t - Dy * w, A[1] + Dy * t + Dx * w];
  };
}

/** 층 하나를 그물로 나누어 옮겨 그린다 */
function warp(out, { px, box }, move, step = 9) {
  const [x0, y0, x1, y1] = box, nx = Math.ceil((x1 - x0) / step), ny = Math.ceil((y1 - y0) / step), at = [], W = out.width, D = out.data;
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const q = [x0 + i * step, y0 + j * step]; at.push([q, move(q)]); }
  const tri = (a, b, c) => {
    const [[ax, ay], [bx, by], [cx, cy]] = [a[1], b[1], c[1]], det = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
    if (abs(det) < 1e-6) return;
    for (let y = max(0, Math.ceil(min(ay, by, cy) - 0.5)); y <= min(W - 1, max(ay, by, cy) - 0.5); y++) for (let x = max(0, Math.ceil(min(ax, bx, cx) - 0.5)); x <= min(W - 1, max(ax, bx, cx) - 0.5); x++) {
      const X = x + 0.5 - ax, Y = y + 0.5 - ay, u = (X * (cy - ay) - (cx - ax) * Y) / det, v = ((bx - ax) * Y - X * (by - ay)) / det;
      if (u < -1e-9 || v < -1e-9 || u + v > 1 + 1e-9) continue;
      const sx = a[0][0] + u * (b[0][0] - a[0][0]) + v * (c[0][0] - a[0][0]) - 0.5, sy = a[0][1] + u * (b[0][1] - a[0][1]) + v * (c[0][1] - a[0][1]) - 0.5;
      const i = Math.floor(sx), j = Math.floor(sy), p = sx - i, q = sy - j;
      if (i < 0 || j < 0 || i > N - 2 || j > N - 2) continue;
      const o = (j * N + i) * 4; let al = 0; const col = [0, 0, 0];
      for (const [k, w] of [[o, (1 - p) * (1 - q)], [o + 4, p * (1 - q)], [o + N * 4, (1 - p) * q], [o + N * 4 + 4, p * q]]) { const m = w * px[k + 3]; al += m; for (let n = 0; n < 3; n++) col[n] += m * px[k + n]; }
      const t = (y * W + x) * 4;
      if (al <= D[t + 3]) continue; // 접힌 자리는 더 짙은 쪽을 남긴다
      for (let n = 0; n < 3; n++) D[t + n] = col[n] / al;
      D[t + 3] = al;
    }
  };
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const o = j * (nx + 1) + i, [a, b, c, d] = [at[o], at[o + 1], at[o + nx + 1], at[o + nx + 2]]; tri(a, b, c); tri(b, d, c); }
}

/** 층 그림과 자리를 읽는다. 가려진 팔은 borrow가 가리키는 팔을 빌린다 */
export async function load(name) {
  const spec = await (await fetch(`/tools/art/puppet/${name}.json`)).json(), img = new Image();
  img.src = `/art/characters/puppet/${name}.webp`; await img.decode();
  const g = Object.assign(document.createElement('canvas'), { width: N, height: N }).getContext('2d', { willReadFrequently: true });
  const layer = (d, p) => {
    g.clearRect(0, 0, N, N); g.drawImage(img, -PARTS.indexOf(p) * N, -DIRS.indexOf(d) * N);
    const px = g.getImageData(0, 0, N, N).data; let [x0, y0, x1, y1] = [N, N, 0, 0];
    for (let i = 3; i < px.length; i += 4) if (px[i] > 8) { const x = ((i - 3) / 4) % N, y = Math.floor((i - 3) / 4 / N); x0 = min(x0, x); x1 = max(x1, x); y0 = min(y0, y); y1 = max(y1, y); }
    return { px, box: [max(0, x0 - 2), max(0, y0 - 2), x1 + 3, y1 + 3] };
  };
  return DIRS.map((d) => {
    const s = spec[d], parts = Object.fromEntries(PARTS.filter((p) => s[p] || p === 'skirt').map((p) => [p, layer(d, p)])), arm = {};
    for (const side of ['R', 'L']) { const [from, which] = s.borrow?.[side] ?? [d, side]; arm[side] = { ...spec[from][which], part: layer(from, `arm${which}`) }; }
    // 옆모습에서 안쪽 다리는 원화에 조금만 보이므로 바깥 다리의 장화를 빌린다
    const shoe = Object.fromEntries(['R', 'L'].map((side) => { const [from, which] = s.borrow?.[`boot${side}`] ?? [d, side]; return [side, { kn: spec[from][which].kn, an: spec[from][which].an, part: layer(from, `boot${which}`) }]; }));
    return { ...s, parts, arm, shoe };
  });
}

/**
 * rig: load의 결과, poseFor(info): 자세, weapon(body, p, RH, n, phase): 무기, 무기는 몸과 따로 담는다.
 * p.rest는 원화의 선 자세에 가까운 정도(1이면 원화 그대로). p.fall은 쓰러진 각도(도)
 */
export function puppet(rig, poseFor, weapon) {
  const still = poseFor({ name: 'idle', i: 0, t: 0, phase: 0 });
  const render = (actor, dir, info, layer) => {
    const R = rig[dir], a = (dir * Math.PI) / 4, c = cos(a), s = sin(a), p = poseFor(info), w = p.rest ?? 0, fl = p.flutter, ph = info.phase ?? 0;
    const P = ([f, r, u]) => [(c * f - s * r) * UNIT, (0.5 * (s * f + c * r) - HIGH * u) * UNIT];
    const ground = [(R.R.an[0] + R.L.an[0]) / 2, (R.R.an[1] + R.L.an[1]) / 2 + 14];
    const up = (q, f, r, u) => bodyPoint(q, f, r, u);
    // 골반과 몸통
    const hipMove = P(sub([0, 0, p.hip], [0, 0, still.hip])), waist = add(R.waist, hipMove), neck = add(R.neck, P(sub(up(p, 0, 0, 37), up(still, 0, 0, 37))));
    const trunk = bone(R.waist, R.neck, waist, neck);
    const tw = p.twist ?? p.yaw, joints = {};
    for (const [n, side] of [[0, 'L'], [1, 'R']]) {
      const q = n ? 1 : -1, rest3 = (pose) => up(pose, 0, q * 13, 35.5);
      const src = R.arm[side], sh0 = R[side].sh, sh = add(trunk(sh0), P([-sin(tw) * q * 13, (cos(tw) - 1) * q * 13, 0]), 0.6);
      // 팔: 어깨에서 잰 팔꿈치와 손
      const reach = (pose) => { const o = rest3(pose), hand = n ? pose.R : pose.two ? add(pose.R, pose.blade, -6) : pose.L, [e, h] = joint(o, hand, 20, 20, (n ? pose.poleR : pose.poleL) ?? (n ? [-0.6, 0.6, -0.5] : [-0.3, -0.5, -0.8])); return { e: P(sub(e, o)), h: P(sub(h, o)), depth: s * (h[0] + e[0]) / 2 + c * (h[1] + e[1]) / 2, high: h[2] }; };
      const now = reach(p), then = reach(still);
      const mix = (k, own) => add(add(sh, now[k]), sub(own, then[k]), w);
      const A = { src, sh, el: mix('e', sub(src.el, src.sh)), ha: mix('h', sub(src.ha, src.sh)), depth: now.depth, high: now.high };
      // 다리: 발은 땅에서 잰 자리, 무릎은 골반과 발목 사이에서 굽은 만큼
      const leg = (pose) => { const ft = pose.stance[n], top = [0, q * 5.6, pose.hip - 2], [k, an] = joint(top, [ft[0], ft[1], ft[2] + 7 + max(0, -(pose.toe?.[n] ?? 0)) * 3.5], 27, 26, [1, q * 0.18, 0.1]); return { an: P(an), bend: P(sub(k, mid(top, an))) }; };
      const mid = (x, y) => x.map((v, i) => (v + y[i]) / 2), L0 = R[side], g1 = leg(p), g0 = leg(still);
      const hip = add(add(L0.hip, hipMove), P([-sin(p.yaw * 0.4) * q * 5.6, 0, 0])), an = add(add(ground, g1.an), sub(sub(L0.an, ground), g0.an), w);
      const kn = add(add(mid(hip, an), g1.bend, 1.25), sub(sub(L0.kn, mid(L0.hip, L0.an)), g0.bend.map((v) => v * 1.25)), w);
      joints[side] = { ...A, hip, kn, an, L0, near: s * p.stance[n][0] + c * p.stance[n][1] };
    }
    // ---------- 층마다 옮기는 법 ----------
    const wind = (x, y, k) => [sin(ph * (info.name === 'walk' ? 2 : 1) - k * 2.2) * k * (0.8 + abs(fl) * 1.6), cos(ph * (info.name === 'walk' ? 2 : 1) - k * 1.7) * k * (0.3 + abs(fl) * 0.9)];
    const headTurn = (Math.atan2(neck[0] - waist[0], waist[1] - neck[1]) - Math.atan2(R.neck[0] - R.waist[0], R.waist[1] - R.neck[1])) * 0.45 + (p.head ?? 0) * 0.07 * (c > 0.3 ? 1 : c < -0.3 ? -1 : 0), [ch, sh] = [cos(headTurn), sin(headTurn)];
    const back = P([-1, 0, 0]);
    const headMove = ([x, y]) => { const dx = x - R.neck[0], dy = y - R.neck[1], far = max(0, Math.hypot(dx, dy + 30) - 46) / 40, q = wind(x, y, far * 1.5); return [neck[0] + dx * ch - dy * sh + q[0] + back[0] * fl * far * 0.5, neck[1] + dx * sh + dy * ch + q[1] + back[1] * fl * far * 0.5]; };
    const legAt = (J, y) => { const { L0 } = J, t = (y - L0.hip[1]) / (L0.kn[1] - L0.hip[1]), A = sub(J.hip, L0.hip), B = sub(J.kn, L0.kn), E = sub(J.an, L0.an); return t < 1 ? add(A.map((v) => v * (1 - max(0, t))), B, max(0, t)) : add(B.map((v) => v * (1 - min(0.35, t - 1))), E, min(0.35, t - 1)); };
    const skirtMove = ([x, y]) => {
      const v = (y - R.waist[1]) / 180, base = y < R.waist[1] ? trunk([x, y]) : add([x, y], hipMove);
      if (v <= 0) return add(base, wind(x, y, 0.6));
      const [xl, xr] = [joints.L.L0.kn[0], joints.R.L0.kn[0]], [lo, hi] = [min(xl, xr) - 6, max(xl, xr) + 6], t = ease(lo, hi, x), wl = xl < xr ? 1 - t : t;
      const d = add(legAt(joints.L, y).map((q) => q * wl), legAt(joints.R, y), 1 - wl), out = max(0, lo - 30 - x, x - hi - 30) / 60, k = ease(0, 0.75, v) * (1 - 0.45 * min(1, out)), q = wind(x, y, v * 1.6 + out);
      return [base[0] + (d[0] - hipMove[0]) * k + back[0] * fl * v * v * 1.6 + q[0], base[1] + (d[1] - hipMove[1]) * k + back[1] * fl * v * v * 1.6 + q[1]];
    };
    const armMove = (A) => {
      const { src } = A, one = bone(src.sh, src.el, A.sh, A.el), two = bone(src.el, src.ha, A.el, A.ha, 0.82), d = sub(src.el, src.sh), l = len(d);
      const plate = ([x, y]) => [A.sh[0] + x - src.sh[0], A.sh[1] + y - src.sh[1]];
      return (q) => { const t = ((q[0] - src.sh[0]) * d[0] + (q[1] - src.sh[1]) * d[1]) / l / l, e = ease(0.72, 1.22, t), o = 0.45 * ease(0.35, -0.1, t), A1 = one(q), B1 = two(q), C1 = plate(q); return A1.map((v, i) => (v * (1 - o) + C1[i] * o) * (1 - e) + B1[i] * e); };
    };
    // 쓰러질 때는 몸 전체가 등 쪽으로 눕고, 칸의 가운데로 옮겨진다
    const fall = ((p.fall ?? 0) * Math.PI) / 180 * (c > 0.3 || dir === 2 ? -1 : 1), [cf, sf] = [cos(fall), sin(fall)], slide = [-sf * 205, -abs(sf) * 48];
    const place = ([x, y]) => { const dx = x - ground[0], dy = y - ground[1]; return [FOOT[0] * SS + (dx * cf - dy * sf + slide[0]) * PX * SS, FOOT[1] * SS + (dx * sf + dy * cf + slide[1]) * PX * SS]; };
    const draw = (part, move) => { const o = new ImageData(S, S); warp(o, part, (q) => place(move(q))); const k = canvas(); k.getContext('2d').putImageData(o, 0, 0); return k; };

    const limb = (J, side) => {
      const k = canvas(), g = k.getContext('2d'), [h, n, e] = [J.hip, J.kn, J.an].map(place);
      // 옷자락 사이로 비치는 바지. 대부분 가려진다
      g.lineCap = 'round'; g.lineJoin = 'round';
      for (const [col, wide, off] of [['#14151c', 1, 0], ['#23252f', 0.62, -2], ['#2d303c', 0.25, -4]]) { g.strokeStyle = col; g.lineWidth = 31 * PX * SS * wide; g.beginPath(); g.moveTo(h[0] + off, h[1]); g.lineTo(n[0] + off, n[1]); g.stroke(); g.lineWidth = 25 * PX * SS * wide; g.beginPath(); g.moveTo(n[0] + off, n[1]); g.lineTo(lerp(n[0], e[0], 0.55) + off, lerp(n[1], e[1], 0.55)); g.stroke(); }
      g.drawImage(draw(R.shoe[side].part, bone(R.shoe[side].kn, R.shoe[side].an, J.kn, J.an, 0.9)), 0, 0);
      return k;
    };
    const list = [], J = joints, front = dir >= 1 && dir <= 3, behind = (A) => A.depth < -4;
    const arm = (side) => list.push({ id: `arm${side}`, in: 'upper', make: () => draw(J[side].src.part, armMove(J[side])) });
    const sides = J.R.near < J.L.near ? ['R', 'L'] : ['L', 'R'], over = (side) => !behind(J[side]) && (front || J[side].high > 84);
    for (const q of sides) if (behind(J[q])) arm(q);
    for (const q of sides) list.push({ id: `leg${q}`, in: 'legs', make: () => limb(J[q], q) });
    list.push({ id: 'skirt', in: 'legs', make: () => draw(R.parts.skirt, skirtMove) }, { id: 'torso', in: 'upper', make: () => draw(R.parts.torso, trunk) });
    for (const q of sides) if (!behind(J[q]) && !over(q)) arm(q);
    list.push({ id: 'head', in: 'upper', make: () => draw(R.parts.head, headMove) });
    for (const q of sides) if (over(q)) arm(q);

    const out = canvas(), g = out.getContext('2d');
    if (layer !== 'gear') {
      for (const l of list) if (layer === 'body' || l.in === layer) g.drawImage(l.make(), 0, 0);
      return { canvas: tone(out), body: { lights: [] } };
    }
    // ---------- 무기 ----------
    // 화면에서 정한 손과 칼의 방향을 무기를 그리는 카메라의 좌표로 되돌려, 무기의 그림은 그대로 쓴다
    const flat = ([f, r, u]) => [c * f - s * r, 0.5 * (s * f + c * r) - 0.866 * u], toView = (v, extra = [0, 0]) => { let [x, y] = add(flat(v), extra); [x, y] = [x * cf - y * sf, x * sf + y * cf]; const l = Math.hypot(x, y); if (l > 0.995) { x *= 0.995 / l; y *= 0.995 / l; } return [x, y, Math.sqrt(max(0, 1 - x * x - y * y))]; };
    const hand = place(J.R.ha), own = sub(R.blade, flat(still.blade)).map((v) => v * w);
    const turnBack = (body, [x, y, z]) => [0, 1, 2].map((i) => body.view[0][i] * x + body.view[1][i] * y + body.view[2][i] * z);
    const k = SS * 0.95, blade = toView(p.blade, own);
    const shot = renderOrganic({ gear: true, scale: 0.95, line: actor.line, pose(body) { body.part = 'gear'; weapon(body, { ...p, blade: turnBack(body, blade), trail: p.trail && turnBack(body, toView(p.trail)) }, turnBack(body, [(hand[0] - FOOT[0] * SS) / k, (hand[1] - FOOT[1] * SS) / k, 0]), info.i, ph); } }, dir, info, 'gear');
    // 손가락과, 칼보다 앞에 있는 몸이 칼을 가린다
    const away = s * p.blade[0] + c * p.blade[1] < -0.3, after = list.findIndex((l) => l.id === 'armR'), h = shot.canvas.getContext('2d');
    h.setTransform(1, 0, 0, 1, 0, 0); h.globalCompositeOperation = 'destination-out';
    list.forEach((l, i) => { if (away || i > after) h.drawImage(l.make(), 0, 0); });
    const fist = canvas(), q = fist.getContext('2d'), grip = J.R.src, B = bone(grip.el, grip.ha, J.R.el, J.R.ha, 0.82), m = place(B(grip.ha));
    q.drawImage(draw(grip.part, armMove(J.R)), 0, 0); q.globalCompositeOperation = 'destination-in'; q.beginPath(); q.arc(m[0], m[1], 19 * PX * SS, 0, 7); q.fill();
    h.drawImage(fist, 0, 0); h.globalCompositeOperation = 'source-over';
    return shot;
  };
  return { render };
}
/** 작은 화면에서도 옷의 결이 보이도록 어두운 쪽을 들어 올리고, 그만큼 옅어진 색을 되살린다 */
function tone(c) {
  const g = c.getContext('2d'), im = g.getImageData(0, 0, S, S), d = im.data, lut = Array.from({ length: 256 }, (_, v) => min(255, 272 * (v / 255) ** 0.76));
  for (let i = 0; i < d.length; i += 4) if (d[i + 3]) { const c = [0, 1, 2].map((n) => lut[d[i + n]]), y = c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11; for (let n = 0; n < 3; n++) d[i + n] = y + (c[n] - y) * 1.25; }
  g.putImageData(im, 0, 0);
  return c;
}
