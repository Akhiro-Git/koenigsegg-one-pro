import { Effect, EffectAttribute } from 'postprocessing'
import * as THREE from 'three'

/** Where the wiper turns, and the way its arm lies when it rests, in the car's own axes. */
export const WIPER = { x: 0, y: 0.772, z: 1.19 }, ARM = new THREE.Vector3(0, 0.447, -0.894), OUT = new THREE.Vector3(0, 0.894, 0.447)
const TURN = 1.7, HALF = 1.05 // seconds for there and back, and how far it goes to each side
/** The angle of the wiper at a moment, to the driver's side and to the other. */
export const wiperAt = (t: number) => HALF * Math.cos((t / TURN) * 2 * Math.PI)

/** Raindrops on the windscreen: they bend what is behind them, and the wiper takes them away. They sit on the glass itself, so they stay where they are when the head turns. */
export class Windscreen extends Effect {
  constructor() {
    super('Windscreen', /* glsl */ `
      uniform float uDrops, uRun, uClock; uniform vec3 uEye; uniform mat3 uWay; uniform vec2 uWide;
      float hash1(vec2 p) { vec3 q = fract(p.xyx * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      // how long ago the wiper went over this place, in seconds
      float since(vec2 p) {
        float r = length(p), a = atan(p.x, p.y);
        if (r < 0.12 || r > 0.66 || abs(a) > ${HALF.toFixed(2)}) return 3.0;
        float first = acos(clamp(a / ${HALF.toFixed(2)}, -1.0, 1.0)) / 6.28318 * ${TURN.toFixed(2)};
        return min(mod(uClock - first, ${TURN.toFixed(2)}), mod(uClock + first, ${TURN.toFixed(2)}));
      }
      vec2 drops(vec2 p, float size, float dry) {
        vec2 q = p * size, i = floor(q), f = fract(q) - 0.5; float r = hash1(i + 3.0), born = hash1(i + 11.0), big = mix(0.10, 0.36, r * r);
        vec2 c = (vec2(hash1(i + 5.0), hash1(i + 7.0)) - 0.5) * (0.96 - 2.0 * big), d = (f - c) * vec2(1.0, 0.82); float l = length(d);
        return d / big * smoothstep(big, big * 0.72, l) * step(born * 1.6, min(dry, 1.6) * uDrops);
      }
      void mainUv(inout vec2 uv) {
        if (uDrops <= 0.01 || getViewZ(readDepth(uv)) > -1.5) return;
        vec3 ray = uWay * vec3((uv - 0.5) * 2.0 * uWide, -1.0), from = uEye - vec3(${WIPER.x.toFixed(3)}, ${WIPER.y.toFixed(3)}, ${WIPER.z.toFixed(3)});
        const vec3 out_ = vec3(${OUT.toArray().map((v) => v.toFixed(3)).join()}), arm = vec3(${ARM.toArray().map((v) => v.toFixed(3)).join()});
        float k = -dot(from, out_) / dot(ray, out_); if (k <= 0.0) return;
        vec3 at = from + ray * k; vec2 p = vec2(at.x, dot(at, arm));
        if (abs(p.x) > 0.8 || p.y < 0.0 || p.y > 0.85) return;
        float dry = since(p); vec2 run = vec2(p.x, p.y - uRun);
        vec2 o = drops(p, 34.0, dry) * 0.030 + drops(p + 4.0, 70.0, dry) * 0.013 + drops(run * vec2(1.0, 0.45) + 9.0, 30.0, dry) * 0.024 * step(0.001, uRun);
        vec2 to = uv + vec2(o.x, -o.y); if (getViewZ(readDepth(to)) < -1.5) uv = to;
      }
      void mainImage(const in vec4 inputColor, const in vec2 uv, const in float depth, out vec4 outputColor) { outputColor = inputColor; }`,
    { attributes: EffectAttribute.DEPTH, uniforms: new Map<string, THREE.Uniform>([['uDrops', new THREE.Uniform(0)], ['uRun', new THREE.Uniform(0)], ['uClock', new THREE.Uniform(0)], ['uEye', new THREE.Uniform(new THREE.Vector3())], ['uWay', new THREE.Uniform(new THREE.Matrix3())], ['uWide', new THREE.Uniform(new THREE.Vector2(1, 1))]]) })
  }
  private turn = new THREE.Matrix4(); private back = new THREE.Matrix4()
  /** Tells the glass where the eye is, from which side it looks, and how hard it rains. */
  look(cam: THREE.PerspectiveCamera, body: THREE.Object3D, rain: number, clock: number, run: number) {
    const u = this.uniforms, tall = Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2)
    this.back.copy(body.matrixWorld).invert()
    ;(u.get('uEye')!.value as THREE.Vector3).copy(cam.position).applyMatrix4(this.back)
    ;(u.get('uWay')!.value as THREE.Matrix3).setFromMatrix4(this.turn.multiplyMatrices(this.back, cam.matrixWorld))
    ;(u.get('uWide')!.value as THREE.Vector2).set(tall * cam.aspect, tall)
    u.get('uDrops')!.value = rain; u.get('uClock')!.value = clock; u.get('uRun')!.value = run
  }
}
