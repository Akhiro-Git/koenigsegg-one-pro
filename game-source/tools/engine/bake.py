import sys,time; sys.path.insert(0,'/tmp/eng/src')
import bpy,numpy as np,math,engine,kit
q=float(sys.argv[1]); out=sys.argv[2]; t0=time.time()
bpy.ops.wm.read_factory_settings(use_empty=True); sc=bpy.context.scene
P=engine.build(q); V=[];N=[];F=[];S=[];o=0
HOT=np.array([[abs(p.x),p.y,p.z] for p in engine.HOT]+[[.455,1.34,.655],[.285,1.585,.655],[.30,1.665,.69]])
for me,s in P:
    k=len(me.vertices); v=np.empty(k*3,'f4'); me.vertices.foreach_get('co',v); v=v.reshape(-1,3)
    L=len(me.loops); li=np.empty(L,'i4'); me.loops.foreach_get('vertex_index',li); cn=np.empty(L*3,'f4'); me.corner_normals.foreach_get('vector',cn); cn=cn.reshape(-1,3)
    f=li.reshape(-1,3)
    p=v[li]; a=np.linalg.norm(np.cross(p[1::3]-p[0::3],p[2::3]-p[0::3]),axis=1); good=np.repeat(a>1e-10,3)
    h=np.zeros(L)
    if s.kind==8: d=np.sqrt(((np.stack([abs(p[:,0]),p[:,1],p[:,2]],1)[:,None]-HOT[None])**2).sum(-1)).min(1); h=np.clip(1-d/.22,0,1)
    V.append(p[good]);N.append(cn[good]);S.append(np.concatenate([np.tile([*s.rgb,s.metal,s.rough,s.kind/16],(good.sum(),1)),h[good,None]],1))
V=np.concatenate(V);N=np.concatenate(N);S=np.concatenate(S); print(len(V)//3,'tris',round(time.time()-t0,1))
# shade in the corners: baked against the whole bay
me=bpy.data.meshes.new('all'); key,ix=np.unique(np.round(V*2e5).astype('i8'),axis=0,return_inverse=True); ix=ix.reshape(-1); f=np.sort(ix.reshape(-1,3),1); _,one=np.unique(f,axis=0,return_index=True); g=np.zeros(len(f),bool); g[one]=1; g&=(f[:,0]!=f[:,1])&(f[:,1]!=f[:,2]); g=np.repeat(g,3); V,N,S,ix=V[g],N[g],S[g],ix[g]
me.vertices.add(len(key)); me.vertices.foreach_set('co',(key/2e5).astype('f4').ravel()); n=len(ix)
me.loops.add(n); me.loops.foreach_set('vertex_index',ix.astype('i4')); me.polygons.add(n//3); me.polygons.foreach_set('loop_start',np.arange(0,n,3,dtype='i4')); me.update(calc_edges=True); me.validate(verbose=False); print('loops',n,len(me.loops),flush=True)
me.polygons.foreach_set('use_smooth',np.zeros(n//3,bool)); me.normals_split_custom_set(N.tolist())
c=me.color_attributes.new('ao','FLOAT_COLOR','CORNER'); me.color_attributes.active_color=c
ob=bpy.data.objects.new('all',me); sc.collection.objects.link(ob); me.materials.append(bpy.data.materials.new('m'))
T=np.fromfile('/tmp/pk/hood/tris.bin','f4').reshape(-1,11); mi=T[:,9]; p=T[:,10]; C=[16,17,28,29,23,32,33]+list(range(36,55))+list(range(68,75))
lid=((mi==0)&(p==0))|((mi==5)&np.isin(p,C))|((mi==7)&(p==61))|((mi==4)&(p==7)); W=T[~lid][:,:9].reshape(-1,3); W=np.stack([W[:,0],-W[:,2],W[:,1]],1)
cm=bpy.data.meshes.new('car'); cm.from_pydata(W.tolist(),[],np.arange(len(W)).reshape(-1,3).tolist()); sc.collection.objects.link(bpy.data.objects.new('car',cm))
sc.render.engine='CYCLES'; sc.cycles.samples=96; w=bpy.data.worlds.new('w'); sc.world=w; w.light_settings.distance=.45
bpy.context.view_layer.objects.active=ob; ob.select_set(True)
bpy.ops.object.bake(type='AO',target='VERTEX_COLORS'); a=np.empty(n*4,'f4'); c.data.foreach_get('color',a); a=a.reshape(-1,4)[:,0]; print('ao',a.min(),a.mean(),a.max(),round(time.time()-t0,1))
# the same corner only once
nq=np.round(N*40).astype('i8'); k2=np.concatenate([ix[:,None],nq,np.round(S*255).astype('i8')],1); u,first,inv=np.unique(k2,axis=0,return_index=True,return_inverse=True); inv=inv.reshape(-1)
cnt=np.bincount(inv); ao=np.bincount(inv,a)/cnt
pos=V[first]; nor=N[first]; car=np.stack([pos[:,0],pos[:,2]-.07694,-pos[:,1]-.0803],1).astype('f4'); no=np.stack([nor[:,0],nor[:,2],-nor[:,1]],1).astype('f4')
s=S[first]; col=np.concatenate([s[:,:3],ao[:,None]],1); srf=np.stack([s[:,3],s[:,4],s[:,5],s[:,6]],1)
u8=lambda x:np.clip(np.round(x*255),0,255).astype('u1')
car.tofile(out+'.p');no.tofile(out+'.n');u8(col).tofile(out+'.c');u8(srf).tofile(out+'.s');inv.astype('u4').tofile(out+'.i'); print(len(car),'verts',round(time.time()-t0,1))
