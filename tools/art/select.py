"""
캐릭터 선택 화면의 전신 그림을 공식 원화에서 만든다. 원화는 고치지 않고 읽기만 한다. 파이썬의 Pillow와 numpy가 필요하다.
  python3 tools/art/select.py          art/characters/select에 검객과 궁수(1000×1300, 투명, 발바닥이 아래에서 50px 위)
검객은 얼굴, 머리, 옷을 그대로 두고 손에 든 칼만 조선 전기의 환도로 다시 그린다(docs/CHARACTER_DESIGN_GUIDE.md).
"""
import os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

SRC, OUT = 'art/characters/references', 'art/characters/select'
ORIGIN, ZOOM, K = (320, 430), 3, 2  # 칼 둘레를 잘라 세 배로 본 좌표를 쓰고, 그 두 배로 그려 줄인다
SIZE = (480, 370)


def cut(name):
    """밝고 색이 옅은 바탕을 가장자리에서 이어진 만큼, 그리고 팔다리 사이의 막힌 곳까지 지운다"""
    im = Image.open(f'{SRC}/{name}.png').convert('RGB')
    a = np.array(im).astype(int)
    light = (a.min(2) > 150) & (a.max(2) - a.min(2) < 60)
    m = Image.fromarray(np.where(light, 255, 0).astype('uint8')).copy()
    seeds = [(20, 20), (840, 20), (20, 1130), (840, 1130), (430, 1130), (20, 600), (840, 600)]
    if name == 'archer':
        seeds += [(560, 560), (400, 690), (330, 470)]
    for p in seeds:
        if m.getpixel(p) == 255:
            ImageDraw.floodfill(m, p, 128)
    for y in range(60, 1000, 3):
        for x in range(150, 780, 3):
            if m.getpixel((x, y)) != 255 or (395 < x < 485 and 200 < y < 290):
                continue
            t = m.copy()
            ImageDraw.floodfill(t, (x, y), 128)
            d = int((np.array(t) != np.array(m)).sum())
            if d > 60 and not (name == 'archer' and x < 250 and d < 400 and y < 620):
                m = t
            else:
                ImageDraw.floodfill(m, (x, y), 200)
    # 머리카락, 화살, 손가락 사이의 작은 틈. 바탕과 색이 같은 조각만 지운다(속깃과 깍지는 남긴다)
    paper = np.median(a[20:120, 20:120].reshape(-1, 3), 0)
    same = light & (abs(a - paper).max(2) < 16)
    for y, x in np.argwhere(same):
        if m.getpixel((int(x), int(y))) == 128 or (395 < x < 485 and 200 < y < 290) or (name == 'archer' and 208 < x < 242 and 442 < y < 472):
            continue
        ImageDraw.floodfill(m, (int(x), int(y)), 128)
    back = np.array(m) == 128
    back[960:1100, 700:790] = True  # 오른쪽 아래의 별 표시
    a[960:1100, 700:790] = a[950, 700]
    # 경계의 두세 화소는 바탕과 섞인 비율을 밝기에서 되짚어, 머리카락과 비녀 같은 가는 것도 남긴다
    grow = lambda q, r: np.array(Image.fromarray((q * 255).astype('uint8')).filter(ImageFilter.MaxFilter(r))) > 0
    lum = a.mean(2)
    mix = np.clip((paper.mean() - 6 - lum) / (paper.mean() - 62), 0, 1)
    alpha = np.where(back, np.where(grow(~back, 5), mix, 0), np.where(grow(back, 3), np.maximum(mix, .35), 1))
    rgb = np.where(alpha[..., None] > .02, (a - (1 - alpha[..., None]) * paper) / np.maximum(alpha[..., None], .02), a)
    out = Image.fromarray(np.dstack([np.clip(rgb, 0, 255), alpha * 255]).astype('uint8'), 'RGBA')
    return out


# ---------- 환도 ----------
def curve(pts, n=160):
    """점을 부드럽게 지나는 선과, 각 자리의 옆 방향"""
    p = np.array([pts[0], *pts, pts[-1]], float)
    seg = len(pts) - 1
    t = np.linspace(0, seg - 1e-6, n)
    i, f = t.astype(int), (t % 1)[:, None]
    a, b, c, d = p[i], p[i + 1], p[i + 2], p[i + 3]
    q = b + .5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a)))
    g = np.gradient(q, axis=0)
    g /= np.linalg.norm(g, axis=1)[:, None]
    return q, np.stack([-g[:, 1], g[:, 0]], 1)


def shade(c, v):
    c = np.array(c, float)
    return tuple(int(x) for x in np.clip(c * v if v < 1 else c + (255 - c) * (v - 1), 0, 255))


class Paint:
    def __init__(self):
        self.im = Image.new('RGBA', (SIZE[0] * ZOOM * K, SIZE[1] * ZOOM * K))
        self.d = ImageDraw.Draw(self.im)

    def poly(self, pts, fill):
        self.d.polygon([(x * K, y * K) for x, y in pts], fill=fill)

    def line(self, pts, fill, w):
        self.d.line([(x * K, y * K) for x, y in pts], fill=fill, width=max(1, round(w * K)), joint='curve')
        for x, y in (pts[0], pts[-1]):
            r = w * K / 2
            self.d.ellipse((x * K - r, y * K - r, x * K + r, y * K + r), fill=fill)

    def rod(self, q, n, half, colour, a=0., b=1., line=4., seed=3):
        """둥근 막대. 왼쪽 위에서 빛을 받고, 아래는 어둡되 가장자리에 되비친 빛이 있다. half와 colour는 자리 t의 함수"""
        m = len(q)
        i0, i1 = int(a * (m - 1)), int(b * (m - 1))
        h = np.array([half(i / (m - 1)) for i in range(m)])
        top, low = q - n * h[:, None], q + n * h[:, None]
        self.poly([*map(tuple, q[i0:i1 + 1] - n[i0:i1 + 1] * (h[i0:i1 + 1, None] + line)), *map(tuple, (q[i0:i1 + 1] + n[i0:i1 + 1] * (h[i0:i1 + 1, None] + line))[::-1])], (17, 13, 14, 255))
        r = np.random.default_rng(seed)
        bands = 22
        jitter = np.convolve(r.normal(0, 1, bands + 4), [.25, .5, .25], 'same')[2:-2] * .05
        for k in range(bands):
            s0, s1 = k / bands, (k + 1.3) / bands
            s = (s0 + s1) / 2
            v = .5 + .62 * np.exp(-((s - .27) / .13) ** 2) + .22 * np.exp(-((s - .5) / .3) ** 2) + .18 * np.exp(-((s - .93) / .05) ** 2) + jitter[k]
            for i in range(i0, i1):
                j = min(i + 2, i1)
                p = [top[i] + (low[i] - top[i]) * s0, top[j] + (low[j] - top[j]) * s0, top[j] + (low[j] - top[j]) * min(1, s1), top[i] + (low[i] - top[i]) * min(1, s1)]
                self.poly([tuple(x) for x in p], (*shade(colour(i / (m - 1)), v), 255))

    def done(self):
        return self.im.resize(SIZE, Image.LANCZOS)


BRASS, LACQUER, RED = (156, 124, 72), (52, 46, 52), (94, 42, 36)


def strands(p, root, tip, spread, n, dark, lit, seed):
    """술. 가는 올을 여러 겹 긋는다"""
    r = np.random.default_rng(seed)
    root, tip = np.array(root, float), np.array(tip, float)
    for k in range(n):
        s = r.uniform(-1, 1)
        end = tip + [s * spread, -abs(s) * 14 + r.uniform(-10, 8)]
        c = root + (end - root) * .45 + [s * spread * .75, 0]
        q, _ = curve([tuple(root + [s * 5, 0]), tuple(c), tuple(end)], 24)
        t = r.uniform(0, 1) * (.55 + .45 * (1 - abs(s + .3)))
        p.line([tuple(x) for x in q], (*(int(a + (b - a) * t) for a, b in zip(dark, lit)), 255), r.uniform(2.2, 4))


def hwando(figure):
    a = np.array(figure)
    x0, y0 = ORIGIN
    # 1) 옛 칼집이 바탕 위로 나온 부분을 지운다. 그 아래의 남색 띠는 남긴다
    old = Image.new('L', (figure.width * 4, figure.height * 4))
    at = lambda pts: [((x / ZOOM + x0) * 4, (y / ZOOM + y0) * 4) for x, y in pts]
    ImageDraw.Draw(old).polygon(at([(770, 440), (1000, 560), (1380, 690), (1380, 810), (1230, 790), (1040, 716), (900, 655), (800, 606), (770, 590)]), fill=255)
    erase = np.array(old.resize(figure.size, Image.LANCZOS)) / 255
    a[..., 3] = (a[..., 3] * (1 - erase)).astype('uint8')
    figure = Image.fromarray(a)

    # 2) 옛 코등이와 자루가 새 칼보다 큰 곳을 옷의 색으로 덮는다
    patch = Paint()
    cloth = lambda pts, c: patch.poly(pts, (*c, 255))
    cloth([(384, 352), (420, 330), (470, 372), (452, 424), (412, 430), (384, 408)], (37, 34, 37))
    cloth([(430, 300), (436, 262), (476, 258), (506, 296), (500, 330)], (36, 32, 35))
    cloth([(500, 262), (536, 266), (540, 298), (506, 300)], (58, 43, 38))
    under = patch.done().filter(ImageFilter.GaussianBlur(.8))
    figure.alpha_composite(under, ORIGIN)
    cord = Paint()
    # 코등이 뒤로 가려졌던 남색 장식끈을 잇는다
    q, _ = curve([(396, 262), (400, 330), (398, 400), (402, 446)], 40)
    cord.line([tuple(v) for v in q], (17, 17, 30, 255), 17)
    cord.line([tuple(v) for v in q], (47, 60, 108, 255), 11)
    for i in range(0, 38, 3):
        cord.line([tuple(q[i] + [-4, 2]), tuple(q[i] + [4, -2])], (86, 104, 160, 255), 2)
    figure.alpha_composite(cord.done(), ORIGIN)

    # 3) 칼집. 손 아래에서 시작해 옛것보다 짧고, 끝이 위로 크게 휜다
    s = Paint()
    q, n = curve([(560, 428), (690, 498), (830, 562), (980, 604), (1130, 612), (1244, 590)], 240)
    # 두 번째 고리에서 허리로 올라가는 끈
    c1, _ = curve([(944, 566), (880, 452), (790, 398), (690, 372)], 60)
    s.line([tuple(v) for v in c1], (18, 16, 28, 255), 15)
    s.line([tuple(v) for v in c1], (52, 64, 112, 255), 9)
    for i in range(0, 58, 4):
        s.line([tuple(c1[i] + [-3, 3]), tuple(c1[i] + [3, -3])], (92, 108, 162, 255), 2)
    half = lambda t: (53 - 9 * t) * (1 if t < .972 else max(.05, 1 - ((t - .972) / .028) ** 2) ** .5)
    r = np.random.default_rng(5)
    s.rod(q, n, half, lambda t: LACQUER, line=4.5)
    # 물고기 가죽의 잔 돌기
    for _ in range(1500):
        i, w = int(r.uniform(18, 232)), r.uniform(-.92, .92)
        h = half(i / 239)
        v = q[i] + n[i] * h * w
        g = 74 if w < -.1 else 54
        s.d.ellipse([v[0] * K - 2.6, v[1] * K - 2.6, v[0] * K + 2.6, v[1] * K + 2.6], fill=(g, g - 7, g - 2, 255))
    bands = [(.095, .165), (.265, .315), (.53, .575), (.925, 1.)]
    for b0, b1 in bands:
        s.rod(q, n, lambda t: half(t) + 3.5, lambda t: BRASS, b0, b1, line=4)
        for t in (b0 + .008, min(.955, b1 - .010)):
            i = int(t * 239)
            h = half(t) + 3
            s.line([tuple(q[i] - n[i] * h), tuple(q[i] + n[i] * h)], (78, 58, 32, 255), 2.4)
    # 고리 두 개
    i = int(.5525 * 239)
    for o in ([743, 459], q[i] - n[i] * (half(.5525) + 17)):
        for w, col in ((13, (20, 15, 13, 255)), (7.5, (176, 142, 84, 255))):
            e = 17 * K
            s.d.ellipse([o[0] * K - e, o[1] * K - e, o[0] * K + e, o[1] * K + e], outline=col, width=round(w * K * .8))
    scab = np.array(s.done())
    # 손과 팔 보호구 앞으로는 나오지 않는다
    hide = Image.new('L', (SIZE[0] * 4, SIZE[1] * 4))
    ImageDraw.Draw(hide).polygon([(x / ZOOM * 4, y / ZOOM * 4) for x, y in [(430, 270), (700, 250), (735, 330), (700, 362), (668, 380), (660, 408), (640, 424), (624, 440), (606, 470), (584, 486), (430, 486)]], fill=255)
    keep = 1 - np.array(hide.resize(SIZE, Image.LANCZOS)) / 255
    scab[..., 3] = (scab[..., 3] * keep).astype('uint8')
    figure.alpha_composite(Image.fromarray(scab), ORIGIN)

    # 4) 자루, 놋쇠 칼머리, 작고 둥근 코등이, 구멍에 드리운 붉은 술
    h = Paint()
    q, n = curve([(98, 126), (190, 176), (320, 262), (452, 350)], 160)
    strands(h, (176, 176), (150, 452), 34, 90, (58, 14, 15), (164, 54, 44), 8)
    h.rod(np.array([[176, 214], [174, 232], [172, 250]], float).repeat(8, 0) + np.linspace(0, 1, 24)[:, None] * [0, .5], np.tile([1., 0.], (24, 1)), lambda t: 15, lambda t: BRASS, line=3)
    h.rod(q, n, lambda t: 33 + 2 * t, lambda t: RED, line=4.5)
    # 가죽 끈을 비스듬히 한 방향으로만 감는다. 마름모꼴 감개가 아니다
    for i in range(34, 146, 9):
        j = min(159, i + 7)
        a0, b0 = q[i] - n[i] * 35, q[j] + n[j] * 35
        h.line([tuple(a0), tuple((a0 + b0) / 2 + [2, 2]), tuple(b0)], (44, 14, 13, 255), 4)
        h.line([tuple(a0 + [4, 1]), tuple((a0 * .55 + b0 * .45) + [6, 2])], (150, 80, 64, 255), 2)
    h.rod(q, n, lambda t: 40 - 9 * max(0, (.04 - t) / .04) ** 2, lambda t: BRASS, 0, .15, line=4.5)
    h.rod(q, n, lambda t: 38, lambda t: BRASS, .915, 1., line=4)
    for r1, col in ((11, (22, 15, 12, 255)), (7.5, (198, 164, 98, 255)), (4, (24, 15, 12, 255))):
        h.d.ellipse([(176 - r1) * K, (172 - r1) * K, (176 + r1) * K, (172 + r1) * K], fill=col)
    # 코등이: 무늬 없는 둥근 판
    c, u, v = np.array([452., 352.]), np.array([-.55, .83]), np.array([.83, .55])
    ring = lambda ru, rv, o=0.: [tuple(c + v * o + u * ru * np.cos(t) + v * rv * np.sin(t)) for t in np.linspace(0, 2 * np.pi, 72)]
    h.poly(ring(67, 30, 5), (17, 13, 12, 255))
    h.poly(ring(62, 25, 5), (*shade(BRASS, .5), 255))
    h.poly(ring(62, 24, -1), (*shade(BRASS, .95), 255))
    h.poly(ring(54, 19, -2), (*shade(BRASS, .72), 255))
    h.line(ring(58, 22, -1)[24:46], (*shade(BRASS, 1.55), 255), 3)
    # 판 앞에 자루 끝을 다시 얹는다
    h.rod(q, n, lambda t: 36, lambda t: BRASS, .90, .985, line=3.5)
    hilt = np.array(h.done())
    fist = Image.new('L', (SIZE[0] * 4, SIZE[1] * 4))
    ImageDraw.Draw(fist).polygon([(x / ZOOM * 4, y / ZOOM * 4) for x, y in [(505, 300), (600, 290), (600, 480), (470, 440), (456, 418), (470, 400), (492, 374), (500, 340)]], fill=255)
    hilt[..., 3] = (hilt[..., 3] * (1 - np.array(fist.resize(SIZE, Image.LANCZOS)) / 255)).astype('uint8')
    # 자루가 옷에 드리운 그늘
    dark = Image.fromarray(hilt).getchannel('A').filter(ImageFilter.GaussianBlur(3)).point(lambda v: int(v * .5))
    sh = Image.new('RGBA', SIZE)
    sh.paste((8, 6, 12, 255), (0, 0), dark)
    base = np.array(figure.getchannel('A'))
    lay = Image.new('RGBA', figure.size)
    lay.paste(sh, (ORIGIN[0] + 1, ORIGIN[1] + 4), sh)
    lay = np.array(lay)
    lay[..., 3] = np.minimum(lay[..., 3], base)
    figure.alpha_composite(Image.fromarray(lay))
    figure.alpha_composite(Image.fromarray(hilt), ORIGIN)
    return figure


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    # 검객은 새 원화로 바뀌어 puppet/select.py가 만든다
    for name in ('archer',):
        im = cut(name)
        box = im.getchannel('A').point(lambda v: 255 if v > 8 else 0).getbbox()
        if name == 'swordsman':
            im = hwando(im)
        # 칼을 바꾼 뒤에도 인물의 크기와 자리가 그대로이도록 원화의 테두리로 맞춘다
        im = im.crop(box)
        k = min(1190 / im.height, 1000 / im.width)
        im = im.resize((int(im.width * k), int(im.height * k)), Image.LANCZOS)
        page = Image.new('RGBA', (1000, 1300))
        page.paste(im, ((1000 - im.width) // 2, 1250 - im.height))
        page.save(f'{OUT}/{name}.webp', quality=92)
        print(f'{OUT}/{name}.webp', box)
