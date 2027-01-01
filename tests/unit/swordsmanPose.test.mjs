import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { joint } from '../../tools/art/paint.js';
import { bodyPoint } from '../../tools/art/runUpper.js';
import { GRIP, poseOf } from '../../tools/art/swordsmanPose.js';

/** 검객의 모든 칸(대기 4, 달리기 8, 공격 6, 무공 6, 피격 2, 쓰러짐 6)에서 두 팔과 칼이 사람이 할 수 있는 자세인지 잰다. 여덟 방향이 같은 자세를 쓴다 */
const COUNT = { idle: 4, walk: 8, attack: 6, skill: 6, hit: 2, death: 6 };
const sub = (a, b) => a.map((v, i) => v - b[i]), len = (v) => Math.hypot(...v), dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0);
const between = (a, b) => (Math.acos(Math.max(-1, Math.min(1, dot(a, b) / len(a) / len(b)))) * 180) / Math.PI;
const frames = Object.entries(COUNT).flatMap(([name, n]) => Array.from({ length: n }, (_, i) => {
  const p = poseOf({ name, i, t: i / n, phase: (i / n) * Math.PI * 2 });
  const arm = (side, hand, pole) => { const sh = bodyPoint(p, 0, side * 13, 35.5), [el, h] = joint(sh, hand, 20, 20, pole); return { sh, el, h, hand, upper: sub(el, sh), fore: sub(h, el), bent: 180 - between(sub(el, sh), sub(h, el)) }; };
  return { at: `${name} ${i}`, name, p, R: arm(1, p.R, p.poleR), L: arm(-1, p.L, p.poleL) };
}));

it('손이 늘 팔이 닿는 곳에 있어 팔의 길이가 칸마다 같다', () => {
  for (const f of frames) for (const a of [f.R, f.L]) {
    expect(len(sub(a.h, a.hand)), f.at).toBeLessThan(1e-6);
    expect([len(a.upper), len(a.fore)].map((v) => +v.toFixed(3)), f.at).toEqual([20, 20]);
  }
});
it('팔꿈치가 완전히 펴지거나 팔이 포개지지 않는다', () => {
  for (const f of frames) for (const a of [f.R, f.L]) { expect(a.bent, f.at).toBeGreaterThan(50); expect(a.bent, f.at).toBeLessThan(172); }
});
it('팔꿈치가 뒤로 꺾이지 않는다', () => {
  // 팔꿈치는 아래팔을 앞이나 위로만 접는다. 윗팔 둘레의 회전축이 몸의 왼쪽을 향하면 바르게 접힌 것이다
  for (const f of frames) for (const a of [f.R, f.L]) {
    const [u, v] = [a.upper, a.fore], axis = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], turn = f.p.twist ?? f.p.yaw;
    expect(dot(axis, [-Math.sin(turn), Math.cos(turn), 0]) / len(axis), f.at).toBeLessThan(0.2);
  }
});
it('팔꿈치가 몸통 안으로 들어가지 않는다', () => {
  for (const f of frames) for (const [side, a] of [[1, f.R], [-1, f.L]]) {
    const o = bodyPoint(f.p, 0, 0, a.el[2] - f.p.hip), d = sub(a.el, o);
    if (a.el[2] - f.p.hip < 36) expect((d[0] / 9) ** 2 + (d[1] / 11.5) ** 2, `${f.at} ${side}`).toBeGreaterThan(1);
  }
});
it('칼은 아래팔에서 손목이 꺾일 수 있는 만큼만 기운다', () => {
  for (const f of frames) { const w = between(f.R.fore, f.p.blade); expect(w, f.at).toBeGreaterThan(5); expect(w, f.at).toBeLessThan(118); }
});
it('모든 동작의 모든 칸에서 두 손이 자루를 쥔다', () => {
  expect(frames.length).toBe(32);
  for (const f of frames) { expect(f.p.two, f.at).toBe(true); const line = sub(f.L.h, f.R.h); expect(len(line), f.at).toBeCloseTo(GRIP, 3); expect(between(line, f.p.blade), f.at).toBeGreaterThan(179.9); }
});
it('공격과 무공은 세 번째 칸에서 칼이 앞을 지난다', () => {
  for (const name of ['attack', 'skill']) { const { p } = frames.find((f) => f.at === `${name} 2`); expect(p.blade[0], name).toBeGreaterThan(0.9); expect(p.trail, name).toBeTruthy(); }
});
it('무거운 칼은 벤 뒤에도 같은 쪽으로 더 흐르고, 몸이 먼저 돈 뒤 칼이 따라온다', () => {
  const a = frames.filter((f) => f.name === 'attack').map((f) => f.p);
  expect(a[4].blade[1]).toBeLessThan(a[3].blade[1]); // 왼쪽으로 더 간다
  expect(a[4].yaw).toBeLessThan(a[3].yaw);
  expect(a[1].yaw - a[2].yaw).toBeGreaterThan(0.6);
  expect(a[2].hip).toBeLessThan(a[1].hip); // 내디디며 무게를 싣는다
  const s = frames.filter((f) => f.name === 'skill').map((f) => f.p);
  expect(s[4].R[2] - s[3].R[2]).toBeLessThan(2); // 내려친 칼은 바로 들리지 않는다
});
it('대기에서는 몸의 가운데가 두 발 사이에 있고 칼끝이 땅을 뚫지 않는다', () => {
  for (const { p, at } of frames.filter((f) => f.name === 'idle')) {
    for (const k of [0, 1]) { const feet = p.stance.map((v) => v[k]), c = bodyPoint(p, 0, 0, 20)[k]; expect(c, at).toBeGreaterThanOrEqual(Math.min(...feet)); expect(c, at).toBeLessThanOrEqual(Math.max(...feet)); }
    expect(p.R[2] + p.blade[2] * 50, at).toBeGreaterThan(4);
  }
});
it('장검은 휘지 않고, 칠지도는 길이와 그림이 그대로다', () => {
  const code = readFileSync('tools/art/swordsman.js', 'utf8');
  expect(code).not.toMatch(/curve/);
  expect(code).toContain("withSword({ art: true, span: 49.5, length: 43, wide: 1.7, trail: '70,190,235', glow: '40,205,200', glowSize: 9 })");
});
