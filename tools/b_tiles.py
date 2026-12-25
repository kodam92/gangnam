# 바닥을 겹치지 않는 면으로 나눈다 (타일별 병렬). 출력: 청크별 {종류: 다각형}
from common import *
from multiprocessing import Pool
A=pickle.load(open('raw/A.pkl','rb'));R=[r for r in A['R'] if not r['deck']]
g=[r['g'].buffer(r['w']/2+r['sw'],quad_segs=2) for r in R];rt=shapely.STRtree(g);bt=shapely.STRtree(A['bp']);wt=shapely.STRtree(A['water']);lt={k:shapely.STRtree(v) for k,v in A['lay'].items()}
U=shapely.union_all;E=shapely.Polygon()
def tile(t):
    i,j=t;S=2*CH;x0=-W/2+i*S;z0=-H/2+j*S;core=shapely.box(x0,z0,x0+S,z0+S);b=core.buffer(24,join_style='mitre')
    rs=[R[k] for k in rt.query(b)];bs=U([A['bp'][k].buffer(0) for k in bt.query(b)]).intersection(b)
    M=lambda u,d:u.buffer(d,quad_segs=1,join_style='mitre')
    f=lambda r,e=0:r['g'].buffer(r['w']/2+e,quad_segs=5)
    rd_=U([f(r) for r in rs if r['k']<4]).intersection(b)
    b8=M(bs,.8)
    rd_=rd_.buffer(1.1,quad_segs=3).buffer(-1.1,quad_segs=3).difference(b8)
    rd_=U([shapely.Polygon(p.exterior,[q for q in p.interiors if shapely.Polygon(q).area>45]) for p in polys(rd_)])
    rd_=rd_.buffer(4,quad_segs=5).buffer(-4,quad_segs=5).difference(b8).buffer(0)
    al=U([f(r) for r in rs if r['k'] in(4,5)]).intersection(b);b4=M(bs,.45);al=al.buffer(1.4,quad_segs=3).buffer(-1.4,quad_segs=3).difference(b4)
    al=al.buffer(1.5,quad_segs=3).buffer(-1.5,quad_segs=3).difference(b4).difference(rd_).buffer(0)
    low=U([rd_,al]);wk=U([f(r,r['sw']) for r in rs if r['k']<4 and r['sw']]).intersection(b).difference(low).difference(bs).buffer(0)
    wk=U([p for p in polys(wk) if p.area>3])
    wa=U([A['water'][k] for k in wt.query(b)]).intersection(b).difference(low).difference(bs)
    occ=U([low,wk,bs,wa]).buffer(0)
    pa=U([f(r) for r in rs if r['k'] in(6,7)]).intersection(b).difference(occ).buffer(0)
    out={0:rd_,1:al,2:wk,9:wa,8:pa};cur=U([occ,pa]).buffer(0)
    for src,c in((3,10),(4,11),(5,12),(6,4),(8,13),(7,14),(2,6),(1,5)):
        if src not in lt:continue
        u=U([A['lay'][src][k].buffer(0) for k in lt[src].query(b)]).intersection(b).difference(cur).buffer(0);out[c]=u;cur=U([cur,u])
    out[3]=b.difference(cur).buffer(0);res={}
    curb=(U(polys(low)) if polys(low) else shapely.Polygon()).boundary or shapely.LineString()
    # 연석은 낮은 면과 건물이 아닌 곳의 경계에만
    for a in range(2):
        for c in range(2):
            cb=shapely.box(x0+a*CH,z0+c*CH,x0+(a+1)*CH,z0+(c+1)*CH);d={}
            for k,u in out.items():
                ps=[p for p in polys(shapely.simplify(u.intersection(cb),.04)) if p.area>.08]
                if ps:d[k]=ps
            ls=[l for l in shapely.get_parts(shapely.line_merge(curb.intersection(cb))) if l.geom_type=='LineString' and l.length>.3]
            res[(i*2+a,j*2+c)]=(d,[l.simplify(.05) for l in ls])
    return res
if __name__=='__main__':
    import time;t=time.time();O={}
    with Pool(4) as p:
        for r in p.imap_unordered(tile,[(i,j) for i in range(NC//2) for j in range(NC//2)]):O.update(r)
    pickle.dump(O,open('raw/B.pkl','wb'));print('tiles',round(time.time()-t),len(O),{k:sum(sum(len(p.exterior.coords)+sum(len(q.coords) for q in p.interiors) for p in d[0].get(k,[])) for d in O.values()) for k in range(15)})
