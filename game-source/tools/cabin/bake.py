"""python bake.py <detail 0..1> <out>: builds everything, works out ray by ray how much light reaches each point, and writes plain numbers.
Light is noted three times for each point: daylight with the doors open, daylight with the doors shut, and the small lamps at night. The same is written
for a grid of places in the air, for all that is not built here."""
import sys,time,os,gzip,math; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import bpy,numpy as np
from mathutils import Matrix,Vector
bpy.ops.wm.read_factory_settings(use_empty=True); sc=bpy.context.scene
import trim
q,out=float(sys.argv[1]),sys.argv[2]; SPP=int(os.environ.get('SPP','96')); t0=time.time(); say=lambda *a:print(round(time.time()-t0,1),*a,flush=True)
# where a door stands when it is open, as in src/hyper/doors.ts
def pose(k=1):
    soft=lambda x,a,b:(lambda t:t*t*(3-2*t))(min(1,max(0,(x-a)/(b-a)))); R=Vector((.80,.378,.835)); E=Vector((.80,.378,.523)); T=Matrix.Translation; rad=math.radians
    a,t,y=rad(78)*soft(k,0,.62),math.pi/2*soft(k,.22,1),rad(8)*soft(k,.1,.8); arm=T((.085*soft(k,0,.5),0,0))@T(R)@Matrix.Rotation(-a,4,'Y')@T(-R); door=T(arm@E)@Matrix.Rotation(y,4,'Y')@Matrix.Rotation(t,4,'X')@T(-E); C=Matrix(((1,0,0,0),(0,0,-1,0),(0,1,0,0),(0,0,0,1))); return np.array(C@door@C.inverted()),np.array(C@arm@C.inverted())
DOOR_,ARM_=pose(); mv=lambda M,p:p@M[:3,:3].T+M[:3,3]; rot=lambda M,n:n@M[:3,:3].T
P=[];N=[];U=[];S_=[];W=[]; GROUP=dict(Body=0,Seat=0,Door=1,Arm=3,WordsL=5,WordsR=6,Seal=7,Pane=8)
def boxed(p,fn):
    n=np.abs(np.repeat(fn,3,0)).argmax(1); return np.where((n==0)[:,None],p[:,[1,2]],np.where((n==1)[:,None],p[:,[0,2]],p[:,[0,1]]))
for name,g in GROUP.items():
    parts,raw=trim.build(name,1.0 if name.startswith('Words') else q); n0=sum(len(p) for p in P); row=lambda s:[*s.rgb,s.metal,s.rough,(s.kind+(1 if s.kind==15 and s.over==9 else 0))/32,g/16]
    for me,s in parts:
        k=len(me.vertices); v=np.empty(k*3,'f4'); me.vertices.foreach_get('co',v); L=len(me.loops); li=np.empty(L,'i4'); me.loops.foreach_get('vertex_index',li); cn=np.empty(L*3,'f4'); me.corner_normals.foreach_get('vector',cn); p=v.reshape(-1,3)[li].astype(float); cn=cn.reshape(-1,3); fn=np.cross(p[1::3]-p[0::3],p[2::3]-p[0::3]); ok=np.linalg.norm(fn,axis=1)>1e-11; o=np.repeat(ok,3)
        P.append(p[o]);N.append(cn[o]);U.append(boxed(p[o],fn[ok]));S_.append(np.tile(row(s),(o.sum(),1)));W.append(np.zeros(o.sum()))
    for r in raw:
        F=r['F']; p=r['V'][F].reshape(-1,3); fn=np.cross(p[1::3]-p[0::3],p[2::3]-p[0::3]); ok=np.linalg.norm(fn,axis=1)>1e-12; o=np.repeat(ok,3); P.append(p[o]); N.append(r['N'][F].reshape(-1,3)[o]); U.append(r['UV'][F].reshape(-1,2)[o] if r['UV'].any() else boxed(p[o],fn[ok])); W.append(r['W'][F].reshape(-1)[o])
        S_.append(np.repeat(np.array([row(s) for s in r['S'][1]])[r['S'][0]],3,0)[o] if isinstance(r['S'],list) else np.tile(row(r['S']),(o.sum(),1)))
    say(name,(sum(len(p) for p in P)-n0)//3,'tris')
P,N,U,S_,W=[np.concatenate(a) for a in (P,N,U,S_,W)]; G=np.round(S_[:,6]*16).astype(int); n=len(P); door=np.isin(G,[1,8]); arm=G==3
def mesh(name,p,nor=None,f=None):
    me=bpy.data.meshes.new(name); me.vertices.add(len(p)); me.vertices.foreach_set('co',np.asarray(p,'f4').ravel()); f=np.arange(len(p)).reshape(-1,3) if f is None else f; me.loops.add(f.size); me.loops.foreach_set('vertex_index',f.astype('i4').ravel()); me.polygons.add(len(f)); me.polygons.foreach_set('loop_start',np.arange(0,f.size,3,dtype='i4')); me.update(calc_edges=True); me.shade_smooth()
    if nor is not None: me.normals_split_custom_set(np.asarray(nor)[f.ravel()].tolist())
    o=bpy.data.objects.new(name,me); sc.collection.objects.link(o); return o
def paint(o,a):
    m=bpy.data.materials.new('m'); m.use_nodes=True; nt=m.node_tree; nt.nodes.clear(); d=nt.nodes.new('ShaderNodeBsdfDiffuse'); d.inputs[0].default_value=(a,a,a,1); e=nt.nodes.new('ShaderNodeOutputMaterial'); nt.links.new(d.outputs[0],e.inputs[0]); o.data.materials.append(m)
# the car round it: without its glass, and on the left without what is built here
V=np.array(trim.V,float); tri=[(p[0],p[i],p[i+1]) for p in trim.F for i in range(1,len(p)-1)]; tag=[t for p,t in zip(trim.F,trim.T) for i in range(1,len(p)-1)]; tri=np.array(tri); c=V[tri].mean(1); GLASS={('Cockpit',17),('Cockpit',61)}; DONE=set(trim.SK)
keep=np.array([t not in GLASS and not(t in DONE and x>0) for t,x in zip(tag,c[:,0])]); DV=np.array(trim.DV,float); dt=np.array([(p[0],p[i],p[i+1]) for p,t in zip(trim.DF,trim.DT) if t not in GLASS for i in range(1,len(p)-1)])
from mathutils.bvhtree import BVHTree
far=BVHTree.FromPolygons((DV*[-1,1,1]).tolist(),[tuple(p) for p in trim.DF]); rightdoor=np.array([k and x<-.4 and all((h:=far.find_nearest(Vector(V[i]),.004))[0] is not None for i in t) for t,k,x in zip(tri,keep,c[:,0])]); say('right door',rightdoor.sum(),'of',len(dt))
car=mesh('car',V,None,tri[keep&~rightdoor]); paint(car,.22); mir=lambda M:np.diag([-1,1,1,1.])@M@np.diag([-1,1,1,1.])
dl=mesh('dl',mv(DOOR_,DV),None,dt); dr=mesh('dr',mv(mir(DOOR_),V),None,tri[rightdoor]); shutl=mesh('sl',DV,None,dt); shutr=mesh('sr',V,None,tri[rightdoor]); ground=mesh('gr',[(-30,-30,-.0),(30,-30,0),(30,30,0),(-30,30,0)],None,np.array([(0,1,2),(0,2,3)]))
for o in (dl,dr,shutl,shutr): paint(o,.22)
paint(ground,.30)
# one copy of our own for each state of the doors
key,first,inv=np.unique(np.concatenate([np.round(P*4e4),np.round(N*60),np.round(np.clip(U,-1.99,1.99)*16384),np.round(S_*255),np.round(W*40)[:,None]],1).astype('i4'),axis=0,return_index=True,return_inverse=True); inv=inv.reshape(-1); p,no,uv,s,w=P[first],N[first],U[first],S_[first],W[first]; say(len(p),'points')
pp=p.copy(); nn=no.copy(); g=G[first]; d=np.isin(g,[1,8]); a=g==3; pp[d]=mv(DOOR_,p[d]); nn[d]=rot(DOOR_,no[d]); pp[a]=mv(ARM_,p[a]); nn[a]=rot(ARM_,no[a]); f=inv.reshape(-1,3); f=f[(f[:,0]!=f[:,1])&(f[:,1]!=f[:,2])&(f[:,0]!=f[:,2])]; f=f[np.unique(np.sort(f,1),axis=0,return_index=True)[1]]; near_=np.unique(np.round(p*4e4).astype("i4"),axis=0,return_inverse=True)[1].reshape(-1); q3=near_[f]; f=f[(q3[:,0]!=q3[:,1])&(q3[:,1]!=q3[:,2])&(q3[:,0]!=q3[:,2])]
# the right side is the same again; what is pressed flat by a shut door is not there then
# threads, letters, screws and joints lie so close to what is under them that they take its light: they throw no shade
kd=np.round(s[:,5]*32).astype(int); ink_=(s[:,:3].max(1)<.05); small=(kd>=15)|np.isin(g,[5,6,8])|(ink_&(s[:,3]<.5)&(kd==0)); fs=f[~small[f].all(1)]
mine=[mesh('open',pp,nn,fs),mesh('shut',p,no,fs)]; twin=mesh('twin',pp[:]*[-1,1,1],None,fs)
flat=g==7; o_=mine[1]; bad=np.nonzero(flat)[0]; 
for o in (*mine,twin): paint(o,.16)
# the grid in the air: at every place a grain that notes the light from six sides
GX,GY,GZ=np.linspace(.02,.98,25),np.linspace(-1.0,.62,41),np.linspace(.06,1.04,26); C=np.stack(np.meshgrid(GX,GY,GZ,indexing='ij'),-1).reshape(-1,3); oct_=np.array([(1,0,0),(-1,0,0),(0,1,0),(0,-1,0),(0,0,1),(0,0,-1)],float); of=np.array([(0,2,4),(2,1,4),(1,3,4),(3,0,4),(2,0,5),(1,2,5),(3,1,5),(0,3,5)]); air=mesh('air',(C[:,None]+oct_*.0008).reshape(-1,3),np.tile(oct_,(len(C),1)),(np.arange(len(C))[:,None,None]*6+of).reshape(-1,3)); paint(air,.5)
sc.render.engine='CYCLES'; sc.cycles.samples=SPP; sc.cycles.use_denoising=False; sc.cycles.max_bounces=5; sc.cycles.diffuse_bounces=5; world=bpy.data.worlds.new('w'); sc.world=world; world.use_nodes=True; bg=[x for x in world.node_tree.nodes if x.type=='BACKGROUND'][0]; bg.inputs[0].default_value=(1,1,1,1)
bk=sc.render.bake; bk.use_pass_direct=True; bk.use_pass_indirect=True; bk.use_pass_color=False; bk.margin=0
def lamp(at,to,r,w,spread=170):
    l=bpy.data.lights.new('l','AREA'); l.shape='DISK'; l.size=r*2; l.energy=w; l.spread=math.radians(spread); o=bpy.data.objects.new('l',l); o.location=at; o.rotation_euler=(Vector(to)-Vector(at)).to_track_quat('-Z','Y').to_euler(); sc.collection.objects.link(o); return o
D4=Matrix(DOOR_.tolist()); lamps=[lamp((0,.10,.955),(0,.02,0),.022,1.6)]
for s_ in (1,-1):
    lamps+=[lamp((s_*.38,-.60,.455),(s_*.38,-.72,.1),.012,.22,150),lamp((s_*.640,-.02,.205),(s_*.52,-.02,.10),.008,.030,140)]
    x=D4@Vector((.700,-.14,.283)); t=D4@Vector((.60,-.14,.0)); lamps.append(lamp((s_*x.x,x.y,x.z),(s_*t.x,t.y,t.z-.2),.016,.35,150))
def bake(o,kind='DIFFUSE'):
    me=o.data; at=me.color_attributes.get('b') or me.color_attributes.new('b','FLOAT_COLOR','CORNER'); me.color_attributes.active_color=at
    for x in bpy.data.objects: x.select_set(False)
    o.select_set(True); bpy.context.view_layer.objects.active=o; bpy.ops.object.bake(type=kind,target='VERTEX_COLORS'); at=me.color_attributes['b']; a=np.empty(len(me.loops)*4,'f4'); at.data.foreach_get('color',a); a=a.reshape(-1,4)[:,0]; vi=np.empty(len(me.loops),'i4'); me.loops.foreach_get('vertex_index',vi); k=len(me.vertices); return np.bincount(vi,a,k)/np.maximum(1,np.bincount(vi,minlength=k))
def scene(*on,sky,night):
    for o in bpy.data.objects: o.hide_render=o not in on and o not in(lamps if night else [])
    bg.inputs[1].default_value=sky
res={};grid={}
O=[car,dl,dr,ground,mine[0],twin,air]; Z=[car,shutl,shutr,ground,mine[1],twin,air]
def flatten():
    """The twin for shut doors would stand open, so on that side the plain car is enough."""
scene(*O,sky=1,night=False); res['open']=bake(mine[0]); say('sky, open',res['open'].mean()); grid['open']=bake(air)
scene(*[x for x in Z if x is not twin],sky=1,night=False); res['shut']=bake(mine[1]); say('sky, shut',res['shut'].mean()); grid['shut']=bake(air)
scene(*O,sky=0,night=True); res['lamp']=bake(mine[0]); say('lamps',res['lamp'].mean()); grid['lamp']=bake(air)
scene(*O,sky=1,night=False); world.light_settings.distance=.035; sc.cycles.samples=max(16,SPP//3); res['near']=bake(mine[0],'AO'); say('corners',res['near'].mean())
# what is covered by something else takes over some of the light beside it, or it would show as a dark spot in the open
from scipy.spatial import cKDTree
import scipy.sparse as sp
e_=np.vstack([fs[:,[0,1]],fs[:,[1,2]],fs[:,[2,0]]]); M_=sp.coo_matrix((np.ones(len(e_)*2),(np.r_[e_[:,0],e_[:,1]],np.r_[e_[:,1],e_[:,0]])),shape=(len(p),len(p))).tocsr(); u3,wi=np.unique(np.round(p*4e4).astype('i4'),axis=0,return_inverse=True); wi=wi.reshape(-1); own=~small&(np.bincount(fs.ravel(),minlength=len(p))>0)
ok=own&(res['near']>.16)
for step_ in range(3):
    ct=M_@ok.astype(float); new=own&~ok&(ct>0)
    for k_ in res: v_=M_@np.where(ok,res[k_],0); res[k_][new]=np.maximum(res[k_][new],.62*v_[new]/ct[new])
    ok=ok|new
T_=cKDTree(pp[own]); near3=T_.query(pp[~own],k=4)[1]
for k_ in res: res[k_][~own]=res[k_][own][near3].mean(1)
np.savez('/tmp/cab/light.npz',g=g,p=p,**res,**{'g_'+k:v for k,v in grid.items()})
kind=np.round(s[:,5]*32).astype(int); dark=(s[:,:3].max(1)<.045)&(s[:,4]>.93)
# noted as square roots, so that the dark keeps its steps. The lamps: 1 is the brightest place of a seat
ref=np.percentile(res['lamp'][(g==0)&(p[:,1]>-.4)&(p[:,1]<.1)&(p[:,2]<.36)&(p[:,0]<.55)],97); say('lamp unit',ref)
L=np.stack([np.sqrt(np.clip(res['open'],0,1)),np.sqrt(np.clip(res['shut']*2,0,1)),np.sqrt(np.clip(res['lamp']/ref/2,0,1)),np.clip(res['near'],0,1)],1); L[dark]*=.35
u8=lambda x:np.clip(np.round(x*255),0,255).astype('u1'); yup=lambda v:np.stack([v[:,0],v[:,2],-v[:,1]],1).astype('f4')

# what no light ever reaches cannot be seen either
dead=(res['open']<4e-4)&(res['shut']<4e-4)&(res['lamp']<4e-4*ref); big_=np.linalg.norm(p[f[:,0]]-p[f[:,1]],axis=1)+np.linalg.norm(p[f[:,1]]-p[f[:,2]],axis=1)>.030; f=f[~dead[f].all(1)|big_]; used=np.unique(f); f=np.searchsorted(used,f); p,no,uv,s,w,L=[x[used] for x in (p,no,uv,s,w,L)]; say('left after what is hidden went:',len(p),'points',len(f),'tris')
yup(p).tofile(out+'.p'); yup(no).tofile(out+'.n'); u8(np.concatenate([s[:,:3],np.clip(w,0,1)[:,None]],1)).tofile(out+'.c'); u8(s[:,3:7]).tofile(out+'.s'); u8(L).tofile(out+'.l'); np.clip(np.round((uv+2)/4*65535),0,65535).astype('u2').tofile(out+'.u'); f.astype('u4').tofile(out+'.i')
# the grid: mean and direction, holes inside solid things filled from beside them
vol=[]
for k,sc_ in (('open',1),('shut',2),('lamp',1/ref/2)):
    e=grid[k].reshape(len(C),6)*sc_; m=e.mean(1); d3=np.stack([e[:,0]-e[:,1],e[:,4]-e[:,5],-(e[:,2]-e[:,3])],1)/2; vol.append(np.concatenate([m[:,None],d3],1).reshape(25,41,26,4))
solid=(vol[0][...,0]+vol[2][...,0])<.012
for v_ in vol:
    v_=v_; ok=~solid; 
    for _ in range(6):
        pad=np.pad(v_*ok[...,None],((1,1),)*3+((0,0),)); c_=np.pad(ok.astype(float),1); sm=0;ct=0
        for ax in range(3):
            for h in (-1,1): sm=sm+np.roll(pad,h,ax)[1:-1,1:-1,1:-1]; ct=ct+np.roll(c_,h,ax)[1:-1,1:-1,1:-1]
        new=~ok&(ct>0); v_[new]=(sm[new]/ct[new][:,None]); ok=ok|new
# x across, y up, z forwards as in the game; the texture is x, y, z with the three kinds one above the other
b=[]
for v_ in vol:
    v_=v_[:,::-1].transpose(1,2,0,3); m=v_[...,0]; b.append(np.concatenate([u8(np.sqrt(np.clip(m,0,1)))[...,None],u8(np.clip(v_[...,1:]/np.maximum(m,1e-4)[...,None]*.5,-.5,.5)+.5)],-1))
b=np.stack(b); say('grid',b.shape); open(out+'.air','wb').write(gzip.compress(b.tobytes(),9)); say(os.path.getsize(out+'.air'))
