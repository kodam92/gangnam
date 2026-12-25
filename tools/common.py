import pyarrow.parquet as pq,numpy as np,shapely,json,struct,collections,pickle,re,gzip
from shapely import affinity
from shapely.ops import substring
from pyproj import Transformer
from scipy import ndimage as nd
from PIL import Image
from sat import L,W,H
import os
RAW=os.environ.get('RAW','raw/')
T=Transformer.from_crs('EPSG:4326',L,always_xy=True)
CH=256;NC=W//CH
def loc(g):return shapely.transform(shapely.from_wkb(g),lambda a:np.column_stack((lambda x,y:(x,-np.array(y)))(*T.transform(a[:,0],a[:,1]))))
def ll(lo,la):
    x,y=T.transform(lo,la);return x,-y
box=shapely.box(-W/2,-H/2,W/2,H/2);big=box.buffer(300)
def rd(n):
    r=pq.read_table(RAW+n+'.parquet').to_pylist()
    for x in r:x['g']=loc(x.pop('geometry'));x['n']=(x.get('names') or {}).get('primary') or ''
    return r
def polys(g):
    g=shapely.make_valid(g) if not g.is_valid else g
    return [p for p in shapely.get_parts(shapely.get_parts(g)) if p.geom_type=='Polygon' and p.area>1]
G=16;NG=W//G+1
class Terr:
    def __init__(s,h):s.h=h
    def __call__(s,x,z):
        # same triangle split as the game: planar inside each half cell
        u=(np.asarray(x,float)+W/2)/G;v=(np.asarray(z,float)+H/2)/G;i=np.clip(np.floor(u).astype(int),0,NG-2);j=np.clip(np.floor(v).astype(int),0,NG-2);a=u-i;b=v-j;h=s.h
        h00=h[j,i];h10=h[j,i+1];h01=h[j+1,i];h11=h[j+1,i+1]
        return np.where(a+b<=1,h00+a*(h10-h00)+b*(h01-h00),h11+(1-a)*(h01-h11)+(1-b)*(h10-h11))
