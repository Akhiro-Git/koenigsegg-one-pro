"""Renders and finishes the sunny drive.  blender.exe -b --factory-startup --python film_day.py -- <out dir> [device] [samples] [first last]
Every finished step is kept on disk, so running it again after a stop carries on where it left off.
<out dir>/render holds the car on a see-through background; <out dir>/frames holds the finished film frames."""
import glob, math, os, sys
import bpy
import numpy as np
from mathutils import Matrix, Vector
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from motion import Drive, DAY, FPS, HGT, SX, SY
args = sys.argv[sys.argv.index("--") + 1:]
out = os.path.abspath(args[0]); device = (args + ["HIP"])[1] if len(args) > 1 else "HIP"; samples = int(args[2]) if len(args) > 2 else 160
FIRST, LAST = (int(args[3]), int(args[4])) if len(args) > 4 else (16, 113)
W, H, F, PITCH, CROP, SUN = 5472, 3648, 8026.0, 4.467, (1300, 760, 5472), 17 - 180      # the photo and how its camera stood
WIDTH, HEIGHT, OUT_W, OUT_H = 2480, 1395, 1920, 1080
raw, done = os.path.join(out, "render"), os.path.join(out, "frames")
for d in (raw, done): os.makedirs(d, exist_ok=True)
frames = list(range(FIRST, LAST + 1)); todo = [f for f in frames if not os.path.exists(f"{raw}/car_{f:04d}.exr")]


def scene():
    bpy.ops.wm.open_mainfile(filepath=os.path.join(HERE, "car.blend")); S = bpy.context.scene
    objs = [o for o in S.objects if o.type == "MESH"]
    root = bpy.data.objects.new("car", None); S.collection.objects.link(root)
    Drive(**DAY).animate(S, objs, root, LAST + 2)
    # a road that only shows the car's shadow, and the cliff that throws its own shadow across the bend
    bpy.ops.mesh.primitive_plane_add(size=1); g = bpy.context.object
    g.data.transform(Matrix.Translation((0, 0, -HGT)) @ Matrix(((1, 0, 0), (0, 1, 0), (SX, SY, 1))).to_4x4() @ Matrix.Diagonal((90, 90, 1, 1)))
    def plain(name, color, rough):
        m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes["Principled BSDF"]
        b.inputs["Base Color"].default_value, b.inputs["Roughness"].default_value = (*color, 1), rough; return m
    g.data.materials.append(plain("road", (.105, .098, .092), .85)); g.is_shadow_catcher = True
    def ground(X, Y):
        X, Y = X * 2.736 - W / 2, H / 2 - (600 + Y * 2.736); p = math.radians(PITCH)
        d = np.array([X / F, math.cos(p) + Y / F * math.sin(p), -math.sin(p) + Y / F * math.cos(p)]); return d * (-HGT / (d[2] - SX * d[0] - SY * d[1]))
    A, B = ground(800, 420), ground(1120, 365); e = (B - A)[:2]; e /= np.linalg.norm(e)
    n = np.array([-e[1], e[0]]); n = n if n[0] < 0 else -n; q0 = A[:2] - e; q1 = q0 + n * 40
    me = bpy.data.meshes.new("cliff"); me.from_pydata([(*q0, -4), (*q1, -4), (*q1, 22), (*q0, 22)], [], [(0, 1, 2, 3)]); me.materials.append(plain("rock", (.10, .055, .04), .5))
    cl = bpy.data.objects.new("cliff", me); S.collection.objects.link(cl); cl.visible_camera = False
    # daylight from the same spot on the same road
    w = bpy.data.worlds.new("w"); S.world = w; w.use_nodes = True; N, L = w.node_tree.nodes, w.node_tree.links
    env, mp, co = N.new("ShaderNodeTexEnvironment"), N.new("ShaderNodeMapping"), N.new("ShaderNodeTexCoord"); env.image = bpy.data.images.load(os.path.join(HERE, "day.hdr"))
    L.new(co.outputs["Generated"], mp.inputs[0]); L.new(mp.outputs[0], env.inputs[0]); L.new(env.outputs[0], N["Background"].inputs[0])
    az = math.radians(SUN); mp.inputs["Rotation"].default_value[2] = (.5 - .6334) * 2 * math.pi - math.atan2(math.cos(az), math.sin(az))
    w.cycles.sampling_method = "MANUAL"; w.cycles.sample_map_resolution = 4096
    x0, y0, x1 = CROP; cw = x1 - x0; ch = cw * 9 / 16
    cd = bpy.data.cameras.new("c"); cam = bpy.data.objects.new("c", cd); S.collection.objects.link(cam); S.camera = cam
    cam.rotation_euler = (math.radians(90 - PITCH), 0, 0); cd.sensor_width, cd.lens, cd.clip_end = 36, 36 * F / cw, 500
    cd.shift_x, cd.shift_y = ((x0 + x1) / 2 - W / 2) / cw, -((y0 + ch / 2) - H / 2) / cw
    R, C = S.render, S.cycles; R.engine = "CYCLES"; R.resolution_x, R.resolution_y, R.resolution_percentage, R.fps = WIDTH, HEIGHT, 100, FPS
    C.samples, C.use_adaptive_sampling, C.adaptive_threshold = samples, True, .015
    C.use_denoising, C.transparent_max_bounces, C.max_bounces, C.sample_clamp_indirect = True, 32, 10, 8
    if device != "CPU":
        p = bpy.context.preferences.addons["cycles"].preferences; p.compute_device_type = device; p.get_devices()
        for d in p.devices: d.use = d.type == device
        if not any(d.use for d in p.devices): sys.exit("NO GRAPHICS CARD FOUND")
        C.device = "GPU"
    R.use_persistent_data = True; R.use_motion_blur = True; R.motion_blur_shutter = .5; R.film_transparent = True
    R.image_settings.file_format, R.image_settings.color_depth, R.image_settings.color_mode = "OPEN_EXR", "16", "RGBA"
    return S, objs


def render(S, name):
    part = f"{raw}/part.exr"; S.render.filepath = part; bpy.ops.render.render(write_still=True); os.replace(part, f"{raw}/{name}.exr"); print("DONE", name, flush=True)


if todo or not os.path.exists(f"{raw}/empty.exr"):
    S, objs = scene()
    if not os.path.exists(f"{raw}/empty.exr"):      # the empty road, so the cliff's shadow, already in the photo, can be taken out again
        S.frame_set(0)
        for o in objs: o.hide_render = True
        render(S, "empty")
        for o in objs: o.hide_render = False
    for f in todo:
        S.frame_set(f); render(S, f"car_{f:04d}")

# ---- the car over the photo, with a camera that eases after it ----------------------------------------------------
bpy.ops.wm.read_factory_settings(use_empty=True)
def exr(path):      # as rows from the top, r g b a, light added up as rendered
    i = bpy.data.images.load(path); i.alpha_mode = "PREMUL"; w, h = i.size; a = np.empty(w * h * 4, "f4"); i.pixels.foreach_get(a); bpy.data.images.remove(i)
    return a.reshape(h, w, 4)[::-1]
P = np.load(os.path.join(HERE, "day_plate.npz")); photo = P["photo"].astype("f4") / 65535; clear = 1 - P["cliff"].astype("f4")[..., None] / 255
lin = lambda v: np.where(v <= .04045, v / 12.92, ((v + .055) / 1.055) ** 2.4).astype("f4")
enc = lambda v: np.where(v <= .0031308, v * 12.92, 1.055 * np.maximum(v, 1e-9) ** (1 / 2.4) - .055).astype("f4")
bg = lin(photo); shade = 1 - np.clip(exr(f"{raw}/empty.exr")[..., 3:], 0, .97); k = (CROP[2] - CROP[0]) / WIDTH
def window(f):      # left, top and width of the picture, in photo pixels
    grid = np.linspace(0, 4.9, 60); hann = np.hanning(19)[1:-1]; hann = hann / hann.sum()
    e = lambda v: float(np.interp(f / FPS, grid, np.convolve(np.pad(np.interp(grid, [0, 1.1, 2.4, 3.4, 4.9], v), 8, "edge"), hann, "valid")))
    return e([1300, 1420, 2110, 2180, 2060]), e([770, 780, 880, 1130, 1240]), e([3350, 3330, 3300, 3260, 3240])
def cubic(a, at, axis):     # sharp resampling along one side of the picture
    n = a.shape[axis]; i = np.floor(at).astype(int); t = (at - i).astype("f4"); r = 0
    for o, c in ((-1, -.5 * t + t * t - .5 * t ** 3), (0, 1 - 2.5 * t * t + 1.5 * t ** 3), (1, .5 * t + 2 * t * t - 1.5 * t ** 3), (2, -.5 * t * t + .5 * t ** 3)):
        r = r + np.take(a, np.clip(i + o, 0, n - 1), axis) * (c[:, None, None] if axis == 0 else c[None, :, None])
    return r
yy, xx = np.mgrid[:OUT_H, :OUT_W].astype("f4"); vig = 1 - .28 * ((xx / OUT_W - .5) ** 2 + ((yy / OUT_H - .5) * .8) ** 2)[..., None]
R = bpy.context.scene.render.image_settings
for f in frames:
    to = f"{done}/{f - FIRST:03d}.webp"
    if os.path.exists(to): continue
    r = exr(f"{raw}/car_{f:04d}.exr"); al = (1 - np.clip((1 - np.clip(r[..., 3:], 0, 1)) / shade, 0, 1)) * clear
    c = r[..., :3] * np.array([1.25, 1.27, 1.3], "f4") * clear
    g = (c @ np.array([.43, .5, .07], "f4"))[..., None]; c = np.maximum(g + (c - g) * 1.05, 0)
    t = .55; c = np.where(c < t, c, t + (1 - t) * (1 - np.exp(-(c - t) / (1 - t))))
    v = np.clip(enc(bg * (1 - al) + c), 0, 1); v = v + (.5 - np.abs(v - .5)) * (v - .46) * .22
    a, b, q = window(f); s = q / OUT_W
    v = cubic(cubic(v, ((np.arange(OUT_H) + .5) * s + b - CROP[1]) / k - .5, 0), ((np.arange(OUT_W) + .5) * s + a - CROP[0]) / k - .5, 1) * vig
    v = np.clip(v + np.random.default_rng(f).standard_normal((OUT_H, OUT_W, 1)).astype("f4") * .0035, 0, 1)
    im = bpy.data.images.new("f", OUT_W, OUT_H, alpha=False); im.pixels.foreach_set(np.concatenate([v, np.ones_like(v[..., :1])], 2)[::-1].astype("f4").ravel())
    part = f"{done}/part.webp"; im.file_format = "WEBP"; im.filepath_raw = part; im.save(quality=84); bpy.data.images.remove(im); os.replace(part, to); print("FRAME", f, flush=True)
print("FILM FINISHED", len(glob.glob(done + "/*.webp")), flush=True)
