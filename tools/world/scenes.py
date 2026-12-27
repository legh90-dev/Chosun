"""
지역마다의 대표 풍경을 그린다(art/world/scene_<지역>.webp). 게임의 그림을 앞에 세우고 산과 물은 여기서 그린다.
  python tools/world/scenes.py [지역 ...]
"""
import math
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy.ndimage import gaussian_filter, gaussian_filter1d

from gate import gate, roof

W, H, K = 640, 300, 2
w, h = W * K, H * K
rgb = lambda s: tuple(int(s[i:i + 2], 16) for i in (0, 2, 4))


class Scene:
    def __init__(self, seed, sky, glow=None):
        self.rng = np.random.default_rng(seed)
        t = np.linspace(0, 1, h)[:, None, None]
        a, b = (np.array(rgb(c), np.float32) for c in sky)
        self.c = np.broadcast_to(a + (b - a) * np.clip(t * 1.7, 0, 1), (h, w, 3)).copy()
        clouds = gaussian_filter(self.rng.standard_normal((h, w)), (9, 70))
        clouds = np.clip(clouds / clouds.std() * 0.5, 0, 1) * np.clip(1 - np.linspace(0, 2, h), 0, 1)[:, None]
        self.c += clouds[..., None] * 26
        self.mist = np.array(rgb(sky[1]), np.float32)
        if glow:
            x, y, r, color = glow
            yy, xx = np.mgrid[0:h, 0:w]
            d = np.hypot(xx - x * w, yy - y * h) / K
            self.c += (np.clip(1 - d / (r * 7), 0, 1) ** 2)[..., None] * np.array(rgb(color), np.float32) * 0.35
            disc = np.clip((r - d) * 2, 0, 1)[..., None]
            self.c = self.c * (1 - disc) + np.array(rgb(color), np.float32) * disc

    def line(self, base, height, rough, peaks=()):
        """산마루의 높이. peaks는 (가로, 높이, 너비)"""
        n = np.zeros(w)
        for i in range(6):
            s = rough / 2 ** i
            m = gaussian_filter1d(self.rng.standard_normal(w + 800), s * K)[400:400 + w]
            n += m / m.std() * 0.52 ** i
        n = (n - n.min()) / (n.max() - n.min())
        y = base - height * n
        x = np.arange(w) / w
        for px, ph, pw in peaks:
            y -= ph * np.exp(-np.abs((x - px) / pw) ** 1.35)
        return y * h

    def ridge(self, base, height, rough, top, foot, haze=0.0, snow=0.0, peaks=(), trees=0):
        y = self.line(base, height, rough, peaks)
        if trees:
            # 숲으로 덮인 산마루는 나무 끝이 삐죽하다
            saw = np.abs(((np.arange(w) / (trees * K) + self.rng.random() * 9) % 1) - 0.5) * 2
            y -= (1 - saw) * trees * K * (0.9 + 0.7 * gaussian_filter1d(self.rng.random(w), 9))
        yy = np.arange(h)[:, None]
        mask = np.clip(yy - y[None, :], 0, 1)
        d = np.clip((yy - y[None, :]) / (h * max(0.12, height * 1.6)), 0, 1)
        # 산비탈의 결: 산마루에서 아래로 흐르는 골
        g = self.rng.standard_normal((h, w)).astype(np.float32)
        g = gaussian_filter(g, (22, 5)) * 1.0
        g = np.take_along_axis(g, (np.arange(w)[None, :] + (yy * 0.35).astype(int)) % w, 1)
        g /= g.std()
        slope = np.gradient(gaussian_filter1d(y, 8))
        lit = 1 + np.clip(slope * 0.35, -0.22, 0.22)[None, :] * (1 - d) + g * 0.085
        a, b = (np.array(rgb(c), np.float32) for c in (top, foot))
        c = (a + (b - a) * d[..., None]) * lit[..., None]
        if snow:
            s = np.clip((snow - d + g * 0.13) * 7, 0, 1) * np.clip(1.05 + slope * 0.4, 0.55, 1.1)[None, :]
            c = c * (1 - s[..., None]) + np.array([232, 238, 244]) * s[..., None]
        m = np.clip(haze + d * haze * 1.1, 0, 1)[..., None]
        c = c * (1 - m) + self.mist * m
        self.c = self.c * (1 - mask[..., None]) + c * mask[..., None]
        return self

    def water(self, y0, y1, near, far, shine=0.5):
        a, b = int(y0 * h), int(y1 * h)
        t = np.linspace(0, 1, b - a)[:, None, None]
        c = np.array(rgb(far), np.float32) * (1 - t) + np.array(rgb(near), np.float32) * t
        c = np.broadcast_to(c, (b - a, w, 3)).copy()
        up = self.c[max(0, a - (b - a)):a][::-1]
        c[:len(up)] = c[:len(up)] * 0.62 + up * 0.38
        n = gaussian_filter(self.rng.standard_normal((b - a, w)), (1.4, 26))
        c += (np.clip(n / n.std() - 1.1, 0, 2) * 34 * shine)[..., None]
        self.c[a:b] = c
        self.c[a:a + 2] *= 0.82
        return self

    def ground(self, y0, top, foot, wavy=0.012, rows=0):
        y = self.line(y0, wavy, 60)
        yy = np.arange(h)[:, None]
        mask = np.clip(yy - y[None, :], 0, 1)[..., None]
        d = np.clip((yy / h - y0) / (1 - y0), 0, 1)[..., None]
        n = gaussian_filter(self.rng.standard_normal((h, w)), (2, 6))
        c = np.array(rgb(top), np.float32) * (1 - d) + np.array(rgb(foot), np.float32) * d
        c = c * (1 + n / n.std() * 0.05)[..., None]
        if rows:
            # 논두렁: 멀수록 촘촘한 가로줄과 비스듬한 줄
            z = 1 / (yy / h - y0 + 0.05)
            xx = np.arange(w)[None, :] / w - 0.5
            bank = (np.abs((z * 0.55 + n * 0.02) % 1 - 0.5) > 0.455) | (np.abs(((xx * z * 0.42) + np.floor(z * 0.55 + 0.5) * 0.37) % 1 - 0.5) > 0.485)
            c = np.where(bank[..., None], c * 0.72, c * (1 + 0.1 * np.sin(np.floor(z * 0.55 + 0.5) * 5)[..., None]))
        self.c = self.c * (1 - mask) + c * mask
        return self

    def put(self, path, x, y, size, shade=1.0, haze=0.0, flip=False):
        """그림의 발을 (x, y)에 둔다. size는 화면 높이에 대한 비율"""
        s = Image.open(f'art/{path}.webp').convert('RGBA')
        s = s.crop(s.getchannel('A').point(lambda a: 255 if a > 8 else 0).getbbox())
        return self.stamp(s, x, y, size, shade, haze, flip)

    def stamp(self, s, x, y, size, shade=1.0, haze=0.0, flip=False):
        hh = round(size * h)
        s = s.resize((max(1, round(s.width * hh / s.height)), hh), Image.LANCZOS)
        if flip:
            s = s.transpose(Image.FLIP_LEFT_RIGHT)
        im = Image.fromarray(np.clip(self.c, 0, 255).astype(np.uint8))
        a = np.asarray(s, np.float32)
        a[..., :3] = a[..., :3] * shade * (1 - haze) + self.mist * haze
        im2 = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8), 'RGBA')
        shadow = Image.new('L', im.size)
        ImageDraw.Draw(shadow).ellipse([x * w - s.width * 0.46, y * h - hh * 0.05, x * w + s.width * 0.46, y * h + hh * 0.05], fill=int(95 * (1 - haze)))
        im.paste((10, 12, 10), (0, 0), shadow.filter(ImageFilter.GaussianBlur(5)))
        im.paste(im2, (round(x * w - s.width / 2), round(y * h - hh)), im2)
        self.c = np.asarray(im, np.float32).copy()
        return self

    def scatter(self, names, n, box, size, shade=1.0, haze=0.0):
        x0, y0, x1, y1 = box
        for x, y in sorted(((self.rng.uniform(x0, x1), self.rng.uniform(y0, y1)) for _ in range(n)), key=lambda q: q[1]):
            grow = 1 if y1 == y0 else 0.75 + 0.5 * (y - y0) / (y1 - y0)
            self.put(names[self.rng.integers(len(names))], x, y, size * grow * self.rng.uniform(0.85, 1.15), shade, haze, self.rng.random() < 0.5)
        return self

    def fog(self, y, thick, amount):
        n = gaussian_filter(self.rng.standard_normal((h, w)), (14, 90))
        band = np.exp(-((np.arange(h)[:, None] / h - y) / thick) ** 2)
        m = np.clip(band * amount * (1 + n / n.std() * 0.35), 0, 0.95)[..., None]
        self.c = self.c * (1 - m) + (self.mist * 0.6 + 100) * m
        return self

    def snowfall(self, n):
        im = Image.fromarray(np.clip(self.c, 0, 255).astype(np.uint8))
        d = ImageDraw.Draw(im, 'RGBA')
        for _ in range(n):
            x, y, r = self.rng.uniform(0, w), self.rng.uniform(0, h), self.rng.uniform(0.8, 2.6) * K / 2
            d.ellipse([x - r, y - r, x + r, y + r], fill=(255, 255, 255, int(self.rng.uniform(90, 210))))
        self.c = np.asarray(im, np.float32).copy()
        return self

    def wall(self, pts, thick, color=(150, 142, 124)):
        """산등성이를 따라 이어지는 성벽과 여장"""
        im = Image.fromarray(np.clip(self.c, 0, 255).astype(np.uint8))
        d = ImageDraw.Draw(im)
        x = np.array([p[0] * w for p in pts])
        y = np.array([p[1] * h for p in pts])
        xs = np.arange(x[0], x[-1], 1)
        ys = gaussian_filter1d(np.interp(xs, x, y), 14)
        t = thick * h
        for px, py in zip(xs, ys):
            n = self.rng.normal(0, 5)
            d.line([px, py, px, py + t], fill=tuple(int(c + n) for c in color))
        for i, (px, py) in enumerate(zip(xs, ys)):
            if (i // int(t * 0.42)) % 2 == 0:
                d.line([px, py - t * 0.24, px, py], fill=tuple(int(c * 0.93) for c in color))
        for k in (0.3, 0.6):
            d.line([(px, py + t * k) for px, py in zip(xs, ys)], fill=tuple(int(c * 0.78) for c in color), width=1)
        d.line([(px, py + t) for px, py in zip(xs, ys)], fill=(60, 58, 44), width=2)
        self.c = np.asarray(im, np.float32).copy()
        return self

    def save(self, id):
        c = self.c.copy()
        n = self.rng.standard_normal((h, w))[..., None]
        c += n * 2.5
        yy, xx = np.mgrid[0:h, 0:w]
        v = np.clip(np.hypot((xx / w - 0.5) * 1.25, (yy / h - 0.5) * 1.15) - 0.42, 0, 1)
        c *= (1 - v * 0.75)[..., None]
        im = Image.fromarray(np.clip(c, 0, 255).astype(np.uint8)).resize((W, H), Image.LANCZOS)
        im.save(f'art/world/scene_{id}.webp', quality=80, method=6)


def keep():
    """일본의 성: 휘어 오르는 돌담 위에 흰 벽의 천수각"""
    im = Image.new('RGBA', (800, 900))
    d = ImageDraw.Draw(im)
    pts = [(400 - 330 + 90 * t ** 0.5, 890 - 250 * t) for t in np.linspace(0, 1, 16)]
    d.polygon(pts + [(800 - a, b) for a, b in reversed(pts)], fill=(116, 112, 104))
    rng = np.random.default_rng(5)
    for _ in range(240):
        x, y = rng.uniform(110, 690), rng.uniform(650, 885)
        s = rng.uniform(8, 20)
        if im.getpixel((int(x), int(y)))[3]:
            f = rng.uniform(0.86, 1.12)
            d.rectangle([x - s, y - s * 0.6, x + s, y + s * 0.6], outline=(82, 80, 74), fill=tuple(int(c * f) for c in (118, 114, 106)))
    y, half = 640, 220
    for i in range(4):
        wall = 72 - i * 5
        d.rectangle([400 - half, y - wall, 400 + half, y], fill=(228, 224, 212))
        d.rectangle([400 - half, y - 20, 400 + half, y], fill=(58, 52, 50))
        for t in np.linspace(-0.75, 0.75, 6 - i):
            d.rectangle([400 + half * t - 9, y - wall + 20, 400 + half * t + 9, y - 28], fill=(62, 58, 58))
        roof(d, 400, y - wall, half + 14, 62, (70, 78, 84), 0.12)
        if i in (0, 2):
            d.polygon([(400 - 70, y - wall - 8), (400, y - wall - 66), (400 + 70, y - wall - 8)], fill=(222, 218, 206), outline=(70, 78, 84))
        y -= wall + 48
        half *= 0.78
    return im


PINES = ['environment/pine0', 'environment/pine1', 'environment/pine2']


def hanyang(id):
    s = Scene(1, ('7fa3bd', 'f1d9ae'), (0.78, 0.2, 15, 'fff0c8'))
    s.ridge(0.5, 0.16, 90, '7f97a8', 'a9b3a8', 0.42, peaks=[(0.3, 0.2, 0.09), (0.18, 0.12, 0.1), (0.62, 0.08, 0.12)])
    s.ridge(0.6, 0.1, 60, '66836a', '7f9468', 0.2, trees=3, peaks=[(0.46, 0.1, 0.14)])
    s.wall([(0, 0.55), (0.1, 0.5), (0.22, 0.44), (0.33, 0.47), (0.46, 0.43), (0.6, 0.51), (0.75, 0.54), (0.88, 0.5), (1, 0.53)], 0.028)
    s.ground(0.62, '9c9468', 'b69f72')
    for x, y, z, p in [(0.08, 0.68, 0.13, 'store0'), (0.2, 0.67, 0.12, 'inn0'), (0.8, 0.68, 0.13, 'warehouse0'), (0.92, 0.67, 0.12, 'store0'), (0.32, 0.68, 0.11, 'thatch0'), (0.69, 0.69, 0.11, 'dojang0'), (0.02, 0.78, 0.17, 'inn0'), (0.14, 0.79, 0.18, 'dojang0'), (0.86, 0.8, 0.18, 'store0'), (0.99, 0.79, 0.18, 'dojang0')]:
        s.put('town/' + p, x, y, z, 0.95, 0.12 if y < 0.72 else 0.03)
    s.wall([(0, 0.82), (0.36, 0.82)], 0.1).wall([(0.64, 0.82), (1, 0.82)], 0.1)
    s.stamp(gate(), 0.5, 0.945, 0.6)
    s.scatter(PINES, 3, (0.02, 0.97, 0.24, 1.0), 0.24).scatter(PINES, 3, (0.78, 0.97, 0.98, 1.0), 0.24)
    return s


def gyeonggi(id):
    s = Scene(2, ('86b4cc', 'f2e3bd'), (0.2, 0.22, 13, 'fff3d0'))
    s.ridge(0.5, 0.14, 100, '87a3ae', 'a8b8a4', 0.4, peaks=[(0.7, 0.16, 0.08), (0.8, 0.1, 0.07)]).ridge(0.56, 0.07, 60, '6d8f66', '8aa36a', 0.16, trees=3)
    s.water(0.57, 0.8, '3f7f92', '9cc3c4').put('environment/boat0', 0.36, 0.7, 0.13).put('environment/boat0', 0.62, 0.65, 0.08, 1, 0.15)
    s.ground(0.79, '90a058', '66803f').put('town/station0', 0.82, 0.93, 0.33).put('town/thatch0', 0.62, 0.9, 0.18)
    s.scatter(['environment/reed0', 'environment/reed1'], 12, (0, 0.86, 0.5, 1.0), 0.13).put('environment/pine0', 0.96, 0.99, 0.5)
    return s


def chungcheong(id):
    s = Scene(3, ('8fb3b8', 'f3d8a4'), (0.62, 0.24, 14, 'ffe9b0'))
    s.ridge(0.5, 0.1, 110, '8b9f9c', 'aab39a', 0.4).ridge(0.6, 0.14, 80, '6f8a55', '93a05e', 0.12, trees=3, peaks=[(0.22, 0.12, 0.13)])
    s.wall([(0.02, 0.55), (0.1, 0.47), (0.2, 0.4), (0.3, 0.45), (0.4, 0.53), (0.46, 0.58)], 0.045).put('environment/pavilion0', 0.2, 0.42, 0.16)
    s.water(0.62, 0.82, '4c8088', 'b7c7ae').ground(0.8, 'a6a357', '7c8a45', rows=0).put('town/thatch0', 0.7, 0.9, 0.2).put('town/thatch0', 0.84, 0.94, 0.25)
    s.scatter(['environment/oak0', 'environment/oak1', 'townsfolk/cherry0'], 5, (0.05, 0.92, 0.5, 1.0), 0.28)
    return s


def jeolla(id):
    s = Scene(4, ('8dbbd0', 'f8e2b0'), (0.82, 0.2, 14, 'fff2c4'))
    s.ridge(0.45, 0.07, 90, '8ea9b0', 'b4bd9e', 0.4, peaks=[(0.16, 0.12, 0.1)]).ground(0.46, 'd6bd5a', 'b99a35', 0.01, rows=1)
    s.water(0.44, 0.475, '6fa9b4', 'b3d4d2').put('town/thatch0', 0.3, 0.66, 0.15, 1, 0.05).put('town/thatch0', 0.42, 0.68, 0.17).put('town/inn0', 0.2, 0.72, 0.24)
    im = Image.fromarray(np.clip(s.c, 0, 255).astype(np.uint8))
    d = ImageDraw.Draw(im)
    # 대숲
    for i in range(70):
        x, top = s.rng.uniform(0.74, 1.02) * w, s.rng.uniform(0.02, 0.3) * h
        g = s.rng.uniform(0.55, 1.1)
        c = tuple(int(v * g) for v in (112, 146, 70))
        bend = s.rng.uniform(-24, 24)
        d.line([(x, h), (x + bend * 0.3, (h + top) / 2), (x + bend, top)], fill=c, width=int(s.rng.uniform(4, 8)))
        for y in np.arange(top, h, 44):
            d.line([x + bend * (1 - (y - top) / h) - 5, y, x + bend * (1 - (y - top) / h) + 5, y], fill=tuple(int(v * 0.6) for v in c), width=2)
        for _ in range(9):
            lx, ly, a = x + bend * 0.8 + s.rng.uniform(-30, 30), top + s.rng.uniform(-10, 190), s.rng.uniform(0.3, 1.2)
            sx = s.rng.choice([-1, 1])
            e = (lx + sx * 34 * math.cos(a), ly + 34 * math.sin(a))
            d.polygon([(lx, ly), ((lx + e[0]) / 2 + 3, (ly + e[1]) / 2 - 5), e, ((lx + e[0]) / 2 - 3, (ly + e[1]) / 2 + 5)], fill=tuple(int(v * s.rng.uniform(0.7, 1.15)) for v in (96, 142, 66)))
    s.c = np.asarray(im, np.float32).copy()
    return s.put('environment/jangseung0', 0.6, 0.94, 0.32).put('townsfolk/hay0', 0.08, 0.95, 0.18)


def gyeongsang(id):
    s = Scene(5, ('6f9cb8', 'f5cf9e'), (0.46, 0.33, 15, 'ffe2ae'))
    s.water(0.42, 0.76, '2f6a85', 'a9c4c0', 0.8).ridge(0.44, 0.05, 60, '7f97a2', 'a8b2a8', 0.4)
    s.c[int(0.44 * h):int(0.76 * h)] *= 1.0
    s.water(0.445, 0.76, '2f6a85', 'a9c4c0', 0.8).ridge(0.8, 0.04, 70, '6f8a50', '8a8f55', 0.05, trees=3, peaks=[(1.0, 0.42, 0.2), (0.86, 0.12, 0.1)])
    s.put('environment/boat0', 0.3, 0.62, 0.15).put('environment/boat0', 0.52, 0.54, 0.08, 1, 0.12).put('environment/boat0', 0.12, 0.53, 0.07, 1, 0.15)
    s.wall([(0.55, 0.76), (0.68, 0.71), (0.8, 0.62), (0.9, 0.5), (1, 0.42)], 0.055).ground(0.84, 'a99a62', '86794a')
    s.stamp(gate(1), 0.74, 0.96, 0.4).put('town/warehouse0', 0.2, 0.94, 0.26).put('environment/crate0', 0.34, 0.95, 0.09).put('environment/crate0', 0.38, 0.97, 0.1)
    return s


def gangwon(id):
    s = Scene(6, ('6e94ac', 'dfe5dc'))
    s.ridge(0.46, 0.17, 70, '7d98a4', 'a9bcbb', 0.4, 0.09, peaks=[(0.3, 0.08, 0.1), (0.75, 0.12, 0.12)]).fog(0.42, 0.08, 0.6)
    s.ridge(0.62, 0.3, 55, '4d7365', '6d8f78', 0.2, trees=5, peaks=[(0.15, 0.1, 0.1), (0.9, 0.12, 0.1)]).fog(0.62, 0.07, 0.6)
    s.ridge(0.85, 0.22, 60, '2f5644', '3f6a4c', 0.05, trees=8).fog(0.86, 0.06, 0.35)
    s.ground(0.88, '3f5f3c', '2c4630').scatter(PINES, 7, (0.0, 0.94, 0.36, 1.03), 0.46, 0.85).scatter(PINES, 7, (0.66, 0.94, 1.0, 1.03), 0.5, 0.85).put('environment/hut0', 0.5, 0.95, 0.24)
    return s


def hwanghae(id):
    s = Scene(7, ('6a7f92', 'cfcbbd'), (0.7, 0.24, 13, 'f3ead2'))
    s.water(0.44, 0.8, '4b6c78', 'aab4b0', 0.35).ridge(0.49, 0.1, 50, '7d8c92', 'a5aca6', 0.4, peaks=[(0.2, 0.1, 0.07)])
    s.water(0.49, 0.8, '4b6c78', 'aab4b0', 0.35).fog(0.5, 0.06, 0.75).put('environment/boat0', 0.55, 0.66, 0.13, 0.8, 0.25).fog(0.68, 0.05, 0.6)
    s.ground(0.79, '88895c', '5d6444').scatter(['environment/reed0', 'environment/reed1'], 14, (0.45, 0.86, 1.0, 1.0), 0.15, 0.9).put('environment/tomb0', 0.16, 0.93, 0.16, 0.9).put('environment/tomb1', 0.29, 0.96, 0.17, 0.9).put('environment/deadtree0', 0.07, 0.97, 0.48, 0.8).put('environment/stele0', 0.38, 0.95, 0.17, 0.9)
    return s


def pyeongan(id):
    s = Scene(8, ('7b98ad', 'ead6b6'), (0.86, 0.26, 13, 'ffe7bd'))
    s.ridge(0.46, 0.2, 60, '8697a4', 'b0b4ab', 0.42, 0.1).ridge(0.58, 0.13, 60, '637b66', '84907a', 0.18, trees=3)
    s.water(0.57, 0.76, '3e6f82', 'b0c3be').ridge(0.84, 0.06, 80, '6b7c50', '7d8455', 0.03, peaks=[(0.12, 0.26, 0.2)], trees=3)
    s.wall([(0, 0.55), (0.12, 0.56), (0.24, 0.65), (0.38, 0.76), (0.6, 0.8), (1, 0.79)], 0.07).put('environment/pavilion0', 0.12, 0.6, 0.27).ground(0.88, '9a9160', '74704a')
    s.put('environment/watchtower0', 0.78, 0.95, 0.5).put('environment/tent0', 0.6, 0.96, 0.17).put('environment/brazier0', 0.47, 0.96, 0.13).put('environment/pine1', 0.96, 1.0, 0.42)
    return s


def hamgyeong(id):
    s = Scene(9, ('54758f', 'dbe5ea'))
    s.ridge(0.5, 0.16, 60, '8fa4b4', 'c2d0d8', 0.35, 0.8, peaks=[(0.52, 0.3, 0.17), (0.4, 0.1, 0.06), (0.66, 0.08, 0.06)]).fog(0.5, 0.06, 0.55)
    s.ridge(0.68, 0.16, 50, '49645f', '8fa4a4', 0.16, 0.35, trees=6).ground(0.76, 'dde6ea', 'b9c9d2', 0.02)
    s.scatter(PINES, 8, (0, 0.8, 0.34, 0.99), 0.36, 0.78).scatter(PINES, 7, (0.68, 0.8, 1, 0.99), 0.36, 0.78).put('environment/stele0', 0.5, 0.92, 0.22, 0.9).put('environment/hut0', 0.38, 0.88, 0.17, 0.95)
    return s.snowfall(420)


def jeju(id):
    s = Scene(10, ('63a9cc', 'e6efd8'), (0.8, 0.18, 14, 'fff6cf'))
    s.ridge(0.6, 0.02, 200, '6f9b7f', '8fb878', 0.25, peaks=[(0.46, 0.34, 0.3), (0.2, 0.05, 0.05), (0.78, 0.07, 0.06)]).ground(0.6, '8dba58', '6f9c42', 0.012)
    s.water(0.64, 0.8, '2d86a0', '7fd0cc', 0.9).ground(0.8, '7fa548', '587a34')
    im = Image.fromarray(np.clip(s.c, 0, 255).astype(np.uint8))
    d = ImageDraw.Draw(im)
    # 현무암 돌담
    for r in range(4):
        x = -10
        while x < w:
            ww, g = s.rng.uniform(16, 32), s.rng.uniform(0.7, 1.25)
            y = 0.9 * h + 10 * math.sin(x / 190) + r * 13
            d.rounded_rectangle([x, y, x + ww, y + 14], 5, fill=tuple(int(v * g) for v in (66, 64, 66)), outline=(34, 32, 34))
            x += ww
    s.c = np.asarray(im, np.float32).copy()
    s.put('town/thatch0', 0.2, 0.9, 0.24).put('town/thatch0', 0.34, 0.9, 0.2).put('environment/boat0', 0.7, 0.74, 0.1)
    return s.put('environment/flower1', 0.6, 0.98, 0.07).put('environment/flower2', 0.7, 0.99, 0.07)


def north(id):
    s = Scene(11, ('3f5370', 'c5cfd6'), (0.24, 0.2, 12, 'f2f4ee'))
    s.ridge(0.46, 0.22, 50, '7588a0', 'aebcc8', 0.38, 0.55, peaks=[(0.7, 0.14, 0.09)]).fog(0.46, 0.06, 0.6)
    s.ridge(0.6, 0.06, 120, '6f7f78', 'b0bcba', 0.2, 0.5, trees=4).ground(0.62, 'cdd6d6', '9cabaf', 0.02)
    s.put('environment/ruin0', 0.7, 0.84, 0.34, 0.8, 0.1).put('environment/pillar0', 0.56, 0.86, 0.26, 0.8, 0.08).put('environment/pillar1', 0.85, 0.88, 0.28, 0.8).put('environment/tent0', 0.22, 0.88, 0.22, 0.9).put('environment/tent0', 0.34, 0.92, 0.2, 0.9).put('environment/brazier0', 0.28, 0.96, 0.13)
    return s.scatter(['environment/deadtree0'], 3, (0.0, 0.95, 0.12, 1.0), 0.4, 0.7).snowfall(260)


def japan(id):
    s = Scene(12, ('7c93b5', 'f7cdb0'), (0.24, 0.3, 17, 'ffdcb4'))
    s.ridge(0.56, 0.02, 200, '7d8ea6', 'bdb8b4', 0.32, 0.42, peaks=[(0.3, 0.36, 0.17)]).ridge(0.62, 0.08, 60, '5f7a5e', '8a9870', 0.14, trees=3)
    s.water(0.6, 0.76, '476f8a', 'c5c0b2', 0.7).put('environment/boat0', 0.56, 0.7, 0.1).ground(0.77, '7d9150', '5b703e')
    s.stamp(keep(), 0.72, 0.93, 0.8)
    return s.scatter(['townsfolk/cherry0', 'townsfolk/cherry1'], 5, (0.02, 0.92, 0.48, 1.0), 0.36).put('townsfolk/cherry1', 0.95, 1.0, 0.42)


ALL = [hanyang, gyeonggi, chungcheong, jeolla, gyeongsang, gangwon, hwanghae, pyeongan, hamgyeong, jeju, north, japan]
for f in ALL:
    if len(sys.argv) == 1 or f.__name__ in sys.argv[1:]:
        f(f.__name__).save(f.__name__)
