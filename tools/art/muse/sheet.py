"""
받은 검객 그림(640px, 방향마다 44칸)을 게임이 쓰는 시트로 옮긴다. 쓸 칸은 PICK에, 손과 칼끝과 허리띠의 자리는 marks.json에 있다.
칼은 지우고(무기는 muse.js가 따로 얹는다), 남은 배경과 테두리를 닦고, 발을 가운데로 맞추고, 칼을 가릴 몸의 자리를 따로 적는다.
사용법: python3 -I tools/art/muse/sheet.py <with_sword와 body가 든 폴더>
"""
import numpy as np,json,sys
from functools import lru_cache
from pathlib import Path
from PIL import Image,ImageDraw
from scipy import ndimage as nd
from multiprocessing import Pool
ROOT=Path(__file__).resolve().parents[3];SRC=Path(sys.argv[1]);OUT=ROOT/'art/characters/muse'
Y,X=np.mgrid[0:640,0:640]
D='e se s sw w nw n ne'.split()
PICK=dict(idle=[1,2,3,2],walk=[1,2,3,4,5,6,7,8],attack=[2,4,5,7,9,12],skill=[2,4,5,7,9,12],hit=[1,2],death=[1,2,3,4,5,6])
MARK=json.load(open(Path(__file__).with_name('marks.json')))
# 북쪽 달리기는 앞의 네 칸만 쓴다. 받은 5~8번은 등의 방향과 손, 칼집이 앞의 네 칸과 달라 반 바퀴마다 윗몸이 뒤집혀 보인다
NORTH=[1,2,4,3]
FROM={t:dict(v) for t,v in MARK.items()}
for t in MARK:MARK[t].update({f'walk_n_{i+1:02d}':FROM[t][f'walk_n_{NORTH[i%4]:02d}'] for i in range(8)})
# 남동 달리기의 6번은 먼 쪽 다리로 버티고 가까운 무릎이 지나가는 그림이라 2번 자리에 맞는다
SWAP={2:6,6:2}
for t in MARK:MARK[t].update({f'walk_se_{i:02d}':FROM[t][f'walk_se_{j:02d}'] for i,j in SWAP.items()})
def stain(m,k,d,i):
    """3차 수정본의 남동과 남서 달리기에 남은 얼룩. 옷자락 위의 뿌연 자국은 지우고, 청록으로 물든 옷은 남색으로 돌린다. 가늘어진 칼집은 윗몸이 같은 1, 2번의 것을 씌운다"""
    if d=='se' and i in(4,5):
        x0,y0,x1,y1=(185,394,292,376) if i==4 else (225,393,300,366);hi=Y<y0+(y1-y0)*(X-x0)/(x1-x0);m[(X<x1)&(Y>340)&hi,3]=0
    if d=='se' and i in(3,4,5,6):
        o=np.asarray(Image.open(SRC/k/f'walk_se_{1 if i in(4,5) else 2:02d}.png').convert('RGBA'));x0,y0,x1,y1=330,368,428,430;L=np.hypot(x1-x0,y1-y0);c=(np.abs((Y-y0)*(x1-x0)-(X-x0)*(y1-y0))<9*L)&((X-x0)*(x1-x0)+(Y-y0)*(y1-y0)>0)&(X<434);m=np.where((c&(o[...,3]>60))[...,None],o,m)
    if d=='sw':
        R,G,B=[m[...,c] for c in range(3)];v=m[...,:3].mean(2);q=nd.gaussian_filter(((G>R*1.06)&(G>B*.68)&(Y>375)&(m[...,3]>100)).astype(float),1.5)[...,None]*1.6;m[...,:3]+=(np.dstack([v*.86,v*.92,v*1.22])-m[...,:3])*q.clip(0,1)
    return m
def raw(k,a,d,i):
    if (a,d)==('walk','n'):return north(k,i).copy()
    if (a,d)==('walk','se'):i=SWAP.get(i,i)
    m=np.asarray(Image.open(SRC/k/f'{a}_{d}_{i:02d}.png').convert('RGBA')).astype(float);return stain(m,k,d,i) if a=='walk' else m
@lru_cache(None)
def north(k,i):
    """윗몸, 손, 칼, 칼집은 그대로 두고 다리와 옷자락만 떼어 발이 몸 아래로 오게 기울인다. 5~8번은 떼어 낸 다리를 좌우로 뒤집는다"""
    n=NORTH[(i-1)%4];m=np.asarray(Image.open(SRC/k/f'walk_n_{n:02d}.png').convert('RGBA')).astype(float);ox,oy=(-4,-11) if n==3 else (0,0)
    def area(*q):
        v=Image.new('L',(640,640));ImageDraw.Draw(v).polygon([(x+ox,y+oy) for x,y in q],fill=255);return np.asarray(v)>0
    R,G,B,A=[m[...,c] for c in range(4)]
    top=area((0,0),(639,0),(639,300),(400,300),(372,338),(340,352),(332,350),(318,350),(262,347),(262,320),(0,320))
    x0,y0,x1,y1=FROM['blade'][f'walk_n_{n:02d}'];L=np.hypot(x1-x0,y1-y0);e=((x1-x0)/L,(y1-y0)/L);al=(X-x0)*e[0]+(Y-y0)*e[1];of=np.abs((Y-y0)*e[0]-(X-x0)*e[1])
    top|=(nd.binary_dilation(skin(m),iterations=2)&(Y<368))|(al>-24)&(al<10)&(of<9)
    if k=='with_sword':top|=(al>0)&(al<L+14)&(of<np.where(al<20,11,5))
    red=nd.binary_dilation((A>60)&(R>70)&(R>G*2)&(R>B*1.6),iterations=2)&area((205,316),(272,316),(272,360),(258,403),(205,403))
    x0,y0,x1,y1={1:(255,360,202,449),2:(255,360,199,446),4:(251,363,186,449),3:(256,350,200,437)}[n];q=np.hypot(x1-x0,y1-y0);case=red|(np.abs((Y-y0)*(x1-x0)-(X-x0)*(y1-y0))/q<7.5)&(np.abs((X-x0)*(x1-x0)+(Y-y0)*(y1-y0)-q*q/2)/q<q/2+2)
    leg=(Y>335+oy)&~nd.binary_dilation(case|top,iterations=2);l,c=nd.label(leg&(A>100));leg&=nd.binary_dilation(l==1+np.argmax(nd.sum(l>0,l,range(1,c+1))),iterations=2)
    # 떼어 낸 자리에 가려져 있던 옷은 가까운 옷 색으로 잇는다
    hole=~leg&area((266,330),(334,330),(343,350),(350,374),(346,388),(325,388),(325,352),(277,352),(275,404),(253,404),(258,368));good=leg&(nd.distance_transform_edt(leg&(A>200))>4)
    ix=nd.distance_transform_edt(~good,return_distances=False,return_indices=True);low=np.where(leg[...,None],m,0.);fill=m[ix[0],ix[1]];fill=np.stack([nd.uniform_filter(fill[...,c],5) for c in range(4)],2);low[hole]=fill[hole];low[hole,3]=255
    soft=nd.binary_dilation(hole,iterations=2);low[soft&~leg&~hole,:3]=fill[soft&~leg&~hole,:3];low[...,3]=np.where(soft,nd.gaussian_filter(low[...,3],1.),low[...,3])
    pre=lambda v:np.dstack([v[...,:3]*v[...,3:]/255,v[...,3]]);low=pre(low);lean=0 if n==3 else .2
    for y in range(345,640):low[y]=np.stack([np.interp(np.arange(640)-lean*(y-345),np.arange(640),low[y,:,c]) for c in range(4)],1)
    if i>4:low=np.stack([nd.shift(low[:,::-1,c],(0,2*(300+ox)-639),order=1) for c in range(4)],2)
    w=nd.gaussian_filter((top|case).astype(float),.6)[...,None];up=pre(m)*w;o=up+low*(1-up[...,3:]/255);o[...,:3]=np.clip(o[...,:3]*255/np.maximum(o[...,3:],1),0,255);return o
def skin(m):
    r,g,b,a=[m[...,i] for i in range(4)];return (a>200)&(r>105)&(r-b>38)&(r-g>18)&(r-g<85)&(g>b)&(r<250)
SLOT=dict(idle=0,walk=4,attack=12,skill=18,hit=24,death=26)
BIG={'attack_ne_05':1.1,'attack_s_02':1.07,'attack_s_04':1.07}
def sway(q):
    """칸마다 몸이 발 기준점에서 옆으로 벗어난 만큼과 발이 닿은 높이"""
    d,a,i=q;al=raw('body',a,d,i)[...,3]>100;rows=np.nonzero(al.sum(1)>3)[0];bot=rows.max();xs=np.nonzero(al[bot-26:bot+1].any(0))[0];return f'{a}_{d}_{i:02d}',(xs.min()+xs.max())/2*.5+X[al].mean()*.5-320,(bot-536)*.375+201
def trunk(d):
    """달리기 여덟 칸의 몸통(갓부터 가슴)이 첫 칸에서 얼마나 옮겨 갔는지 무늬로 잰다"""
    F=[raw('body','walk',d,i) for i in range(1,9)];P=[(m[...,:3]*m[...,3:]/255)[::2,::2] for m in F];top=np.nonzero((F[0][...,3]>100).sum(1)>8)[0].min()//2;A=P[0][top:top+100,40:280];r=[]
    for c in P:
        err=lambda x,y:np.abs(A-c[top+y:top+y+100,40+x:280+x]).mean();at=min(((x,y) for x in range(-26,27,3) for y in range(-24,25,3)),key=lambda q:err(*q))
        r.append([2*v for v in min(((at[0]+x,at[1]+y) for x in range(-3,4) for y in range(-3,4)),key=lambda q:err(*q))])
    return d,r
def center():
    with Pool(4) as p:R={k:(x,b) for k,x,b in p.map(sway,[(d,a,i) for d in D for a in PICK for i in sorted(set(PICK[a]))],8)};K=dict(p.map(trunk,D,1))
    O={}
    for d in D:
        run=np.mean([R[f'walk_{d}_{i:02d}'][0] for i in range(1,9)])
        for a in PICK:
            for i in set(PICK[a]):
                k=f'{a}_{d}_{i:02d}';x,b=R[k];dx=-run if a=='walk' else -R[f'death_{d}_01'][0] if a=='death' else -x;O[k]=[round(float(dx)),round(max(0,(197-b)/.375)) if a=='walk' else 0]
        r=K[d];mx=np.mean([v[0] for v in r]);my=np.mean([v[1] for v in r]);B=[MARK['belt'][f'walk_{d}_{i:02d}'] for i in range(1,9)];bx,by=(np.mean([b[n]-v[n] for b,v in zip(B,r)]) for n in(0,1))
        for i in range(8):
            k=f'walk_{d}_{i+1:02d}';O[k]=[O[k][0]-round(float(r[i][0]-mx)),O[k][1]];MARK['belt'][k]=[float(bx+r[i][0]),float(by+r[i][1])]
    return O,MARK['belt']
def load(off,belt):
    """칸을 옮긴 만큼 손, 칼끝, 허리띠의 자리도 옮긴다"""
    global OFF,T,BELT
    OFF=off;T={k:[v[0]+off[k][0],v[1]+off[k][1],v[2]+off[k][0],v[3]+off[k][1]] for k,v in MARK['blade'].items()};BELT={k:[v[0]+off[k][0],v[1]+off[k][1]] for k,v in belt.items()}
def ld(k,a,d,i):
    x,y=OFF[f'{a}_{d}_{i:02d}'];m=raw(k,a,d,i)
    o=np.zeros_like(m);o[max(0,y):640+min(0,y),max(0,x):640+min(0,x)]=m[max(0,-y):640-max(0,y),max(0,-x):640-max(0,x)];return o
def tone(m):
    o=m.copy();c=np.minimum(255,272*(m[...,:3]/255)**.67);y=(c*[.3,.59,.11]).sum(2,keepdims=True);o[...,:3]=np.clip(y+(c-y)*1.3,0,255);return o
def white(m):
    """덜 지워진 흰 배경. 바깥과 맞닿은 밝고 색 없는 덩어리만 지운다"""
    lum=m[...,:3].mean(2);sat=m[...,:3].max(2)-m[...,:3].min(2);w=(m[...,3]>20)&(lum>168)&(sat<32);l,n=nd.label(w,np.ones((3,3)));out=nd.binary_dilation(m[...,3]<40,iterations=3);k=np.zeros_like(w)
    for i,s in enumerate(nd.find_objects(l),1):
        c=l[s]==i
        if c.sum()>14 and ((c&out[s]).any() or c.sum()>120):k[s]|=c
    m=m.copy();m[nd.binary_dilation(k,iterations=2)&(lum>105)&(sat<45),3]=0;return m
def edge(m):
    """가장자리에 남은 보라색과 흰색 테두리를 안쪽 색으로 덮고 한 점 깎는다"""
    al=m[...,3]>100;dep=nd.distance_transform_edt(al);r,g,b=[m[...,i] for i in range(3)];lum=(r+g+b)/3
    pur=(np.minimum(r,b)-g>10)&(dep<9);good=al&(dep>=3.5)&~pur;near=nd.distance_transform_edt(~good);ix=nd.distance_transform_edt(~good,return_distances=False,return_indices=True);src=m[ix[0],ix[1]]
    bad=(near<9)&(m[...,3]>0)&((dep<3.5)&(lum>src[...,:3].mean(2)+12)|pur);m=m.copy();m[bad,:3]=src[bad,:3];m[...,3]=np.minimum(m[...,3],nd.minimum_filter(m[...,3],3)*.75+m[...,3]*.25);return m
def clean(d,a,i):
    key=f'{a}_{d}_{i:02d}';w,b=ld('with_sword',a,d,i),ld('body',a,d,i);v=T[key];h=np.array(v[:2]);t=np.array(v[2:]);L=np.hypot(*(t-h));e=(t-h)/L;al=(X-h[0])*e[0]+(Y-h[1])*e[1];of=np.abs((Y-h[1])*e[0]-(X-h[0])*e[1])
    band=(al>9)&(al<L+14)&(of<15);guard=(al>6)&(al<30)&(of<22)
    pw,pb=[m[...,:3]*m[...,3:]/255 for m in(w,b)];df=(np.abs(pw-pb).max(2)>28)|(np.abs(w[...,3]-b[...,3])>60)
    sk=nd.binary_dilation(skin(w),iterations=2)
    zone=(band|guard)&~(sk&(al<26));m=np.where(zone[...,None],b,w)
    # 칼이 남아 있는 자리: 띠 안의 밝고 색 없는 점, 그리고 가늘게 떠 있는 선
    lum=m[...,:3].mean(2);sat=m[...,:3].max(2)-m[...,:3].min(2);solid=m[...,3]>100;thick=nd.binary_opening(solid,np.ones((13,13)))
    steel=zone&(of<11)&(m[...,3]>8)&(((lum>78)&(sat<42))|~nd.binary_dilation(thick,iterations=3));steel=nd.binary_dilation(steel,iterations=2)&zone&(of<13)
    rest=solid&~steel;inside=nd.binary_closing(rest,nd.iterate_structure(nd.generate_binary_structure(2,1),9))
    idx=nd.distance_transform_edt(~rest,return_distances=False,return_indices=True);fill=m[idx[0],idx[1]];blur=np.stack([nd.uniform_filter(fill[...,c],5) for c in range(4)],2)
    m=np.where((steel&inside)[...,None],np.dstack([blur[...,:3],np.full((640,640),255.)]),m);m[steel&~inside,3]=0
    m=white(m)
    # 몸과 떨어진 부스러기
    l,n=nd.label(m[...,3]>30,np.ones((3,3)))
    if n>1:
        sz=nd.sum(m[...,3]>30,l,range(1,n+1));m[np.isin(l,[k+1 for k in range(n) if sz[k]<1500]),3]=0
    m[m[...,3]<10,3]=0
    m=edge(m)
    # 칼이 몸의 앞에 있는지 칸을 나눠 잰다
    sb=m[...,3]>100;ls=w[...,:3].mean(2);ss=w[...,:3].max(2)-w[...,:3].min(2);front=[]
    for k in range(24):
        q=(al>=12+k*(L-12)/24)&(al<12+(k+1)*(L-12)/24)&(of<7);front.append(float((df&q).sum()>.12*q.sum() or ((ls>95)&(ss<40)&q&(of<5)).sum()>.18*q.sum()))
    f=nd.median_filter(np.array(front),5,mode='nearest')
    hide=np.zeros((640,640),bool)
    for k in range(24):
        if not f[k]:hide|=(al>=12+k*(L-12)/24-1)&(al<12+(k+1)*(L-12)/24+1)&(of<34)
    cover=sb&hide
    near=(X-h[0])**2+(Y-h[1])**2<20**2;cover|=near&nd.binary_closing(skin(w),iterations=2)
    # 자루 쪽이 몸 뒤에 있는 칸(서쪽 대기 등)은 손 둘레도 가린다
    if not f[0] and not (near&skin(w)).sum()>60:cover|=sb&(al<14)&(of<40)
    return key,m,cover,h,t
def place(m,sc=1.,dx=0.,dy=0.):
    """640칸을 480칸으로. 발 (320,536)이 (240,402)에 온다"""
    im=Image.fromarray(np.dstack([m[...,:3]*m[...,3:]/255,m[...,3]]).clip(0,255).astype('uint8'),'RGBA')
    k=1/sc;im=im.transform((480,480),Image.AFFINE,(k,0,320-(240+dx)*k,0,k,536-(402+dy)*k),Image.BICUBIC);o=np.asarray(im).astype(float);a=np.maximum(o[...,3:],1);o[...,:3]=np.clip(o[...,:3]*255/a,0,255);return o
def fit(m,sc,h,t,n,a,h1,t1):
    """칼끝, 빛, 궤적까지 칸에 들어가도록 옮길 만큼(480칸). 게임에서 같은 만큼 되돌려 그린다"""
    ys,xs=np.nonzero(m[...,3]>20);P=[(x,y) for x in((xs.min()-320)*sc+240,(xs.max()-320)*sc+240) for y in((ys.min()-536)*sc+402,(ys.max()-536)*sc+402)]
    ang=lambda a,b:np.arctan2(b[1]-a[1],b[0]-a[0]);r=min(1,np.hypot(t[0]-h[0],t[1]-h[1])/142)*142+4;g=ang(h,t);R=[(g,r)]
    if a in('attack','skill') and n in(2,3):
        g1=ang(h1,t1);r1=min(1,np.hypot(t1[0]-h1[0],t1[1]-h1[1])/142)*150;w=(g1-g+np.pi)%(2*np.pi)-np.pi
        R+=[(g+w*k/8,max(r,r1)) for k in range(9)]
    P+=[(h[0]+np.cos(q)*r+e*17,h[1]+np.sin(q)*r+f*17) for q,r in R for e in(-1,1) for f in(-1,1)]
    o=[]
    for v in zip(*P):
        lo,hi=min(v),max(v);o.append(round(238-(lo+hi)/2) if hi-lo>452 else round(max(0,14-lo)+min(0,466-hi)))
    return o
def img(o):return Image.fromarray(o.clip(0,255).astype('uint8'),'RGBA')
def one(d):
    sh=Image.new('RGBA',(480*16,480*4));cv=Image.new('RGBA',(480*16,960));J={};B={}
    walk=[]
    for i in range(1,9):
        b=edge(white(ld('body','walk',d,i)));B[f'walk_{d}_{i:02d}']=BELT[f'walk_{d}_{i:02d}'];walk.append(b)
    by=np.mean([B[f'walk_{d}_{i:02d}'][1] for i in range(1,9)])
    for i,b in enumerate(walk):
        x,y=B[f'walk_{d}_{i+1:02d}'];m=b.copy();sk=nd.binary_dilation(skin(b),iterations=4)&(Y<y+50);ix=nd.distance_transform_edt(sk|(b[...,3]<200),return_distances=False,return_indices=True);m=np.where((sk&(b[...,3]>60))[...,None],np.dstack([b[ix[0],ix[1]][...,:3],b[...,3]]),m);m[...,3]*=np.clip((Y-(y-9))/4,0,1)*np.where(Y<y+12,np.abs(X-x)<62,1);sh.paste(img(tone(place(m,1,320-x,0))),(i*480,1440))
    for a in PICK:
        for n,i in enumerate(PICK[a]):
            key,m,c,h,t=clean(d,a,i);s=SLOT[a]+n;sc=BIG.get(key,1.);at=(s%16*480,s//16*480)
            tr0=lambda p:[float((p[0]-320)*sc+240),float((p[1]-536)*sc+402)]
            fx,fy=fit(m,sc,tr0(h),tr0(t),n,a,tr0(T[f'{a}_{d}_{PICK[a][n-1]:02d}'][:2]) if n else None,tr0(T[f'{a}_{d}_{PICK[a][n-1]:02d}'][2:]) if n else None)
            sh.paste(img(tone(place(m,sc,fx,fy))),at);cm=np.zeros((640,640,4));cm[...,3]=c*255.;cv.paste(img(place(cm,sc,fx,fy)),at)
            tr=lambda p:[round(float((p[0]-320)*sc+240+fx),1),round(float((p[1]-536)*sc+402+fy),1)]
            J[s]={'hand':tr(h),'tip':tr(t),'fit':[fx,fy]}
            if a in('attack','skill'):
                B[key]=BELT[key];x,y=B[key];q=m.copy();q[...,3]*=np.clip(((y+7)-Y)/4,0,1)*np.where(Y>y-22,np.abs(X-x)<66,1)
                dx,dy=(320-x)*sc,by-536-(y-536)*sc;sh.paste(img(tone(place(q,sc,dx,dy))),((s-12)*480,960));J[s]['shift']=[round(dx),round(dy)]
    sh.save(OUT/f'{d}.webp',quality=96,method=5);cv.save(OUT/f'{d}_cover.webp',lossless=True,quality=30);return d,J,B
if __name__=='__main__':
    off,belt=center()
    with Pool(4,load,(off,belt)) as p:r=p.map(one,D,1)
    json.dump({d:j for d,j,_ in r},open(OUT/'blade.json','w'))
    # 게임이 쓰는 표: 온몸 256칸의 되돌릴 자리와, 윗몸만 그릴 때 무기를 옮길 자리(240칸의 1px)
    full=[[0,0] for _ in range(256)];up=[[0,0] for _ in range(96)]
    for d,j,_ in r:
        q=D.index(d)
        for k,v in j.items():
            full[q*32+k]=[-x/2 for x in v['fit']]
            if 'shift' in v:up[q*12+k-12]=[(x-0)/2 for x in v['shift']]
    json.dump({'full':full,'upper':up},open(ROOT/'src/assets/swordsmanShift.json','w'));print('옮긴 칸',sum(x!=[0,0] for x in full),max(abs(x) for q in full for x in q))
