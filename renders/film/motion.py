"""How the car moves along a lane: position, steering, wheel spin and the lean of the body. Shared by the day and night drives."""
import math
import numpy as np
from mathutils import Matrix, Vector

HGT, SX, SY, FPS = 1.8, -0.0295, 0.0165, 24
AXLE, REAR, WHEEL = 2.755, 1.481, 0.335     # wheelbase, rear axle behind the car's origin, tyre radius, in metres


class Drive:
    def __init__(s, points, times, speeds, start):
        """points: middle of the lane in units of camera height. speeds in metres a second at the given times. start: metres along."""
        P = np.array(points) * HGT; Q = np.vstack([2 * P[0] - P[1], P, 2 * P[-1] - P[-2]]); r = []
        for a, b, c, d in zip(Q, Q[1:], Q[2:], Q[3:]):
            t = np.arange(60)[:, None] / 60
            r.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t ** 2 + (3 * b - a - 3 * c + d) * t ** 3))
        r = np.vstack(r); k = np.hanning(61); k /= k.sum(); e = np.vstack([np.repeat(r[:1], 30, 0), r, np.repeat(r[-1:], 30, 0)])
        s.path = np.stack([np.convolve(e[:, i], k, "valid") for i in (0, 1)], 1)
        s.along = np.r_[0, np.cumsum(np.linalg.norm(np.diff(s.path, axis=0), axis=1))]
        s.speed = lambda t: np.interp(t, times, speeds)
        s.T = np.arange(0, times[-1] + .5, 1 / 240); s.dist = start + np.r_[0, np.cumsum(s.speed(s.T[:-1]) / 240)]

    def at(s, d): return np.array([np.interp(d, s.along, s.path[:, i]) for i in (0, 1)])
    def way(s, d): v = s.at(d + .3) - s.at(d - .3); return v / np.linalg.norm(v)
    def where(s, t): return np.interp(t, s.T, s.dist)
    def slowing(s, t): return -(s.speed(t + .15) - s.speed(t - .15)) / .3

    def animate(s, scene, objs, root, frames):
        import bpy
        angle = lambda a, b: math.atan2(a[0] * b[1] - a[1] * b[0], a @ b)
        up = Vector((-SX, -SY, 1)).normalized()
        body = bpy.data.objects.new("body", None); scene.collection.objects.link(body); body.parent = root
        rolls = [o for o in objs if o.name.startswith(("wheel", "brake"))]
        for o in objs:
            o.parent = root if o in rolls else body
            if o in rolls: o.rotation_mode = "ZXY"
        root.rotation_mode = "QUATERNION"; last = None
        for f in range(frames + 2):
            t = f / FPS; d = s.where(t)
            fr, re = s.at(d + AXLE / 2), s.at(d - AXLE / 2); h = fr - re; h /= np.linalg.norm(h); c = re + h * REAR
            fwd = Vector((*h, 0)); fwd = (fwd - up * fwd.dot(up)).normalized(); back = -fwd; right = back.cross(up)
            q = Matrix((right, back, up)).transposed().to_quaternion()
            if last and q.dot(last) < 0: q.negate()
            last = q.copy()
            root.location = (c[0], c[1], -HGT + SX * c[0] + SY * c[1]); root.rotation_quaternion = q
            root.keyframe_insert("location", frame=f); root.keyframe_insert("rotation_quaternion", frame=f)
            steer = angle(h, s.way(d + AXLE / 2)); v = s.speed(t)
            side = v * v * np.mean([angle(s.way(d + e - .5), s.way(d + e + .5)) for e in (-1, -.5, 0, .5, 1)]) / 9.81
            body.rotation_euler = (math.radians(1.1) * s.slowing(t) / 9.81, math.radians(1.5) * side, 0)   # dips under braking, leans out of the bend
            body.keyframe_insert("rotation_euler", frame=f)
            for o in rolls:
                o.rotation_euler = (d / WHEEL if o.name.startswith("wheel") else 0, 0, steer if o.name.endswith(("FL", "FR")) else 0)
                o.keyframe_insert("rotation_euler", frame=f)
        for a in bpy.data.actions:
            for k in (k for l in a.layers for st in l.strips for b in st.channelbags for fc in b.fcurves for k in fc.keyframe_points): k.interpolation = "LINEAR"
        return body


DAY = dict(points=[(-9, 18.3), (-7, 18.0), (-5, 17.6), (-3, 17.1), (-1.4, 16.45), (0, 15.55), (1.15, 14.35), (1.95, 12.95), (2.34, 11.4), (2.36, 9.9), (2.06, 8.1), (1.52, 6.5), (.92, 5.1), (.2, 3.65), (-.7, 2.2), (-1.7, .8), (-2.8, -.6), (-4, -2), (-5.4, -3.5)],
           times=[0, 1.0, 1.9, 2.8, 3.6, 4.5, 5.5], speeds=[11.5, 10.2, 7.6, 6.6, 7.2, 9.0, 11.5], start=2.6)
NIGHT = dict(points=[(-4.6, -3.2), (-3.5, -1.2), (-2.6, .6), (-1.85, 2.4), (-1.2, 4.2), (-.6, 6.0), (0, 7.8), (.38, 9.6), (.42, 11.2), (.02, 12.7), (-.95, 13.85), (-2.4, 14.6), (-4.2, 15.1), (-6.4, 15.5), (-9, 15.8)],
             times=[0, .8, 1.9, 2.8, 3.8, 5], speeds=[9.0, 8.4, 6.2, 5.8, 7.0, 9.5], start=9.0)
