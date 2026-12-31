import { PI, lerp, mix3, sin } from './paint.js';
import { add, run } from './human.js';
import { FREE, pitch, runUpper } from './runUpper.js';

/** 검객의 자세. 관절의 자리만 정하고, 그림은 swordsman.js가 그린다 */

const unit = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); };

/** 기본 자세: 오른손에 뽑아 든 칼을 앞으로 낮게 겨누고, 왼손은 칼집을 짚는다 */
const READY = {
  yaw: -0.2, lean: 3, hip: 55, stance: [[-9, -9, 0], [10, 8, 0]],
  L: [6, -14, 57], R: [17, 13, 62], blade: [0.8, -0.1, 0.42], flat: [0, 1, 0], flutter: 0, head: 0,
};
/** 자세를 섞는다. 칼끝은 둥글게 돌아간다 */
const mix = (a, b, t) => ({
  ...a, yaw: lerp(a.yaw, b.yaw, t), lean: lerp(a.lean, b.lean, t), hip: lerp(a.hip, b.hip, t), stance: a.stance.map((s, i) => mix3(s, b.stance[i], t)),
  L: mix3(a.L, b.L, t), R: mix3(a.R, b.R, t), blade: unit(mix3(a.blade, b.blade, t)), flutter: lerp(a.flutter, b.flutter, t), trail: undefined, power: 0,
});

export function poseOf({ name, i, phase }) {
  if (name === 'idle') {
    const b = sin(phase);
    return { ...READY, hip: 55 + b * 0.6, chest: b, L: add(READY.L, [0, 0, b * 0.6]), R: add(READY.R, [0, 0, b * 1.2]), blade: unit([0.8, -0.1, 0.42 + b * 0.02]), flutter: b * 0.25 };
  }
  if (name === 'walk') {
    // 칼은 오른쪽 뒤로 늘어뜨리고 달린다. 왼팔은 크게 젓고, 칼을 든 팔은 팔꿈치를 조금 굽힌 채 몸통의 반동만 따른다.
    const r = run(phase, 6.5);
    const p = runUpper(phase, { ...READY, ...r, yaw: 0.08 + r.swing * 0.22, lean: 12, flutter: 1.1 + sin(phase * 2) * 0.4, drag: 10 }, {
      bend: -4.5, arms: [{ ...FREE, out: 16, turn: 4, cross: 14 }, { mid: -46, amp: 8, flex: 48, bend: 4, out: 14, turn: -4, late: 0.02 }],
    });
    return { ...p, blade: unit(pitch([-0.86, 0.2, 0.3], -4 * p.foreR.lag)) };
  }
  if (name === 'attack') {
    // 오른쪽 위에서 왼쪽 아래로 크게 벤다. 세 번째 칸에서 칼이 앞을 지난다.
    const wide = [[-15, -8, 0], [18, 7, 0]];
    const up = { ...READY, yaw: 0.85, lean: -2, hip: 54, stance: [[-10, -9, 0], [9, 8, 0]], R: [-8, 20, 92], L: [16, -12, 78], blade: unit([-0.55, 0.45, 0.75]), flutter: -0.3 };
    const cut = { ...READY, yaw: 0.05, lean: 10, hip: 49, stance: wide, R: [31, 6, 74], L: [-4, -19, 68], blade: unit([0.93, 0.25, 0.05]), flutter: 1.2, trail: unit([0.35, 0.95, 0.75]) };
    const end = { ...READY, yaw: -0.85, lean: 11, hip: 48, stance: wide, R: [20, -20, 56], L: [-12, -18, 66], blade: unit([0.45, -0.85, -0.22]), flutter: 1.5, trail: unit([0.95, 0.3, 0.1]) };
    return [up, { ...mix(up, cut, 0.45), R: [14, 18, 88], blade: unit([0.35, 0.95, 0.75]), trail: unit([-0.4, 0.6, 0.8]) }, cut, end, mix(end, READY, 0.4), mix(end, READY, 0.75)][i];
  }
  if (name === 'skill') {
    // 두 손으로 머리 위까지 들어 올렸다가 온몸을 실어 내려친다.
    const deep = [[-21, -8, 0], [22, 7, 0]];
    const high = { ...READY, yaw: 0.15, lean: -7, hip: 55, stance: [[-12, -9, 0], [8, 8, 0]], R: [-2, 5, 112], L: [-3, -4, 108], blade: unit([-0.75, 0.05, 0.6]), flutter: 0.4, power: 0.7, two: true };
    const chop = { ...READY, yaw: 0, lean: 15, hip: 44, stance: deep, R: [33, 3, 70], L: [27, -4, 66], blade: unit([0.98, 0, 0.12]), flutter: 1.8, trail: unit([0.1, 0.05, 1]), power: 1, two: true };
    const low = { ...chop, lean: 18, hip: 42, R: [30, 2, 54], L: [24, -4, 52], blade: unit([0.9, -0.05, -0.32]), trail: unit([0.95, 0, 0.3]), power: 0.6, flutter: 2 };
    return [high, { ...high, lean: -9, hip: 57, blade: unit([-0.45, 0.05, 0.9]), power: 1 }, chop, low, { ...mix(low, READY, 0.35), two: false }, mix(low, READY, 0.75)][i];
  }
  if (name === 'hit') return { ...READY, lean: i ? -5 : -12, hip: 52, L: [10, -21, 70], R: [9, 22, 66], blade: unit([0.5, 0.7, 0.2]), flutter: -0.8, head: -3, wince: true };
  const k = i / 5, fall = Math.min(1, k * k * 1.15);
  return {
    ...READY, hip: lerp(53, 50, k), lean: -6 * (1 - k), pitch: fall * 1.5, drop: fall * -43 + sin(k * PI) * -9,
    stance: [[lerp(-8, 6, k), -9, 0], [lerp(10, 5, k), 10, lerp(0, 4, k)]],
    L: mix3([10, -20, 72], [6, -32, 80], k), R: mix3([16, 16, 78], [6, 33, 76], k), blade: unit(mix3([0.6, 0.5, 0.3], [0.15, 0.9, 0.1], k)), flutter: -0.5 * (1 - k), wince: true, shut: k > 0.4, slide: k * 22,
  };
}
