# 인도를 막는 건물 깎기 (a_roads.py 다음에 실행)
# 도로 폭은 이름별 추정값이라 곳곳에서 건물이 인도나 차도 위로 나온다. 연석에서 최소 폭만큼은 건물이 없게 외곽을 다듬는다.
from common import *
import os
SRC='bak/A_before_clip.pkl' if os.path.exists('bak/A_before_clip.pkl') else 'raw/A.pkl'
A=pickle.load(open(SRC,'rb'));R=[r for r in A['R'] if not r['deck'] and not r['exp']]
NEED={0:3.2,1:4.2,2:3.6,3:3.2}
big_=shapely.union_all([r['g'].buffer(r['w']/2+NEED[r['k']],cap_style='flat') for r in R if r['k']<4])
big_=big_.buffer(3,quad_segs=4).buffer(-3,quad_segs=4)            # 모퉁이 안쪽을 메운다
alley=shapely.union_all([r['g'].buffer(min(r['w']/2,2.4),cap_style='flat') for r in R if r['k']==4])
cor=shapely.union(big_,alley);parts=[p for p in shapely.get_parts(cor)];ps=[]
# 큰 덩어리는 칸으로 잘라 빠르게
cells=[shapely.box(x,y,x+256,y+256) for x in range(-W//2-256,W//2+256,256) for y in range(-H//2-256,H//2+256,256)]
for c in cells:
    q=cor.intersection(c)
    if not q.is_empty:ps+=polys(q)
t=shapely.STRtree(ps);n=drop=0;lost=[];bl=[]
for x in A['bl']:
    g=x['g'];hit=t.query(g,predicate='intersects')
    if len(hit):
        g0=shapely.union_all([p for p in polys(g)]) if g.geom_type!='Polygon' else g
        g1=g0.difference(shapely.union_all([ps[i] for i in hit]))
        if g0.area-g1.area>.3:
            n+=1;lost.append((1-g1.area/g0.area,g0.area,x['n'],round(g0.centroid.x),round(g0.centroid.y)))
            k=[]
            for p in polys(g1):                                      # 얇은 조각은 버린다
                q=p.buffer(-1.2).buffer(1.2,join_style='mitre')
                q=q.intersection(p);k+=[v for v in polys(q) if v.area>14 and v.area>.12*g0.area]
            if not k:drop+=1;continue
            x=dict(x);x['g']=k[0] if len(k)==1 else shapely.MultiPolygon(k)
    bl.append(x)
A['bl']=bl;A['bp']=[p for x in bl for p in polys(x['g']) if p.area>14]
pickle.dump(A,open('raw/A.pkl','wb'));lost.sort(reverse=True)
print('clipped',n,'dropped',drop,'of',len(bl),'>30%',sum(l[0]>.3 for l in lost),'>15%',sum(l[0]>.15 for l in lost));print([l for l in lost if l[1]>400][:14])
