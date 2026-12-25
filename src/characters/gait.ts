import { DIRS, SLOTS } from '../assets/sheetLayout';
import { groundToDir8, type Dir8 } from '../systems/iso';
import type { Vec2 } from '../systems/math';

/**
 * 달리기 한 바퀴(두 걸음) 동안 나아가는 거리(칸).
 * tools/art/human.js의 RUN(146)에 그림 배율(0.95 x 0.86)을 곱하고 한 칸의 화면 길이(67.9px)로 나눈 값이다.
 * 둘이 어긋나면 땅을 디딘 발이 미끄러진다.
 */
export const STRIDE = (146 * 0.95 * 0.86) / 67.9;
/** 이보다 느리면 벽에 막혔거나 멈춘 것으로 보고 발을 구르지 않는다(칸/초) */
const STILL = 0.35;
/** 몸이 공중에 뜬 달리기 칸. 회피로 미끄러지듯 움직일 때 쓴다 */
const AIRBORNE = 3;

export interface Gait {
  /** 실제로 움직인 방향(지면 기준 단위 벡터) */
  dir: Vec2;
  /** 실제 빠르기(칸/초) */
  speed: number;
  /** 지금까지 달린 거리(칸) */
  travel: number;
}

const stepAt = (travel: number): number => Math.floor((((travel / STRIDE) % 1) + 1) * SLOTS.walk.count) % SLOTS.walk.count;

/**
 * 달린 거리로 정한 발 모양. step은 달리기의 몇 번째 칸인지이며, 멈춰 있으면 null이다.
 * aim(겨눈 쪽)이 있으면 다리만의 방향도 돌려준다. 물러나면서 겨눌 때는 겨눈 쪽을 보고 뒷걸음질한다.
 */
export function gaitPose(gait: Gait, dashing: boolean, aim: Vec2 | null): { step: number | null; legs: { dir: Dir8; step: number } | null } {
  if (dashing) return { step: AIRBORNE, legs: null };
  if (gait.speed < STILL) return { step: null, legs: null };
  const step = stepAt(gait.travel);
  if (!aim) return { step, legs: null };
  const back = aim.x * gait.dir.x + aim.y * gait.dir.y < -0.2;
  const dir = groundToDir8(back ? { x: -gait.dir.x, y: -gait.dir.y } : gait.dir);
  return { step, legs: { dir, step: back ? SLOTS.walk.count - 1 - step : step } };
}

/** 가까운 쪽으로 45도 돌아선다. 목표가 그 안이면 목표를 그대로 돌려준다. */
export function turnToward(from: Dir8, to: Dir8): Dir8 {
  const gap = (to - from + DIRS) % DIRS;
  if (gap === 0) return to;
  return ((from + (gap <= DIRS / 2 ? 1 : DIRS - 1)) % DIRS) as Dir8;
}
