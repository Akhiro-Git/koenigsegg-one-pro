"""Bakes how much open sky each point of the car and floor can see.
Usage: python renders/shade.py plain.glb outDir floor.png"""
import sys, os
import bpy
import numpy as np
from mathutils import Vector

src, out, floor_png = sys.argv[1:4]
os.makedirs(out, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src, merge_vertices=False)
sc = bpy.context.scene
sc.render.engine = "CYCLES"
sc.cycles.device = "CPU"
sc.world = bpy.data.worlds.new("w")
car = [o for o in sc.objects if o.type == "MESH"]
pts = {o: np.array([o.matrix_world @ v.co for v in o.data.vertices]) for o in car}
allp = np.concatenate(list(pts.values()))
tyre = next(o for o in car if o.data.materials[0].name.startswith("Tyre"))
lo, hi = allp.min(0), allp.max(0)
size = (hi - lo)[1]          # car length runs along Blender's y
floor = pts[tyre][:, 2].min()
metre = size / 4.5
sc.world.light_settings.distance = 1.6 * metre

W, L = 6.0, 9.0              # metres of floor covered by the picture
bpy.ops.mesh.primitive_plane_add(size=1, location=((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, floor))
plane = bpy.context.object
plane.scale = (W * metre, L * metre, 1)
bpy.context.view_layer.update()

def select(o):
    bpy.ops.object.select_all(action="DESELECT")
    o.select_set(True)
    bpy.context.view_layer.objects.active = o

sc.render.bake.margin = 0
sc.cycles.samples = 48
for o in car:
    m = o.data
    name = m.materials[0].name
    a = m.color_attributes.new("shade", "FLOAT_COLOR", "POINT")
    m.color_attributes.active_color = a
    select(o)
    bpy.ops.object.bake(type="AO", target="VERTEX_COLORS")
    v = np.empty(len(m.vertices) * 4, np.float32)
    a.data.foreach_get("color", v)
    v = np.clip(v.reshape(-1, 4)[:, 0], 0, 1)
    (v * 255 + 0.5).astype(np.uint8).tofile(f"{out}/{name}.bin")
    print(name, len(v), "mean", round(float(v.mean()), 3), flush=True)

img = bpy.data.images.new("floor", 512, 768, float_buffer=True)
mat = bpy.data.materials.new("floor")
mat.use_nodes = True
n = mat.node_tree.nodes.new("ShaderNodeTexImage")
n.image = img
mat.node_tree.nodes.active = n
plane.data.materials.append(mat)
sc.cycles.samples = 256
sc.world.light_settings.distance = 6 * metre
select(plane)
bpy.ops.object.bake(type="AO", target="IMAGE_TEXTURES")
px = np.array(img.pixels[:], np.float32).reshape(768, 512, 4)[..., 0]
np.save(f"{out}/floor.npy", px)
from PIL import Image, ImageFilter
Image.fromarray((np.clip(px[::-1], 0, 1) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.2)).save(floor_png)
print("floor", px.min(), px.max(), "front", (lo[1], hi[1]))
