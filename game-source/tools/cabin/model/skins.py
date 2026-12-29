"""Takes the large surfaces of the cabin out of the model: the seat's pieces rounded off (Catmull-Clark), the tub, the floor and the roof lining as they are. Left half only. -> /tmp/cab/skins.pkl"""
import sys; sys.path.insert(0,'/tmp/door'); from lab import *; import bmesh,pickle
bpy.ops.wm.open_mainfile(filepath='/tmp/door/car.blend'); out={}
def get(o):
    me=o.data; me.calc_loop_triangles(); n=len(me.loop_triangles); f=np.empty(n*3,'i4'); me.loop_triangles.foreach_get('vertices',f); l=np.empty(n*3,'i4'); me.loop_triangles.foreach_get('loops',l); v=np.empty(len(me.vertices)*3,'f4'); me.vertices.foreach_get('co',v); cn=np.empty(len(me.loops)*3,'f4'); me.corner_normals.foreach_get('vector',cn)
    v=v.reshape(-1,3)[f]; c=cn.reshape(-1,3)[l]; k,i,inv=np.unique(np.round(np.hstack([v*1e5,c*50])).astype('i8'),axis=0,return_index=True,return_inverse=True); return v[i],c[i],inv.reshape(-1,3)
SKIN=dict(Cockpit=[1,2,3,36],Seats=[1,2,5,8,10,11,13])
for n,ids in SKIN.items():
    for q in ids:
        o=cut(n,[q],copy=True)
        if n=='Seats' and q not in(11,13,2):
            bm=bmesh.new(); bm.from_mesh(o.data); bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=2e-5); bmesh.ops.join_triangles(bm,faces=bm.faces,angle_face_threshold=.7,angle_shape_threshold=.7); bm.to_mesh(o.data); bm.free(); o.data.shade_smooth()
            for a in list(o.data.attributes):
                if a.name=='custom_normal': o.data.attributes.remove(a)
            m=o.modifiers.new('s','SUBSURF'); m.levels=2; m.render_levels=2; m.boundary_smooth='PRESERVE_CORNERS'; dg=bpy.context.evaluated_depsgraph_get(); me=bpy.data.meshes.new_from_object(o.evaluated_get(dg)); o.modifiers.clear(); o.data=me; me.shade_smooth()
        r=get(o); out[(n,q)]=r; print(n,q,len(r[2]),'tris')
pickle.dump(out,open('/tmp/cab/skins.pkl','wb')); print([o.name for o in bpy.data.objects])
