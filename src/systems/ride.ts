import type { Player } from '../characters/Player';
import { fareOf } from '../data/fares';
import { isZoneId, type ZoneId } from '../data/zones';

/** closed는 길이 열리지 않은 곳, changed는 화면에서 본 삯과 실제 삯이 다를 때 */
export type RideResult = 'ok' | 'same' | 'closed' | 'changed' | 'gold';
/** 어느 화면에서 떠났는지: 팔도 지도, 사냥터 메뉴, 역참, 나루. 이용을 보려고 적을 뿐 삯과 판정에는 쓰지 않는다 */
export const RIDE_WAYS = ['map', 'menu', 'station', 'ferry'] as const;
export type RideWay = (typeof RIDE_WAYS)[number];
export const isRideWay = (v: unknown): v is RideWay => RIDE_WAYS.some((w) => w === v);
export interface RideAnswer { result: RideResult }

/** 지도에서 바로 떠날 수 있는지. 골드를 빼는 일과 함께 온라인에서는 서버가 자기 기록으로 정한다. */
export function checkRide(player: Player, from: ZoneId, to: unknown, price: unknown): RideResult {
  if (!isZoneId(to)) return 'closed';
  if (from === to) return 'same';
  const fare = fareOf(from, to);
  if (fare !== price) return 'changed';
  return player.gold < fare ? 'gold' : 'ok';
}
