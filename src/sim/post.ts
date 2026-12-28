import { BlendFunction, Effect, EffectAttribute } from 'postprocessing'
import * as THREE from 'three'

/** From the world to the player's own car, to tell the car apart from what flies past it. */
export const toCar = { value: new THREE.Matrix4() }
const uni = <T>(v: T) => new THREE.Uniform(v)

/** Smears what moves past the camera, more the faster the car goes. The car itself stays sharp. */
export class Smear extends Effect {
  private cam?: THREE.Camera; private was = new THREE.Matrix4(); private now = new THREE.Matrix4(); private fresh = true
  constructor() {
    super('Smear', /* glsl */ `
      uniform mat4 uBack, uWas, uCar; uniform float uShare;
      vec3 placeOf(vec2 at, float d) { vec4 p = uBack * vec4(vec3(at, d) * 2.0 - 1.0, 1.0); return p.xyz / p.w; }
      float own(vec3 w) { vec3 c = abs((uCar * vec4(w, 1.0)).xyz - vec3(0.0, 0.62, 0.0)); return step(c.x, 1.16) * step(c.y, 0.66) * step(c.z, 2.55); }
      void mainImage(const in vec4 inputColor, const in vec2 uv, const in float depth, out vec4 outputColor) {
        outputColor = inputColor;
        if (uShare <= 0.001) return;
        vec3 w = placeOf(uv, min(depth, 0.99999));
        if (own(w) > 0.5) return;
        vec4 p = uWas * vec4(w, 1.0);
        if (p.w <= 0.0) return;
        vec2 go = (uv - (p.xy / p.w * 0.5 + 0.5)) * uShare; float l = length(go * vec2(aspect, 1.0));
        if (l < 0.0008) return;
        go *= min(1.0, 0.045 / l);
        float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5, all = 1.0; vec3 sum = inputColor.rgb;
        for (int i = 0; i < 9; i++) {
          vec2 at = uv + go * ((float(i) + 0.5 + jitter) / 9.0 - 0.5);
          if (at.x < 0.0 || at.y < 0.0 || at.x > 1.0 || at.y > 1.0) continue;
          float k = 1.0 - own(placeOf(at, readDepth(at)));
          sum += min(texture2D(inputBuffer, at).rgb, vec3(24.0)) * k; all += k;
        }
        outputColor.rgb = sum / all;
      }`, { attributes: EffectAttribute.DEPTH | EffectAttribute.CONVOLUTION, uniforms: new Map<string, THREE.Uniform>([['uBack', uni(new THREE.Matrix4())], ['uWas', uni(new THREE.Matrix4())], ['uCar', toCar as THREE.Uniform], ['uShare', uni(0)]]) })
  }
  /** Metres a second, set by the car. */
  speed = 0
  /** The view has jumped, so there is no movement to show. */
  cut() { this.fresh = true }
  override set mainCamera(c: THREE.Camera) { this.cam = c }
  override update(_: THREE.WebGLRenderer, __: THREE.WebGLRenderTarget, dt = 1 / 60) {
    if (!this.cam) return
    const u = this.uniforms, t = Math.max(0, Math.min(1, (this.speed - 9) / 60))
    this.now.multiplyMatrices(this.cam.projectionMatrix, this.cam.matrixWorldInverse)
    ;(u.get('uWas')!.value as THREE.Matrix4).copy(this.fresh ? this.now : this.was)
    ;(u.get('uBack')!.value as THREE.Matrix4).copy(this.now).invert()
    // like a camera whose shutter stays open longer the faster it goes
    u.get('uShare')!.value = (0.004 + 0.011 * t) * Math.min(1, t * 6) / Math.max(1 / 240, dt)
    this.was.copy(this.now)
    this.fresh = false
  }
}

/** What the shafts need to know about the light. */
export const air = { shadow: { value: null as THREE.Texture | null }, toShadow: { value: new THREE.Matrix4() }, sun: { value: new THREE.Vector3(0, 1, 0) }, colour: { value: new THREE.Color() }, thick: { value: 0 }, lamps: { value: Array.from({ length: 8 }, () => new THREE.Vector4(0, -999, 0, 0)) }, night: { value: 0 } }
/** Sunlight that shows in the air between the shadows of trees and houses, and the glow under the street lamps. Worked out at half size, then smoothed. */
export class Shafts extends Effect {
  private cam?: THREE.Camera; private a = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false }); private b = this.a.clone()
  private seen = new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false,
    uniforms: { tDepth: { value: null }, tShadow: air.shadow, uBack: { value: new THREE.Matrix4() }, uEye: { value: new THREE.Vector3() }, uTo: air.toShadow, uSun: air.sun, uColour: air.colour, uThick: air.thick, uLamps: air.lamps, uNight: air.night },
    vertexShader: 'varying vec2 vU; void main() { vU = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 1.0, 1.0); }',
    fragmentShader: /* glsl */ `varying vec2 vU; uniform highp sampler2D tDepth, tShadow; uniform mat4 uBack, uTo; uniform vec3 uEye, uSun, uColour; uniform vec4 uLamps[8]; uniform float uThick, uNight;
      void main() {
        float d = texture2D(tDepth, vU).r; vec4 p = uBack * vec4(vec3(vU, d) * 2.0 - 1.0, 1.0); vec3 ray = p.xyz / p.w - uEye; float far = length(ray); ray /= far;
        vec3 c = vec3(0.0);
        if (uThick > 0.0) {
          float reach = min(far, 62.0), side = dot(ray, uSun), g = 0.72, phase = 0.055 + (1.0 - g * g) / pow(max(0.02, 1.0 + g * g - 2.0 * g * side), 1.5) * 0.08, sum = 0.0;
          ivec2 i = ivec2(gl_FragCoord.xy) & 3; float shift = (float((i.x * 5 + i.y * 9 + (i.x ^ i.y) * 3) & 15) + 0.5) / 16.0;
          for (int k = 0; k < 16; k++) {
            float t = (float(k) + shift) / 16.0; vec3 at = uEye + ray * reach * t * t; vec4 s = uTo * vec4(at, 1.0);
            float open = any(lessThan(s.xyz, vec3(0.0))) || any(greaterThan(s.xyz, vec3(1.0))) ? 1.0 : step(s.z - 0.0002, textureLod(tShadow, s.xy, 0.0).r);
            sum += open * 2.0 * t / 16.0 * reach;
          }
          c += uColour * sum * phase * uThick;
        }
        if (uNight > 0.0) for (int k = 0; k < 8; k++) {
          vec3 q = uLamps[k].xyz - uEye; if (uLamps[k].w <= 0.0) continue;
          // the light of a lamp, added up along the way that is looked through
          float b = dot(q, ray), h = sqrt(max(0.04, dot(q, q) - b * b)), v = (atan((far - b) / h) + atan(b / h)) / h, low = clamp(0.5 - (uEye.y + ray.y * clamp(b, 0.0, far) - uLamps[k].y) * 0.5, 0.15, 1.0);
          c += vec3(1.0, 0.60, 0.27) * v * low * uNight * uLamps[k].w;
        }
        gl_FragColor = vec4(c, far);
      }`,
  })
  private soft = new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false, uniforms: { tIn: { value: null } }, vertexShader: this.seen.vertexShader,
    fragmentShader: 'varying vec2 vU; uniform sampler2D tIn; void main() { ivec2 o = ivec2(gl_FragCoord.xy), top = textureSize(tIn, 0) - 1; float mid = texelFetch(tIn, o, 0).a, all = 0.0; vec3 c = vec3(0.0); for (int x = -2; x < 2; x++) for (int y = -2; y < 2; y++) { vec4 s = texelFetch(tIn, clamp(o + ivec2(x, y), ivec2(0), top), 0); float k = exp(-abs(s.a - mid) / (0.4 + 0.12 * mid)); c += s.rgb * k; all += k; } gl_FragColor = vec4(c / max(all, 0.001), mid); }',
  })
  private screen = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)), this.seen); private stage = new THREE.Scene().add(this.screen); private flat = new THREE.Camera()
  constructor() {
    super('Shafts', 'uniform sampler2D tShafts; void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) { outputColor = vec4(inputColor.rgb + texture2D(tShafts, uv).rgb, inputColor.a); }', { attributes: EffectAttribute.DEPTH, blendFunction: BlendFunction.NORMAL, uniforms: new Map<string, THREE.Uniform>([['tShafts', uni<THREE.Texture | null>(null)]]) })
    this.uniforms.get('tShafts')!.value = this.b.texture
    this.screen.frustumCulled = false
  }
  override set mainCamera(c: THREE.Camera) { this.cam = c }
  override setDepthTexture(t: THREE.Texture) { this.seen.uniforms.tDepth.value = t }
  override setSize(w: number, h: number) { const x = Math.max(1, w >> 1), y = Math.max(1, h >> 1); this.a.setSize(x, y); this.b.setSize(x, y) }
  override update(gl: THREE.WebGLRenderer) {
    const u = this.seen.uniforms
    if (!this.cam || !air.shadow.value || !u.tDepth.value) return
    ;(u.uBack.value as THREE.Matrix4).multiplyMatrices(this.cam.projectionMatrix, this.cam.matrixWorldInverse).invert()
    ;(u.uEye.value as THREE.Vector3).setFromMatrixPosition(this.cam.matrixWorld)
    this.screen.material = this.seen; gl.setRenderTarget(this.a); gl.render(this.stage, this.flat)
    this.soft.uniforms.tIn.value = this.a.texture
    this.screen.material = this.soft; gl.setRenderTarget(this.b); gl.render(this.stage, this.flat)
  }
  override dispose() { super.dispose(); this.a.dispose(); this.b.dispose(); this.seen.dispose(); this.soft.dispose() }
}

/** The last touch: warm highlights, cool shadows, a little more depth of colour. */
export class Grade extends Effect {
  constructor() {
    super('Grade', /* glsl */ `
      void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
        vec3 c = clamp(inputColor.rgb, 0.0, 1.0); float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
        c = mix(vec3(l), c, 1.0 + 0.06 * (1.0 - l));
        c *= mix(vec3(0.975, 0.995, 1.035), vec3(1.03, 1.004, 0.965), smoothstep(0.08, 0.72, l));
        c = mix(c, c * c * (3.0 - 2.0 * c), 0.06);
        outputColor = vec4(clamp(c, 0.0, 1.0), inputColor.a);
      }`, { blendFunction: BlendFunction.NORMAL })
    this.inputColorSpace = THREE.SRGBColorSpace
    this.outputColorSpace = THREE.SRGBColorSpace
  }
}
