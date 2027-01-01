"""
선택 화면의 검객 전신(art/characters/select/swordsman.webp, 1000x1300)을 원화의 대기 그림에서 만든다.
  python tools/art/puppet/select.py        필요한 것: numpy, Pillow, scipy
원화가 480px이라 네 배 가까이 키운다. 얼굴과 옷의 모양은 고치지 않고, 가장자리에 번진 보랏빛을 빼고 흐려진 결만 또렷하게 한다.
"""
import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage as nd

W, H, TOP, TALL = 1000, 1300, 60, 1180
im = Image.open('art/characters/references/muse/swordsman-dopo/idle/se_0.png').convert('RGBA')
im = im.crop(im.getbbox()); a = np.asarray(im).astype(float); al = a[..., 3]
# 바탕과 맞닿은 두 화소의 보랏빛을 옷의 남색 쪽으로 돌린다. 갓 안쪽의 보라는 원화의 색이라 남긴다
rim = np.clip(1 - (nd.distance_transform_edt(al > 128) - 1) / 2, 0, 1)
over = np.clip(a[..., 0] - a[..., 1] - 4, 0, None) * (a[..., 2] > a[..., 1]) * rim
a[..., 0] -= over; a[..., 2] -= over * .4
im = Image.fromarray(a.clip(0, 255).astype('uint8'), 'RGBA').convert('RGBa')
k = TALL / im.height
for _ in range(2):  # 두 번에 나누어 키우며 그때마다 결을 세운다
    im = im.resize((round(im.width * k ** .5), round(im.height * k ** .5)), Image.LANCZOS)
    r, g, b, m = im.split(); rgb = Image.merge('RGB', (r, g, b)).filter(ImageFilter.UnsharpMask(1.8, 90, 2))
    # 비스듬한 가장자리의 계단을 펴고 다시 좁힌다
    m = m.filter(ImageFilter.GaussianBlur(1.6)).point(lambda v: max(0, min(255, round((v - 128) * 2.2 + 128))))
    im = Image.merge('RGBA', (*rgb.split(), m))
im = im.resize((im.width, TALL), Image.LANCZOS)
# 어두운 옷의 결이 선택 화면의 어두운 바탕에서도 보이게 밝힌다. 확대해 밋밋해진 면에는 고운 결을 더한다
v = np.asarray(im).astype(float)
grain = nd.gaussian_filter(np.random.default_rng(5).normal(0, 1, v.shape[:2]), .8) * 4
v[..., :3] = (255 * (v[..., :3] / 255) ** .8 + grain[..., None]).clip(0, 255); im = Image.fromarray(v.astype('uint8'), 'RGBA')
solid = np.asarray(im)[..., 3] > 128; waist = np.where(solid[int(TALL * .38):int(TALL * .44)].any(0))[0].mean()
out = Image.new('RGBA', (W, H)); out.alpha_composite(im, (max(0, min(W - im.width, round(W / 2 - waist))), TOP))
out.save('art/characters/select/swordsman.webp', quality=90, method=6)
print(im.size, 'waist', waist)
