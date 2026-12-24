/**
 * 캐릭터 스프라이트 시트 규격. 임시 그래픽과 실제 이미지가 같은 규격을 쓰므로
 * 이미지를 교체해도 코드는 바뀌지 않는다.
 *
 * - 프레임: 96x96px, 발 위치는 프레임 안의 (48, 80)
 * - 행(8): 동, 남동, 남, 남서, 서, 북서, 북, 북동
 * - 열(14): idle 2, walk 4, attack 3(준비/발사/마무리), hit 1, death 4
 */
export const FRAME = 96;
export const FOOT_X = 48;
export const FOOT_Y = 80;
export const DIRS = 8;

export const COLUMNS = { idle: 0, walk: 2, attack: 6, hit: 9, death: 10 } as const;
export const COLUMN_COUNT = 14;
