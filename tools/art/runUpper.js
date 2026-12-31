import { cos, max, min, PI, sin } from './paint.js';

/**
 * 달리는 윗몸. 다리(human.js의 run)는 그대로 두고 허리 위의 몸통, 어깨, 팔만 정한다.
 * 손의 자리를 바로 찍지 않고 어깨 → 팔꿈치 → 손목의 순서로 각도를 정하므로, 윗팔이 앞뒤로 크게 젓고 팔꿈치는 굽은 채로 따라간다.
 * 모두 한 바퀴(phase)의 이어지는 함수라 여덟 칸이 끊기지 않고 마지막 칸이 첫 칸으로 이어진다.
 */

/** 허리(u=13)에서 0, 어깨(u=35.5)에서 1. 허리띠와 겉옷 자락까지는 0이라 아랫몸이 바뀌지 않는다 */
const above = (u) => max(0, (u - 13) / 22.5);

/** 몸에서 앞 f, 오른쪽 r, 위 u인 점. 달릴 때만 허리 위를 따로 튼다(twist), 숙인다(bend), 기울인다(roll), 올린다(lift) */
export function bodyPoint(p, f, r, u) {
  const k = min(1, max(0.35, u / 26)), up = above(u), a = p.yaw * k + ((p.twist ?? p.yaw) - p.yaw) * min(1, up * 1.5);
  return [
    p.lean * (u / 30) + (p.bend ?? 0) * up + f * cos(a) - r * sin(a), f * sin(a) + r * cos(a),
    p.hip + u + (u > 14 && u < 34 ? (p.chest ?? 0) : 0) + min(1, up) * ((p.lift ?? 0) + ((p.roll ?? 0) * r) / 13),
  ];
}

const rad = (d) => (d * PI) / 180;
const UPPER = 20, FORE = 20;
/**
 * 팔 하나. swing은 윗팔의 각도(0은 곧게 아래, +는 앞), flex는 팔꿈치를 굽힌 각도, out은 윗팔이 옆으로 벌어진 각도, turn은 아래팔이 안쪽으로 모이는 각도(모두 도)
 * 손의 자리와 함께 팔꿈치가 놓일 쪽(pole)과 아래팔의 각도(fore)를 돌려준다.
 */
function armAt(p, side, { swing, flex, out, turn }) {
  const sh = bodyPoint(p, 0, side * 13, 35.5), a = p.twist;
  const dir = (deg, r) => { const c = cos(rad(r)), f = sin(rad(deg)) * c, s = side * sin(rad(r)); return [f * cos(a) - s * sin(a), f * sin(a) + s * cos(a), -cos(rad(deg)) * c]; };
  const pole = dir(swing, out), fore = dir(swing + flex, -turn);
  return { hand: sh.map((v, i) => v + pole[i] * UPPER + fore[i] * FORE), pole, fore: swing + flex };
}

/**
 * phase에서의 윗몸. lower는 다리와 골반까지의 자세(yaw, lean, hip)다.
 * 왼발이 가장 앞에 나갔다가 땅을 디디기 직전(-0.05)에 오른팔이 가장 앞에 있고, 어깨도 팔을 따라 골반과 반대로 돈다.
 * arms는 [왼팔, 오른팔]. 팔마다 mid(가운데 각도), amp(젓는 폭), flex, bend(앞으로 올 때 더 굽히는 각도), out, turn, late(몸보다 늦는 정도)
 */
export function runUpper(phase, lower, { bend, twist = 0.15, arms }) {
  const beat = (late = 0) => cos(phase - 2 * PI * (late - 0.05));
  const p = {
    ...lower, chest: 0, face: 0.04,
    twist: 0.04 - twist * beat(0.01), bend: bend + 0.7 * sin(phase * 2 - 0.4), roll: 0.8 * beat(0.08), lift: -0.5 * cos(phase * 2 - 1.9),
  };
  const [l, r] = arms.map((arm, i) => {
    const side = i ? 1 : -1, s = side * beat(arm.late), lag = side * beat((arm.late ?? 0) + 0.05);
    return { ...armAt(p, side, { swing: arm.mid + arm.amp * s, flex: arm.flex + (arm.bend ?? 0) * lag, out: arm.out, turn: arm.turn + (arm.cross ?? 0) * s }), s, lag };
  });
  return { ...p, L: l.hand, R: r.hand, poleL: l.pole, poleR: r.pole, foreL: l, foreR: r };
}

/** 빈손으로 젓는 팔. 팔꿈치는 직각쯤으로 굽힌 채 뒤로는 허리 옆, 앞으로는 가슴 앞까지 간다 */
export const FREE = { mid: -18, amp: 30, flex: 86, bend: 4, out: 13, turn: 8, cross: 12 };
/** 방향 v를 옆으로 누운 축(앞으로 숙이는 쪽이 +)으로 deg만큼 돌린다. 손에 쥔 무기가 아래팔을 따라 조금 돌 때 쓴다 */
export const pitch = ([f, r, u], deg) => { const c = cos(rad(deg)), s = sin(rad(deg)); return [f * c + u * s, r, u * c - f * s]; };
