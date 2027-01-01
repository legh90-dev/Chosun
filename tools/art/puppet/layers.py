"""
검객의 원화(갓과 도포)를 방향별로 머리, 몸통, 도포 자락, 두 팔, 두 장화, 칼집으로 나눈다. 나눈 층을 관절에 맞춰 움직이는 일은 puppet.js가 한다.
  python tools/art/puppet/layers.py [확인용 그림.png]
원화는 다섯 방향(e se s n ne)이고 480px이다. idle/se와 attack/se_2는 이름과 달리 남서쪽을 본다. 칸마다 가려진 곳이 달라, 부위마다 가장 온전한 칸에서 가져온다.
서쪽과 북서쪽은 동쪽과 북동쪽을 뒤집는다. 여밈이 보이는 앞모습은 뒤집지 않는다.
원화에 그려진 칼은 지우고(무기는 게임이 따로 겹친다), 칼과 팔에 가려져 있던 옷은 둘레의 색으로 메운다.
입력: art/characters/references/muse/swordsman-dopo   출력: art/characters/puppet/swordsman.webp, tools/art/puppet/swordsman.json(관절의 자리)
필요한 것: numpy, Pillow, scipy
"""
import json, sys
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd

SRC = 'art/characters/references/muse/swordsman-dopo'
DIRS = ['e', 'se', 's', 'sw', 'w', 'nw', 'n', 'ne']
PARTS = ['head', 'torso', 'skirt', 'armR', 'armL', 'bootR', 'bootL', 'sash']  # sash는 허리에 찬 칼집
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
    for p in bad:B|=mask(p)
    for p in boots:seen&=~mask(p)
    hole=(B&s);keep=seen&~B;want=keep|hole
    want=nd.binary_opening(want,iterations=1);lab,n=nd.label(want);want=lab==np.bincount(lab.ravel())[1:].argmax()+1
    known=keep&(im[...,3]>200)&~nd.binary_dilation(B,iterations=2)
    hl=want&~known&(nd.binary_dilation(B,iterations=3)|(im[...,3]<=200)&B)
    r=column(im[...,:3],known,hl);a=np.where(hl,255,im[...,3]);return cut(r,a,want,want)
R={}
# ---------- 팔 ----------
AS=([(232,128),(246,128),(251,150),(249,175),(247,195),(243,215),(240,235),(235,250),(233,262),(235,275),(235,297),(212,297),(212,262),(213,245),(207,218),(211,195),(217,165),(226,140)],dict(sh=[238,142],el=[226,208],ha=[224,278],blade=[-.85,.45]))
AE=([(308,128),(318,123),(327,135),(334,165),(341,195),(343,220),(342,240),(346,262),(347,280),(341,299),(326,299),(326,270),(318,250),(308,232),(303,215),(302,180),(302,150),(304,135)],dict(sh=[315,142],el=[324,210],ha=[335,280],blade=[.85,.45]))
AN=([(326,132),(340,129),(351,160),(360,195),(360,220),(354,240),(355,265),(351,282),(340,298),(332,285),(333,262),(330,240),(322,222),(320,195),(318,170),(320,145)],dict(sh=[332,142],el=[341,210],ha=[342,280],blade=[.85,.45]))
s0,n0,ne0=src('idle','s',0),src('idle','n',0),src('idle','ne',0)
def arms(im,A,own='R'):
    a=piece(im,A[0]);b=a[:,::-1].copy();f=lambda q:[N-1-q[0],q[1]]
    m={k:(f(v) if k!='blade' else [-v[0],v[1]]) for k,v in A[1].items()}
    other='L' if own=='R' else 'R';return {f'arm{own}':a,f'arm{other}':b},{own:A[1],other:m}
# ---------- 허리띠와 칼집 ----------
sw0,sw2=src('idle','se',0),src('attack','se',2,28)
SB=[(287,232),(299,226),(324,246),(334,262),(393,330),(385,346),(377,343),(318,282),(300,256)]
scB=piece(sw2,SB)
se5=src('attack','se',5);scS=piece(se5,[(325,262),(332,257),(350,272),(383,332),(375,344),(366,338),(338,290)])
scNE=piece(ne0,[(236,262),(244,255),(245,285),(196,347),(181,339),(184,326)]);scN=piece(n0,[(234,262),(242,250),(243,280),(200,350),(187,345),(190,328)])
def add(d,parts,src_,joints,sash,at,over,shoe=None,**k):
    R[d]=dict(parts=parts,spec=dict(src=src_,sash=dict(at=at,over=over),shoeSrc=shoe,**joints))
def J(neck,waist,r,l):
    f=lambda q:dict(zip(('sh','hip','kn','an'),q));return dict(neck=neck,waist=waist,R=f(r),L=f(l))
# ---------- 남서 ----------
head=[(222,60),(258,56),(258,20),(302,20),(304,55),(342,62),(342,80),(305,84),(304,97),(298,103),(291,110),(287,117),(276,121),(270,113),(262,101),(260,84),(225,88)]
bR=[(231,403),(238,411),(276,411),(272,475),(205,475),(205,440),(232,430)];bL=[(300,411),(330,409),(332,397),(348,395),(346,420),(342,482),(302,482),(306,440)]
white=[(255,100),(307,96),(307,112),(262,172),(254,172)]
T=[(243,136),(262,122),(270,110),(288,104),(300,98),(307,110),(336,128),(332,150),(324,180),(318,196),(318,218),(250,218),(250,195),(246,170)]
a,js=arms(s0,AS)
skSW=skirt(sw2,[(244,206),(318,206),(333,250),(350,320),(370,398),(370,412),(200,412),(204,394),(236,262)],[[(286,226),(304,222),(330,240),(345,270),(345,300),(322,284),(318,316),(302,316),(306,262)]],boots=[bR,bL])
add('sw',dict(head=piece(sw0,head),torso=torso(sw0,sw2,T,[[(236,125),(252,125),(256,145),(250,190),(230,200)],[(318,118),(345,118),(345,200),(322,200)],head],white=white),skirt=skSW,bootR=piece(sw2,bR),bootL=piece(sw2,bL),sash=scB,**a),js,
 J([288,114],[285,212],[[246,142],[270,246],[258,345],[254,436]],[[328,141],[304,250],[318,350],[324,446]]),None,[318,245],True)
# ---------- 남 ----------
s2=src('attack','s',2,-5)
hs=[(226,58),(262,56),(262,20),(304,20),(306,56),(342,62),(342,82),(306,82),(306,95),(298,107),(294,116),(276,116),(268,102),(262,84),(226,84)]
bR=[(232,411),(272,411),(270,478),(224,478),(224,455),(242,440)];bL=[(294,411),(336,411),(332,440),(342,460),(342,478),(298,478)]
T=[(236,130),(262,118),(268,104),(300,104),(306,118),(336,130),(333,150),(326,178),(319,196),(319,218),(249,218),(249,196),(244,178),(239,150)]
sword=[(270,176),(290,176),(312,205),(328,216),(342,200),(350,212),(350,262),(342,268),(360,300),(345,310),(322,280),(292,238),(284,215),(272,195)]
a,js=arms(s0,AS)
add('s',dict(head=piece(s0,hs),torso=torso(s0,sw2,T,[[(225,120),(244,122),(250,150),(247,200),(215,200)],[(326,120),(350,120),(350,205),(326,205),(322,170)],hs],y=180),
 skirt=skirt(s2,[(246,206),(318,206),(334,250),(364,398),(364,412),(194,412),(198,394),(236,255)],[sword]),bootR=piece(s0,bR),bootL=piece(s0,bL),sash=shift(scB,4),**a),js,
 J([284,114],[284,214],[[241,143],[264,250],[254,352],[252,446]],[[328,143],[306,250],[316,352],[317,446]]),None,[322,245],True)
# ---------- 남동 ----------
w2=src('walk','se',2)
hse=[(224,60),(264,58),(264,22),(304,22),(306,58),(348,66),(348,88),(310,88),(310,100),(304,111),(296,117),(286,112),(276,102),(268,100),(264,86),(224,90)]
bo=[(266,411),(304,411),(302,440),(318,462),(318,480),(268,480)]
T=[(238,134),(262,119),(268,104),(280,102),(303,112),(326,132),(326,150),(321,180),(318,196),(318,220),(252,220),(250,195),(244,165)]
a,js=arms(s0,AS)
back=[(222,400),(262,400),(268,425),(268,470),(222,470)]
add('se',dict(head=piece(w2,hse),torso=torso(w2,shift(sw2.astype('uint8'),2,2).astype(float),T,[[(220,125),(247,128),(258,200),(225,225)],[(325,130),(350,130),(350,225),(322,200),(318,170)],[(268,178),(292,178),(292,215),(268,215)],hse],y=184),
 skirt=widen(skirt(w2,[(248,208),(322,208),(329,262),(344,412),(208,412),(210,386),(240,262)],[[(225,205),(330,205),(338,262),(318,262),(290,236),(240,226)]],boots=[bo,[(222,402),(266,402),(266,470),(222,470)]]),1.42,284),
 bootR=piece(w2,bo),bootL=piece(w2,bo),sash=scS,**a),js,
 J([286,114],[286,214],[[246,143],[268,250],[254,352],[242,446]],[[322,142],[302,246],[314,345],[322,432]]),None,[330,262],False,{q:dict(kn=[284,350],an=[284,446]) for q in'RL'})
# ---------- 동, 서 ----------
e0,e2=src('idle','e',0),src('attack','e',2,-2)
he=[(226,55),(262,56),(262,20),(306,20),(308,56),(346,62),(346,82),(313,84),(314,95),(310,108),(304,114),(297,113),(290,108),(283,100),(266,98),(262,82),(226,86)]
be=[(248,411),(286,411),(287,440),(301,455),(313,460),(313,480),(250,480)]
T=[(256,122),(267,102),(280,102),(300,130),(313,160),(318,190),(318,221),(256,221),(253,190),(250,150)]
arm=[(240,122),(282,122),(290,150),(284,180),(302,222),(318,236),(320,268),(300,272),(262,242),(240,220)]
swd=[(340,196),(362,205),(362,262),(335,262),(322,272),(292,280),(206,350),(194,338),(200,326),(275,258),(300,240)]
a,js=arms(ne0,AE)
add('e',dict(head=piece(e0,he),torso=torso(e0,e2,T,[arm,he],y=186),skirt=widen(skirt(e0,[(256,208),(316,208),(322,262),(342,412),(216,412),(218,398),(246,262)],[arm,swd]),1.38,284),
 bootR=piece(e0,be),bootL=piece(e0,be),sash=shift(scNE,20,4),**a),js,
 J([283,108],[286,214],[[270,142],[272,250],[270,350],[270,440]],[[294,140],[290,246],[288,345],[288,424]]),None,[262,262],False,{q:dict(kn=[268,350],an=[268,440]) for q in'RL'})
# ---------- 북 ----------
hn=[(228,58),(266,56),(266,20),(306,20),(308,56),(343,62),(343,82),(307,86),(306,98),(300,99),(272,98),(264,97),(262,82),(228,82)]
bL=[(232,411),(272,411),(267,478),(229,478),(229,455),(242,440)];bR=[(294,411),(337,411),(333,445),(342,460),(342,478),(299,478)]
T=[(232,134),(266,114),(271,99),(301,99),(306,114),(340,132),(336,150),(325,185),(320,200),(319,222),(251,222),(250,200),(244,178),(235,150)]
a,js=arms(n0,AN)
add('n',dict(head=piece(n0,hn),torso=torso(n0,n0,T,[[(205,130),(240,130),(247,180),(246,230),(205,230)],AN[0]]),
 skirt=skirt(n0,[(250,214),(320,214),(328,262),(337,300),(360,402),(360,410),(208,410),(212,398),(235,300),(243,262)],[[(225,214),(247,214),(244,262),(225,270)],[(322,214),(360,214),(354,298),(334,298)]],y=214),bootR=piece(n0,bR),bootL=piece(n0,bL),sash=scN,**a),js,
 J([286,112],[285,214],[[331,143],[302,250],[312,352],[317,446]],[[240,143],[268,250],[256,352],[252,446]]),None,[240,258],False)
# ---------- 북동, 북서 ----------
hq=[(226,58),(264,56),(264,20),(306,20),(308,58),(343,64),(343,82),(312,86),(309,104),(304,119),(298,110),(290,101),(266,97),(262,82),(226,84)]
bL=[(230,411),(272,411),(274,468),(232,470)];bR=[(276,411),(324,409),(318,440),(342,455),(342,480),(282,480)]
T=[(230,137),(260,114),(264,99),(290,101),(300,118),(318,128),(322,150),(318,185),(315,222),(255,222),(254,200),(246,178),(236,155)]
a,js=arms(ne0,AE)
add('ne',dict(head=piece(ne0,hq),torso=torso(ne0,ne0,T,[AE[0],[(210,135),(236,140),(248,185),(252,230),(210,230)],hq]),
 skirt=widen(skirt(ne0,[(256,214),(316,214),(330,262),(353,404),(346,412),(222,412),(210,398),(238,262)],[AE[0],[(225,214),(252,214),(247,262),(225,270)]],y=214,boots=[bR]),1.2,284),bootR=piece(ne0,bR),bootL=piece(ne0,bL),sash=scNE,**a),js,
 J([282,112],[284,214],[[312,143],[298,250],[302,352],[303,448]],[[242,143],[270,246],[260,345],[253,436]]),None,[242,258],False)
# 서쪽 둘은 여밈이 보이지 않아 뒤집어 쓰고, 칼집만 왼쪽 허리에 새로 찬다
SW=dict(R='L',L='R')
def flip(d,f,at):
    p,s=R[f]['parts'],R[f]['spec'];F=lambda q:[N-1-q[0],q[1]];J_=lambda j:{k:(F(v) if k!='blade' else [-v[0],v[1]]) for k,v in j.items()}
    name=lambda k:k[:-1]+SW[k[-1]] if k[-1] in SW else k
    q={name(k):v[:,::-1].copy() for k,v in p.items() if k!='sash'};q['sash']=shift(scB,at[0]-318,at[1]-245)
    t=dict(neck=F(s['neck']),waist=F(s['waist']),R=J_(s['L']),L=J_(s['R']),src={SW[k]:J_(v) for k,v in s['src'].items()},sash=dict(at=at,over=True),shoeSrc=s['shoeSrc'] and {SW[k]:J_(v) for k,v in s['shoeSrc'].items()})
    R[d]=dict(parts=q,spec=t)
flip('w','e',[250,250]);flip('nw','ne',[262,250])
sheet=Image.new('RGBA',(N*8,N*8));spec={}
for j,d in enumerate(DIRS):
    for i,p in enumerate(PARTS):sheet.paste(Image.fromarray(R[d]['parts'][p]),(i*N,j*N))
    spec[d]=R[d]['spec']
sheet.save('art/characters/puppet/swordsman.webp',quality=95,method=4,exact=False)
# 방향마다 한 줄로 적는다
open('tools/art/puppet/swordsman.json','w').write('{\n'+',\n'.join(f'  "{d}": {json.dumps(s)}' for d,s in spec.items())+'\n}\n')
if len(sys.argv)>1:
    b=Image.new('RGBA',sheet.size,(120,150,110,255));b.alpha_composite(sheet);b.convert('RGB').save(sys.argv[1])
