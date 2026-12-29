import bpy, math, numpy as np
from mathutils import Vector, Matrix
def start(res=(1100,750),samples=16):
    bpy.ops.wm.open_mainfile(filepath='/tmp/door/car.blend'); sc=bpy.context.scene
    w=bpy.data.worlds.new('w'); sc.world=w; w.use_nodes=True; nt=w.node_tree; bg=[n for n in nt.nodes if n.type=='BACKGROUND'][0]
    te=nt.nodes.new('ShaderNodeTexEnvironment'); te.image=bpy.data.images.load('/home/user/hyper/public/hyper/sky_day.webp'); nt.links.new(te.outputs[0],bg.inputs[0]); bg.inputs[1].default_value=3.2
    l=bpy.data.lights.new('s','SUN'); l.energy=4; l.angle=.05; o=bpy.data.objects.new('s',l); o.rotation_euler=(.6,.7,0); sc.collection.objects.link(o)
    sc.render.engine='CYCLES'; sc.cycles.samples=samples; sc.cycles.use_denoising=True; sc.view_settings.exposure=.5; sc.render.resolution_x,sc.render.resolution_y=res; sc.view_settings.view_transform='AgX'; sc.render.image_settings.file_format='JPEG'
    for m in bpy.data.materials: m.use_backface_culling=False
    return sc
def cut(name,ids,to=None,copy=False,M=None):
    """Takes the pieces of a part out into an object of their own."""
    o=bpy.data.objects[name]; me=o.data; p=np.empty(len(me.polygons),np.int32); me.attributes['piece'].data.foreach_get('value',p); on=np.isin(p,list(ids))
    n=o.copy(); n.data=me.copy(); bpy.context.scene.collection.objects.link(n)
    import bmesh
    for ob,kill in ((n,~on),)+(((o,on),) if not copy else ()):
        bm=bmesh.new(); bm.from_mesh(ob.data); bm.faces.ensure_lookup_table(); bmesh.ops.delete(bm,geom=[bm.faces[i] for i in np.nonzero(kill)[0]],context='FACES'); bm.to_mesh(ob.data); bm.free()
    if M is not None: n.matrix_world=M
    return n
def shot(sc,path,eye,to,fov=40):
    if 'cam' not in bpy.data.objects: sc.collection.objects.link(bpy.data.objects.new('cam',bpy.data.cameras.new('cam')))
    c=bpy.data.objects['cam']; sc.camera=c; c.location=eye; c.rotation_euler=(Vector(to)-Vector(eye)).to_track_quat('-Z','Y').to_euler(); c.data.angle=math.radians(fov); c.data.clip_start=.01; sc.render.filepath=path; bpy.ops.render.render(write_still=True)
