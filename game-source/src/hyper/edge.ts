/** The end of the map: a wall of glowing red crosses that only shows close by, stops the car softly, and makes fun of the driver. */
import * as THREE from 'three/webgpu'
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import type { CarState } from '../sim/chassis'
import { light, still, T, type N } from './kit'
import { border, landHeight, LIMITS } from './world'
const { attribute, uniform, varying, vec3, sin, cos, smoothstep, mix, positionGeometry, normalGeometry } = T

const FIRST = 'Bro, you actually thought you could drive through it?', AGAIN = 'Back again? The wall missed you too.'
const LINES = [
  '2,100 horsepower and zero sense of direction.', 'Nice try. The world ends here, and so does your insurance.', "We spent all the money on the car. There's nothing out there.", AGAIN,
  'The road was right there. You had one job.', 'Even the GPS is embarrassed.', 'Bold move. Wrong, but bold.', "That's the edge of the map, bro, not a shortcut.", 'Congratulations, you found absolutely nothing.', 'The crosses are red for a reason.', 'Ask nicely and the answer is still no.', FIRST,
]
/** The next line. Every line comes once before any comes again, and never the same one twice in a row. */
function teller() {
  let bag: string[] = [], last = ''
  return () => {
    if (!last) return (last = FIRST)
    if (!bag.length) { bag = LINES.filter((l) => l !== last).sort(() => Math.random() - 0.5) }
    return (last = bag.pop()!)
  }
}

const PITCH = 2.6, ROWS = 4, REACH = 16, SHOWN = 44, SOFT = 55

/** A slim, straight cross. Its edges are rounded off a little, so that they catch the glow. */
function cross0() {
  const long = 0.86, half = 0.115, soft = 0.045, a = half - soft, l = long - soft, k = Math.SQRT1_2
  const edge = ([[a, a], [l, a], [l, -a], [a, -a], [a, -l], [-a, -l], [-a, -a], [-l, -a], [-l, a], [-a, a], [-a, l], [a, l]] as const).map(([x, y]) => new THREE.Vector2((x - y) * k, (x + y) * k))
  const g = new THREE.ExtrudeGeometry(new THREE.Shape(edge), { depth: 0.1, bevelEnabled: true, bevelSize: soft, bevelThickness: soft, bevelSegments: 3, curveSegments: 1 }).translate(0, 0, -0.05)
  g.deleteAttribute('uv')
  return mergeVertices(g, 1e-3)
}

export function buildEdge() {
  const cross = cross0()
  const g = new THREE.InstancedBufferGeometry(), most = (REACH * 2 + 1) * ROWS * 2, at = new THREE.InstancedBufferAttribute(new Float32Array(most * 4), 4)
  g.setAttribute('position', cross.getAttribute('position')); g.setAttribute('normal', cross.getAttribute('normal')); g.setIndex(cross.index); g.setAttribute('aAt', at); g.instanceCount = most
  const car = uniform(new THREE.Vector3(0, -999, 0)), flash = uniform(0), level = uniform(1), a = attribute('aAt', 'vec4'), far = a.xyz.sub(car).length(), near = smoothstep(SHOWN - 4, 7, far)
  // they stand still and face the map; coming closer turns them on, and a slow wave of light runs outwards
  const wave = sin(light.time.mul(2.4).sub(far.mul(0.38))), size = smoothstep(SHOWN - 4, 24, far).mul(flash.mul(0.07).add(1)), p = positionGeometry.mul(size), c = cos(a.w), s = sin(a.w), around = (v: N): N => vec3(v.x.mul(c).add(v.z.mul(s)), v.y, v.z.mul(c).sub(v.x.mul(s)))
  const m = new THREE.MeshBasicNodeMaterial()
  m.positionNode = a.xyz.add(around(p))
  // the front is lit from inside, the rounded edges and the sides fall off into a deep red
  const front = varying(normalGeometry.z.abs()), glow = varying(near.mul(near).mul(0.85).add(0.35).mul(wave.mul(0.14).add(0.94)).mul(flash.mul(1.1).add(1)).mul(level))
  m.colorNode = mix(vec3(0.14, 0, 0.001), vec3(1, 0.0015, 0.004), smoothstep(0.35, 1, front)).mul(glow); m.mrtNode = still
  const mesh = new THREE.Mesh(g, m), next = teller(); mesh.frustumCulled = false
  let was = '', warm = 12, ready = true, since = 0, last = 0
  return {
    mesh, next,
    /** Slows the car down before the end of the map. Gives a line when somebody tries to get through. */
    hold(car: CarState, gas: boolean, dt: number): string | undefined {
      const b = border(car.p[0], car.p[2]), out = -(car.v[0] * b.nx + car.v[2] * b.nz), ahead = -(Math.sin(car.yaw) * b.nx + Math.cos(car.yaw) * b.nz)
      since += dt
      if (b.d > 21) ready = true
      let line: string | undefined
      if (b.d < 13 && (ready ? out > 0.8 : gas && ahead > 0.4 && since > 7)) { line = next(); ready = false; since = 0; flash.value = 1 }
      const most = Math.max(0, b.d - 2.7) * 1.25
      if (b.d < SOFT && out > most) { const less = Math.min(out - most, 140 * dt); car.v[0] += b.nx * less; car.v[2] += b.nz * less }
      return line
    },
    /** Puts the crosses along the piece of the wall nearest to the car. */
    update(x: number, y: number, z: number, expose: number) {
      level.value = 0.64 / expose
      const t = light.time.value as number; flash.value *= Math.exp(-2.4 * Math.min(0.1, Math.max(0, t - last))); last = t
      const b = border(x, z)
      mesh.visible = b.d < SHOWN || warm > 0
      if (warm > 0) warm--
      if (!mesh.visible) return
      car.value.set(x, y, z)
      const i0 = Math.round(x / PITCH), j0 = Math.round(z / PITCH), key = `${i0} ${j0}`
      if (key === was) return
      was = key
      const { x0, x1, z0, z1 } = LIMITS, d = at.array as Float32Array, sx = x - x0 < x1 - x ? x0 : x1, sz = z - z0 < z1 - z ? z0 : z1
      let n = 0
      const put = (px: number, pz: number, turn: number) => { const floor = landHeight(px, pz); for (let r = 0; r < ROWS; r++) d.set([px, floor + 1.1 + r * 2.05, pz, turn], n++ * 4) }
      for (let k = -REACH; k <= REACH; k++) { const pz = (j0 + k) * PITCH; put(sx, Math.max(z0, Math.min(z1, pz)), Math.PI / 2) }
      for (let k = -REACH; k <= REACH; k++) { const px = (i0 + k) * PITCH; put(Math.max(x0, Math.min(x1, px)), sz, 0) }
      at.needsUpdate = true
    },
  }
}
