"""
아직 게임에 넣지 않은 견본: python proposals.py CC0녹음폴더 FluidR3_GM.sf2 나갈폴더
레벨업의 다른 두 방향과, 품질이 낮은 것으로 꼽은 소리의 고친 견본이다. 승인된 것만 sfx_all.py로 옮긴다.
"""
import sys
from pathlib import Path
import numpy as np
import orchestra, sfx
from orchestra import hit, tone
from samples import save
from sfx_all import *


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


if __name__ == '__main__':
    sfx.SRC, orchestra.FONT, out = Path(sys.argv[1]), sys.argv[2], Path(sys.argv[3])
    out.mkdir(parents=True, exist_ok=True)
    jobs = {'levelup-heavy': (lambda: level_up(0, 1.35, .8, 1.15), -10.2), 'levelup-bright': (lambda: level_up(0, .85, 1.5, .85), -10.2), 'boss': (lambda: boss(0), REST['monster/boss'][2])}
    jobs |= {f'arrow-{i + 1}': (lambda i=i: arrow(i), REST['archer/shoot'][2]) for i in range(4)}
    jobs |= {f'hit-{i + 1}': (lambda i=i: thud(i), REST['monster/hit'][2]) for i in range(3)}
    for name, (make, want) in jobs.items():
        x = level(make(), want); save(out / f'{name}.wav', x, 20 * np.log10(np.abs(x).max())); print(name, round(x.shape[1] / SR, 2), 'loud', round(float(loud(x)), 1))
