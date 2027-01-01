import { expect, it } from 'vitest';
import { run } from '../../tools/art/human.js';
import { joint } from '../../tools/art/paint.js';
import { bodyPoint } from '../../tools/art/runUpper.js';
import { poseOf as archer } from '../../tools/art/archerPose.js';
import { GRIP, poseOf as swordsman } from '../../tools/art/swordsmanPose.js';

/** 달리기의 관절. 시트에 그리는 여덟 칸(0, 5, 10 …)과 그 사이를 함께 본다 */
const N = 40;
const sub = (a, b) => a.map((v, i) => v - b[i]), add = (a, b) => a.map((v, i) => v + b[i]), len = (v) => Math.hypot(...v);
const angle = (a, b, c) => { const u = sub(a, b), w = sub(c, b); return (Math.acos(u.reduce((s, v, i) => s + v * w[i], 0) / len(u) / len(w)) * 180) / Math.PI; };
const JOBS = { archer: [archer, 6], swordsman: [swordsman, 6.5] };
/** 팔은 heroKit.js의 arm과 같은 어깨와 길이로 잰다. swing은 어깨에서 본 팔꿈치의 앞뒤 자리 */
const cycle = (poseOf) => Array.from({ length: N }, (_, i) => {
  const p = poseOf({ name: 'walk', i: 0, phase: (i / N) * Math.PI * 2 });
  const arm = (s, hand, pole) => { const sh = bodyPoint(p, 0, s * 13, 35.5), [el, h] = joint(sh, hand, 20, 20, pole); return { sh, el, h, bent: angle(sh, el, h), swing: el[0] - sh[0], loose: len(sub(h, hand)) }; };
  return { p, L: arm(-1, p.L, p.poleL), R: arm(1, p.R, p.poleR) };
});
const span = (list) => Math.max(...list) - Math.min(...list);
const correlate = (a, b) => { const m = (l) => l.reduce((s, v) => s + v, 0) / l.length, [x, y] = [m(a), m(b)]; const c = (p, q, u, v) => p.reduce((s, w, i) => s + (w - u) * (q[i] - v), 0); return c(a, b, x, y) / Math.sqrt(c(a, a, x, x) * c(b, b, y, y)); };

for (const [job, [poseOf, width]] of Object.entries(JOBS)) {
  const frames = cycle(poseOf), free = job === 'archer' ? 'R' : 'L', held = job === 'archer' ? 'L' : 'R';

  it(`${job}: 다리와 골반은 달리기 식 그대로다`, () => {
    frames.forEach(({ p }, i) => {
      const r = run((i / N) * Math.PI * 2, width);
      expect([p.stance, p.toe, p.hip]).toEqual([r.stance, r.toe, r.hip]);
      // 허리띠 아래의 점은 윗몸의 움직임과 상관없다
      const still = { ...p, twist: undefined, bend: 0, roll: 0, lift: 0 };
      for (const u of [0, 4, 9, 13]) expect(len(sub(bodyPoint(p, 9, 5, u), bodyPoint(still, 9, 5, u)))).toBeLessThan(1e-9);
    });
  });

  // 검객은 두 손으로 장검을 쥐므로 팔을 따로 젓지 않는다. 궁수만 빈팔과 활 든 팔을 나누어 잰다
  if (job === 'archer') it(`${job}: 두 팔은 서로 반대로, 반대쪽 다리와 함께 젓는다`, () => {
    const [l, r] = ['L', 'R'].map((k) => frames.map((f) => f[k].swing)), feet = frames.map((f) => f.p.stance[0][0] - f.p.stance[1][0]);
    expect(correlate(l, r)).toBeLessThan(-0.95);
    expect(correlate(r, feet)).toBeGreaterThan(0.9);
  });

  if (job === 'archer') it(`${job}: 어깨는 앞으로 나가는 팔을 따라 돈다`, () => {
    const right = frames.map((f) => f.R.sh[0] - f.L.sh[0]), arm = frames.map((f) => f.R.swing - f.L.swing);
    expect(correlate(right, arm)).toBeGreaterThan(0.95);
  });

  if (job === 'archer') it(`${job}: 빈팔은 윗팔이 앞뒤로 젓고, 팔꿈치는 직각쯤으로 굽힌 채다`, () => {
    const a = frames.map((f) => f[free]);
    expect(Math.max(...a.map((v) => v.swing))).toBeGreaterThan(2);
    expect(Math.min(...a.map((v) => v.swing))).toBeLessThan(-12);
    for (const v of a) { expect(v.bent).toBeGreaterThan(75); expect(v.bent).toBeLessThan(115); }
    expect(span(a.map((v) => v.bent))).toBeLessThan(25);
  });

  if (job === 'swordsman') it(`${job}: 두 손이 자루를 쥔 채 함께 움직이고, 두 팔꿈치가 펴지거나 꺾이지 않는다`, () => {
    for (const { p, L, R } of frames) {
      expect(len(sub(L.h, R.h))).toBeCloseTo(GRIP, 3);
      expect(len(sub(add(L.h, p.blade.map((v) => v * GRIP)), R.h))).toBeLessThan(1e-6);
      for (const v of [L, R]) { expect(v.bent).toBeGreaterThan(75); expect(v.bent).toBeLessThan(135); }
    }
    // 어깨가 크게 도는 만큼 팔꿈치도 접혔다 펴진다. 굳어 있어도, 펄럭여도 안 된다
    for (const k of ['L', 'R']) { const d = span(frames.map((f) => f[k].bent)); expect(d).toBeGreaterThan(8); expect(d).toBeLessThan(35); }
    // 어깨는 여전히 다리와 반대로 돈다
    const right = frames.map((f) => f.R.sh[0] - f.L.sh[0]), feet = frames.map((f) => f.p.stance[0][0] - f.p.stance[1][0]);
    expect(correlate(right, feet)).toBeGreaterThan(0.9);
  });

  if (job === 'archer') it(`${job}: 무기를 든 팔은 작게 젓고 팔꿈치가 펴지거나 꺾이지 않는다`, () => {
    const a = frames.map((f) => f[held]);
    expect(span(a.map((v) => v.swing))).toBeLessThan(span(frames.map((f) => f[free].swing)) * 0.6);
    for (const v of a) { expect(v.bent).toBeGreaterThan(90); expect(v.bent).toBeLessThan(150); }
    expect(span(a.map((v) => v.bent))).toBeLessThan(15);
  });

  it(`${job}: 손이 몸통을 뚫거나 어깨 위로 올라가거나 옆으로 벌어지지 않는다`, () => {
    for (const { p, L, R } of frames) for (const [s, a] of [[-1, L], [1, R]]) {
      expect(a.loose).toBeLessThan(1e-6); // 정한 자리에 손이 닿는다
      expect(a.h[2]).toBeLessThan(a.sh[2] - 6);
      const [f, r] = [a.h[0] - bodyPoint(p, 0, 0, a.h[2] - p.hip)[0], a.h[1]];
      expect((f / 10) ** 2 + (r / 12.5) ** 2, `${s} ${f.toFixed(1)} ${r.toFixed(1)}`).toBeGreaterThan(1);
      expect(s * r).toBeLessThan(26);
      expect(s * a.el[1]).toBeLessThan(26);
    }
  });

  it(`${job}: 칸과 칸 사이의 움직임이 고르고, 끝 칸이 첫 칸으로 이어진다`, () => {
    for (const k of ['L', 'R']) for (const at of ['sh', 'el', 'h']) {
      const step = frames.map((f, i) => sub(frames[(i + 1) % N][k][at], f[k][at])), jerk = step.map((v, i) => len(sub(step[(i + 1) % N], v)));
      expect(Math.max(...jerk), `${k} ${at}`).toBeLessThan(1);
    }
  });
}
