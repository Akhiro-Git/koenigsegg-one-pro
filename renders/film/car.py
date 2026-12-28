"""Builds car.blend: the full-detail car in daylight materials, real size, nose towards -Y, standing on z = 0.
python car.py <original.glb> <healed textures dir> <out.blend> [paint hex] [accent hex] [wheel hex]"""
import sys
import bpy, bmesh
from mathutils import Matrix, Vector

glb, tex, out = sys.argv[1:4]
o_ = dict(enumerate(sys.argv[4:]))
srgb = lambda h: [((c / 12.92) if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4) for c in (int(h[i:i + 2], 16) / 255 for i in (1, 3, 5))]
PAINT, ACCENT, WHEEL = [c * 0.74 for c in srgb(o_.get(0, "#FF4A00"))], srgb(o_.get(1, "#1A1B1D")), srgb(o_.get(2, "#6b6d72"))

bpy.ops.wm.read_factory_settings(use_empty=True)
S = bpy.context.scene
bpy.ops.import_scene.gltf(filepath=glb)
objs = [o for o in S.objects if o.type == "MESH"]
bpy.context.view_layer.update()
pts = [o.matrix_world @ v.co for o in objs for v in o.data.vertices]
lo, hi = (Vector(f(p[i] for p in pts) for i in range(3)) for f in (min, max))
k = 4.5 / max(hi - lo)
tyre = next(o for o in objs if "Tyre" in o.name)
fz = min((tyre.matrix_world @ v.co).z for v in tyre.data.vertices)
fix = Matrix.Scale(k, 4) @ Matrix.Translation(-Vector(((lo.x + hi.x) / 2, (lo.y + hi.y) / 2, fz)))
for o in objs:
    o.data.transform(fix @ o.matrix_world)
    o.parent = None
    o.matrix_world = Matrix()
for o in [o for o in S.objects if o.type != "MESH"]:
    bpy.data.objects.remove(o)
seats = next(o for o in objs if "Seats" in o.name)  # the nose crest is part of this mesh
bm = bmesh.new(); bm.from_mesh(seats.data)
bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.y < -1.8], context="VERTS")
bm.to_mesh(seats.data); bm.free()
print("size", (hi - lo) * k)

# one object per wheel, turning about its own hub, with its brake left behind
def part(o, keep, name, at):
    d = o.data.copy(); n = bpy.data.objects.new(name, d); S.collection.objects.link(n)
    b = bmesh.new(); b.from_mesh(d)
    bmesh.ops.delete(b, geom=[v for v in b.verts if not keep(v.co)], context="VERTS")
    b.to_mesh(d); b.free()
    d.transform(Matrix.Translation(-at)); n.location = at
    return n
rims, brakes = (next(o for o in objs if k in o.name) for k in ("Rims", "DiskBrake"))
corner = lambda sx, sy: (lambda c: c.x * sx > 0 and c.y * sy > 0)
for tag, sx, sy in (("FL", 1, -1), ("FR", -1, -1), ("RL", 1, 1), ("RR", -1, 1)):
    t = [v.co for v in tyre.data.vertices if corner(sx, sy)(v.co)]
    hub = Vector([(max(c[i] for c in t) + min(c[i] for c in t)) / 2 for i in range(3)])
    print("hub", tag, [round(c, 3) for c in hub], "radius", round((max(c.z for c in t) - min(c.z for c in t)) / 2, 3))
    part(tyre, corner(sx, sy), f"wheel_tyre_{tag}", hub); part(rims, corner(sx, sy), f"wheel_rim_{tag}", hub)
    for i, o in enumerate(o for o in objs if "DiskBrake" in o.name):
        part(o, corner(sx, sy), f"brake{i}_{tag}", hub)
for o in [o for o in objs if any(k in o.name for k in ("Rims", "Tyre", "DiskBrake"))]:
    bpy.data.objects.remove(o)

KEY = dict(KOP_Body_Shd="body", KOP_Seats_Shd="seats", KOP_Rims_Shd="rims", KOP_InCarbonFiber_Shd="carbon_in", KOP_OutCarbonFiber_Shd="carbon_out",
           KOP_DiskBrake_Shd="brakes", KOP_Cockpit_Shd="cockpit", KOP_Steel_Shd="steel")
for m in bpy.data.materials:
    name, t = KEY.get(m.name), m.node_tree
    b = t and next((n for n in t.nodes if n.type == "BSDF_PRINCIPLED"), None)
    if not b:
        continue
    N, L = t.nodes, t.links
    def scalar(sock, fac, value):  # override an input where fac is set
        x = N.new("ShaderNodeMix"); x.data_type = "FLOAT"
        L.new(fac, x.inputs[0]); x.inputs[3].default_value = value
        i = b.inputs[sock]
        if i.links: L.new(i.links[0].from_socket, x.inputs[2])
        else: x.inputs[2].default_value = i.default_value
        L.new(x.outputs[0], i)
    if name:
        for n in list(N):  # healed maps, without badges
            if n.type == "TEX_IMAGE":
                to = {l.to_node.type for q in n.outputs for l in q.links}
                kind = "normal" if "NORMAL_MAP" in to else "mr" if to & {"SEPARATE_COLOR", "SEPRGB"} else None
                if kind:
                    n.image = bpy.data.images.load(f"{tex}/{name}_{kind}.png"); n.image.colorspace_settings.name = "Non-Color"
        img = N.new("ShaderNodeTexImage"); img.image = bpy.data.images.load(f"{tex}/{name}_base.png")
        msk = N.new("ShaderNodeTexImage"); msk.image = bpy.data.images.load(f"{tex}/{name}_mask.png"); msk.image.colorspace_settings.name = "Non-Color"
        sep = N.new("ShaderNodeSeparateColor"); L.new(msk.outputs[0], sep.inputs[0])
        def mix(fac, a, col):
            x = N.new("ShaderNodeMix"); x.data_type = "RGBA"
            L.new(fac, x.inputs[0]); L.new(a, x.inputs[6]); x.inputs[7].default_value = (*col, 1)
            return x.outputs[2]
        col = mix(sep.outputs[1], mix(sep.outputs[0], img.outputs[0], PAINT), ACCENT)
        if name == "rims":
            col = mix(sep.outputs[2], col, WHEEL); col.node.inputs[0].default_value = 0.92
            for l in list(col.node.inputs[0].links): L.remove(l)
            for s, v in (("Roughness", 0.32), ("Metallic", 0.85)):
                for l in list(b.inputs[s].links): L.remove(l)
                b.inputs[s].default_value = v
        L.new(col, b.inputs["Base Color"])
        if name == "body":  # solid colour under a deep clear coat, with the faintest orange peel
            scalar("Metallic", sep.outputs[0], 0.0); scalar("Roughness", sep.outputs[0], 0.42)
            b.inputs["Coat Weight"].default_value, b.inputs["Coat Roughness"].default_value, b.inputs["Coat IOR"].default_value = 1, 0.022, 1.55
            co, ns, bp = N.new("ShaderNodeTexCoord"), N.new("ShaderNodeTexNoise"), N.new("ShaderNodeBump")
            ns.inputs["Scale"].default_value, ns.inputs["Detail"].default_value = 260, 1
            bp.inputs["Strength"].default_value, bp.inputs["Distance"].default_value = 0.05, 0.0004
            L.new(co.outputs["Object"], ns.inputs["Vector"]); L.new(ns.outputs[0], bp.inputs["Height"]); L.new(bp.outputs[0], b.inputs["Coat Normal"])
        if name == "carbon_out":
            b.inputs["Coat Weight"].default_value, b.inputs["Coat Roughness"].default_value = 0.7, 0.05
    if m.name == "KOP_Emissive_Shd":
        b.inputs["Emission Strength"].default_value = 3
    if m.name == "KOP_Tyre_Shd":
        for l in list(b.inputs["Roughness"].links) + list(b.inputs["Metallic"].links): L.remove(l)
        b.inputs["Roughness"].default_value, b.inputs["Metallic"].default_value = 0.72, 0
bpy.ops.file.pack_all()
bpy.ops.wm.save_as_mainfile(filepath=out)
