# 지형, 도로 폭, 교차로, 차선, 횡단보도, 고가, 바닥 분할
from common import *
import time;t0=time.time()
def tick(m):print(f'{time.time()-t0:5.1f}s',m,flush=True)
seg,bl,lu,ld,wt,infra=[rd(n) for n in('segment','building','landuse','land','water','infra')]
ctr=shapely.STRtree([x['g'] for x in seg if x['class'] in('primary','secondary','trunk','tertiary') and x['subtype']=='road'  and 'is_tunnel' not in str(x['road_flags'])]);ctg=ctr.geometries
def under(p): # 지하 시설(역사 등)은 큰길을 덮는다
    q=p.buffer(-2);return sum(ctg[i].intersection(q).length for i in ctr.query(q,predicate='intersects'))>14
bl=[x for x in bl if not (x['g'].area>300 and under(x['g']))]
bp=[p for x in bl for p in polys(x['g']) if p.area>14];bt=shapely.STRtree(bp)
# ---------- 지형
Z=14;X0,Y0=13971,6346
dem=np.vstack([np.hstack([(lambda p:p[...,0]*256+p[...,1]+p[...,2]/256-32768)(np.asarray(Image.open(f'dem/14_{x}_{y}.png').convert('RGB')).astype(float)) for x in range(X0,13976)]) for y in range(Y0,6352)])
inv=Transformer.from_crs(L,'EPSG:4326',always_xy=True)
xs=np.arange(-W/2,W/2+1,G);a,b=np.meshgrid(xs,xs);lo,la=inv.transform(a,-b);n=2**Z
px=((lo+180)/360*n-X0)*256-.5;py=((1-np.arcsinh(np.tan(np.radians(la)))/np.pi)/2*n-Y0)*256-.5
h=nd.map_coordinates(dem,[py,px],order=1,mode='nearest')
wood=[p for x in ld if x['subtype']=='forest' for p in polys(x['g'])]
wm=shapely.contains_xy(shapely.union_all(wood),a,b).astype(float);wm=nd.gaussian_filter(nd.maximum_filter(wm,3),2)
low=nd.gaussian_filter(nd.percentile_filter(h,28,size=9),4.2)
h=nd.gaussian_filter(h,1)*wm+low*(1-wm)
# 하천: 둔치와 물길을 낮춘다
riv=[]
for x in wt:
    if x['g'].geom_type=='LineString' and (x['n'] in('양재천','탄천','여의천') ):riv.append((x['n'],x['g']))
yj=shapely.union_all([g for n,g in riv if n=='양재천']);tc=shapely.union_all([g for n,g in riv if n=='탄천']);yc=shapely.union_all([g for n,g in riv if n=='여의천'])
pts=shapely.points(a,b);water_y={}
def carve(line,half,flat,depth):
    global h
    if line.is_empty:return
    d=shapely.distance(line,pts);m=d<half*2.2
    # 물가 기준 높이: 강을 따라 국지 최저값을 부드럽게
    base=nd.gaussian_filter(nd.minimum_filter(h,7),3)
    prof=np.clip((d-flat)/(half-flat),0,1);prof=prof*prof*(3-2*prof);t=np.minimum(h,base+.8)
    h=np.where(m,np.where(d<half,(t-depth*(1-prof))*(1-prof)+h*prof,h),h)
carve(yj,38,16,3.8);carve(tc,85,55,4.5);carve(yc,22,8,3)
h=np.round(h*50)/50;hz=Terr(h);tick(f'terrain {h.min():.1f} {h.max():.1f} seolleung {hz(1278,-1496):.1f} gangnam {hz(-576,-782):.1f}')
# ---------- 도로
MAJ={'motorway':0,'trunk':0,'primary':1,'secondary':2,'tertiary':3}
def ow(x):
    for r in x['access_restrictions'] or []:
        if r['access_type']=='denied' and r['when'] and r['when'].get('heading')=='backward' and not r['when'].get('mode'):return 1
    return 0
R=[]
for x in seg:
    if x['subtype']!='road':continue
    c=x['class'];link=x['subclass']=='link'
    if c in MAJ:k=MAJ[c]
    elif c in('residential','unclassified','living_street'):k=4
    elif c=='service':k=5
    elif c in('footway','path','steps','cycleway','pedestrian','track'):k=6 if c!='cycleway' else 7
    else:continue
    if x['subclass'] in('sidewalk','crosswalk','cycle_crossing'):
        continue
    g=x['g']
    if g.geom_type!='LineString' or not g.intersects(big):continue
    fl=[(f['values'],f['between'] or [0,1]) for f in(x['road_flags'] or [])]
    # connector 단위로 자른다
    cs=sorted({0,1,*[round(c_['at'],7) for c_ in x['connectors']],*[v for vv,bt_ in fl for v in bt_ if 'is_tunnel' in vv or 'is_bridge' in vv]})
    ids={round(c_['at'],7):c_['connector_id'] for c_ in x['connectors']}
    for a_,b_ in zip(cs,cs[1:]):
        if (b_-a_)*g.length<.3:continue
        m=(a_+b_)/2;fs={v for vs,q in fl if q[0]<=m<=q[1] for v in vs};s=substring(g,a_,b_,normalized=True)
        if s.geom_type!='LineString' or not s.intersects(big):continue
        key=lambda t,q:ids.get(t) or f'{q[0]:.1f},{q[1]:.1f}'
        R.append(dict(k=k,link=link,ow=ow(x),n=x['n'],g=s,br='is_bridge' in fs,tn='is_tunnel' in fs,a=key(a_,s.coords[0]),b=key(b_,s.coords[-1]),cl=c,exp=x['n'] in('경부고속도로','올림픽대로','강변북로','분당수서로','우면산로','강남순환로') or c=='motorway'))
R=[r for r in R if not r['tn']]
tick(f'road pieces {len(R)}')
# 폭 추정
one=[i for i,r in enumerate(R) if r['ow'] and r['k']<4 and not r['link']];ot=shapely.STRtree([R[i]['g'] for i in one])
def frame(g,s):
    a=np.array(g.interpolate(max(0,s-1)).coords[0]);b=np.array(g.interpolate(min(g.length,s+1)).coords[0]);v=(b-a)/(np.hypot(*(b-a)) or 1);return np.array(g.interpolate(s).coords[0]),v,np.array([-v[1],v[0]])
def rayd(tree,geo,c,d,L_,skip=None,test=None):
    r=shapely.LineString([c,c+d*L_]);best=L_;w=None
    for i in tree.query(r,predicate='intersects'):
        if test and not test(i):continue
        k=shapely.Point(c).distance(r.intersection(geo[i]))
        if k<best:best=k;w=i
    return best,w
og=[R[i]['g'] for i in one]
for i,r in enumerate(R):
    k=r['k'];g=r['g']
    if k>=6:r['w']=2.4 if k==6 else 3;r['sw']=0;continue
    S=np.linspace(0,g.length,max(3,int(g.length/14)+2))[1:-1];rt_=[];lt=[];sp=[]
    for s in S:
        c,v,nr=frame(g,s);rt_.append(rayd(bt,bp,c,nr,45)[0]);lt.append(rayd(bt,bp,c,-nr,45)[0])
        if r['ow'] and k<4 and not r['link']:
            def opp(j,v=v):
                q=og[j];
                if q is g:return False
                qs=q.project(shapely.Point(c));_,v2,_=frame(q,qs);return v@v2<-.85
            sp.append(rayd(ot,og,c+(-nr)*.5,-nr,42,test=opp)[0]+.5)
    cr=np.percentile(rt_,30);cl=np.percentile(lt,30);r['sep']=np.median(sp) if sp else 99
    r['cr']=cr;r['clr']=min(cr,cl);r['gp']=float(np.median(np.array(rt_)+np.array(lt)))
# 같은 이름 도로는 폭을 고르게
byn=collections.defaultdict(list)
for r in R:
    if r['k']<4 and r['ow'] and not r['link'] and r['sep']<36 and r['g'].length>15:byn[r['n'],r['k']].append((r['sep'],r['g'].length))
def wmed(v):
    v=sorted(v);c=np.cumsum([x[1] for x in v]);return v[int(np.searchsorted(c,c[-1]/2))][0]
med={k:wmed(v) for k,v in byn.items() if len(v)>3}
for r in R:
    k=r['k']
    if k>=6:continue
    if r['link']:r['w']=6.8;r['sw']=0 if r['exp'] else 2.5;continue
    if r['ow'] and k<4:
        m=med.get((r['n'],k));s=r['sep'] if r['sep']<36 else (m or 11)
        if m:s=.35*s+.65*m if abs(s-m)<5 else s
        w=min(s,19.5);w=min(w,2*(r['cr']-1.8));r['w']=float(np.clip(w,6.6,19.5));r['gap']=r['sep']-r['w'] if r['sep']<36 else 99;r['sw']=[0,5,4,3][k]
        if r['exp']:r['w']=float(np.clip(min(s,17),8,17));r['sw']=0
    elif k<4:
        w=2*(r['clr']-[0,4.5,4,2.8][k]);r['w']=float(np.clip(w,*[(0,0),(13.2,26),(12.8,20),(7,13.2)][k]));r['sw']=[0,5,4,2.8][k]
    elif k==4:r['w']=float(np.clip(2*(r['clr']-.7),3.6,8.4));r['sw']=0
    else:r['w']=float(np.clip(2*(r['clr']-.7),3,5));r['sw']=0
    r['w']=round(r['w']*2)/2
# 큰길은 마주 보는 건물 사이 간격에 맞춘다: 차도 + 양쪽 인도 + 건물 앞 여유
bg=collections.defaultdict(list)
for r in R:
    if r['k'] in(1,2,3) and not r['link'] and not r['exp'] and r['gp']<88 and r['g'].length>12:bg[r['n'],r['k']].append((r['gp'],r['g'].length))
def q25(v):
    v=sorted(v);c=np.cumsum([x[1] for x in v]);return v[int(np.searchsorted(c,c[-1]*.25))][0]
row={k:q25(v) for k,v in bg.items() if sum(x[1] for x in v)>250}
LANES={'테헤란로':5,'강남대로':5,'영동대로':7} # 한 방향 차로 수가 알려진 길
for r in R:
    if r['k'] not in(1,2,3) or r['link'] or r['exp'] or '천' in (r['n'] or ''):continue
    g=row.get((r['n'],r['k'])) if r['n'] else None;g=g or r['gp']
    if r['ow']:
        if r['sep']<36:
            w=min(r['sep']-.5,22.5);w=min(w,2*(r['cr']-2.6))
            if r['n'] in LANES:w=min(w,LANES[r['n']]*3.35+.9) if r['n']!='영동대로' else min(max(r['sep']-.5,20),23.6)
            r['w']=float(np.clip(w,6.6,23.6));r['gap']=r['sep']-r['w'];full=r['sep']+r['w']
        else:full=r['w']+4
    else:
        cap={1:28,2:24,3:20}[r['k']];w=g-2*{1:5.5,2:4.2,3:3.4}[r['k']]-4;w=min(max(w,r['w']),cap);w=min(w,2*(r['clr']-2.4));r['w']=float(np.clip(w,7,cap));full=r['w']
    r['sw']=round(float(np.clip((g-full)/2-1.5,{1:4.5,2:3.6,3:2.6}[r['k']],{1:8 if r['n'] in LANES else 6.5,2:5.5,3:4.5}[r['k']]))*2)/2;r['w']=round(r['w']*2)/2
# 이름별 비분리 도로 폭 고르기
b2=collections.defaultdict(list)
for r in R:
    if r['k']in(1,2,3) and not r['ow'] and not r['link']:b2[r['n'],r['k']].append((r['w'],r['g'].length))
for r in R:
    if (r['n'],r['k']) in b2 and not r['ow'] and not r['link'] and r['n']:
        m=wmed(b2[r['n'],r['k']]);r['w']=round((m*.75+r['w']*.25)*2)/2 if r['k']<4 else r['w']
print({k:round(v,1) for k,v in sorted(med.items(),key=lambda t:-t[1])[:20]});tick('widths')
# ---------- 고가 높이
nodes={}
for r in R:
    for e,q in((r['a'],r['g'].coords[0]),(r['b'],r['g'].coords[-1])):
        nd_=nodes.setdefault(e,dict(p=q,deg=0,y=None,fix=False,nb=[]))
        nd_['deg']+=1
grounds=[r for r in R if not r['br'] and not r['exp'] and r['k']<=5];gt=shapely.STRtree([r['g'] for r in grounds])
fixg={e for r in R if not r['br'] and not r['exp'] and not r['link'] for e in(r['a'],r['b'])}
for r in R:
    r['len']=r['g'].length
    if r['br'] or r['exp'] or r['link']:
        nodes[r['a']]['nb'].append((r['b'],max(r['len'],5)));nodes[r['b']]['nb'].append((r['a'],max(r['len'],5)))
EXPN={'경부고속도로':6.5,'올림픽대로':1,'강변북로':6,'분당수서로':.5,'우면산로':.3,'강남순환로':.3}
exn={}
for r in R:
    if r['exp'] and not r['link']:
        for e in(r['a'],r['b']):exn[e]=max(exn.get(e,0),EXPN.get(r['n'],1))
for e,v in nodes.items():
    v['g0']=float(hz(*v['p'])) if box.contains(shapely.Point(v['p'])) else float(hz(*np.clip(v['p'],-W/2,W/2)))
    v['y']=v['g0'];v['fix']=e in fixg or e in exn or len(v['nb'])<2
    if e in exn and e not in fixg:v['y']=v['g0']+exn[e]
for _ in range(300):
    for v in nodes.values():
        if not v['fix']:
            s=sum(nodes[k]['y']/l for k,l in v['nb']);w=sum(1/l for _,l in v['nb']);v['y']=s/w
deck=[]
for r in R:
    r['ya'],r['yb']=nodes[r['a']]['y'],nodes[r['b']]['y'];r['deck']=False
    if r['k']>5 and not r['br']:continue
    if not(r['br'] or r['exp'] or r['link']):continue
    off=max(abs(r['ya']-nodes[r['a']]['g0']),abs(r['yb']-nodes[r['b']]['g0']));lift=0
    if r['br']:
        cr=[i for i in gt.query(r['g'],predicate='crosses') if grounds[i]['k']<4 and nodes[grounds[i]['a']]]
        if cr and off<3:lift=5.6
        if r['k']>=6 and not cr:lift=.4
    if r['br'] or off>.6:r['deck']=True;r['lift']=lift;deck.append(r)
tick(f'deck {len(deck)}')
gr=[r for r in R if not r['deck']]

wood=[p for x in ld if x['subtype']=='forest' for p in polys(x['g'])]
wpoly=[p for x in wt if x['class'] not in('swimming_pool',) for p in polys(x['g']) if p.area>60 and x['n']!='반포천']
wl={'양재천':7,'탄천':16,'여의천':4}
wpoly+=[x['g'].buffer(wl[x['n']]) for x in wt if x['g'].geom_type=='LineString' and x['n'] in wl]
CLS={'pitch':3,'track':4,'playground':5,'plaza':6,'pedestrian':6,'park':1,'grass':1,'garden':1,'meadow':1,'golf_course':1,'cemetery':1,'recreation_ground':1,'farmland':7,'construction':8,'village_green':1,'camp_site':1}
lay=collections.defaultdict(list)
for x in lu:
    if x['class'] in CLS and x['g'].intersects(big):lay[CLS[x['class']]]+=polys(x['g'])
lay[2]+=wood
for x in ld:
    if x['subtype'] in('grass','shrub') :lay[1]+=polys(x['g'])
    elif x['subtype']=='sand':lay[5]+=polys(x['g'])
pickle.dump(dict(h=h,R=R,nodes=nodes,bl=bl,bp=bp,water=wpoly,lay=dict(lay),infra=infra),open('raw/A.pkl','wb'));tick('saved')
