"""
선택 화면의 검객 전신(art/characters/select/swordsman.webp, 1000x1300)을 원화의 남쪽 대기 그림에서 만든다.
  python tools/art/puppet/select.py        필요한 것: numpy, Pillow, scipy
원화가 480px이라 네 배 가까이 키운다. 얼굴, 갓, 옷, 칼집의 모양은 고치지 않는다. 승인된 체격(puppet.js의 FRAME_UP)에 맞춰 어깨와 가슴만 옆으로 넓히고,
가장자리에 번진 보랏빛을 빼고, 흐려진 결만 또렷하게 한다.
"""
import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage as nd

W, H, TOP, TALL = 1000, 1300, 60, 1180
# 키에서 차지하는 높이(0은 갓 꼭대기, 1은 발끝)와 그 높이에서 옆으로 넓히는 배율. 머리는 그대로 두고 허리 아래로 가며 원화로 돌아온다
BROAD = [(0, 1), (.172, 1), (.235, 1.29), (.35, 1.27), (.43, 1.13), (.52, 1.05), (.62, 1), (1, 1)]
im = Image.open('art/characters/references/muse/swordsman-armor/idle/s_0.png').convert('RGBA')
im = im.crop(im.getbbox()); a = np.asarray(im).astype(float); al = a[..., 3]
# 바탕과 맞닿은 두 화소의 보랏빛을 옷의 남색 쪽으로 돌린다
rim = np.clip(1 - (nd.distance_transform_edt(al > 128) - 1) / 2, 0, 1)
over = np.clip(a[..., 0] - a[..., 1] - 4, 0, None) * (a[..., 2] > a[..., 1]) * rim
a[..., 0] -= over; a[..., 2] -= over * .4
# 여러 번 눌린 그림의 모눈 자국을 한 화소 안에서 고른다
soft = np.dstack([nd.gaussian_filter(a[..., n], .55) for n in range(3)]); a[..., :3] = np.where(al[..., None] > 200, soft, a[..., :3])
im = Image.fromarray(a.clip(0, 255).astype('uint8'), 'RGBA').convert('RGBa')
k = TALL / im.height
for _ in range(2):  # 두 번에 나누어 키우며 그때마다 결을 세운다
    im = im.resize((round(im.width * k ** .5), round(im.height * k ** .5)), Image.LANCZOS)
    r, g, b, m = im.split(); rgb = Image.merge('RGB', (r, g, b)).filter(ImageFilter.UnsharpMask(2.4, 38, 3))
    # 비스듬한 가장자리의 계단을 펴고 다시 좁힌다
    m = m.filter(ImageFilter.GaussianBlur(1.6)).point(lambda v: max(0, min(255, round((v - 128) * 2.2 + 128))))
    im = Image.merge('RGBA', (*rgb.split(), m))
im = im.resize((im.width, TALL), Image.LANCZOS)
# 목을 지나는 세로줄을 가운데로 삼아 캔버스에 놓으며 넓힌다
v = np.asarray(im).astype(float); head = np.where(v[int(TALL * .12):int(TALL * .17), :, 3].max(0) > 128)[0]; mid = (head[0] + head[-1]) / 2
y, x = np.mgrid[0:H, 0:W].astype(float); t = (y - TOP) / TALL
wide = nd.gaussian_filter1d(np.interp(np.arange(H), [TOP + p * TALL for p, _ in BROAD], [q for _, q in BROAD]), 14)
at = [y - TOP, (x - W / 2) / wide[:, None] + mid]
pre = np.dstack([v[..., :3] * v[..., 3:] / 255, v[..., 3]])
pre = np.dstack([nd.map_coordinates(pre[..., n], at, order=1, cval=0) for n in range(4)])
al = pre[..., 3]; rgb = pre[..., :3] / np.maximum(al[..., None], 1) * 255
# 어두운 옷의 결이 선택 화면의 어두운 바탕에서도 보이게 밝힌다. 확대해 밋밋해진 면에는 고운 결을 더한다
grain = nd.gaussian_filter(np.random.default_rng(5).normal(0, 1, (H, W)), .8) * 3
rgb = 255 * (rgb.clip(0, 255) / 255) ** .78 + grain[..., None]
out = Image.fromarray(np.dstack([rgb, al]).clip(0, 255).astype('uint8'), 'RGBA')
out.save('art/characters/select/swordsman.webp', quality=90, method=6)
print(out.getbbox())
