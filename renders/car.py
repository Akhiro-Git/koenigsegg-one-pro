"""Cycles renders of the McQueen. Usage:
python car.py <src.glb> <textures dir> <out.png> <shot> [width] [samples] [paint] [accent] [wheel]"""
import math, sys
import bpy
from mathutils import Matrix, Vector

glb, tex, out, shot = sys.argv[1:5]
opt = dict(enumerate(sys.argv[5:]))
W, SAMPLES = int(opt.get(0, 960)), int(opt.get(1, 48))
srgb = lambda h: [((c / 12.92) if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4) for c in (int(h[i:i + 2], 16) / 255 for i in (1, 3, 5))]
PAINT, ACCENT, WHEEL = srgb(opt.get(2, "#9A0B1E")), srgb(opt.get(3, "#B00D28")), srgb(opt.get(4, "#26262b"))

bpy.ops.wm.read_factory_settings(use_empty=True)
S = bpy.context.scene
bpy.ops.import_scene.gltf(filepath=glb)
root = bpy.data.objects.new("car", None)
S.collection.objects.link(root)
objs = [o for o in S.objects if o.type == "MESH"]
bpy.context.view_layer.update()
pts = [o.matrix_world @ Vector(c) for o in objs for c in o.bound_box]
lo, hi = (Vector(f(p[i] for p in pts) for i in range(3)) for f in (min, max))
k = 4.5 / max(hi - lo)
fix = Matrix.Scale(k, 4) @ Matrix.Translation(-Vector(((lo.x + hi.x) / 2, (lo.y + hi.y) / 2, 0)))
tyre = next(o for o in objs if "Tyre" in o.name)
floor_z = min((tyre.matrix_world @ v.co).z for v in tyre.data.vertices) * k
for o in objs:
    o.data.transform(Matrix.Translation((0, 0, -floor_z)) @ fix @ o.matrix_world)
    o.parent = None
    o.matrix_world = Matrix()
import bmesh
seats = next(o for o in objs if "Seats" in o.name)  # the nose crest is part of this mesh
bm = bmesh.new(); bm.from_mesh(seats.data)
bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.y < -1.8], context="VERTS")
bm.to_mesh(seats.data); bm.free()
print("size", (hi - lo) * k)

KEY = dict(KOP_Body_Shd="body", KOP_Seats_Shd="seats", KOP_Rims_Shd="rims", KOP_InCarbonFiber_Shd="carbon_in", KOP_OutCarbonFiber_Shd="carbon_out",
           KOP_DiskBrake_Shd="brakes", KOP_Cockpit_Shd="cockpit", KOP_Steel_Shd="steel")
for m in bpy.data.materials:
    name = KEY.get(m.name)
    t = m.node_tree
    if not t:
        continue
    b = next((n for n in t.nodes if n.type == "BSDF_PRINCIPLED"), None)
    if not b:
        continue
    N, L = t.nodes, t.links
    if m.name == "KOP_Emissive_Shd":
        b.inputs["Emission Strength"].default_value = 6
    if not name:
        continue
    for n in N:  # healed maps in place of the originals, keeping alpha where there is one
        if n.type == "TEX_IMAGE":
            cs = n.image.colorspace_settings.name
            to = {l.to_node.type for o in n.outputs for l in o.links}
            if "NORMAL_MAP" in to:
                n.image = bpy.data.images.load(f"{tex}/{name}_normal.png")
            elif "SEPARATE_COLOR" in to or "SEPRGB" in to:
                n.image = bpy.data.images.load(f"{tex}/{name}_mr.png")
            else:
                continue
            n.image.colorspace_settings.name = "Non-Color"
    img = N.new("ShaderNodeTexImage"); img.image = bpy.data.images.load(f"{tex}/{name}_base.png")
    msk = N.new("ShaderNodeTexImage"); msk.image = bpy.data.images.load(f"{tex}/{name}_mask.png"); msk.image.colorspace_settings.name = "Non-Color"
    sep = N.new("ShaderNodeSeparateColor"); L.new(msk.outputs[0], sep.inputs[0])
    def mix(fac, a, col):
        x = N.new("ShaderNodeMix"); x.data_type = "RGBA"
        L.new(fac, x.inputs[0]); L.new(a, x.inputs[6]); x.inputs[7].default_value = (*col, 1)
        return x.outputs[2]
    def ramp(sock, value):  # override a scalar input where the paint mask is set
        x = N.new("ShaderNodeMix"); x.data_type = "FLOAT"
        L.new(sep.outputs[0], x.inputs[0]); x.inputs[3].default_value = value
        i = b.inputs[sock]
        if i.links:
            L.new(i.links[0].from_socket, x.inputs[2])
        else:
            x.inputs[2].default_value = i.default_value
        L.new(x.outputs[0], i)
    col = mix(sep.outputs[1], mix(sep.outputs[0], img.outputs[0], PAINT), ACCENT)
    if name == "rims":
        g = N.new("ShaderNodeMix"); g.data_type = "RGBA"; g.inputs[0].default_value = 0.92
        L.new(col, g.inputs[6]); g.inputs[7].default_value = (*WHEEL, 1); col = g.outputs[2]
        for k_, v in (("Roughness", 0.3), ("Metallic", 0.9)):
            for l in list(b.inputs[k_].links):
                L.remove(l)
            b.inputs[k_].default_value = v
    L.new(col, b.inputs["Base Color"])
    if name == "body":
        ramp("Metallic", 0.4)
        ramp("Roughness", 0.32)
        b.inputs["Coat Weight"].default_value, b.inputs["Coat Roughness"].default_value = 1, 0.015


def area(loc, target, size, power, color=(1, 1, 1)):
    d = bpy.data.lights.new("l", "AREA")
    d.shape, d.size, d.size_y, d.energy, d.color = "RECTANGLE", *size, power, color
    o = bpy.data.objects.new("l", d)
    o.location = loc
    o.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    o.visible_camera = False
    S.collection.objects.link(o)


# floor
bpy.ops.mesh.primitive_plane_add(size=80)
f = bpy.context.object
fm = bpy.data.materials.new("floor"); fm.use_nodes = True
fb = fm.node_tree.nodes["Principled BSDF"]
fb.inputs["Base Color"].default_value, fb.inputs["Roughness"].default_value = (0.010, 0.010, 0.011, 1), 0.22
f.data.materials.append(fm)

# nose points to -y
RIM = (1, 0.03, 0.10)
area((0, 0.2, 4.2), (0, 0.2, 0), (0.9, 6.5), 230)
area((3.6, -0.4, 2.8), (0.4, 0, 0.5), (6, 0.35), 70)
area((-3.8, -0.6, 2.6), (-0.4, 0, 0.5), (6, 0.35), 70)
area((0.8, -6.5, 1.9), (0, -1.5, 0.4), (3.4, 0.5), 80)
area((3.2, 4.6, 1.5), (0, 1, 0.6), (2.6, 0.7), 120, RIM)
area((-3.2, 4.6, 1.5), (0, 1, 0.6), (2.6, 0.7), 120, RIM)

SHOTS = dict(
    front=((-3.9, -5.3, 1.15), (0.08, 0, 0.46), 45, 11),
    side=((-7.4, 0, 0.85), (0, 0, 0.48), 50, 16),
    rear=((3.4, 5.3, 1.5), (0, 0.2, 0.5), 48, 11),
    nose=((-1.7, -4.7, 0.85), (-0.3, -1.7, 0.5), 60, 8),
    tall=((-6.6, -9.2, 1.9), (0.05, 0, 0.35), 50, 16),
    wheel=((-2.9, -2.6, 0.55), (-0.8, -1.25, 0.4), 70, 4),
)
loc, target, lens, fstop = SHOTS[shot]
d = bpy.data.cameras.new("c")
d.lens, d.dof.use_dof, d.dof.aperture_fstop = lens, True, fstop
d.dof.focus_distance = (Vector(target) - Vector(loc)).length - 0.9
c = bpy.data.objects.new("c", d)
c.location = loc
c.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
S.collection.objects.link(c)
S.camera = c

w = bpy.data.worlds.new("w"); S.world = w; w.use_nodes = True
w.node_tree.nodes["Background"].inputs[0].default_value = (0.0045, 0.0045, 0.005, 1)
S.render.engine = "CYCLES"
S.cycles.samples, S.cycles.use_denoising, S.cycles.max_bounces, S.cycles.transparent_max_bounces = SAMPLES, True, 8, 16
S.render.resolution_x, S.render.resolution_y = W, int(W * (1.85 if shot == 'tall' else 9 / 16))
S.view_settings.view_transform = "AgX"
S.view_settings.look = "AgX - Medium High Contrast"
S.render.filepath = out
bpy.ops.render.render(write_still=True)
