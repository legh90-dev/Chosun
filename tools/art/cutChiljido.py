"""칠지도 공식 원화(art/characters/references/chiljido.png)에서 칼만 떼어 art/weapons/chiljido.png를 만든다.

원화의 그림은 고치지 않는다. 검은 윤곽선의 바깥을 비우고, 칼 밖으로 번진 청록 기운만 뺀다(기운은 게임에서 따로 그린다).
    python tools/art/cutChiljido.py        Pillow와 numpy가 필요하다
"""
from collections import deque
import numpy as np
from PIL import Image, ImageFilter

image = Image.open('art/characters/references/chiljido.png').convert('RGB')
rgb = np.asarray(image)
light = rgb.astype(float).mean(2)
H, W = light.shape
wall = light < 62
# 기운이 윤곽선을 덮은 곳은 곧은 날의 양 끝을 이어 막는다
for y in range(110, 890):
    for a, b in ((409, 414), (452, 458)):
        edge = light[y, a:b]
        wall[y, a + int(edge.argmin())] = True
        if edge.min() > 62:
            wall[y, a:b] = True
outside = np.zeros((H, W), bool)
# 네 변과 칼머리 고리의 안쪽에서 물을 채운다
queue = deque([(y, x) for x in range(W) for y in (0, H - 1)] + [(y, x) for y in range(H) for x in (0, W - 1)] + [(1100, 432)])
while queue:
    y, x = queue.popleft()
    if y < 0 or x < 0 or y >= H or x >= W or outside[y, x] or wall[y, x]:
        continue
    outside[y, x] = True
    queue.extend(((y + 1, x), (y - 1, x), (y, x + 1), (y, x - 1)))
mask = Image.fromarray((~outside * 255).astype('uint8')).filter(ImageFilter.MedianFilter(5)).filter(ImageFilter.GaussianBlur(0.7))
sword = Image.merge('RGBA', (*image.split(), mask)).crop((352, 40, 512, 1134))
sword.save('art/weapons/chiljido.png', optimize=True)
print(sword.size)
