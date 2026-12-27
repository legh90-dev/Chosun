"""
한양 도성도의 바탕 그림을 그린다(art/world/hanyang.webp). 산은 실제 고도, 성문과 궁궐은 알려진 자리(좌표)에 둔다.
  python tools/world/city.py <자료 폴더>
"""
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy.ndimage import gaussian_filter, gaussian_filter1d

from geo import View, elevation
from gate import gate

v = View('hanyang')
rgb = lambda s: np.array([int(s[i:i + 2], 16) for i in (0, 2, 4)], dtype=np.float32)
rng = np.random.default_rng(1396)
# 인왕, 백악, 낙산, 목멱을 잇는 성벽. 여덟 문을 지난다
WALL = [(126.9753, 37.56), (126.9722, 37.563), (126.9685, 37.5687), (126.9625, 37.576), (126.958, 37.5849), (126.9665, 37.5926), (126.9739, 37.5932), (126.9814, 37.5955), (126.991, 37.5935), (127.004, 37.588), (127.0072, 37.5805), (127.0096, 37.5711), (127.0096, 37.5643), (127.0035, 37.5545), (126.9882, 37.5512), (126.98, 37.5565), (126.9753, 37.56)]
HAN = [(126.89, 37.548), (126.925, 37.537), (126.938, 37.531), (126.9435, 37.525), (126.958, 37.5172), (126.982, 37.5105), (126.996, 37.5155), (127.013, 37.527), (127.0205, 37.5355), (127.035, 37.537), (127.06, 37.53)]
STREETS = [([(126.9769, 37.576), (126.9769, 37.5703)], 13), ([(126.9685, 37.5687), (126.9769, 37.5703), (126.9836, 37.57), (126.997, 37.5705), (127.0096, 37.5711)], 8), ([(126.9836, 37.57), (126.982, 37.565), (126.9753, 37.56)], 7), ([(126.991, 37.577), (126.9905, 37.5705)], 5), ([(126.9753, 37.56), (126.97, 37.55), (126.9475, 37.5335)], 4), ([(126.9753, 37.56), (126.972, 37.545), (126.96, 37.522)], 4), ([(127.0096, 37.5643), (127.013, 37.55), (127.0125, 37.533)], 4), ([(127.0096, 37.5711), (127.05, 37.575)], 4)]
STREAM = [(126.969, 37.576), (126.973, 37.5697), (126.985, 37.5686), (127.0, 37.5692), (127.0096, 37.5695), (127.025, 37.5705), (127.045, 37.562), (127.0475, 37.55), (127.04, 37.543)]


def curve(pts, step=4, smooth=9):
    p = np.array([v.xy(*q) for q in pts])
    d = np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]
    t = np.arange(0, d[-1], step)
    return np.c_[gaussian_filter1d(np.interp(t, d, p[:, 0]), smooth, mode='nearest'), gaussian_filter1d(np.interp(t, d, p[:, 1]), smooth, mode='nearest')]


size = (v.height, v.width)
noise = lambda s, k: (lambda n: n / n.std())(gaussian_filter(np.random.default_rng(k).standard_normal(size), s))
e = gaussian_filter(np.maximum(elevation(v, sys.argv[1]), 0), 3)
e = np.where(e < 45, 20 + e * 0.35, e - 9)
n1, n2 = noise(8, 1), noise(1.3, 2)
t = np.clip((e - 40 + n1 * 5) / 90, 0, 1)
c = rgb('b3a86e') + (rgb('4f7441') - rgb('b3a86e')) * t[..., None]
rock = np.clip((e - 215 + n1 * 22) / 90, 0, 1)
c = c + (rgb('b9b19c') - c) * rock[..., None] * 0.75
gy, gx = np.gradient(e, v.pixel())
shade = ((gx + gy) * 0.62 * 2.6 + 0.75) / np.sqrt(1 + (gx ** 2 + gy ** 2) * 6.8) / 0.75
c *= np.clip(np.where(shade > 1, 1 + (shade - 1) * 0.6, shade), 0.35, 1.5)[..., None] * (1 + n2 * 0.022 + n1 * 0.03)[..., None]

K = 2
im = Image.fromarray(np.clip(c, 0, 255).astype(np.uint8)).resize((v.width * K, v.height * K), Image.BICUBIC)
d = ImageDraw.Draw(im)


def stroke(p, width, color):
    d.line([tuple(q * K) for q in p], fill=color, width=round(width * K), joint='curve')
    for x, y in p[::2] * K:
        d.ellipse([x - width, y - width, x + width, y + width], fill=color)


han = curve(HAN, 3, 14)
for w, col in ((116, (196, 180, 132)), (104, (170, 172, 138)), (94, (92, 140, 146)), (72, (64, 116, 132)), (44, (50, 100, 122))):
    stroke(han, w, col)
stroke(curve(STREAM, 3, 10), 7, (84, 92, 66))
stroke(curve(STREAM, 3, 10), 4.4, (96, 156, 166))
for p, w in STREETS:
    q = curve(p, 3, 5)
    stroke(q, w + 4, (112, 94, 62))
    stroke(q, w, (222, 200, 150))
im = im.filter(ImageFilter.GaussianBlur(0.8))


def art(path):
    s = Image.open(f'art/{path}.webp').convert('RGBA')
    return s.crop(s.getchannel('A').point(lambda a: 255 if a > 8 else 0).getbbox())


cache = {}
items = []


def put(path, lon, lat, h):
    x, y = v.xy(lon, lat)
    items.append((y * K, x * K, path, h * K))


# 성 안팎의 집과 나무
inside = Image.new('L', (v.width, v.height))
ImageDraw.Draw(inside).polygon([v.xy(*p) for p in WALL], fill=255)
inside = np.asarray(inside) > 0
busy = Image.new('L', (v.width, v.height))
b = ImageDraw.Draw(busy)
b.line([tuple(q) for q in han], fill=255, width=128)
for p, w in STREETS + [(STREAM, 8), (WALL, 12)]:
    b.line([tuple(q) for q in curve(p, 3, 5)], fill=255, width=w + 10)
for x0, y0, x1, y1 in [(126.9725, 37.5765, 126.9815, 37.585), (126.9868, 37.5768, 126.996, 37.5845), (126.9912, 37.5722, 126.997, 37.5768), (126.966, 37.574, 126.9705, 37.5778), (126.9735, 37.5715, 126.9805, 37.5765), (127.002, 37.565, 127.0085, 37.569)]:
    b.rectangle([*v.xy(x0, y1), *v.xy(x1, y0)], fill=255)
busy = np.asarray(busy) > 0
seen = []
for _ in range(9000):
    x, y = rng.uniform(14, v.width - 14), rng.uniform(30, v.height - 8)
    i = (int(y), int(x))
    if busy[i] or any(abs(x - a) < 15 and abs(y - b_) < 11 for a, b_ in seen):
        continue
    if e[i] < 34 and (inside[i] or rng.random() < 0.1):
        path, h = ('town/store0', 15) if inside[i] and rng.random() < 0.45 else ('town/thatch0', 13)
    elif e[i] > 42 and rng.random() < 0.55:
        path, h = f'environment/pine{rng.integers(3)}', 17
    else:
        continue
    seen.append((x, y))
    items.append((y * K, x * K, path, h * K * rng.uniform(0.85, 1.15)))

# 궁궐과 이름난 곳
for lon, lat, h in [(126.977, 37.5838, 30), (126.977, 37.5815, 42), (126.977, 37.5787, 32), (126.9745, 37.5822, 24), (126.9796, 37.5822, 24), (126.9905, 37.5822, 32), (126.9925, 37.5795, 27), (126.9885, 37.58, 24), (126.994, 37.5745, 28)]:
    put('town/dojang0', lon, lat, h)
for i in range(4):
    for side in (-1, 1):
        put('town/warehouse0', 126.9769 + side * 0.0022, 37.5757 - i * 0.0013, 19)
put('environment/pavilion0', 126.9839, 37.5706, 30)
put('environment/stele0', 126.9682, 37.576, 20)
put('town/station0', 126.978, 37.557, 26)
put('town/dojang0', 127.0052, 37.5668, 24)
for lon, lat in [(126.95, 37.523), (127.008, 37.5245), (126.931, 37.5355), (127.03, 37.538)]:
    put('environment/boat0', lon, lat, 26)


def wall():
    p = curve(WALL, 1, 5) * K
    p = np.vstack([p, p[:1]])
    d = ImageDraw.Draw(im)
    d.line([(x, y + 7 * K) for x, y in p], fill=(38, 40, 26), width=5 * K)
    for k, col in ((5, (120, 114, 98)), (2.5, (152, 145, 126)), (0, (196, 188, 164))):
        d.line([(x, y + k * K) for x, y in p], fill=col, width=round(3.4 * K), joint='curve')
    for x, y in p[::4 * K]:
        d.rectangle([x - 2, y - 4 * K, x + 2, y], fill=(206, 198, 174))


wall()
for lon, lat, h, tiers in [(126.9753, 37.56, 46, 2), (127.0096, 37.5711, 44, 2), (126.9685, 37.5687, 32, 1), (126.9814, 37.5955, 26, 1), (126.9665, 37.5926, 24, 1), (127.004, 37.588, 26, 1), (127.0096, 37.5643, 26, 1), (126.9722, 37.563, 24, 1)]:
    x, y = v.xy(lon, lat)
    cache[f'gate{tiers}'] = gate(tiers)
    items.append((y * K + 8 * K, x * K, f'gate{tiers}', h * K))
for y, x, path, h in sorted(items):
    s = cache.setdefault(path, None) or art(path)
    cache[path] = s
    s = s.crop(s.getbbox())
    s = s.resize((max(1, round(s.width * h / s.height)), max(1, round(h))), Image.LANCZOS)
    sh = Image.new('L', (s.width + 12, s.height + 12))
    sh.paste(s.getchannel('A'), (6, 6))
    at = (round(x - s.width / 2), round(y - h * 0.8))
    im.paste((20, 18, 10), (at[0] - 3, at[1] - 3), sh.filter(ImageFilter.GaussianBlur(3)).point(lambda a: int(a * 0.55)))
    im.paste(s, at, s)
c = np.asarray(im.resize((v.width, v.height), Image.LANCZOS), np.float32)
yy, xx = np.mgrid[0:v.height, 0:v.width]
far = np.minimum(np.minimum(xx, v.width - xx) / v.width, np.minimum(yy, v.height - yy) / v.height)
c = c * (0.72 + 0.28 * np.clip(far / 0.07, 0, 1))[..., None]
Image.fromarray(np.clip(c, 0, 255).astype(np.uint8)).save('art/world/hanyang.webp', quality=80, method=6)
print('hanyang', v.width, v.height)
