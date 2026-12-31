import { PI, lerp, mix3, sin } from './paint.js';
import { add, run } from './human.js';
import { FREE, runUpper } from './runUpper.js';

/** 궁수의 자세. 관절의 자리만 정하고, 그림은 archer.js가 그린다 */

/** 기본 자세: 활을 왼손에 들고 살짝 낮춘 전투 준비 자세 */
const READY = {
  yaw: 0.25, lean: 2, hip: 57, stance: [[7, -8, 0], [-8, 9, 0]],
  L: [15, -17, 60], R: [9, 17, 58], bowUp: [0.35, -0.1, 0.93], bowFwd: [0.93, -0.1, -0.35], pull: 0, flutter: 0, head: 0,
};
/** 만작: 왼팔을 뻗고 오른손을 턱까지 당긴다 */
const DRAWN = {
  yaw: 1.05, lean: 0, hip: 55, stance: [[15, -7, 0], [-13, 8, 0]],
  L: [37, -3, 93], R: [-3, 9, 96], bowUp: [0, 0.06, 1], bowFwd: [1, 0, 0], pull: 1, flutter: 0.3, head: 0,
};
const mixPose = (a, b, t) => ({
  yaw: lerp(a.yaw, b.yaw, t), lean: lerp(a.lean, b.lean, t), hip: lerp(a.hip, b.hip, t),
  stance: a.stance.map((s, i) => mix3(s, b.stance[i], t)), L: mix3(a.L, b.L, t), R: mix3(a.R, b.R, t),
  bowUp: mix3(a.bowUp, b.bowUp, t), bowFwd: mix3(a.bowFwd, b.bowFwd, t), pull: 0, flutter: lerp(a.flutter, b.flutter, t), head: 0,
});

export function poseOf({ name, i, phase }) {
  if (name === 'idle') {
    const b = sin(phase);
    return { ...READY, hip: 57 + b * 0.6, chest: b * 1.0, L: add(READY.L, [0, 0, b]), R: add(READY.R, [0, 0, b]), flutter: b * 0.25 };
  }
  if (name === 'walk') {
    const r = run(phase);
    // 오른팔은 화살통을 스치지 않게 조금 벌려 젓고, 왼팔은 활을 옆구리 앞에 든 채 작게 젓는다.
    return runUpper(phase, { ...READY, ...r, yaw: 0.1 + r.swing * 0.2, lean: 9, flutter: 1 + sin(phase * 2) * 0.4, drag: 9 }, {
      bend: -2, arms: [{ mid: -13, amp: 11, flex: 64, bend: 4, out: 14, turn: -4, late: 0.02 }, { ...FREE, out: 20, turn: 2, cross: 16 }],
    });
  }
  if (name === 'attack') {
    const release = { ...DRAWN, R: [-15, 14, 95], pull: 0, L: [38, -4, 92] };
    return [
      { ...DRAWN, arrow: true }, { ...release, vib: 1.4 }, { ...release, R: [-13, 17, 88], vib: -0.8 },
      { ...mixPose(DRAWN, READY, 0.25), R: [-8, 9, 106] }, { ...mixPose(DRAWN, READY, 0.55), R: [0, 13, 92] }, mixPose(DRAWN, READY, 0.82),
    ][i];
  }
  if (name === 'skill') {
    const low = { ...DRAWN, hip: 45, lean: -5, stance: [[22, -9, 0], [-20, 9, 0]], flutter: 1.4, L: [36, -4, 86], R: [-7, 9, 88] };
    const shot = { ...low, pull: 0, lean: 6, R: [-23, 16, 84], L: [38, -4, 84], flutter: 1.9 };
    return [
      { ...low, arrow: true, power: 0.7 }, { ...low, arrow: true, power: 1, hip: 44 }, { ...shot, vib: 2, power: 0.6 },
      { ...shot, vib: -1.2, power: 0.25 }, { ...mixPose(shot, READY, 0.35), flutter: 1.1 }, mixPose(shot, READY, 0.75),
    ][i];
  }
  if (name === 'hit') return { ...READY, lean: i ? -5 : -11, hip: 54, L: [11, -23, 66], R: [13, 17, 80], flutter: -0.8, head: -3, wince: true };
  // 사망: 무릎이 꺾이며 뒤로 쓰러진다
  const k = i / 5, fall = Math.min(1, k * k * 1.15);
  return {
    ...READY, hip: lerp(54, 50, k), lean: -6 * (1 - k), pitch: fall * 1.5, drop: fall * -43 + sin(k * PI) * -9,
    stance: [[lerp(8, 4, k), -9, lerp(0, 1, k)], [lerp(-4, 8, k), 10, lerp(0, 4, k)]],
    L: mix3([14, -20, 70], [4, -33, 72], k), R: mix3([16, 14, 82], [6, 32, 82], k), flutter: -0.5 * (1 - k), wince: true, shut: k > 0.4,
    slide: k * 22,
  };
}
