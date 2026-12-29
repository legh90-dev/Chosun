"""
현대 MMORPG 방식의 효과음 견본: python sfx.py 녹음폴더 나갈폴더 [이름…]
CC0 녹음(CC0_SOURCES.md)을 잘게 다듬어 순간 타격, 몸통, 여운으로 겹치고 합성음을 더한다.
"""
import subprocess, sys
from functools import lru_cache
from pathlib import Path
import numpy as np
from scipy.ndimage import minimum_filter1d, uniform_filter1d
from scipy.signal import resample
from instruments import *
from samples import fade, gust, save, steel

SRC = None
USED = {}


@lru_cache(None)
def raw(name):
    p = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(SRC / f'{name}.flac'), '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True)
    x = np.frombuffer(p.stdout, np.float32).astype(float)
    return x / np.abs(x).max()


def rec(name, pitch=0.0, cut=None, start=0.0, hold=0.0, lo=None, hi=None, back=False):
    """녹음 한 조각. pitch는 반음, cut은 사라지는 데 걸리는 시간, start는 앞을 버리는 시간, back이면 거꾸로"""
    x = raw(name)
    if not start:  # 녹음 앞의 빈 곳을 버려야 여러 겹의 타격이 한순간에 모인다
        start = max(0, np.argmax(np.abs(x) > .12) / SR - .001)
    x = x[int(start * SR):]
    if pitch: x = resample(x, int(len(x) / 2 ** (pitch / 12)))
    if cut:
        t = np.arange(len(x)) / SR
        x = x * np.exp(-np.maximum(t - hold, 0) / cut)
        x = x[:int((hold + cut * 7) * SR)]
    x = band(x, lo, hi)
    x = x / (np.abs(x).max() + 1e-9)
    m = min(48, len(x)); x[-m:] *= np.linspace(1, 0, m)
    USED[name] = 1
    return x[::-1] if back else x


def drive(x, amount):
    """따뜻하게 찌그러뜨려 배음을 더한다. 작은 스피커에서도 낮은 타격이 들리게 하는 핵심이다"""
    return np.tanh(x * amount) / np.tanh(amount)


def glue(mix, low=1.0, mid=1.0, high=1.0, squash=.5):
    """낮은, 가운데, 높은 소리를 따로 눌러 서로 묻히지 않게 한다"""
    out = np.zeros_like(mix)
    a = band(mix, None, 180, 2); c = band(mix, 3200, None, 2); b = mix - a - c
    for x, g, w in ((a, low, .03), (b, mid, .012), (c, high, .006)):
        env = np.sqrt(np.maximum(uniform_filter1d((x ** 2).mean(0), int(w * SR)), 0)) + 1e-5
        top = env.max()
        out += x * g * np.minimum((env / top + .02) ** (-squash * .5), 4)
    return out


def duck(x, hits):
    """타격 직전에 잠깐 비우고, 타격이 지나간 뒤에 여운이 차오르게 한다. (시각, 깊이, 돌아오는 시간)"""
    t = np.arange(x.shape[-1]) / SR
    g = np.ones(len(t))
    for at, depth, back in hits:
        g *= 1 - depth * np.where(t < at, np.clip((t - at + .03) / .012, 0, 1), np.exp(-np.maximum(t - at - .02, 0) / back))
    return x * g


def limit(x, ceiling=.86):
    n = int(.0025 * SR)
    need = np.minimum(1, ceiling / (np.abs(x).max(0) + 1e-9))
    g = uniform_filter1d(minimum_filter1d(need, 2 * n + 1), n)
    return np.clip(x * g, -ceiling, ceiling)


def finish(mix, push, lowcut, tail):
    mix = band(mix, lowcut)
    mix = mix / np.abs(mix).max() * push
    return fade(limit(np.tanh(mix * .8) / .8), tail)


def saws(n, midi, rng, voices=7, spread=.16, bright=None, glide=None):
    """여러 톱니파를 조금씩 어긋나게 겹친 넓고 화려한 소리(스테레오). bright는 시간에 따른 높은 배음의 한계(Hz)"""
    t = np.arange(n) / SR
    out = np.zeros((2, n))
    bright = np.full(n, 9000.) if bright is None else bright
    for v in range(voices):
        d = (v / (voices - 1) - .5) * 2
        f = hz(midi + d * spread + (glide if glide is not None else 0)) * np.ones(n)
        ph = TAU * np.cumsum(f) / SR + rng.uniform(0, TAU)
        x = np.zeros(n)
        for h in range(1, int(13000 / f.min()) + 1):
            x += np.sin(h * ph) / h * np.clip(1.6 - h * f / bright, 0, 1) * (h * f < 15000)
        out += np.stack([x * (1 - .8 * d), x * (1 + .8 * d)]) / voices
    return out


def crystal(midi, life, rng, n=None):
    """맑고 단단한 유리·보석의 소리. 두 파동이 서로를 흔든다"""
    n = n or int(min(life * 6, 2.6) * SR)
    t = np.arange(n) / SR
    f = hz(midi)
    a = np.sin(TAU * f * t + 2.6 * np.exp(-t / (life * .22)) * np.sin(TAU * f * 3.5 * t))
    b = np.sin(TAU * f * 2.002 * t + 1.2 * np.exp(-t / (life * .12)) * np.sin(TAU * f * 7.03 * t))
    return (a * np.exp(-t / life) + .45 * b * np.exp(-t / (life * .55))) * np.clip(t / .0008, 0, 1) * np.clip((n / SR - t) / (n / SR * .3), 0, 1) * .7


def glitter(mix, rng, at, length, count, notes, gain, life=(.03, .11)):
    """보석 가루가 쏟아지는 소리"""
    for _ in range(count):
        k = rng.beta(1.1, 2.3)
        add(mix, crystal(rng.choice(notes), rng.uniform(*life), rng), at + k * length, gain * rng.uniform(.35, 1) * (1 - .75 * k), rng.uniform(-.95, .95))


def blast(rng, life, top=900):
    """땅을 울리는 폭발. 거친 바람 덩어리가 어두워지며 가라앉는다"""
    n = int(life * 6 * SR); s = np.arange(n) / SR
    x = gust(n, rng, 70 + top * np.exp(-s / (life * .4)), .9, np.exp(-s / life) * np.clip(s / .003, 0, 1))
    low = np.sin(TAU * np.cumsum(52 + 95 * np.exp(-s / .045)) / SR) * np.exp(-s / (life * .7))
    return x / np.abs(x).max() + .7 * low


def push_air(mix, rng, at, n, lo, hi, life, gain):
    """양쪽으로 터져 나가는 바람"""
    s = np.arange(n) / SR
    for p in (-.8, .8):
        x = gust(n, rng, lo + (hi - lo) * np.exp(-s / (life * .45)), .5, np.exp(-s / life) * np.clip(s / .002, 0, 1))
        add(mix, x / np.abs(x).max(), at, gain * .75, p)


# ── 1 일반 검격 ───────────────────────────────────────────────

def slash(seed=11, p=0.0):
    """p는 변형의 높이(반음). 기본값이 승인받은 소리다"""
    rng = np.random.default_rng(seed)
    n = int(.46 * SR)
    t = np.arange(n) / SR
    mix = np.zeros((2, n))
    hit = .062
    # 검풍: 아주 짧게 치솟았다가 부딪히는 순간 끊긴다
    sweep = np.where(t < hit, (t / hit) ** 2.2, np.exp(-(t - hit) / .028))
    for lo, hi, w, g in ((900, 6200, .3, .62), (2600, 9000, .22, .38)):
        x = gust(n, rng, lo + (hi - lo) * np.minimum(t / hit, 1) ** 1.5, w, sweep)
        x /= np.abs(x).max(); pan = np.clip((t - hit) / .05, -1, 1) * .7
        mix += g * np.stack([x * np.cos((pan + 1) * np.pi / 4), x * np.sin((pan + 1) * np.pi / 4)])
    r = rec('drum_cymbal_closed', 2, .02, lo=3000, back=True)
    add(mix, r, hit - len(r) / SR, .3, -.2)
    # 부딪침: 딱, 챙, 퍽이 1~3밀리초 사이에 모인다
    add(mix, rec('perc_snap', p, .012, lo=1200), hit, .85)
    add(mix, rec('drum_cymbal_hard', 5 + p, .035, lo=2200), hit + .001, .5, .15)
    clang = sum(steel(int(.2 * SR), b * 2 ** (p / 12), rng, life, 1.0) for b, life in ((1460, .035), (2170, .028), (3240, .02)))
    add(mix, clang / np.abs(clang).max(), hit + .001, .62, -.1)
    add(mix, drive(rec('drum_tom_mid_hard', 5 + p, .03), 2.5), hit + .002, .4)
    add(mix, drive(rec('bd_ada', 4, .03), 3), hit + .002, .32)
    add(mix, drive(rec('drum_snare_hard', 5 + p, .028, lo=600, hi=5000), 2.5), hit + .001, .62)
    # 여운: 가늘고 높은 쇳소리만 살짝
    add(mix, rec('elec_cymbal', 0, .06, lo=4500), hit + .004, .13, .5)
    return finish(wet(glue(mix, .8, 1, 1.05), band(space(rng, .32, .006, 9000), 500), .08), 1.9, 110, .12)


# ── 2 화살 명중 ───────────────────────────────────────────────

def arrow_hit(seed=22, p=0.0):
    rng = np.random.default_rng(seed)
    n = int(.4 * SR)
    t = np.arange(n) / SR
    mix = np.zeros((2, n))
    hit = .038
    x = gust(n, rng, 2600 + 5200 * (t / hit).clip(0, 1), .16, (t / hit).clip(0, 1) ** 1.6 * (t < hit))
    add(mix, x / np.abs(x).max(), 0, .42, -.35)
    # 박힘: 촉이 꽂히는 딱 소리 + 속이 찬 퍽 소리
    add(mix, rec('perc_snap2', 5 + p, .014, lo=700), hit, .85)
    add(mix, rec('perc_snap', 4, .007, lo=2500), hit, .5, .1)
    add(mix, drive(rec('elec_wood', 12, .02, lo=300), 2.2), hit + .001, .5)
    add(mix, drive(rec('drum_snare_hard', 2 + p, .024, lo=600, hi=5500), 3), hit, .75)
    add(mix, drive(rec('elec_wood', 7 + p, .03, lo=500), 2.5), hit, .45)
    add(mix, drive(rec('drum_tom_mid_hard', 4 + p, .03), 2.8), hit + .001, .4)
    add(mix, drive(rec('drum_heavy_kick', 5, .025), 2.5), hit + .001, .26)
    tip = steel(int(.12 * SR), 2650 * 2 ** (p / 12), rng, .02, .9); add(mix, tip / np.abs(tip).max(), hit, .3, -.15)
    # 화살대가 짧게 떤다
    m = int(.22 * SR); s = np.arange(m) / SR
    shaft = sum(a * np.sin(TAU * f * s) * np.exp(-s / d) for f, a, d in ((285, 1, .045), (760, .7, .03), (1490, .5, .02))) * (1 + .7 * np.sin(TAU * 42 * s))
    add(mix, shaft / np.abs(shaft).max(), hit + .008, .26, .2)
    # 튀는 조각과 기운
    for _ in range(12): add(mix, rec('perc_snap', float(rng.choice([7, 9, 12, 14])), .004, lo=3000), hit + .012 + .11 * rng.beta(1, 2.2), .16 * rng.uniform(.4, 1), rng.uniform(-.8, .8))
    push_air(mix, rng, hit, int(.15 * SR), 900, 5200, .03, .3)
    return finish(wet(glue(mix, .8, 1.05, 1), band(space(rng, .28, .006, 8000), 500), .08), 1.85, 105, .12)


# ── 3 무형검 방출 ──────────────────────────────────────────────

def release(seed=33, p=0.0):
    rng = np.random.default_rng(seed)
    n = int(1.7 * SR)
    mix = np.zeros((2, n))
    at = .11
    # 숨을 들이켜듯 빨려 들었다가 한순간 비운다
    for name, p, side in (('drum_splash_hard', -2, -.6), ('drum_cymbal_open', 0, .6)):
        r = rec(name, p, .03, lo=900, back=True)[-int((at - .012) * SR):]
        add(mix, r, at - .012 - len(r) / SR, .4, side)
    # 터짐
    m = int(1.5 * SR); s = np.arange(m) / SR
    add(mix, rec('perc_snap', -3, .02, lo=700), at, .9)
    add(mix, rec('sn_dub', p, .05, lo=250), at, .6, -.15)
    add(mix, rec('drum_snare_hard', -3 + p, .06), at + .001, .55, .15)
    add(mix, drive(rec('drum_bass_hard', 5, .13), 4), at, .6)
    add(mix, drive(rec('drum_bass_hard', 12, .07), 3), at + .002, .35)
    add(mix, drive(blast(rng, .2), 2.5), at, .4)
    # 기운의 칼날: 높은 데서 내리꽂히는 넓은 소리
    fall = 34 * np.exp(-s / .035) + 9 * np.exp(-s / .16)
    blade = saws(m, 50 + p, rng, 7, .22, 700 + 11000 * np.exp(-s / .13), fall) * np.exp(-s / .17) * np.clip(s / .001, 0, 1)
    add(mix, band(drive(blade / np.abs(blade).max(), 2.6), 260), at, .8)
    ring = saws(m, 74, rng, 5, .1, 2500 + 9000 * np.exp(-s / .1)) * np.exp(-s / .12)
    add(mix, ring / np.abs(ring).max(), at + .004, .34)
    push_air(mix, rng, at, m, 520, 7800, .17, .85)
    push_air(mix, rng, at + .055, m - 3000, 1600, 9500, .09, .4)
    # 두 번째 물결과 흩어지는 조각
    add(mix, rec('drum_splash_hard', -4, .22, lo=1500), at + .012, .3, .3)
    add(mix, rec('drum_cymbal_hard', -7, .2, lo=900), at + .03, .26, -.4)
    glitter(mix, rng, at + .06, .8, 26, [87, 92, 94, 99, 104], .075, (.02, .07))
    return finish(wet(glue(mix, .8, 1.05, .95), band(space(rng, 1.5, .02, 6500), 350), .16), 2.2, 55, .5)


# ── 보상음에 함께 쓰는 것 ────────────────────────────────────────
# Ab Bb C Eb F: 청운마을과 같은 다섯 음을 밝은 쪽으로 쌓아 배경음악과 부딪치지 않는다

def choir(midi, n, rng):
    x = raw('ambi_choir'); USED['ambi_choir'] = 1
    X = np.abs(np.fft.rfft(x * np.hanning(len(x)), 1 << 18)); f0 = np.argmax(X) * SR / (1 << 18)
    k = midi - (69 + 12 * np.log2(f0 / 440))
    y = resample(x, int(len(x) / 2 ** (k / 12)))
    # 짧은 녹음의 가운데를 겹쳐 이어 길게 만든다
    a, b = int(len(y) * .2), int(len(y) * .62); part = y[a:b]; h = len(part) // 2; w = np.hanning(len(part))
    out = np.zeros(n + len(part))
    for i in range(0, n, h): out[i:i + len(part)] += part * w
    return out[:n] / np.abs(out).max()


def strike(mix, rng, at, size=1.0):
    """보상의 순간을 여는 큰 한 방"""
    add(mix, rec('perc_snap', -2, .015, lo=900), at, .6 * size)
    add(mix, drive(rec('drum_bass_hard', 7, .1), 3.5), at, .4 * size)
    add(mix, drive(rec('drum_tom_lo_hard', 3, .09), 2.5), at, .32 * size)
    add(mix, drive(blast(rng, .2), 2.5), at, .26 * size)
    add(mix, rec('drum_splash_hard', 0, .32, lo=1800), at, .4 * size, -.35)
    add(mix, rec('drum_cymbal_hard', -3, .3, lo=1500), at + .003, .34 * size, .4)
    push_air(mix, rng, at, int(.7 * SR), 700, 9000, .14, .42 * size)


def stab(mix, rng, at, notes, life, gain, top=9500):
    m = int(life * 6 * SR); s = np.arange(m) / SR
    y = sum(saws(m, k, rng, 7, .13, 900 + top * np.exp(-s / (life * .8))) for k in notes)
    y = y * np.exp(-s / life) * np.clip(s / .003, 0, 1)
    # 낮은 소리는 타격에 맡기고, 화음은 작은 스피커가 잘 내는 곳에 모은다
    y = band(drive(y / np.abs(y).max(), 2.2), 300)
    add(mix, y / np.abs(y).max(), at, gain)


# ── 4 전설급 아이템 획득 ─────────────────────────────────────────

def legendary():
    rng = np.random.default_rng(44)
    n = int(2.9 * SR)
    t = np.arange(n) / SR
    mix = np.zeros((2, n))
    at = .34
    # 기대: 빛이 모여든다. 가야금이 빠르게 쓸어 올린다
    lift = gust(n, rng, 500 + 8500 * (t / at).clip(0, 1) ** 2, .14, (t / at).clip(0, 1) ** 2 * (t < at - .01))
    add(mix, lift / np.abs(lift).max(), 0, .3)
    r = rec('drum_splash_hard', 0, .09, lo=1200, back=True)[-int((at - .01) * SR):]
    add(mix, r, at - .01 - len(r) / SR, .34)
    for i, k in enumerate([68, 70, 72, 75, 77, 80, 82, 84, 87]): add(mix, gayageum(k, .9, .5 + .05 * i, rng, None, True), .03 + i * .032, .26, -.7 + .17 * i)
    # 터짐: 큰 한 방과 환한 화음
    hits = np.zeros((2, n))
    strike(hits, rng, at, 1.1)
    stab(hits, rng, at, [56, 63, 68, 72, 75, 80], .17, 1.05, 11000)
    # 달려 오르는 보석 소리. 마지막 음이 가장 길고 높다
    run = [80, 84, 87, 92, 96]
    for i, k in enumerate(run):
        last = i == len(run) - 1
        w = at + .05 + i * .078
        for shift, g in ((0, 1.25), (12, .5)): add(mix, crystal(k + shift, .55 if last else .2, rng), w, (.44 if last else .32) * g, (-1) ** i * .3 * (not last))
        add(mix, rec('elec_triangle', -.48, .03, lo=4000), w, .14)
    top = at + .05 + 4 * .078
    add(mix, rec('elec_chime', -1.2, .5, lo=3000), top, .3, .15)
    stab(hits, rng, top, [68, 75, 80, 84, 87], .36, 1.1, 12000)
    # 하늘에서 내려오는 합창과 빛가루
    m = int(2.2 * SR); s = np.arange(m) / SR
    env = np.clip(s / .3, 0, 1) * np.exp(-np.maximum(s - .5, 0) / .4)
    for k, g, p in ((75, .5, -.5), (80, .5, .5), (84, .34, 0)): add(mix, choir(k, m, rng) * env, at + .04, g * .34, p)
    glitter(mix, rng, top, 1.7, 60, [92, 94, 96, 99, 101, 104, 106, 108], .13)
    bed = duck(glue(mix, .7, 1.05, 1.15, .3) * 1.0, [(at, .85, .09), (top, .5, .1)])
    return finish(wet(bed + hits, band(space(rng, 2.0, .02, 9500), 400), .12), 2.6, 55, .7)


# ── 5 강화 대성공 ──────────────────────────────────────────────

def great_forge():
    rng = np.random.default_rng(55)
    n = int(3.1 * SR)
    t = np.arange(n) / SR
    mix = np.zeros((2, n))
    hits = np.zeros((2, n))
    def hammer(at, size, base):
        k = int(.6 * SR)
        ring = steel(k, base, rng, .13, .95) + .8 * steel(k, base * 1.49, rng, .1, .95) + .5 * steel(k, base * 2.24, rng, .07, .95)
        add(hits, ring / np.abs(ring).max(), at, .5 * size, .1)
        add(hits, rec('perc_snap', 1, .01, lo=1500), at, .7 * size)
        add(hits, rec('drum_cowbell', 4, .04), at, .22 * size, -.2)
        add(hits, drive(rec('drum_tom_mid_hard', 4, .04), 3), at, .55 * size)
        for _ in range(int(9 * size)): add(hits, rec('perc_snap', float(rng.choice([9, 12, 15])), .004, lo=4000), at + .01 + .13 * rng.beta(1, 2), .12 * size, rng.uniform(-.9, .9))
    # 땅, 땅, 그리고 숨을 멈춘다
    hammer(0.0, .34, 1180)
    hammer(.17, .46, 1330)
    at = .46
    r = rec('drum_cymbal_open', 0, .1, lo=1500, back=True)[-int(.25 * SR):]
    add(mix, r, at - .012 - len(r) / SR, .42)
    lift = saws(int(.27 * SR), 56, rng, 7, .2, np.linspace(600, 9000, int(.27 * SR)), np.linspace(0, 12, int(.27 * SR))) * np.linspace(0, 1, int(.27 * SR)) ** 2
    add(mix, lift / np.abs(lift).max(), at - .282, .26)
    # 대성공: 가장 단단한 쇳소리와 폭발이 한순간에
    strike(hits, rng, at, 1.25)
    hammer(at, 1.15, 1661)
    stab(hits, rng, at, [44, 56, 63, 68, 72, 75], .1, .95, 11000)
    # 승리의 두 걸음: 빰, 빠암! 뒤로 갈수록 높아진다
    stab(hits, rng, at + .2, [58, 65, 70, 72, 77], .07, .8, 11000)
    stab(hits, rng, at + .34, [56, 68, 75, 80, 84, 87], .34, 1.1, 12000)
    big = at + .34
    add(hits, drive(rec('drum_bass_hard', 7, .12), 3), big, .5)
    add(hits, rec('drum_splash_hard', 2, .35, lo=1800), big, .42, .35)
    add(mix, rec('drum_cymbal_open', -2, .4, lo=1500), big, .32, -.4)
    add(mix, rec('perc_bell', -1.49, .6, lo=2500), big, .2)
    for i, k in enumerate([80, 82, 84, 87, 89, 92, 94, 96, 99, 104]):
        w = at + .03 + i * .041
        add(mix, crystal(k, .6 if i == 9 else .13, rng), w, .34 if i == 9 else .22, (-1) ** i * .45 * (i < 9))
    for i, k in enumerate([75, 80, 84, 87, 92]): add(mix, gayageum(k, 1.2, .8, rng, None, True), big + i * .028, .24, -.5 + .25 * i)
    m = int(2.0 * SR); s = np.arange(m) / SR
    env = np.clip(s / .25, 0, 1) * np.exp(-np.maximum(s - .45, 0) / .36)
    for k, g, p in ((68, .4, 0), (75, .5, -.55), (80, .5, .55), (87, .3, 0)): add(mix, choir(k, m, rng) * env, big, g * .32, p)
    glitter(mix, rng, big, 1.7, 70, [92, 94, 96, 99, 101, 104, 106, 108], .14)
    bed = duck(glue(mix, .7, 1.05, 1.15, .3) * 1.0, [(at, .85, .07), (big, .7, .12)])
    return finish(wet(bed + hits, band(space(rng, 1.8, .018, 9500), 400), .11), 2.2, 55, .7)


# 이름: (만드는 함수, 크기 dB). 평타는 배경음악 위에서 또렷한 정도, 보상은 그보다 크게
ALL = {'v2_01_sword_slash': (slash, -4), 'v2_02_arrow_hit': (arrow_hit, -3), 'v2_03_muhyeong_release': (release, -1.3),
       'v2_04_legendary_item': (legendary, -1.3), 'v2_05_forge_great_success': (great_forge, -1.3)}
if __name__ == '__main__':
    SRC = Path(sys.argv[1]); out = Path(sys.argv[2]); out.mkdir(parents=True, exist_ok=True)
    for name, (make, peak) in ALL.items():
        if len(sys.argv) > 3 and not any(a in name for a in sys.argv[3:]): continue
        USED.clear()
        save(out / f'{name}.wav', make(), peak)
        print(name, ' '.join(sorted(USED)), flush=True)
