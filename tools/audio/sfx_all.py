"""
효과음 전체: python sfx_all.py 녹음폴더 나갈폴더 [이름…]
승인받은 다섯 소리(sfx.py)와 같은 재료, 같은 가공으로 나머지를 만든다. 나갈폴더/catalog.json에 길이와 타격 시각을 적는다.
"""
import json, sys
from pathlib import Path
import sfx
from sfx import *


def canvas(length, seed):
    rng = np.random.default_rng(seed)
    n = int(length * SR)
    return rng, n, np.zeros((2, n))


def unit(x): return x / (np.abs(x).max() + 1e-9)


def whoosh(mix, rng, peak, up, down, lo, hi, gain, width=.3, pan=.7):
    """peak에서 가장 빠르고 큰 바람. 왼쪽에서 오른쪽으로 지나간다"""
    n = mix.shape[1]
    t = np.arange(n) / SR - peak
    lev = np.where(t < 0, np.clip(1 + t / up, 0, 1) ** 2, np.exp(-np.maximum(t, 0) / down))
    x = unit(gust(n, rng, lo + (hi - lo) * lev ** .7, width, lev))
    side = np.clip(t / (up + down), -1, 1) * pan
    mix += gain * np.stack([x * np.cos((side + 1) * np.pi / 4), x * np.sin((side + 1) * np.pi / 4)])


def punch(mix, at, size=1.0, p=0.0, long=1.0):
    """몸에 와닿는 타격: 딱, 퍽, 쿵"""
    add(mix, rec('perc_snap', p, .012, lo=1000), at, .7 * size)
    add(mix, drive(rec('drum_snare_hard', 3 + p, .028 * long, lo=500, hi=5200), 2.6), at + .001, .62 * size)
    add(mix, drive(rec('drum_tom_mid_hard', 3 + p, .035 * long), 2.7), at + .001, .45 * size)
    add(mix, drive(rec('drum_heavy_kick', 4 + p, .03 * long), 2.6), at + .002, .34 * size)


def metal(mix, rng, at, size=1.0, base=1460, life=.05):
    """칼과 쇠의 울림"""
    x = sum(g * steel(int(life * 7 * SR), base * k, rng, life * d, 1.0) for k, d, g in ((1, 1, 1), (1.49, .8, .9), (2.22, .6, .7)))
    add(mix, unit(x), at, .6 * size, -.1)
    add(mix, rec('drum_cymbal_hard', 4, life, lo=2200), at, .42 * size, .2)


def suck(mix, at, length, gain, p=0):
    """터지기 전에 거꾸로 빨려 드는 심벌"""
    for name, k, side in (('drum_splash_hard', -2, -.6), ('drum_cymbal_open', 0, .6)):
        r = rec(name, k + p, max(.03, length * .35), lo=900, back=True)[-int(length * SR):]
        add(mix, r * np.linspace(0, 1, len(r)) ** .7, at - len(r) / SR, gain, side)


def blade(mix, rng, at, note, life, gain, drop=30, fast=.035, lo=260):
    """기운의 칼날: 높은 데서 내리꽂히는 넓은 소리"""
    m = int(min(life * 6, 1.6) * SR); s = np.arange(m) / SR
    x = saws(m, note, rng, 7, .2, 700 + 11000 * np.exp(-s / (life * .75)), drop * np.exp(-s / fast) + 7 * np.exp(-s / .16)) * np.exp(-s / life) * np.clip(s / .001, 0, 1)
    add(mix, unit(band(drive(unit(x), 2.5), lo)), at, gain)


def run(mix, rng, notes, at, gap, gain, life=.16, last=.5, wide=.4):
    for i, k in enumerate(notes):
        end = i == len(notes) - 1
        add(mix, crystal(k, last if end else life, rng), at + i * gap, gain * (1.25 if end else 1), 0 if end else (-1) ** i * wide)


def voices(mix, rng, at, notes, length, rise, hold, fall, gain):
    m = int(length * SR); s = np.arange(m) / SR
    env = np.clip(s / rise, 0, 1) * np.exp(-np.maximum(s - hold, 0) / fall)
    for i, k in enumerate(notes): add(mix, choir(k, m, rng) * env, at, gain, (0, -.55, .55)[i % 3])


def gong(rng, base, length, life):
    """징. 치고 나면 높은 울림이 뒤늦게 피어난다"""
    n = int(length * SR); t = np.arange(n) / SR; y = np.zeros(n)
    for i, r in enumerate((1, 1.52, 2.03, 2.74, 3.41, 4.16, 5.43, 6.78, 8.2, 9.9, 12.1)):
        bloom = np.clip(t / (.004 + .035 * i), 0, 1)
        for d in (-1, 1): y += .8 ** i * bloom * np.exp(-t / (life / (1 + .22 * i))) * np.sin(TAU * base * r * (1 + d * .0021) * t * 1 + rng.uniform(0, TAU))
    return unit(y)


def growl(rng, note, length, up, fall, rough=31, bend=-7, open=1.0):
    """큰 짐승의 울음: 거칠게 떨리는 목청과 입 모양"""
    n = int(length * SR); t = np.arange(n) / SR
    env = np.clip(t / up, 0, 1) ** 1.5 * np.exp(-np.maximum(t - up, 0) / fall)
    glide = bend * (t / length) + 1.2 * slow(rng, n, 9)
    v = saws(n, note, rng, 5, .5, None, glide).mean(0) * (1 + .75 * np.sin(TAU * rough * t + 2 * slow(rng, n, 12)))
    v = v + .5 * np.sin(TAU * np.cumsum(hz(note - 12 + glide)) / SR)
    x = unit(v) + .5 * unit(gust(n, rng, 900 + 900 * env, .5, np.ones(n)))
    y = sum(g * unit(band(band(x, f * .75), None, f * 1.3)) for f, g in ((330, 1), (720 * open, .9), (1500 * open, .6), (2700, .35)))
    return unit(drive(unit(y * env), 3) * env ** .3)


def done(mix, seed, push=1.9, low=100, tail=.12, room=.32, amount=.08, hits=None, ducks=()):
    """모든 소리의 마지막 손질. hits는 눌리지 않고 튀어나오는 타격"""
    bed = glue(mix, .8, 1.03, 1.03, .5 if hits is None else .3)
    if hits is not None: bed = duck(bed, ducks) + hits
    ir = band(space(np.random.default_rng(seed + 900), room, .006 if room < .6 else .018, 9000), 420)
    return finish(wet(bed, ir, amount), push, low, tail)


# ── 검객 ─────────────────────────────────────────────────────

def swing_v1(v):
    """맞히지 못한 휘두름. 바람과 가는 쇳소리뿐이다"""
    rng, n, m = canvas(.34, 110 + v)
    whoosh(m, rng, .085, .085, .035, 700, 6400 + 700 * v, .8, .3)
    whoosh(m, rng, .09, .06, .025, 2600, 9000, .35, .22)
    add(m, rec('elec_cymbal', v * 1.5, .05, lo=4500), .08, .1, .4)
    return done(m, 110, 1.5, 200)


def swing(v):
    """휘두르기 시작할 때마다 나는 소리: 묵직한 칼이 공기를 가르는 휘두름과, 날끝을 따라오는 가는 검풍. 0.13초에 가장 빠르다"""
    rng, n, m = canvas(.44, 1100 + v)
    p = (0, -2, 1.5, .8)[v]; k = 2 ** (p / 12); at = .13
    # 휘두름: 낮고 굵은 바람이 몸을 싣는다
    whoosh(m, rng, at - .012, .115, .05, 190 * k, 1500 * k, .95, .5, .5)
    whoosh(m, rng, at, .095, .038, 620 * k, 5200 * k, .8, .3)
    # 검풍: 날끝이 지나간 뒤에 가늘게 갈라지며 따라온다
    whoosh(m, rng, at + .014, .05, .055, 2600 * k, 9000, .42, .15, .95)
    whoosh(m, rng, at + .045, .03, .045, 1700 * k, 7000, .2, .12, -.8)
    add(m, unit(steel(int(.25 * SR), 2480 * k, rng, .035, .9)) * np.clip(np.arange(int(.25 * SR)) / (.012 * SR), 0, 1), at - .01, .09, .5)
    return done(m, 1100, 1.6, 90, .14)


def cut(v):
    """칼이 닿는 순간: 살을 파고드는 묵직한 충격과 단단한 쇳소리. 바람은 swing이 따로 낸다"""
    rng, n, m = canvas(.5, 1120 + v)
    hits = np.zeros((2, n)); p = (0, -1.8, 1.4, -.8)[v]; k = 2 ** (p / 12); at = .004
    # 충격: 딱, 퍽, 쿵이 2밀리초 안에 모인다
    punch(hits, at, 1.0, p - 1, 1.35)
    add(hits, drive(rec('drum_bass_hard', 9 + p, .04), 3.2), at + .001, .24)
    add(hits, drive(rec('bd_ada', 3 + p, .035), 3), at + .002, .26)
    # 베임: 짧고 거칠게 찢어지는 소리
    s = np.arange(int(.12 * SR)) / SR
    add(hits, unit(gust(len(s), rng, 1500 + 5200 * np.exp(-s / .018), .55, np.exp(-s / .024))), at + .002, .85, .15)
    # 검격음: 세 겹의 쇳소리가 짧게 울고, 높은 날울림만 조금 더 남는다
    metal(hits, rng, at + .001, 1.45, (1240, 1105, 1390, 1310)[v], .07)
    add(m, unit(steel(int(.45 * SR), 2950 * k, rng, .12, .8)), at + .003, .42, .35)
    add(m, unit(steel(int(.45 * SR), 1870 * k, rng, .1, .85)), at + .003, .36, -.4)
    for _ in range(9): add(m, rec('perc_snap', float(rng.choice([9, 12, 14])), .004, lo=3500), at + .012 + .09 * rng.beta(1, 2.4), .13 * rng.uniform(.4, 1), rng.uniform(-.85, .85))
    return done(m, 1120, 2.0, 95, .14, .38, .1, hits, [(at, .4, .03)])


# 칠지도: 청동 종처럼 우는 낮은 쇳소리와 청금색 기운. 배경음악과 같은 다섯 음(Ab Bb C Eb F)에 맞춘다
CHIL = [80, 84, 87, 75]


def chil_swing(v):
    """칠지도를 휘두름: 일곱 갈래 날이 기운을 끌고 지나간다"""
    rng, n, m = canvas(.62, 1140 + v)
    p = (0, -2, 2)[v]; k = 2 ** (p / 12); at = .13; t = np.arange(n) / SR
    whoosh(m, rng, at - .01, .115, .055, 200 * k, 1700 * k, .85, .45, .5)
    whoosh(m, rng, at, .095, .04, 700 * k, 5600 * k, .62, .28)
    # 갈래마다 조금씩 늦게 갈라지는 바람
    for i in range(4): whoosh(m, rng, at + .012 + .016 * i, .035, .032, 2100 + 900 * i, 8600, .2, .13, (-1) ** i * .9)
    # 기운: 넓게 흔들리는 화음이 날을 따라 부풀었다가 스러진다
    lev = np.where(t < at, (t / at) ** 2, np.exp(-np.maximum(t - at, 0) / .1))
    hum = sum(saws(n, note, rng, 5, .14, 900 + 5200 * lev, 5 * lev - 2) for note in (56, 63, 68)) * lev * (1 + .35 * np.sin(TAU * 27 * t))
    m += .34 * hum / np.abs(hum).max()
    add(m, crystal(CHIL[v] + 12, .1, rng), at + .012, .12, .5)
    add(m, crystal(CHIL[v] + 7 + 12, .08, rng), at + .05, .08, -.5)
    return done(m, 1140, 1.6, 95, .22, .7, .12)


def chil_hit(v):
    """칠지도가 닿는 순간: 묵직한 충격 위로 청동의 울림과 청금색 기운이 터진다"""
    rng, n, m = canvas(1.05, 1160 + v)
    hits = np.zeros((2, n)); p = (0, -1.6, 1.3, -.7)[v]; at = .004; note = CHIL[v]
    punch(hits, at, .95, p - 2, 1.4)
    add(hits, drive(rec('drum_bass_hard', 8 + p, .05), 3.2), at + .001, .26)
    metal(hits, rng, at + .001, 1.15, 1046 * 2 ** (p / 12), .07)
    # 기운이 갈라져 터진다
    blade(hits, rng, at + .002, 68 + p, .06, .36, 20, .018, 420)
    push_air(m, rng, at + .002, int(.4 * SR), 900, 8200, .06, .34)
    # 청동의 울림: 치고 난 뒤 천천히 맥놀이하며 가라앉는다
    f = hz(note)
    add(m, unit(steel(n, f, rng, .3, .62)), at + .002, .36, -.25)
    add(m, unit(steel(n, f * 1.4983, rng, .22, .6)), at + .004, .22, .35)
    add(m, unit(gong(rng, hz(note - 24), 1.0, .2)), at + .002, .16)
    for i, step in enumerate((12, 19, 24)): add(m, crystal(note + step, (.16, .12, .1)[i], rng), at + .02 + .034 * i, (.16, .12, .09)[i], (-.5, .6, -.2)[i])
    glitter(m, rng, at + .03, .4, 12, [92, 96, 99, 104], .06, (.02, .06))
    return done(m, 1160, 2.0, 90, .4, .9, .13, hits, [(at, .5, .035)])


def heavy(v):
    """강한 베기: 더 길게 끌어 올려 더 깊게 박힌다"""
    rng, n, m = canvas(.8, 120 + v)
    p = (0, -1.5, 1.2)[v]; at = .1
    whoosh(m, rng, at, .1, .06, 400, 5600, .8, .35)
    whoosh(m, rng, at, .07, .04, 2200, 9000, .4, .22)
    suck(m, at - .004, .08, .24, p)
    punch(m, at, 1.0, p - 2, 1.7)
    metal(m, rng, at, .95, 1230 * 2 ** (p / 12), .085)
    add(m, drive(blast(rng, .06), 2.4), at, .32)
    blade(m, rng, at, 62 + p, .07, .34, 24, .02)
    push_air(m, rng, at, int(.4 * SR), 700, 6800, .07, .4)
    return done(m, 120, 2.1, 80, .2, .5, .1)


def crescent(v):
    """반월참의 검풍: 넓게 휩쓸고 지나가는 기운"""
    rng, n, m = canvas(1.1, 130 + v)
    at = .14
    whoosh(m, rng, at + .05, .19, .15, 320, 5200, .95, .4, .95)
    whoosh(m, rng, at + .1, .14, .11, 1500, 9000, .5, .25, .95)
    punch(m, at, .75, -3 + v, 1.6)
    metal(m, rng, at, .7, 1100 + 90 * v, .1)
    blade(m, rng, at, 56 + 2 * v, .16, .62, 19, .07)
    blade(m, rng, at + .07, 68 + 2 * v, .12, .26, 12, .08)
    add(m, rec('drum_splash_hard', -3, .16, lo=1500), at + .02, .28, .5)
    glitter(m, rng, at + .08, .45, 12, [87, 92, 94, 99], .06, (.02, .06))
    return done(m, 130, 2.1, 75, .3, .8, .13)


def charge(v):
    """무형검 응축: 게임의 0.45초에 맞춰 차오르고 끝에서 끊긴다"""
    rng, n, m = canvas(.5, 140)
    t = np.arange(n) / SR; k = (t / .45).clip(0, 1); on = (t < .45) * np.clip((.45 - t) / .012, 0, 1)
    add(m, unit(gust(n, rng, 350 + 6500 * k ** 2, .2, k ** 1.6 * on)), 0, .5)
    x = saws(n, 56, rng, 7, .22, 500 + 8500 * k ** 2, 12 * k ** 1.5) * k ** 1.5 * on * (1 + .35 * np.sin(TAU * np.cumsum(9 + 26 * k) / SR))
    add(m, unit(band(x, 220)), 0, .6)
    suck(m, .44, .3, .3)
    for i in range(16):
        q = rng.beta(2, 1.2); add(m, crystal(rng.choice([80, 84, 87, 92, 96]), .03, rng)[::-1], q * .36, .12 * q, rng.uniform(-.9, .9) * (1 - q))
    return done(m, 140, 1.7, 140, .02, .4, .06)


def orb_hit(v):
    """무형검 적중: 꽂힌 기운이 안에서 터진다"""
    rng, n, m = canvas(1.2, 150 + v)
    p = (0, 1.5)[v]; at = .012; at2 = at + .055
    punch(m, at, 1.0, 1 + p, 1.1)
    metal(m, rng, at, .55, 1750 * 2 ** (p / 12), .05)
    add(m, rec('sn_dub', 2 + p, .06, lo=300), at2, .6)
    add(m, drive(rec('drum_bass_hard', 7 + p, .1), 3.6), at2, .3)
    add(m, drive(blast(rng, .15), 2.6), at2, .26)
    blade(m, rng, at2, 63 + p, .12, .85, 26, .03)
    push_air(m, rng, at2, int(.8 * SR), 620, 8500, .12, .7)
    add(m, rec('drum_splash_hard', -1, .16, lo=1700), at2, .3, .4)
    glitter(m, rng, at2 + .03, .6, 24, [87, 92, 94, 99, 104], .1, (.02, .06))
    return done(m, 150, 2.1, 75, .3, 1.0, .13)


# ── 궁수 ─────────────────────────────────────────────────────

def twang(rng, note, life, n=None):
    """시위가 고자를 때리고 떠는 소리"""
    n = n or int(life * 7 * SR); t = np.arange(n) / SR
    f = hz(note + 5 * np.exp(-t / .012)); ph = TAU * np.cumsum(f) / SR
    return unit(sum(np.sin(h * ph + h) / h ** .75 * np.exp(-t * (1 + .5 * h) / life) for h in range(1, 13)) * np.clip(t / .0006, 0, 1))


def draw(v):
    """활시위를 당김: 뿔과 나무가 버티는 긴장"""
    rng, n, m = canvas(.46, 200 + v)
    t = np.arange(n) / SR; k = (t / .4).clip(0, 1)
    for i in range(34):
        q = (i + rng.uniform(0, .8)) / 34; add(m, rec('elec_wood', 9 + 9 * q + rng.uniform(-1, 1) + v, .006, lo=700), q * .38, .5 * (.25 + .75 * q) * rng.uniform(.5, 1), rng.uniform(-.25, .25))
    x = saws(n, 57 + v, rng, 3, .1, 900 + 2600 * k, 9 * k) * k ** 1.3 * (t < .42) * (1 + .5 * slow(rng, n, 60))
    add(m, unit(band(x, 400)), 0, .2)
    whoosh(m, rng, .38, .34, .015, 700, 3200, .16, .3, .1)
    return done(m, 200, 1.4, 180, .04, .3, .05)


def shoot(v):
    """발사: 시위의 짧고 경쾌한 튕김 뒤로 화살이 곧장 멀어진다"""
    rng, n, m = canvas(.42, 210 + v)
    p = (0, 1.2, -1.0, .5)[v]
    add(m, rec('perc_snap2', 3 + p, .012, lo=900), .002, .75)
    add(m, rec('perc_snap', 2 + p, .008, lo=2000), .002, .45)
    add(m, twang(rng, 57 + p, .05), .002, .62, -.15)
    add(m, twang(rng, 69 + p, .03), .003, .3, .15)
    add(m, drive(rec('drum_tom_mid_hard', 6 + p, .022), 2.5), .003, .34)
    add(m, drive(rec('elec_wood', 8 + p, .02, lo=400), 2.3), .003, .36)
    whoosh(m, rng, .028, .022, .06, 1500, 7800, .62, .2, .8)
    whoosh(m, rng, .036, .02, .035, 3500, 9000, .3, .15, .8)
    return done(m, 210, 1.8, 120)


def power_shot(v):
    """이격필살: 두 발의 센 화살. 천둥 같은 시위"""
    rng, n, m = canvas(.95, 230 + v)
    p = (0, 1.5)[v]; at = .07
    suck(m, at - .004, .065, .3)
    for d, g in ((0, 1), (.075, .8)):
        punch(m, at + d, .85 * g, 1 + p, 1.2)
        add(m, twang(rng, 50 + p + 40 * d, .1), at + d, .6 * g, -.2)
        whoosh(m, rng, at + d + .035, .03, .12, 1100, 8800, .7 * g, .16, .95)
        blade(m, rng, at + d, 69 + p + 40 * d, .08, .42 * g, 17, .045)
    add(m, drive(blast(rng, .07), 2.4), at, .3)
    add(m, rec('drum_cymbal_hard', -1, .14, lo=2000), at + .075, .26, .3)
    return done(m, 230, 2.1, 80, .25, .7, .11)


def full_moon(v):
    """만월경: 둥근 달처럼 사방으로 번지는 기운"""
    rng, n, m = canvas(1.6, 240)
    at = .15
    suck(m, at - .006, .14, .36)
    punch(m, at, .8, -2, 1.7)
    add(m, drive(blast(rng, .16), 2.5), at, .4)
    push_air(m, rng, at, int(1.2 * SR), 480, 7600, .2, .75)
    stab(m, rng, at, [56, 63, 68, 75, 80], .2, .62, 9000)
    ring = unit(gong(rng, hz(68), 1.3, .5)); add(m, band(ring, 500), at, .3)
    whoosh(m, rng, at + .16, .15, .16, 700, 6500, .45, .25, .95)
    glitter(m, rng, at + .05, .9, 34, [84, 87, 92, 94, 96, 99], .11, (.03, .09))
    return done(m, 240, 2.1, 60, .45, 1.4, .16)


# ── 함께 쓰는 무공과 몸 ────────────────────────────────────────

def guard(v):
    """수벽: 물결 같은 막이 차올라 단단히 닫힌다"""
    rng, n, m = canvas(1.0, 300)
    at = .16
    whoosh(m, rng, at, .16, .2, 380, 2600, .7, .3, .9)
    for i in range(26):
        q = rng.beta(1.6, 1.8); f = rng.uniform(500, 1500); k = int(.05 * SR); s = np.arange(k) / SR
        add(m, np.sin(TAU * np.cumsum(f * (1 + 9 * s)) / SR) * np.exp(-s / .014) * np.clip(s / .002, 0, 1), q * .45, .16, rng.uniform(-.9, .9))
    stab(m, rng, at, [63, 68, 75, 80], .16, .5, 6000)
    add(m, crystal(80, .3, rng), at, .3); add(m, crystal(87, .25, rng), at + .02, .2, .3)
    punch(m, at, .4, -4, 1.4)
    return done(m, 300, 1.7, 90, .25, .9, .14)


def dash(v):
    """비천보: 옷자락과 바람만 남는다"""
    rng, n, m = canvas(.5, 310)
    whoosh(m, rng, .07, .07, .08, 500, 6800, .9, .3, .95)
    whoosh(m, rng, .1, .05, .05, 2500, 9000, .4, .2, .95)
    for i in range(5): add(m, rec('drum_snare_hard', 8 + i, .008, lo=1500), .03 + i * .024, .12 * (1 - i * .12), -.5 + .25 * i)
    blade(m, rng, .06, 75, .05, .18, -10, .05, 600)
    return done(m, 310, 1.6, 180, .15, .4, .08)


def heal(v):
    """도심경: 따뜻하게 번지는 숨과 맑은 울림"""
    rng, n, m = canvas(1.6, 320)
    voices(m, rng, 0, [68, 75, 80], 1.5, .16, .4, .3, .22)
    run(m, rng, [75, 80, 84, 87], .05, .085, .3, .28, .5)
    for i, k in enumerate([63, 68, 72, 75]): add(m, gayageum(k, 1.2, .5, rng, None, True), .04 + i * .085, .26, -.3 + .2 * i)
    whoosh(m, rng, .3, .3, .28, 400, 2600, .22, .3, .5)
    glitter(m, rng, .3, .9, 18, [92, 94, 96, 99], .07, (.04, .1))
    return done(m, 320, 1.4, 120, .5, 1.3, .16)


def hurt(v):
    """내가 맞음: 둔하고 가까운 충격"""
    rng, n, m = canvas(.42, 330 + v)
    p = (-4, -2.5)[v]
    punch(m, .003, 1.0, p, 1.5)
    add(m, drive(rec('bd_ada', 0, .05), 3), .003, .4)
    add(m, rec('sn_dub', -4 + v, .03, lo=300, hi=3500), .003, .45)
    whoosh(m, rng, .012, .01, .05, 300, 2600, .35, .5, .2)
    return done(m, 330, 1.9, 80)


def level_up_v1(v):
    """전의 레벨업: 밝게 뛰어올라 환하게 펼쳐진다"""
    rng, n, m = canvas(2.6, 340)
    hits = np.zeros((2, n)); at = .36
    punch(hits, .004, .4, 4)
    for i, k in enumerate([68, 72, 75, 80]): stab(hits, rng, .004 + i * .085, [k - 12, k, k + 7 if k != 72 else 80], .05, .34 + .07 * i, 9000)
    run(m, rng, [80, 84, 87, 92], .004, .085, .34, .14, .14)
    for i, k in enumerate([68, 70, 72, 75, 77, 80, 82, 84, 87, 92]): add(m, gayageum(k, 1.1, .75, rng, None, True), .02 + i * .034, .26, -.7 + .15 * i)
    suck(m, at - .008, .22, .3)
    strike(hits, rng, at, .85)
    stab(hits, rng, at, [56, 68, 75, 80, 84, 87], .36, 1.1, 12000)
    run(m, rng, [87, 92, 96, 99, 104], at + .05, .062, .32, .15, .6)
    add(m, rec('elec_chime', -1.2, .45, lo=3000), at + .3, .26)
    voices(m, rng, at, [75, 80, 87], 2.0, .15, .45, .36, .18)
    glitter(m, rng, at + .1, 1.5, 48, [92, 94, 96, 99, 101, 104, 108], .13)
    return done(m, 340, 2.3, 60, .6, 1.7, .13, hits, [(at, .8, .08)])


def level_up_v2(v):
    """전의 레벨업(dev.12): 발밑에서 기운이 모여 솟구치고(0.32초), 묵직한 저음과 맑은 고음이 한순간에 열린 뒤 넓게 울리며 가라앉는다"""
    rng, n, m = canvas(1.95, 1340)
    hits = np.zeros((2, n)); at = .32; t = np.arange(n) / SR; k = (t / at).clip(0, 1)
    on = np.clip((at + .004 - t) / .012, 0, 1)
    # 모임: 화면의 빛 고리(0, 0.16, 0.32초)에 맞추어 세 번 밀려 올라온다
    rise = saws(n, 44, rng, 7, .18, 300 + 8200 * k ** 2.4, 24 * k ** 1.5) * k ** 1.6 * on * (.75 + .25 * np.cos(TAU * t / .16))
    m += .42 * rise / np.abs(rise).max()
    whoosh(m, rng, at - .004, .31, .02, 260, 7600, .42, .24, .4)
    suck(m, at - .006, .24, .34)
    for i, note in enumerate([56, 63, 68, 72, 75, 80, 84, 87]): add(m, crystal(note + 12, .07 + .012 * i, rng), .02 + .29 * (i / 8) ** .8, .1 + .02 * i, (-1) ** i * (.7 - .07 * i))
    # 터짐: 땅을 울리는 저음, 넓은 화음, 선명한 고음
    strike(hits, rng, at, .95)
    low = np.arange(int(.9 * SR)) / SR
    add(hits, drive(unit(np.sin(TAU * np.cumsum(51.9 + 70 * np.exp(-low / .03)) / SR) * np.exp(-low / .22)), 2.2), at, .5)
    add(hits, drive(rec('drum_bass_hard', 5, .16), 3), at, .42)
    stab(hits, rng, at, [44, 56, 63, 68, 75, 80, 84], .3, 1.05, 11500)
    for note, g, life, side in ((92, .42, .5, 0), (99, .24, .4, .35), (104, .15, .34, -.35)): add(m, crystal(note, life, rng), at + .006, g, side)
    add(m, rec('elec_chime', -1.2, .42, lo=3000), at + .01, .26)
    # 여운: 합창과 빛가루가 잔향 속으로 사라진다
    voices(m, rng, at, [68, 75, 80, 87], 1.6, .1, .32, .3, .2)
    glitter(m, rng, at + .08, 1.1, 42, [92, 94, 96, 99, 101, 104, 108], .12)
    return done(m, 1340, 2.3, 42, .55, 1.6, .15, hits, [(at, .75, .07)])


def level_up(v, weight=1.0, shine=1.0, edge=1.0, length=1.95):
    """
    레벨업: 실제 관현악 녹음을 주재료로 한다. 땅 밑에서 기운이 모이고(첼로, 트롬본, 팀파니 연타, 뒤집은 심벌) 하프와 현이 치솟은 뒤
    0.32초에 큰북과 팀파니, 금관이 한 번에 내려치고, 합창과 종이 울리며 가라앉는다.
    weight는 저음과 타격, shine은 합창과 종, edge는 금관의 세기
    """
    from orchestra import hit, tone
    rng, n, m = canvas(length, 2340)
    hits = np.zeros((2, n)); at = .32; t = np.arange(n) / SR; k = (t / at).clip(0, 1)
    swell = k ** 1.7 * np.clip((at + .006 - t) / .014, 0, 1)
    # 모임: 낮은 현과 금관이 밀려 올라오고 땅이 떨린다
    low = np.zeros((2, n))
    for stem, note, g, p in (('Cello', 44, .5, -.2), ('Cello', 51, .34, .25), ('trombone', 44, .34, .1), ('French Horns', 51, .34, -.3)):
        x = tone(stem, note, at + .02, .05, .02, start=.12); add(low, x * np.array([[1 - p], [1 + p]]), 0, g)
    m += low * swell * 1.15
    add(m, drive(np.sin(TAU * np.cumsum(38 + 30 * k ** 2) / SR) * swell, 2.4), 0, .34 * weight)
    for i, (when, g) in enumerate(((0, .2), (.085, .24), (.16, .32), (.225, .4), (.278, .5))): add(m, hit('Timpani 2', .09, -6, None, 1500), when, g * .62 * weight)
    back = hit('ReverseCymbal', length=2.06); back = back[:, int(np.abs(back).max(0).argmax()) - int(.31 * SR):][:, :int(.315 * SR)]
    add(m, back * np.linspace(0, 1, back.shape[1]) ** .8, at - back.shape[1] / SR, .3)
    whoosh(m, rng, at - .004, .24, .02, 220, 5200, .3, .3, .4)
    # 치솟음: 하프의 미끄러짐과 현의 빠른 오름
    for i, note in enumerate([56, 63, 68, 70, 72, 75, 80, 84]): add(m, tone('Harp', note, .5, .002, .2), .05 + .27 * (i / 8) ** .85, .2 + .025 * i)
    for i, note in enumerate([68, 70, 72, 75, 77]): add(m, tone('Strings', note, .09, .012, .035, start=.1, hi=7500), .1 + i * .044, .1 + .035 * i)
    m *= 10 ** (-4.5 / 20)  # 모임은 터짐보다 뚜렷이 작아야 내려치는 순간이 크게 느껴진다
    # 터짐: 큰북, 팀파니, 낮은 금관이 한 덩어리로 내려치고 심벌이 열린다
    add(hits, hit('Orch Bass Drum', .42, 2), at, .78 * weight)
    add(hits, hit('Timpani 2', .55, -6), at, .66 * weight)
    add(hits, hit('Taiko Drum', .2, 0, 60), at, .5 * weight)
    add(hits, hit('Orchcrash', .62, 0, 500), at, .5)
    s = np.arange(int(1.0 * SR)) / SR
    add(hits, drive(np.sin(TAU * np.cumsum(51.9 + 62 * np.exp(-s / .028)) / SR) * np.exp(-s / .26), 2.4), at, .36 * weight)
    for stem, note, g, p in (('trombone', 44, .3, .15), ('trombone', 51, .26, -.25), ('Brass Section', 56, .34, .1), ('Brass Section', 63, .32, -.15), ('Brass Section', 68, .34, .2), ('Brass Section', 72, .28, -.3), ('French Horns', 63, .26, .35), ('French Horns', 68, .24, -.4)):
        x = tone(stem, note, .42 if stem == 'trombone' else .78, .006, .36 if stem == 'trombone' else .62, start=.05); add(hits, x * np.array([[1 - p], [1 + p]]), at, g * .92 * edge)
    for note, g in ((75, .22), (80, .24)): add(hits, tone('Brass Section', note, .5, .008, .42, start=.05), at, g * .7 * edge)
    # 울림: 합창이 펼쳐지고 종과 하프가 위에서 반짝인다
    for note, g, p in ((56, .2, 0), (63, .24, -.4), (68, .3, .3), (72, .26, -.2), (75, .26, .45), (80, .24, -.1)):
        x = tone('Ahh Choir', note, 1.5, .07, 1.05, start=.12, hi=9000); add(m, x * np.array([[1 - p], [1 + p]]), at + .005, g * shine)
    for note, g in ((80, .15), (84, .1), (87, .1)): add(m, tone('Strings', note, 1.35, .05, 1.0, start=.2), at, g * shine)
    for note, when, g in ((84, 0, .0), (80, .0, .3), (87, .07, .2)): add(m, tone('Tubular Bells', note, 1.5, .001, .9), at + when, g * shine)
    for i, note in enumerate([80, 84, 87, 92, 96, 99, 104]): add(m, tone('Glocken', note, .7, .001, .4), at + .03 + i * .047, .17 * shine, (-1) ** i * .6)
    add(m, hit('Bell Tree', .5, 0, 3000, length=1.6), at + .05, .1 * shine)
    glitter(m, rng, at + .1, 1.0, 30, [92, 96, 99, 104, 108], .07 * shine)
    return done(m, 2340, 2.1, 38, .6, 1.9, .2, hits, [(at, .72, .07)])


def art_up(v):
    """무공의 단계가 오름: 칼이 맑게 울리고 세 음이 짧게 뛰어오른다. 사냥 중에 자주 듣는 소리들보다 살짝 앞에 선다"""
    rng, n, m = canvas(1.5, 360)
    hits = np.zeros((2, n)); at = .1
    whoosh(m, rng, at, .1, .06, 900, 7000, .35, .3)
    punch(hits, at, .34, 5)
    metal(m, rng, at, .42, 1661, .11)
    stab(hits, rng, at, [56, 68, 75], .07, .5, 8000)
    run(m, rng, [80, 87, 92], at + .02, .075, .42, .15, .42)
    for i, k in enumerate([68, 75, 80, 87]): add(m, gayageum(k, 1.0, .7, rng, None, True), at + .01 + i * .036, .3, -.45 + .3 * i)
    glitter(m, rng, at + .16, .7, 16, [92, 96, 99, 104], .09)
    return done(m, 360, 1.9, 90, .4, 1.0, .12, hits, [(at, .4, .05)])


def art_evolve(v):
    """첫 진화(5단계): 기운이 모여들다 한순간 터지고, 징과 가야금 위로 화음이 열린다"""
    rng, n, m = canvas(2.8, 370)
    hits = np.zeros((2, n)); at = .42
    whoosh(m, rng, at - .02, .4, .1, 300, 7600, .7, .3, .4)
    suck(m, at - .008, .36, .34)
    for i, k in enumerate([56, 63, 68, 70, 75, 80]): add(m, gayageum(k, .8, .5 + .06 * i, rng, None, True), .05 + i * .055, .26, -.6 + .24 * i)
    strike(hits, rng, at, 1.05)
    metal(m, rng, at, .7, 1330, .16)
    add(m, gong(rng, 104, 2.2, .8), at, .3)
    stab(hits, rng, at, [44, 56, 63, 68, 75, 80], .22, 1.0, 11000)
    stab(hits, rng, at + .3, [56, 68, 72, 75, 80, 87], .34, .85, 12000)
    run(m, rng, [80, 84, 87, 92, 99], at + .3, .07, .32, .16, .55)
    voices(m, rng, at + .04, [68, 75, 80], 2.1, .12, .55, .36, .2)
    glitter(m, rng, at + .34, 1.4, 38, [92, 94, 96, 99, 104, 106], .12)
    return done(m, 370, 2.2, 60, .6, 1.6, .13, hits, [(at, .8, .08), (at + .3, .5, .06)])


def art_legend(v):
    """전설의 경지(9, 10단계): 큰북 두 번, 숨을 멈춘 뒤의 큰 한 방, 하늘에서 내려오는 합창"""
    rng, n, m = canvas(3.6, 380)
    hits = np.zeros((2, n)); at = .74
    for w, g in ((0.004, .5), (.3, .68)):
        strike(hits, rng, w, g)
        add(hits, drive(rec('drum_tom_lo_hard', -3, .14), 2.6), w, .55 * g)
    whoosh(m, rng, at - .02, .42, .1, 260, 8200, .7, .3, .5)
    suck(m, at - .01, .4, .36)
    strike(hits, rng, at, 1.25)
    metal(m, rng, at, .85, 1100, .24)
    add(m, gong(rng, 78, 2.8, 1.15), at, .42)
    stab(hits, rng, at, [44, 51, 56, 63, 68, 75, 80], .26, 1.05, 11000)
    stab(hits, rng, at + .24, [58, 65, 70, 77, 82], .08, .75, 11000)
    stab(hits, rng, at + .42, [56, 68, 75, 80, 84, 87, 92], .5, 1.05, 12500)
    for i, k in enumerate([68, 70, 75, 77, 80, 82, 87, 89, 92]): add(m, gayageum(k, 1.2, .75, rng, None, True), at + .1 + i * .036, .24, -.7 + .17 * i)
    run(m, rng, [80, 87, 92, 96, 99, 104], at + .42, .07, .34, .17, .8, .6)
    add(m, rec('elec_chime', -1.2, .5, lo=3000), at + .8, .26)
    voices(m, rng, at + .02, [68, 75, 80, 84, 87], 2.8, .2, .95, .5, .24)
    glitter(m, rng, at + .5, 2.0, 60, [92, 94, 96, 99, 101, 104, 106, 108], .13)
    return done(m, 380, 2.3, 50, .8, 2.0, .14, hits, [(at, .85, .09), (at + .42, .5, .06)])


def potion(v):
    """물약: 마개를 따고 꿀꺽, 기운이 돈다"""
    rng, n, m = canvas(.75, 350)
    add(m, rec('perc_snap2', -4, .012, lo=300), .003, .5)
    for at, f in ((.09, 330), (.2, 390)):
        k = int(.09 * SR); s = np.arange(k) / SR
        add(m, np.sin(TAU * np.cumsum(f * (1 + 1.4 * np.exp(-((s - .05) / .02) ** 2))) / SR) * np.exp(-((s - .035) / .022) ** 2), at, .55)
        add(m, rec('bd_ada', 9, .018), at + .02, .22)
    run(m, rng, [80, 87, 92], .3, .05, .2, .09, .18)
    return done(m, 350, 1.4, 150, .2, .5, .08)


def travel(v):
    """지역 이동: 바람이 화면을 쓸고 먼 종이 운다"""
    rng, n, m = canvas(1.9, 360)
    whoosh(m, rng, .45, .45, .35, 260, 3800, .8, .3, .95)
    suck(m, .46, .4, .24)
    ring = gong(rng, hz(68), 1.4, .5); add(m, band(ring, 350), .46, .32)
    for i, k in enumerate([75, 80, 87]): add(m, crystal(k, .4, rng), .46 + i * .05, .2, -.4 + .4 * i)
    voices(m, rng, .3, [68, 75], 1.5, .25, .4, .35, .14)
    return done(m, 360, 1.5, 90, .5, 1.6, .18)


# ── 몬스터 ────────────────────────────────────────────────────

def mob_hit(v):
    """피격: 하루 종일 듣는 소리라 짧고 둥글다"""
    rng, n, m = canvas(.24, 400 + v)
    p = (-1, 1, 3)[v]
    add(m, drive(rec('drum_tom_mid_hard', 8 + p, .016), 2.6), .002, .3)
    add(m, drive(rec('drum_snare_hard', 2 + p, .02, lo=700, hi=4200), 2.4), .002, .8)
    add(m, rec('perc_snap2', p, .01, lo=700, hi=6000), .002, .6); add(m, drive(rec('elec_wood', 10 + p, .014, lo=600), 2), .002, .4)
    return done(m, 400, 1.5, 130, .06, .2, .04)


def mob_die(v):
    """처치: 마지막 한 방이 박히고 기운이 흩어진다"""
    rng, n, m = canvas(.85, 410 + v)
    p = (0, 1.5, -1.5)[v]; at = .004
    punch(m, at, 1.1, p - 1, 1.6)
    add(m, rec('sn_dub', p, .05, lo=300), at, .5)
    add(m, drive(rec('drum_bass_hard', 8 + p, .07), 3.4), at, .42)
    add(m, drive(blast(rng, .07), 2.5), at + .002, .34)
    blade(m, rng, at + .01, 63 + p, .09, .4, 20, .04)
    push_air(m, rng, at + .03, int(.5 * SR), 800, 6500, .09, .42)
    # 작은 상: 처치할 때마다 톡 올라가는 두 음
    a, b = ((80, 87), (82, 89), (77, 84))[v]
    add(m, crystal(a, .06, rng), at + .06, .22, -.3); add(m, crystal(b, .11, rng), at + .11, .26, .3)
    glitter(m, rng, at + .1, .45, 14, [92, 94, 96, 99, 101], .08, (.02, .05))
    return done(m, 410, 2.1, 75, .2, .6, .1)


def mob_slam(v):
    rng, n, m = canvas(1.1, 420)
    at = .05
    whoosh(m, rng, at, .05, .03, 250, 2400, .4, .4, .2)
    punch(m, at, 1.0, -6, 2.4)
    add(m, drive(rec('drum_bass_hard', 3, .16), 4), at, .24)
    add(m, drive(blast(rng, .2, 2600), 3), at, .42)
    push_air(m, rng, at, int(.8 * SR), 600, 5600, .14, .75); add(m, rec('sn_dub', -5, .07, lo=300), at, .6)
    for i in range(30): add(m, rec('elec_wood', rng.uniform(4, 16), .008, lo=700), at + .03 + .55 * rng.beta(1, 2.2), .16 * rng.uniform(.2, 1), rng.uniform(-.9, .9))
    return done(m, 420, 2.0, 70, .3, .8, .12)


def mob_roar(v):
    rng, n, m = canvas(1.5, 430)
    add(m, growl(rng, 36, 1.4, .1, .4), 0, .9)
    add(m, growl(rng, 43, 1.3, .13, .33, 43, -5, 1.15), .015, .45, -.4)
    add(m, growl(rng, 31, 1.4, .1, .45, 23, -4, .9), .01, .5, .4)
    whoosh(m, rng, .14, .13, .3, 400, 2600, .3, .4, .3)
    return done(m, 430, 2.0, 65, .4, 1.2, .14)


def mob_blink(v):
    rng, n, m = canvas(.6, 440)
    suck(m, .11, .1, .42, 2)
    add(m, rec('perc_snap', 5, .01, lo=1800), .112, .5)
    blade(m, rng, .112, 75, .07, .5, 21, .05, 500)
    whoosh(m, rng, .125, .02, .09, 1200, 8000, .5, .2, .95)
    glitter(m, rng, .13, .3, 10, [92, 97 - 1, 99, 104], .08, (.02, .05))
    return done(m, 440, 1.7, 170, .2, .7, .13)


def war_drum(mix, at, size, p=0):
    add(mix, drive(rec('drum_tom_lo_hard', -4 + p, .16), 2.8), at, .5 * size)
    add(mix, drive(rec('drum_bass_hard', 5 + p, .14), 3.6), at, .28 * size)
    add(mix, drive(rec('drum_snare_hard', -4 + p, .05, lo=500, hi=5200), 2.4), at, .72 * size)
    add(mix, rec('perc_snap2', -5, .015, lo=700), at, .6 * size)


def boss_in(v):
    """보스 출현: 징, 몰아치는 북, 낮은 울음"""
    rng, n, m = canvas(3.4, 450)
    hits = np.zeros((2, n))
    add(m, band(gong(rng, 196, 3.2, 1.3), 160), .004, .5)
    war_drum(hits, .004, 1.1, -1)
    for i, at in enumerate((.62, .92, 1.14, 1.32, 1.46, 1.57, 1.66)): war_drum(hits, at, .5 + .08 * i, i * .35)
    at = 1.8
    suck(m, at - .01, .5, .4, -3)
    strike(hits, rng, at, 1.15); war_drum(hits, at, 1.2, -2)
    stab(hits, rng, at, [44, 51, 56, 58, 63], .22, .8, 8000)
    add(m, growl(rng, 33, 1.5, .12, .42), at + .06, .46)
    add(m, growl(rng, 40, 1.4, .16, .36, 41, -5, 1.1), at + .08, .34, .4)
    beats = [(.62, .5, .06), (.92, .5, .06), (1.14, .5, .06), (1.32, .4, .05), (1.46, .4, .05), (1.57, .3, .05), (at, .85, .12)]
    return done(m, 450, 1.9, 70, .7, 1.8, .13, hits, beats)


def boss_summon(v):
    """주문서로 부름: 부적이 타오르고 땅이 열린다"""
    rng, n, m = canvas(2.7, 460)
    t = np.arange(n) / SR; hits = np.zeros((2, n)); at = 1.05; k = (t / at).clip(0, 1); on = t < at - .012
    for _ in range(46):
        q = rng.beta(1.6, 1.1); add(m, rec('perc_snap', rng.uniform(4, 14), .004, lo=2500), q * (at - .06), .25 * (.3 + q) * rng.uniform(.3, 1), rng.uniform(-.8, .8))
    x = saws(n, 56, rng, 7, .25, 350 + 7000 * k ** 2, 12 * k ** 2) * k ** 1.7 * on; add(m, unit(band(x, 260)), 0, .4)
    whoosh(m, rng, at - .02, 1.0, .02, 300, 6000, .5, .25, .3)
    for i, a in enumerate((.1, .42, .66, .82, .93)): war_drum(hits, a, .32 + .09 * i, i * .5)
    strike(hits, rng, at, 1.2); war_drum(hits, at, 1.0, -2)
    stab(hits, rng, at, [44, 56, 58, 63, 70], .2, .95, 9500)
    add(m, band(gong(rng, 208, 1.6, .7), 180), at, .42)
    add(m, growl(rng, 38, 1.3, .1, .36, 37), at + .06, .36)
    return done(m, 460, 1.9, 70, .6, 1.7, .13, hits, [(a, .4, .05) for a in (.1, .42, .66, .82)] + [(at, .85, .1)])


def boss_die(v):
    """보스 처치: 세 번의 붕괴, 정적, 천둥 같은 마무리와 승리의 울림"""
    rng, n, m = canvas(4.2, 470)
    hits = np.zeros((2, n)); at = .78
    for i, a in enumerate((.004, .2, .36)):
        punch(hits, a, .55 + .12 * i, -3 + i, 1.7); war_drum(hits, a, .5 + .1 * i, i); metal(hits, rng, a, .35, 1100 + 180 * i, .07)
    add(m, growl(rng, 38, .75, .05, .28, 33, -12), .02, .5)
    suck(m, at - .014, .34, .5)
    strike(hits, rng, at, 1.4); war_drum(hits, at, 1.2, -3)
    add(hits, drive(blast(rng, .42, 1800), 3), at, .34)
    blade(hits, rng, at, 56, .2, .8, 36, .05)
    stab(hits, rng, at, [44, 56, 63, 68, 72, 75], .2, .95, 10000)
    add(m, band(gong(rng, 207.6, 3.0, 1.2), 180), at + .02, .36)
    # 승리: 두 걸음 올라 크게 편다
    for d, notes, life, g in ((.42, [58, 65, 70, 77], .08, .75), (.58, [60, 68, 72, 80], .08, .85), (.76, [56, 68, 75, 80, 84, 87], .55, 1.15)): stab(hits, rng, at + d, notes, life, g, 11500)
    big = at + .76
    war_drum(hits, big, 1.0, 0); add(hits, rec('drum_splash_hard', 0, .4, lo=1800), big, .42, .3)
    voices(m, rng, big - .1, [68, 75, 80, 84, 87], 2.4, .2, .7, .5, .2)
    for i, k in enumerate([68, 75, 80, 84, 87]): add(m, gayageum(k, 1.4, .85, rng, None, True), big + i * .035, .22, -.5 + .25 * i)
    run(m, rng, [87, 92, 96, 99, 104], big + .04, .06, .26, .15, .6)
    glitter(m, rng, big, 2.0, 64, [92, 94, 96, 99, 101, 104, 108], .12)
    return done(m, 470, 2.3, 62, .9, 2.2, .14, hits, [(at, .8, .09), (big, .55, .12)])


# ── 무기 효과 ──────────────────────────────────────────────────

def flame(v):
    """화염 폭발"""
    rng, n, m = canvas(1.1, 500)
    at = .03
    whoosh(m, rng, at, .03, .02, 400, 3500, .3, .4, .1)
    punch(m, at, .8, -3, 1.6); add(m, rec('sn_dub', -3, .07, lo=300), at, .7)
    add(m, drive(blast(rng, .2, 3600), 3), at, .36)
    push_air(m, rng, at, int(.9 * SR), 900, 6400, .19, 1.0)
    for _ in range(40): add(m, rec('perc_snap', rng.uniform(2, 14), .005, lo=1800), at + .05 + .7 * rng.beta(1, 1.8), .13 * rng.uniform(.2, 1), rng.uniform(-.9, .9))
    return done(m, 500, 2.0, 75, .35, .8, .1)


def spark(v):
    """그 밖의 무기 효과: 번쩍이는 짧은 기운"""
    rng, n, m = canvas(.6, 510)
    add(m, rec('perc_snap', 3, .01, lo=1500), .003, .6)
    blade(m, rng, .003, 70, .06, .7, 26, .025, 400)
    blade(m, rng, .045, 77, .05, .35, 18, .025, 500)
    metal(m, rng, .003, .4, 1900, .05); punch(m, .003, .45, 3)
    glitter(m, rng, .04, .35, 12, [92, 94, 99, 104], .1, (.02, .05))
    return done(m, 510, 1.9, 110, .2, .6, .1)


# ── 아이템. 등급이 오를수록 길고 높고 화려하다 ─────────────────────

def item_common(v):
    rng, n, m = canvas(.4, 600)
    add(m, rec('perc_snap2', 6, .008, lo=900), .002, .35)
    add(m, rec('elec_wood', 14, .012, lo=600), .002, .3)
    add(m, crystal(84, .05, rng), .004, .4, -.15); add(m, crystal(92, .1, rng), .055, .45, .15)
    return done(m, 600, 1.4, 250, .1, .4, .07)


def item_rare(v):
    rng, n, m = canvas(1.25, 610)
    punch(m, .003, .35, 4)
    add(m, rec('elec_triangle', -.48, .04, lo=4000), .003, .3)
    run(m, rng, [80, 84, 87, 92], .004, .068, .42, .13, .36)
    for i, k in enumerate([68, 75, 80]): add(m, gayageum(k, .9, .7, rng, None, True), .01 + i * .068, .28, -.4 + .4 * i)
    stab(m, rng, .21, [68, 75, 80, 84], .14, .4, 9000)
    glitter(m, rng, .22, .7, 18, [92, 94, 96, 99, 104], .1, (.03, .08))
    return done(m, 610, 1.8, 120, .35, 1.0, .12)


def item_epic(v):
    rng, n, m = canvas(2.0, 620)
    hits = np.zeros((2, n)); at = .2
    for i, k in enumerate([68, 72, 75, 80, 84, 87]): add(m, gayageum(k, .9, .7, rng, None, True), .004 + i * .031, .3, -.6 + .24 * i)
    whoosh(m, rng, at - .01, .19, .012, 600, 7500, .3, .16, .3); suck(m, at - .01, .17, .32)
    strike(hits, rng, at, .8)
    stab(hits, rng, at, [56, 63, 70, 75, 80], .2, .95, 10500)
    run(m, rng, [82, 87, 89, 94, 99], at + .04, .066, .4, .16, .5)
    stab(hits, rng, at + .3, [68, 75, 80, 87], .2, .7, 11000)
    voices(m, rng, at, [75, 82], 1.4, .15, .3, .3, .17)
    glitter(m, rng, at + .25, 1.1, 36, [92, 94, 96, 99, 101, 104], .13)
    return done(m, 620, 2.1, 65, .5, 1.5, .12, hits, [(at, .8, .07)])


# ── 강화 ─────────────────────────────────────────────────────

def anvil(mix, rng, at, size, base):
    x = sum(g * steel(int(.6 * SR), base * k, rng, d, .95) for k, d, g in ((1, .13, 1), (1.49, .1, .8), (2.24, .07, .5)))
    add(mix, unit(x), at, .5 * size, .1)
    add(mix, rec('perc_snap', 1, .01, lo=1500), at, .7 * size)
    add(mix, rec('drum_cowbell', 4, .04), at, .22 * size, -.2)
    add(mix, drive(rec('drum_tom_mid_hard', 4, .04), 3), at, .5 * size)
    for _ in range(int(9 * size)): add(mix, rec('perc_snap', float(rng.choice([9, 12, 15])), .004, lo=4000), at + .01 + .13 * rng.beta(1, 2), .12 * size, rng.uniform(-.9, .9))


def forge_start(v):
    """강화 시작: 세 번의 망치질이 점점 조여 온다"""
    rng, n, m = canvas(1.25, 700)
    t = np.arange(n) / SR; k = (t / 1.0).clip(0, 1); on = np.clip((1.02 - t) / .02, 0, 1)
    for i, at in enumerate((.004, .36, .66)): anvil(m, rng, at, .72 + .14 * i, 1050 * (1, 1.12, 1.26)[i])
    x = saws(n, 44, rng, 7, .2, 400 + 5200 * k ** 2, 7 * k) * k ** 2 * on * (1 + .5 * np.sin(TAU * np.cumsum(6 + 16 * k) / SR)); add(m, unit(band(x, 250)), 0, .42)
    whoosh(m, rng, 1.0, .85, .02, 400, 5200, .34, .22, .2)
    return done(m, 700, 1.9, 90, .08, .6, .08)


def forge_win(v):
    """강화 성공: 단단한 한 방과 솟는 빛. 대성공보다 짧고 가볍다"""
    rng, n, m = canvas(2.0, 710)
    hits = np.zeros((2, n)); at = .1
    suck(m, at - .01, .085, .4)
    strike(hits, rng, at, .9); anvil(hits, rng, at, 1.0, 1480)
    stab(hits, rng, at, [56, 63, 68, 75, 80], .22, .95, 10500)
    run(m, rng, [80, 84, 87, 92, 96], at + .05, .06, .4, .15, .5)
    stab(hits, rng, at + .29, [68, 75, 80, 84], .22, .62, 11000)
    for i, k in enumerate([68, 75, 80, 84]): add(m, gayageum(k, 1.0, .75, rng, None, True), at + .06 + i * .05, .24, -.45 + .3 * i)
    glitter(m, rng, at + .25, 1.1, 34, [92, 94, 96, 99, 104], .12)
    return done(m, 710, 2.1, 65, .5, 1.4, .11, hits, [(at, .8, .07)])


def forge_fail(v):
    """강화 실패: 금 간 쇳소리가 꺼지고 김이 샌다. 기분 나쁘지 않게 짧다"""
    rng, n, m = canvas(1.1, 720)
    k = int(.5 * SR)
    crack = sum(steel(k, b, rng, d, .9) for b, d in ((610, .07), (787, .05), (1130, .035))); add(m, unit(crack), .004, .6)
    punch(m, .004, .75, -4, 1.3); add(m, rec('perc_snap', -3, .012, lo=900), .028, .4, .3)
    for i in range(9): add(m, rec('perc_snap2', rng.uniform(0, 10), .006, lo=900), .03 + .22 * rng.beta(1, 2), .22, rng.uniform(-.7, .7))
    s = np.arange(n) / SR; add(m, unit(gust(n, rng, 5600 * np.exp(-s / .8), .5, np.clip((s - .05) / .05, 0, 1) * np.exp(-np.maximum(s - .1, 0) / .2))), 0, .32)
    for at, note in ((.07, 63), (.2, 58)): y = gayageum(note, .8, .55, rng, None, True); add(m, y * np.clip((len(y) - np.arange(len(y))) / (.35 * SR), 0, 1) ** 1.5, at, .4)
    return done(m, 720, 1.7, 100, .25, .6, .08)


def forge_break(v):
    """장비 파괴: 쨍 하고 갈라진 쇠가 조각나 쏟아진다. 실패음과 달리 묵직하고, 성공처럼 들리지 않게 음이 내려간다"""
    rng, n, m = canvas(1.75, 730)
    hits = np.zeros((2, n)); at = .06
    suck(m, at - .005, .05, .22, -3)
    # 갈라지는 순간: 어긋난 쇳소리 여럿과 딱 부러지는 소리
    k = int(.8 * SR)
    crack = sum(g * steel(k, b, rng, d, 1.0) for b, d, g in ((840, .16, 1), (1010, .12, .9), (1530, .09, .8), (2390, .06, .6), (3420, .04, .5))); add(hits, unit(crack), at, .62, -.1)
    punch(hits, at, 1.05, -3, 1.5); add(hits, rec('drum_cymbal_hard', -3, .11, lo=1300), at, .46, .25)
    add(hits, rec('perc_snap', -4, .016, lo=900), at + .032, .6, -.35); add(hits, rec('perc_snap2', 1, .012, lo=900), at + .058, .5, .4)
    # 조각이 튀어 바닥에 떨어진다. 뒤로 갈수록 드물고 작다
    for i in range(26):
        s = rng.beta(1.1, 2.4); size = (1 - s) ** 1.2 * rng.uniform(.5, 1)
        x = steel(int(.3 * SR), rng.uniform(2100, 5200), rng, rng.uniform(.018, .06), 1.0); add(m, unit(x), at + .05 + .95 * s, .24 * size, rng.uniform(-.9, .9))
        if i % 3 == 0: add(m, rec('perc_snap', rng.uniform(6, 13), .005, lo=2600), at + .05 + .95 * s, .2 * size, rng.uniform(-.8, .8))
    # 기운이 꺼진다
    t = np.arange(n) / SR - at
    x = saws(n, 45, rng, 7, .25, 300 + 4200 * np.exp(-np.maximum(t, 0) / .16), -9 * np.clip(t / .5, 0, 1)) * np.exp(-np.maximum(t, 0) / .24) * (t > 0); add(m, unit(band(x, 180)), 0, .34)
    for d, note in ((.12, 62), (.27, 58), (.46, 51)): y = gayageum(note, 1.0, .6, rng, None, True); add(m, y * np.clip((len(y) - np.arange(len(y))) / (.4 * SR), 0, 1) ** 1.5, at + d, .3)
    return done(m, 730, 1.9, 75, .35, 1.0, .1, hits, [(at, .65, .07)])


# ── 화면 ─────────────────────────────────────────────────────

def ui_click(v):
    rng, n, m = canvas(.11, 800)
    add(m, rec('elec_wood', 16, .009, lo=700), .001, .7); add(m, rec('perc_snap2', 7, .004, lo=1500), .001, .35); add(m, crystal(92, .018, rng), .001, .22)
    return done(m, 800, 1.2, 300, .03, .12, .02)


def ui_open(v):
    """두루마리를 펼침"""
    rng, n, m = canvas(.34, 810)
    whoosh(m, rng, .1, .1, .05, 1400, 5200, .6, .5, .6)
    for i in range(22): add(m, rec('drum_snare_hard', rng.uniform(9, 16), .004, lo=2200), .01 + .18 * (i / 22) ** .9, .22 * rng.uniform(.3, 1), -.5 + i / 22)
    add(m, rec('elec_wood', 11, .012, lo=600), .2, .4); add(m, crystal(87, .05, rng), .2, .16)
    return done(m, 810, 1.3, 300, .06, .2, .04)


def ui_item(v):
    """아이템을 옮기거나 입음"""
    rng, n, m = canvas(.28, 820)
    whoosh(m, rng, .03, .028, .03, 900, 3600, .4, .5, .3)
    add(m, rec('elec_wood', 6, .016, lo=350), .045, .6); metal(m, rng, .047, .28, 2300, .022); add(m, rec('perc_snap2', 2, .008, lo=800), .045, .35)
    return done(m, 820, 1.4, 200, .06, .2, .04)


def ui_buy(v):
    """사고팔기: 엽전 꾸러미"""
    rng, n, m = canvas(.6, 830)
    for i, at in enumerate((.003, .035, .06, .1, .13, .19)):
        x = steel(int(.3 * SR), rng.uniform(2500, 3600), rng, .05 + .02 * (i == 5), 1.0); add(m, unit(x), at, (.5, .3, .35, .25, .3, .45)[i], rng.uniform(-.4, .4)); add(m, rec('perc_snap', 9 + i, .004, lo=3000), at, .2)
    add(m, crystal(92, .1, rng), .19, .22)
    return done(m, 830, 1.4, 500, .15, .35, .05)


# 이름: (만드는 함수, 변형 수, 크기 dB(500 Hz 위에서 가장 큰 0.05초), 타격 시각(초), 설명)
REST = {
    'swordsman/swing': (swing, 4, -18, .13, '휘두름과 검풍'), 'swordsman/slash': (cut, 4, -12.8, .004, '적중 충격과 검격음'),
    'swordsman/chilswing': (chil_swing, 3, -17, .13, '칠지도 휘두름'), 'swordsman/chilhit': (chil_hit, 4, -12.2, .004, '칠지도 적중'),
    'v1/swing': (swing_v1, 2, -21, .085, '빗나간 휘두름(dev.11까지)'), 'v1/levelup': (level_up_v1, 1, -10.2, .36, '레벨업(dev.11까지)'), 'v1/levelup2': (level_up_v2, 1, -10.2, .32, '레벨업(dev.12)'),
    'swordsman/heavy': (heavy, 3, -12.3, .1, '강한 베기'), 'swordsman/crescent': (crescent, 2, -11.6, .14, '반월참 검풍'),
    'swordsman/charge': (charge, 1, -15, .45, '무형검 응축'), 'swordsman/orbhit': (orb_hit, 2, -10.8, .012, '무형검 적중'),
    'archer/draw': (draw, 2, -20, .42, '활시위 당김'), 'archer/shoot': (shoot, 4, -16, .002, '발사'), 'archer/power': (power_shot, 2, -11.8, .07, '이격필살'), 'archer/fullmoon': (full_moon, 1, -11, .15, '만월경'),
    'common/guard': (guard, 1, -14.5, .16, '수벽'), 'common/dash': (dash, 1, -16.5, .07, '비천보'), 'common/heal': (heal, 1, -15.5, .05, '도심경'), 'common/hurt': (hurt, 2, -15, .003, '내가 맞음'),
    'common/levelup': (level_up, 1, -10.2, .32, '레벨업'), 'common/potion': (potion, 1, -19, .09, '물약'),
    'common/artup': (art_up, 1, -13.2, .1, '무공 단계 오름'), 'common/artevolve': (art_evolve, 1, -10.8, .42, '무공 첫 진화'), 'common/artlegend': (art_legend, 1, -10.2, .74, '무공 전설의 경지'), 'common/travel': (travel, 1, -16, .46, '지역 이동'),
    'monster/hit': (mob_hit, 3, -18.5, .002, '몬스터 피격'), 'monster/die': (mob_die, 3, -13, .004, '몬스터 처치'), 'monster/slam': (mob_slam, 1, -13, .05, '내려치기'), 'monster/roar': (mob_roar, 1, -13.5, .1, '포효'),
    'monster/blink': (mob_blink, 1, -16, .112, '순간이동'), 'monster/boss': (boss_in, 1, -12.6, .004, '보스 출현'), 'monster/summon': (boss_summon, 1, -12.3, 1.05, '보스 소환'), 'monster/bossdie': (boss_die, 1, -11, .78, '보스 처치'),
    'weapon/flame': (flame, 1, -12.9, .03, '화염 폭발'), 'weapon/spark': (spark, 1, -14.5, .003, '무기 기운'),
    'item/common': (item_common, 1, -20, .004, '일반 획득'), 'item/rare': (item_rare, 1, -14, .004, '희귀 획득'), 'item/epic': (item_epic, 1, -11.8, .2, '영웅 획득'),
    'forge/start': (forge_start, 1, -15, .004, '강화 시작'), 'forge/win': (forge_win, 1, -11.8, .1, '강화 성공'), 'forge/fail': (forge_fail, 1, -15.5, .004, '강화 실패'), 'forge/break': (forge_break, 1, -12, .06, '장비 파괴'),
    'ui/click': (ui_click, 1, -25, .001, '누르기'), 'ui/open': (ui_open, 1, -24, .1, '창 열기'), 'ui/item': (ui_item, 1, -23, .045, '아이템 이동'), 'ui/buy': (ui_buy, 1, -20, .003, '사고팔기'),
}
# 승인받은 소리와 그 변형. 1번은 승인본 그대로다
KEPT = {
    'v1/slash': ([lambda: slash(), lambda: slash(12, 1.3), lambda: slash(13, -1.2), lambda: slash(14, 2.4)], -4, .062, '일반 검격(dev.11까지)'),
    'archer/hit': ([lambda: arrow_hit(), lambda: arrow_hit(23, 1.6), lambda: arrow_hit(24, -1.4)], -3, .038, '화살 명중'),
    'swordsman/orb': ([lambda: release(), lambda: release(34, 1.5)], -1.3, .11, '무형검 방출'),
    'item/legend': ([lambda: legendary()], -1.3, .34, '전설 획득'), 'forge/great': ([lambda: great_forge()], -1.3, .46, '강화 대성공'),
}


def loud(x):
    y = band(x.mean(0), 500, None, 4)
    p = np.concatenate([[0], np.cumsum(y ** 2)]); w = min(int(.05 * SR), len(y))
    return 10 * np.log10((p[w:] - p[:-w]).max() / w + 1e-12)


def level(x, want):
    """크기를 목표에 맞춘다. 튀는 순간은 눌러서 -1 dB를 넘지 않게 한다"""
    y = x.copy()
    y[:, :48] *= np.linspace(0, 1, 48)
    for _ in range(4): y = limit(y * 10 ** ((want - loud(y)) / 20), .87)
    return y


if __name__ == '__main__':
    import orchestra
    sfx.SRC = Path(sys.argv[1]); orchestra.FONT = sys.argv[2]; out = Path(sys.argv[3]); only = sys.argv[4:]
    jobs = [(k, i, KEPT[k][0][i], KEPT[k][1], None, KEPT[k][2], KEPT[k][3]) for k in KEPT for i in range(len(KEPT[k][0]))]
    jobs += [(k, i, lambda f=f, i=i: f(i), None, want, at, what) for k, (f, c, want, at, what) in REST.items() for i in range(c)]
    for name, i, make, peak, want, at, what in jobs:
        if only and not any(name.startswith(a) for a in only): continue
        USED.clear(); orchestra.PLAYED.clear()
        x = make()
        if want is not None: x = level(x, want); peak = 20 * np.log10(np.abs(x).max())
        elif i: # 변형의 크기를 승인본에 맞춘다
            first = KEPT[name][0][0](); first = first / np.abs(first).max() * 10 ** (peak / 20)
            x = level(x, loud(first)); peak = 20 * np.log10(np.abs(x).max())
        p = out / f'{name}_{i + 1}.wav'; p.parent.mkdir(parents=True, exist_ok=True)
        save(p, x, peak)
        print(json.dumps({'file': f'{name}_{i + 1}', 'what': what, 'approved': want is None and i == 0, 'seconds': round(x.shape[1] / SR, 2), 'hit': at, 'used': sorted(USED), 'orchestra': sorted(orchestra.PLAYED)}, ensure_ascii=False), flush=True)
