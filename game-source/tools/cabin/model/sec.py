import sys; sys.path.insert(0,'/tmp/door'); from lab import *; import mo
from mathutils.bvhtree import BVHTree
bpy.ops.wm.open_mainfile(filepath='/tmp/door/car.blend')
D={**{k:list(v) for k,v in mo.DOOR.items()}}
D['Steel']=[q for q in D['Steel'] if q!=60]+mo.ARM['Steel']
V=[];F=[];T=[];DV=[];DF=[];DT=[]
for o in bpy.data.objects:
    if o.type!='MESH' or o.name in('Tyre','Rims','DiskBrake'): continue
    me=o.data; p=np.empty(len(me.polygons),np.int32); me.attributes['piece'].data.foreach_get('value',p); v=[tuple(x.co) for x in me.vertices]
    for poly in me.polygons:
        q=int(p[poly.index]); d=q in D.get(o.name,[]); 
        (DF if d else F).append(tuple(i+(len(DV) if d else len(V)) for i in poly.vertices)); (DT if d else T).append((o.name,q))
    V+=v; DV+=v
    # both lists get all vertices of this part, so offsets match
import pickle; pickle.dump((V,F,T,DV,DF,DT),open('/tmp/door/geo.pkl','wb'))
b=BVHTree.FromPolygons(V,F)
print('DOWN: rows y, cols x; z(piece)')
xs=[.45,.55,.6,.65,.7,.75,.8,.85,.9,.94,.97,1.0]
print('      '+' '.join('%9.2f'%x for x in xs))
for y in [-.85,-.75,-.65,-.55,-.45,-.35,-.25,-.15,-.05,.05,.15,.25,.35,.45,.55]:
    r=[]
    for x in xs:
        h=b.ray_cast(Vector((x,y,.62)),Vector((0,0,-1))); r.append('%5.3f%s%-2d'%(h[0].z,T[h[2]][0][0:2],T[h[2]][1]) if h[0] else '-'*9)
    print('%5.2f '%y+' '.join(r))
print('OUTWARD from x=.4 (what one sees looking to the side wall): rows z cols y; x')
ys=[-.9,-.8,-.7,-.6,-.5,-.4,-.3,-.2,-.1,0,.1,.2,.3,.4,.5]
print('      '+' '.join('%9.2f'%x for x in ys))
for z in [.15,.2,.25,.3,.35,.4,.45,.5,.55,.6,.65,.7,.75,.8,.85,.9,.95,1.0]:
    r=[]
    for y in ys:
        h=b.ray_cast(Vector((1.3,y,z)),Vector((-1,0,0))); r.append('%5.3f%s%-2d'%(h[0].x,T[h[2]][0][0:2],T[h[2]][1]) if h[0] else '-'*9)
    print('%5.2f '%z+' '.join(r))
d=BVHTree.FromPolygons(DV,DF)
print('DOOR from inside'); 
for z in [.25,.3,.35,.4,.45,.5,.55,.6,.65,.7,.75,.8,.85,.9,.95]:
    r=[]
    for y in ys:
        h=d.ray_cast(Vector((.3,y,z)),Vector((1,0,0))); r.append('%5.3f%s%-2d'%(h[0].x,DT[h[2]][0][0:2],DT[h[2]][1]) if h[0] else '-'*9)
    print('%5.2f '%z+' '.join(r))
