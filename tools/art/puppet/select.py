"""
선택 화면의 검객 전신(art/characters/select/swordsman.webp, 1000x1300)을 네 배로 되살린 원화(upscale.py)에서 만든다.
  python tools/art/puppet/select.py        필요한 것: numpy, Pillow, scipy
얼굴, 갓, 옷, 칼집의 모양은 고치지 않는다. 승인된 체격(puppet.js의 FRAME_UP)에 맞춰 어깨와 가슴만 옆으로 넓히고, 어두운 결을 밝힌다.
"""
import numpy as np
from PIL import Image
from scipy import ndimage as nd

W, H, TOP, TALL = 1000, 1300, 60, 1180
# 키에서 차지하는 높이(0은 갓 꼭대기, 1은 발끝)와 그 높이에서 옆으로 넓히는 배율. 머리는 그대로 두고 허리 아래로 가며 원화로 돌아온다
BROAD = [(0, 1), (.172, 1), (.235, 1.29), (.35, 1.27), (.43, 1.13), (.52, 1.05), (.62, 1), (1, 1)]
im = Image.open('art/characters/select/swordsman-x4.png').convert('RGBA'); im = im.crop(im.getchannel('A').point(lambda v: 255 * (v > 60)).getbbox())
k = TALL / im.height; v = np.asarray(im).astype(float)
# 목을 지나는 세로줄을 가운데로 삼아 캔버스에 놓으며 넓힌다
head = np.where(v[int(im.height * .12):int(im.height * .17), :, 3].max(0) > 128)[0]; mid = (head[0] + head[-1]) / 2
y, x = np.mgrid[0:H, 0:W].astype(float)
wide = nd.gaussian_filter1d(np.interp(np.arange(H), [TOP + p * TALL for p, _ in BROAD], [q for _, q in BROAD]), 14)
at = [(y - TOP) / k, (x - W / 2) / (wide[:, None] * k) + mid]
pre = np.dstack([v[..., :3] * v[..., 3:] / 255, v[..., 3]])
pre = np.dstack([nd.map_coordinates(pre[..., n], at, order=3, cval=0) for n in range(4)])
al = pre[..., 3].clip(0, 255); rgb = pre[..., :3] / np.maximum(al[..., None], 1) * 255
# 어두운 옷의 결이 선택 화면의 어두운 바탕에서도 보이게 밝힌다
rgb = 255 * (rgb.clip(0, 255) / 255) ** .78
out = Image.fromarray(np.dstack([rgb, al]).clip(0, 255).astype('uint8'), 'RGBA')
out.save('art/characters/select/swordsman.webp', quality=92, method=6)
print(out.getbbox())
