# MakeHuman(CC0) 기본 인체에서 게임용 사람 만들기: 몸, 옷, 신발, 머리카락, 뼈대
import json,numpy as np,struct,gzip,os,sys
from PIL import Image,ImageFilter
from scipy import ndimage as nd
from scipy.spatial import cKDTree
import fast_simplification as fs
MH='/home/user/makehumancommunity/makehuman/makehuman/data/';OUT='/home/user/gangnam/data/'
V=[];UV=[];g=None;F={};FU={}
for l in open(MH+'3dobjs/base.obj'):
    if l[:2]=='v ':V.append([float(t) for t in l.split()[1:4]])
    elif l[:3]=='vt ':UV.append([float(t) for t in l.split()[1:3]])
    elif l[:2]=='g ':g=l.split()[1]
    elif l[:2]=='f ':
        q=[t.split('/') for t in l.split()[1:]];F.setdefault(g,[]).append([int(t[0])-1 for t in q]);FU.setdefault(g,[]).append([int(t[1])-1 for t in q])
V=np.array(V);UV=np.array(UV)
def tgt(p,w=1):
    d=np.zeros_like(V)
    for l in open(MH+'targets/'+p+'.target'):
        if l[0]=='#' or not l.strip():continue
        t=l.split();d[int(t[0])]=[float(a) for a in t[1:4]]
    return d*w
RG=json.load(open(MH+'rigs/default.mhskel'));WT=json.load(open(MH+'rigs/default_weights.mhw'))['weights']
KEEP=['root','spine04','spine02','neck01','head','clavicle.L','upperarm01.L','lowerarm01.L','wrist.L','clavicle.R','upperarm01.R','lowerarm01.R','wrist.R','upperleg01.L','lowerleg01.L','foot.L','toe.L','upperleg01.R','lowerleg01.R','foot.R','toe.R']
PAR=[-1,0,1,2,3,2,5,6,7,2,9,10,11,0,13,14,15,0,17,18,19]
bones=RG['bones']
def anc(b):
    if b.startswith('toe'):return 'toe.'+b[-1]
    while b not in KEEP:b=bones[b]['parent']
    return b
W=np.zeros((len(V),len(KEEP)))
for b,l in WT.items():
    if b in bones:
        k=KEEP.index(anc(b))
        for i,w in l:W[i,k]+=w
def fgroup(n):return F[n]
def tri(q):return np.array([t for f in q for t in ((f[0],f[1],f[2]),(f[0],f[2],f[3]))] )
def body(sex,muscle='averagemuscle',weight='averageweight'):
    s='male' if sex=='m' else 'female'
    P=V+tgt(f'macrodetails/asian-{s}-young')+tgt(f'macrodetails/universal-{s}-young-{muscle}-{weight}')+tgt(f'macrodetails/proportions/{s}-young-{muscle}-{weight}-idealproportions',.7)
    P=P+tgt(f'macrodetails/height/{s}-young-{muscle}-{weight}-maxheight',.35 if sex=='m' else .25)
    if sex=='f':P=P+tgt('breast/female-young-averagemuscle-averageweight-mincup-averagefirmness',.35)
    return P
def jp(P,n):return P[RG['joints'][n]].mean(0)
def rot(ax,a):
    ax=np.asarray(ax,float);ax=ax/np.linalg.norm(ax);K=np.array([[0,-ax[2],ax[1]],[ax[2],0,-ax[0]],[-ax[1],ax[0],0]]);return np.eye(3)+np.sin(a)*K+(1-np.cos(a))*K@K
def curl(P):
    # 손가락을 자연스럽게 굽힌다 (원래 손가락 뼈 가중치로)
    fb=[b for b in WT if b.startswith('finger')];Q=P.copy()
    w={b:np.zeros(len(P)) for b in fb}
    for b in fb:
        for i,x in WT[b]:w[b][i]=x
    for sd in 'LR':
        a=jp(P,bones['metacarpal1.'+sd]['head']);b=jp(P,bones['metacarpal4.'+sd]['head']);wr=jp(P,bones['wrist.'+sd]['head']);k=jp(P,bones['finger3-1.'+sd]['head']);across=jp(P,bones['finger2-1.'+sd]['head'])-jp(P,bones['finger5-1.'+sd]['head'])
        for f in range(1,6):
            M=np.eye(4);acc=np.zeros((len(P),3));sw=np.zeros(len(P))
            for j in range(1,4):
                n=f'finger{f}-{j}.{sd}'
                if n not in bones:continue
                h=jp(P,bones[n]['head']);an=[.55,.75,.5][j-1]*(1 if f>1 else .35)*(1 if sd=='L' else -1)
                R=np.eye(4);R[:3,:3]=rot(across,CURL*an);T=np.eye(4);T[:3,3]=h;Ti=np.eye(4);Ti[:3,3]=-h;M=M@T@R@Ti
                q=(np.c_[P,np.ones(len(P))]@M.T)[:,:3];acc+=w[n][:,None]*(q-P)
            Q+=acc
    return Q
CURL=1.7
def skel(P):
    n={'root':'l','spine04':0}
    J={}
    for b in KEEP:
        if b.startswith('toe'):J[b]=jp(P,bones['toe2-1.'+b[-1]]['head'])
        elif b=='root':J[b]=(jp(P,bones['upperleg01.L']['head'])+jp(P,bones['upperleg01.R']['head']))/2
        else:J[b]=jp(P,bones[b]['head'])
    return np.array([J[b] for b in KEEP])
def pose(P,J,rots):
    # rots: 뼈 번호 -> 회전행렬(세계축). 부모부터 누적
    M=[None]*len(KEEP);Jn=J.copy()
    for i,p in enumerate(PAR):
        R=rots.get(i,np.eye(3))
        if p<0:A=R;t=J[i]
        else:A=M[p][0]@R;t=M[p][1]+M[p][0]@(J[i]-J[p])
        M[i]=(A,t);Jn[i]=t
    Q=np.zeros_like(P);s=W.sum(1);ww=W/np.maximum(s,1e-9)[:,None]
    for i,(A,t) in enumerate(M):Q+=ww[:,i:i+1]*((P-J[i])@A.T+t)
    Q[s<1e-6]=P[s<1e-6];return Q,Jn
# ---- 삼각형 메시 도구: verts dict(p,w,uv,r)
class Me:
    def __init__(s,p,w,f,uv=None,r=0,n=None):
        s.p=p;s.w=w;s.f=f;s.uv=uv if uv is not None else np.zeros((len(p),2));s.r=np.full(len(p),r) if np.isscalar(r) else r
    def compact(s):
        u,i=np.unique(s.f,return_inverse=True);return Me(s.p[u],s.w[u],i.reshape(-1,3),s.uv[u],s.r[u])
def norm(p,f):
    n=np.zeros_like(p);c=np.cross(p[f[:,1]]-p[f[:,0]],p[f[:,2]]-p[f[:,0]])
    for k in range(3):np.add.at(n,f[:,k],c)
    return n/np.maximum(np.linalg.norm(n,axis=1),1e-9)[:,None]
def clip(m,d):
    # d<=0 인 쪽만 남긴다
    f=m.f;k=(d[f]<=0).sum(1);out=[f[k==3]];P=[m.p];Wt=[m.w];U=[m.uv];Rr=[m.r];n=len(m.p);cache={};add=[]
    def cut(a,b):
        key=(min(a,b),max(a,b))
        if key not in cache:
            t=d[a]/(d[a]-d[b]);cache[key]=n+len(add);add.append((a,b,t))
        return cache[key]
    ex=[]
    for t in f[(k==1)|(k==2)]:
        i=[x for x in range(3) if d[t[x]]<=0]
        if len(i)==1:a,b,c=t[i[0]],t[(i[0]+1)%3],t[(i[0]+2)%3];ex.append((a,cut(a,b),cut(a,c)))
        else:
            o=[x for x in range(3) if d[t[x]]>0][0];c,a,b=t[o],t[(o+1)%3],t[(o+2)%3];x=cut(b,c);y=cut(a,c);ex+= [(a,b,x),(a,x,y)]
    if add:
        a=np.array([x[0] for x in add]);b=np.array([x[1] for x in add]);t=np.array([x[2] for x in add])[:,None]
        L=lambda q:np.concatenate([q,q[a]*(1-t)+q[b]*t]);return Me(L(m.p),L(m.w),np.concatenate([out[0],np.array(ex).reshape(-1,3)]).astype(int),L(m.uv),np.concatenate([m.r,m.r[a]])).compact()
    return Me(m.p,m.w,out[0],m.uv,m.r).compact()
def subdiv(m,smooth=1):
    e={};P=list(m.p);Wt=list(m.w);U=list(m.uv);R=list(m.r);f=[]
    def mid(a,b):
        k=(min(a,b),max(a,b))
        if k not in e:e[k]=len(P);P.append((m.p[a]+m.p[b])/2);Wt.append((m.w[a]+m.w[b])/2);U.append((m.uv[a]+m.uv[b])/2);R.append(m.r[a])
        return e[k]
    for a,b,c in m.f:x,y,z=mid(a,b),mid(b,c),mid(c,a);f+=[(a,x,z),(x,b,y),(z,y,c),(x,y,z)]
    q=Me(np.array(P),np.array(Wt),np.array(f),np.array(U),np.array(R))
    for _ in range(smooth):q.p=lap(q,.5);q.p=lap(q,-.52)
    return q
def edges(f):
    e=np.concatenate([f[:,[0,1]],f[:,[1,2]],f[:,[2,0]]]);s=np.sort(e,1);u,i,c=np.unique(s,axis=0,return_index=True,return_counts=True);return u,e[i[c==1]]
def lap(m,l):
    u,b=edges(m.f);n=len(m.p);s=np.zeros((n,3));c=np.zeros(n)
    for x,y in((0,1),(1,0)):np.add.at(s,u[:,x],m.p[u[:,y]]);np.add.at(c,u[:,x],1)
    q=m.p+l*(s/np.maximum(c,1)[:,None]-m.p);bd=np.unique(b);q[bd]=m.p[bd];return q
def hem(m,t,n):
    # 옷단: 가장자리를 안쪽으로 접는다
    _,b=edges(m.f);bi=np.unique(b);mp={v:len(m.p)+i for i,v in enumerate(bi)}
    f=[];[f.extend([(x,mp[y],y),(x,mp[x],mp[y])]) for x,y in b]
    cat=lambda q:np.concatenate([q,q[bi]]);return Me(np.concatenate([m.p,m.p[bi]-n[bi]*t]),cat(m.w),np.concatenate([m.f,np.array(f)]),cat(m.uv),cat(m.r))
def join(ms):
    o=0;P=[];Wt=[];Fc=[];U=[];R=[]
    for m in ms:P.append(m.p);Wt.append(m.w);Fc.append(m.f+o);U.append(m.uv);R.append(m.r);o+=len(m.p)
    return Me(np.concatenate(P),np.concatenate(Wt),np.concatenate(Fc),np.concatenate(U),np.concatenate(R))
def onehot(n,k):
    w=np.zeros((n,len(KEEP)));w[:,k]=1;return w
def loft(sec,cap=True):
    k=len(sec[0]);p=np.concatenate(sec);f=[]
    for i in range(len(sec)-1):
        for j in range(k):a=i*k+j;b=i*k+(j+1)%k;f+=[(a,b,a+k),(b,b+k,a+k)]
    if cap:
        for i,fl in((0,1),(len(sec)-1,0)):
            c=len(p);p=np.vstack([p,sec[i].mean(0)])
            for j in range(k):a=i*k+j;b=i*k+(j+1)%k;f.append((c,b,a) if fl else (c,a,b))
    f=np.array(f)
    v=p[f];vol=np.einsum('ij,ij->i',v[:,0],np.cross(v[:,1],v[:,2])).sum()
    return p,(f if vol>0 else f[:,::-1])
SK,TOP,TOP2,BOT,SHOE,SOLE,HAIR,EYE,IRIS,HAT,SOCK,BOT2=range(12)
def smooth(a,b,x):t=np.clip((x-a)/(b-a),0,1);return t*t*(3-2*t)
def make(sex,out,hair,extra=(),detail=2):
    global W
    P=body(sex);
    J=skel(P)
    P=curl(P);J=skel(P)
    # 팔을 내린 자세를 기본으로
    dn=.62;P,J=pose(P,J,{6:rot([0,0,1],-dn*.78),10:rot([0,0,1],dn*.78),5:rot([0,0,1],-.06),9:rot([0,0,1],.06)})
    fl=P[np.unique(tri(F['body']))][:,1].min()
    P=P-[0,fl,0];J=J-[0,fl,0];P*=.1;J*=.1 # 미터
    X=lambda n:J[KEEP.index(n)]
    w=W/np.maximum(W.sum(1),1e-9)[:,None]
    bt=tri(F['body']);bu=tri(FU['body'])
    # uv 이음새에서 정점 나누기
    key=np.stack([bt.ravel(),bu.ravel()],1);u,inv=np.unique(key,axis=0,return_inverse=True)
    B=Me(P[u[:,0]],w[u[:,0]],inv.reshape(-1,3),UV[u[:,1]],SK);full=B
    ti=tri(F['helper-tights']);tm=Me(P,w,ti,np.zeros((len(P),2)),TOP).compact()
    # 타이츠의 가중치는 가까운 몸에서
    d,ix=cKDTree(P[np.unique(bt)]).query(tm.p,k=3);bi=np.unique(bt)[ix];ww=1/np.maximum(d,1e-5);ww/=ww.sum(1,keepdims=True);tm.w=(w[bi]*ww[...,None]).sum(1)
    if detail>1:tm=subdiv(tm,1)
    ms=[]
    armL,elL,wrL=X('upperarm01.L'),X('lowerarm01.L'),X('wrist.L');hip,knee,ank=X('upperleg01.L'),X('lowerleg01.L'),X('foot.L');neck=X('neck01');hd=X('head');spL=X('spine04')
    def armT(m):
        # 팔을 따라 0=어깨, 1=팔꿈치, 2=손목
        p=m.p*np.array([1,1,1]);p=np.c_[abs(p[:,0]),p[:,1:]];aw=m.w[:,[6,7,8,10,11,12]].sum(1)
        a=np.einsum('ij,j->i',p-armL,elL-armL)/((elL-armL)@(elL-armL));b=np.einsum('ij,j->i',p-elL,wrL-elL)/((wrL-elL)@(wrL-elL));t=np.where(a<1,a,1+np.maximum(b,0))
        return np.where(aw>.35,t,-1),aw
    def noise(m,a,f):
        p=m.p*f;return a*(np.sin(p[:,0]*3.1+p[:,1]*5.3)+np.sin(p[:,1]*7.7+p[:,2]*4.1+1.3)+np.sin(p[:,0]*9.1-p[:,2]*6.3+p[:,1]*2.2))/3
    hy=hip[1]
    def bottom(m,leg,ease,flare,waist,reg):
        # leg: 0=엉덩이 관절, 1=무릎, 2=발목
        ly=np.where(m.p[:,1]>knee[1],(hip[1]-m.p[:,1])/(hip[1]-knee[1]),1+(knee[1]-m.p[:,1])/(knee[1]-ank[1]))
        t,aw=armT(m);d=np.maximum((ly-leg)*.2,m.p[:,1]-waist);d=np.where(aw>.3,1,d)
        q=clip(m,d);n=norm(q.p,q.f);ly=np.where(q.p[:,1]>knee[1],(hip[1]-q.p[:,1])/(hip[1]-knee[1]),1+(knee[1]-q.p[:,1])/(knee[1]-ank[1]))
        inner=np.clip(-n[:,0]*np.sign(q.p[:,0]),0,1)*(abs(q.p[:,0])<.09)
        k=np.clip(ly/leg,0,1);e=(ease+flare*k**1.3)*(1-.75*inner);q.p=q.p+n*(e+noise(q,ease*.35,9))[:,None];q.r[:]=reg;return hem(q,.012,norm(q.p,q.f))
    def top(m,sl,ease,bot,nk,reg,sleeve=.0,vn=0):
        t,aw=armT(m);ny=neck[1]+nk+np.where(m.p[:,2]>0,-vn*np.clip(1-abs(m.p[:,0])/.075,0,1),0)
        d=np.maximum(np.maximum((t-sl)*.25,bot-m.p[:,1]) if sl>0 else np.maximum((np.where(aw>.35,1,0))*.02-.01,bot-m.p[:,1]),m.p[:,1]-ny)
        if sl<=0:d=np.maximum(np.maximum(bot-m.p[:,1],m.p[:,1]-ny),np.where(m.p[:,1]>armL[1]-.16,abs(m.p[:,0])-(armL[0]-.012+(-sl)),(aw-.45)*.2))
        else:d=np.where((aw>.35)&(t>0)|(t>.2),np.maximum((t-sl)*.25,-1),d)
        q=clip(m,d);n=norm(q.p,q.f);t,aw=armT(q);k=smooth(spL[1]+.1,bot,q.p[:,1])
        e=ease*(.55+.45*smooth(neck[1],neck[1]-.18,q.p[:,1]))+sleeve*np.clip(t/max(sl,.1),0,1)*(t>0)+k*ease*.8
        inner=np.clip(-n[:,0]*np.sign(q.p[:,0]),0,1)*(aw>.35);e=e*(1-.6*inner);q.p=q.p+n*(e+noise(q,ease*.4,8))[:,None];q.r[:]=reg;return hem(q,.01,norm(q.p,q.f))
    def recolor(m,fn,reg):
        a=clip(m,fn(m));b=clip(m,-fn(m));a.r[:]=reg;return join([a,b])
    hide=np.zeros(len(B.p))-1;t,aw=armT(B);ly=np.where(B.p[:,1]>knee[1],(hip[1]-B.p[:,1])/(hip[1]-knee[1]),1+(knee[1]-B.p[:,1])/(knee[1]-ank[1]))
    c=out
    ms_=[]
    bw=hy+(.115 if sex=='m' else .15)
    tb=bw-.03-c.get('tl',.05);zm=(tm.p[(abs(tm.p[:,1]-(hy+.2))<.05)&(abs(tm.p[:,0])<.1)][:,2]);zm=(zm.min()+zm.max())/2
    b_=bottom(tm,c['leg'],c['be'],c['bf'],min(bw,tb+.045),BOT)
    if c.get('bstripe'):b_=recolor(b_,lambda m:np.maximum(abs(m.p[:,2]-zm-.0-(hy-m.p[:,1])*.02)-.022,.10-abs(m.p[:,0])),BOT2)
    ms_.append(b_)
    if c.get('skirt'):
        sy=c['skirt'];rng=np.linspace(0,1,9);sec=[];wk=[]
        base=tm.p[abs(tm.p[:,1]-hy)<.03];base=base[abs(base[:,0])<.25];cz=(base[:,2].min()+base[:,2].max())/2
        for s in rng:
            y=bw-s*(bw-sy);sl_=tm.p[(abs(tm.p[:,1]-max(y,hy-.02))<.025)&(abs(tm.p[:,0])<.3)];sl_=sl_[np.abs(sl_[:,0])<.22];rx=np.abs(sl_[:,0]).max()+.014+.035*s*s;rz=(sl_[:,2].max()-sl_[:,2].min())/2+.016+.05*s*s;zc=(sl_[:,2].max()+sl_[:,2].min())/2*(1-s)+cz*s
            a=np.linspace(0,2*np.pi,41)[:-1];ru=1+.018*s*np.sin(a*10);sec.append(np.c_[np.cos(a)*rx*ru,np.full(40,y),zc+np.sin(a)*rz*ru])
        p,f=loft(sec,False);k=np.clip((hy-.02-p[:,1])/.3,0,1)*.8;wq=np.zeros((len(p),len(KEEP)));lr=smooth(-.09,.09,p[:,0]);wq[:,0]=1-k;wq[:,13]=k*lr;wq[:,17]=k*(1-lr);sk=Me(p,wq,f,None,BOT);ms_.append(hem(sk,.01,norm(p,f)))
    tb=bw-.03-c.get('tl',.05);tp=top(tm,c['sl'],c['te'],tb,c.get('nk',.035),TOP,c.get('se',.006),c.get('vn',0))
    if c.get('tstripe'):tp=recolor(tp,lambda m:np.maximum(np.maximum(m.p[:,1]-(armL[1]-.10),(armL[1]-.145)-m.p[:,1]),np.where(armT(m)[1]>.35,1,-1)),TOP2)
    if c.get('side'):tp=recolor(tp,lambda m:np.maximum(np.maximum(abs(m.p[:,2]-zm+.012)-.030,.095-abs(m.p[:,0])),np.where(armT(m)[1]>.3,.02,m.p[:,1]-(armL[1]-.11))),TOP2)
    if c.get('suit'):
        vy=armL[1]-.27;tp=recolor(tp,lambda m:np.maximum(np.maximum(vy-m.p[:,1],abs(m.p[:,0])-(m.p[:,1]-vy)*.24),-(m.p[:,2]-.02)),SOLE)
        tp=recolor(tp,lambda m:np.maximum(np.maximum(vy+.02-m.p[:,1],abs(m.p[:,0])-(.012+(neck[1]-m.p[:,1])*.05)),np.maximum(-(m.p[:,2]-.02),np.where(m.r==SOLE,-1,1))),TOP2)
    ms_.append(tp)
    # 옷에 덮이는 살은 뺀다
    sl=max(c['sl'],0);cover=np.where(aw>.35,np.where(c['sl']>0,(t<sl-.12),False),(B.p[:,1]<neck[1]-.06-c.get('vn',0))&(B.p[:,1]>hy+.02) & ((c['sl']>0)|(abs(B.p[:,0])<armL[0]-.05)))|((aw<.35)&(B.p[:,1]<=hy+.03)&(ly<c['leg']-.12))
    foot=B.p[:,1]<ank[1]-.012;cover|=foot
    skin=Me(B.p,B.w,B.f[~cover[B.f].all(1)],B.uv,B.r).compact()
    ms_.append(skin)
    # 양말, 신발
    if c.get('sock',1):
        sk=clip(tm,np.where(armT(tm)[1]>.2,1,tm.p[:,1]-(ank[1]+c.get('sockh',.07))));n=norm(sk.p,sk.f);sk.p=sk.p+n*.003;sk.r[:]=SOCK;sk=clip(sk,(ank[1]-.03)-sk.p[:,1]);ms_.append(sk)
    for sd,(fo,to) in((1,(15,16)),(-1,(19,20))):
        q=P[np.unique(bt)];q=q[(q[:,0]*sd>0)&(q[:,1]<ank[1])];a=J[fo];d=q-a;tip=q[np.argmax(d[:,2]+d[:,0]*sd*.2)];ax=tip-a;ax[1]=0;ax/=np.linalg.norm(ax);sdv=np.array([ax[2],0,-ax[0]]);s=(q-a)@ax;lt=(q-a)@sdv;s0,s1=s.min()-.012,s.max()+.018;sec=[];so=[];hw=[]
        for u in np.linspace(0,1,15):
            x=s0+(s1-s0)*u;m=(abs(s-np.clip(x,s.min()+.02,s.max()-.025))<.018);lo,hi=lt[m].min(),lt[m].max();mid_=(lo+hi)/2;h_=(hi-lo)/2+.008;r=np.sqrt(max(0,1-((max(0,.16-u)/.16)**2.4)))*np.sqrt(max(0,1-((max(0,u-.80)/.2)**2.3)));r=max(r,.12)
            top_=(ank[1]+.012)*(1-smooth(.27,.70,u))+(.066)*smooth(.27,.70,u)-.022*smooth(.62,1,u);top_=top_*(1-.10*(u<.04));hw.append(h_)
            an=np.linspace(0,2*np.pi,21)[:-1];cx,cy=np.cos(an),np.sin(an);pw=np.sign(cx)*abs(cx)**.75;yy=np.where(cy>0,.022+(top_-.022)*cy**.85,.022+.018*cy);nar=1-.42*np.clip(cy,0,1)**1.5*(1-smooth(.35,.8,u)*.4)
            sec.append(a*[1,0,1]+ax*x+sdv*(mid_+pw*h_*r*nar)[:,None]+np.outer(yy,[0,1,0]))
            ys=np.where(cy>0,.024,-.0+.004*smooth(.75,1,u));so.append(a*[1,0,1]+ax*(x+(.004 if u>.5 else -.004))+sdv*(mid_+np.sign(cx)*abs(cx)**.6*(h_+.006)*max(r,.2))[:,None]+np.outer(ys+.012*smooth(.8,1,u),[0,1,0]))
        for sc,rg in((sec,SHOE),(so,SOLE)):
            p,f=loft(sc);tw=smooth(J[to][2]-.025,J[to][2]+.02,p[:,2]);wq=np.zeros((len(p),len(KEEP)));wq[:,fo]=1-tw;wq[:,to]=tw;ms_.append(Me(p,wq,f,None,rg))
    # 눈
    for sd in 'lr':
        e=tri(F[f'helper-{sd}-eye']);m=Me(P,onehot(len(P),4),e,np.zeros((len(P),2)),EYE).compact();ms_.append(recolor(m,lambda q:np.linalg.norm(q.p[:,:2]-m.p[:,:2].mean(0)*[1,1],axis=1)-.0066,IRIS))
    # 머리카락
    hb=full.w[:,4]>.5;hp=full.p;ey=P[np.unique(tri(F['helper-l-eye']))].mean(0);cy=ey[1]
    def hl(p):
        z=p[:,2]-hd[2];y=p[:,1]-cy;ln=np.interp(z,[-.12,-.02,.015,.045,.07,.09,.13],[-.075,-.05,.004,.028,.05,.066,.07] if sex=='m' else [-.08,-.05,.0,.022,.046,.062,.066]);an_=np.arctan2(p[:,0],z);ln=ln+(.007*np.sin(an_*7+.6)+.004*np.sin(an_*17))*(z>.03);return ln-y
    cap=Me(hp,full.w,full.f[hb[full.f].all(1)],None,HAIR);dd=hl(cap.p);ear=(abs(cap.p[:,0])>.068)&(cap.p[:,1]<cy+.028)&(cap.p[:,2]<hd[2]+.05)&(cap.p[:,2]>hd[2]-.022);dd=np.where(ear,.01,dd)
    cap=clip(Me(cap.p,cap.w,cap.f[~((hp[:,2]>ey[2]-.012)&(hp[:,1]<cy+.035))[cap.f].any(1)],cap.uv,cap.r),dd)
    # uv 이음새로 갈라진 정점 합치기
    uq,iv=np.unique(np.round(cap.p,5),axis=0,return_inverse=True);iv=iv.ravel();fi=np.zeros(len(uq),int);fi[iv]=np.arange(len(iv));cap=Me(cap.p[fi],cap.w[fi],iv[cap.f],None,HAIR)
    cap=Me(cap.p,onehot(len(cap.p),4),cap.f,None,HAIR);cap=subdiv(cap,0) if detail>1 else cap
    n=norm(cap.p,cap.f);ed=np.clip(-hl(cap.p)/.035,0,1);tp_=smooth(cy+.03,cy+.1,cap.p[:,1]);ang=np.arctan2(cap.p[:,0],cap.p[:,2]-hd[2]);st=np.sin(ang*23+cap.p[:,1]*60)+np.sin(ang*41-cap.p[:,1]*30)+np.sin(ang*13+cap.p[:,2]*90)
    vol=hair.get('vol',.02);cap.p=cap.p+n*((.004+vol*ed*(.35+.65*tp_))*(1+.11*st))[:,None]
    ms_.append(hem(cap,.012,norm(cap.p,cap.f)))
    if hair.get('long'):
        yb=neck[1]-hair['long'];a=np.linspace(-2.35,2.35,31);sec=[]
        # 귀 뒤로 흘러내리는 긴 머리: 두상 둘레 단면을 아래로
        top_=cap.p;cz=hd[2]-.005;rows=np.linspace(cy+.035,yb,11);pp=[];
        for i,y in enumerate(rows):
            k=i/10;sl_=top_[abs(top_[:,1]-max(y,cy-.02))<.02];rx=np.abs(sl_[:,0]).max()+.004;rz=cz-sl_[:,2].min()+.004;rx=rx*(1+.10*k);rz=rz*(1-.10*np.sin(k*3.1))+.02*k
            aa=a*(1-.05*k);r=1+.02*np.sin(a*17)+.012*np.sin(a*31+k*4);pp.append(np.c_[np.sin(aa)*rx*r,np.full(31,y)+.012*np.sin(a*9)*(k>.95),cz-np.cos(aa)*rz*r])
        p=np.concatenate(pp);f=[]
        for i in range(10):
            for j in range(30):q=i*31+j;f+=[(q,q+31,q+1),(q+1,q+31,q+32)]
        f=np.array(f);wq=np.zeros((len(p),len(KEEP)));k=smooth(neck[1]+.05,neck[1]-.06,p[:,1])*.6;wq[:,4]=1-k;wq[:,2]=k;n=norm(p,f)
        if (n[:,2]*(p[:,2]-cz)).mean()<0:f=f[:,::-1]
        ms_.append(hem(Me(p,wq,f,None,HAIR),.018,norm(p,f)))
    if hair.get('pony'):
        c0=np.array([0,cy+.035,cap.p[:,2].min()+.012]);sec=[]
        for u in np.linspace(0,1,12):
            q=c0+np.array([0,.018*np.sin(min(1,u*4)*1.57)-.26*u**1.35,-.055*np.sin(min(1,u*2.2)*1.57)-.012*u]);r=.011+.019*np.sin(np.pi*min(1,u*1.12+.1))**.8 if u<.98 else .004;an=np.linspace(0,6.283,13)[:-1];sec.append(q+np.c_[np.cos(an)*r*(1+.14*np.sin(an*5)),np.sin(an)*r*.25,np.sin(an)*r*(1+.1*np.cos(an*6))])
        p,f=loft(sec);wq=onehot(len(p),4);ms_.append(Me(p,wq,f,None,HAIR))
    if hair.get('helmet'):
        # 자전거 헬멧: 반구를 두상에 맞춰 늘리고 골을 낸다
        c0=np.array([0,cy+.042,hd[2]+.005]);cp=cap.p;rx=np.abs(cp[:,0]).max()+.016;rz=(cp[:,2].max()-cp[:,2].min())/2+.028;c0[2]=(cp[:,2].max()+cp[:,2].min())/2;ry=cp[:,1].max()-c0[1]+.02;pp=[];N=48;Mm=12
        for i in range(Mm+1):
            e=i/Mm*np.pi/2;an=np.linspace(0,2*np.pi,N+1)[:-1];s_=np.cos(e)**.8;x=np.sin(an)*rx*s_;z=np.cos(an)*rz*s_*(1+.10*(np.cos(an)<0)*np.cos(an)**2);rib=np.cos(x/rx*np.pi*4.5);y=ry*np.sin(e)**.9*(1+.045*rib*(e>.35));pp.append(np.c_[x,y-(.018*np.cos(an*2)+.004)*(e<.2),z]+c0)
        p,f=loft(pp,False);r_=np.full(len(p),HAT);x=p[:,0]/rx;v=(np.abs(((x*2.25+.5)%1)-.5)<.17)&(p[:,1]>c0[1]+.03)&(np.abs(p[:,2]-c0[2])<rz*.8);r_[v]=IRIS;m=Me(p,onehot(len(p),4),f,None,r_);
        if (norm(p,f)*(p-c0)).sum()<0:m.f=m.f[:,::-1]
        # 색 경계는 면 단위로 나눈다
        fr=np.sort(r_[m.f],1)[:,1];m=join([Me(m.p,m.w,m.f[fr==k],None,k).compact() for k in np.unique(fr)]);ms_.append(hem(m,.02,norm(m.p,m.f)))
    if hair.get('cap'):
        cp=cap.p;c0=np.array([0,cy+.05,(cp[:,2].max()+cp[:,2].min())/2]);q=clip(Me(cap.p,cap.w,cap.f,None,HAT),c0[1]-cap.p[:,1]);n=norm(q.p,q.f);q.p=q.p+n*.006;q.r[:]=HAT;ms_.append(hem(q,.01,n))
        zf=q.p[:,2].max();pp=[];a=np.linspace(-1.05,1.05,13)
        for k in np.linspace(0,1,5):pp.append(np.c_[np.sin(a)*(.078+.004*k),np.full(13,c0[1]+.006)-.02*k*k-.022*np.sin(a)**2,zf-.078+np.cos(a)*.078+k*.066*np.cos(a)**.6])
        p=np.concatenate(pp);f=np.array([t_ for i in range(4) for j in range(12) for t_ in((i*13+j,i*13+13+j,i*13+j+1),(i*13+j+1,i*13+13+j,i*13+14+j))]);f=f if norm(p,f)[:,1].mean()>0 else f[:,::-1];ms_.append(hem(Me(p,onehot(65,4),f,None,HAT),.004,norm(p,f)))
    return join(ms_),J,B,dict(eye=ey,neck=neck)
def bake(sex,B,info,S=1024):
    # 살결 그림: uv 공간에 위치를 펼쳐 눈썹, 입술, 볼, 수염 자국을 칠한다
    pos=np.zeros((S,S,3),'f4');mk=np.zeros((S,S),bool);nr=np.zeros((S,S,3),'f4');uq,iv=np.unique(np.round(B.p,6),axis=0,return_inverse=True);n0=norm(uq,iv.ravel()[B.f]);n=n0[iv.ravel()]
    for a,b,c in B.f:
        t=B.uv[[a,b,c]]*[S,-S]+[0,S];x0,y0=np.floor(t.min(0)).astype(int)-1;x1,y1=np.ceil(t.max(0)).astype(int)+1;x0,y0=max(x0,0),max(y0,0);x1,y1=min(x1,S-1),min(y1,S-1)
        if x1<x0 or y1<y0:continue
        X,Y=np.meshgrid(np.arange(x0,x1+1),np.arange(y0,y1+1));d=(t[1,1]-t[2,1])*(t[0,0]-t[2,0])+(t[2,0]-t[1,0])*(t[0,1]-t[2,1])
        if abs(d)<1e-9:continue
        u=((t[1,1]-t[2,1])*(X+.5-t[2,0])+(t[2,0]-t[1,0])*(Y+.5-t[2,1]))/d;v=((t[2,1]-t[0,1])*(X+.5-t[2,0])+(t[0,0]-t[2,0])*(Y+.5-t[2,1]))/d;w=1-u-v;m=(u>=-.08)&(v>=-.08)&(w>=-.08)
        q=u[...,None]*B.p[a]+v[...,None]*B.p[b]+w[...,None]*B.p[c];pos[Y[m],X[m]]=q[m];nr[Y[m],X[m]]=(u[...,None]*n[a]+v[...,None]*n[b]+w[...,None]*n[c])[m];mk[Y[m],X[m]]=1
    e=info['eye'];p=pos-np.array([0,e[1],0]);x=np.abs(p[...,0]);y=p[...,1];z=p[...,2];fr=(z>e[2]-.045)&(np.abs(y)<.14)
    base=np.array([.80,.605,.49]) if sex=='m' else np.array([.875,.695,.59]);c=np.ones((S,S,3))*base
    rng=np.random.default_rng(1);nn=nd.gaussian_filter(rng.normal(size=(S,S)),1.2);nn/=nn.std();n2=nd.gaussian_filter(rng.normal(size=(S,S)),14);n2/=n2.std();c*=(1+nn*.012+n2*.018)[...,None]
    G=lambda a,b:np.exp(-(a*a+b*b));mix=lambda k,col:c*(1-k[...,None])+np.array(col)*k[...,None]
    ch=G((x-.045)/.022,(y+.038)/.02)*fr;c=mix(ch*(.28 if sex=='f' else .16),[.86,.42,.36])
    ns=G(x/.016,(y+.045)/.012)*fr;c=mix(ns*.12,[.8,.4,.33])
    # 입술: 메시 입 위치를 찾는다
    lipc=info['lip'];ly=pos[...,1]-lipc[1];lx=x/(.0245);up=.0075*(1-lx**2)*(1-.25*np.exp(-(lx/.16)**2));lo=-.0095*(1-lx**2.2);lk=smooth(0,.0022,np.minimum(up-ly,ly-lo))*(lx<1)*(z>lipc[2]-.02)*fr;c=mix(lk*(.72 if sex=='f' else .42),[.74,.31,.31] if sex=='f' else [.66,.38,.33]);ml=np.exp(-(ly/.0011)**2)*(lx<1.02)*fr*(z>lipc[2]-.022);c=mix(ml*.55,[.28,.11,.1])
    # 눈썹
    t=(x-.013)/.040;by=.0215+.0065*np.sin(np.clip(t,0,1)*2.2)-.0045*np.clip(t,0,1)**3;th=(.0052 if sex=='m' else .0036)*(1-.6*np.clip(t,0,1)**2);br=smooth(1,.35,np.abs(y-by)/th)*smooth(-.04,.1,t)*smooth(1.05,.85,t)*(z>e[2]-.03)*fr;hs=.72+.28*np.sin((x*1500+y*900));c=mix(np.clip(br*hs*(.88 if sex=='m' else .7),0,1),[.10,.075,.06])
    # 눈 둘레 그늘과 속눈썹
    ex=(x-abs(e[0]))/.0185;ed=np.sqrt(ex**2+((y-.0005)/.0105)**2);c=mix(np.exp(-((ed-1.02)/.17)**2)*fr*.55*(.55+.45*np.sign(y)),[.16,.09,.07]);c=mix(np.exp(-((ed-1.35)/.4)**2)*fr*.12,[.5,.3,.25])
    if sex=='m':bd=smooth(-.03,-.07,y)*fr*smooth(.075,.05,np.abs(y+.075));c=mix(bd*.10,[.35,.32,.32])
    # 아래를 보는 면은 살짝 어둡게
    c*=(1-.20*np.clip(-nr[...,1],0,1)**1.4)[...,None]
    c[~mk]=0;d,ix=nd.distance_transform_edt(~mk,return_indices=True);c=c[ix[0],ix[1]]
    Image.fromarray((np.clip(c,0,1)*255).astype('uint8')).save(OUT+f'skin_{sex}.jpg',quality=88)
def lipcenter(P):
    q=P[np.unique(tri(F['helper-upper-teeth']))];r=P[np.unique(tri(F['helper-lower-teeth']))];return q,r
def simp(m,ratio):
    # 색 구역을 지키며 줄이기: 구역별로 줄이고 가까운 정점의 속성을 물려받는다
    if ratio>=1:return m
    o=[]
    for r in np.unique(m.r):
        f=m.f[(m.r[m.f]==r).all(1)]
        if not len(f):continue
        q=Me(m.p,m.w,f,m.uv,m.r).compact()
        uq,iv=np.unique(np.round(q.p,5),axis=0,return_inverse=True);iv=iv.ravel();ff=iv[q.f];ff=ff[(ff[:,0]!=ff[:,1])&(ff[:,1]!=ff[:,2])&(ff[:,0]!=ff[:,2])]
        k=ratio if len(ff)>60 else 1
        if r in(EYE,IRIS):k=max(ratio,.5)
        p2,f2=fs.simplify(uq.astype('f4'),ff.astype('i4'),target_reduction=float(1-k)) if k<1 else (uq,ff)
        ix=cKDTree(q.p).query(p2)[1];uv=q.uv[ix]
        o.append(Me(np.asarray(p2,float),q.w[ix],np.asarray(f2),uv,np.full(len(p2),r)))
    return join(o)
def fixseam(m):
    # uv가 끊긴 면(이음새) 바로잡기: 면 안에서 uv 차이가 크면 한 정점 값으로
    u=m.uv[m.f];bad=(np.ptp(u,axis=1).max(1)>.12)&(m.r[m.f[:,0]]==SK)
    if not bad.any():return m
    f=m.f.copy();P=[m.p];Wt=[m.w];U=[m.uv];R=[m.r];n=len(m.p)
    k=np.nonzero(bad)[0];a=f[k,0];
    for c in(1,2):
        P.append(m.p[f[k,c]]);Wt.append(m.w[f[k,c]]);U.append(m.uv[a]);R.append(m.r[f[k,c]]);f[k,c]=n+np.arange(len(k));n+=len(k)
    return Me(np.concatenate(P),np.concatenate(Wt),f,np.concatenate(U),np.concatenate(R))
def pack(name,m,J):
    # 정점: 위치(i16 0.1mm) 법선(i8) uv(u16) 색구역(u8) 뼈4(u8) 무게4(u8)
    uq,iv=np.unique(np.round(m.p,5),axis=0,return_inverse=True);iv=iv.ravel();fn=norm(uq,iv[m.f]);n=fn[iv];wi=np.argsort(-m.w,1)[:,:4];wv=np.take_along_axis(m.w,wi,1);wv=wv/wv.sum(1,keepdims=True);wq=np.round(wv*255).astype(int);wq[:,0]+=255-wq.sum(1)
    N=len(m.p);assert N<65536
    b=np.round(m.p*10000).astype('<i2').tobytes()+np.round(np.clip(m.uv,0,1)*65535).astype('<u2').tobytes()+np.round(n*127).astype('i1').tobytes()+m.r.astype('u1').tobytes()+wi.astype('u1').tobytes()+wq.astype('u1').tobytes();b+=b'\0'*((-len(b))%4)+m.f.astype('<u2').tobytes();b+=b'\0'*((-len(b))%4)
    print(name,N,len(m.f));return dict(n=name,v=N,t=len(m.f),j=np.round(J,4).ravel().tolist()),b
VAR=[
 ('runM','m',dict(leg=.62,be=.012,bf=.022,sl=.62,te=.010,se=.012,tl=.09,side=1,bstripe=1,nk=-.012,sockh=.05),dict(vol=.026),1),
 ('runF','f',dict(leg=1.55,be=.0025,bf=.0,sl=-.0,te=.0035,tl=.10,side=1,nk=-.012,sockh=.02),dict(vol=.012,pony=1),1),
 ('bikeM','m',dict(leg=.72,be=.003,bf=.001,sl=.66,te=.005,se=.002,tl=.08,tstripe=1,nk=.045,sockh=.11,bstripe=1),dict(vol=.012,helmet=1),1),
 ('bikeF','f',dict(leg=.72,be=.003,bf=.001,sl=.6,te=.004,se=.002,tl=.10,tstripe=1,nk=.045,sockh=.11,bstripe=1),dict(vol=.01,helmet=1,pony=1),1),
 ('p0','m',dict(leg=1.93,be=.012,bf=.014,sl=.55,te=.014,se=.016,tl=.10,nk=-.008),dict(vol=.028),.17),
 ('p1','m',dict(leg=1.93,be=.012,bf=.012,sl=1.93,te=.017,se=.008,tl=.14,suit=1,nk=.04),dict(vol=.022),.17),
 ('p2','m',dict(leg=1.93,be=.013,bf=.016,sl=1.9,te=.022,se=.012,tl=.12,nk=.05),dict(vol=.02,cap=1),.17),
 ('p3','f',dict(leg=1.93,be=.008,bf=.022,sl=1.85,te=.012,se=.010,tl=.09,nk=.02,vn=.05),dict(vol=.016,long=.10),.17),
 ('p4','f',dict(leg=.12,be=.004,bf=.0,skirt=.52,sl=.6,te=.010,se=.012,tl=.02,nk=.02,vn=.04),dict(vol=.016,long=.20),.17),
 ('p5','f',dict(leg=1.93,be=.004,bf=.004,sl=1.9,te=.024,se=.016,tl=.26,nk=.05),dict(vol=.02,long=.02),.17)]
if __name__=='__main__':
    os.makedirs(OUT,exist_ok=True);H=[];blob=b'';done=set()
    for name,sex,c,h,ratio in VAR:
        m,J,B,info=make(sex,c,h);f=fixseam(m)
        if sex not in done:
            done.add(sex);pp=B.p;e=info['eye'];ce=pp[(abs(pp[:,0])<.003)&(pp[:,2]>e[2]-.01)&(pp[:,1]<e[1]-.05)&(pp[:,1]>e[1]-.085)];q=ce[np.argsort(ce[:,1])]
            info['lip']=np.array([0,e[1]-.0735 if sex=='m' else e[1]-.0675,e[2]+.01]);print('lip prof',np.round((q[:,1:]-e[1:])*1000).astype(int).tolist()[:30]);bake(sex,B,info)
        for lod,r in((0,ratio),(1,.03)) if ratio<1 else ((0,.8),):
            d,b=pack(name+('' if not lod else 'L'),fixseam(simp(m,r)),J);d['o']=len(blob);d['sex']=sex;blob+=b;H.append(d)
    hj=json.dumps(H,separators=(',',':')).encode();hj+=b' '*((-len(hj))%4)
    open(OUT+'people.bin','wb').write(gzip.compress(struct.pack('<I',len(hj))+hj+blob,9,mtime=0));print(os.path.getsize(OUT+'people.bin'))
