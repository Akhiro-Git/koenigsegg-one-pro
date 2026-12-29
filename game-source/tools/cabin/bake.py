"""python bake.py <Door|Arm|Body|WordsL|WordsR> <detail 0..1> <out>: builds a group, bakes the shade in its corners and writes plain numbers."""
import sys,time,os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import bpy,numpy as np
bpy.ops.wm.read_factory_settings(use_empty=True); sc=bpy.context.scene
import trim
name,q,out=sys.argv[1],float(sys.argv[2]),sys.argv[3]; t0=time.time(); P=trim.build(name,q); V=[];N=[];S=[]
for me,s in P:
    k=len(me.vertices); v=np.empty(k*3,'f4'); me.vertices.foreach_get('co',v); v=v.reshape(-1,3); L=len(me.loops); li=np.empty(L,'i4'); me.loops.foreach_get('vertex_index',li); cn=np.empty(L*3,'f4'); me.corner_normals.foreach_get('vector',cn); cn=cn.reshape(-1,3)
    p=v[li]; a=np.linalg.norm(np.cross(p[1::3]-p[0::3],p[2::3]-p[0::3]),axis=1); good=np.repeat(a>1e-11,3)
    V.append(p[good]);N.append(cn[good]);S.append(np.tile([*s.rgb,s.metal,s.rough,s.kind/16,0],(good.sum(),1)))
V=np.concatenate(V);N=np.concatenate(N);S=np.concatenate(S); print(name,len(V)//3,'tris',round(time.time()-t0,1),flush=True)
me=bpy.data.meshes.new('all'); key,ix=np.unique(np.round(V*2e5).astype('i8'),axis=0,return_inverse=True); ix=ix.reshape(-1); f=np.sort(ix.reshape(-1,3),1); _,one=np.unique(f,axis=0,return_index=True); g=np.zeros(len(f),bool); g[one]=1; g&=(f[:,0]!=f[:,1])&(f[:,1]!=f[:,2]); g=np.repeat(g,3); V,N,S,ix=V[g],N[g],S[g],ix[g]
me.vertices.add(len(key)); me.vertices.foreach_set('co',(key/2e5).astype('f4').ravel()); n=len(ix)
me.loops.add(n); me.loops.foreach_set('vertex_index',ix.astype('i4')); me.polygons.add(n//3); me.polygons.foreach_set('loop_start',np.arange(0,n,3,dtype='i4')); me.update(calc_edges=True); me.validate(verbose=False)
me.polygons.foreach_set('use_smooth',np.zeros(n//3,bool)); me.normals_split_custom_set(N.tolist())
c=me.color_attributes.new('ao','FLOAT_COLOR','CORNER'); me.color_attributes.active_color=c; ob=bpy.data.objects.new('all',me); sc.collection.objects.link(ob); me.materials.append(bpy.data.materials.new('m'))
if name!='Arm':
    v,fc=(trim.DV,trim.DF) if name=='Door' else (trim.V,trim.F); cm=bpy.data.meshes.new('car'); cm.from_pydata([tuple(p) for p in v],[],fc); sc.collection.objects.link(bpy.data.objects.new('car',cm))
sc.render.engine='CYCLES'; sc.cycles.samples=48; w=bpy.data.worlds.new('w'); sc.world=w; w.light_settings.distance=.22
bpy.context.view_layer.objects.active=ob; ob.select_set(True); bpy.ops.object.bake(type='AO',target='VERTEX_COLORS'); a=np.empty(n*4,'f4'); c.data.foreach_get('color',a); a=a.reshape(-1,4)[:,0]; print('ao',a.min(),a.mean(),a.max(),round(time.time()-t0,1),flush=True)
nq=np.round(N*40).astype('i8'); k2=np.concatenate([ix[:,None],nq,np.round(S*255).astype('i8')],1); u,first,inv=np.unique(k2,axis=0,return_index=True,return_inverse=True); inv=inv.reshape(-1); cnt=np.bincount(inv); ao=np.bincount(inv,a)/cnt
pos=V[first]; nor=N[first]; car=np.stack([pos[:,0],pos[:,2],-pos[:,1]],1).astype('f4'); no=np.stack([nor[:,0],nor[:,2],-nor[:,1]],1).astype('f4'); s=S[first]; u8=lambda x:np.clip(np.round(x*255),0,255).astype('u1')
car.tofile(out+'.p');no.tofile(out+'.n');u8(np.concatenate([s[:,:3],ao[:,None]],1)).tofile(out+'.c');u8(s[:,3:7]).tofile(out+'.s');inv.astype('u4').tofile(out+'.i'); print(len(car),'verts',round(time.time()-t0,1))
