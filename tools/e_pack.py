# 게임용 자료 묶기
from common import *
from PIL import ImageDraw
from multiprocessing import Pool
import time,heapq,os;t0=time.time()
OUT='/home/user/gangnam/data/';os.makedirs(OUT,exist_ok=True)
def tick(*m):print(f'{time.time()-t0:5.1f}s',*m,flush=True)
A=pickle.load(open('raw/A.pkl','rb'));B=pickle.load(open('raw/B.pkl','rb'));C=pickle.load(open('raw/C.pkl','rb'));D=pickle.load(open('raw/D.pkl','rb'));hz=Terr(A['h'])
ndv=np.load('raw/ndvi.npy');nds=ndv.shape[0]
def nv(x,z):return ndv[np.clip(((np.asarray(z)+H/2)/8).astype(int),0,nds-1),np.clip(((np.asarray(x)+W/2)/8).astype(int),0,nds-1)]
np.round(A['h']*50).astype('<i2').tofile(OUT+'terrain.bin')
Image.fromarray((np.clip(nd.gaussian_filter(ndv,.6),0,1)*255).astype('uint8')).save(OUT+'green.png')
# 손질: 한옥·왕릉·명소
for b in D:
    n=b['n']
    if n.startswith('봉은사') or re.search('정자각|비각|수복방|수라간|재실|홍살문',n):
        b['t']=8;h=9 if re.search('대웅전|법왕루|보우당',n) else 7.5 if b['a']>90 else 4.5;b['y1']=b['y0']+h;b['sh']=[];b['bays']={}
    if n=='국기원':b['t']=8;b['y1']=b['y0']+15;b['sh']=[];b['bays']={}
    if n=='오페라하우스' and b['a']>5000:b['lm']=8;b['sh']=[];b['bays']={}
    if n=='예술의전당 음악당':b['lm']=9;b['y1']=b['y0']+24;b['t']=2
    if n=='별마당도서관':b['lm']=10;b['sh']=[];b['bays']={};LIB=b
    if b['lm'] in(1,2,3,4,5,6,7):pass
print('library',LIB['q'].round().tolist())
cells=[[dict(g=[],c=[],m=[],b=[],p=[],w=[]) for _ in range(NC)] for _ in range(NC)]
def org(i,j):return np.array([-W/2+i*CH,-H/2+j*CH])
def enc(co,o,s=100):
    q=np.round((np.asarray(co)[:,:2]-o)*s).astype(int);return np.vstack([q[:1],np.diff(q,axis=0)]).ravel().tolist()
holes=[r for s in C['ST'] for r in s['rect']];ht=shapely.STRtree(holes)
lowt={}
def job(k):
    d,ls=B[k];o=org(*k);g=[];cb=shapely.box(*o,*(o+CH))
    for c,ps in d.items():
        if c==2:
            hs=[holes[i] for i in ht.query(cb)]
            if hs:ps=polys(shapely.union_all(ps).difference(shapely.union_all(hs)))
        for p in ps:
            q=[enc(p.exterior.coords[:-1],o)]+[enc(h.coords[:-1],o) for h in p.interiors if shapely.Polygon(h).area>.05]
            if len(q[0])>=6:g.append([c]+q)
    return k,g,[enc(l.coords,o) for l in ls]
with Pool(4) as p:
    for k,g,c in p.imap_unordered(job,list(B),chunksize=16):cells[k[0]][k[1]]['g']=g;cells[k[0]][k[1]]['c']=c
tick('ground')
KN=['edge','dash','solid','yellow','yellow2','blue','stop','zebra','arrow','bump','guide'];nm=0
for i in range(NC):
    for j in range(NC):
        for k,e,p in C['MK'][i][j]:cells[i][j]['m'].append([KN.index(k),e]+enc(p,org(i,j)));nm+=1
def cidx(x,z):return min(NC-1,max(0,int((x+W/2)//CH))),min(NC-1,max(0,int((z+H/2)//CH)))
low={k:shapely.STRtree(d[0].get(0,[])+d[0].get(1,[])) for k,d in B.items()}
PK=['tree','lamp','signal','pedsig','tactile','bus','bench','bin','box','planter','scooter','hydrant','postbox','sign','ttareungi','recycle','art','fountain','info','bollard','pole','car']
def addp(k,x,z,y,e):
    i,j=cidx(x,z);o=org(i,j);lv=0 if low[i,j].query(shapely.Point(x,z),predicate='within').size else 1
    cells[i][j]['p'].append([PK.index(k),round((x-o[0])*100),round((z-o[1])*100),round(y*100),lv,e])
for q in C['P']:addp(*q)
for a,b,c,d in C['wires']:
    i,j=cidx(a,b);o=org(i,j);cells[i][j]['w'].append([round((v-o[k%2])*100) for k,v in enumerate((a,b,c,d))])
tick('props')
# 공원·단지 나무 (식생지수로)
rng=np.random.default_rng(11);bt=shapely.STRtree([b['p'] for b in D]);oc={}
for q in C['P']:oc[int(q[1]//3),int(q[2]//3)]=1
nt=0
for (i,j),(d,_) in B.items():
    o=org(i,j);gx=np.arange(0,CH,5.5);a,b=np.meshgrid(gx,gx);x=(a+rng.random(a.shape)*5+o[0]).ravel();z=(b+rng.random(b.shape)*5+o[1]).ravel();v=nv(x,z);r=rng.random(len(x));pt=shapely.points(x,z)
    for c,thr,dn in((5,.5,.5),(3,.38,.75)):
        ps=d.get(c)
        if not ps:continue
        m=(v>thr)&(r<dn);ix=np.nonzero(m)[0]
        if not len(ix):continue
        t=shapely.STRtree([p.buffer(-.9) for p in ps]);h=np.unique(t.query(pt[ix],predicate='within')[0]);ix=ix[h]
        if not len(ix):continue
        _,dist=bt.query_nearest(pt[ix],return_distance=True,all_matches=False)
        for q,dd in zip(ix,dist):
            key=(int(x[q]//3),int(z[q]//3))
            if dd<2.6 or key in oc:continue
            oc[key]=1;cells[i][j]['p'].append([0,round((x[q]-o[0])*100),round((z[q]-o[1])*100),int(rng.random()*628),1,int(rng.integers(2,6))]);nt+=1
tick('green trees',nt)
for bi,b in enumerate(D):
    i,j=cidx(*b['c']);o=org(i,j);fl=''.join(str(int(e[4])) for e in b['E'])
    if len(b['q'])<3:continue
    rec=[b['t'],b['lm'],b['num'],round(b['y0']*100),round(b['y1']*100),b['n'][:16],enc(b['q'],o),fl,sum(([int(e),n] for e,n in b.get('bays',{}).items()),[]),[[e,k,f,c,n,round(D_*10),round(fy*100)] for e,k,f,c,n,D_,fy in b['sh']]]
    cells[i][j]['b'].append(rec)
blob=b'';idx=[]
for j in range(NC):
    for i in range(NC):
        z=gzip.compress(json.dumps(cells[i][j],ensure_ascii=False,separators=(',',':')).encode(),9,mtime=0);idx+=[len(blob),len(z)];blob+=z
open(OUT+'chunks.bin','wb').write(struct.pack(f'<{len(idx)}I',*idx)+blob);tick('chunks MB',round(len(blob)/1e6,2),'markings',nm)
# ---------- 멀리 보이는 바닥 그림 (2 m/px)
S=3072;im=Image.new('RGB',(S,S),(150,147,140));dr=ImageDraw.Draw(im);CC={3:(150,147,140),0:(70,72,75),1:(98,98,98),2:(158,152,146),9:(62,88,92),8:(150,126,98),10:(76,122,66),11:(150,82,62),12:(190,164,122),4:(172,160,150),13:(148,134,112),14:(120,112,70),6:(52,78,40),5:(94,124,62)}
for (i,j),(d,_) in B.items():
    for c,ps in d.items():
        if c==3:continue
        for p in ps:
            if len(p.interiors)==0:dr.polygon([((x+W/2)/2,(z+H/2)/2) for x,z in p.exterior.coords],fill=CC[c])
            else:
                x0,z0,x1,z1=p.bounds;bx=(int((x0+W/2)/2)-1,int((z0+H/2)/2)-1);sz=(int((x1-x0)/2)+4,int((z1-z0)/2)+4);mk=Image.new('L',sz,0);md=ImageDraw.Draw(mk);f=lambda c_:[((x+W/2)/2-bx[0],(z+H/2)/2-bx[1]) for x,z in c_]
                md.polygon(f(p.exterior.coords),fill=255);[md.polygon(f(q.coords),fill=0) for q in p.interiors];im.paste(CC[c],bx,mk)
for b in D:dr.polygon([((x+W/2)/2,(z+H/2)/2) for x,z in b['q']],fill=(128,126,122))
im.save(OUT+'far.jpg',quality=82);im.resize((1024,1024),3).save('far_s.png');tick('far')
# ---------- 바깥 지형 (z11, 격자 320 m)
Z=11;X0,Y0=1745,792
dem=np.vstack([np.hstack([(lambda p:p[...,0]*256+p[...,1]+p[...,2]/256-32768)(np.asarray(Image.open(f'dem/11_{x}_{y}.png').convert('RGB')).astype(float)) for x in range(X0,1748)]) for y in range(Y0,795)])
inv=Transformer.from_crs(L,'EPSG:4326',always_xy=True);xs=np.arange(-40,41)*320.;a,b=np.meshgrid(xs,xs);lo,la=inv.transform(a,-b);n=2**Z
px=((lo+180)/360*n-X0)*256-.5;py=((1-np.arcsinh(np.tan(np.radians(la)))/np.pi)/2*n-Y0)*256-.5
o=nd.map_coordinates(dem,[py,px],order=1,mode='nearest');np.round(o).astype('<i2').tofile(OUT+'outer.bin');print('outer',o.min(),o.max())
# ---------- 길찾기: 이야기 길
R=[r for r in A['R'] if not r['deck'] and r['k']<=6 and not r['exp'] and not r['link']];adj=collections.defaultdict(list)
# 역사 안 통로가 아닌 진짜 길만
for r in R:
    c=r['g'].length*(1 if r['k']<4 else 1.25 if r['k']==4 else 1.9);adj[r['a']].append((r['b'],c,r,1));adj[r['b']].append((r['a'],c,r,0))
# 가장 큰 연결 성분
seen={};best=[]
for s in adj:
    if s in seen:continue
    q=[s];seen[s]=1;comp=[s]
    while q:
        u=q.pop()
        for v,*_ in adj[u]:
            if v not in seen:seen[v]=1;q.append(v);comp.append(v)
    if len(comp)>len(best):best=comp
bk=[(k,A['nodes'][k]['p']) for k in best];bpz=np.array([p for _,p in bk])
def near(x,z):return bk[int(np.argmin(np.hypot(*(bpz-[x,z]).T)))][0]
walkt={k:shapely.STRtree(d[0].get(2,[])) for k,d in B.items()};hu=shapely.STRtree(holes)
def route(pts):
    ks=[near(*p) for p in pts];line=[]
    for s,t in zip(ks,ks[1:]):
        ds={s:0};pv={};h=[(0,s)]
        while h:
            d,u=heapq.heappop(h)
            if u==t:break
            if d>ds[u]:continue
            for v,c,r,f in adj[u]:
                if d+c<ds.get(v,1e9):ds[v]=d+c;pv[v]=(u,r,f);heapq.heappush(h,(d+c,v))
        seq=[];u=t
        while u!=s:p,r,f=pv[u];seq.append((r,f));u=p
        for r,f in seq[::-1]:
            g=r['g'] if f else r['g'].reverse()
            for q in np.arange(0,g.length,4.):
                a=np.array(g.interpolate(q).coords[0]);b=np.array(g.interpolate(min(g.length,q+1)).coords[0]);v=(b-a)/(np.hypot(*(b-a)) or 1);nr=np.array([-v[1],v[0]])
                sd=1
                if r['ow'] and not f:sd=-1
                pos=a+nr*sd*((r['w']/2+3) if r['k']<4 else 0);ok=r['k']>=4
                if r['k']<4:
                    k=cidx(*pos);ok=walkt[k].query(shapely.Point(pos).buffer(.5),predicate='within').size>0 and not hu.query(shapely.Point(pos).buffer(1.5),predicate='intersects').size
                line.append((float(pos[0]),float(pos[1]),int(ok)))
    return line
def P(lo,la):return ll(lo,la)
ST={s['n']:s for s in C['ST']}
LMK=[('개나리푸르지오아파트',1367,-969),('선릉역',*ST['선릉']['c']),('선릉과 정릉',1330,-1990),('포스코센터',1955,-1590),('코엑스 별마당도서관',2269,-2116),('트레이드타워',2341,-2090),('봉은사',2043,-2650),('역삼역',*ST['역삼']['c']),('강남파이낸스센터',181,-1050),('강남역',*ST['강남']['c']),('교보타워 (신논현역)',-880,-1400),('서초역',*ST['서초']['c']),('대법원',-2540,-60),('국립중앙도서관',-2700,-640),('교대역',*ST['교대']['c']),('예술의전당',-1960,1230),('남부터미널',*ST['남부터미널']['c']),('양재역',*ST['양재']['c']),('양재천',500,1560),('양재시민의숲',150,2380),('aT센터',410,2470),('도곡 타워팰리스',1800,300),('도산공원',*P(127.0353,37.5245)),('신사역',*ST['신사']['c']),('국기원',-371,-1180),('고속터미널',*ST['고속터미널']['c'])]
LMK=[l for l in LMK if abs(l[1])<W/2-60 and abs(l[2])<H/2-60]
sr,yk,gn,kb,gd,sc,yj=[ST[k]['c'] for k in('선릉','역삼','강남','신논현','교대','서초','양재')]
stages=[dict(t='개나리푸르지오에서 별마당도서관까지',s='선릉로를 따라 선릉역을 지나 테헤란로 쪽으로 코엑스에 갑니다.',p=[(1522,-865),sr,(1500,-1860),(1955,-1600),ST['삼성']['c'],(2300,-2030)]),
 dict(t='테헤란로를 가로질러',s='빌딩 숲 사이로 삼성역에서 강남역까지 달립니다.',p=[(2300,-2030),ST['삼성']['c'],sr,yk,gn]),
 dict(t='강남대로와 뒷골목',s='강남역에서 신논현역까지 올라갔다가 먹자골목으로 돌아옵니다.',p=[gn,(-880,-1420),(-650,-1290),(-430,-850),gn]),
 dict(t='법원 앞 서초대로',s='교대역을 지나 대법원 앞까지 달립니다.',p=[gn,(-1300,-480),gd,sc,(-2480,-30)]),
 dict(t='예술의전당으로',s='반포대로를 따라 우면산 아래로 갑니다.',p=[sc,(-2130,650),(-1950,1190)]),
 dict(t='양재천을 건너 시민의숲',s='남부순환로와 양재역을 지나 숲에서 끝납니다.',p=[(-1950,1190),ST['남부터미널']['c'],yj,(430,1500),(230,2330)])]
SO=[]
for s in stages:
    l=route(s['p']);L_=0;cp=[];last=-999;pl=[]
    for k,(x,z,ok) in enumerate(l):
        if k:L_+=min(20,np.hypot(x-l[k-1][0],z-l[k-1][1]))
        if k%3==0:pl.append([round(x,1),round(z,1)])
        if ok and L_-last>105 and L_>40:cp.append([round(x,1),round(z,1)]);last=L_
    SO.append(dict(t=s['t'],s=s['s'],cp=cp,path=pl,len=round(L_)));print(s['t'],round(L_),len(cp))
# 1장 첫머리: 개나리푸르지오아파트 쪽(서쪽) 인도에서 출발해 역삼로 앞에서 선릉로를 건넌다
_s=SO[0];_p=_s['path'];_w=[[round(x-24.3,1),round(z+9.1,1)] for x,z in _p[10:16]];_s['path']=_w+[[round(_w[-1][0]+24.3*k/6,1),round(_w[-1][1]-9.1*k/6,1)] for k in range(1,6)]+_p[16:];_s['cp']=[_w[3]]+_s['cp'][2:]
SO[0]['start']=None
dong=[(( x['names'] or {}).get('primary'),*loc(x['geometry']).coords[0]) for x in []]
rn={}
for p in C['pieces']:
    if p['n'] and p['g'].length>60:
        c=p['g'].interpolate(.5,normalized=True);rn.setdefault(p['n'],[]).append([round(c.x),round(c.y)])
al={}
for r in A['R']:
    if r['k']==4 and r['n'] and not r['deck']:
        c=r['g'].interpolate(.5,normalized=True)
        if box.contains(c):al.setdefault(r['n'],[]).append([round(c.x),round(c.y)])
al={k:v[::3] for k,v in al.items()}
ED=[]
for e in C['edges']:
    if e['g'].intersects(box):ED.append([e['za'],e['zb'],e['n'],round(e['lw'],2),round(e['o0'],2),e['k'],np.round(np.asarray(e['g'].simplify(.1).coords)[:,:2]*10).astype(int).ravel().tolist()])
W_=dict(edges=ED,zones=C['Z'],stations=[dict(n=s['n'],c=[round(v,1) for v in s['c']],ex=[[*[round(v,2) for v in e],*[round(v,4) for v in d]] for e,d in s['ex']]) for s in C['ST']],decks=C['DK'],marks=LMK,stages=SO,roads=rn,alleys=al,dong=[[n,round(P(a,b)[0]),round(P(a,b)[1])] for n,a,b in [('역삼1동',127.033,37.4995),('역삼2동',127.046,37.4955),('삼성1동',127.0605,37.514),('삼성2동',127.0465,37.511),('대치2동',127.0615,37.502),('대치4동',127.0555,37.5015),('대치1동',127.0585,37.4935),('논현1동',127.0285,37.5115),('논현2동',127.0375,37.5165),('도곡1동',127.040,37.4895),('도곡2동',127.0485,37.485),('서초1동',127.0205,37.487),('서초2동',127.0265,37.491),('서초3동',127.012,37.483),('서초4동',127.022,37.5025),('양재1동',127.032,37.476),('양재2동',127.0415,37.470),('개포4동',127.0505,37.477),('개포2동',127.065,37.487),('반포1동',127.0165,37.5035),('반포4동',127.004,37.4985),('잠원동',127.013,37.514),('신사동',127.0215,37.5165),('우면동',127.022,37.467),('내곡동',127.055,37.4655),('청담동',127.049,37.519)]])
json.dump(W_,open(OUT+'world.json','w'),ensure_ascii=False,separators=(',',':'))
tick('done',{f:os.path.getsize(OUT+f)//1024 for f in os.listdir(OUT)})
