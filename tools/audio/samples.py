"""견본 음원 다섯 개를 만든다: python samples.py 나갈폴더 [이름…]"""
import sys, wave
from pathlib import Path
import numpy as np
from instruments import *


def save(path, x, peak=-1.2):
    x = x / np.abs(x).max() * 10 ** (peak / 20)
    i = np.clip(np.round(x.T * 8388607), -8388608, 8388607).astype('<i4')
    raw = i.reshape(-1, 1).view(np.uint8).reshape(-1, 4)[:, :3].tobytes()
    with wave.open(str(path), 'wb') as w:
        w.setnchannels(2); w.setsampwidth(3); w.setframerate(SR); w.writeframes(raw)


def fade(x, out=0.05):
    n = int(out * SR)
    x[:, -n:] *= np.cos(np.linspace(0, np.pi / 2, n)) ** 2
    return x


# ── 청운마을 ────────────────────────────────────────────────
# 황종 평조에 드는 다섯 음(Eb F Ab Bb C)만 쓴 새 가락. 12/8, 한 마디 3.75초, 여덟 마디 = 30초

def village():
    rng = np.random.default_rng(1479)
    bar, ends = 3.75, 30.0
    e = bar / 12
    total = ends + 5
    mix = np.zeros((2, int(total * SR)))
    # (여덟분음표 자리, 길이, 음, 세기, 꾸밈)
    tune = [
        (9, 2, 70, .5, 'u'), (11, 1, 72, .55, ''), (12, 6.4, 75, .74, 'gv'), (18.4, 1.6, 72, .62, ''), (20, 1, 70, .55, ''), (21, 2.6, 72, .6, 't'),
        (24.5, 7, 68, .66, 'uv'), (32, 1, 70, .55, ''), (33, 1.5, 72, .62, ''), (34.5, 1.5, 75, .7, ''), (36, 7, 77, .86, 'gv'), (43, 1, 75, .72, ''), (44, 1, 72, .66, ''), (45, 2.4, 75, .7, 'tf'),
        (48.4, 4.6, 72, .7, 'gv'), (53, 1, 70, .6, ''), (54, 5.2, 68, .64, 'vf'), (60, 2, 70, .62, 'u'), (62, 1, 72, .68, ''), (63, 2, 75, .76, 'g'), (65, 1, 77, .78, ''), (66, 5.3, 80, .9, 'v'), (71.3, .7, 77, .75, ''),
        (72, 3, 75, .76, 'v'), (75, 1.5, 72, .66, ''), (76.5, 1.5, 70, .6, ''), (78, 3, 72, .64, 'g'), (81, 1, 70, .56, ''), (82, 2, 68, .56, ''), (84, 7.2, 63, .6, 'uv'),
    ]
    flute = daegeum([(a * e, d * e, m, p, h) for a, d, m, p, h in tune], ends + 1, rng)
    add(mix, flute, 0, 0.8, 0.16)

    def shake(depth, start=.22, rate=5.0):
        return lambda t: depth * np.clip((t - start) / .25, 0, 1) * np.sin(TAU * rate * (t - start)) * np.exp(-t / 1.4)
    fall = lambda t: -190 * np.clip((t - .28) / .3, 0, 1) ** 2 * (3 - 2 * np.clip((t - .28) / .3, 0, 1))
    push = lambda t: 200 * np.clip((t - .16) / .13, 0, 1)
    S, F, P, X = shake(38), fall, push, None
    # (자리, 음, 세기, 줄을 누르는 법). 대금이 길게 머무는 곳에서 가야금이 답한다
    strings = [
        (0, 51, .8, S), (.12, 63, .5, X), (2, 58, .45, X), (3, 60, .55, X), (4, 63, .6, X), (5, 65, .55, X), (6, 68, .72, S), (8, 65, .45, X), (9, 63, .5, X), (10.5, 58, .38, X),
        (12, 48, .78, S), (14, 56, .42, X), (15, 60, .5, X), (16, 63, .5, X), (17, 65, .52, X), (18, 68, .6, F), (20, 63, .4, X), (21, 60, .46, X), (22, 63, .4, X), (23, 58, .36, X),
        (24, 44, .8, X), (24.13, 56, .5, X), (26, 60, .42, X), (27, 63, .56, X), (28, 65, .52, X), (28.5, 68, .5, X), (29, 70, .56, X), (30, 72, .7, S), (32, 68, .42, X), (33, 63, .46, X), (35, 60, .36, X),
        (36, 53, .8, S), (38, 60, .42, X), (39, 65, .56, X), (40, 68, .5, X), (41, 72, .54, X), (42, 70, .6, P), (44, 68, .4, X), (45, 65, .46, X), (46, 60, .42, X), (47, 58, .38, X),
        (48, 48, .76, X), (48.13, 60, .46, X), (50, 63, .42, X), (51, 65, .5, X), (52, 68, .48, X), (54, 44, .7, X), (55, 56, .4, X), (56, 60, .46, X), (57, 63, .54, X), (58, 65, .5, X), (59, 68, .5, X),
        (60, 46, .78, S), (62, 58, .42, X), (63, 63, .52, X), (64, 65, .5, X), (65, 70, .54, X), (66, 48, .72, X), (67, 60, .46, X), (68, 63, .5, X), (69, 68, .56, X), (70, 72, .56, X), (71, 75, .52, X),
        (72, 51, .78, S), (74, 58, .42, X), (75, 63, .5, X), (76, 65, .44, X), (77, 63, .42, X), (78, 46, .7, X), (80, 58, .42, X), (81, 65, .5, F), (82.5, 60, .4, X), (83.2, 58, .36, X),
        (84, 51, .82, S), (84.14, 58, .5, X), (84.28, 63, .55, X), (86, 65, .4, X), (87, 68, .44, X), (88, 70, .44, X), (89, 68, .4, X), (90, 63, .46, S), (92, 60, .34, X), (93, 58, .36, X), (94.4, 56, .3, X),
    ]
    for i, (a, m, v, b) in enumerate(strings):
        when = max(0, a * e + rng.normal(0, .009))
        add(mix, gayageum(m, 3.6 if m < 60 else 2.8, v * rng.uniform(.93, 1.05), rng, b, flick=i % 7 == 4), when, 0.46, -0.24 + (m - 60) * 0.012)
    # 장구는 멀리서 숨만 맞춘다
    for b in range(8):
        for a, kind, v in ((0, 'kung', .5), (4, 'deok', .13), (6, 'kung', .26), (9, 'deok', .17), (10, 'deok', .08), (11, 'deok', .1)):
            if b == 0 and a < 6: continue
            if b in (3, 7) and a in (10, 11): continue
            add(mix, janggu(kind, v * rng.uniform(.88, 1.1), rng), (b * 12 + a) * e + rng.normal(0, .006), 0.42, 0.05 if kind == 'kung' else 0.2)
    out = wet(mix, space(rng, 2.3, .024), 0.26)
    # 끝의 울림을 앞에 겹쳐, 되풀이해도 이음새가 없게 한다
    n = int(ends * SR)
    loop = out[:, :n].copy()
    loop[:, :out.shape[1] - n] += out[:, n:]
    return loop


# ── 효과음 ──────────────────────────────────────────────────

def gust(n, rng, centre, width, level):
    """날이나 화살 뒤로 말리는 바람. centre와 level은 시간에 따른 높이와 크기"""
    @njit
    def run(x, fc, q):
        lo = bp = 0.0
        y = np.zeros(len(x))
        for i in range(len(x)):
            g = 2 * np.sin(np.pi * min(fc[i], 9000) / 96000)
            for _ in range(2):
                hi = x[i] - lo - q * bp
                bp += g * hi
                lo += g * bp
            y[i] = bp
        return y
    x = rng.standard_normal(n)
    rough = 1 + 0.35 * slow(rng, n, 90)
    return (run(x, centre, width) + 0.5 * run(x, centre * 1.93, width) + 0.25 * run(x, centre * 0.52, width * 1.3)) * level * rough


def hump(t, peak, rise, drop):
    return np.where(t < peak, np.exp(-((t - peak) / rise) ** 2), np.exp(-((t - peak) / drop) ** 2))


BAR = np.array([1, 2.756, 5.404, 8.933, 13.34, 18.64])


def steel(n, base, rng, life=0.4, tilt=0.75, pairs=True):
    """양 끝이 자유로운 쇠막대의 울림. 가까운 두 음이 맥놀이를 일으킨다"""
    fr, am, de = [], [], []
    for i, r in enumerate(BAR):
        for k in ((-1, 1) if pairs else (0,)):
            fr.append(base * r * (1 + k * rng.uniform(.0012, .004))); am.append(tilt ** i * rng.uniform(.7, 1.1)); de.append(life / (1 + 0.45 * i))
    return modes(fr, am, de, n, rng)


def slash():
    rng = np.random.default_rng(31)
    t = secs(0.62)
    n = len(t)
    mix = np.zeros((2, n))
    # 바람: 칼끝이 빨라졌다 느려지는 대로 높이가 오르내린다
    speed = hump(t, .105, .045, .075)
    air = gust(n, rng, 500 + 2700 * speed, .42, speed ** 1.4)
    edge = band(rng.standard_normal(n), 5200, 14000) * hump(t, .11, .02, .04) * .5
    weight = band(gust(n, rng, 160 + 260 * speed, .5, speed), None, 700)
    for x, g, side in ((air, .55, 1), (edge, .36, 1), (weight, .4, 0)):
        x = x / np.abs(x).max()
        pan = np.clip((t - .11) / .1, -1, 1) * .55 * side
        mix += g * np.stack([x * np.cos((pan + 1) * np.pi / 4), x * np.sin((pan + 1) * np.pi / 4)])
    # 쇠: 날이 스치며 떨기 시작해 길게 남는다
    ring = steel(n, 1130, rng, .085, 1.05) + .8 * steel(n, 1777, rng, .07, 1.0) + .5 * steel(n, 2690, rng, .06, .9)
    ring /= np.abs(ring).max()
    scrape = band(rng.standard_normal(n), 3000, 11000) * steel(n, 2350, rng, .035, .95)
    scrape /= np.abs(scrape).max()
    add(mix, ring, .088, .55, .12)
    add(mix, scrape, .084, .5, .05)
    # 베는 순간의 짧고 단단한 부딪힘
    hit = modes([190, 310, 520], [1, .6, .4], [.03, .022, .014], n, rng, .0008) + band(rng.standard_normal(n), 1200, 7000) * np.exp(-t / .006)
    add(mix, hit / np.abs(hit).max(), .092, .4, .05)
    return fade(wet(np.tanh(mix * 1.25), space(rng, .45, .008, 7000), .12), .15)


def bow():
    rng = np.random.default_rng(77)
    t = secs(1.2)
    n = len(t)
    mix = np.zeros((2, n))
    fire = .42
    # 당김: 뿔과 나무가 걸렸다 미끄러지기를 되풀이하고, 팽팽해질수록 높고 잦아진다
    grain = np.zeros(n)
    at = .012
    while at < fire - .05:
        k = at / fire
        grain[int(at * SR)] = rng.uniform(.35, 1) * (.35 + .65 * k)
        at += rng.uniform(.6, 1.4) / (28 + 85 * k)
    creak = np.zeros(n)
    for lo, hi, w in ((340, 420, 1), (690, 860, .8), (1240, 1550, .55), (2100, 2600, .3)):
        ir = modes([lo, hi], [1, .7], [.013, .009], int(.07 * SR), rng, .0004)
        creak += w * fftconvolve(grain, ir)[:n]
    stretch = gust(n, rng, 300 + 900 * np.clip(t / fire, 0, 1) ** 2, .16, np.clip(t / .3, 0, 1) * (t < fire) * .5)
    creak = creak / np.abs(creak).max() * .9 + stretch / np.abs(stretch).max() * .22
    creak *= np.clip((fire - t) / .012, 0, 1)
    add(mix, creak, 0, .2, -.12)
    # 놓음: 시위가 고자를 때리고 활채가 낮게 떤다
    m = int(.5 * SR)
    s = np.arange(m) / SR
    snap = band(rng.standard_normal(m), 900, 9000) * np.exp(-s / .0045)
    slap = modes([410, 655, 1010, 1540, 2320], [1, .9, .7, .45, .3], [.022, .018, .012, .009, .006], m, rng, .0004)
    limb = sum(a * np.exp(-s / d) * np.sin(TAU * f * (s + .012 * (1 - np.exp(-s / .02)))) for f, a, d in ((74, 1, .06), (121, .7, .045), (203, .4, .03)))
    twang = gayageum(47, .5, 1, rng, lambda x: 330 * np.exp(-x / .035), True) * np.exp(-s / .075)
    for x, g, p in ((snap, .5, 0), (slap / np.abs(slap).max(), .55, -.05), (limb, .42, 0), (twang, .5, -.1)): add(mix, x, fire, g, p)
    # 화살: 깃이 떨며 앞으로 멀어진다
    u = np.maximum(t - fire - .008, 0)
    go = (t > fire + .008) * np.clip(u / .012, 0, 1) * np.exp(-u / .15)
    flutter = 1 + .5 * np.sin(TAU * (88 - 40 * np.clip(u / .5, 0, 1)) * u) * np.exp(-u / .3)
    whoosh = gust(n, rng, 1300 + 3300 * np.exp(-u / .13), .3, go * flutter)
    whoosh /= np.abs(whoosh).max()
    pan = np.clip(u / .4, 0, 1) * .75
    mix += .62 * np.stack([whoosh * np.cos((pan + 1) * np.pi / 4), whoosh * np.sin((pan + 1) * np.pi / 4)])
    return fade(wet(np.tanh(mix * 1.3), space(rng, .7, .012, 6000), .12), .25)


def formless():
    rng = np.random.default_rng(108)
    t = secs(3.3)
    n = len(t)
    mix = np.zeros((2, n))
    fire = .62
    k = np.clip(t / fire, 0, 1)
    gate = np.clip((fire - t) / .03, 0, 1)
    # 1 응축: 바람이 가운데로 빨려 들고, 단전의 낮은 울림이 차오른다
    for side in (-1, 1):
        draw = gust(n, rng, 260 + 2600 * k ** 2.2, .13, k ** 2 * gate)
        pan = side * (1 - k) * .95
        mix += .2 * np.stack([draw * np.cos((pan + 1) * np.pi / 4), draw * np.sin((pan + 1) * np.pi / 4)]) / np.abs(draw).max()
    glide = 58 * 2 ** (k ** 1.6 * 1.35)
    ph = TAU * np.cumsum(glide) / SR
    pulse = 1 + .45 * np.sin(TAU * np.cumsum(5 + 17 * k ** 2) / SR)
    hum = sum(np.sin(h * ph + .3 * slow(rng, n, 11)) / h ** 1.15 * (1 + .3 * slow(rng, n, 6 + h)) for h in range(1, 15))
    hum = np.tanh(hum * .8) * k ** 1.7 * gate * pulse
    add(mix, band(hum, 60, 2600), 0, .15)
    glass = np.zeros(n)
    for _ in range(46):
        a = fire * rng.beta(3.2, 1.15)
        g = modes([hz(rng.choice([87, 92, 94, 96, 99, 104]) + rng.normal(0, .06))], [1], [rng.uniform(.02, .06)], int(.2 * SR), rng, .004)
        i = int(a * SR); j = min(n, i + len(g)); glass[i:j] += g[:j - i] * (a / fire) ** 2
    add(mix, glass / np.abs(glass).max() * np.clip((fire + .05 - t) / .05, 0, 1), 0, .09, .1)
    # 방출 직전의 짧은 숨죽임 뒤에 터진다
    at = fire + .035
    m = n - int(at * SR)
    s = np.arange(m) / SR
    # 2 방출: 터지는 바람벽, 가르는 쇳소리, 내려꽂히는 낮은 충격
    crack = band(rng.standard_normal(m), 700, 12000) * np.exp(-s / .012)
    wall = gust(m, rng, 350 + 4200 * np.exp(-s / .09), .55, np.exp(-s / .17) * np.clip(s / .004, 0, 1))
    blade = steel(m, 760, rng, .55, .82) + .7 * steel(m, 1213, rng, .35, .84)
    drop = np.sin(TAU * np.cumsum(38 + 125 * np.exp(-s / .055)) / SR) * np.exp(-s / .36)
    drop = np.tanh(drop * 2.2) * .75
    punch = modes([92, 143, 217, 330, 505], [.6, .8, .9, .8, .5], [.12, .12, .1, .08, .05], m, rng, .001)
    body = np.zeros((2, m))
    for x, g, p in ((crack, .75, 0), (wall, 1.0, 0), (blade, .42, .1), (drop, .5, 0), (punch, .7, 0)): add(body, x / np.abs(x).max(), 0, g, p)
    # 앞으로 뻗어 나가는 검기
    fly = gust(m, rng, 900 + 2400 * np.exp(-s / .2), .22, hump(s, .1, .05, .19))
    pan = np.clip(s / .35, 0, 1) * .6 - .2
    body += .7 * np.stack([fly * np.cos((pan + 1) * np.pi / 4), fly * np.sin((pan + 1) * np.pi / 4)]) / np.abs(fly).max()
    body = np.tanh(body * 1.35)
    # 3 잔향: 땅이 우는 듯한 묵직한 여운과 흩어지는 기운
    rumble = band(rng.standard_normal(m), 32, 130, 3) * np.exp(-s / .75) * np.clip(s / .06, 0, 1) * (1 + .4 * slow(rng, m, 7))
    gong = modes([98, 146.6, 199, 241, 318, 402], [.5, .7, .8, .7, .55, .4], [1.0, .9, .75, .65, .55, .45], m, rng, .02)
    for x, g in ((rumble, .16), (gong, .3)): add(body, x / np.abs(x).max(), 0, g)
    add(mix, body, at)
    return fade(wet(mix, band(space(rng, 2.6, .03, 4200), 110), .36), .7)


def success():
    rng = np.random.default_rng(88)
    t = secs(3.2)
    n = len(t)
    mix = np.zeros((2, n))
    # 마지막 망치질
    ting = steel(n, 1480, rng, .16, .86) + .6 * steel(n, 2210, rng, .1, .86)
    knock = modes([240, 395, 610], [1, .7, .5], [.035, .025, .018], n, rng, .0006) + band(rng.standard_normal(n), 2500, 11000) * np.exp(-t / .004)
    add(mix, ting / np.abs(ting).max(), .0, .34, -.08)
    add(mix, knock / np.abs(knock).max(), .0, .34, -.08)
    # 맑은 놋쇠의 긴 울림. 가까운 두 음이 천천히 일렁인다
    def bell(midi, life, bright=1.0):
        f = hz(midi)
        fr, am, de = [], [], []
        for r, a, d in ((.5, .06, .7), (1, .8, .8), (2.0, .5, .7), (2.74, .6 * bright, .6), (4.07, .4 * bright, .45), (5.43, .34 * bright, .32), (8.1, .2 * bright, .2)):
            w = rng.uniform(.8, 1.5) / f
            fr += [f * r * (1 - w), f * r * (1 + w)]; am += [a, a * .8]; de += [life * d, life * d * .9]
        x = modes(fr, am, de, int(min(3, life * 4) * SR), rng, .0012)
        return x / np.abs(x).max()
    # 다섯 음을 딛고 오른다: 가야금이 이끌고 종이 뒤따른다
    climb = [63, 65, 68, 70, 72, 75, 77, 80]
    for i, m in enumerate(climb):
        a = .13 + .062 * i * (1 - .018 * i)
        add(mix, gayageum(m, 1.6, .55 + .05 * i, rng, None, i % 2 == 1), a, .3, -.45 + .11 * i)
        if i % 2: add(mix, bell(m + 12, .35), a + .008, .1, .4 - .09 * i)
    top = .13 + .062 * 8 * .87
    for m, g, p in ((75, .34, 0), (82, .22, -.3), (87, .22, .3), (63, .1, 0)): add(mix, bell(m, .95 if m < 80 else .7), top, g, p)
    add(mix, janggu('kung', 1, rng), top, .3)
    # 위로 흩어지는 빛가루
    for i in range(38):
        a = top + .03 + 1.35 * rng.beta(1.2, 2.4)
        m = rng.choice([87, 89, 92, 94, 96, 99, 101, 104]) + 3 * (a - top > .5)
        g = modes([hz(m), hz(m) * 2.76], [1, .3], [rng.uniform(.05, .16), .03], int(.6 * SR), rng, .002)
        add(mix, g, a, .085 * rng.uniform(.4, 1) * np.exp(-(a - top) / .8), rng.uniform(-.85, .85))
    rise = gust(n, rng, 700 + 5200 * np.clip((t - .1) / 1, 0, 1), .12, hump(t, top, .22, .35))
    add(mix, rise / np.abs(rise).max(), 0, .08)
    return fade(wet(mix, space(rng, 2.0, .018, 8500), .26), .8)


ALL = {'01_cheongun_bgm_30s': village, '02_sword_slash': slash, '03_bow_shot': bow, '04_muhyeong_sword': formless, '05_forge_success': success}
if __name__ == '__main__':
    out = Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)
    for name, make in ALL.items():
        if len(sys.argv) > 2 and not any(name.startswith(a) for a in sys.argv[2:]): continue
        save(out / f'{name}.wav', make(), -4 if name.startswith('01') else -1.6)
        print(name, flush=True)
