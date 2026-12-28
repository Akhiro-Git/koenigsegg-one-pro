"""Cycles still-life renders for the site. Usage: python details.py <scene> <out.png> [width] [samples]
Needs Blender's Python module (pip install bpy)."""
import math, random, sys
import bpy
from mathutils import Vector

scene_name, out = sys.argv[1], sys.argv[2]
W = int(sys.argv[3]) if len(sys.argv) > 3 else 1400
SAMPLES = int(sys.argv[4]) if len(sys.argv) > 4 else 96
bpy.ops.wm.read_factory_settings(use_empty=True)
S = bpy.context.scene
random.seed(4)


def mat(name, color, rough=0.4, metal=0.0, **kw):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*color, 1)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    for k, v in kw.items():
        b.inputs[k.replace("_", " ")].default_value = v
    return m


def bump(m, scale, strength, detail=8, stretch=(1, 1, 1), dist=0.002):
    t = m.node_tree
    n, bp = t.nodes.new("ShaderNodeTexNoise"), t.nodes.new("ShaderNodeBump")
    mp, co = t.nodes.new("ShaderNodeMapping"), t.nodes.new("ShaderNodeTexCoord")
    n.inputs["Scale"].default_value, n.inputs["Detail"].default_value = scale, detail
    mp.inputs["Scale"].default_value = stretch
    bp.inputs["Strength"].default_value, bp.inputs["Distance"].default_value = strength, dist
    t.links.new(co.outputs["Object"], mp.inputs[0])
    t.links.new(mp.outputs[0], n.inputs["Vector"])
    t.links.new(n.outputs[0], bp.inputs["Height"])
    t.links.new(bp.outputs[0], t.nodes["Principled BSDF"].inputs["Normal"])
    return m


def mesh(name, verts, faces, m, smooth=True):
    d = bpy.data.meshes.new(name)
    d.from_pydata(verts, [], faces)
    if smooth:
        d.polygons.foreach_set("use_smooth", [True] * len(d.polygons))
    o = bpy.data.objects.new(name, d)
    d.materials.append(m)
    S.collection.objects.link(o)
    return o


def grid(name, fn, nu, nv, m, wrap=False):
    v = [fn(i / nu, j / nv) for i in range(nu + 1) for j in range(nv + 1)]
    f = [(i * (nv + 1) + j, (i + 1) * (nv + 1) + j, (i + 1) * (nv + 1) + j + 1, i * (nv + 1) + j + 1) for i in range(nu) for j in range(nv)]
    return mesh(name, v, f, m)


def box(size, loc, m, r=0.01, rot=(0, 0, 0), seg=5):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot)
    o = bpy.context.object
    o.scale = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    b = o.modifiers.new("b", "BEVEL")
    b.width, b.segments, b.limit_method = r, seg, "NONE"
    o.data.materials.append(m)
    bpy.ops.object.shade_smooth()
    return o


def cyl(r, h, loc, m, rot=(0, 0, 0), bevel=0.004, v=128):
    bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=h, location=loc, rotation=rot, vertices=v)
    o = bpy.context.object
    b = o.modifiers.new("b", "BEVEL")
    b.width, b.segments, b.limit_method = bevel, 4, "ANGLE"
    o.data.materials.append(m)
    bpy.ops.object.shade_smooth_by_angle(angle=0.6)
    return o


def tube(pts, r, m, cyclic=False):
    c = bpy.data.curves.new("t", "CURVE")
    c.dimensions, c.bevel_depth, c.bevel_resolution, c.use_fill_caps = "3D", r, 6, True
    s = c.splines.new("POLY")
    s.points.add(len(pts) - 1)
    for p, q in zip(s.points, pts):
        p.co = (*q, 1)
    s.use_cyclic_u = cyclic
    o = bpy.data.objects.new("t", c)
    c.materials.append(m)
    S.collection.objects.link(o)
    return o


def light(loc, target, size, power, color=(1, 1, 1)):
    d = bpy.data.lights.new("l", "AREA")
    d.shape, d.size, d.size_y, d.energy, d.color = "RECTANGLE", size[0], size[1], power, color
    o = bpy.data.objects.new("l", d)
    o.location = loc
    o.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    S.collection.objects.link(o)


def camera(loc, target, lens=70, fstop=4, focus=None):
    d = bpy.data.cameras.new("c")
    d.lens = lens
    d.dof.use_dof, d.dof.aperture_fstop = True, fstop
    d.dof.focus_distance = (Vector(focus or target) - Vector(loc)).length
    o = bpy.data.objects.new("c", d)
    o.location = loc
    o.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    S.collection.objects.link(o)
    S.camera = o


RED, HOT = (0.42, 0.006, 0.02), (1, 0.05, 0.09)


def switches():
    alu = bump(mat("alu", (0.55, 0.56, 0.58), 0.26, 1), 40, 0.12, 4, (1, 60, 1))
    black = bump(mat("plate", (0.018, 0.018, 0.02), 0.36, 0.9), 40, 0.15, 4, (60, 1, 1))
    red = mat("red", RED, 0.3, 0.9)
    box((6, 1.5, 0.16), (0, 0, -0.08), black, 0.03)
    for y in (-0.86, 0.86):
        box((6, 0.06, 0.12), (0, y, -0.04), alu, 0.015)

    def knob(x, r=0.36, h=0.5):
        k = 46
        def f(u, v):
            a, z = u * 2 * math.pi, v * h
            edge = min(1, min(v, 1 - v) * 9)
            d = abs(math.sin(k * a / 2 + z * 34)) * abs(math.sin(k * a / 2 - z * 34))
            q = r - 0.02 * (1 - edge) + 0.02 * edge * d
            return (x + q * math.cos(a), q * math.sin(a), 0.05 + z)
        grid("knurl", f, 1400, 110, alu)
        cyl(r - 0.012, 0.04, (x, 0, 0.05 + h), alu, bevel=0.012)
        cyl(r + 0.05, 0.06, (x, 0, 0.03), red, bevel=0.012)
        box((0.022, r * 0.7, 0.012), (x, r * 0.42, 0.074 + h), red, 0.004)
    knob(-0.95)
    knob(1.5)
    for x in (-0.1, 0.65):
        cyl(0.17, 0.07, (x, 0, 0.03), alu, bevel=0.014)
        cyl(0.12, 0.05, (x, 0, 0.08), black, bevel=0.01)
        tilt = 0.42 if x < 0 else -0.42
        def lever(u, v, x=x, tilt=tilt):
            a, z = u * 2 * math.pi, v * 0.62
            q = 0.05 + 0.05 * v ** 1.6
            q *= math.sqrt(max(0, 1 - max(0, (v - 0.86) / 0.14) ** 2))
            px, py = q * math.cos(a), q * math.sin(a)
            return (x + px, py * math.cos(tilt) - z * math.sin(tilt), 0.08 + z * math.cos(tilt) + py * math.sin(tilt))
        grid("lever", lever, 64, 80, alu)
    light((-2, 2.6, 3), (0, 0, 0), (5, 0.7), 190)
    light((3.5, -1, 2.4), (0.4, 0, 0.2), (0.5, 3), 60)
    light((-3.4, 1.2, 0.9), (0, 0, 0.3), (1, 1.4), 90, HOT)
    camera((-1.9, -3.9, 2.3), (0.2, 0, 0.2), 62, 1.6, (-0.95, -0.3, 0.4))


def weave(all_red=False):
    black = mat("tow", (0.022, 0.022, 0.025), 0.3, 0.55, Coat_Weight=1.0, Coat_Roughness=0.04, Anisotropic=0.8)
    crim = mat("towr", (0.30, 0.004, 0.014), 0.3, 0.55, Coat_Weight=1.0, Coat_Roughness=0.04, Anisotropic=0.8)
    for m in (black, crim):
        bump(m, 12, 0.35, 3, (1, 1, 1), 0.004)
    N, p = 44, 0.1
    base = lambda x, y: 0.42 * math.exp(-((x * 0.55 + y * 0.8 - 0.1) ** 2) / 0.35)
    def over(i, j, warp):
        a = (i - j) % 4 < 2 if warp else (j - i) % 4 >= 2
        return 1 if a else -1
    for warp in (True, False):
        for i in range(N):
            c = (i - N / 2 + 0.5) * p
            def f(u, v, c=c, i=i, warp=warp):
                t = u * N - 0.5
                j = math.floor(t)
                k = t - j
                k = k * k * (3 - 2 * k)
                h = over(i, j, warp) * (1 - k) + over(i, j + 1, warp) * k if warp else over(j, i, False) * (1 - k) + over(j + 1, i, False) * k
                along, w = (u - 0.5) * N * p, (v - 0.5)
                x, y = (c + w * p * 0.97, along) if warp else (along, c + w * p * 0.97)
                return (x, y, base(x, y) + 0.0055 * h - 0.012 * w * w)
            grid("tow", f, N * 6, 6, crim if warp and (all_red or i % 8 in (0, 1)) else black)
    light((-1.5, 2.8, 2.6), (0, 0.2, 0), (4, 0.5), 110)
    light((2.6, 0.6, 1.8), (0, 0, 0), (0.4, 3), 45)
    light((-2.8, -0.6, 1), (0, 0, 0), (0.6, 2), 40, HOT)
    if all_red:
        camera((-0.5, -1.2, 3.1), (-0.1, 0.1, 0.15), 62, 4)
    else:
        camera((0.7, -2.3, 1.75), (0, 0.05, 0.12), 70, 2.2, (0.05, -0.2, 0.2))


def crimson():
    weave(True)


def stitch():
    suede = bump(mat("suede", (0.020, 0.019, 0.021), 0.95, 0, Sheen_Weight=1.0, Sheen_Roughness=0.45), 170, 0.9, 10, (1, 1, 1), 0.012)
    suede.node_tree.nodes["Principled BSDF"].inputs["Sheen Tint"].default_value = (0.42, 0.40, 0.43, 1)
    thread = bump(mat("thread", (0.55, 0.008, 0.03), 0.55, 0, Sheen_Weight=0.4), 60, 0.5, 2, (1, 8, 1), 0.004)
    path = lambda y: 0.16 * math.sin(y * 0.75)
    def surf(x, y):
        d = x - path(y)
        z = 0.12 * (1 - math.exp(-abs(d) / 0.10)) + 0.10 * math.exp(-((abs(d) - 0.42) ** 2) / 0.12)
        z -= 0.016 * math.exp(-((abs(d) - 0.16) ** 2) / 0.0012) * (0.6 + 0.4 * math.cos(y * 2 * math.pi / 0.17))
        return z - 0.05 * x * x + 0.004 * math.sin(3 * y + 2 * x)
    grid("suede", lambda u, v: ((u - 0.5) * 5, (v - 0.5) * 7, surf((u - 0.5) * 5, (v - 0.5) * 7)), 700, 700, suede)
    for side in (-1, 1):
        y = -3.3
        while y < 3.3:
            pts = []
            for k in range(13):
                t = k / 12
                yy = y + t * 0.128
                xx = path(yy) + side * 0.16 + 0.012 * (t - 0.5) * side
                pts.append((xx, yy, surf(xx, yy) + 0.016 * math.sin(math.pi * t) ** 0.6 - 0.004))
            tube(pts, 0.0145, thread)
            y += 0.17
    light((-2.6, 1.6, 1.5), (0, 0, 0), (0.7, 4), 95)
    light((2.4, 2.4, 1.6), (0, 0.4, 0), (2.4, 0.5), 60)
    light((2.6, -1.6, 0.8), (0, 0, 0), (0.5, 2), 22, HOT)
    camera((0.55, -2.5, 1.45), (0.02, 0.05, 0.02), 70, 2, (0.05, -0.3, 0.1))


def blades():
    m = mat("carbon", (0.016, 0.016, 0.018), 0.32, 0.5, Coat_Weight=1.0, Coat_Roughness=0.05)
    t = m.node_tree
    ch, co, mp = t.nodes.new("ShaderNodeTexChecker"), t.nodes.new("ShaderNodeTexCoord"), t.nodes.new("ShaderNodeMapping")
    ch.inputs["Scale"].default_value = 26
    ch.inputs[1].default_value, ch.inputs[2].default_value = (0.008, 0.008, 0.009, 1), (0.05, 0.05, 0.055, 1)
    mp.inputs["Rotation"].default_value = (0, 0, 0.785)
    t.links.new(co.outputs["Object"], mp.inputs[0]); t.links.new(mp.outputs[0], ch.inputs[0])
    t.links.new(ch.outputs[0], t.nodes["Principled BSDF"].inputs["Base Color"])
    ti = bump(mat("ti", (0.5, 0.5, 0.52), 0.28, 1), 30, 0.1, 3, (1, 40, 1))
    edge = mat("edge", RED, 0.25, 0.3, Coat_Weight=1.0)
    def foil(z, y, pitch, chord):
        def f(u, v):
            a = v * 2 * math.pi
            xc = (1 + math.cos(a)) / 2
            yt = 0.55 * (0.2969 * math.sqrt(xc) - 0.126 * xc - 0.3516 * xc ** 2 + 0.2843 * xc ** 3 - 0.1036 * xc ** 4)
            h = -0.35 * xc * (1 - xc) + (yt if math.sin(a) >= 0 else -yt)
            s, c = math.sin(pitch), math.cos(pitch)
            q, h = (xc - 0.5) * chord, h * chord
            x = (u - 0.5) * 7
            return (x, y + q * c - h * s, z + q * s + h * c + 0.02 * x * x)
        grid("foil", f, 160, 120, m)
        tube([(x := (i / 60 - 0.5) * 7, y + chord * 0.5 * math.cos(pitch), z + chord * 0.5 * math.sin(pitch) + 0.02 * x * x) for i in range(61)], 0.014, edge)
    for k, (pitch, ch_) in enumerate([(0.12, 1.5), (0.34, 1.0), (0.58, 0.72)]):
        foil(0.0 + k * 0.42, 0.2 + k * 0.55, pitch, ch_)
    for x in (-1.05, 1.35):
        o = mesh("rib", [(x + d, yy, zz) for d in (-0.03, 0.03) for yy, zz in [(-0.5, -0.32), (0.9, -0.1), (1.9, 0.7), (1.75, 1.15), (1.1, 0.8), (-0.3, 0.1)]],
                 [(5, 4, 3, 2, 1, 0), (6, 7, 8, 9, 10, 11)] + [(i, (i + 1) % 6, (i + 1) % 6 + 6, i + 6) for i in range(6)], ti, False)
        b = o.modifiers.new("b", "BEVEL"); b.width, b.segments = 0.012, 3
        for yy, zz in [(-0.1, -0.08), (0.75, 0.34), (1.45, 0.82)]:
            cyl(0.05, 0.09, (x, yy, zz), ti, (0, math.pi / 2, 0), 0.01, 6)
    light((-1, 3.4, 3), (0, 0.6, 0.3), (6, 0.5), 260)
    light((0, -2, 3.4), (0, 0.4, 0.3), (6, 0.25), 90)
    light((-4, 1, 0.6), (0, 0.6, 0.4), (0.8, 2), 110, HOT)
    camera((-2.7, -3.3, 1.75), (0.05, 0.6, 0.38), 60, 2.8, (-0.8, 0, 0.2))


def luggage():
    leather = bump(mat("leather", (0.022, 0.020, 0.021), 0.46, 0, Coat_Weight=0.15, Coat_Roughness=0.4), 26, 0.5, 12, (1, 1, 1), 0.012)
    strap = bump(mat("strap", (0.20, 0.004, 0.012), 0.42, 0, Coat_Weight=0.2, Coat_Roughness=0.35), 30, 0.4, 12, (1, 1, 1), 0.008)
    ti = bump(mat("ti", (0.52, 0.52, 0.54), 0.24, 1), 30, 0.1, 3, (1, 40, 1))
    thread = mat("thread", (0.5, 0.01, 0.03), 0.6)
    floor = mat("floor", (0.008, 0.008, 0.009), 0.28)
    grid("floor", lambda u, v: ((u - 0.5) * 30, (v - 0.5) * 30, 0), 1, 1, floor)
    def case(w, d, h, z, y=0.0, x=0.0, rz=0.0):
        root = bpy.data.objects.new("case", None)
        S.collection.objects.link(root)
        parts = [box((w, d, h * 0.62), (0, 0, z + h * 0.31), leather, 0.085, seg=8), box((w, d, h * 0.36), (0, 0, z + h * 0.82), leather, 0.085, seg=8)]
        parts.append(box((w * 0.985, d * 0.985, h * 0.05), (0, 0, z + h * 0.63), ti, 0.01))
        for sx in (-0.29, 0.29):
            parts.append(box((0.2, d + 0.035, h + 0.03), (sx * w, 0, z + h / 2), strap, 0.075, seg=8))
            parts.append(box((0.26, 0.03, 0.17), (sx * w, -d / 2 - 0.03, z + h * 0.64), ti, 0.012))
            parts.append(box((0.16, 0.035, 0.08), (sx * w, -d / 2 - 0.036, z + h * 0.64), strap, 0.01))
            for e in (-0.08, 0.08):
                zz = z + 0.12
                while zz < z + h - 0.12:
                    if abs(zz - (z + h * 0.64)) > 0.12:
                        parts.append(tube([(sx * w + e, -d / 2 - 0.021, zz), (sx * w + e, -d / 2 - 0.023, zz + 0.026)], 0.0042, thread))
                    zz += 0.042
        hz = z + h * 0.42
        pts = []
        for i in range(41):
            a = math.pi * i / 40
            pts.append((-0.27 * math.copysign(abs(math.cos(a)) ** 0.5, math.cos(a)), -d / 2 - 0.02 - 0.15 * math.sin(a) ** 0.6, hz - 0.03 * math.sin(a)))
        parts.append(tube(pts, 0.032, strap))
        for sx in (-0.27, 0.27):
            parts.append(cyl(0.055, 0.05, (sx, -d / 2 - 0.015, hz), ti, (math.pi / 2, 0, 0), 0.01))
        for q in parts:
            q.parent = root
        root.location = (x, y, 0)
        root.rotation_euler = (0, 0, rz)
    case(2.5, 1.0, 0.95, 0.0)
    case(1.75, 0.8, 0.62, 0.955, 0.03, -0.2, 0.16)
    light((-1.6, 2.8, 4), (0, 0, 0.8), (4.5, 0.9), 260)
    light((3.4, -1.8, 2.4), (0, 0, 0.7), (0.6, 3), 100)
    light((-3.6, -1.4, 1.4), (-0.4, 0, 0.7), (0.5, 2.4), 60)
    light((2.6, 3, 1.2), (0, 0, 0.8), (1.4, 1.4), 150, HOT)
    camera((-2.5, -5.4, 2.3), (-0.02, 0, 0.74), 62, 5, (-0.4, -0.5, 0.8))


globals()[scene_name]()
w = bpy.data.worlds.new("w")
S.world = w
w.use_nodes = True
w.node_tree.nodes["Background"].inputs[0].default_value = (0.012, 0.012, 0.014, 1)
S.render.engine = "CYCLES"
S.cycles.samples, S.cycles.use_denoising = SAMPLES, True
S.cycles.max_bounces = 6
S.render.resolution_x, S.render.resolution_y = W, int(W * 0.75)
S.view_settings.view_transform = "AgX"
S.view_settings.look = "AgX - Medium High Contrast"
S.render.filepath = out
bpy.ops.render.render(write_still=True)
