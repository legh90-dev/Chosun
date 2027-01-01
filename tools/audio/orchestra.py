"""
관현악 녹음에서 한 음씩 꺼내 쓴다. 재료는 우분투 저장소의 fluid-soundfont-gm(Fluid R3, MIT, Frank Wen)이다.
받는 곳과 이용 조건은 ORCHESTRA_SOURCE.md에 적는다.
"""
import re, struct
from functools import lru_cache
from pathlib import Path
import numpy as np
from scipy.signal import resample
from instruments import SR, band

FONT = None
PLAYED = {}
NOTE = {'C': 0, 'C#': 1, 'D': 2, 'D#': 3, 'Eb': 3, 'E': 4, 'F': 5, 'F#': 6, 'G': 7, 'G#': 8, 'A': 9, 'A#': 10, 'Bb': 10, 'B': 11}


@lru_cache(None)
def table():
    """이름 → (녹음, 표본 수, 되풀이할 구간, 적힌 음 높이). 60은 적지 않은 것이다"""
    d = Path(FONT).read_bytes()
    at = d.index(b'smpl', d.index(b'sdta')); size = struct.unpack('<I', d[at + 4:at + 8])[0]
    pcm = np.frombuffer(d, '<i2', size // 2, at + 8)
    at = d.index(b'shdr', at + size); count = struct.unpack('<I', d[at + 4:at + 8])[0] // 46
    out = {}
    for k in range(count - 1):
        name, a, b, la, lb, rate, key = struct.unpack('<20sIIIIIB', d[at + 8 + k * 46:at + 49 + k * 46])
        out[name.split(b'\0')[0].decode('latin1').strip()] = (pcm[a:b].astype(float) / 32768, rate, la - a, lb - a, key)
    return out


@lru_cache(None)
def pair(name):
    """왼쪽과 오른쪽을 함께 48 kHz로 읽는다. 한쪽만 있으면 둘 다에 쓴다"""
    t = table()
    names = next(p for p in ([name + '(L)', name + '(R)'], [name + 'L', name + 'R'], [name + ' L', name + ' R'], [name, name]) if all(q in t for q in p))
    parts, rate = [t[q] for q in names], t[names[0]][1]
    n = min(len(p[0]) for p in parts)
    x = np.stack([p[0][:n] for p in parts])
    k = SR / rate
    return resample(x, int(n * k), axis=1), int(parts[0][2] * k), int(min(parts[0][3], n) * k)


def f0(x):
    """녹음의 가장 낮은 음 높이(Hz). 되풀이하는 간격을 잰다"""
    s = x.mean(0)[int(.15 * SR):int(.15 * SR) + 16384]
    s = s - s.mean(); m = 1 << 16
    a = np.fft.irfft(np.abs(np.fft.rfft(s, m)) ** 2)[:2400]
    a = a / (a[0] + 1e-9) / (1 - np.arange(2400) / 16384)
    lo = int(SR / 2200); top = a[lo:].max()
    for i in range(lo, 2399):
        if a[i] > .88 * top and a[i] >= a[i - 1] and a[i] >= a[i + 1]: return SR / i
    return SR / (lo + int(a[lo:].argmax()))


@lru_cache(None)
def family(stem):
    """악기 하나의 음들: (실제 음 높이, 이름). 이름의 옥타브는 악기마다 기준이 달라 음 이름만 믿고 높이는 잰다"""
    out = {}
    for name in table():
        m = re.fullmatch(re.escape(stem) + r' ?([A-G][#b]?)(\d+) ?(\(L\)|L)?', name)
        if not m: continue
        base = name[:m.start(3)].strip() if m[3] else name
        key = table()[name][4]
        k = key if key != 60 else 12 * np.log2(f0(pair(base)[0]) / 440) + 69
        out[base] = round((k - NOTE[m[1]]) / 12) * 12 + NOTE[m[1]]
    return sorted((v, k) for k, v in out.items())


def hold(name, length, pitch=0.0):
    """한 녹음을 length초 동안. 짧으면 녹음에 정해진 구간을 이어 붙인다"""
    x, a, b = pair(name)
    PLAYED[name] = 1
    need = int(length * SR * 2 ** (pitch / 12)) + 8
    if x.shape[1] < need and b - a > 2000:
        mix = min(1200, (b - a) // 3); k = np.linspace(0, 1, mix)
        out = x[:, :b]; loop = x[:, a:b]
        while out.shape[1] < need:
            out = np.concatenate([out[:, :-mix], out[:, -mix:] * np.cos(k * np.pi / 2) + loop[:, :mix] * np.sin(k * np.pi / 2), loop[:, mix:]], 1)
        x = out
    x = x[:, :need]
    return resample(x, int(x.shape[1] / 2 ** (pitch / 12)), axis=1) if pitch else x


def tone(stem, midi, length, rise=.004, fall=.1, start=0.0, lo=None, hi=None):
    """midi 높이의 음. 가장 가까운 녹음을 골라 조금만 옮긴다. start만큼 앞을 버리면 숨이 이미 실린 소리가 난다"""
    base, name = min(family(stem), key=lambda p: abs(p[0] - midi))
    x = hold(name, length + start, midi - base)[:, int(start * SR):]
    n = min(x.shape[1], int(length * SR)); x = x[:, :n]
    t = np.arange(n) / SR
    x = x * np.clip(t / rise, 0, 1) ** 1.3 * np.clip((n / SR - t) / fall, 0, 1) ** 1.3
    x = band(x, lo, hi)
    return x / (np.abs(x).max() + 1e-9)


def hit(name, cut=None, pitch=0.0, lo=None, hi=None, back=False, length=3.0):
    """타악기 한 번. 앞의 빈 곳을 버려 여러 타격이 한순간에 모이게 한다"""
    x = hold(name, min(length, pair(name)[0].shape[1] / SR), pitch)
    x = x[:, max(0, int(np.argmax(np.abs(x).max(0) > .12 * np.abs(x).max())) - 40):]
    t = np.arange(x.shape[1]) / SR
    if cut: x = x * np.exp(-t / cut)
    x = band(x, lo, hi)
    x = x / (np.abs(x).max() + 1e-9)
    m = min(960, x.shape[1]); x[:, -m:] *= np.linspace(1, 0, m)
    return x[:, ::-1] if back else x
