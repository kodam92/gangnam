# 교차로, 차선, 횡단보도, 정지선, 교통 그래프, 가로시설, 지하철 출입구
from common import *
from shapely.ops import linemerge
import time;t0=time.time()
def tick(*m):print(f'{time.time()-t0:5.1f}s',*m,flush=True)
A=pickle.load(open('raw/A.pkl','rb'));B=pickle.load(open('raw/B.pkl','rb'));hz=Terr(A['h']);R=A['R'];nodes=A['nodes']
def cidx(x,z):return min(NC-1,max(0,int((x+W/2)//CH))),min(NC-1,max(0,int((z+H/2)//CH)))
ins=lambda x,z,m=3:abs(x)<W/2-m and abs(z)<H/2-m
def right(v):return np.array([-v[1],v[0]])
def frame(g,s):
    a=np.array(g.interpolate(max(0,s-.6)).coords[0]);b=np.array(g.interpolate(min(g.length,s+.6)).coords[0]);v=(b-a)/(np.hypot(*(b-a)) or 1);return np.array(g.interpolate(s).coords[0]),v
M=[r for r in R if not r['deck'] and r['k']<4 and not r['link'] and not r['exp']]
fl=[r['g'].buffer(r['w']/2,cap_style='flat') for r in M];ft=shapely.STRtree(fl)
def ang(g):
    a=np.array(g.coords[0]);b=np.array(g.coords[-1]);v=b-a;return np.arctan2(v[1],v[0])
an=[ang(r['g']) for r in M];pz=[]
ia,ib=ft.query(fl,predicate='intersects')
for i,j in zip(ia,ib):
    if i>=j:continue
    d=abs((an[i]-an[j]+np.pi/2)%np.pi-np.pi/2)
    if d<np.radians(28):continue
    if min(M[i]['g'].length,M[j]['g'].length)<4 and M[i]['n']==M[j]['n']:continue
    q=fl[i].intersection(fl[j])
    if q.area>6:pz.append(q)
z=shapely.union_all(pz).buffer(3.5).buffer(-3.5);zones=[p.convex_hull if p.convex_hull.area<p.area*1.35 else p for p in polys(z)]
# 가까운 구역은 하나의 교차로로
zu=polys(shapely.union_all([p.buffer(5) for p in zones]));zones=[];zo=shapely.union_all(polys(z))
for p in zu:
    q=p.intersection(zo);q=q.convex_hull if q.convex_hull.area<q.area*1.6 else p.buffer(-4.5)
    if q.area>20:zones.append(q)
zt=shapely.STRtree(zones);ZU=shapely.union_all(zones);tick('zones',len(zones))
# 같은 도로를 이어 붙인다
grp=collections.defaultdict(list)
for r in M:grp[r['n'],r['k'],r['ow'],r['w'],r['sw']].append(r)
edges=[] # 한 방향 차로 묶음
MK=[[[] for _ in range(NC)] for _ in range(NC)]
def put(kind,pts,extra=0):
    p=np.asarray(pts,float);c=p.mean(0)
    if not ins(*c):return
    i,j=cidx(*c);MK[i][j].append((kind,extra,p))
def offs(g,o):
    if abs(o)<.01:return [g]
    q=g.offset_curve(-o if False else o,join_style='mitre',mitre_limit=2)
    return [l for l in shapely.get_parts(q) if l.geom_type=='LineString' and l.length>1]
# shapely: 양수=진행 왼쪽(수학 좌표). z가 남쪽이므로 화면에서는 오른쪽이 된다
def strip(kind,g,o,extra=0):
    for l in offs(g,o):
        l=l.simplify(.03);n=max(1,int(np.ceil(l.length/40)))
        for q in range(n):
            s=substring(l,q/n,(q+1)/n,normalized=True)
            if s.length>.4:put(kind,s.coords,extra)
arms=[];cwalks=[];pieces=[]
for (n,k,o,w,sw),rs in grp.items():
    m=linemerge([r['g'] for r in rs],directed=True) if len(rs)>1 else rs[0]['g']
    for l in shapely.get_parts(m):
        cut=l.difference(ZU)
        for s in shapely.get_parts(cut):
            if s.geom_type!='LineString' or s.length<2:continue
            pieces.append(dict(n=n,k=k,ow=o,w=w,sw=sw,g=s,gap=np.median([r.get('gap',99) for r in rs])))
def zat(q):
    i=zt.query_nearest(shapely.Point(q),max_distance=1.2);return int(i[0]) if len(i) else -1
bus_c=[p for p in pieces if p['n'] in('강남대로',) and p['ow']]
for p in pieces:
    g=p['g'];p['za'],p['zb']=zat(g.coords[0]),zat(g.coords[-1]);w=p['w'];L0=g.length
    lanes=max(1,round((w-.8)/3.25)) if p['ow'] else max(2,2*round((w-.8)/2/3.25));lw=(w-.8)/lanes;p['lanes'],p['lw']=lanes,lw
    # 횡단보도와 정지선
    ca=cb=0;long=L0>(34 if p['k']<3 else 24)
    for end,zz in((0,p['za']),(1,p['zb'])):
        if zz<0 or not long:continue
        s=4.2 if end==0 else L0-4.2;c,v=frame(g,s);hw=w/2-.35;nr=right(v);ln=5 if p['k']<3 else 4
        cw=(c-nr*hw,c+nr*hw);put('zebra',cw,ln);cwalks.append((zz,c,v,hw,p['k']))
        sg=1 if end else -1 # 들어오는 방향
        sl=c-v*sg*(ln/2+2.2);inc=(p['ow'] and end==1)or not p['ow']
        if inc:
            a_=sl+right(v*sg)*hw;b_=sl-right(v*sg)*(hw if p['ow'] else -.15);put('stop',(a_,b_))
            arms.append(dict(z=zz,p=c,v=v*sg,hw=hw,ow=p['ow'],k=p['k'],lanes=lanes if p['ow'] else lanes//2,stop=sl))
        if end==0:ca=9.2
        else:cb=9.2
    if L0-ca-cb<3:continue
    c=substring(g,ca,L0-cb)
    if p['ow']:
        gap=p['gap']<2.5
        strip('yellow2' if gap else 'yellow',c,-(w/2-.22))
        strip('edge',c,w/2-.3)
        for i in range(1,lanes):
            o_=-w/2+.4+lw*i;busl=i==1 and p['n']=='강남대로'
            strip('blue' if busl else 'dash',c,o_)
            if p['zb']>=0 and c.length>45 and not busl:strip('solid',substring(c,c.length-28,c.length),o_)
    else:
        strip('yellow2',c,0);strip('edge',c,w/2-.3);strip('edge',c,-(w/2-.3))
        for i in range(1,lanes//2):
            strip('dash',c,lw*i);strip('dash',c,-lw*i)
    # 화살표
    for end in(1,0):
        if end==0 and p['ow']:continue
        if (p['zb'] if end else p['za'])<0 or L0<70:continue
        for back in(20,52):
            if back+20>L0:continue
            q,v=frame(g,L0-back if end else back);v=v if end else -v;n_=lanes if p['ow'] else lanes//2
            for i in range(n_):
                o_=(-w/2+.4+lw*(i+.5)) if p['ow'] else lw*(i+.5)
                kind=0 if n_==1 else (1 if i==0 else 2 if i==n_-1 else 0) # 직진, 좌회전, 직진+우회전
                put('arrow',(q+right(v)*o_-v*2.2,q+right(v)*o_+v*2.2),kind)
    # 교통 그래프
    if L0>8:
        if p['ow']:edges.append(dict(g=g,w=w,n=lanes,lw=lw,o0=-w/2+.4,za=p['za'],zb=p['zb'],k=p['k']))
        else:
            edges.append(dict(g=g,w=w,n=lanes//2,lw=lw,o0=0,za=p['za'],zb=p['zb'],k=p['k']))
            edges.append(dict(g=g.reverse(),w=w,n=lanes//2,lw=lw,o0=0,za=p['zb'],zb=p['za'],k=p['k']))
tick('pieces',len(pieces),'arms',len(arms),'cw',len(cwalks),'edges',len(edges))
# 구간 가운데 횡단보도
infra=A['infra'];cwt=[c[1] for c in cwalks];pg=[p['g'] for p in pieces];pt_=shapely.STRtree(pg);alleyR=[r for r in R if not r['deck'] and r['k']==4];at=shapely.STRtree([r['g'] for r in alleyR]);mid=0
for x in infra:
    if x['class']!='crossing' or x['g'].geom_type!='Point':continue
    q=np.array(x['g'].coords[0])
    if not ins(*q,20) or(cwt and min(np.hypot(*(np.array(cwt)-q).T))<17):continue
    if len(zt.query(shapely.Point(q).buffer(3),predicate='intersects')):continue
    i=pt_.query_nearest(x['g'],max_distance=4)
    if len(i):
        p=pieces[int(i[0])];g=p['g'];s=g.project(x['g'])
        if s<12 or s>g.length-12:continue
        c,v=frame(g,s);hw=p['w']/2-.35;put('zebra',(c-right(v)*hw,c+right(v)*hw),4);cwt.append(c);cwalks.append((-1,c,v,hw,p['k']));mid+=1
    else:
        i=at.query_nearest(x['g'],max_distance=3)
        if len(i):
            r=alleyR[int(i[0])];g=r['g'];c,v=frame(g,g.project(x['g']));hw=r['w']/2-.2;put('zebra',(c-right(v)*hw,c+right(v)*hw),3);cwt.append(c);cwalks.append((-1,c,v,hw,4));mid+=1
tick('mid cw',mid)
# 골목: 흰 점선 가장자리, 노란 실선(주정차 금지), 일부 과속방지턱
rng=np.random.default_rng(5);bumps=[]
for r in alleyR:
    if r['w']>=5.5 and r['g'].length>25 and r['g'].intersects(box):
        strip('edge',substring(r['g'],3,r['g'].length-3),r['w']/2-.35);strip('edge',substring(r['g'],3,r['g'].length-3),-(r['w']/2-.35))
        if rng.random()<.3:
            c,v=frame(r['g'],r['g'].length*.5);put('bump',(c-right(v)*(r['w']/2-.2),c+right(v)*(r['w']/2-.2)),2)
# ---------- 가로 시설
WK={k:shapely.STRtree(d[0].get(2,[])) for k,d in B.items()}
def onwalk(x,z,m=.35):
    k=cidx(x,z);t=WK[k];q=shapely.Point(x,z)
    for i in t.query(q,predicate='within'):
        if t.geometries[i].exterior.distance(q)>m or True:
            return t.geometries[i].exterior.distance(q)>m
    return False
occ_={}
def claim(x,z,r=1.6):
    i,j=int(x//2),int(z//2);n=int(np.ceil(r/2))
    for a in range(i-n,i+n+1):
        for b in range(j-n,j+n+1):
            for q in occ_.get((a,b),()):
                if np.hypot(q[0]-x,q[1]-z)<max(r,q[2]):return False
    occ_.setdefault((i,j),[]).append((x,z,r));return True
P=[] # kind,x,z,yaw,extra
yaw=lambda v:float(np.arctan2(v[0],v[1])) # 모델 앞쪽(+z)이 v를 보도록
def add(kind,c,y,extra=0):P.append((kind,float(c[0]),float(c[1]),y,extra))
cwa=np.array([c[1] for c in cwalks]);cwr=np.array([c[3] for c in cwalks]);cwtree=__import__('scipy.spatial',fromlist=['x']).cKDTree(cwa)
# 신호등: 들어오는 방향마다 건너편에 기둥
for a in arms:
    if a['k']>3:continue
    v=a['v'];nr=right(v);side=a['p']+nr*(a['hw']+1.3)
    if ins(*side):
        claim(*side,1);add('signal',side,yaw(-v),(a['z'],min(9,max(3.5,a['hw']*(1 if a['ow'] else .6))),round(float(np.arctan2(v[1],v[0])),3)))
for zz,c,v,hw,k in cwalks:
    if k>3:continue
    for s in(1,-1):
        q=c+right(v)*s*(hw+1.1)+v*2.9
        if ins(*q) and claim(*q,.8):add('pedsig',q,yaw(-right(v)*s),(zz,round(float(np.arctan2(v[1],v[0])),3)))
        q=c+right(v)*s*(hw+.55)
        if ins(*q) and onwalk(*q,.0):add('tactile',q,yaw(right(v)*s),4)
# 점자 유도 블록: 인도 가운데를 따라 이어진다
for p in pieces:
    if p['k']>3 or p['sw']<3.5 or p['g'].length<30 or not p['g'].intersects(box):continue
    for sd in((1,) if p['ow'] else(1,-1)):
        for l in offs(p['g'],sd*(p['w']/2+max(2.6,p['sw']*.62))):
            n=max(1,int(l.length/6))
            run=None
            for q in range(n+1):
                m=q<n and all(ins(*l.interpolate(t,normalized=True).coords[0]) and onwalk(*l.interpolate(t,normalized=True).coords[0],.35) for t in(q/n,(q+.5)/n,(q+1)/n))
                if m and run is None:run=q
                if run is not None and (not m or q-run>=6):
                    put('guide',substring(l,run/n,q/n,normalized=True).simplify(.04).coords);run=q if m else None
tick('signals',len(P))
# 지하철 출입구
st={}
for x in infra:
    if x['class'] in('subway_station','railway_station') and x['n']:
        n=x['n'][:-1] if x['n'].endswith('역') else x['n'];c=x['g'].centroid;st.setdefault(n,[]).append((c.x,c.y))
ST=[]
for n,ps in st.items():
    c=np.mean(ps,0)
    if n in('서울','') or not ins(*c,140):continue
    cand=[]
    for p in pieces:
        g=p['g']
        if p['k']>2 or g.distance(shapely.Point(c))>130:continue
        for s in np.arange(6,g.length-6,3.0):
            q,v=frame(g,s);d=np.hypot(*(q-c))
            if d>135:continue
            for sd in((1,) if p['ow'] else(1,-1)):
                r=right(v)*sd
                for o in(2.05,2.6,3.2):
                    e=q+r*(p['w']/2+o);rect=shapely.Polygon([e+v*6.4+r*1.5,e+v*6.4-r*1.5,e-v*6.4-r*1.5,e-v*6.4+r*1.5])
                    cand.append((d,e,v,r,rect))
    cand.sort(key=lambda t:abs(t[0]-62));got=[]
    for d,e,v,r,rect in cand:
        if len(got)>=(10 if n in('선릉','강남','삼성','양재','역삼') else 8):break
        if any(np.hypot(*(e-g_[0]))<30 for g_ in got):continue
        k=cidx(*e);t=WK[k];ok=False
        for i in t.query(rect):
            if t.geometries[i].buffer(.1).contains(rect):ok=True
        if not ok or not shapely.box(-W/2+k[0]*CH,-H/2+k[1]*CH,-W/2+k[0]*CH+CH,-H/2+k[1]*CH+CH).contains(rect.buffer(.5)) or cwtree.query(e)[0]<9:continue
        # 내려가는 방향: 역에서 먼 쪽 끝이 입구, 역 쪽으로 내려간다
        dirv=v if (c-e)@v>0 else -v;got.append((e,dirv,rect))
    got.sort(key=lambda g_:(np.arctan2(g_[0][0]-c[0],-(g_[0][1]-c[1])))%(2*np.pi))
    if not got:tick('no exits',n);continue
    ST.append(dict(n=n,c=c.tolist(),ex=[(e.tolist(),d.tolist()) for e,d,_ in got],rect=[r for _,_,r in got]))
    for e,d,_ in got:
        for s in np.arange(-7,7.1,1.8):claim(*(e+d*s),2.2)
tick('stations',[(s['n'],len(s['ex'])) for s in ST])
# 버스 정류장
stops=[]
for x in infra:
    if x['class']!='bus_stop':continue
    c=x['g'].centroid
    if not ins(c.x,c.y,6):continue
    i=pt_.query_nearest(c,max_distance=26)
    if not len(i):continue
    p=pieces[int(i[0])];g=p['g'];s=g.project(c);q,v=frame(g,s);o=np.array([c.x,c.y])-q
    sd=1 if o@right(v)>=0 or p['ow'] else -1
    if any(np.hypot(*(q-b))<16 and sd==t for b,t in stops):continue
    tags=dict(x['source_tags'] or []);ref=tags.get('ref','');rt_=tags.get('route_ref','');pos=q+right(v)*sd*(p['w']/2+1.9)
    if onwalk(*pos,.3) and claim(*pos,3.5):
        stops.append((q,sd));nm=x['n'] or '';add('bus',pos,yaw(-right(v)*sd),(nm,';'.join(rt_.split(';')[:9])))
        for s_ in(-3,3):claim(*(pos+v*s_),2)
tick('bus',len(stops))
for x in infra:
    c=x['g'].centroid
    if not ins(c.x,c.y,6):continue
    kd={'bicycle_rental':'ttareungi','bench':'bench','fire_hydrant':'hydrant','post_box':'postbox','recycling':'recycle','waste_basket':'bin','artwork':'art','fountain':'fountain','information':'info','atm':None}.get(x['class'])
    if not kd:continue
    pos=np.array([c.x,c.y]);i=pt_.query_nearest(c,max_distance=16);y=float(rng.random()*6.28)
    if len(i):
        p=pieces[int(i[0])];g=p['g'];q,v=frame(g,g.project(c));o=pos-q;sd=1 if o@right(v)>=0 else -1;y=yaw(right(v)*sd)
        if kd in('ttareungi','hydrant'):pos=q+right(v)*sd*(p['w']/2+1.6)
    if claim(*pos,2.6 if kd=='ttareungi' else 1.2):add(kd,pos,y,0)
# 가로수·가로등·벤치·쓰레기통·배전함: 차도 가장자리에서 1.1 m
SPE={'테헤란로':1,'강남대로':1,'영동대로':1,'남부순환로':1,'언주로':0,'논현로':0,'서초대로':0,'반포대로':1,'도산대로':0,'양재대로':1,'선릉로':0,'삼성로':0}
for p in pieces:
    g=p['g'];sides=((1,) if p['ow'] else(1,-1))
    if not g.intersects(box):continue
    sp=SPE.get(p['n'],int(rng.random()*2.3))
    for sd in sides:
        s=5+rng.random()*3;i=0
        while s<g.length-3:
            q,v=frame(g,s);e=q+right(v)*sd*(p['w']/2+1.15);i+=1
            step=4.0
            if ins(*e) and onwalk(*e,.45) and cwtree.query(e)[0]>cwr[cwtree.query(e)[1]]+.2 or False:
                if i%9==4:
                    if claim(*e,1.7):add('lamp',e,yaw(-right(v)*sd),1 if p['k']<3 else 0)
                elif i%2==0:
                    if claim(*e,1.9):add('tree',e,yaw(right(v)*sd)+int(rng.integers(4))*np.pi/2,sp)
                elif rng.random()<.16 and claim(*e,1.3):
                    add(['bench','bin','box','planter','scooter','hydrant','postbox','sign'][int(rng.choice(8,p=[.12,.17,.2,.14,.22,.05,.03,.07]))],e,yaw(right(v)*sd),int(rng.random()*100))
            s+=step
    if p['ow'] and p['gap']>=2.5 and p['gap']<14:
        s=6
        while s<g.length-6:
            q,v=frame(g,s);e=q-right(v)*(p['w']/2+p['gap']/2)
            if claim(*e,2.5) and not len(zt.query(shapely.Point(e).buffer(4),predicate='intersects')) and ft.query(shapely.Point(e),predicate='within').size==0:add('tree',e,float(rng.random()*6.28),2)
            s+=9
# 볼라드: 횡단보도 어귀
for zz,c,v,hw,k in cwalks:
    if k>3 or rng.random()<.35:continue
    for s in(1,-1):
        for o in(-1.6,0,1.6):
            q=c+right(v)*s*(hw+.95)+v*o
            if ins(*q) and onwalk(*q,.1):add('bollard',q,0,0)
tick('props',len(P),collections.Counter(p[0] for p in P))
# 골목 전봇대와 주차
low={k:shapely.STRtree(d[0].get(3,[])+d[0].get(2,[])) for k,d in B.items()}
def freeb(x,z,rad=0):
    t=low[cidx(x,z)];q=shapely.Point(x,z)
    return t.query(q.buffer(rad) if rad else q,predicate='within').size>0
poles=[]
for r in alleyR:
    g=r['g']
    if r['w']>7.5 or not g.intersects(box):continue
    sd=1 if rng.random()<.5 else -1;s=6+rng.random()*8;prev=None
    while s<g.length-2:
        q,v=frame(g,s);e=q+right(v)*sd*(r['w']/2+.3)
        if ins(*e) and freeb(*e) and claim(*e,2.2):
            add('pole',e,yaw(v),int(rng.random()*100))
            if prev is not None and np.hypot(*(e-prev))<48:poles.append((*prev,*e))
            prev=e
        s+=24+rng.random()*10
    # 길가 주차
    if r['w']>=5 and g.length>20:
        s=6
        while s<g.length-6:
            if rng.random()<.2:
                q,v=frame(g,s);e=q-right(v)*sd*(r['w']/2-1.05)
                if ins(*e) and claim(*e,2.4):add('car',e,yaw(v if rng.random()<.8 else -v),int(rng.random()*1000))
            s+=6.5
# 주차장·필지 앞마당 직각 주차
for x in infra:
    if x['class']!='parking':continue
    for p in polys(x['g']):
        r=shapely.minimum_rotated_rectangle(p);q=np.array(r.exterior.coords);u=q[1]-q[0];w_=q[2]-q[1]
        if np.hypot(*u)<np.hypot(*w_):u,w_=w_,u;q=q[1:]
        lu_,lw_=np.hypot(*u),np.hypot(*w_)
        if lw_<5 or lu_>250:continue
        u=u/lu_;w_=w_/lw_;y=3;row=0
        while y<lw_-2:
            s=1.6
            while s<lu_-1:
                c0=q[0]+u*s+w_*y
                if ins(*c0) and p.contains(shapely.Point(c0)) and rng.random()<.7 and freeb(*c0) and claim(*c0,1.2):add('car',c0,yaw(w_),int(rng.random()*1000))
                s+=2.55
            y+=5.2 if row%2==0 else 11.5;row+=1
apt=[r for r in R if r['k']==5 and not r['deck'] and r['g'].length>16 and r['g'].intersects(box)]
for r in apt:
    g=r['g'];s=3
    while s<g.length-3:
        q,v=frame(g,s)
        for sd in(1,-1):
            e=q+right(v)*sd*(r['w']/2+2.6)
            if ins(*e) and rng.random()<.55 and freeb(*e,1.1) and claim(*e,1.2):add('car',e,yaw(right(v)*sd),int(rng.random()*1000))
        s+=2.6
# 큰길 인도를 가로막는 주차 차량은 뺀다
_sw=shapely.STRtree([r['g'].buffer(r['w']/2+4.6,cap_style='flat') for r in R if r['k']<4 and not r['deck'] and not r['exp'] and r['sw']])
_c=[i for i,p in enumerate(P) if p[0]=='car'];_h=set(_sw.query(shapely.points([P[i][1:3] for i in _c]),predicate='within')[0].tolist());_x={_c[i] for i in _h};P[:]=[p for i,p in enumerate(P) if i not in _x];tick('cars off sidewalk',len(_x))
tick('all',len(P),collections.Counter(p[0] for p in P),'wires',len(poles))
# 고가 상판
DK=[]
for r in R:
    if r['deck'] and r['g'].intersects(box.buffer(200)):
        DK.append(dict(p=np.round(np.asarray(r['g'].coords)[:,:2],2).tolist(),w=r['w'] if r['k']<6 else 3.4,ya=round(r['ya'],2),yb=round(r['yb'],2),lift=r['lift'],k=r['k'],exp=int(r['exp'] and not r['link']),n=r['n']))
# 하늘에서 본 교차로 신호 묶음: 각도 두 무리
Z=[]
for i,zp in enumerate(zones):
    a=[x for x in arms if x['z']==i];c=zp.centroid
    if not a:Z.append([round(c.x,1),round(c.y,1),0]);continue
    base=np.arctan2(a[0]['v'][1],a[0]['v'][0]);Z.append([round(c.x,1),round(c.y,1),round(float(base),3)])
pickle.dump(dict(MK=MK,P=P,wires=poles,edges=edges,Z=Z,zones=zones,ST=ST,DK=DK,cwalks=cwalks,pieces=pieces,arms=arms),open('raw/C.pkl','wb'));tick('saved')
