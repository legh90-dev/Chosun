/** 떠나는 방법. 역참에서는 말을 타고, 나루에서는 배로 강을 건넌다 */
export type RouteKind = 'horse' | 'boat';
export const ROUTE_NAME: Record<RouteKind, { title: string; go: string; note: string }> = {
  horse: { title: '역참에서 떠나기', go: '말 타고 가기', note: '도성의 북쪽과 가까운 고장은 역마로 떠납니다' },
  boat: { title: '나루에서 떠나기', go: '배 타고 가기', note: '강 남쪽의 고장은 나룻배로 한강을 건너 떠납니다' },
};

/**
 * 한강 나루에서 떠날 수 있는 고장. 갈 곳(사냥터와 마을)은 팔도 지도의 자료를 그대로 읽으므로,
 * 고장에 갈 곳이 생기면 저절로 열리고 없으면 "준비 중"으로 잠긴다. 새 고장은 여기에 한 줄을 더하면 된다.
 */
export const ROUTES: readonly { area: string; by: RouteKind; way: string }[] = [
  { area: 'gyeonggi', by: 'horse', way: '도성을 돌아 산자락으로' },
  { area: 'hwanghae', by: 'horse', way: '의주로를 따라 서북쪽으로' },
  { area: 'pyeongan', by: 'horse', way: '의주로의 끝, 압록강까지' },
  { area: 'gangwon', by: 'horse', way: '동쪽 고개를 넘어' },
  { area: 'hamgyeong', by: 'horse', way: '동북쪽 큰길을 따라 두만강까지' },
  { area: 'north', by: 'horse', way: '국경 너머로' },
  { area: 'chungcheong', by: 'boat', way: '강을 건너 남쪽 큰길로' },
  { area: 'jeolla', by: 'boat', way: '강을 건너 호남의 들로' },
  { area: 'gyeongsang', by: 'boat', way: '강을 건너 고개를 넘어 영남으로' },
  { area: 'jeju', by: 'boat', way: '남쪽 바다를 건너' },
  { area: 'japan', by: 'boat', way: '통신사의 뱃길을 따라' },
];
export const routesBy = (by: RouteKind) => ROUTES.filter((r) => r.by === by);
