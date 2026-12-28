"""Renders and finishes the night drive.  blender.exe -b --factory-startup --python film_night.py -- <out dir> [device] [samples] [first last]
Every finished step is kept on disk, so running it again after a stop carries on where it left off.
The photograph is laid over a simple road and rock walls, so that the car's own lamps light it.
<out dir>/render holds the lit road and the car's outline; <out dir>/frames holds the finished film frames."""
import glob, math, os, sys
import bpy
import numpy as np
from mathutils import Matrix, Vector, noise
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from motion import Drive, NIGHT, FPS
args = sys.argv[sys.argv.index("--") + 1:]
out = os.path.abspath(args[0]); device = args[1] if len(args) > 1 else "HIP"; samples = int(args[2]) if len(args) > 2 else 256
FIRST, LAST = (int(args[3]), int(args[4])) if len(args) > 4 else (12, 97)
W, H, F, PITCH, HGT, SX, SY = 5472, 3648, 8026.0, math.radians(4.467), 1.8, -0.0295, 0.0165
CROP, WIDTH, HEIGHT, OUT_W, OUT_H = (760, 700, 4460), 2400, 1350, 1920, 1080
raw, done = os.path.join(out, "render"), os.path.join(out, "frames")
for d in (raw, done): os.makedirs(d, exist_ok=True)
frames = list(range(FIRST, LAST + 1)); need = lambda k: [f for f in frames if not os.path.exists(f"{raw}/{k}_{f:04d}.exr")]


def scene():
    """The whole set, with everything keyed for the full drive. Returns the scene and the drive."""
    bpy.ops.wm.open_mainfile(filepath=os.path.join(HERE, "car.blend"))
    S = bpy.context.scene; objs = [o for o in S.objects if o.type == "MESH"]
    def ground(px, py):
        """Where a point of the photo (as read off a 1824-wide copy) meets the road, in metres."""
        x, y = (px * 3 - W / 2) / F, -(py * 3 - H / 2) / F
        d = Vector((x, math.cos(PITCH) + y * math.sin(PITCH), -math.sin(PITCH) + y * math.cos(PITCH)))
        return d * (-HGT / (d.z - SX * d.x - SY * d.y))

    # ---- camera, matched to the photo -------------------------------------------------------------------------------
    x0, y0, x1 = CROP; cw = x1 - x0; ch = cw * 9 / 16
    cd = bpy.data.cameras.new("c"); cam = bpy.data.objects.new("c", cd); S.collection.objects.link(cam); S.camera = cam
    cam.rotation_euler = (math.pi / 2 - PITCH, 0, 0)
    cd.sensor_width, cd.lens, cd.clip_end = 36, 36 * F / cw, 500
    cd.shift_x, cd.shift_y = ((x0 + x1) / 2 - W / 2) / cw, -((y0 + ch / 2) - H / 2) / cw

    # ---- the photo as a surface colour, projected from that camera --------------------------------------------------
    def photo(name, gain, wet):
        m = bpy.data.materials.new(name); m.use_nodes = True
        N, L = m.node_tree.nodes, m.node_tree.links; b = N["Principled BSDF"]
        def math_(op, a, c=None):
            n = N.new("ShaderNodeMath"); n.operation = op
            for i, v in enumerate((a, c)):
                if v is None: continue
                if isinstance(v, (int, float)): n.inputs[i].default_value = v
                else: L.new(v, n.inputs[i])
            return n.outputs[0]
        co = N.new("ShaderNodeTexCoord"); co.object = cam
        sp = N.new("ShaderNodeSeparateXYZ"); L.new(co.outputs["Object"], sp.inputs[0])
        depth = math_("MAXIMUM", math_("MULTIPLY", sp.outputs[2], -1), 0.4)
        cb = N.new("ShaderNodeCombineXYZ")
        L.new(math_("ADD", math_("MULTIPLY", math_("DIVIDE", sp.outputs[0], depth), F / W), 0.5), cb.inputs[0])
        L.new(math_("ADD", math_("MULTIPLY", math_("DIVIDE", sp.outputs[1], depth), F / H), 0.5), cb.inputs[1])
        t = N.new("ShaderNodeTexImage"); t.image = bpy.data.images.load(os.path.join(HERE, "night_flat.jpg"), check_existing=True); t.extension = "EXTEND"
        L.new(cb.outputs[0], t.inputs[0])
        k = N.new("ShaderNodeMix"); k.data_type, k.blend_type = "RGBA", "MULTIPLY"; k.inputs[0].default_value = 1
        L.new(t.outputs[0], k.inputs[6]); k.inputs[7].default_value = (gain, gain, gain, 1)
        L.new(k.outputs[2], b.inputs["Base Color"])
        b.inputs["Roughness"].default_value = 0.8
        if wet:  # damp in patches, with the grain of the tarmac breaking up every reflection
            geo = N.new("ShaderNodeNewGeometry")
            def cloud(scale, detail, lo, hi, a, z):
                n, r = N.new("ShaderNodeTexNoise"), N.new("ShaderNodeMapRange")
                n.inputs["Scale"].default_value, n.inputs["Detail"].default_value = scale, detail
                L.new(geo.outputs["Position"], n.inputs["Vector"]); L.new(n.outputs[0], r.inputs[0])
                r.interpolation_type = "SMOOTHSTEP"
                for i, v in enumerate((lo, hi, a, z)): r.inputs[i + 1].default_value = v
                return r.outputs[0]
            damp = cloud(0.45, 4, 0.38, 0.62, 0, 1)
            r1 = N.new("ShaderNodeMapRange"); L.new(damp, r1.inputs[0]); r1.inputs[3].default_value, r1.inputs[4].default_value = 0.36, 0.17
            L.new(r1.outputs[0], b.inputs["Coat Roughness"])
            r2 = N.new("ShaderNodeMapRange"); L.new(damp, r2.inputs[0]); r2.inputs[3].default_value, r2.inputs[4].default_value = 0.45, 1.0
            L.new(r2.outputs[0], b.inputs["Coat Weight"]); b.inputs["Coat IOR"].default_value = 1.33
            gr = N.new("ShaderNodeTexNoise"); gr.inputs["Scale"].default_value, gr.inputs["Detail"].default_value = 130, 3
            L.new(geo.outputs["Position"], gr.inputs["Vector"])
            bp = N.new("ShaderNodeBump"); bp.inputs["Strength"].default_value, bp.inputs["Distance"].default_value = 0.35, 0.004
            L.new(gr.outputs[0], bp.inputs["Height"]); L.new(bp.outputs[0], b.inputs["Normal"]); L.new(bp.outputs[0], b.inputs["Coat Normal"])
        return m

    road_m, wall_m = photo("road", 0.62, True), photo("rock", 0.8, False)

    def sheet(name, verts, faces, m, smooth=False):
        d = bpy.data.meshes.new(name); d.from_pydata(verts, [], faces); d.materials.append(m)
        o = bpy.data.objects.new(name, d); S.collection.objects.link(o)
        return o

    sheet("road", [(x, y, -HGT + SX * x + SY * y) for x, y in ((-60, -12), (60, -12), (60, 70), (-60, 70))], [(0, 1, 2, 3)], road_m)

    def wall(name, pts, heights, lean, rough):
        """A rough rock face standing on a line traced from the photo."""
        base = [ground(*p) for p in pts]
        line, tops = [], []
        for i in range(len(base) - 1):
            n = max(2, int((base[i + 1] - base[i]).length / 0.35))
            for k in range(n):
                f = k / n; line.append(base[i].lerp(base[i + 1], f)); tops.append(heights[i] * (1 - f) + heights[i + 1] * f)
        line.append(base[-1]); tops.append(heights[-1])
        rows, v = 26, []
        for i, (p, t) in enumerate(zip(line, tops)):
            a, c = line[max(0, i - 1)], line[min(len(line) - 1, i + 1)]
            nrm = Vector(((c - a).y, -(c - a).x, 0)).normalized()
            for j in range(rows + 1):
                z = t * j / rows
                q = p + Vector((0, 0, z)) - nrm * lean * z
                q += nrm * rough * (noise.noise(q * 0.9) + 0.5 * noise.noise(q * Vector((2, 2, 6)).x)) * min(1, z)
                v.append(q)
        f = [(i * (rows + 1) + j, (i + 1) * (rows + 1) + j, (i + 1) * (rows + 1) + j + 1, i * (rows + 1) + j + 1) for i in range(len(line) - 1) for j in range(rows)]
        o = sheet(name, v, f, wall_m); o.data.polygons.foreach_set("use_smooth", [True] * len(f))
        return o

    wall("cliff", [(-420, 900), (-160, 840), (0, 802), (150, 757), (300, 714), (430, 674), (540, 642), (612, 609)], [9] * 8, 0.04, 0.14)
    wall("bank", [(600, 517), (870, 519), (1000, 521), (1100, 523), (1250, 527), (1430, 541), (1600, 572), (1720, 608), (1824, 655), (1990, 760), (2200, 960)],
         [0.75, 0.8, 1.6, 2.6, 3.0, 5, 8, 9, 9, 9, 9], 0.25, 0.05)

    # ---- the car ----------------------------------------------------------------------------------------------------
    up = Vector((-SX, -SY, 1)).normalized()
    root = bpy.data.objects.new("car", None); S.collection.objects.link(root)
    drive = Drive(**NIGHT); drive.animate(S, objs, root, LAST + 2)
    S.render.use_motion_blur = True; S.render.motion_blur_shutter = .5

    def glow(name, color, power):
        m = bpy.data.materials.new(name); m.use_nodes = True
        N, L = m.node_tree.nodes, m.node_tree.links; N.remove(N["Principled BSDF"])
        e = N.new("ShaderNodeEmission"); e.inputs[0].default_value, e.inputs[1].default_value = (*color, 1), power
        L.new(e.outputs[0], N["Material Output"].inputs[0])
        return m
    RED = (1.0, 0.018, 0.012)
    lamps = next(o for o in objs if "Emissive" in o.name)
    lamps.data.materials.append(glow("tail", RED, 60)); lamps.data.materials.append(glow("head", (0.9, 0.95, 1), 30)); lamps.data.materials.append(glow("dash", (0.5, 0.7, 1), 0.15))
    for p in lamps.data.polygons:
        y_ = p.center.y
        p.material_index = 1 if y_ > 0.8 else 2 if y_ < -1.5 else 3

    def lamp(kind, name, at, look, power, color, **kw):
        d = bpy.data.lights.new(name, kind); d.energy, d.color = power, color
        for k, v in kw.items(): setattr(d, k, v)
        o = bpy.data.objects.new(name, d); o.parent = root; o.location = at
        o.rotation_euler = Vector(look).to_track_quat("-Z", "Y").to_euler(); S.collection.objects.link(o)
        o.visible_camera = False
        return o
    for side in (1, -1):
        lamp("AREA", "tail", (0.69 * side, 2.09, 0.67), (0.1 * side, 1, -0.3), 4.5, RED, spread=2.3, shape="ELLIPSE", size=0.26, size_y=0.08)
        h = lamp("SPOT", "head", (0.735 * side, -1.86, 0.535), (0.06 * side, -1, -0.03), 5200, (0.93, 0.96, 1), spot_size=math.radians(44), spot_blend=0.9, shadow_soft_size=0.03)
        h.scale = (1.9, 0.55, 1)

    # a slim light strip that follows the bodywork from lamp to lamp
    dg = bpy.context.evaluated_depsgraph_get()
    from mathutils.bvhtree import BVHTree
    trees = [BVHTree.FromObject(o, dg) for o in objs if not o.name.startswith(("wheel", "brake"))]
    pts = []
    for i in range(121):
        px = -0.56 + 1.12 * i / 120; z = 0.735
        hits = [t.ray_cast(Vector((px, 3.5, z)), Vector((0, -1, 0)))[0] for t in trees]
        pts.append((px, max(h.y for h in hits if h), z))
    ys = np.convolve(np.pad([p[1] for p in pts], 12, "edge"), np.ones(25) / 25, "valid")
    v, f = [], []
    for (px, py, z), y_ in zip(pts, ys):
        y_ = max(y_, py) + 0.006
        v += [(px, y_, z - 0.006), (px, y_, z + 0.006), (px, y_ - 0.03, z + 0.006), (px, y_ - 0.03, z - 0.006)]
    for i in range(120):
        for k in range(4): f.append((i * 4 + k, i * 4 + (k + 1) % 4, i * 4 + 4 + (k + 1) % 4, i * 4 + 4 + k))
    b_ = sheet("bar", v, f, glow("bar", RED, 26)); b_.parent = root
    lamp("AREA", "barlight", (0, float(ys.max()) + 0.03, 0.735), (0, 1, -0.1), 7, RED, shape="RECTANGLE", size=1.1, size_y=0.02)

    # ---- moonlight over the sea, and a real night sky ---------------------------------------------------------------
    moon = bpy.data.lights.new("moon", "SUN"); moon.energy, moon.color, moon.angle = 0.6, (0.62, 0.78, 1), 0.009
    mo = bpy.data.objects.new("moon", moon); S.collection.objects.link(mo)
    az, el = math.radians(82), math.radians(50)
    mo.rotation_euler = (-Vector((math.sin(az) * math.cos(el), math.cos(az) * math.cos(el), math.sin(el)))).to_track_quat("-Z", "Y").to_euler()
    w = bpy.data.worlds.new("w"); S.world = w; w.use_nodes = True
    N, L = w.node_tree.nodes, w.node_tree.links
    env, mp, co, tint = N.new("ShaderNodeTexEnvironment"), N.new("ShaderNodeMapping"), N.new("ShaderNodeTexCoord"), N.new("ShaderNodeMix")
    env.image = bpy.data.images.load(os.path.join(HERE, "night.hdr")); mp.inputs["Rotation"].default_value[2] = math.radians(60)
    tint.data_type, tint.blend_type = "RGBA", "MULTIPLY"; tint.inputs[0].default_value = 1; tint.inputs[7].default_value = (0.55, 0.8, 1.35, 1)
    L.new(co.outputs["Generated"], mp.inputs[0]); L.new(mp.outputs[0], env.inputs[0]); L.new(env.outputs[0], tint.inputs[6]); L.new(tint.outputs[2], N["Background"].inputs[0])
    px = np.empty(len(env.image.pixels), "f4"); env.image.pixels.foreach_get(px); px = px.reshape(-1, 4)[len(px) // 8:, :3]
    N["Background"].inputs[1].default_value = 0.045 / float(px.mean())   # the brightness of a moonlit sky, whatever the panorama's own scale

    R, C = S.render, S.cycles
    R.engine = "CYCLES"; R.resolution_x, R.resolution_y, R.resolution_percentage, R.fps = WIDTH, HEIGHT, 100, FPS
    C.samples, C.use_adaptive_sampling, C.adaptive_threshold = samples, True, .01
    C.use_denoising, C.transparent_max_bounces, C.max_bounces, C.sample_clamp_indirect = True, 32, 8, 4
    if device != "CPU":
        p = bpy.context.preferences.addons["cycles"].preferences; p.compute_device_type = device; p.get_devices()
        for q in p.devices: q.use = q.type == device
        if not any(q.use for q in p.devices): sys.exit("NO GRAPHICS CARD FOUND")
        C.device = "GPU"
    R.use_persistent_data = True; R.film_transparent = True
    R.image_settings.file_format, R.image_settings.color_depth, R.image_settings.color_mode = "OPEN_EXR", "16", "RGBA"
    tail = lamps.data.materials[1].node_tree.nodes["Emission"].inputs[1]
    for f in range(LAST + 2):     # the brake lights come up as it slows for the bend
        tail.default_value = 60 + 60 * min(1, max(0, drive.slowing(f / FPS)) / 1.5); tail.keyframe_insert("default_value", frame=f)
    return S


def render(S, name):
    part = f"{raw}/part.exr"; S.render.filepath = part; bpy.ops.render.render(write_still=True); os.replace(part, f"{raw}/{name}.exr"); print("DONE", name, flush=True)


if need("n"):
    S = scene()
    for f in need("n"): S.frame_set(f); render(S, f"n_{f:04d}")
if need("m"):       # only the car's outline, so that the sea and sky stay behind it
    S = scene(); S.cycles.samples, S.cycles.use_denoising, S.cycles.max_bounces = 32, False, 0
    for o in S.objects:
        if o.type == "MESH" and o.name.split(".")[0] in ("road", "cliff", "bank"): o.is_holdout = True
        if o.type == "LIGHT": o.hide_render = True
    for f in need("m"): S.frame_set(f); render(S, f"m_{f:04d}")

# ---- sky, sea and lens, then a slow push after the car -----------------------------------------------------------
bpy.ops.wm.read_factory_settings(use_empty=True)
def exr(path):      # as rows from the top, r g b a, light added up as rendered
    i = bpy.data.images.load(path); i.alpha_mode = "PREMUL"; w, h = i.size; a = np.empty(w * h * 4, "f4"); i.pixels.foreach_get(a); bpy.data.images.remove(i)
    return a.reshape(h, w, 4)[::-1]
enc = lambda v: np.where(v <= .0031308, v * 12.92, 1.055 * np.maximum(v, 1e-9) ** (1 / 2.4) - .055).astype("f4")
def cubic(a, at, axis):     # sharp resampling along one side of the picture
    n = a.shape[axis]; i = np.floor(at).astype(int); t = (at - i).astype("f4"); r = 0
    for o, c in ((-1, -.5 * t + t * t - .5 * t ** 3), (0, 1 - 2.5 * t * t + 1.5 * t ** 3), (1, .5 * t + 2 * t * t - 1.5 * t ** 3), (2, -.5 * t * t + .5 * t ** 3)):
        r = r + np.take(a, np.clip(i + o, 0, n - 1), axis) * (c[:, None, None] if axis == 0 else c[None, :, None])
    return r
def blur(a, s):     # a soft glow, with the picture mirrored past its edges
    n = min(int(3 * s) + 1, a.shape[0] - 1); p = np.pad(a, ((n, n), (n, n), (0, 0)), "reflect")
    fy, fx = np.fft.fftfreq(p.shape[0])[:, None, None], np.fft.rfftfreq(p.shape[1])[None, :, None]
    g = np.exp(-2 * (math.pi * s) ** 2 * (fy * fy + fx * fx))
    return np.fft.irfft2(np.fft.rfft2(p, axes=(0, 1)) * g, s=p.shape[:2], axes=(0, 1))[n:-n, n:-n].astype("f4")
P = np.load(os.path.join(HERE, "night_sky.npz")); back = P["back"].astype("f4"); sky0 = P["sky"].astype("f4")[..., None] / 255; far = P["far"].astype("f4")[..., None] / 255
rock = P["rock"].astype("f4") / 65535 * np.array([.152, .229, .284], "f4")       # signs, posts and the rock's edge, in moonlight
dim = 1 - far * (1 - .28 * .62 - .72 * np.array([.11, .135, .17], "f4"))          # the headlights only reach the foot of the far bank
for f in frames:
    to = f"{done}/{f - FIRST:03d}.webp"
    if os.path.exists(to): continue
    r = exr(f"{raw}/n_{f:04d}.exr"); sky = sky0 * (1 - np.clip(exr(f"{raw}/m_{f:04d}.exr")[..., 3:], 0, 1))
    v = (r[..., :3] + rock * (1 - np.clip(r[..., 3:], 0, 1))) * dim * (1 - sky) + back * sky
    h, w = HEIGHT // 6, WIDTH // 6      # light spreading in the lens and the damp air
    q = v.reshape(h, 6, w, 6, 3).mean((1, 3)); hot = np.minimum(np.maximum(q - .9, 0), 40)
    b = sum(a * blur(hot, max(s * WIDTH / 2560 / 6, .5)) for a, s in ((.10, 6), (.07, 18), (.05, 60), (.035, 170)))
    v = v + cubic(cubic(b, (np.arange(HEIGHT) + .5) / 6 - .5, 0), (np.arange(WIDTH) + .5) / 6 - .5, 1)
    v = v * 1.3; t = .5; v = enc(np.where(v < t, v, t + (1 - t) * (1 - np.exp(-(v - t) / (1 - t)))))
    e = min(1, max(0, (f - 12) / 80)); e = e * e * (3 - 2 * e); z = 1 + .22 * e; sw, sh = WIDTH / z, HEIGHT / z
    a, b = np.clip(WIDTH * (.5 - .03 * e) - sw / 2, 0, WIDTH - sw), np.clip(HEIGHT * (.5 - .09 * e) - sh / 2, 0, HEIGHT - sh)
    v = cubic(cubic(v, (np.arange(OUT_H) + .5) * sh / OUT_H + b - .5, 0), (np.arange(OUT_W) + .5) * sw / OUT_W + a - .5, 1)
    v = np.clip(v + np.random.default_rng(1000 + f).standard_normal((OUT_H, OUT_W, 1)).astype("f4") * .0045, 0, 1)
    im = bpy.data.images.new("f", OUT_W, OUT_H, alpha=False); im.pixels.foreach_set(np.concatenate([v, np.ones_like(v[..., :1])], 2)[::-1].astype("f4").ravel())
    part = f"{done}/part.webp"; im.file_format = "WEBP"; im.filepath_raw = part; im.save(quality=86); bpy.data.images.remove(im); os.replace(part, to); print("FRAME", f, flush=True)
print("FILM FINISHED", len(glob.glob(done + "/*.webp")), flush=True)
