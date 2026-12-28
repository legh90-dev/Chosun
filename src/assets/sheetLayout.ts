/**
 * 캐릭터 스프라이트 시트 규격. 실제 이미지와 임시 그래픽, 제작 도구(tools/art)가 함께 따른다.
 *
 * - 프레임 160x160px, 발 위치는 프레임 안의 (80, 134). 시트 전체는 2560x2560px(16열 x 16행)
 * - 주인공과 그 무기는 같은 비율로 1.5배 촘촘하다(칸 240px, 시트 3840x3840px). 화면에 보이는 크기는 같다
 * - 방향마다 32칸(두 행)을 쓴다. 방향 순서: 동, 남동, 남, 남서, 서, 북서, 북, 북동
 * - 칸 순서: 대기 4, 이동 8, 공격 6, 스킬 6, 피격 2, 사망 6
 * - 공격 6칸 중 앞 3칸은 준비, 뒤 3칸은 타격이다. 스킬이 없는 몬스터는 스킬 칸을 비워 둔다
 * - 장비 시트는 본체와 같은 규격이며 본체 위에 그대로 겹친다. 몸에 가려지는 부분은 미리 지워 둔다
 */
export const FRAME = 160;
export const FOOT_X = 80;
export const FOOT_Y = 134;
export const DIRS = 8;
export const SHEET_COLUMNS = 16;
export const SLOTS_PER_DIR = 32;

export const SLOTS = {
  idle: { from: 0, count: 4 },
  walk: { from: 4, count: 8 },
  attack: { from: 12, count: 6 },
  skill: { from: 18, count: 6 },
  hit: { from: 24, count: 2 },
  death: { from: 26, count: 6 },
} as const;
