"""
월드맵의 지형 자료를 읽는다. numpy, scipy, shapely, pyshp, scikit-image, Pillow가 필요하다.
  python tools/world/geo.py <자료 폴더>     자료를 받는다(처음 한 번, 약 60MB)
해안선과 강, 현대 행정구역: Natural Earth 1:10m (퍼블릭 도메인)
고도: AWS Terrain Tiles (SRTM, GMTED2010, ETOPO1 등. 출처는 docs/v0.15.0-world.md)
"""
import concurrent.futures as cf
import io
import math
import os
import sys
import urllib.request
import zipfile

import numpy as np
from PIL import Image, ImageDraw
from shapely.geometry import Point

NE = ['10m_physical/ne_10m_land', '10m_physical/ne_10m_minor_islands', '10m_physical/ne_10m_rivers_lake_centerlines', '10m_physical/ne_10m_lakes', '10m_cultural/ne_10m_admin_1_states_provinces']
# 지도마다 담는 범위(경도와 위도), 가로 화소, 고도 타일의 단계
VIEWS = {
    'peninsula': dict(west=122.2, east=132.2, south=32.8, north=43.4, width=1400, zoom=8),
    'northeast': dict(west=118.8, east=144.2, south=29.8, north=49.2, width=1240, zoom=7),
    'hanyang': dict(west=126.915, east=127.05, south=37.502, north=37.605, width=1200, zoom=13),
}


class View:
    """위도 가운데의 비율로 편 등장방형 지도. src/data/worldMap.ts의 onMap과 같은 셈이다"""

    def __init__(self, name):
        self.__dict__.update(VIEWS[name], name=name)
        self.k = math.cos(math.radians((self.south + self.north) / 2))
        self.height = round(self.width * (self.north - self.south) / ((self.east - self.west) * self.k))

    def xy(self, lon, lat):
        return (lon - self.west) / (self.east - self.west) * self.width, (self.north - lat) / (self.north - self.south) * self.height

    def pixel(self):
        """한 화소의 크기(m)"""
        return (self.north - self.south) / self.height * 111_000


DOKDO = Point(131.87, 37.24).buffer(0.035)


def tile_y(lat, z):
    return (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * 2 ** z


def tiles(v):
    z = v.zoom
    xs = range(int((v.west + 180) / 360 * 2 ** z), int((v.east + 180) / 360 * 2 ** z) + 1)
    ys = range(int(tile_y(v.north, z)), int(tile_y(v.south, z)) + 1)
    return z, xs, ys


def download(root):
    os.makedirs(f'{root}/t', exist_ok=True)
    for name in NE:
        base = name.split('/')[-1]
        if os.path.exists(f'{root}/{base}.shp'):
            continue
        z = zipfile.ZipFile(io.BytesIO(urllib.request.urlopen(f'https://naturalearth.s3.amazonaws.com/{name}.zip').read()))
        for ext in ('shp', 'shx', 'dbf'):
            open(f'{root}/{base}.{ext}', 'wb').write(z.read(f'{base}.{ext}'))
    jobs = [(z, x, y) for z, xs, ys in map(tiles, map(View, VIEWS)) for x in xs for y in ys]

    def get(j):
        path = f'{root}/t/%d_%d_%d.png' % j
        if not os.path.exists(path):
            open(path, 'wb').write(urllib.request.urlopen('https://s3.amazonaws.com/elevation-tiles-prod/terrarium/%d/%d/%d.png' % j, timeout=60).read())

    list(cf.ThreadPoolExecutor(12).map(get, jobs))


def elevation(v, root):
    """화소마다의 고도(m)"""
    from scipy.ndimage import map_coordinates
    z, xs, ys = tiles(v)
    big = np.vstack([np.hstack([np.asarray(Image.open(f'{root}/t/{z}_{x}_{y}.png').convert('RGB'), dtype=np.float32) for x in xs]) for y in ys])
    e = big[..., 0] * 256 + big[..., 1] + big[..., 2] / 256 - 32768
    lon = v.west + (np.arange(v.width) + 0.5) / v.width * (v.east - v.west)
    lat = v.north - (np.arange(v.height) + 0.5) / v.height * (v.north - v.south)
    px = ((lon + 180) / 360 * 2 ** z - xs[0]) * 256
    py = np.array([(tile_y(a, z) - ys[0]) * 256 for a in lat])
    return map_coordinates(e, np.meshgrid(py, px, indexing='ij'), order=1, mode='nearest')


def shapes(root, base):
    import shapefile
    return shapefile.Reader(f'{root}/{base}', encoding='utf8', encodingErrors='replace')


def land(v, root):
    from shapely.geometry import box, shape
    from shapely.ops import unary_union
    window = box(v.west - 1, v.south - 1, v.east + 1, v.north + 1)
    out = []
    for base in ('ne_10m_land', 'ne_10m_minor_islands'):
        for s in shapes(root, base).iterShapes():
            if s.shapeType == 0:
                continue
            g = shape(s.__geo_interface__)
            if g.intersects(window):
                out.append(g.buffer(0).intersection(window))
    # 독도는 1:10m 자료에 없어 제자리에 넣는다. 보이도록 실제보다 크게 그린다
    out.append(DOKDO)
    return unary_union(out)


def raster(v, geom, scale=3):
    """도형 안쪽이 1인 부드러운 그림"""
    im = Image.new('L', (v.width * scale, v.height * scale))
    d = ImageDraw.Draw(im)
    for p in getattr(geom, 'geoms', [geom]):
        if p.geom_type != 'Polygon':
            continue
        d.polygon([tuple(c * scale for c in v.xy(*q[:2])) for q in p.exterior.coords], fill=255)
        for hole in p.interiors:
            d.polygon([tuple(c * scale for c in v.xy(*q[:2])) for q in hole.coords], fill=0)
    return np.asarray(im.resize((v.width, v.height), Image.BOX), dtype=np.float32) / 255


# 조선시대의 도. 현대 행정구역을 묶고 아는 만큼 되돌렸다. 고을 단위의 경계까지 맞춘 것은 아니다
MODERN = {
    'gyeonggi': ['Gyeonggi', 'Seoul', 'Incheon'],
    'gangwon': ['Gangwon', 'Kangwon'],
    'chungcheong': ['South Chungcheong', 'North Chungcheong', 'Daejeon', 'Sejong'],
    'jeolla': ['North Jeolla', 'South Jeolla', 'Gwangju'],
    'gyeongsang': ['North Gyeongsang', 'South Gyeongsang', 'Busan', 'Ulsan', 'Daegu'],
    'hwanghae': ['North Hwanghae', 'South Hwanghae'],
    'pyeongan': ['North Pyongan', 'South Pyongan', 'Pyongyang', 'Chagang'],
    'hamgyeong': ['North Hamgyong', 'South Hamgyong', 'Ryanggang', 'Rason'],
    'jeju': ['Jeju'],
}
# (어디에서, 어디로, 범위 서 남 동 북, 까닭)
MOVED = [
    ('hwanghae', 'gyeonggi', (126.33, 37.75, 126.82, 38.1), '개성(개성부)은 경기에 딸렸다'),
    ('gyeonggi', 'hwanghae', (123.0, 37.55, 125.85, 38.3), '백령도, 대청도, 연평도는 황해도의 섬이었다'),
    ('gyeongsang', 'gangwon', (129.1, 36.62, 129.7, 37.25), '울진과 평해는 1963년에 경상북도로 옮겨졌다'),
    ('gyeongsang', 'gangwon', (130.5, 37.2, 132.0, 37.8), '울릉도는 강원도 울진현에 딸렸다'),
    ('gangwon', 'hamgyeong', (126.9, 38.87, 127.72, 39.6), '원산과 안변은 함경도의 고을이었다'),
    ('chungcheong', 'jeolla', (127.32, 35.95, 127.66, 36.2), '금산은 1963년에 충청남도로 옮겨졌다'),
]


def provinces(root):
    from shapely.geometry import box, shape
    from shapely.ops import unary_union
    r = shapes(root, 'ne_10m_admin_1_states_provinces')
    by = {}
    for s in r.iterShapeRecords():
        if s.record['adm0_a3'] in ('KOR', 'PRK'):
            by[s.record['name_en']] = shape(s.shape.__geo_interface__).buffer(0)
    out = {k: unary_union([by[n].buffer(0.004) for n in names]) for k, names in MODERN.items()}
    for a, b, window, _why in MOVED:
        part = out[a].intersection(box(*window))
        out[a] = out[a].difference(part.buffer(0.002))
        out[b] = unary_union([out[b], part.buffer(0.004)])
    out['gangwon'] = unary_union([out['gangwon'], DOKDO])
    return out


# 자료에 없는 강. 지나는 곳만 적고 그 사이는 고도에서 골짜기를 따라 잇는다
RIVERS = {
    '금강': [(127.55, 35.68), (127.55, 36.0), (127.75, 36.25), (127.48, 36.45), (127.12, 36.46), (126.9, 36.28), (127.0, 36.15), (126.72, 36.0)],
    '영산강': [(126.98, 35.4), (126.85, 35.15), (126.71, 35.02), (126.55, 34.9), (126.4, 34.79)],
    '섬진강': [(127.35, 35.65), (127.2, 35.5), (127.25, 35.3), (127.47, 35.19), (127.7, 35.08), (127.77, 34.95)],
    '북한강': [(127.9, 38.6), (127.75, 38.2), (127.7, 37.88), (127.5, 37.72), (127.32, 37.53)],
    '한강 하류': [(127.0, 37.53), (126.8, 37.59), (126.65, 37.75), (126.5, 37.78)],
    '임진강': [(127.1, 38.75), (126.95, 38.4), (127.03, 38.03), (126.8, 37.88), (126.66, 37.77)],
    '대동강': [(126.9, 40.2), (126.3, 39.7), (126.0, 39.3), (125.76, 39.02), (125.5, 38.75), (125.15, 38.7)],
    '청천강': [(126.7, 40.3), (126.2, 40.05), (125.9, 39.8), (125.6, 39.62), (125.4, 39.58)],
    '예성강': [(126.4, 38.6), (126.35, 38.2), (126.42, 37.95), (126.45, 37.84)],
}


def river_lines(v, root, e):
    """[(점 목록, 굵기)]"""
    from skimage.graph import route_through_array
    out = []
    for s in shapes(root, 'ne_10m_rivers_lake_centerlines').iterShapeRecords():
        b = s.shape.bbox if s.shape.points else None
        if not b or b[2] < v.west or b[0] > v.east or b[3] < v.south or b[1] > v.north or s.record['scalerank'] > 9:
            continue
        parts = list(s.shape.parts) + [len(s.shape.points)]
        for a, z in zip(parts, parts[1:]):
            out.append(([v.xy(*p) for p in s.shape.points[a:z]], 1 if s.record['scalerank'] > 7 else 1.2))
    smooth = np.maximum(e, 0)
    for name, stops in RIVERS.items():
        path = []
        for a, b in zip(stops, stops[1:]):
            (ax, ay), (bx, by) = v.xy(*a), v.xy(*b)
            pad = 40
            x0, x1, y0, y1 = int(max(0, min(ax, bx) - pad)), int(max(ax, bx) + pad), int(max(0, min(ay, by) - pad)), int(max(ay, by) + pad)
            cost = smooth[y0:y1, x0:x1] + 6
            line, _ = route_through_array(cost, (int(ay) - y0, int(ax) - x0), (int(by) - y0, int(bx) - x0), fully_connected=True, geometric=True)
            path += [(x + x0 + 0.5, y + y0 + 0.5) for y, x in line]
        # 화소를 따라 생긴 계단을 편다
        p = np.array(path, dtype=float)
        n = 4
        q = np.array([p[max(0, i - n):i + n + 1].mean(0) for i in range(0, len(p), 2)])
        out.append(([tuple(c) for c in q], 1))
    return out


if __name__ == '__main__':
    download(sys.argv[1])
