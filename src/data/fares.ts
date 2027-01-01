import type { ZoneId } from './zones';

/**
 * 사냥터로 바로 떠날 때 내는 삯. 팔도 지도, 사냥터 메뉴, 역참과 나루가 모두 같은 값을 받는다. 정한 까닭은 docs/v0.17.0-guide-travel.md에 있다.
 * 서버 함수와 화면이 함께 쓴다. 바꿀 때는 이 파일의 TOLL과 REACHES만 고치고 FARE_REV를 1 올린 뒤 웹과 서버 함수를 함께 올린다.
 * 걸어서 사냥터의 끝을 넘거나, 마을로 가거나, 마을에서 떠나온 사냥터로 돌아가는 것은 삯이 없다.
 */
/** 삯을 고칠 때마다 1 올린다. 이동 기록에 함께 남아, 어느 값일 때의 이용인지 나누어 볼 수 있다 */
export const FARE_REV = 1;
/** 가까운 곳에서 갈 때의 삯(냥). 그 사냥터에서 8~12초쯤 사냥해 줍는 골드다 */
export const TOLL: Readonly<Record<ZoneId, number>> = {
  forest: 30, field: 150, valley: 200, blackwood: 350, stronghold: 450, coast: 500, graves: 550, wraithvale: 600, ghostwood: 750, hellgate: 800,
};
/** 사냥터가 있는 고장의 으뜸 고을. 팔도 지도(worldMap.ts)의 seat와 같아야 한다 */
export const TOLL_SEAT: Readonly<Record<ZoneId, readonly [lon: number, lat: number]>> = {
  forest: [126.965, 37.568], hellgate: [126.98, 37.57], valley: [127.95, 37.34], blackwood: [127.95, 37.34], stronghold: [127.12, 36.45],
  field: [127.15, 35.82], coast: [128.6, 35.87], graves: [125.71, 38.04], wraithvale: [125.75, 39.03], ghostwood: [127.53, 39.92],
};
export type Reach = 'near' | 'middle' | 'far';
/** upTo는 으뜸 고을 사이의 거리(km)의 끝, times는 삯에 곱하는 수 */
export const REACHES: readonly { id: Reach; name: string; upTo: number; times: number }[] = [
  { id: 'near', name: '가까움', upTo: 150, times: 1 }, { id: 'middle', name: '보통', upTo: 300, times: 2 }, { id: 'far', name: '멂', upTo: Infinity, times: 3 },
];

/** 두 사냥터가 있는 고장의 거리(km) */
export function kmBetween(from: ZoneId, to: ZoneId): number {
  const rad = Math.PI / 180;
  const [[x0, y0], [x1, y1]] = [TOLL_SEAT[from], TOLL_SEAT[to]];
  return 6371 * Math.hypot((x1 - x0) * rad * Math.cos(((y0 + y1) / 2) * rad), (y1 - y0) * rad);
}
export const reachOf = (from: ZoneId, to: ZoneId): (typeof REACHES)[number] => REACHES.find((r) => kmBetween(from, to) < r.upTo)!;
export const fareOf = (from: ZoneId, to: ZoneId): number => TOLL[to] * reachOf(from, to).times;
