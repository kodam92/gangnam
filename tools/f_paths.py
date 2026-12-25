# 스토리 길 다듬기: 지하철 입구와 건물, 가로 시설물을 비켜 간다. e_pack.py 다음에 실행
import json,pickle,numpy as np,shapely
from shapely.geometry import Point,LineString,Polygon
OUT='/home/user/gangnam/data/';w=json.load(open(OUT+'world.json'));C=pickle.load(open('raw/C.pkl','rb'))
import gzip,struct
b=open(OUT+'chunks.bin','rb').read();ix=struct.unpack('<1152I',b[:4608]);W=6144;polys=[];posts=[]
SOLID={1:.14,2:.22,3:.1,5:2.2,6:.6,7:.4,8:.5,9:.62,10:.2,11:.16,12:.28,13:.06,14:3.4,15:1.4,16:.95,17:4.3,18:.45,19:.1,20:.22,0:.25}
for k in range(576):
    o,l=ix[2*k],ix[2*k+1];D=json.loads(gzip.decompress(b[4608+o:4608+o+l]));ox,oz=-W/2+k%24*256,-W/2+k//24*256
    for q in D['b']:
        r=q[6];pt=[];x=z=0
        for i in range(0,len(r),2):
            if i==0:x,z=r[0],r[1]
            else:x+=r[i];z+=r[i+1]
            pt.append((x/100+ox,z/100+oz))
        p=Polygon(pt);
        if not p.is_valid:p=p.buffer(0)
        polys.append(p)
    for p in D['p']:
        if p[0]==21:
            y=p[3]/100;f=np.array([np.sin(y),np.cos(y)]);n=np.array([f[1],-f[0]]);c=np.array([p[1]/100+ox,p[2]/100+oz]);posts.append(Polygon([c+f*2.5+n,c+f*2.5-n,c-f*2.5-n,c-f*2.5+n]).buffer(.45))
        if p[0] in SOLID:posts.append(Point(p[1]/100+ox,p[2]/100+oz).buffer(SOLID[p[0]]+.45,4))
ex=[]
for s in w['stations']:
    for x,z,dx,dz in s['ex']:
        n=(-dz,dx);ex.append(Polygon([(x+dx*a-dz*c,z+dz*a+dx*c) for a,c in((-7.2,-2.0),(7.2,-2.0),(7.2,2.0),(-7.2,2.0))]).buffer(.35))
print(len(polys),shapely.area(np.array(polys)).mean())
hard=[p.buffer(.7) for p in polys]+ex;ht=shapely.STRtree(hard);st=shapely.STRtree(posts);roads=shapely.STRtree([p['g'] for p in C['pieces']]);rg=[p['g'] for p in C['pieces']]
free=lambda x,z:not len(ht.query(Point(x,z),predicate='within')) and not len(st.query(Point(x,z),predicate='within'))
wat=shapely.STRtree(shapely.difference(np.array(pickle.load(open('raw/A.pkl','rb'))['water']),shapely.union_all([LineString(d['p']).buffer(d['w']/2-.4,cap_style='square') for d in w['decks']])))
def onroad(x,z):
    k=int(roads.nearest(Point(x,z)));return rg[k].distance(Point(x,z))<C['pieces'][k]['w']/2+.35
for s in w['stages']:
    src=s.get('raw') or s['path'];p=[tuple(a) for a in src];L=LineString(p);pts=[];last=0;bad=0;fix=0
    for d in np.arange(0,L.length,2.5):
        a=np.array(L.interpolate(d).coords[0]);c=np.array(L.interpolate(min(L.length,d+2)).coords[0]);c0=np.array(L.interpolate(max(0,d-2)).coords[0]);v=(c-c0)/(np.hypot(*(c-c0)) or 1);n=np.array([-v[1],v[0]]);best=None
        r0=onroad(*a);bc=1e9
        for o in sorted(np.arange(-8,8.01,.4),key=lambda o:abs(o-last*.8)+.35*abs(o)):
            q=a+n*o;c_=abs(o-last*.8)+.35*abs(o)
            if c_>=bc:break
            if free(*q):
                c_+=0 if r0 else 5*onroad(*q)
                if c_<bc:bc=c_;best=q;bo=o
        if best is not None:last=bo
        if best is None:bad+=1;continue
        fix+=abs(last)>.3;pts.append(best)
    P=np.array(pts)
    for _ in range(3): # 매끄럽게, 막힌 곳으로는 옮기지 않는다
        M=(P[:-2]+P[1:-1]*2+P[2:])/4
        for i,m in enumerate(M):
            if free(*m):P[i+1]=m
    hit=sum(1 for i in range(len(P)-1) if len(ht.query(LineString(P[i:i+2]),predicate='intersects')))
    # 아직 막힌 곳은 0.8 m 격자에서 돌아가는 길을 찾는다
    import heapq
    blk=lambda a,b:len(ht.query(LineString([a,b]),predicate='intersects'))>0
    i=0;Q=[P[0]]
    while i<len(P)-1:
        if not blk(P[i],P[i+1]):Q.append(P[i+1]);i+=1;continue
        a=max(0,i-5);b=min(len(P)-1,i+7)
        while b<len(P)-1 and b-i<30 and any(blk(P[k],P[k+1]) for k in range(b-3,min(b+3,len(P)-1))):b+=3
        del Q[-(i-a):];A0=P[a];B0=P[min(b,len(P)-1)];g=.8;lo=np.minimum(A0,B0)-22;N_=np.ceil((np.maximum(A0,B0)+22-lo)/g).astype(int);S_=tuple(((A0-lo)/g).round().astype(int));E_=tuple(((B0-lo)/g).round().astype(int));ds={S_:0};pv={};h=[(0,0,S_)];fc={}
        def cost(u):
            if u not in fc:
                q=lo+np.array(u)*g;k=int(roads.nearest(Point(q)));fc[u]=0 if not free(*q) else(4 if rg[k].distance(Point(q))<C['pieces'][k]['w']/2 else 1)
            return fc[u]
        ok=False
        while h:
            _,d,u=heapq.heappop(h)
            if u==E_:ok=True;break
            if d>ds[u]:continue
            for dx in(-1,0,1):
                for dy in(-1,0,1):
                    v=(u[0]+dx,u[1]+dy)
                    if (dx,dy)==(0,0) or not(0<=v[0]<N_[0] and 0<=v[1]<N_[1]):continue
                    c=cost(v)
                    if not c and v!=E_:continue
                    e=d+(c or 1)*np.hypot(dx,dy)
                    if e<ds.get(v,1e9):ds[v]=e;pv[v]=u;heapq.heappush(h,(e+np.hypot(v[0]-E_[0],v[1]-E_[1]),e,v))
        if ok:
            r=[];u=E_
            while u!=S_:r.append(lo+np.array(u)*g);u=pv[u]
            r=r[::-1];Q+=r[::3]+[r[-1]] if len(r)%3!=1 else r[::3]
        else:Q.append(B0);print('no way',B0)
        i=min(b,len(P)-1)
    P=np.array(Q);hit=sum(1 for i in range(len(P)-1) if blk(P[i],P[i+1]))
    s.setdefault('raw',src);s['path']=[[round(float(x),1),round(float(z),1)] for x,z in P];T=np.array(P);cp=[]
    for c in s.get('rawcp') or s['cp']:
        k=int(np.argmin(np.hypot(*(T-c).T)));cp.append(s['path'][k])
    s.setdefault('rawcp',s['cp']);s['cp']=cp;s['len']=round(float(np.hypot(*np.diff(P,axis=0).T).sum()));print(s['t'],s['len'],'pts',len(P),'moved',int(fix),'dropped',bad,'still blocked',hit)
# 끝점을 목적지 바로 앞까지 잇는다: 1.5 m 격자에서 갈 수 있는 곳 가운데 목적지에 가장 가까운 자리
def extend(s,goal,g=1.5,near=0,m=90):
    e=np.array(s['path'][-1]);goal=np.array(goal,float);lo=np.minimum(e,goal)-m;N_=((np.maximum(e,goal)+m-lo)/g).astype(int);fc={};S_=tuple(((e-lo)/g).round().astype(int));ds={S_:0};pv={};h=[(0,S_)];best=(1e9,S_)
    def cost(u):
        if u not in fc:q=lo+np.array(u)*g;fc[u]=0 if not free(*q) or len(wat.query(Point(q),predicate='intersects')) else(3 if onroad(*q) else 1)
        return fc[u]
    while h:
        d,u=heapq.heappop(h)
        if d>ds[u]:continue
        r=float(np.hypot(*(lo+np.array(u)*g-goal)))
        if r<best[0]:best=(r,u)
        if r<=near+g:break
        for dx,dy in((1,0),(-1,0),(0,1),(0,-1),(1,1),(1,-1),(-1,1),(-1,-1)):
            v=(u[0]+dx,u[1]+dy)
            if not(0<=v[0]<N_[0] and 0<=v[1]<N_[1]):continue
            c=cost(v)
            if not c or (dx and dy and not(cost((u[0]+dx,u[1])) and cost((u[0],u[1]+dy)))):continue
            k=d+c*np.hypot(dx,dy)
            if k<ds.get(v,1e9):ds[v]=k;pv[v]=u;heapq.heappush(h,(k,v))
    r=[];u=best[1]
    while u!=S_:r.append(lo+np.array(u)*g);u=pv[u]
    r=np.array(r[::-1][::2]+([r[0]] if len(r)%2==0 else []));acc=0;prev=e
    for i,q in enumerate(r):
        acc+=np.hypot(*(q-prev));prev=q
        if acc>105 and len(r)-i>25:s['cp'].append([round(float(v),1) for v in q]);acc=0
    s['path']+=[[round(float(a),1),round(float(b),1)] for a,b in r];P=np.array(s['path']);s['len']=round(float(np.hypot(*np.diff(P,axis=0).T).sum()));print('extend',s['t'],'left',round(best[0]),'len',s['len'],'end',s['path'][-1])
a=w['stages'][0];a['path']=a['path'][:a['path'].index(a['cp'][-1])+1] # 도서관 반대쪽으로 갔다 오는 끝부분은 뺀다
extend(w['stages'][0],(2269,-2116));extend(w['stages'][5],(150,2380),m=420)
json.dump(w,open(OUT+'world_full.json','w'),ensure_ascii=False,separators=(',',':'))
for s in w['stages']:
    s.pop('raw');s.pop('rawcp');e=s['path'][-1];d=float(np.hypot(s['cp'][-1][0]-e[0],s['cp'][-1][1]-e[1])) # 마지막 확인 지점은 길의 끝
    if d>30:s['cp'].append(e)
    else:s['cp'][-1]=e
    print(s['t'],'cp',len(s['cp']))
json.dump(w,open(OUT+'world.json','w'),ensure_ascii=False,separators=(',',':'))
