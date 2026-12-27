"""
실제 고도와 해안선으로 월드맵의 바탕 그림을 그린다(art/world/<이름>.webp).
  python tools/world/map.py <자료 폴더> peninsula northeast
"""
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy.ndimage import distance_transform_edt, gaussian_filter

from geo import View, elevation, land, provinces, raster, river_lines

rgb = lambda s: np.array([int(s[i:i + 2], 16) for i in (0, 2, 4)], dtype=np.float32)
# 도마다의 낮은 땅과 산의 빛깔. 들은 누렇게, 산골은 짙게, 북쪽은 차갑게
TONE = {
    'gyeonggi': ('a7b56a', '5e7c45'), 'gangwon': ('6f9455', '2f5a3c'), 'chungcheong': ('b9b86c', '6b8248'), 'jeolla': ('d3bf66', '6f8c45'), 'gyeongsang': ('bfa868', '6a7a45'),
    'hwanghae': ('a9ab7c', '66774f'), 'pyeongan': ('97a182', '56705a'), 'hamgyeong': ('8b9f8c', '46645a'), 'jeju': ('8fb25a', '4d7a3a'),
}
OUTSIDE = ('8f8a72', '6a6b5a')


def noise(shape, sigma, seed):
    n = gaussian_filter(np.random.default_rng(seed).standard_normal(shape).astype(np.float32), sigma)
    return n / n.std()


def mix(a, b, t):
    return a + (b - a) * t[..., None]


def paint(name, root):
    v = View(name)
    size = (v.height, v.width)
    e = elevation(v, root)
    shore = raster(v, land(v, root))
    solid = shore > 0.5
    high = np.where(solid, np.maximum(e, 0), 0)

    # 빛깔: 도의 경계에서 서서히 섞인다
    low_c = np.zeros((*size, 3), np.float32)
    high_c = np.zeros((*size, 3), np.float32)
    weight = np.full(size, 1e-3, np.float32)
    low_c += rgb(OUTSIDE[0]) * 1e-3
    high_c += rgb(OUTSIDE[1]) * 1e-3
    blur = v.width / 140
    areas = provinces(root)
    joseon = np.zeros(size, np.float32)
    for id, g in areas.items():
        m = raster(v, g, 1)
        joseon = np.maximum(joseon, m)
        m = gaussian_filter(m, blur)
        low_c += rgb(TONE[id][0]) * m[..., None]
        high_c += rgb(TONE[id][1]) * m[..., None]
        weight += m
    low_c /= weight[..., None]
    high_c /= weight[..., None]
    lat = np.linspace(v.north, v.south, v.height)[:, None]
    lon = np.linspace(v.west, v.east, v.width)[None, :]
    if name == 'northeast':
        # 일본은 붉은 기가 도는 땅, 북방은 바랜 초원과 침엽수림
        japan = np.clip(gaussian_filter(((lon > 131.2) & (lat < 46) & ~((lat > 42.2) & (lon < 139.5)) | (lon > 128.4) & (lat < 34.9) & (lat > 29) & ~(lat > 34.75)).astype(np.float32) * (joseon < 0.5), 3), 0, 1)
        low_c = mix(low_c, np.broadcast_to(rgb('b7a269'), low_c.shape), japan * 0.85)
        high_c = mix(high_c, np.broadcast_to(rgb('6c6e42'), high_c.shape), japan * 0.85)
        north = np.clip((lat - 41.5) / 3, 0, 1) * (joseon < 0.5) * (1 - japan)
        low_c = mix(low_c, np.broadcast_to(rgb('8f9c84'), low_c.shape), north * 0.9)
        high_c = mix(high_c, np.broadcast_to(rgb('4c675a'), high_c.shape), north * 0.9)

    n1, n2 = noise(size, 5, 1), noise(size, 1.1, 2)
    t = np.clip((high + n1 * 35) / 520, 0, 1) ** 0.75
    c = mix(low_c, high_c, t)
    # 1100m 위로는 바위가 드러나고, 북쪽 높은 산에는 눈이 덮인다
    rock = np.clip((high - 1150 + n1 * 60) / 700, 0, 1)
    c = mix(c, np.broadcast_to(rgb('8d8a78'), c.shape), rock * 0.6)
    line = 2050 - np.clip(lat - 37, 0, 8) * 190
    snow = np.clip((high - line + n1 * 70 + n2 * 60) / 330, 0, 1)

    # 빛은 북서쪽에서. 산줄기가 붓으로 그린 듯 도드라지게 과장한다
    s = gaussian_filter(high, 0.8) * 0.65 + gaussian_filter(high, 3) * 0.6
    gy, gx = np.gradient(s, v.pixel())
    z = 7.5 if name == 'peninsula' else 11
    shade = (-(-gx) * 0 + (gx * 0.62 + gy * 0.62) * z + 0.75) / np.sqrt(1 + (gx * z) ** 2 + (gy * z) ** 2)
    c = mix(c, np.broadcast_to(rgb('eef1ee'), c.shape), snow * 0.92)
    lit = np.clip(shade / 0.75, 0.32, 1.5)
    c *= np.where(lit > 1, 1 + (lit - 1) * 0.55, 1 - (1 - lit) * 0.82)[..., None]
    ridge = np.clip((s - gaussian_filter(s, 7)) / 150, 0, 1)
    c = mix(c, c * 1.18 + 6, ridge * 0.6)
    c *= (1 + n2 * 0.02 + n1 * 0.018)[..., None]
    # 조선 바깥은 한 겹 가라앉힌다
    if name == 'peninsula':
        out = 1 - gaussian_filter(np.maximum(joseon, 0), 2)
        grey = c.mean(-1, keepdims=True)
        c = mix(c, (grey * 0.55 + c * 0.45) * 0.72, np.clip(out, 0, 1))

    # 바다: 뭍에서 멀수록 깊고, 물가에는 옛 지도처럼 물결 띠를 두른다
    far = distance_transform_edt(~solid)
    k = v.width / 1400
    sea = mix(np.broadcast_to(rgb('4f8a90'), c.shape), np.broadcast_to(rgb('1d4358'), c.shape), np.clip(far / (120 * k), 0, 1) ** 0.6)
    ring = np.exp(-far / (16 * k)) * (0.5 + 0.5 * np.cos(far / (5.2 * k) * 2 * np.pi))
    sea += ring[..., None] * np.array([70, 62, 48], np.float32)
    yy, xx = np.mgrid[0:v.height, 0:v.width].astype(np.float32)
    wave = np.sin(yy / (4.6 * k) + 1.6 * np.abs(np.sin(xx / (15 * k) + n1 * 0.12)))
    patch = np.clip(noise(size, 26, 5) - 0.4, 0, 1)
    sea += (np.clip(wave - 0.8, 0, 1) * 5 * patch)[..., None] * np.array([13, 15, 13], np.float32)
    sea *= (1 + noise(size, 40, 7) * 0.035)[..., None]
    c = mix(sea, c, shore)
    # 해안선
    edge = np.clip(1 - np.abs(shore - 0.5) * 2, 0, 1)
    edge = np.maximum(edge, gaussian_filter(solid.astype(np.float32), 1.1) * (1 - shore) * 1.3)
    c = mix(c, np.broadcast_to(rgb('2a2417'), c.shape), np.clip(edge, 0, 1) * 0.72)

    # 강
    big = Image.new('L', (v.width * 2, v.height * 2))
    d = ImageDraw.Draw(big)
    for pts, w in river_lines(v, root, e):
        d.line([(x * 2, y * 2) for x, y in pts], fill=255, width=round((6 if name == 'peninsula' else 3.4) * w), joint='curve')
    river = np.asarray(big.resize((v.width, v.height), Image.BOX), np.float32) / 255 * shore
    halo = np.clip(gaussian_filter(river, 1.4) * 1.5, 0, 1) * shore
    c = mix(c, c * 0.6, halo * 0.55)
    c = mix(c, np.broadcast_to(rgb('5fa9b4'), c.shape), river * 0.95)

    # 가장자리를 어둡게
    dx, dy = np.minimum(xx, v.width - xx) / v.width, np.minimum(yy, v.height - yy) / v.height
    c *= (0.72 + 0.28 * np.clip(np.minimum(dx, dy) / 0.07, 0, 1))[..., None]
    im = Image.fromarray(np.clip(c, 0, 255).astype(np.uint8)).filter(ImageFilter.UnsharpMask(1.2, 60, 2))
    marks(v, im)
    im.save(f'art/world/{name}.webp', quality=80, method=6)
    print(name, im.size)


# 게임에 있는 그림을 작게 얹는다: (그림, 경도, 위도, 높이 화소)
MARKS = {
    'peninsula': [
        ('town/dojang0', 126.98, 37.6, 74), ('environment/pine0', 128.55, 37.95, 34), ('environment/pine1', 128.75, 37.55, 32), ('environment/pine2', 128.35, 37.45, 30),
        ('environment/watchtower0', 124.75, 40.12, 46), ('environment/watchtower0', 129.75, 42.35, 46), ('environment/pagoda0', 129.2, 35.85, 42), ('environment/boat0', 125.3, 36.4, 44),
        ('environment/boat0', 129.95, 35.35, 42), ('environment/boat0', 124.6, 37.35, 36), ('environment/boat0', 126.9, 33.95, 36), ('town/thatch0', 126.95, 35.62, 34), ('town/thatch0', 127.35, 36.62, 32), ('environment/jangseung0', 126.55, 34.75, 30),
        ('environment/tent0', 127.2, 41.2, 34), ('environment/pavilion0', 125.75, 39.2, 42), ('environment/cairn0', 126.75, 33.42, 22),
    ],
    'northeast': [('town/dojang0', 126.98, 37.6, 44), ('environment/watchtower0', 128.2, 44.3, 40), ('environment/tent0', 124.8, 43.6, 34), ('environment/boat0', 131.2, 38.6, 40), ('environment/boat0', 122.8, 35.2, 36), ('environment/pagoda0', 135.7, 35.15, 38)],
}


def marks(v, im):
    for path, lon, lat, h in sorted(MARKS[v.name], key=lambda m: -m[2]):
        s = Image.open(f'art/{path}.webp').convert('RGBA')
        s = s.crop(s.getchannel('A').point(lambda a: 255 if a > 8 else 0).getbbox())
        s = s.resize((max(1, round(s.width * h / s.height)), h), Image.LANCZOS)
        x, y = v.xy(lon, lat)
        at = (round(x - s.width / 2), round(y - h * 0.86))
        glow = Image.new('L', (s.width + 16, s.height + 16))
        glow.paste(s.getchannel('A'), (8, 8))
        im.paste((24, 20, 14), (at[0] - 8, at[1] - 7), glow.filter(ImageFilter.GaussianBlur(3)).point(lambda a: int(a * 0.6)))
        im.paste(s, at, s)


for n in sys.argv[2:]:
    paint(n, sys.argv[1])
