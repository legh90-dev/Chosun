"""
검객의 원화(갓과 갑옷)를 방향별로 머리, 몸통, 도포 자락, 두 팔, 두 장화, 칼집으로 나눈다. 나눈 층을 관절에 맞춰 움직이는 일은 puppet.js가 한다.
  python tools/art/puppet/layers.py [확인용 그림.png]
원화는 다섯 방향(e se s n ne)이고 480px이다. idle/se와 attack/se_2는 이름과 달리 남서쪽을 본다. 칸마다 가려진 곳이 달라, 부위마다 가장 온전한 칸에서 가져온다.
서쪽과 북서쪽은 동쪽과 북동쪽을 뒤집는다. 여밈이 보이는 앞모습은 뒤집지 않는다.
원화에 그려진 칼은 지우고(무기는 게임이 따로 겹친다), 칼과 팔에 가려져 있던 옷은 둘레의 색으로 메운다.
입력: art/characters/references/muse/swordsman-armor   출력: art/characters/puppet/swordsman.webp, tools/art/puppet/swordsman.json(관절의 자리)
필요한 것: numpy, Pillow, scipy
"""
import json, sys
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd

SRC = 'art/characters/references/muse/swordsman-armor'
DIRS = ['e', 'se', 's', 'sw', 'w', 'nw', 'n', 'ne']
PARTS = ['head', 'torso', 'skirt', 'armR', 'armL', 'bootR', 'bootL', 'sash', 'padR', 'padL', 'tassel']  # sash는 허리에 찬 칼집
N = 512


def mask(poly):
    im = Image.new('L', (N * 2, N * 2)); ImageDraw.Draw(im).polygon([(x * 2, y * 2) for x, y in poly], fill=255)
    return np.array(im.resize((N, N), Image.BOX)) > 127


CLOTH = np.array([24, 26, 46.])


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


def src(a,d,i,dx=0,dy=0):
    f=Image.open(f'{SRC}/{a}/{d}_{i}.png').convert('RGBA').resize((720,720),Image.LANCZOS)
    c=Image.new('RGBA',(N,N));c.paste(f,(round(-76+dx),round(-142.5+dy)));return np.array(c).astype(float)
ROW=np.arange(N)[:,None]*np.ones((1,N));Z=np.zeros((N,N,4),'uint8')
def piece(im,poly):return cut(im[...,:3],im[...,3],(im[...,3]>20)&mask(poly))
def shift(im,dx,dy=0):
    f=Image.new('RGBA',(N,N));f.paste(Image.fromarray(im),(round(dx),round(dy)));return np.array(f)
def column(rgb,known,hole):
    """주름이 세로로 이어지도록 구멍을 위아래의 색으로 잇는다"""
    r=rgb.copy();ys=np.arange(N)
    for x in np.where(hole.any(0))[0]:
        k=np.where(known[:,x])[0]
        if len(k)<4:continue
        h=np.where(hole[:,x])[0]
        # 금박이나 깊은 그늘이 길게 늘어지지 않도록 가까운 열여섯 점의 가운데 값을 쓴다
        for c in range(3):
            v=rgb[k,x,c];m=nd.median_filter(v,25,mode='nearest');r[h,x,c]=np.interp(h,k,m)
    dark=np.array([25,28,50.]);lum=r.mean(-1,keepdims=True);r=np.where(hole[...,None]&(lum<22),r*.35+dark*.65,r)
    s=nd.gaussian_filter(r,(3,2.2,0));g=nd.gaussian_filter(np.random.default_rng(3).normal(0,1,hole.shape),(6,.9))*16
    r[hole]=np.clip(s[hole]+g[hole][:,None],0,255);return r
def torso(top,belt,poly,bad,y=183,white=None):
    t=mask(poly);disk=np.hypot(*np.mgrid[-9:10,-9:10])<=9
    t=(nd.binary_opening(t,disk)|(t&(ROW<118))|(t&(ROW>200)))
    M=np.where((ROW<y)[...,None],top,belt);B=np.zeros((N,N),bool)
    for p in bad:B|=mask(p)
    B=nd.binary_dilation(B,iterations=1)
    if white:B&=~mask(white)
    known=t&(M[...,3]>200)&~B;r=fill(M[...,:3],known,t);return cut(r,np.where(t,255,0).astype(float),t,t)
def widen(im,k,cx):
    """옆모습의 도포는 좁아 크게 내디디면 모자란다. 허리는 그대로 두고 밑단으로 갈수록 넓힌다"""
    f=1+(k-1)*np.clip((ROW-214)/150,0,1)**.8;X=np.arange(N)[None,:]*np.ones((N,1));sx=cx+(X-cx)/f
    a=im[...,3:]/255.;pm=np.dstack([im[...,:3]*a,im[...,3]]).astype(float)
    g=np.dstack([nd.map_coordinates(pm[...,c],[ROW,sx],order=1) for c in range(4)]);return np.dstack([g[...,:3]/np.maximum(g[...,3:]/255,1e-3),g[...,3]]).clip(0,255).astype('uint8')
def skirt(im,sil,bad,y=207,boots=()):
    s=mask(sil)&(ROW>=y);seen=(im[...,3]>20)&s;B=np.zeros((N,N),bool)
    for p in bad:B|=p if isinstance(p,np.ndarray) else mask(p)
    for p in boots:seen&=~mask(p)
    hole=(B&s);keep=seen&~B;want=keep|hole
    want=nd.binary_opening(want,iterations=1);lab,n=nd.label(want);want=lab==np.bincount(lab.ravel())[1:].argmax()+1
    known=keep&(im[...,3]>200)&~nd.binary_dilation(B,iterations=2)
    hl=want&~known&(nd.binary_dilation(B,iterations=3)|(im[...,3]<=200)&B)
    r=column(im[...,:3],known&~nd.binary_dilation((im[...,0]>1.5*im[...,1])&(im[...,0]>1.3*im[...,2])&(im[...,0]>42),iterations=2),hl);a=np.where(hl,255,im[...,3]);return cut(r,a,want,want)
def aslant(im,cx,to,turn=7,hem=.9):
    """남쪽의 치마를 남서쪽에서 본 모양으로 바꾼다. 앞판을 보는 쪽으로 옮기고 밑단을 조금 좁힌다. 여러 칸을 기우면 색과 무늬가 어긋나므로 온전한 한 장만 쓴다"""
    g=np.clip((ROW-214)/150,0,1);X=np.arange(N)[None,:]*np.ones((N,1));u=(X-to)/(1+(hem-1)*g);half=42+50*g
    sx=cx+u+turn*np.clip(1-(u/half)**2,0,1)*np.clip((ROW-206)/40,0,1)
    a=im[...,3:]/255.;pm=np.dstack([im[...,:3]*a,im[...,3]]).astype(float)
    o=np.dstack([nd.map_coordinates(pm[...,c],[ROW,sx],order=1) for c in range(4)]);return np.dstack([o[...,:3]/np.maximum(o[...,3:]/255,1e-3),o[...,3]]).clip(0,255).astype('uint8')
R={}
red=lambda im:(im[...,0]>1.5*im[...,1])&(im[...,0]>1.3*im[...,2])&(im[...,0]>42)&(im[...,3]>60)
disk=lambda r:np.hypot(*np.mgrid[-r:r+1,-r:r+1])<=r
def big(m):
    lab,n=nd.label(m);return lab==np.bincount(lab.ravel())[1:].argmax()+1
def dangle(im,poly,bead=True):
    """붉은 술과 구슬만 골라낸다"""
    m=mask(poly);k=red(im)|(im[...,:3].mean(-1)>125)&bead;k=big(nd.binary_closing(m&k,disk(2)))
    return nd.binary_dilation(k)&m
def tassel(im,poly,bead=True):return cut(im[...,:3],im[...,3],dangle(im,poly,bead))
def case(im,poly):
    """칼집. 겹쳐 있던 붉은 천과 옷자락을 덜어 낸다"""
    k=mask(poly)&(im[...,3]>60)&~nd.binary_dilation(red(im));return cut(im[...,:3],im[...,3],big(nd.binary_opening(k,disk(3))))
def patch(im,other,polys):
    """가려진 자리를 같은 옷의 다른 칸에서 가져온다"""
    m=np.zeros((N,N),bool)
    for q in polys:m|=mask(q)
    m&=(other[...,3]>200);w=nd.gaussian_filter(m.astype(float),1.2)[...,None]*m[...,None];o=im.copy();o[...,:3]=im[...,:3]*(1-w)+other[...,:3]*w;o[...,3]=np.where(m,255,im[...,3]);return o
U=lambda im:im.astype('uint8')
mv=lambda im,dx,dy=0:shift(U(im),dx,dy).astype(float)
F=lambda q:[N-1-q[0],q[1]]
def solid(im,poly,bad=()):
    """한 부위. bad는 다른 부위에 가려져 메울 곳"""
    w=mask(poly);B=np.zeros((N,N),bool)
    for q in bad:B|=mask(q)
    k=w&(im[...,3]>200)&~B;h=w&B;keep=(w&(im[...,3]>20)&~B)|h
    r=fill(im[...,:3],k,w,.35);a=np.where(h,255,im[...,3]);return cut(r,a,keep,keep)
def tall(b,y0=413,y1=436,top=366):
    """정강이 가리개를 무릎 쪽으로 늘린다. 다리를 뒤로 차면 치마 밖으로 보인다"""
    y=np.arange(N);sy=np.where(y<y1,y0+(y-top)*(y1-y0)/(y1-top),y).clip(0,N-1).astype(int);o=b[sy].copy();o[y<top]=0;return o
def arm(im,poly,pad,sh,el,ha,blade):
    inner=nd.binary_erosion(mask(pad),iterations=3);a=solid(im,poly,[pad]);return dict(arm=a,pad=piece(im,pad),src=dict(sh=sh,el=el,ha=ha,blade=blade),at=sh)
def mir(a):
    f={k:(F(v) if k!='blade' else [-v[0],v[1]]) for k,v in a['src'].items()};return dict(arm=a['arm'][:,::-1].copy(),pad=a['pad'][:,::-1].copy(),src=f,at=F(a['at']))
s0,sw0,e0,n0,ne0=[src('idle',d,0) for d in('s','se','e','n','ne')]
s2=src('attack','s',2);e2=src('attack','e',2);w2=src('walk','se',2);w1=src('walk','se',1);w7=src('walk','se',7)
# ---------- 팔과 어깨 갑옷 ----------
AS=arm(s0,[(246,136),(247,160),(244,190),(240,208),(231,222),(228,258),(226,291),(202,291),(202,255),(204,215),(203,195),(209,170),(214,150),(222,136),(234,130)],
 [(250,114),(252,128),(247,142),(239,162),(228,187),(203,181),(210,150),(217,124),(232,115)],[238,140],[215,207],[212,272],[-.85,.45])
def fist(a,im,wrist,dx,dy):
    """펴진 손을 주먹 쥔 손으로 바꾼다"""
    h=mv(im,dx,dy);m=mask([(200,wrist),(234,wrist),(234,296),(196,296)]);f=m&(h[...,3]>40)&mask([(198,wrist),(228,wrist),(229,294),(200,294)])
    b=a['arm'].astype(float);b[m]=0;b[f]=h[f];a['arm']=b.clip(0,255).astype('uint8');return a
AS=fist(AS,e0,260,-82,-4)
AN=arm(n0,[(318,132),(334,128),(347,150),(356,185),(358,212),(355,262),(350,291),(330,291),(333,262),(335,222),(325,205),(320,180),(317,150)],
 [(311,114),(330,116),(348,128),(355,150),(359,181),(341,184),(328,160),(317,138)],[328,140],[345,208],[341,272],[.85,.45])
AQ=arm(ne0,[(266,132),(269,150),(264,185),(258,205),(244,222),(243,252),(236,262),(232,291),(211,291),(213,262),(221,250),(221,220),(221,200),(226,180),(232,150),(245,132)],
 [(262,113),(273,120),(272,138),(264,160),(253,186),(222,183),(221,160),(227,142),(228,126),(243,115)],[250,140],[239,207],[223,272],[-.85,.45])
AE=arm(e0,[(256,132),(290,132),(297,160),(295,200),(289,222),(298,262),(307,275),(305,293),(285,293),(282,268),(268,240),(255,222),(249,205),(249,170),(252,145)],
 [(256,111),(284,112),(300,128),(303,150),(297,184),(248,184),(244,160),(245,140),(249,124)],[274,140],[272,208],[294,274],[.85,.45])
PW=(piece(sw0,[(299,111),(322,110),(346,126),(358,155),(360,180),(330,182),(317,160),(306,142),(299,128)]),[322,140])
SB=[(310,214),(330,210),(346,245),(372,300),(424,402),(424,420),(410,420),(352,312),(330,268)]
scB=case(mv(s2,-8,2),SB)
scN=case(n0,[(225,254),(240,251),(256,300),(277,380),(274,394),(261,391),(233,310)])
scNE=case(ne0,[(233,254),(246,250),(264,300),(312,382),(303,392),(289,374),(251,312)])
def add(d,parts,arms,sash,at,over,tassel,J,shoe=None):
    neck,waist,r,l=J;f=lambda *q:dict(zip(('sh','hip','kn','an'),q))
    for k,a in arms.items():parts[f'arm{k}']=a['arm'];parts[f'pad{k}']=a['pad']
    for k in('bootR','bootL'):parts[k]=tall(parts[k])
    parts['sash']=sash
    R[d]=dict(parts=parts,spec=dict(src={k:a['src'] for k,a in arms.items()},pad={k:a['at'] for k,a in arms.items()},sash=dict(at=at,over=over),tassel=tassel,shoeSrc=shoe,neck=neck,waist=waist,R=f(*r),L=f(*l)))
def withpad(a,p):return dict(a,pad=p[0],at=p[1])
# ---------- 남 ----------
hs=[(222,58),(262,56),(262,18),(306,18),(306,56),(346,58),(346,80),(307,84),(305,97),(298,106),(290,113),(279,113),(270,104),(264,96),(261,84),(222,82)]
T=[(246,130),(258,116),(268,104),(300,104),(308,116),(322,130),(324,150),(324,175),(322,198),(323,217),(246,217),(247,198),(245,175),(246,150)]
k2=mv(s2,-8,2);tas=[(242,262),(258,262),(261,321),(239,321)]
S_=[(247,207),(324,207),(338,250),(352,300),(378,385),(374,412),(188,412),(193,385),(222,300),(240,250)]
bR=[(224,400),(258,400),(256,440),(252,480),(204,480),(208,450),(226,438)];bL=[(312,400),(342,400),(340,440),(352,460),(352,480),(314,480),(314,440)]
lg=[(232,402),(262,402),(262,425),(232,425)],[(332,400),(366,404),(366,425),(330,425)]
add('s',dict(head=piece(s0,hs),torso=torso(s0,mv(s2,-13,2),T,[[(258,182),(274,182),(282,200),(262,200)],hs],y=186),skirt=skirt(k2,S_,[SB,nd.binary_dilation(dangle(k2,tas),iterations=3)],boots=lg),bootR=piece(s0,bR),bootL=piece(s0,bL),tassel=tassel(k2,tas)),
 dict(R=AS,L=mir(AS)),scB,[322,232],True,[250,262],([284,114],[284,214],[[238,140],[264,250],[246,352],[238,446]],[[330,140],[306,250],[322,352],[328,446]]))
# ---------- 남동 ----------
hse=[(226,60),(266,54),(266,18),(308,18),(308,54),(347,64),(347,84),(307,82),(307,100),(301,108),(290,113),(280,104),(270,96),(262,100),(262,82),(226,78)]
T=[(252,130),(262,114),(270,104),(300,108),(308,118),(320,130),(323,150),(324,200),(325,217),(246,217),(247,200),(250,165)]
k1=mv(w1,0,-5);tas=[(261,268),(279,268),(281,318),(259,318)]
S_=[(246,208),(326,208),(330,262),(340,330),(351,395),(346,412),(222,412),(226,380),(231,300),(238,240)]
bo=[(288,400),(326,400),(322,440),(358,455),(358,480),(292,480),(293,440)]
add('se',dict(head=piece(w2,hse),torso=torso(w2,mv(s2,-11,2),T,[hse,[(240,126),(258,126),(262,168),(240,168)],[(252,146),(276,146),(280,154),(252,154)]],y=152),
 skirt=widen(skSE:=skirt(k1,S_,[[(236,198),(348,198),(348,238),(318,240),(298,224),(236,212)],nd.binary_dilation(dangle(k1,tas),iterations=3)],boots=[[(266,386),(316,386),(300,412),(262,412)]]),1.25,284),bootR=piece(w7,bo),bootL=piece(w7,bo),tassel=tassel(k1,tas)),
 dict(R=withpad(AS,(PW[0][:,::-1].copy(),F(PW[1]))),L=mir(AS)),scB,[326,242],False,[270,268],([286,114],[286,214],[[244,142],[268,250],[254,352],[242,446]],[[324,142],[302,246],[314,345],[322,432]]),{q:dict(kn=[308,350],an=[306,446]) for q in'RL'})
# ---------- 남서 ----------
hw=[(220,58),(258,54),(258,18),(300,18),(302,50),(341,48),(341,70),(306,80),(308,99),(303,106),(293,100),(287,113),(272,113),(262,98),(257,84),(220,82)]
T=[(244,130),(256,116),(266,106),(296,100),(304,112),(315,126),(319,150),(318,200),(316,217),(238,217),(240,196),(240,165)]
tas=[(277,262),(294,262),(297,316),(275,316)]
S_=[(238,206),(318,206),(328,235),(334,262),(348,310),(367,385),(360,412),(203,412),(208,380),(222,320),(231,262)]
bR=[(238,400),(272,400),(270,464),(208,464),(210,446),(240,436)];bL=[(300,400),(334,400),(332,440),(334,480),(292,480),(294,456),(306,440)]
add('sw',dict(head=piece(sw0,hw),torso=torso(sw0,mv(s2,-20,2),T,[hw,[(236,176),(250,176),(262,190),(236,190)]],y=183),skirt=aslant(R['s']['parts']['skirt'],284,279),bootR=piece(sw0,bR),bootL=piece(sw0,bL),tassel=shift(R['s']['parts']['tassel'],-9)),
 dict(R=AS,L=withpad(mir(AS),PW)),scB,[316,236],True,[241,262],([284,114],[279,214],[[240,142],[264,248],[256,350],[252,438]],[[324,141],[300,250],[314,352],[316,448]]))
# ---------- 동 ----------
he=[(222,58),(264,54),(264,18),(310,18),(310,54),(346,62),(346,80),(317,82),(315,100),(307,111),(297,109),(290,99),(270,99),(262,120),(256,120),(262,82),(222,78)]
T=[(256,126),(266,104),(290,102),(304,128),(314,150),(318,180),(320,217),(252,217),(252,190),(250,150)]
tas=[(311,268),(326,268),(328,320),(311,320)]
S_=[(250,206),(322,206),(326,240),(326,300),(330,400),(324,412),(221,412),(226,390),(236,300),(244,240)]
be=[(255,402),(292,402),(288,440),(325,458),(325,480),(256,480)]
add('e',dict(head=piece(e0,he),torso=torso(patch(e0,mv(ne0,-12),[[(256,124),(300,124),(304,182),(252,182)]]),mv(e2,17,2),T,[he,[(240,104),(262,104),(254,181),(240,181)]],y=180),
 skirt=widen(skirt(patch(patch(e0,mv(e2,17,2),[[(250,200),(300,206),(312,270),(310,298),(278,298),(258,245)]]),mv(e0,8,-62),[[(248,226),(277,230),(285,262),(264,284),(244,284)]]),S_,[nd.binary_dilation(dangle(e0,tas),iterations=3)]),1.38,284),bootR=piece(e0,be),bootL=piece(e0,be),tassel=tassel(e0,tas)),
 dict(R=AE,L=AE),shift(scNE,22,4),[262,262],False,[318,268],([283,108],[286,214],[[274,140],[272,250],[270,350],[270,440]],[[292,140],[290,246],[288,345],[288,424]]),{q:dict(kn=[274,350],an=[272,446]) for q in'RL'})
# ---------- 북 ----------
hn=[(224,58),(266,50),(266,18),(306,18),(306,50),(346,58),(346,78),(306,82),(304,98),(299,100),(299,120),(277,120),(275,100),(266,98),(264,82),(224,80)]
T=[(248,128),(266,114),(272,100),(300,100),(306,114),(322,128),(322,150),(318,185),(319,219),(247,219),(248,185),(248,150)]
tas=[(238,234),(266,234),(266,312),(244,312)]
S_=[(246,214),(319,214),(328,262),(340,320),(363,400),(358,416),(203,416),(210,380),(226,310),(240,250)]
bL=[(228,412),(262,412),(256,440),(254,480),(206,480),(210,452),(232,440)];bR=[(306,412),(340,412),(336,440),(346,460),(346,480),(312,480),(314,440)]
add('n',dict(head=piece(n0,hn),torso=torso(n0,n0,T,[hn]),skirt=skirt(n0,S_,[[(221,236),(241,236),(256,290),(279,380),(275,397),(259,392),(231,308)],[(224,214),(245,214),(243,264),(226,264)],nd.binary_dilation(dangle(n0,tas),iterations=3)],y=214,boots=[bL,bR]),bootR=piece(n0,bR),bootL=piece(n0,bL),tassel=tassel(n0,tas,False)),
 dict(R=AN,L=mir(AN)),scN,[233,262],False,[254,236],([286,112],[284,214],[[328,140],[302,250],[318,352],[326,446]],[[242,140],[268,250],[248,352],[242,446]]))
# ---------- 북동 ----------
hq=[(222,58),(262,50),(262,18),(304,18),(306,50),(346,58),(346,76),(306,84),(305,122),(292,127),(287,97),(272,98),(262,104),(260,82),(222,78)]
T=[(256,130),(270,110),(276,97),(292,96),(304,116),(320,126),(324,150),(320,185),(318,219),(250,219),(252,190),(254,150)]
tas=[(240,238),(280,238),(280,313),(252,313)]
S_=[(248,214),(315,214),(320,240),(325,275),(333,305),(342,330),(355,400),(350,414),(222,414),(213,405),(222,300),(238,262)]
bL=[(234,412),(264,412),(260,440),(260,480),(205,480),(208,452),(236,440)];bR=[(304,412),(332,412),(330,440),(332,478),(302,478),(304,440)]
add('ne',dict(head=piece(ne0,hq),torso=torso(patch(ne0,mv(n0,3),[[(253,124),(274,124),(272,190),(266,200),(253,200)]]),ne0,T,[hq,[(246,110),(274,110),(274,124),(253,126),(253,192),(246,192)]]),
 skirt=widen(skirt(ne0,S_,[[(230,244),(247,248),(266,300),(315,382),(306,395),(288,378),(248,312),(230,270)],[(212,214),(245,214),(242,264),(234,294),(212,294)],nd.binary_dilation(dangle(ne0,tas),iterations=3)],y=214,boots=[bL,bR]),1.2,284),bootR=piece(ne0,bR),bootL=piece(ne0,bL),tassel=tassel(ne0,tas,False)),
 dict(R=AN,L=AQ),scNE,[238,258],False,[262,240],([282,112],[284,214],[[324,142],[298,250],[310,352],[316,446]],[[250,140],[270,246],[254,350],[248,446]]))
# 서쪽 둘은 앞모습의 여밈이 보이지 않아 뒤집어 쓰고, 칼집만 왼쪽 허리에 새로 찬다
SW=dict(R='L',L='R')
def flip(d,f,at):
    p,s=R[f]['parts'],R[f]['spec'];J_=lambda j:{k:(F(v) if k!='blade' else [-v[0],v[1]]) for k,v in j.items()}
    name=lambda k:k[:-1]+SW[k[-1]] if k[-1] in SW else k
    q={name(k):v[:,::-1].copy() for k,v in p.items() if k!='sash'};q['sash']=shift(scB,at[0]-322,at[1]-232)
    t=dict(neck=F(s['neck']),waist=F(s['waist']),R=J_(s['L']),L=J_(s['R']),src={SW[k]:J_(v) for k,v in s['src'].items()},pad={SW[k]:F(v) for k,v in s['pad'].items()},tassel=F(s['tassel']),sash=dict(at=at,over=True),shoeSrc=s['shoeSrc'] and {SW[k]:J_(v) for k,v in s['shoeSrc'].items()})
    R[d]=dict(parts=q,spec=t)
flip('w','e',[254,240]);flip('nw','ne',[266,240])
sheet=Image.new('RGBA',(N*len(PARTS),N*8));spec={}
for j,d in enumerate(DIRS):
    for i,p in enumerate(PARTS):sheet.paste(Image.fromarray(R[d]['parts'][p]),(i*N,j*N))
    spec[d]=R[d]['spec']
sheet.save('art/characters/puppet/swordsman.webp',quality=95,method=4,exact=False)
open('tools/art/puppet/swordsman.json','w').write('{\n'+',\n'.join(f'  "{d}": {json.dumps(s)}' for d,s in spec.items())+'\n}\n')
if len(sys.argv)>1:
    lut=[min(255,int(262*(v/255)**.6)) for v in range(256)]*3+list(range(256))
    o=Image.new('RGB',(len(PARTS)*190,5*420),(120,150,110))
    for j,d in enumerate(('s','sw','se','e','n') if sys.argv[2:]!=['b'] else ('ne','nw','w','n','e')):
        for i,p in enumerate(PARTS):
            im=Image.fromarray(R[d]['parts'][p]).point(lut).crop((190,15,400,485)).resize((190,425),3);o.paste(im,(i*190,j*420),im)
    o.save(sys.argv[1])
