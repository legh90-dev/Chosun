"""
선택 화면의 전신(art/characters/select/<이름>.webp, 1000x1300)을 Muse 원본 시트에서 뽑는다. 분홍 바탕을 지우고 그 색이 번진 가장자리를 고친다.
  python tools/art/puppet/select.py swordsman        필요한 것: numpy, Pillow, scipy
"""
import sys
import numpy as np
from PIL import Image
from scipy import ndimage as nd

# 시트에서 고른 그림(남서쪽을 보는 선 자세)의 자리. 얼굴과 칼이 함께 잘 보인다
BOX = {'swordsman': ('02-swordsman-8directions-source.png', (500, 100, 1110, 980))}
W, H, TOP, TALL = 1000, 1300, 60, 1180

name = sys.argv[1]; file, box = BOX[name]
a = np.asarray(Image.open(f'art/characters/references/muse/{name}/{file}').convert('RGB').crop(box)).astype(float)
r, g, b = a[..., 0], a[..., 1], a[..., 2]
mag = np.minimum(r, b) - g
al = np.clip((110 - mag) / 80, 0, 1)
lab, n = nd.label(al > .3); size = np.bincount(lab.ravel()); size[0] = 0
al *= nd.binary_dilation(lab == size.argmax(), iterations=2)
over = np.clip(mag - 4, 0, None)
a[..., 0] -= over; a[..., 2] -= over * .85
# 어두운 머리카락과 옷의 가장자리에 남은 붉은 기를 빼낸다. 살빛과 금빛은 밝아서 건드리지 않는다
near = np.clip(1 - nd.distance_transform_edt(al > .5) / 5, 0, 1) * np.clip((120 - a.max(-1)) / 40, 0, 1)
pin = (r > g + 60) & (b > g) ; near = np.maximum(near, pin)
a = a * (1 - near[..., None]) + a[..., 1:2] * np.where(pin[..., None], [1.5, 1.25, .8], [1, 1, 1.12]) * near[..., None]
im = Image.fromarray(np.dstack([a.clip(0, 255), al * 255]).astype('uint8'), 'RGBA').convert('RGBa')
im = im.crop(im.getbbox()); k = TALL / im.height
im = im.resize((round(im.width * k), TALL), Image.LANCZOS).convert('RGBA')
# 어두운 옷의 결이 선택 화면의 어두운 바탕에서도 보이게 살짝 밝힌다
v = np.asarray(im).astype(float); v[..., :3] = 255 * (v[..., :3] / 255) ** .86; im = Image.fromarray(v.astype('uint8'), 'RGBA')
solid = np.asarray(im)[..., 3] > 128; waist = np.where(solid[int(TALL * .32):int(TALL * .42)].any(0))[0].mean()
out = Image.new('RGBA', (W, H)); out.alpha_composite(im, (max(0, min(W - im.width, round(W / 2 - waist))), TOP))
out.save(f'art/characters/select/{name}.webp', quality=90, method=6)
print(im.size, 'waist', waist)
