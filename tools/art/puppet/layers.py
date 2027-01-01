"""
방향별 원화를 머리, 몸통, 옷자락, 두 팔, 두 장화, 등의 띠로 나눈다. 나눈 층을 관절에 맞춰 움직이는 일은 puppet.js가 한다.
  python tools/art/puppet/layers.py swordsman [확인용 그림.png]
원화에 그려진 칼은 지우고(무기는 게임이 따로 겹친다), 칼과 팔에 가려져 있던 옷은 둘레의 색으로 메운다.
입력: art/characters/references/muse/<이름>/frames-8directions, tools/art/puppet/<이름>.json   출력: art/characters/puppet/<이름>.webp
필요한 것: numpy, Pillow, scipy
"""
import json, sys
from multiprocessing import Pool
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd

DIRS = ['e', 'se', 's', 'sw', 'w', 'nw', 'n', 'ne']
PARTS = ['head', 'torso', 'skirt', 'armR', 'armL', 'bootR', 'bootL', 'sash']
N = 512


def mask(poly):
    im = Image.new('L', (N * 2, N * 2)); ImageDraw.Draw(im).polygon([(x * 2, y * 2) for x, y in poly], fill=255)
    return np.array(im.resize((N, N), Image.BOX)) > 127


CLOTH = np.array([33, 36, 50.])


def fill(rgb, known, want, dye=.6):
    """want 가운데 known이 아닌 곳을 둘레의 색으로 메운다. 가까운 색일수록 크게 섞고, 금빛이 번져 얼룩지지 않게 옷감의 색(CLOTH)으로 dye만큼 누른다"""
    out, have = rgb * known[..., None], known.astype(float)
    acc, wsum = np.zeros_like(rgb), np.zeros(known.shape)
    for s, k in [(1.5, 1), (3, .12), (6, .02), (12, .003), (30, .0003)]:
        w = nd.gaussian_filter(have, s)
        acc += k * np.stack([nd.gaussian_filter(out[..., i], s) for i in range(3)], -1); wsum += k * w
    res = rgb.copy(); hole = want & ~known
    deep = np.clip(nd.distance_transform_edt(~known) / 6, 0, 1)[hole][:, None] * dye
    grain = nd.gaussian_filter(np.random.default_rng(7).normal(0, 1, known.shape), (3, .8)) * 14
    res[hole] = np.clip(acc[hole] / np.maximum(wsum[hole], 1e-9)[:, None] * (1 - deep) + CLOTH * deep + grain[hole][:, None], 0, 255)
    return res


def cut(rgb, a, keep, known=None):
    """한 층. 잘린 자리는 이웃 부위와 살짝 겹치도록 1px 넓히고 가장자리를 부드럽게 한다"""
    known = keep if known is None else known
    grown = nd.binary_dilation(keep, iterations=2)
    col = fill(rgb, known & (a > 128), grown)
    al = np.where(keep, np.maximum(a, 0), 0)
    soft = nd.gaussian_filter((keep & (a > 60)).astype(float), .7) * 255
    return np.dstack([col, np.minimum(np.maximum(al * (a < 250), soft * (a >= 250)), 255)]).clip(0, 255).astype('uint8')


def split(name, d, spec):
    im = np.array(Image.open(f'art/characters/references/muse/{name}/frames-8directions/{name}-idle-{d}.png').convert('RGBA')).astype(float)
    rgb, a = im[..., :3], im[..., 3]
    # 옅은 막대(비녀 자국)와 떨어진 부스러기는 버린다
    drop = nd.binary_dilation(np.any([mask(p) for p in spec['drop']], 0), iterations=2)
    seen = (a > 20) & ~drop
    label = np.full((N, N), '', 'O')
    label[seen] = 'skirt'
    if 'torso' in spec: label[seen & mask(spec['torso'])] = 'torso'
    for p in ['bootL', 'bootR', 'armL', 'armR', 'head']:
        if p in spec: label[seen & mask(spec[p])] = p
    if 'far' in spec: label[seen & mask(spec['far']) & (label != 'head')] = ''
    # 어느 테두리에도 들지 않은 작은 조각은 가장 가까운 부위에 붙인다
    lab, n = nd.label(label == 'skirt'); size = np.bincount(lab.ravel()); crumb = (lab > 0) & (size[lab] < 700)
    label[crumb] = ''
    near = nd.distance_transform_edt(label == '', return_distances=True, return_indices=True)
    pick = crumb & (near[0] < 7); label[pick] = label[near[1][0], near[1][1]][pick]
    # 머리에서 떨어져 떠 있는 끈 조각은 작은 화면에서 먼지로 보이므로 뺀다
    lab, n = nd.label((label == 'head') & (a > 120)); size = np.bincount(lab.ravel()); size[0] = 0
    label[(label == 'head') & ~nd.binary_dilation(lab == size.argmax(), iterations=3)] = ''
    # 팔 둘레에 붙은 옷자락의 가는 조각을 떼어 낸다
    for p in ['armL', 'armR']:
        core = nd.binary_opening(label == p, iterations=3); lab, n = nd.label(core)
        if n: label[(label == p) & ~nd.binary_dilation(lab == np.bincount(lab.ravel())[1:].argmax() + 1, iterations=4)] = ''
    if 'trim' in spec: label[(label == 'skirt') & mask(spec['trim'])] = ''
    if 'sash' in spec: label[(label == 'skirt') & mask(spec['sash']['seen'])] = 'sash'
    get = lambda p: label == p
    out = {p: cut(rgb, a, get(p)) for p in PARTS if p in spec}
    # 등의 띠는 팔 뒤로 어깨까지 이어진다. 팔을 들면 이 자리가 드러난다
    if 'sash' in spec:
        k = nd.binary_opening(get('sash'), iterations=2); want = k | mask(spec['sash']['band'])
        r = fill(rgb, k & (a > 200) & ~nd.binary_dilation(drop | get('armL') | get('armR') | get('head'), iterations=2), want, .1); out['sash'] = cut(r, np.where(want & ~k, 255, a), want, want)
    # 몸통은 팔과 머리카락에 가려진 곳까지 잇는다
    t = mask(spec['torso']); tk = get('torso') & (a > 200) & ~nd.binary_dilation(get('armL') | get('armR') | get('head') | drop, iterations=2)
    r = rgb.copy(); body = (t & (a > 20)) | get('torso') | (t & nd.binary_erosion(t, iterations=3))
    r = fill(r, tk, body); out['torso'] = cut(r, np.where(body, 255, a), body, body)
    # 옷자락은 손과 칼이 지나던 자리를 메운다. robe가 옷이 이어져 있어야 할 자리다
    k = nd.binary_opening(get('skirt'), iterations=2); rows = np.arange(N)[:, None]
    hole = np.any([mask(p) for p in spec['robe']], 0) & ~k & ~get('bootR') & ~get('bootL')
    # 허리띠 밑으로 겹칠 만큼 위로도 잇는다
    under = mask(spec['torso']) & (rows > 200)
    want = k | hole | under; clean = k & (a > 200) & ~nd.binary_dilation(drop | get('armL') | get('armR'), iterations=2)
    lab, n = nd.label(want); want = np.bincount(lab.ravel())[lab] * want > 300  # 떨어진 점을 버린다
    r = fill(rgb, clean, want); out['skirt'] = cut(r, np.where(hole | under, 255, a), want, want)
    return out


def main():
    name = sys.argv[1]; specs = json.load(open(f'tools/art/puppet/{name}.json'))
    with Pool(4) as pool: done = dict(zip(DIRS, pool.starmap(split, [(name, d, specs[d]) for d in DIRS])))
    sheet = Image.new('RGBA', (N * len(PARTS), N * 8))
    for j, d in enumerate(DIRS):
        for i, p in enumerate(PARTS):
            if p in done[d]: sheet.paste(Image.fromarray(done[d][p]), (i * N, j * N))
    sheet.save(f'art/characters/puppet/{name}.webp', quality=92, method=6, exact=False)
    if len(sys.argv) > 2:
        b = Image.new('RGBA', sheet.size, (120, 150, 110, 255)); b.alpha_composite(sheet); b.convert('RGB').save(sys.argv[2])


if __name__ == '__main__':
    main()
