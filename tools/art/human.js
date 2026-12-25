import { capsule, column, ellipse, joint, lerp, limb, mix3, poly, smooth, stroke, vol, sin, cos, PI, abs, max } from './paint.js';

export const add = (a, b) => a.map((v, i) => v + b[i]);
/** 허리를 y만큼 튼 몸에서 앞 f, 오른쪽 r, 위 u인 점 */
export const yawed = (f, r, u, y) => [f * cos(y) - r * sin(y), f * sin(y) + r * cos(y), u];

/**
 * 달리기 한 바퀴(왼발, 오른발 한 번씩) 동안 나아가는 거리(그림 단위).
 * 게임은 이 거리를 나아갈 때마다 한 바퀴를 넘기므로, 땅을 디딘 발이 지면에 붙어 보인다.
 * src/characters/PlayerView.ts의 STRIDE와 맞아야 한다: STRIDE(칸) = RUN * 배율 / 67.9
 */
export const RUN = 146;
/** 한 바퀴 가운데 발이 땅에 붙어 있는 비율. 나머지는 몸이 떠서 나아가는 때다 */
const CONTACT = 0.3;
const REACH = (RUN * CONTACT) / 2;

/** t(0~1)에서의 발의 앞뒤 위치, 높이, 발끝이 들린 정도 */
function foot(t) {
  t = ((t % 1) + 1) % 1;
  if (t < CONTACT) return { f: REACH - RUN * t, u: 0, toe: t < 0.06 ? 0.5 : t > 0.22 ? -0.8 : 0 };
  // 땅을 찬 발은 뒤꿈치가 올라가며 접혔다가, 무릎을 앞으로 내며 다음 자리로 나간다.
  const k = (t - CONTACT) / (1 - CONTACT);
  const ease = k * k * (3 - 2 * k);
  return { f: lerp(-REACH, REACH + 3 * sin(k * PI), ease) - 9 * sin(k * PI) * (1 - k), u: sin(Math.pow(k, 0.72) * PI) * 19, toe: k < 0.4 ? -1.2 : 0.6 };
}
/** 달리는 자세의 아랫몸. 왼발은 0에서, 오른발은 0.5에서 땅을 디딘다 */
export function run(phase, width = 6) {
  const t = phase / (PI * 2);
  const [l, r] = [foot(t), foot(t + 0.5)];
  return {
    stance: [[l.f, -width, l.u], [r.f, width, r.u]], toe: [l.toe, r.toe],
    hip: 53.5 - 2.6 * cos((t - 0.15) * 4 * PI), swing: cos((t - 0.03) * 2 * PI),
  };
}

/** 다리 한 쌍. boot는 무릎 아래, band는 행전이나 가죽끈 */
export function legs(rig, p, { pants, boot, band, trim }) {
  const hip = [0, 0, p.hip];
  [-1, 1].forEach((side, i) => {
    const h = add(hip, yawed(0, side * 6, 0, p.yaw * 0.4));
    h[2] = p.hip - 2;
    const f = p.stance[i], toe = p.toe?.[i] ?? 0;
    // 발끝이 내려가면(음수) 뒤꿈치가 따라 올라간다.
    const ankle = [f[0], f[1], f[2] + 7 + max(0, -toe) * 3.5];
    const [knee, an] = joint(h, ankle, 27, 26, [1, side * 0.18, 0.1]);
    limb(rig, h, knee, 7, 5.6, pants);
    limb(rig, knee, an, 5.8, 4.4, boot, {
      bias: 0.3,
      detail: (g, A, B) => {
        for (const t of [0.12, 0.42, 0.72]) stroke(g, poly([[lerp(A[0], B[0], t) - 6, lerp(A[1], B[1], t) - 1], [lerp(A[0], B[0], t) + 6, lerp(A[1], B[1], t) + 1]], false), t < 0.2 ? trim : band, 1.3);
      },
    });
    limb(rig, [an[0] - 2, an[1], an[2] - 3], [an[0] + 8, an[1], an[2] - 4.5 + toe * 4], 4, 3, boot, { bias: 0.4 });
  });
}
export { capsule, column, ellipse, joint, lerp, limb, mix3, poly, smooth, stroke, vol, sin, cos, PI, abs, max };
