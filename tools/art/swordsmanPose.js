import { PI, cos, sin } from './paint.js';
import { run } from './human.js';
import { lerp, mid, min, turn, unit } from './heroKit.js';
import { bodyPoint, runUpper } from './runUpper.js';

/**
 * 검객의 자세. 대기에서는 한 손으로, 그 밖의 동작에서는 두 손으로 장검을 쥔다. 관절의 자리만 정하고, 그림은 swordsman.js와 puppet/puppet.js가 그린다.
 * 몸 좌표는 f 앞, r 오른쪽, u 위다. R은 코등이 쪽 오른손, L은 자루 끝 쪽 왼손, poleR, poleL은 팔꿈치가 놓일 쪽, blade는 칼끝의 방향이다.
 * 왼손의 자리는 따로 정하지 않고 늘 오른손과 칼의 방향에서 나온다(held). 그래서 두 팔이 칼과 한 덩어리로 움직인다.
 * 사람의 팔이 할 수 있는 자세인지는 tests/unit/swordsmanPose.test.mjs가 모든 칸에서 잰다.
 */
/** 오른손에서 왼손까지의 거리 */
export const GRIP = 6.6;
const held = (p) => ({ ...p, two: true, L: p.R.map((v, n) => v - p.blade[n] * GRIP) });

/** 늘어뜨린 팔의 팔꿈치는 뒤, 바깥, 아래에 있다 */
const OUT = { poleR: [-0.5, 0.6, -0.6], poleL: [-0.5, -0.6, -0.6] };
const FEET = [[3, -10, 0], [-3, 10, 0]];
/** 원화의 선 자세(두 팔을 내림). 게임에는 나오지 않고, 원화의 관절 자리를 재는 기준으로만 쓴다(puppet.js) */
const origin = { ...OUT, yaw: 0, lean: 0, rest: 1, hip: 55, stance: FEET, L: [3, -17, 55], R: [5, 17, 55], blade: unit([0.4, 0.3, -0.85]), chest: 0, flutter: 0, head: 0 };
/** 대기. 두 발에 무게를 고르게 두고, 아랫배 앞에서 두 손으로 쥔 칼을 오른쪽 아래로 비껴 내린다. 숨을 따라 손과 칼끝이 조금 오르내린다 */
const stand = (phase) => {
  const b = sin(phase), late = sin(phase - 0.7);
  return held({ ...OUT, yaw: 0.06, lean: 0, rest: 1, arms: 0, hip: 55 + b * 0.35, stance: FEET, R: [14, 7, 61 + b * 0.6], blade: unit([0.3, 0.58, -0.76 + late * 0.012]), chest: b, flutter: b * 0.25, head: 0 });
};
/** 게임에 나오는 대기. 칼은 오른손 하나로 비껴 내리고, 왼손은 허리에 찬 칼집 위에 얹는다. 움직이기 시작하면 두 손으로 쥔다 */
const rest = (phase) => { const b = sin(phase); return { ...stand(phase), two: false, R: [11, 16, 57.5 + b * 0.6], L: [7, -15, 62 + b * 0.5], poleL: [-0.5, -0.8, -0.4] }; };
/** a에서 b로 t만큼. 칼끝은 둥글게 돌고, 빛의 자취는 남기지 않는다 */
const blend = (a, b, t) => held({
  ...a, yaw: lerp(a.yaw, b.yaw, t), lean: lerp(a.lean, b.lean, t), hip: lerp(a.hip, b.hip, t), stance: a.stance.map((s, i) => mid(s, b.stance[i], t)),
  R: mid(a.R, b.R, t), poleR: mid(a.poleR, b.poleR, t), poleL: mid(a.poleL, b.poleL, t), blade: turn(a.blade, b.blade, t),
  flutter: lerp(a.flutter, b.flutter, t), rest: lerp(a.rest ?? 0, b.rest ?? 0, t), arms: 0, chest: 0, trail: undefined, power: 0,
});

const WIDE = [[-15, -8, 0], [18, 7, 0]], DEEP = [[-21, -8, 0], [22, 7, 0]];
/**
 * 기본 공격. 두 손으로 칼을 오른쪽 어깨 위로 메고(0), 허리를 틀며 등 뒤로 넘겼다가(1), 몸이 먼저 풀리고 팔과 칼이 따라오며 왼쪽 아래로 벤다(2, 3).
 * 몸은 허리를 세운 채 낮춘다. 무거운 칼은 바로 서지 않는다. 벤 뒤에도 왼쪽 뒤로 더 흘러가며 몸을 끌고(4), 그다음에야 거둔다(5).
 * 세 번째 칸에서 칼이 앞을 지나며, 그때 피해가 들어간다.
 */
function attack(i, idle) {
  const lift = held({ yaw: 0.35, lean: -1, hip: 53, stance: [[-8, -9, 0], [7, 9, 0]], R: [15, 10, 84], poleR: [-0.3, 0.9, -0.5], poleL: [0.1, -0.7, -0.7], blade: unit([-0.2, 0.28, 0.94]), flutter: -0.2 });
  const top = held({ yaw: 0.75, lean: -4, hip: 52, stance: [[-13, -9, 0], [10, 8, 0]], R: [5, 14, 102], poleR: [-0.2, 1, -0.3], poleL: [0.5, -0.6, -0.6], blade: unit([-0.72, 0.3, 0.62]), flutter: -0.4 });
  const cut = held({ yaw: 0, lean: 6, hip: 46, stance: WIDE, R: [33, 2, 74], poleR: [-0.2, 0.8, -0.6], poleL: [-0.2, -0.8, -0.6], blade: unit([0.95, 0.1, 0.16]), flutter: 1.3, trail: unit([-0.1, 0.6, 0.8]) });
  const end = held({ yaw: -0.55, lean: 9, hip: 44, stance: DEEP, R: [25, -8, 56], poleR: [0.1, 0.8, -0.5], poleL: [-0.6, -0.7, -0.3], blade: unit([0.66, -0.56, -0.5]), flutter: 1.7, trail: unit([0.95, 0.15, 0.1]) });
  const drift = held({ yaw: -0.62, lean: 7, hip: 46, stance: WIDE, R: [20, -11, 57], poleR: [0.1, 0.8, -0.5], poleL: [-0.6, -0.7, -0.3], blade: unit([0.4, -0.68, -0.62]), flutter: 1 });
  return [lift, top, cut, end, drift, { ...held({ ...blend(drift, idle, 0.62), R: [20, 1, 59], blade: unit([0.68, -0.1, -0.72]) }), flutter: 0.3 }][i];
}
/** 무공. 얼굴 앞으로 들어(0) 머리 위로 젖힌 뒤(1), 온몸을 실어 내려친다(2, 3). 칼의 무게에 눌려 낮게 머물다가(4) 일어선다(5) */
function skill(i, idle) {
  const two = { poleR: [0, 0.9, -0.45], poleL: [0, -0.9, -0.45] };
  const raise = held({ ...two, yaw: 0.1, lean: -2, hip: 55, stance: [[-10, -9, 0], [8, 8, 0]], R: [20, 3, 91], blade: unit([-0.1, 0.05, 0.98]), flutter: 0, power: 0.5 });
  const high = held({ yaw: 0.1, lean: -7, hip: 56, stance: [[-12, -9, 0], [8, 8, 0]], R: [5, 3, 112], blade: unit([-0.94, 0.03, 0.32]), poleR: [0.5, 0.85, -0.1], poleL: [0.5, -0.85, -0.1], flutter: 0.4, power: 1 });
  const chop = held({ ...two, yaw: 0, lean: 9, hip: 43, stance: DEEP, R: [32, 2, 70], blade: unit([0.96, 0, 0.16]), flutter: 1.8, trail: unit([0.1, 0.05, 1]), power: 1 });
  const low = held({ ...chop, lean: 11, hip: 40, R: [32, 2, 50], blade: unit([0.9, -0.03, -0.4]), trail: unit([0.95, 0, 0.3]), power: 0.6, flutter: 2 });
  const sink = held({ ...low, lean: 9, hip: 42, R: [29, 3, 50], blade: unit([0.84, 0.04, -0.5]), trail: undefined, power: 0.2, flutter: 1.1 });
  return [raise, high, chop, low, sink, { ...blend(sink, idle, 0.62), flutter: 0.3 }][i];
}

/**
 * 달리기. 호위무사답게 허리를 세우고 앞을 보며, 두 손으로 쥔 칼을 오른쪽 옆구리에서 뒤로 길게 빼고 내달린다.
 * 팔을 따로 젓지 않고 어깨가 크게 도는 대로 두 손이 앞뒤로 함께 밀린다. 발을 디딜 때 손이 내려앉고, 무거운 칼끝은 손보다 늦게 따라온다.
 */
function walk(phase, dir) {
  const r = run(phase, 6.5), still = { mid: 0, amp: 0, flex: 60, out: 10, turn: 0 };
  const p = runUpper(phase, { ...r, yaw: 0.42 + r.swing * 0.26, lean: 13, flutter: 1.7 + sin(phase * 2) * 0.6, drag: 10, head: -1, stream: 1 }, { bend: -2, twist: 0.34, arms: [still, still] });
  // drive: 어깨가 팔을 앞으로 밀어 내는 정도, drop: 발이 땅을 디딜 때의 무게, lag: 칼끝이 늦는 정도
  const drive = cos(phase + 0.3), drop = sin(phase * 2 - 0.9), lag = cos(phase - 0.75), sink = sin(phase * 2 - 1.9);
  const at = bodyPoint(p, 12 + drive * 3, 9.2 + drive * 1.2, 7.8 + drop * 1.4);
  // 뒤로 뺀 칼이 남서쪽에서는 몸 뒤로 곧장, 서쪽에서는 도포 뒤로 숨는다. 남서쪽은 칼끝을 오른쪽 바깥으로 돌리고, 서쪽은 더 눕혀 칼날을 드러낸다
  const blade = dir === 3 ? [-0.12 + lag * 0.1, 0.86 + lag * 0.05, -0.46 - sink * 0.09] : dir === 4 ? [-0.95 + lag * 0.10, 0.20 + lag * 0.05, -0.32 - sink * 0.07] : [-0.66 + lag * 0.1, 0.42 + lag * 0.08, -0.44 - sink * 0.09];
  return held({ ...p, poleR: [-0.38, 0.48, -0.68], poleL: [-0.18, -1, -0.2], R: at, blade: unit(blade) });
}

export function poseOf(info) {
  const { name, i = 0, phase = 0, dir } = info;
  if (name === 'origin') return origin;
  const idle = stand(0);
  if (name === 'walk') return walk(phase, dir);
  if (name === 'attack') return attack(i, idle);
  if (name === 'skill') return skill(i, idle);
  // 맞는 순간 상체가 젖혀지고 무릎이 꺾이며, 두 손은 자루를 놓지 않고 가슴 앞으로 끌려온다
  const hurt = held({ ...OUT, yaw: 0.2, lean: -10, hip: 51, stance: [[-12, -9, 0], [11, 9, 0]], R: [9, 9, 69], blade: unit([0.5, 0.62, -0.1]), flutter: -1, head: -3 });
  if (name === 'hit') return i ? { ...blend({ ...hurt, lean: -5, hip: 52 }, idle, 0.45), head: -1, flutter: -0.4 } : hurt;
  if (name === 'death') {
    // 무릎이 꺾이며 등 쪽으로 눕는다. 칼은 두 손에 쥔 채 몸을 따라 눕는다
    const k = i / 5;
    const laid = { ...idle, poleR: [-0.3, 0.8, -0.5], poleL: [-0.2, -0.9, -0.4], R: [12, 5, 63], blade: unit([0.14, 0.22, -0.96]) };
    return { ...blend({ ...hurt, lean: -8 }, laid, [0.3, 0.45, 0.7, 0.9, 1, 1][i]), hip: 55 - 9 * sin(min(1, k * 1.5) * PI), flutter: lerp(-0.8, 0, k), fall: [5, 20, 46, 74, 88, 86][i] };
  }
  return rest(phase);
}
