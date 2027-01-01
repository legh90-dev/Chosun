"""
아직 게임에 넣지 않은 견본: python proposals.py CC0녹음폴더 FluidR3_GM.sf2 나갈폴더 [이름…]
레벨업의 다른 두 방향(B 중후함, C 화려함)과, 품질이 낮은 것으로 꼽은 소리의 고친 견본이다. 승인된 것만 sfx_all.py로 옮긴다.
레벨업 셋은 길이 1.95초, 가장 크게 터지는 때 0.32초, 귀에 들리는 크기(felt)가 모두 같다.
"""
import sys
from pathlib import Path
import numpy as np
import orchestra, sfx
from orchestra import hit, tone
from samples import save
from sfx_all import *


def chord(mix, stem, at, notes, gain, length, rise, fall, width=.35, start=.05, hi=None, loose=0.0):
    """한 악기의 여러 음을 좌우로 벌려 놓는다. loose는 음마다 조금 어긋나는 높이로, 여럿이 부는 두께를 낸다"""
    for i, note in enumerate(notes):
        p = width * (-1) ** i * (.4 + .6 * i / max(1, len(notes) - 1))
        x = tone(stem, note + loose * (-1) ** i, length, rise, fall, start=start, hi=hi)
        add(mix, x * np.array([[1 - p], [1 + p]]), at, gain)


def reverse(mix, at, length, gain, hi=None):
    x = hit('ReverseCymbal', length=2.06, hi=hi); top = int(np.abs(x).max(0).argmax())
    x = x[:, top - int((length - .005) * SR):][:, :int(length * SR)]
    add(mix, x * np.linspace(0, 1, x.shape[1]) ** .8, at - x.shape[1] / SR, gain)


def level_up_b(v):
    """레벨업 B: 땅이 울리는 한 방. 종과 반짝임 없이 큰북, 낮은 금관, 남자 합창만 쓴다. 내려친 뒤 여진이 한 번 더 온다"""
    rng, n, m = canvas(1.95, 3400); hits = np.zeros((2, n)); at = .32; t = np.arange(n) / SR; k = (t / at).clip(0, 1)
    swell = k ** 1.9 * np.clip((at + .006 - t) / .014, 0, 1); low = np.zeros((2, n))
    for stem, note, g in (('Cello', 37, .5), ('Cello', 44, .4), ('trombone', 44, .4), ('Tuba', 37, .4)): add(low, tone(stem, note, at + .02, .05, .02, start=.12), 0, g)
    m += low * swell * .8
    add(m, drive(np.sin(TAU * np.cumsum(34 + 24 * k ** 2) / SR) * swell, 2.6), 0, .4)
    for when, g in ((0, .22), (.11, .34), (.2, .5), (.262, .62)): add(m, hit('Taiko Drum', .09, -3, 45, 1800), when, g * .5)
    reverse(m, at, .3, .16, 5200)
    for when, g in ((at, 1), (at + .24, .42)):
        add(hits, hit('Orch Bass Drum', .34, -2), when, 1.0 * g); add(hits, hit('Timpani 2', .5, -6), when, .8 * g)
        add(hits, hit('Taiko Drum', .3, -5, 45), when, .85 * g); add(hits, drive(rec('drum_tom_lo_hard', -4, .12, lo=70), 3), when, .5 * g)
    add(hits, drive(rec('drum_snare_hard', -8, .05, lo=250, hi=3800), 3), at, .5)
    add(hits, hit('Orchcrash', .5, -4, 300, 7000), at, .3)
    s = np.arange(int(1.3 * SR)) / SR
    add(hits, drive(np.sin(TAU * np.cumsum(43 + 70 * np.exp(-s / .03)) / SR) * np.exp(-s / .22), 2.6), at, .3)
    chord(hits, 'trombone', at, [44, 51, 56], .46, .5, .006, .42); chord(hits, 'Tuba', at, [32, 44], .4, .6, .008, .5)
    chord(hits, 'Brass Section', at, [51, 56, 60, 63], .36, .6, .006, .5, hi=6000); chord(hits, 'French Horns', at, [51, 56, 60, 63], .24, 1.1, .01, 1.0, .5)
    chord(m, 'Tenor', at, [51, 56, 60], .15, 1.5, .06, 1.2, .5, .1, 4200); chord(m, 'Ahh Choir', at, [44, 51, 56, 63], .16, 1.55, .06, 1.25, .5, .12, 4800)
    chord(m, 'Cello', at, [32, 39, 44], .12, 1.4, .03, 1.2, .3, .1)
    x = done(m, 3400, 1.9, 44, .6, 2.0, .2, hits, [(at, .75, .08)])
    # 내려치는 순간이 도드라지도록 앞은 낮추고 뒤는 빨리 가라앉힌다
    t = np.arange(x.shape[1]) / SR
    return x * np.where(t < at - .004, .5, 1) * np.where(t < at + .3, 1, .25 + .75 * np.exp(-(t - at - .3) / .35))


def level_up_c(v):
    """레벨업 C: 금관이 내림마, 내림바를 짧게 딛고 본음에서 활짝 터진다. 낮은 전기 기타와 겹겹의 금관, 여러 사람의 합창, 오르는 현으로 요즘 대작 게임처럼 넓다"""
    rng, n, m = canvas(1.95, 3500); hits = np.zeros((2, n)); at = .32; t = np.arange(n) / SR; k = (t / at).clip(0, 1)
    swell = k ** 1.5 * np.clip((at + .006 - t) / .014, 0, 1)
    add(m, drive(np.sin(TAU * np.cumsum(44 + 60 * k ** 2) / SR) * swell, 2.4), 0, .2)
    # 딛는 두 화음: 세 걸음에 본음에 닿는다
    for when, notes, g in ((.07, (52, 59, 64, 68), .26), (.195, (54, 61, 66, 70), .36)):
        chord(m, 'Brass Section', when, notes, g, .115, .005, .05); chord(m, 'trombone', when, notes[:2], g, .115, .005, .05)
        chord(m, 'Ahh Choir', when, [x + 12 for x in notes[:3]], g * .6, .13, .012, .05, .5, .15, 7000)
        add(m, hit('Taiko Drum', .07, 1, 60), when, g * 1.3); add(m, hit('Orch Snare', .06, 0, 200, 7000), when, g * .6)
    for i, note in enumerate([68, 70, 71, 73, 75, 78, 80]): add(m, tone('Strings', note, .07, .01, .03, start=.1, hi=7000), .05 + i * .037, .12 + .025 * i)
    reverse(m, at, .31, .3, 9000); whoosh(m, rng, at - .004, .26, .02, 300, 5200, .34, .3, .8)
    add(hits, hit('Orch Bass Drum', .5, -1), at, 1.05); add(hits, hit('Timpani 2', .5, -6), at, .62); add(hits, hit('Taiko Drum', .24, -2, 50), at, .7)
    add(hits, drive(rec('drum_heavy_kick', -2, .09), 2.8), at, .5); add(hits, drive(rec('drum_snare_hard', -3, .07, lo=250, hi=6000), 3), at, .55)
    add(hits, hit('Orchcrash', .75, 0, 400, 9500), at, .5); add(hits, hit('China Crash', .4, -3, 400, 7500), at, .2)
    s = np.arange(int(1.2 * SR)) / SR
    add(hits, drive(np.sin(TAU * np.cumsum(51.9 + 90 * np.exp(-s / .035)) / SR) * np.exp(-s / .34), 2.6), at, .85)
    for loose in (-.09, .09): chord(hits, 'Brass Section', at, [56, 63, 68, 72, 75, 80], .25, 1.05, .005, .8, .75, hi=8000, loose=loose)
    chord(hits, 'trombone', at, [44, 51, 56], .34, .6, .005, .5); chord(hits, 'French Horns', at, [56, 63, 68, 72], .26, 1.3, .008, .95, .6)
    for p, loose in ((-.8, -.06), (.8, .06)):
        for note in (32, 39, 44): x = drive(tone('Distortion', note + loose, .9, .004, .7, lo=70, hi=3600), 1.6); add(hits, x * np.array([[1 - p], [1 + p]]), at, .13)
    chord(m, 'Ahh Choir', at, [56, 63, 68, 72, 75, 80], .34, 1.55, .035, 1.0, .7, .12, 8000); chord(m, 'Soprano', at, [75, 80], .2, 1.5, .05, 1.0, .4, .1, 7500); chord(m, 'Tenor', at, [56, 63], .2, 1.5, .05, 1.0, .4, .1)
    chord(m, 'Strings', at, [68, 75, 80, 87], .2, 1.5, .03, 1.05, .7, .15, 8500)
    # 터진 뒤 금관이 한 번 더 치솟는다
    for when, note, g in ((.13, 75, .3), (.22, 80, .34), (.31, 84, .34)): chord(hits, 'Brass Section', at + when, [note - 12, note], g, .34 if note < 84 else .9, .006, .2 if note < 84 else .75, .3, hi=7500)
    add(hits, hit('Timpani 2', .3, -6), at + .31, .34); add(hits, hit('Orch Bass Drum', .35, 0), at + .31, .55)
    return done(m, 3500, 2.3, 36, .6, 2.0, .2, hits, [(at, .6, .06)])


def boss(v):
    """보스 등장: 멀리서 뒤집힌 심벌이 밀려오고, 큰북과 낮은 금관이 어둡게 내려친 뒤 낮은 합창이 남는다. 지금 것은 북과 합성음이 중심이다"""
    rng, n, m = canvas(2.5, 3100); hits = np.zeros((2, n)); at = .5
    t = np.arange(n) / SR; k = (t / at).clip(0, 1); swell = k ** 1.8 * np.clip((at + .006 - t) / .014, 0, 1)
    low = np.zeros((2, n))
    for stem, note, g in (('Cello', 37, .5), ('Cello', 44, .35), ('trombone', 43, .3), ('Cello', 38, .28)): add(low, tone(stem, note, at + .02, .06, .02, start=.12), 0, g)
    m += low * swell * .7
    back = hit('ReverseCymbal', length=2.06); back = back[:, int(np.abs(back).max(0).argmax()) - int(.48 * SR):][:, :int(.485 * SR)]
    add(m, back * np.linspace(0, 1, back.shape[1]), at - back.shape[1] / SR, .3)
    for when, g in ((at, 1), (at + .46, .62)):
        add(hits, hit('Orch Bass Drum', .6, -1), when, .85 * g); add(hits, hit('Timpani 2', .7, -11), when, .6 * g); add(hits, hit('Taiko Drum', .28, -4, 50), when, .62 * g)
    add(hits, hit('Orchcrash', .5, -3, 300), at, .3)
    for stem, note, g, p in (('trombone', 43, .36, .2), ('French Horns', 49, .4, -.3), ('Brass Section', 49, .36, .25), ('Brass Section', 52, .3, -.2), ('Brass Section', 56, .24, 0), ('French Horns', 44, .36, .3)):
        x = tone(stem, note, .42 if stem == 'trombone' else 1.3, .008, .36 if stem == 'trombone' else 1.0, start=.05); add(hits, x * np.array([[1 - p], [1 + p]]), at, g)
    for note, g in ((44, .3), (49, .3), (52, .26), (56, .2)): add(m, tone('Ahh Choir', note, 1.9, .15, 1.3, start=.12, hi=5200), at, g)
    return done(m, 3100, 2.2, 34, .6, 2.1, .2, hits, [(at, .7, .08)])


def arrow(v):
    """화살 발사: 실제로 뜯은 낮은 줄과 나무의 떨림 위로 화살이 바람을 가른다. 지금 것은 시위가 합성음이다"""
    rng, n, m = canvas(.42, 3200 + v); hits = np.zeros((2, n)); p = (0, -1.5, 1.2, .6)[v]; at = .006
    add(hits, tone('Harp', 44 + p, .2, .001, .16, hi=2600), at, .5)
    add(hits, hit('Taiko Drum', .03, 9 + p, 140, 2400), at, .55)
    add(hits, rec('perc_snap', 2 + p, .012, lo=1500), at, .42)
    add(hits, rec('elec_wood', -5 + p, .03, lo=250), at + .002, .3)
    whoosh(m, rng, at + .035, .02, .07, 700, 5200 + 300 * v, .8, .32, .8)
    whoosh(m, rng, at + .05, .02, .12, 2400, 8800, .3, .16, -.7)
    return done(m, 3200, 1.9, 90, .05, .2, .05, hits, [(at, .4, .03)])


def thud(v):
    """몬스터 피격: 가죽을 친 큰북의 짧은 몸통에 단단한 짧은 타격을 얹는다. 작은 스피커에서도 맞는 느낌이 남는다"""
    rng, n, m = canvas(.3, 3300 + v); hits = np.zeros((2, n)); p = (0, -2, 1.5)[v]; at = .004
    add(hits, hit('Taiko Drum', .05, 4 + p, 95), at, .62)
    add(hits, drive(rec('drum_tom_lo_hard', -1 + p, .05, lo=110), 3.2), at, .42)
    add(hits, drive(rec('drum_snare_hard', -6 + p, .03, lo=300, hi=5200), 3), at + .001, .78)
    add(hits, rec('perc_snap', -3 + p, .014, lo=900), at, .36)
    whoosh(m, rng, at + .012, .008, .03, 500, 3800, .4, .4)
    return done(m, 3300, 2.0, 70, .04, .18, .04, hits, [(at, .4, .03)])


def felt(x):
    """방송 기준(ITU-R BS.1770)의 귀에 들리는 크기. 가장 큰 0.4초를 잰다"""
    from scipy.signal import lfilter
    y = lfilter([1.53512485958697, -2.69169618940638, 1.19839281085285], [1, -1.69065929318241, .73248077421585], x.mean(0))
    y = lfilter([1, -2, 1], [1, -1.99004745483398, .99007225036621], y)
    p = np.concatenate([[0], np.cumsum(y ** 2)]); w = min(int(.4 * SR), len(y))
    return -.691 + 10 * np.log10((p[w:] - p[:-w]).max() / w + 1e-12)


if __name__ == '__main__':
    sfx.SRC, orchestra.FONT, out = Path(sys.argv[1]), sys.argv[2], Path(sys.argv[3])
    out.mkdir(parents=True, exist_ok=True)
    jobs = {'levelup-A': (lambda: level_up(0), -10.2), 'levelup-B': (lambda: level_up_b(0), -11.4), 'levelup-C': (lambda: level_up_c(0), -10.2), 'boss': (lambda: boss(0), REST['monster/boss'][2] - .4)}
    # 지금 것과 귀에 들리는 크기가 같도록 조금씩 낮춘다
    jobs |= {f'arrow-{i + 1}': (lambda i=i: arrow(i), REST['archer/shoot'][2] - 2.1) for i in range(4)}
    jobs |= {f'hit-{i + 1}': (lambda i=i: thud(i), REST['monster/hit'][2] - .9) for i in range(3)}
    same = felt(level(level_up(0), REST['common/levelup'][2]))
    for name, (make, want) in jobs.items():
        if sys.argv[4:] and name not in sys.argv[4:]: continue
        x = level(make(), want)
        if name in ('levelup-B', 'levelup-C'): x = x * 10 ** ((same - felt(x)) / 20)  # 크기 차이로 좋고 나쁨이 갈리지 않게 A와 똑같이 들리도록 맞춘다
        save(out / f'{name}.wav', x, 20 * np.log10(np.abs(x).max())); print(name, round(x.shape[1] / SR, 2), 'loud', round(float(loud(x)), 1), 'felt', round(float(felt(x)), 1), 'peak', round(float(np.abs(x).max()), 2))
