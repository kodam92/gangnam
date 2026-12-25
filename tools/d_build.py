# 건물: 종류, 높이, 벽면, 상점 칸, 들어갈 수 있는 방
from common import *
import time;t0=time.time()
def tick(*m):print(f'{time.time()-t0:5.1f}s',*m,flush=True)
A=pickle.load(open('raw/A.pkl','rb'));hz=Terr(A['h']);R=[r for r in A['R'] if not r['deck']]
lu=rd('landuse');res=[p for x in lu if x['class']=='residential' for p in polys(x['g'])];rt=shapely.STRtree(res)
sch=shapely.STRtree([p for x in lu if x['class'] in('school',) for p in polys(x['g'])])
MJ=[r for r in R if r['k']<4 and r['cl']!='tertiary' and not r['link']];mt=shapely.STRtree([r['g'] for r in MJ]);RR=[r for r in R if r['k']<=5];at=shapely.STRtree([r['g'] for r in RR])
B=[]
for x in A['bl']:
    for p in polys(x['g']):
        if p.area<14 or not box.contains(p):continue
        q=p.simplify(.25);q=q if q.geom_type=='Polygon' and q.is_valid and q.area>10 else p
        B.append(dict(x=x,p=shapely.Polygon(q.exterior),a=q.area,c=(q.centroid.x,q.centroid.y),n=x['n']))
tree=shapely.STRtree([b['p'] for b in B]);tick('bld',len(B))
for b in B:
    x=b['x'];n=b['n'];cl=x['class'] or '';st=x['subtype'] or ''
    m=re.search(r'(?:^|\D)(\d{2,4})\s*동?$',n);b['num']=int(m[1]) if m and cl in('apartments','residential','') and int(m[1])<4000 else 0
    h0=x['height'] or 0;f=x['num_floors'] or 0;b['h']=h0 if h0>2 else f*(2.9 if cl=='apartments' or b['num'] else 3.9)+1 if f else 0
    r=shapely.minimum_rotated_rectangle(b['p']);c=np.array(r.exterior.coords);b['w'],b['l']=sorted((np.hypot(*(c[1]-c[0])),np.hypot(*(c[2]-c[1]))))
    hit=rt.query(shapely.Point(b['c']),predicate='within');b['cx']=min(hit,key=lambda i:res[i].area) if len(hit) else -1
    i,d=mt.query_nearest(b['p'],max_distance=60,return_distance=True);b['dm']=float(d[0]) if len(i) else 99;b['mk']=MJ[int(i[0])]['k'] if len(i) else 9
    b['dm']-=MJ[int(i[0])]['w']/2 if len(i) else 0
    insch=len(sch.query(shapely.Point(b['c']),predicate='within'))>0
    if cl in('greenhouse','roof','parking','shelter') or st=='agricultural':t=5
    elif cl in('church','cathedral') or st=='religious' and cl!='temple':t=6
    elif cl=='temple':t=8
    elif cl in('school','university','kindergarten','library') or st=='education' or insch:t=3
    elif cl=='apartments' and b['a']>190 or b['num'] or(b['cx']>=0 and b['a']>330 and b['w']>9 and res[b['cx']].area>12000 and b['dm']>8):t=1
    elif st in('commercial','civic','medical','entertainment','transportation','service') or cl in('commercial','office','retail','hotel','hospital'):t=2
    elif b['dm']<16 and b['mk']<=2 or b['a']>420:t=2
    else:t=0
    b['t']=t
T1=__import__('scipy.spatial',fromlist=['x']).cKDTree
kn=[b for b in B if b['t']==1 and b['h']>14];kt=T1([b['c'] for b in kn]);byc=collections.defaultdict(list)
for b in kn:byc[b['cx']].append(b['h'])
kc=[b for b in B if b['t'] in(0,2) and b['h']>5 and b['h']<90];ct=T1([b['c'] for b in kc]);rng=np.random.default_rng(7)
for b in B:
    if b['h']:continue
    a=b['a'];t=b['t'];r=rng.random()
    if t==1:
        if a<230 or b['w']<7:b['h']=3.6;b['t']=5;continue
        if b['cx']>=0 and byc.get(b['cx']):v=np.median(byc[b['cx']])
        else:
            d,i=kt.query(b['c'],k=5);v=np.median([kn[k]['h'] for k in i])*(.85+.3*r) if d[0]<700 else 36
        b['h']=max(14,round(v/2.9)*2.9)
    elif t==2:
        main=b['dm']<22 and b['mk']<=2
        if a<60:fl=2+int(r*2)
        elif main:fl={1:7,2:5}.get(b['mk'],5)+int(r*{1:9,2:5}.get(b['mk'],5)*min(1,a/420))
        else:fl=4+int(r*3)+(1 if a>500 else 0)
        d,i=ct.query(b['c'],k=5);loc_=[kc[k]['h'] for k,dd in zip(i,d) if dd<120]
        b['h']=(fl*3.9*.6+np.median(loc_)*.4 if len(loc_)>2 else fl*3.9)+1
    elif t==3:b['h']=16.5 if a>400 else 4.5
    elif t==5:b['h']=3.4
    elif t==6:b['h']=14
    elif t==8:b['h']=6
    else:b['h']=(4 if a<45 else 3.1*(2+int(r*2)) if a<100 else 3.1*(4+int(r*2.3)))+.9
# 사무용 고층은 유리 외벽
for b in B:
    if b['t']==2 and b['h']>38 and b['x']['class']!='apartments':b['t']=4
    if b['t']==1 and b['x']['class']=='apartments' and b['h']<22:b['t']=0
tick('types',collections.Counter(b['t'] for b in B))
# ---------- 업체를 건물에
G_={0:('restaurant','casual_eatery','food_and_drink'),1:('cafe','coffee_shop','non_alcoholic_beverage_venue','smoothie_juice_bar'),2:('convenience_store',),3:('fashion_and_apparel_store','shopping','department_store','specialty_store','shopping_mall'),4:('pharmacy_and_drug_store',),5:('personal_or_beauty_service','personal_care_and_beauty_store','laundry_service'),6:('bank_or_credit_union','financial_service'),7:('books_music_and_video_store','library','printing_service'),8:('gym','fitness_studio','sport_or_fitness_facility','dance_club','sporting_goods_store','sport_court'),9:('hospital','surgery','dental_clinic','specialized_health_care','health_care','diagnostics_imaging_or_lab_service','complementary_and_alternative_medicine','vision_or_eye_care_clinic','outpatient_care_facility','medical_service','wellness_service'),11:('electronics_store','hardware_home_and_garden_store','auto_dealer','musical_instrument_and_pro_audio_store','vehicle_parts_store'),12:('bar','lounge','music_venue','brewery'),13:('fast_food_restaurant',),14:('food_and_beverage_store','warehouse_club_store','flowers_and_gifts_store','animal_and_pet_store','animal_or_pet_service'),15:('specialty_school','education','educational_service','place_of_learning','tutoring_service','preschool'),18:('hotel','lodging'),19:('art_gallery','museum','arts_and_entertainment','movie_theater')}
CAT={v:k for k,l in G_.items() for v in l}
PR={2:9,1:8,4:7,13:7,0:6,14:6,3:5,12:5,7:5,11:5,6:5,5:4,19:4,18:4}
SKIP={'historic_site','park','parking','golf_course','subway_station','elementary_school','condominium','campus_building','sport_league',None}
emo=re.compile('[^\uac00-\ud7a3A-Za-z0-9&\'.·\\- ]');byb=collections.defaultdict(list);seen=set()
for x in rd('place'):
    if not x['n'] or (x['confidence'] or 0)<.4 or x['g'].geom_type!='Point':continue
    bc=x['basic_category']
    if bc in SKIP or (bc or '').endswith('station') and bc!='gas_station':continue
    n=emo.sub('',re.sub(r'\s*\(.*?\)','',x['n'])).strip();n=re.sub(r'\s+',' ',n)
    if not 2<=len(n)<=16:
        n=n.split(' ')[0]
        if not 2<=len(n)<=16:continue
    i,d=tree.query_nearest(x['g'],max_distance=12,return_distance=True)
    if not len(i):continue
    i=int(i[0]);k=(i,n.replace(' ',''))
    if k in seen or B[i]['t'] in(1,5,8) and B[i]['h']>14 and bc=='real_estate':continue
    seen.add(k);t=((x.get('taxonomy') or {}).get('primary') or '')
    c=13 if t in('bakery',) else CAT.get(bc,10);byb[i].append((PR.get(c,1)+(x['confidence'] or 0),c,n))
tick('places',sum(map(len,byb.values())),'in',len(byb))
# ---------- 벽면 칸과 방
occ=[b['p'] for b in B];nroom=0;NS=0
lowk=shapely.STRtree([r['g'].buffer(r['w']/2+(r['sw'] or 0)) for r in RR])
allp=[];own=[]
for i,b in enumerate(B):
    q=np.array(shapely.geometry.polygon.orient(b['p'],1).exterior.coords)[:-1]
    if len(q)>90:
        q=np.array(shapely.geometry.polygon.orient(b['p'].simplify(1.2),1).exterior.coords)[:-1]
    b['q']=q;m=len(q);E=[]
    for e in range(m):
        a_,c_=q[e],q[(e+1)%m];v=c_-a_;l=np.hypot(*v)
        if l<.05:v=np.array([1.,0]);l=1e-6
        else:v=v/l
        out=np.array([v[1],-v[0]]);E.append([a_,v,l,out,0,99.,0])
    b['E']=E
    for e,ed in enumerate(E):allp.append(shapely.Point(ed[0]+ed[1]*ed[2]/2+ed[3]*1.3));own.append((i,e))
hit=set(tree.query(allp,predicate='within')[0].tolist())
near,dist=lowk.query_nearest(allp,max_distance=16,return_distance=True,all_matches=False);dd={int(a):float(d) for a,d in zip(near[0],dist)}
for k,(i,e) in enumerate(own):
    B[i]['E'][e][4]=0 if k in hit else 1;B[i]['E'][e][5]=dd.get(k,99.)
tick('edges')
SH=[]
for i,b in enumerate(B):
    E=b['E'];pl=sorted(byb.get(i,[]),key=lambda t:-t[0]);b['sh']=[];t=b['t'];gy=hz(b['q'][:,0],b['q'][:,1]);b['y0']=float(gy.min());b['y1']=max(b['y0']+b['h'],float(gy.max())+2.8)
    if t in(5,8):continue
    fr=[(E[e][5]-min(E[e][2],24)*.12,e) for e in range(len(E)) if E[e][4] and E[e][2]>3.2 and E[e][5]<15];fr.sort()
    b['bays']={};rooms=[]
    com=t in(2,4) or len(pl)>0 and t!=1
    ne=0;gp=[p for p in pl if p[1] in PR];up=[p for p in pl if p[1] not in PR]
    tl=0
    for _,e in fr:
        a_,v,l,out=E[e][:4]
        if not com and ne>=1 or ne>=3:break
        nb=max(1,int(round(l/(5.6 if t!=4 else 8))));nb=min(nb,14)
        if not com and t!=1:nb=1
        bw=l/nb
        if bw<3.1:continue
        ne+=1;b['bays'][e]=nb;lob=nb//2 if ne==1 else -1
        order=sorted(range(nb),key=lambda k:abs(k-nb/2))
        for k in order:
            if t==1:
                if k!=lob:continue
                it=(0,17,(b['n'] or '')[:12])
            elif k==lob and (t==4 or t in(3,6) or (nb>=3 and t==2 and len(gp)<nb)):it=(0,18 if any(p[1]==18 for p in pl[:3]) else {3:15,6:20}.get(t,10),(b['n'] or '')[:14])
            elif com and gp and tl<16:it=gp.pop(0);tl+=1
            else:continue
            o=a_+v*(bw*k);D=0
            # 방 깊이: 건물 안에 들어가는 가장 깊은 직사각형
            for d in(16,13,11,9,7,5.5,4.2):
                w0,w1=.25,bw-.25;ri=shapely.Polygon([o+v*w0-out*.35,o+v*w1-out*.35,o+v*w1-out*d,o+v*w0-out*d])
                if ri.area<14:break
                if b['p'].contains(ri) and not any(ri.intersects(z) for z in rooms):D=d;rooms.append(ri);break
            fy=float(hz(*(o+v*bw/2+out*.6)));p0=hz(*(o+out*.5));p1=hz(*(o+v*bw+out*.5))
            if abs(p0-p1)>1.5 or fy+3>b['y1']:D=0
            b['sh'].append((e,k,0,it[1],it[2],D,fy))
            if D:nroom+=1
            NS+=1
    # 위층 간판
    rest=gp+up;fls=max(1,int((b['y1']-b['y0']-4.4)/3.9)) if b['y1']-b['y0']>8 else 0
    slots=[(f,e,k) for f in range(1,min(fls,7)+1) for e in list(b['bays'])[:2] for k in range(b['bays'][e])]
    for (f,e,k),it in zip(slots,rest[:26]):b['sh'].append((e,k,f,it[1],it[2],0,0));NS+=1
tick('rooms',nroom,'signs',NS)
LM={'트레이드타워':1,'GT타워':2,'교보타워':3,'어반하이브':4,'부띠크모나코':5,'강남파이낸스센터':6,'포스코센터빌딩':7}
for b in B:
    b['lm']=LM.get(b['n'],0)
    if b['lm']:print(b['n'],np.round(b['c']),round(b['a']),round(b['h']),len(b['q']))
for k in('예술의전당','오페라','대법원','대검찰청','코엑스','봉은사','국립중앙도서관','정자각','선릉','정릉','aT','센터원','고속','어반','Urban','하이브','별마당','삼성전자','삼성생명','대웅전','국기원','한전','현대자동차','과학관','카카오','르네상스','센터필드','메리츠'):
    for b in B:
        if k in b['n']:print(k,'|',b['n'],np.round(b['c']),round(b['a']),round(b['h']),b['t'],end=' ; ')
print()
for b in B:b.pop('x')
pickle.dump(B,open('raw/D.pkl','wb'));tick('saved')
