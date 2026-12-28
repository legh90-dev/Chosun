"""국악기와 금속, 바람 소리를 계산으로 만드는 도구. 이 파일에는 녹음이나 외부 음원을 쓰지 않는다."""
import numpy as np
from numba import njit
from scipy.signal import butter, fftconvolve, lfilter, sosfilt

SR = 48000
TAU = 2 * np.pi
hz = lambda midi: 440.0 * 2 ** ((midi - 69) / 12)
secs = lambda s: np.arange(int(s * SR)) / SR


def band(x, lo=None, hi=None, order=2):
    if lo: x = sosfilt(butter(order, lo, 'high', fs=SR, output='sos'), x)
    if hi: x = sosfilt(butter(order, hi, 'low', fs=SR, output='sos'), x)
    return x


def slow(rng, n, rate):
    """초당 rate번쯤 바뀌는 부드러운 흔들림(-1~1 안팎)"""
    k = int(n / SR * rate) + 4
    pts = rng.standard_normal(k)
    x = np.linspace(0, k - 3, n)
    i = x.astype(int)
    f = x - i
    f = f * f * (3 - 2 * f)
    return pts[i] * (1 - f) + pts[i + 1] * f


def add(mix, x, at, gain=1.0, pan=0.0):
    """pan -1(왼쪽)~1(오른쪽). 처음과 끝을 넘으면 자른다"""
    i = int(round(at * SR))
    if i < 0: x, i = x[..., -i:], 0
    n = min(x.shape[-1], mix.shape[1] - i)
    if n <= 0: return
    a = (pan + 1) * np.pi / 4
    y = x[:, :n] if x.ndim == 2 else np.stack([x[:n] * np.cos(a), x[:n] * np.sin(a)])
    mix[:, i:i + n] += gain * y


def modes(freqs, amps, decays, n, rng, strike=0.0015):
    """두드린 물체의 고유한 울림들을 더한다. strike는 부딪치는 시간(초)으로, 짧을수록 밝다"""
    t = np.arange(n) / SR
    y = np.zeros(n)
    for f, a, d in zip(freqs, amps, decays):
        if f < SR * 0.45: y += a * np.exp(-t / d) * np.sin(TAU * f * t + rng.uniform(0, TAU))
    m = int(strike * SR)
    if m > 1: y[:m] *= np.sin(np.linspace(0, np.pi / 2, m)) ** 2
    return y


# ── 가야금: 명주실 줄과 오동나무 울림통 ─────────────────────────

@njit(cache=True)
def _string(exc, delay, loss, bright):
    """줄을 오가는 파동. delay는 표본마다의 한 바퀴 길이, bright가 클수록 높은 소리가 오래 남는다"""
    size = 4096
    buf = np.zeros(size)
    out = np.zeros(len(delay))
    last = 0.0
    for i in range(len(delay)):
        d = delay[i]
        k = int(d)
        f = d - k
        # 4점 보간. 음높이를 밀고 당겨도 소리가 거칠어지지 않는다
        a, b, c, e = buf[(i - k + 1) % size], buf[(i - k) % size], buf[(i - k - 1) % size], buf[(i - k - 2) % size]
        s = b + 0.5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - e + f * (3 * (b - c) + e - a)))
        last = bright * s + (1 - bright) * last
        v = loss * last + (exc[i] if i < len(exc) else 0.0)
        buf[i % size] = v
        out[i] = v
    return out


BODY = [(98, .5, .05), (147, .8, .06), (205, 1, .05), (268, .9, .045), (345, .7, .035), (430, .8, .03), (560, .6, .025), (735, .55, .02),
        (930, .45, .016), (1240, .4, .012), (1680, .3, .009), (2250, .25, .007), (3100, .15, .005)]


def gayageum(midi, dur, vel, rng, bend=None, flick=False):
    """bend(t)는 시간에 따른 음높이(센트). flick이면 손톱으로 튕긴 밝은 소리"""
    n = int(dur * SR)
    t = np.arange(n) / SR
    f0 = hz(midi)
    cents = 14 * vel * np.exp(-t / 0.07) + (bend(t) if bend else 0)
    f = f0 * 2 ** (cents / 1200)
    out = np.zeros(n)
    base = 0.74 + 0.16 * vel + (0.06 if flick else 0)
    # 줄은 위아래와 좌우로 조금 다르게 떤다. 두 떨림이 어긋나며 소리가 살아 움직인다.
    for detune, share, life in ((0.0, 1.0, 1.0), (1.1, 0.45, 1.7)):
        bright = base
        w = TAU * f0 / SR
        lag = np.arctan2((1 - bright) * np.sin(w), 1 - (1 - bright) * np.cos(w)) / w
        t60 = 3.1 * (196 / f0) ** 0.42 * life
        loss = 10 ** (-3 / (t60 * f0))
        period = SR / f0
        m = int(period)
        pluck = rng.standard_normal(m) * 0.55 + np.interp(np.arange(m), [0, 0.18 * m, m], [0, 1, 0])
        pluck = band(np.concatenate([pluck, np.zeros(64)]), None, (6500 if flick else 4300) * (0.6 + 0.6 * vel), 1)
        # 줄의 약 1/7 자리를 뜯어, 그 자리에 마디가 있는 배음이 비게 한다
        gap = max(1, int(period * 0.145))
        exc = np.concatenate([pluck, np.zeros(gap)]) - 0.9 * np.concatenate([np.zeros(gap), pluck])
        out += share * _string(exc - exc.mean(), SR / (f * 2 ** (detune / 1200)) - lag, loss, bright)
    impulse = np.zeros(int(0.12 * SR))
    it = np.arange(len(impulse)) / SR
    for bf, ba, bd in BODY: impulse += ba * np.exp(-it / bd) * np.sin(TAU * bf * it)
    body = fftconvolve(out, impulse / np.abs(impulse).sum() * 9)[:n]
    y = 1.1 * out + 0.7 * body
    # 손끝이 줄을 스치고 떠나는 소리
    touch = band(rng.standard_normal(int(0.03 * SR)), 900, 5200) * np.exp(-np.linspace(0, 7, int(0.03 * SR)))
    y[:len(touch)] += touch * 0.09 * vel
    y = band(y, 70)
    y[-int(0.04 * SR):] *= np.linspace(1, 0, int(0.04 * SR))
    return y / (np.abs(y).max() + 1e-9) * vel


# ── 대금: 숨, 관의 울림, 청(갈대 속껍질)의 떨림 ───────────────────

@njit(cache=True)
def _pipe(x, delay, fb):
    """소리 높이에 맞춘 관에 숨을 흘린다"""
    size = 4096
    buf = np.zeros(size)
    out = np.zeros(len(x))
    lp = 0.0
    for i in range(len(x)):
        d = delay[i]
        k = int(d)
        f = d - k
        s = (1 - f) * buf[(i - k) % size] + f * buf[(i - k - 1) % size]
        lp = 0.6 * s + 0.4 * lp
        v = x[i] + fb * lp
        buf[i % size] = v
        out[i] = v
    return out


def daegeum(notes, dur, rng):
    """
    notes: (시작초, 길이초, midi, 세기, 꾸밈). 앞 음과 이어지면 혀를 쓰지 않고 이어 분다.
    꾸밈: v 깊은 떨림, g 위에서 짧게 앞꾸밈, u 아래에서 밀어 올림, f 끝을 떨굼, t 짧게 위아래로 굴림
    """
    n = int(dur * SR)
    t = np.arange(n) / SR
    pitch = np.full(n, float(notes[0][2]))
    press = np.zeros(n)
    attack = np.zeros(n)
    vib = np.zeros(n)
    end = -9.0
    for at, length, midi, power, how in notes:
        a, b = int(at * SR), min(n, int((at + length) * SR))
        s = np.arange(b - a) / SR
        joined = at - end < 0.03
        p = np.full(b - a, float(midi))
        if 'g' in how: p += 2.6 * (s < 0.075) * (1 - 0.25 * s / 0.075)
        if 'u' in how: p -= 1.7 * np.exp(-s / 0.075)
        if 't' in how: p += 2.0 * np.exp(-((s - 0.17) / 0.028) ** 2) - 0.5 * np.exp(-((s - 0.25) / 0.03) ** 2)
        if 'f' in how: p -= 1.6 * np.clip((s - (length - 0.4)) / 0.4, 0, 1) ** 2
        if not joined: p -= 0.45 * np.exp(-s / 0.04)
        pitch[a:] = midi
        pitch[a:b] = p
        if 'v' in how: vib[a:b] = np.clip((s - 0.38) / 0.9, 0, 1) ** 1.3 * np.clip((length - s) / 0.15, 0, 1)
        else: vib[a:b] = 0.22 * np.clip((s - 0.3) / 0.4, 0, 1)
        # 긴 음은 불면서 부풀었다가 사그라든다
        shape = 0.82 + 0.25 * np.sin(np.pi * np.clip(s / max(length, 0.3), 0, 1)) if length > 0.7 else np.ones(b - a)
        rise = 1 - np.exp(-s / (0.012 if joined else 0.05))
        # 다음 음과 이어지지 않을 때만 숨을 거둔다
        nxt = [x for x in notes if x[0] > at]
        tail = np.ones(b - a) if nxt and nxt[0][0] - (at + length) < 0.03 else np.clip((length - s) / 0.16, 0, 1) ** 1.2
        press[a:b] = power * shape * tail * (np.maximum(rise, 0.8) if joined else rise)
        if not joined: attack[a:b] += np.exp(-s / 0.045) * np.clip(s / 0.006, 0, 1)
        end = at + length
    # 손가락은 한순간에 구멍을 여닫지 못한다
    k = np.exp(-1 / (0.011 * SR))
    pitch = lfilter([1 - k], [1, -k], pitch, zi=[k * pitch[0]])[0]
    k = np.exp(-1 / (0.012 * SR))
    press = lfilter([1 - k], [1, -k], press)
    rate = 4.7 + 0.5 * slow(rng, n, 0.6) + 0.5 * vib
    wave = np.sin(TAU * np.cumsum(rate) / SR)
    pitch += 0.38 * vib * (wave - 0.25) + 0.035 * slow(rng, n, 9) + 0.02 * slow(rng, n, 28) + 0.12 * (press - 0.7)
    live = np.clip(press * (1 + 0.17 * vib * wave) * (1 + 0.05 * slow(rng, n, 14)), 0, 1.3)
    f = hz(pitch)
    phase = TAU * np.cumsum(f) / SR
    high = np.clip((pitch - 66) / 14, 0, 1)
    y = np.zeros(n)
    low = [1, .74, .52, .27, .19, .1, .075, .045, .03, .02, .014, .01]
    up = [1, .4, .17, .085, .04, .022, .013, .008, .005, .003, .002, .001]
    for h, (l, u) in enumerate(zip(low, up), 1):
        amp = (l * (1 - high) + u * high) * live ** (1 + 0.28 * (h - 1)) * (1 + 0.1 * slow(rng, n, 7 + h))
        y += amp * np.sin(h * phase + 0.02 * h * slow(rng, n, 20)) * (h * f < SR * 0.42)
    # 청: 세게 불수록 껍질이 떨려 거친 높은 배음이 선다
    drive = np.sin(phase) + 0.5 * np.sin(2 * phase + 0.6)
    buzz = np.maximum(drive - 0.75, 0) ** 1.5 * (1 + 0.35 * band(rng.standard_normal(n), 300, 3000))
    y += band(buzz, 1900, 7500) * 1.5 * np.clip(live - 0.42, 0, 1) ** 1.6
    air = rng.standard_normal(n)
    tube = _pipe(band(air, 250, 6500), SR / f - 0.7, 0.93) * 0.055
    hiss = band(air, 1500, 8500) * 0.05
    y = y * 0.42 + (tube + hiss) * (0.32 * live + 0.6 * attack * press) * (1 + 0.35 * slow(rng, n, 18))
    return band(y, 130) * 0.7


# ── 장구: 낮은 궁편과 높은 채편 ───────────────────────────────

def janggu(kind, vel, rng):
    n = int((0.75 if kind == 'kung' else 0.28) * SR)
    t = np.arange(n) / SR
    skin = np.array([1, 1.59, 2.14, 2.3, 2.65, 2.92, 3.5, 3.6])
    if kind == 'kung':
        base, amps, d = 88, [1, .42, .24, .2, .12, .1, .06, .05], 0.17
        glide = 1 + 0.16 * np.exp(-t / 0.035)
    else:
        base, amps, d = 330, [.8, .9, .7, .6, .5, .4, .35, .3], 0.045
        glide = 1 + 0.03 * np.exp(-t / 0.01)
    y = sum(a * np.exp(-t / (d / r ** 0.6)) * np.sin(TAU * base * r * np.cumsum(glide) / SR + rng.uniform(0, 6)) for r, a in zip(skin, amps))
    knock = band(rng.standard_normal(n), 250 if kind == 'kung' else 1500, 1100 if kind == 'kung' else 6500) * np.exp(-t / (0.016 if kind == 'kung' else 0.009))
    y = (y + knock * (0.5 if kind == 'kung' else 0.9)) * np.clip(t / 0.0012, 0, 1)
    return y / np.abs(y).max() * vel


# ── 공간 ─────────────────────────────────────────────────

def space(rng, t60, size=0.02, dark=5200):
    """빈 곳의 울림을 만든다. 높은 소리일수록 빨리 사라진다"""
    n = int(t60 * 1.15 * SR)
    t = np.arange(n) / SR
    out = []
    for _ in range(2):
        x = rng.standard_normal(n)
        tail = sum(band(x, lo, hi) * np.exp(-6.9 * t / (t60 * k)) for lo, hi, k in ((120, 500, 1.0), (500, 1800, 0.9), (1800, dark, 0.6), (dark, 12000, 0.3)))
        tail *= np.clip((t - size) / 0.03, 0, 1)
        for _ in range(9):
            i = int(rng.uniform(size * 0.4, size * 3) * SR)
            tail[i] += rng.choice([-1, 1]) * rng.uniform(2, 5) * np.exp(-i / SR / 0.05)
        out.append(tail)
    ir = np.stack(out)
    return ir / np.sqrt((ir ** 2).sum(axis=1, keepdims=True))


def wet(mix, ir, amount):
    return mix + amount * np.stack([fftconvolve(mix[c], ir[c])[:mix.shape[1]] for c in range(2)])
