"""
지역의 테두리와 옛 길을 게임이 쓰는 SVG 길로 줄여 src/data/worldShapes.json에 쓴다. 가로 1000을 기준으로 한다.
  python tools/world/shapes.py <자료 폴더>
"""
import json
import sys

from shapely.geometry import Polygon, shape
from shapely.ops import unary_union

from geo import View, land, provinces, shapes

root = sys.argv[1]


def at(v, p):
    x, y = v.xy(*p[:2])
    return f'{x / v.width * 1000:.0f} {y / v.width * 1000:.0f}'


def path(v, geom, tolerance, keep):
    parts = [p.simplify(tolerance) for p in getattr(geom, 'geoms', [geom]) if keep(p)]
    return ''.join('M' + 'L'.join(at(v, q) for q in p.exterior.coords[:-1]) + 'Z' for p in parts)


size = lambda v: {'width': 1000, 'height': round(v.height / v.width * 1000)}
near = View('peninsula')
joseon = provinces(root)
# 아주 작은 섬은 덜어 낸다. 울릉도, 독도, 백령도는 남는다
island = lambda p: p.area > 0.0045 or (p.centroid.x > 130.5 or p.centroid.x < 125.2) and p.area > 0.0015
out = {'peninsula': {**size(near), 'paths': {id: path(near, g, 0.016, island) for id, g in joseon.items()}}}

far = View('northeast')
whole = unary_union(list(joseon.values()))
japan = unary_union([shape(s.shape.__geo_interface__).buffer(0.01) for s in shapes(root, 'ne_10m_admin_1_states_provinces').iterShapeRecords() if s.record['adm0_a3'] == 'JPN'])
# 북방 개척지는 게임이 지어낸 땅이다. 어느 때의 나라 경계도 나타내지 않도록 둥글게 잡는다
wild = Polygon([(124.6, 41.6), (124.9, 43.2), (126.4, 44.6), (128.8, 45.2), (131.2, 44.6), (132.4, 43.4), (131.6, 41.8), (128.5, 40.5)]).buffer(0.5)
wild = wild.intersection(land(far, root)).difference(whole.buffer(0.09))
out['northeast'] = {**size(far), 'paths': {'joseon': path(far, whole, 0.05, lambda p: p.area > 0.05), 'north': path(far, wild, 0.05, lambda p: p.area > 0.5), 'japan': path(far, japan, 0.05, lambda p: p.area > 1)}}
out['hanyang'] = {**size(View('hanyang')), 'paths': {}}
json.dump(out, open('src/data/worldShapes.json', 'w'), separators=(',', ':'))
print({k: {i: len(d) for i, d in v['paths'].items()} for k, v in out.items()})
