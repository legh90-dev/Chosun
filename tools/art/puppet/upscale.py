"""
검객의 남쪽 대기 원화를 네 배로 키우며 흐려진 결을 되살린다. 결과는 art/characters/select/swordsman-x4.png이고 select.py가 쓴다.
  python tools/art/puppet/upscale.py <RealESRGAN_x4plus.pth>        필요한 것: numpy, Pillow, scipy, onnx, onnxruntime
가중치: https://github.com/xinntao/Real-ESRGAN 의 v0.1.0 배포본(BSD 3-Clause). 저장소에는 넣지 않는다.
새 디자인을 그리지 않는다. 키운 그림을 도로 줄이면 원화와 같은 색과 모양이 되도록 차이를 되돌려 맞춘다.
"""
import collections, hashlib, pickle, sys, zipfile
import numpy as np, onnxruntime as ort
from onnx import helper as h, numpy_helper as nh, TensorProto as T
from PIL import Image
from scipy import ndimage as nd

assert hashlib.sha256(open(sys.argv[1], 'rb').read()).hexdigest() == '4fa0d38905f75ac06eb49a7951b426670021be3018265fd191d2125df9d682f1', '다른 가중치다'
z = zipfile.ZipFile(sys.argv[1]); root = z.namelist()[0].split('/')[0]

class Weights(pickle.Unpickler):
    """숫자만 읽는다. 파일 안의 다른 것은 실행하지 않는다"""
    def find_class(self, m, n):
        if (m, n) == ('collections', 'OrderedDict'): return collections.OrderedDict
        if (m, n) == ('torch', 'FloatStorage'): return n
        if (m, n) == ('torch._utils', '_rebuild_tensor_v2'):
            return lambda st, off, size, *a: np.frombuffer(z.read(f'{root}/data/{st[2]}'), '<f4')[off:off + int(np.prod(size))].reshape(size)
        raise pickle.UnpicklingError(f'{m}.{n}')
    def persistent_load(self, p): return p
W = Weights(z.open(f'{root}/data.pkl')).load()['params_ema']

# ---------- 그물(RRDBNet, 23벌) ----------
nodes, init = [], [nh.from_array(np.array([1, 1, 2, 2], 'f4'), 'two'), nh.from_array(np.array(.2, 'f4'), 'fifth')]
def op(kind, i, **a):
    o = f't{len(nodes)}'; nodes.append(h.make_node(kind, i, [o], **a)); return o
def conv(x, n):
    for s in ('weight', 'bias'): init.append(nh.from_array(W[f'{n}.{s}'], f'{n}.{s}'))
    return op('Conv', [x, n + '.weight', n + '.bias'], pads=[1] * 4)
def lrelu(x): return op('LeakyRelu', [x], alpha=.2)
first = b = conv('x', 'conv_first')
for i in range(23):
    r = b
    for j in (1, 2, 3):
        q = [b]
        for k in range(1, 5): q.append(lrelu(conv(op('Concat', q, axis=1), f'body.{i}.rdb{j}.conv{k}')))
        b = op('Add', [b, op('Mul', [conv(op('Concat', q, axis=1), f'body.{i}.rdb{j}.conv5'), 'fifth'])])
    b = op('Add', [r, op('Mul', [b, 'fifth'])])
b = op('Add', [first, conv(b, 'conv_body')])
for u in ('conv_up1', 'conv_up2'): b = lrelu(conv(op('Resize', [b, '', 'two'], mode='nearest', nearest_mode='floor', coordinate_transformation_mode='asymmetric'), u))
y = conv(lrelu(conv(b, 'conv_hr')), 'conv_last')
v = lambda n: h.make_tensor_value_info(n, T.FLOAT, [1, 3, None, None])
model = h.make_model(h.make_graph(nodes, 'rrdb', [v('x')], [v(y)], init), opset_imports=[h.make_opsetid('', 17)]); model.ir_version = 9
net = ort.InferenceSession(model.SerializeToString())
def four(a):
    a = np.pad(a, ((12, 12), (12, 12), (0, 0)), mode='edge')
    return net.run(None, {'x': a.transpose(2, 0, 1)[None].astype('f4')})[0][0].transpose(1, 2, 0)[48:-48, 48:-48]
def size(a, w, h): return np.dstack([np.asarray(Image.fromarray(a[..., n].astype('f4')).resize((w, h), Image.BICUBIC)) for n in range(a.shape[2])])

# ---------- 원화 ----------
im = Image.open('art/characters/references/muse/swordsman-armor/idle/s_0.png').convert('RGBA'); x0, y0, x1, y1 = im.getbbox()
a = np.asarray(im.crop((x0 - 4, y0 - 4, x1 + 4, y1 + 4))) / 255.; al, rgb = a[..., 3], a[..., :3].copy()
# 바탕과 맞닿은 두 화소의 보랏빛을 옷의 남색 쪽으로 돌린다
rim = np.clip(1 - (nd.distance_transform_edt(al > .5) - 1) / 2, 0, 1); over = np.clip(rgb[..., 0] - rgb[..., 1] - .016, 0, None) * (rgb[..., 2] > rgb[..., 1]) * rim
rgb[..., 0] -= over; rgb[..., 2] -= over * .4
# 투명한 곳은 가장 가까운 옷의 색으로 채워 테가 생기지 않게 한다
rgb = rgb[tuple(nd.distance_transform_edt(al < .9, return_distances=False, return_indices=True))]
H, L = rgb.shape[:2]
# 여러 번 눌린 그림의 모눈 자국을 무늬로 읽지 않도록 조금 고른 것과 반씩 섞는다
big = (four(rgb) + four(np.dstack([nd.gaussian_filter(rgb[..., n], .5) for n in range(3)]))) / 2
for _ in range(3): big = big + size(rgb - size(big, L, H), L * 4, H * 4) * .6
# 윤곽은 계단이 지지 않게 부드럽게 키운 뒤 다시 좁힌다
edge = nd.gaussian_filter(size(al[..., None], L * 4, H * 4)[..., 0], 2.6)
edge = np.clip((edge - .5) * 3.2 + .5, 0, 1)
Image.fromarray((np.dstack([big, edge]).clip(0, 1) * 255).round().astype('uint8'), 'RGBA').save('art/characters/select/swordsman-x4.png', optimize=True)
print(big.shape)
