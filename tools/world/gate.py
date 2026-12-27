"""성문의 그림. 풍경과 도성도가 함께 쓴다."""
import math

import numpy as np
from PIL import Image, ImageDraw


def roof(d, cx, y, half, rise, tile, over=0.16):
    """처마 끝이 들린 기와지붕. 용마루, 내림마루와 단청 띠까지"""
    e, m = half * (1 + over), half * 0.62
    curve = lambda t: rise * (0.98 * t ** 1.5)
    left = [(cx - e + (e - m) * t, y - rise * 0.12 * (1 - t) ** 3 - curve(t)) for t in np.linspace(0, 1, 18)]
    right = [(2 * cx - a, b) for a, b in reversed(left)]
    eave = [(cx + e * math.cos(t), y + rise * 0.1 * math.sin(t) ** 1.0 - rise * 0.12 * abs(math.cos(t)) ** 3) for t in np.linspace(0, math.pi, 24)]
    d.polygon(left + right + eave, fill=tile)
    for t in np.linspace(-0.96, 0.96, 34):
        top = cx + m * t
        d.line([top, y - rise * 0.97, cx + e * t, y + rise * 0.04], fill=tuple(int(c * 0.76) for c in tile), width=1)
    d.line([(cx - m, y - rise), (cx + m, y - rise)], fill=(196, 192, 178), width=max(2, int(rise * 0.13)))
    for s in (left, right):
        d.line(s, fill=(186, 182, 168), width=max(2, int(rise * 0.09)))
    d.line(eave, fill=(58, 110, 88), width=max(2, int(rise * 0.1)))


def gate(tiers=2):
    """돌로 쌓은 홍예문 위에 문루를 올린 성문(숭례문을 본떴다)"""
    im = Image.new('RGBA', (900, 760))
    d = ImageDraw.Draw(im)
    stone, x0, x1, y0, y1 = (168, 158, 136), 110, 790, 430, 750
    d.polygon([(x0 + 14, y0), (x1 - 14, y0), (x1, y1), (x0, y1)], fill=stone)
    rng = np.random.default_rng(3)
    for r in range(9):
        y = y0 + r * 36
        x = x0 + (r % 2) * 30 + 8
        while x < x1 - 20:
            ww = rng.integers(48, 84)
            f = rng.uniform(0.84, 1.08)
            c = tuple(int(v * f) for v in stone)
            d.rectangle([x, y, min(x + ww, x1 - 8), y + 34], fill=c, outline=(112, 104, 88))
            x += ww
    d.rectangle([x0 + 8, y0 - 22, x1 - 8, y0], fill=(136, 128, 110))
    d.pieslice([370, 500, 530, 660], 180, 360, fill=(28, 22, 20))
    d.rectangle([370, 580, 530, 750], fill=(28, 22, 20))
    d.arc([358, 488, 542, 672], 180, 360, fill=(206, 196, 172), width=12)
    y, half = y0 - 22, 290
    for i in range(tiers):
        wall = 78 if i == 0 else 54
        d.rectangle([450 - half, y - wall, 450 + half, y], fill=(122, 48, 38))
        for t in np.linspace(-1, 1, 7):
            x = 450 + half * t * 0.97
            d.rectangle([x - 7, y - wall, x + 7, y], fill=(158, 60, 44))
        d.rectangle([450 - half, y - wall, 450 + half, y - wall + 20], fill=(52, 104, 90))
        for t in np.linspace(-0.98, 0.98, 30):
            x = 450 + half * t
            d.rectangle([x - 3, y - wall + 4, x + 3, y - wall + 18], fill=(204, 142, 74))
        roof(d, 450, y - wall, half + 22, 92, (62, 70, 80))
        y -= wall + 82
        half *= 0.8
    return im
