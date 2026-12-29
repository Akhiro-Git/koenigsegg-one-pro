import sys; sys.path.insert(0,'/tmp/door'); from lab import *
import json, numpy as np
from mathutils.bvhtree import BVHTree
info=json.load(open('/tmp/door/info.json')); box={(i[0],i[1]):i[3:] for i in info}
DOOR=dict(Body=[4,8],InCarbonFiber=[2,5,16,25],Cockpit=[13,26,61],Steel=[2,31,34,32,42,60,74,142,52,56])
ARM=dict(Steel=[1,25,46])
def pair(n,q):
    b=box[(n,q)]; want=[-b[3],b[1],b[2],-b[0],b[4],b[5]]
    return min((k for k in box if k[0]==n and k[1]!=q),key=lambda k:sum(abs(a-c) for a,c in zip(box[k],want)))[1]
ss=lambda a,b,v:(lambda t:t*t*(3-2*t))(min(1,max(0,(v-a)/(b-a))))
# car axes: x out, y up, z forward -> blender x,-z,y
B=Vector((.80,-.835,.378)); J=Vector((.80,-.523,.378))
def pose(k,phi=78,th=90,yaw=8,slide=.085):
    a=math.radians(phi)*ss(0,.62,k); t=math.radians(th)*ss(.22,1,k); y=math.radians(yaw)*ss(.1,.8,k)
    # the arm swings out: from pointing back (+y in blender) towards +x
    A=Matrix.Translation((slide*ss(0,.5,k),0,0))@Matrix.Translation(B)@Matrix.Rotation(-a,4,'Z')@Matrix.Translation(-B); j=A@J
    # rear end goes up: blender rear is +y ; rotation about x by +t lifts +y to +z
    D=Matrix.Translation(j)@Matrix.Rotation(y,4,'Z')@Matrix.Rotation(t,4,'X')@Matrix.Translation(-J)
    return A,D
if __name__=='__main__':
    sc=start((900,620),10); objs=[]
    for grp,tag in ((DOOR,'D'),(ARM,'A')):
        for n,i in grp.items(): objs.append((cut(n,i),tag))
    mode=sys.argv[1]
    if mode=='hit':
        dep=bpy.context.evaluated_depsgraph_get(); V=[];F=[];o0=0
        for o in bpy.data.objects:
            if o.type!='MESH' or any(o==q for q,_ in objs) or o.name.startswith('Tyre')==2: continue
            me=o.data; v=np.empty(len(me.vertices)*3); me.vertices.foreach_get('co',v); v=v.reshape(-1,3); me.calc_loop_triangles(); t=np.empty(len(me.loop_triangles)*3,int); me.loop_triangles.foreach_get('vertices',t); t=t.reshape(-1,3)
            keep=(v[t][:,:,0].max(1)>.45)&(v[t][:,:,1].min(1)<.7); V+=v.tolist(); F+=(t[keep]+o0).tolist(); o0+=len(v)
        body=BVHTree.FromPolygons(V,F)
        for args in ([78,90,8],):
            row=[]
            for k in (.1,.2,.3,.4,.5,.6,.7,.8,.9,1):
                A,D=pose(k,*args); n=0
                for o,tag in objs:
                    if tag!='D' or o.name.startswith('Steel'): continue
                    me=o.data; me.calc_loop_triangles(); vv=[D@x.co for x in me.vertices]; h=BVHTree.FromPolygons(vv,[tuple(t.vertices) for t in me.loop_triangles]).overlap(body); n+=len(h)
                    if h and k in(.1,.6,.8,1) and args[2]==8:
                        P=np.array([V[F[b][0]] for a,b in h]); print('  ',k,o.name,len(h),'x %.2f %.2f h %.2f %.2f z %.2f %.2f'%(P[:,0].min(),P[:,0].max(),P[:,2].min(),P[:,2].max(),-P[:,1].max(),-P[:,1].min()))
                row.append(n)
            lo=min((pose(1,*args)[1]@x.co).z for o,t in objs if t=='D' for x in o.data.vertices); hi=max((pose(1,*args)[1]@x.co).z for o,t in objs if t=='D' for x in o.data.vertices); xo=max((pose(1,*args)[1]@x.co).x for o,t in objs if t=='D' for x in o.data.vertices)
            print(args,row,'low %.2f high %.2f out %.2f'%(lo,hi,xo))
    else:
        k=float(sys.argv[2]); A,D=pose(k)
        for o,tag in objs: o.matrix_world=A if tag=='A' else D
        v={'side':((4.2,-1.0,1.3),(.7,-.3,.65),45),'front':((2.6,-3.4,1.2),(.7,-.2,.6),42),'near':((2.0,.5,1.2),(.75,-.35,.45),50)}[mode]
        shot(sc,'/tmp/door/m_%s_%s.jpg'%(mode,sys.argv[2]),*v)
