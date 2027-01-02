import { FOOT, FRAME, SS, PI, joint, lerp, sin, cos, max, min, abs } from '../paint.js';
import { renderOrganic } from '../organic.js';
import { bodyPoint } from '../runUpper.js';
import { GRIP } from '../swordsmanPose.js';

/**
 * 방향별 원화에서 나눈 층(layers.py)을 관절에 맞춰 움직인다. 그림체는 원화 그대로이고, 자세와 칸은 코드로 그린 캐릭터와 같다.
 * 관절의 자리는 몸 좌표(f 앞, r 오른쪽, u 위)로 정해 화면에 옮기고, 층마다 잘게 나눈 그물을 그 자리로 당긴다.
 */
const N = 512, S = FRAME * SS, PARTS = ['head', 'torso', 'skirt', 'armR', 'armL', 'bootR', 'bootL', 'sash', 'padR', 'padL', 'tassel'], DIRS = ['e', 'se', 's', 'sw', 'w', 'nw', 'n', 'ne'];
/** 원화 1px의 칸 안 크기, 몸 좌표 1의 원화 크기. 둘을 곱한 값이 발이 땅을 딛는 걸음의 길이(heroKit.js의 배율 0.95)와 맞아야 미끄러지지 않는다 */
const PX = 0.262, UNIT = 0.95 / PX, HIGH = 0.866;
/** 무사의 골격. 원화의 상체를 허리에서 어깨로 갈수록 넓히고(chest는 앞뒤, side는 옆모습), 팔과 어깨 갑옷을 굵게 한다 */
const FRAME_UP = { chest: 1.44, side: 1.45, joint: 1.3, arm: 1.34, fore: 1.24, hand: 1.12, pad: 1.3, rise: 6, tuck: 7 };
const ease = (a, b, x) => { const t = max(0, min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const add = (a, b, k = 1) => a.map((v, i) => v + b[i] * k), sub = (a, b) => a.map((v, i) => v - b[i]), len = (v) => Math.hypot(...v);
const mid = (x, y) => x.map((v, i) => (v + y[i]) / 2), wrap = (v) => Math.atan2(sin(v), cos(v)), angle = ([x, y]) => Math.atan2(y, x), spin = ([x, y], t) => [x * cos(t) - y * sin(t), x * sin(t) + y * cos(t)];
const clamp = (v, k) => max(-k, min(k, v));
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

/** 층 그림과 자리를 읽는다. src는 팔 그림의 관절 자리다(몸의 어깨와 따로 잰다) */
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
    const s = spec[d], parts = Object.fromEntries(PARTS.map((p) => [p, layer(d, p)])), arm = {};
    for (const side of ['R', 'L']) arm[side] = { ...s.src[side], part: layer(d, `arm${side}`) };
    // 장화가 원화의 다리와 다른 칸에서 왔으면 shoeSrc가 그 무릎과 발목의 자리다
    const shoe = Object.fromEntries(['R', 'L'].map((side) => [side, { kn: s[side].kn, an: s[side].an, ...s.shoeSrc?.[side], part: layer(d, `boot${side}`) }]));
    // 도포의 양옆 선. 허리 아래와 밑단에서 재어 곧게 잇는다
    const edge = (y) => { const { px } = parts.skirt, a = [], b = []; for (let j = y - 8; j <= y + 8; j++) { let l = N, r = 0; for (let i = 0; i < N; i++) if (px[(j * N + i) * 4 + 3] > 128) { l = min(l, i); r = max(r, i); } if (r) { a.push(l); b.push(r); } } const m = (v) => v.sort((x, y) => x - y)[v.length >> 1]; return [m(a), m(b)]; };
    return { ...s, parts, arm, shoe, robe: { top: edge(245), hem: edge(385) } };
  });
}

/**
 * rig: load의 결과, poseFor(info): 자세, weapon(body, p, RH, n, phase): 무기, 무기는 몸과 따로 담는다.
 * p.rest는 원화의 선 자세에 가까운 정도(1이면 원화 그대로), p.arms는 팔만 따로 정한 그 정도. p.fall은 쓰러진 각도(도)
 */
export function puppet(rig, poseFor, weapon) {
  const still = poseFor({ name: 'origin' });
  const render = (actor, dir, info, layer) => {
    const R = rig[dir], a = (dir * Math.PI) / 4, c = cos(a), s = sin(a), p = poseFor({ ...info, dir }), w = p.rest ?? 0, wa = p.arms ?? w, fl = p.flutter, ph = info.phase ?? 0;
    const P = ([f, r, u]) => [(c * f - s * r) * UNIT, (0.5 * (s * f + c * r) - HIGH * u) * UNIT];
    const ground = [(R.R.an[0] + R.L.an[0]) / 2, (R.R.an[1] + R.L.an[1]) / 2 + 14];
    const up = (q, f, r, u) => bodyPoint(q, f, r, u);
    // 골반과 몸통
    const hipMove = P(sub([0, 0, p.hip], [0, 0, still.hip])), waist = add(R.waist, hipMove), neck = add(R.neck, P(sub(up(p, 0, 0, 37), up(still, 0, 0, 37))));
    const axis = bone(R.waist, R.neck, waist, neck), wide = lerp(FRAME_UP.chest, FRAME_UP.side, abs(c) ** 3);
    // 허리는 그대로 두고 가슴과 어깨만 넓힌다. 어깨 끝은 조금 올려 목에서 처지지 않게 한다
    const broad = ([x, y], wide) => { const t = (R.waist[1] - y) / (R.waist[1] - R.neck[1]), m = lerp(R.waist[0], R.neck[0], t), z = ease(0.02, 0.62, t), far = min(1, abs(x - m) / 42); return [m + (x - m) * lerp(1.03, wide, z), y - FRAME_UP.rise * ease(0.3, 0.8, t) * far]; };
    const trunk = (q) => axis(broad(q, wide)), socket = (q) => axis(broad(q, min(wide, FRAME_UP.joint)));
    const tw = p.twist ?? p.yaw, joints = {};
    for (const [n, side] of [[1, 'R'], [0, 'L']]) {
      const q = n ? 1 : -1, rest3 = (pose) => up(pose, 0, q * 13, 35.5);
      const src = R.arm[side], sh0 = R[side].sh, sh = add(socket(sh0), P([-sin(tw) * q * 13, (cos(tw) - 1) * q * 13, 0]), 0.6);
      // 팔: 어깨에서 잰 팔꿈치와 손
      // 몸 좌표의 어깨와 원화의 어깨는 자리가 조금 다르다. 두 손으로 쥘 때 왼손이 자루에 닿도록 그 차이(gap)만큼 손을 옮겨 팔꿈치부터 다시 구한다
      const reach = (pose, gap = [0, 0]) => { const o = rest3(pose), hand = (n ? pose.R : pose.L).map((v, i) => v + gap[0] * [c, -s, 0][i] + gap[1] * [0.5 * s, 0.5 * c, -HIGH][i]), [e, h] = joint(o, hand, 20, 20, n ? pose.poleR : pose.poleL); return { e: P(sub(e, o)), h: P(sub(h, o)), depth: s * (h[0] + e[0]) / 2 + c * (h[1] + e[1]) / 2, high: h[2] }; };
      const aim = !n && p.two ? sub(sub(add(joints.R.ha, P(p.blade), -GRIP), sh), reach(p).h).map((v) => v / UNIT) : undefined, now = reach(p, aim), then = reach(still);
      const mix = (k, own) => add(add(sh, now[k]), sub(own, then[k]), wa);
      const A = { src, sh, el: mix('e', sub(src.el, src.sh)), ha: mix('h', sub(src.ha, src.sh)), depth: now.depth, high: now.high };
      // 다리: 발은 땅에서 잰 자리, 무릎은 골반과 발목 사이에서 굽은 만큼
      const leg = (pose) => { const ft = pose.stance[n], top = [0, q * 5.6, pose.hip - 2], [k, an] = joint(top, [ft[0], ft[1], ft[2] + 7 + max(0, -(pose.toe?.[n] ?? 0)) * 3.5], 27, 26, [1, q * 0.18, 0.1]); return { an: P(an), bend: P(sub(k, mid(top, an))) }; };
      const L0 = R[side], g1 = leg(p), g0 = leg(still);
      const hip = add(add(L0.hip, hipMove), P([-sin(p.yaw * 0.4) * q * 5.6, 0, 0])), an = add(add(ground, g1.an), sub(sub(L0.an, ground), g0.an), w);
      const kn = add(add(mid(hip, an), g1.bend, 1.25), sub(sub(L0.kn, mid(L0.hip, L0.an)), g0.bend.map((v) => v * 1.25)), w);
      joints[side] = { ...A, hip, kn, an, L0, near: s * p.stance[n][0] + c * p.stance[n][1] };
    }
    // ---------- 층마다 옮기는 법 ----------
    const wind = (x, y, k) => [sin(ph * (info.name === 'walk' ? 2 : 1) - k * 2.2) * k * (0.8 + abs(fl) * 1.6), cos(ph * (info.name === 'walk' ? 2 : 1) - k * 1.7) * k * (0.3 + abs(fl) * 0.9)];
    const headTurn = (Math.atan2(neck[0] - waist[0], waist[1] - neck[1]) - Math.atan2(R.neck[0] - R.waist[0], R.waist[1] - R.neck[1])) * 0.45 + (p.head ?? 0) * 0.07 * (c > 0.3 ? 1 : c < -0.3 ? -1 : 0), [ch, sh] = [cos(headTurn), sin(headTurn)];
    const back = P([-1, 0, 0]);
    const headMove = ([x, y]) => { const dx = x - R.neck[0], dy = y - R.neck[1], far = max(0, Math.hypot(dx, dy + 30) - 46) / 40, q = wind(x, y, far * 1.5); return [neck[0] + dx * ch - dy * sh + q[0] + back[0] * fl * far * 0.5, neck[1] + dx * sh + dy * ch + q[1] + back[1] * fl * far * 0.5]; };
    /**
     * 도포는 다리에 붙지 않고 제 폭을 지킨다. 허리에서 밑단까지 곧은 두 옆선을 잡고, 무릎이나 발이 그 선을 넘을 때만 그쪽 선을 밀어 낸다.
     * 사이의 주름은 두 선 사이에서 고르게 벌어지므로 물결치거나 접히지 않는다.
     */
    const robe = (() => {
      const y0 = 245, y1 = 385, ends = (y, k) => lerp(R.robe.top[k], R.robe.hem[k], (y - y0) / (y1 - y0)), top = R.waist[1], HEM = 405, drop = hipMove[1] * 0.3, J = [joints.L, joints.R];
      const shift = clamp((J[0].an[0] + J[1].an[0] - J[0].L0.an[0] - J[1].L0.an[0]) / 2 * 0.35, 22), gOf = (y) => max(0.35, min(0.9, (y - top - hipMove[1]) / (HEM + drop - top - hipMove[1])));
      const side = [0, 1].map((k) => {
        const q = k ? 1 : -1, far = k ? max : min, foot = far(J[0].an[0], J[1].an[0]), knee = J.reduce((a, b) => (q * b.kn[0] > q * a.kn[0] ? b : a)).kn;
        const hem = shift + q * min(34, 0.55 * max(0, q * (foot + q * 8 - ends(HEM, k) - shift))), gk = gOf(knee[1]);
        const push = min(54, max(0, q * (knee[0] + q * 24 - ends(top + gk * (HEM - top), k) - hipMove[0] - hem * gk)));
        const near = J.reduce((a, b) => (q * b.an[0] > q * a.an[0] ? b : a)), lift = max(-20, min(4, (near.an[1] - near.L0.an[1]) * 0.3));
        return { lift, at: (g) => hem * g + q * push * (g < gk ? sin((PI / 2) * (g / gk)) : 1 - 0.35 * (g - gk) / (1 - gk)) };
      });
      return ([x, y]) => {
        const g = max(0, min(1.05, (y - top) / (HEM - top))), [l, r] = [ends(y, 0), ends(y, 1)], t = max(-0.1, min(1.1, (x - l) / (r - l)));
        // 바람은 뒤따르는 쪽 자락을 더 끈다
        const trail = back[0] > 0 ? t : 1 - t, blow = fl * g * g * (0.35 + trail), q = wind(x, y, g * 1.5);
        return [lerp(side[0].at(g), side[1].at(g), t) + back[0] * blow * 1.7 + q[0], (drop - hipMove[1]) * g + lerp(side[0].lift, side[1].lift, t) * g * g + back[1] * blow * 1.2 + q[1]];
      };
    })();
    const skirtMove = ([x, y]) => {
      const lo0 = ease(R.waist[1] - 24, R.waist[1] + 12, y), up0 = axis([x, y]), base = up0.map((q, i) => q * (1 - lo0) + ([x, y][i] + hipMove[i]) * lo0);
      return y <= R.waist[1] ? add(base, wind(x, y, 0.6)) : add(base, robe([x, y]));
    };
    /**
     * 팔 하나. 어깨, 팔꿈치, 손목을 축으로 돌린다. 마디가 만나는 둘레는 자리가 아니라 각도를 섞어, 크게 굽혀도 팔이 가늘어지거나 접히지 않는다.
     * 어깨의 갑옷은 팔보다 덜 돌고, 손은 아래팔이 아니라 쥔 칼의 방향을 따른다(hold는 화면에서 칼이 놓인 방향).
     */
    const armMove = (A, hold) => {
      const { src, sh, el, ha } = A, u0 = sub(src.el, src.sh), f0 = sub(src.ha, src.el), [l1, l2] = [len(u0), len(f0)], [d1, d2] = [u0.map((v) => v / l1), f0.map((v) => v / l2)];
      const u1 = sub(el, sh), f1 = sub(ha, el), t1 = wrap(angle(u1) - angle(u0)), bend = wrap(angle(f1) - angle(f0) - t1), [k1, k2] = [u1, f1].map((v, i) => max(0.34, min(1.15, len(v) / [l1, l2][i])));
      // 보는 쪽으로 뻗어 짧아 보이는 마디는 뭉치지 않도록 가늘게 한다
      const slim = (k, fat) => lerp(0.82, fat, ease(0.36, 0.85, k)), fat1 = slim(k1, FRAME_UP.arm), fat2 = slim(k2, FRAME_UP.fore);
      // 손: 원화에서 쥔 칼과 지금 칼의 각도 차이. 앞뒤가 바뀐 것은 같은 주먹이므로 가까운 쪽으로 돌린다
      let wrist = 0; if (hold) { wrist = wrap(angle(hold) - angle(src.blade) - t1 - bend); if (wrist > PI / 2) wrist -= PI; if (wrist < -PI / 2) wrist += PI; wrist *= ease(0.15, 0.45, len(hold)); }
      const pull = (v, d, k, fat) => { const q = (v[0] * d[0] + v[1] * d[1]) * (k - 1), o = (v[1] * d[0] - v[0] * d[1]) * (fat - 1); return [v[0] + d[0] * q - d[1] * o, v[1] + d[1] * q + d[0] * o]; }, both = (v, e, a, b) => { const x = pull(v, d1, a, fat1), y = pull(v, d2, b, fat2); return x.map((q, i) => q * (1 - e) + y[i] * e); };
      return (q) => {
        const a = sub(q, src.sh), b = sub(q, src.el), t = (a[0] * d1[0] + a[1] * d1[1]) / l1, z = (b[0] * d2[0] + b[1] * d2[1]) / l2, e = ease(0.74, 1.26, t), w = ease(0.72, 0.9, z) * e;
        if (w > 0) return add(ha, spin(pull(sub(q, src.ha), d2, lerp(k2, FRAME_UP.hand, w), lerp(fat2, FRAME_UP.hand, w)), t1 + bend + wrist * w));
        if (t > 0.6) return add(el, spin(both(b, e, k1, k2), t1 + bend * e));
        return add(sh, spin(pull(a, d1, k1, fat1), t1 * lerp(0.45, 1, ease(-0.15, 0.55, t))));
      };
    };
    // 쓰러질 때는 몸 전체가 등 쪽으로 눕고, 칸의 가운데로 옮겨진다
    const fall = ((p.fall ?? 0) * Math.PI) / 180 * (c > 0.3 || dir === 2 ? -1 : 1), [cf, sf] = [cos(fall), sin(fall)], slide = [-sf * 205, -abs(sf) * 54];
    const place = ([x, y]) => { const dx = x - ground[0], dy = y - ground[1]; return [FOOT[0] * SS + (dx * cf - dy * sf + slide[0]) * PX * SS, FOOT[1] * SS + (dx * sf + dy * cf + slide[1]) * PX * SS]; };
    const draw = (part, move) => { const o = new ImageData(S, S); warp(o, part, (q) => place(move(q))); const k = canvas(); k.getContext('2d').putImageData(o, 0, 0); return k; };

    // 쥔 칼이 화면에서 놓이는 방향.
    const flat = ([f, r, u]) => [c * f - s * r, 0.5 * (s * f + c * r) - HIGH * u];
    const limb = (J, side) => {
      const k = canvas(), g = k.getContext('2d'), [n, e] = [J.kn, J.an].map(place);
      // 밑단 아래와 뒤로 찬 다리에서 보이는 바지의 정강이. 넓적다리는 늘 도포 안에 있다
      g.lineCap = 'round'; g.lineJoin = 'round';
      for (const [col, wide, off] of [['#10101c', 0.9, 0], ['#191a2e', 0.56, -2], ['#22233c', 0.22, -4]]) { g.strokeStyle = col; g.lineWidth = 25 * PX * SS * wide; g.beginPath(); g.moveTo(n[0] + off, n[1]); g.lineTo(lerp(n[0], e[0], 0.82) + off, lerp(n[1], e[1], 0.82)); g.stroke(); }
      // 옷 밖으로 비어져 나온 무릎 둘레는 지운다
      g.globalCompositeOperation = 'destination-out'; g.beginPath(); g.arc(lerp(n[0], e[0], 0.1), lerp(n[1], e[1], 0.1), 24 * PX * SS, 0, 7); g.fill(); g.globalCompositeOperation = 'source-over';
      g.drawImage(draw(R.shoe[side].part, bone(R.shoe[side].kn, R.shoe[side].an, J.kn, J.an, 0.9)), 0, 0);
      return k;
    };
    const list = [], J = joints, front = dir >= 1 && dir <= 3, behind = (A) => A.depth < -4;
    const bladeAt = flat(p.blade), hold = (side) => (side === 'R' || p.two ? bladeAt : undefined);
    /** 어깨 갑옷은 팔이 도는 만큼의 절반만 따라 돈다 */
    const padMove = (side) => { const { src, sh, el } = J[side], z = clamp(wrap(angle(sub(el, sh)) - angle(sub(src.el, src.sh))) * 0.36, J[side].depth < -4 || s < -0.1 ? 0.4 : 0.8), inward = sub(neck, sh), at = add(sh, [Math.sign(inward[0]) * min(FRAME_UP.tuck, abs(inward[0]) * 0.3), 2]); return (q) => add(at, spin(sub(q, R.pad[side]), z), FRAME_UP.pad); };
    const arm = (side, part = J[side].src.part, pad = true) => { list.push({ id: `arm${side}`, in: 'upper', make: () => draw(part, armMove(J[side], hold(side))) }); if (pad) list.push({ id: 'pad', in: 'upper', make: () => draw(R.parts[`pad${side}`], padMove(side)) }); };
    // 등을 보인 방향에서 윗팔은 몸 옆에, 손은 배 앞에 있으면 팔 하나가 몸통의 앞뒤에 걸친다. 아래팔은 몸통 뒤에, 윗팔만 몸통 위에 그린다
    const wraps = (side) => !behind(J[side]) && s < -0.1 && s * p[side][0] + c * p[side][1] < -4 && p[side][2] < 96;
    const sides = J.R.near < J.L.near ? ['R', 'L'] : ['L', 'R'], over = (side) => !behind(J[side]) && (front || (J[side].high > 84 && !wraps(side)));
    for (const q of sides) if (behind(J[q]) || wraps(q)) arm(q, undefined, !wraps(q));
    for (const q of sides) list.push({ id: `leg${q}`, in: 'legs', make: () => limb(J[q], q) });
    // 허리에 찬 칼집. 먼 쪽 허리에 있으면 옷자락 뒤로 꽁무니만 보인다
    const sheath = () => { const o = R.sash.at, m = skirtMove(o), z = Math.atan2(neck[0] - waist[0], waist[1] - neck[1]) * 0.5 + back[0] * fl * 0.02 + (dir >= 1 && dir <= 5 ? 0.16 : 0); list.push({ id: 'sash', in: 'legs', make: () => draw(R.parts.sash, (q) => add(m, spin(sub(q, o), z))) }); };
    if (!R.sash.over) sheath();
    list.push({ id: 'skirt', in: 'legs', make: () => draw(R.parts.skirt, skirtMove) });
    // 허리띠에 늘어뜨린 붉은 술. 매인 자리는 치마를 따르고, 끝은 걸음과 바람에 흔들린다
    const knot = skirtMove(R.tassel), swing = clamp(back[0] * fl * -0.11 + sin(ph * (info.name === 'walk' ? 2 : 1) - 0.8) * (0.05 + abs(fl) * 0.07), 0.7);
    list.push({ id: 'tassel', in: 'legs', make: () => draw(R.parts.tassel, (q) => add(knot, spin(sub(q, R.tassel), swing))) }, { id: 'torso', in: 'upper', make: () => draw(R.parts.torso, trunk) });
    if (R.sash.over) sheath();
    for (const q of sides) if (!behind(J[q]) && !over(q)) arm(q, wraps(q) ? upperArm(J[q].src) : undefined);
    list.push({ id: 'head', in: 'upper', make: () => draw(R.parts.head, headMove) });
    for (const q of sides) if (over(q)) arm(q);

    const out = canvas(), g = out.getContext('2d');
    if (layer !== 'gear') {
      for (const l of list) if (layer === 'body' || l.in === layer) g.drawImage(l.make(), 0, 0);
      return { canvas: tone(out), body: { lights: [] } };
    }
    // ---------- 무기 ----------
    // 화면에서 정한 손과 칼의 방향을 무기를 그리는 카메라의 좌표로 되돌려, 무기의 그림은 그대로 쓴다
    const toView = (v) => { let [x, y] = flat(v); [x, y] = [x * cf - y * sf, x * sf + y * cf]; const l = Math.hypot(x, y); if (l > 0.995) { x *= 0.995 / l; y *= 0.995 / l; } return [x, y, Math.sqrt(max(0, 1 - x * x - y * y))]; };
    const hand = place(J.R.ha);
    const turnBack = (body, [x, y, z]) => [0, 1, 2].map((i) => body.view[0][i] * x + body.view[1][i] * y + body.view[2][i] * z);
    const k = SS * 0.95, blade = toView(p.blade);
    const shot = renderOrganic({ gear: true, scale: 0.95, line: actor.line, pose(body) { body.part = 'gear'; weapon(body, { ...p, blade: turnBack(body, blade), trail: p.trail && turnBack(body, toView(p.trail)) }, turnBack(body, [(hand[0] - FOOT[0] * SS) / k, (hand[1] - FOOT[1] * SS) / k, 0]), info.i, ph); } }, dir, info, 'gear');
    // 손가락과, 칼보다 앞에 있는 몸이 칼을 가린다
    const away = s * p.blade[0] + c * p.blade[1] < -0.3, after = list.findLastIndex((l) => l.id === 'armR'), h = shot.canvas.getContext('2d'), hide = canvas(), cover = hide.getContext('2d');
    h.setTransform(1, 0, 0, 1, 0, 0); h.globalCompositeOperation = 'destination-out';
    list.forEach((l, i) => { if ((away || (i > after && l.id !== 'pad')) && !(l.id === 'sash' && c > 0)) cover.drawImage(l.make(), 0, 0); });
    // 등을 보인 방향에서 배 앞에 있는 자루 끝은 가까운 윗팔에 가린다
    if (s < -0.1) cover.drawImage(draw(upperArm(J.R.src), armMove(J.R, bladeAt)), 0, 0);
    for (const side of p.two ? ['R', 'L'] : ['R']) {
      const fist = canvas(), q = fist.getContext('2d'), m = place(J[side].ha);
      q.drawImage(draw(J[side].src.part, armMove(J[side], bladeAt)), 0, 0); q.globalCompositeOperation = 'destination-in'; q.beginPath(); q.arc(m[0], m[1], 14 * PX * SS, 0, 7); q.fill();
      cover.drawImage(fist, 0, 0);
    }
    h.drawImage(hide, 0, 0);
    // 칼의 빛과 자취도 몸에 가린다
    const { lights } = shot.body;
    shot.body.lights = [(g) => {
      const k = canvas(), q = k.getContext('2d'); q.setTransform(g.getTransform()); for (const l of lights) l(q);
      q.setTransform(1, 0, 0, 1, 0, 0); q.globalCompositeOperation = 'destination-out'; q.drawImage(hide, 0, 0);
      g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(k, 0, 0); g.restore();
    }];
    h.globalCompositeOperation = 'source-over';
    return shot;
  };
  return { render };
}
/** 팔 그림에서 팔꿈치 아래를 덜어 낸 윗팔 */
function upperArm({ part, el, ha }) {
  const px = part.px.slice(), d = sub(ha, el), l = len(d) ** 2;
  for (let i = 3; i < px.length; i += 4) if (px[i]) { const n = (i - 3) / 4, z = ((n % N - el[0]) * d[0] + (Math.floor(n / N) - el[1]) * d[1]) / l; px[i] *= 1 - ease(0.12, 0.3, z); }
  return { ...part, px };
}
/** 작은 화면에서도 옷의 결이 보이도록 어두운 쪽을 들어 올리고, 그만큼 옅어진 색을 되살린다 */
function tone(c) {
  const g = c.getContext('2d'), im = g.getImageData(0, 0, S, S), d = im.data, lut = Array.from({ length: 256 }, (_, v) => min(255, 272 * (v / 255) ** 0.67));
  for (let i = 0; i < d.length; i += 4) if (d[i + 3]) { const c = [0, 1, 2].map((n) => lut[d[i + n]]), y = c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11; for (let n = 0; n < 3; n++) d[i + n] = y + (c[n] - y) * 1.3; }
  g.putImageData(im, 0, 0);
  return c;
}
