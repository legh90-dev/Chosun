import { expect, it } from 'vitest';
import { joint } from '../../tools/art/paint.js';
import { bodyPoint } from '../../tools/art/runUpper.js';
import { GRIP, poseOf } from '../../tools/art/swordsmanPose.js';

/** 검객의 모든 칸(대기 4, 달리기 8, 공격 6, 무공 6, 피격 2, 쓰러짐 6)에서 두 팔과 칼이 사람이 할 수 있는 자세인지 여덟 방향 모두에서 잰다. 달리기는 방향에 따라 칼의 각도가 다르다 */
const COUNT = { idle: 4, walk: 8, attack: 6, skill: 6, hit: 2, death: 6 };
const sub = (a, b) => a.map((v, i) => v - b[i]), len = (v) => Math.hypot(...v), dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0);
const between = (a, b) => (Math.acos(Math.max(-1, Math.min(1, dot(a, b) / len(a) / len(b)))) * 180) / Math.PI;
const all = [0, 1, 2, 3, 4, 5, 6, 7].flatMap((dir) => Object.entries(COUNT).flatMap(([name, n]) => Array.from({ length: n }, (_, i) => {
  const p = poseOf({ name, i, t: i / n, phase: (i / n) * Math.PI * 2, dir });
  const arm = (side, hand, pole) => { const sh = bodyPoint(p, 0, side * 13, 35.5), [el, h] = joint(sh, hand, 20, 20, pole); return { sh, el, h, hand, upper: sub(el, sh), fore: sub(h, el), bent: 180 - between(sub(el, sh), sub(h, el)) }; };
  return { at: `${name} ${i}`, dir, name, p, R: arm(1, p.R, p.poleR), L: arm(-1, p.L, p.poleL) };
})));
/** 화면에서 칼날이 뻗은 길이. 1이면 온전한 길이다 */
const seen = ({ dir, p }) => { const a = (dir * Math.PI) / 4, [f, r, u] = p.blade; return Math.hypot(Math.cos(a) * f - Math.sin(a) * r, 0.5 * (Math.sin(a) * f + Math.cos(a) * r) - 0.866 * u); };
/** 방향과 상관없는 것은 동쪽의 서른두 칸으로 본다 */
const frames = all.filter((f) => f.dir === 0);

it('손이 늘 팔이 닿는 곳에 있어 팔의 길이가 칸마다 같다', () => {
  for (const f of all) for (const a of [f.R, f.L]) {
    expect(len(sub(a.h, a.hand)), `${f.dir} ${f.at}`).toBeLessThan(1e-6);
    expect([len(a.upper), len(a.fore)].map((v) => +v.toFixed(3)), `${f.dir} ${f.at}`).toEqual([20, 20]);
  }
});
it('팔꿈치가 완전히 펴지거나 팔이 포개지지 않는다', () => {
  for (const f of all) for (const a of [f.R, f.L]) { expect(a.bent, `${f.dir} ${f.at}`).toBeGreaterThan(50); expect(a.bent, `${f.dir} ${f.at}`).toBeLessThan(172); }
});
it('팔꿈치가 뒤로 꺾이지 않는다', () => {
  // 팔꿈치는 아래팔을 앞이나 위로만 접는다. 윗팔 둘레의 회전축이 몸의 왼쪽을 향하면 바르게 접힌 것이다
  for (const f of all) for (const a of [f.R, f.L]) {
    const [u, v] = [a.upper, a.fore], axis = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], turn = f.p.twist ?? f.p.yaw;
    expect(dot(axis, [-Math.sin(turn), Math.cos(turn), 0]) / len(axis), `${f.dir} ${f.at}`).toBeLessThan(0.2);
  }
});
it('팔꿈치가 몸통 안으로 들어가지 않는다', () => {
  for (const f of all) for (const [side, a] of [[1, f.R], [-1, f.L]]) {
    const o = bodyPoint(f.p, 0, 0, a.el[2] - f.p.hip), d = sub(a.el, o);
    if (a.el[2] - f.p.hip < 36) expect((d[0] / 9) ** 2 + (d[1] / 11.5) ** 2, `${f.at} ${side}`).toBeGreaterThan(1);
  }
});
it('칼은 아래팔에서 손목이 꺾일 수 있는 만큼만 기운다', () => {
  for (const f of all) { const w = between(f.R.fore, f.p.blade); expect(w, `${f.dir} ${f.at}`).toBeGreaterThan(5); expect(w, `${f.dir} ${f.at}`).toBeLessThan(118); }
});
it('대기에서는 한 손으로, 그 밖의 모든 칸에서는 두 손으로 자루를 쥔다', () => {
  expect(all.length).toBe(256);
  for (const f of all) {
    const at = `${f.dir} ${f.at}`, line = sub(f.L.h, f.R.h);
    expect(f.p.two, at).toBe(f.name !== 'idle');
    if (f.p.two) { expect(len(line), at).toBeCloseTo(GRIP, 3); expect(between(line, f.p.blade), at).toBeGreaterThan(179.9); }
    else { // 왼손은 자루에서 떨어져 왼쪽 허리의 칼집 위에 있다
      expect(len(line), at).toBeGreaterThan(GRIP * 3); expect(f.L.h[1], at).toBeLessThan(-10); expect(Math.abs(f.L.h[2] - f.p.hip), at).toBeLessThan(12);
    }
  }
});
it('달릴 때 앞모습과 서쪽에서 칼날이 짧아 보이거나 몸 뒤로 숨지 않는다', () => {
  // 고치기 전 보이는 길이는 남쪽 0.47, 남서쪽 0.53이었다
  const across = ({ dir, p }) => Math.abs(Math.cos((dir * Math.PI) / 4) * p.blade[0] - Math.sin((dir * Math.PI) / 4) * p.blade[1]);
  for (const f of all.filter((v) => v.name === 'walk' && [2, 3, 4].includes(v.dir))) { expect(seen(f), `${f.dir} ${f.at}`).toBeGreaterThan(0.7); expect(across(f), `${f.dir} ${f.at}`).toBeGreaterThan(0.6); }
});
it('앞모습과 서쪽의 공격과 무공에서도 칼날이 짧아 보이지 않는다', () => {
  // 고치기 전 남쪽의 내려치는 칸은 칼끝이 화면을 똑바로 향해 0.35였다
  for (const f of all.filter((v) => ['attack', 'skill'].includes(v.name) && [2, 3, 4].includes(v.dir))) expect(seen(f), `${f.dir} ${f.at}`).toBeGreaterThan(0.6);
});
it('북서쪽 대기와 북쪽 무공에서 칼이 몸 뒤로 숨지 않는다', () => {
  // 몸통 뒤에서 나온 칼날이 화면에서 가로로 뻗은 몫. 몸통의 반 너비는 17이고 칼의 길이는 46이다
  const out = ({ dir, p }) => { const a = (dir * Math.PI) / 4, x = ([f, r]) => Math.cos(a) * f - Math.sin(a) * r; return (x(p.R) + x(p.blade) * 46 - 17) / 46; };
  // 고치기 전 가장 적은 칸은 대기 0.52, 내려친 뒤의 무공 0.40이었다
  const least = (dir, name, from) => Math.min(...all.filter((f) => f.dir === dir && f.name === name && Number(f.at.split(' ')[1]) >= from).map(out));
  expect(least(5, 'idle', 0)).toBeGreaterThan(0.6);
  expect(least(6, 'skill', 3)).toBeGreaterThan(0.7);
});
it('북동쪽 공격과 북서쪽 무공에서 벤 뒤의 칼이 몸 뒤로 숨지 않는다', () => {
  // 칼끝이 몸의 가운데에서 바깥으로 나간 거리. 고치기 전 가장 적은 칸은 북동쪽 41.7, 북서쪽 51.9였다
  const reach = (dir, name, slots) => Math.min(...all.filter((f) => f.dir === dir && slots.includes(f.at)).map(({ p }) => { const a = (dir * Math.PI) / 4, x = ([f, r]) => Math.cos(a) * f - Math.sin(a) * r; return Math.abs(x(p.R) + x(p.blade) * 46); }));
  expect(reach(7, 'attack', ['attack 3', 'attack 4'])).toBeGreaterThan(54);
  expect(reach(5, 'skill', ['skill 3', 'skill 4', 'skill 5'])).toBeGreaterThan(54);
  // 벤 칼은 칸마다 내려가기만 한다. 되튀면 동작이 끊겨 보인다
  for (const [dir, name] of [[7, 'attack'], [5, 'skill']]) { const u = [2, 3, 4, 5].map((i) => all.find((f) => f.dir === dir && f.at === `${name} ${i}`).p.blade[2]); for (const i of [1, 2, 3]) expect(u[i], `${dir} ${name} ${i + 2}`).toBeLessThan(u[i - 1]); }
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
