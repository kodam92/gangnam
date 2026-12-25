# 아파트 단지와 주요 건물 이름: 지도 글자와 거리 이름표에 쓴다 → data/names.json
import re,json,collections
from common import *
OUT='/home/user/gangnam/data/'
nm=lambda x:(x['names'] or {}).get('primary') or ''
def clean(n):
    n=re.sub(r'\s*[-–]\s*폐쇄.*','',n);n=re.sub(r'\s*\([^)]*\)','',n);n=re.sub(r'\s+',' ',n).strip(' ,-');return n
NUM=re.compile(r'^[A-Za-z가-하]?\s*제?\d+\s*(동|호|관|단지|층)?$|^[A-Za-z가-하]\s*동$')
BAD=re.compile(r'충전소|신축|공사|경로당|관리사무소|관리동|주차장|주차타워|경비실|대표회의|부동산|화장실|창고|기계실|어린이집|노인정|필로티|정문|후문|건너편|맞은편|방면|상가\d|입주자')
GEN={'본관','별관','신관','구관','체육관','체육시설','현대','후생관','대학본부','학생회관','강당','급식실','교사동','상가','상가동','종합상가','복리시설','커뮤니티','장례식장','횃불회관','라움','반트','배움관'}
good=lambda n:len(n)>=2 and not NUM.match(n) and not BAD.search(n) and n not in GEN and re.search('[가-힣A-Za-z]',n)
I=[] # 종류 a 아파트, b 건물, s 학교, p 공원
def add(k,n,g):
    n=clean(n)
    if not good(n) or g.is_empty:return
    if abs(g.centroid.x)>W/2-30 or abs(g.centroid.y)>W/2-30:return
    for q in I:
        if q[0]==k and q[1]==n and q[2].distance(g)<250:q[2]=shapely.union(q[2],g);return
    I.append([k,n,g])
lu=rd('landuse');bl=rd('building')
for x in lu:
    if nm(x) and x['class']=='residential':add('a',nm(x),x['g'])
apt=shapely.union_all([q[2].buffer(4) for q in I])
strip=lambda n:re.sub(r'\s*(제?[0-9A-Za-z가-하]+\s*동)$','',clean(n)).strip()
for x in bl:
    n=nm(x);c=x['g'].centroid
    if n and x['class'] in('apartments','residential') and not apt.contains(c):add('a',strip(n),x['g'])
apt=shapely.union_all([q[2].buffer(4) for q in I])
bt=shapely.STRtree([x['g'] for x in bl])
for x in rd('place'):
    n=clean(nm(x));g=x['g']
    if x['basic_category']!='condominium' or (x['confidence'] or 0)<.75 or not re.search('[가-힣]',n) or apt.intersects(g):continue
    i=bt.query(g,predicate='within')
    if len(i):add('a',n,bl[int(i[0])]['g'])
for x in lu:
    if nm(x) and x['class'] in('school','college','university'):add('s',nm(x),x['g'])
    if nm(x) and x['subtype']=='park' and x['g'].area>1500:add('p',nm(x),x['g'])
    if nm(x) and x['class']=='hospital':add('b',nm(x),x['g'])
for x in bl:
    if nm(x) and x['class'] not in('apartments','residential','house','school') and (x['g'].area>420 or (x['height'] or 0)>30 or (x['num_floors'] or 0)>9) and not apt.contains(x['g'].centroid):add('b',nm(x),x['g'])
out=[];S='absp'
I.sort(key=lambda q:(S.index(q[0]),-q[2].area))
for k,n,g in I:
    ps=[]
    for p in sorted(polys(g),key=lambda p:-p.area)[:4]:
        r=p.simplify(3 if k=='b' else 6).exterior.coords[:-1];ps.append([round(v) for q in r for v in q])
    c=max(polys(g),key=lambda p:p.area).representative_point() if not g.centroid.within(g) else g.centroid
    out.append([k,n,round(c.x),round(c.y),ps])
json.dump(out,open(OUT+'names.json','w'),ensure_ascii=False,separators=(',',':'))
print(len(out),collections.Counter(q[0] for q in out))
for k in S:print(k,[q[1] for q in out if q[0]==k][::max(1,sum(q[0]==k for q in out)//45)])
near=[q for q in out if abs(q[2]-1267)<500 and abs(q[3]+1534)<500];print('선릉',[(q[0],q[1]) for q in near][:60])
