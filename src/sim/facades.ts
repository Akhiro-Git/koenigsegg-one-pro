import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { dice } from '../drive/noise'
import { mood, patch, type Kit } from './kit'
import { blocks, side as edgeOf } from './plan'
const plain = (g: THREE.BufferGeometry) => (g.index ? g.toNonIndexed() : g)

/** Every bay of a house front is 3 metres wide. */
const WIN = ['large_01', 'large_02', 'double_01', 'double_02', 'small_01', 'small_02'], LOW = 0.62
const MODULES: { name: string; high: number; parts: string[] }[] = [
  { name: 'base', high: LOW, parts: ['base_standard_01'] }, { name: 'cornice', high: 0.2, parts: ['cornice_standard_standard_01'] }, { name: 'crown', high: 0.45, parts: ['crown_standard_standard_01'] },
  { name: 'door', high: 3, parts: ['wall_door_centered_large_01', 'door_centered_large_01'] },
  ...WIN.map((w) => ({ name: w, high: 3, parts: [`wall_window_centered_${w}`, `window_centered_${w}`] })),
]
const TINTS = ['#e8d9bd', '#c98f68', '#d9d2c4', '#b7634a', '#d8b98a', '#a9aca6', '#e3c9a8', '#8d5b48', '#cdd0cc', '#c7a27c', '#9d7f66', '#d6c5b0']
const COLS = 5, ROWS = 2, CELL = 320, PAD = 32, CLOSE = 52, ROOM = 1500
const up = new THREE.Vector3(0, 1, 0)

type Bay = { mod: number; x: number; y: number; z: number; yaw: number; shade: number }
type House = { x: number; z: number; r: number; tint: THREE.Color; bays: Bay[]; near: boolean }

/** Pictures of every module, seen straight on: its colour with a mask for the house colour, and its shape, gloss and glass. */
function photograph(gl: THREE.WebGLRenderer, get: Kit) {
  const size = { type: THREE.UnsignedByteType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, anisotropy: 8 }, W = COLS * CELL, H = ROWS * CELL
  const shots = [new THREE.WebGLRenderTarget(W, H, size), new THREE.WebGLRenderTarget(W, H, size)], was = gl.getRenderTarget(), auto = gl.autoClear, tone = gl.toneMapping
  const cam = new THREE.OrthographicCamera(), scene = new THREE.Scene(), white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1)
  white.needsUpdate = true
  gl.autoClear = false
  gl.toneMapping = THREE.NoToneMapping
  const made: THREE.Material[] = []
  shots.forEach((rt, pass) => {
    gl.setRenderTarget(rt)
    gl.setClearColor('#808080', 1)
    gl.clear()
    MODULES.forEach((mod, i) => {
      scene.clear()
      for (const name of mod.parts) for (const p of get(name)) {
        const glass = /glass/.test(p.material.name), plaster = /plaster/.test(p.material.name), trim = /trim/.test(p.material.name), map = p.material.map
        map?.updateMatrix()
        const m = new THREE.ShaderMaterial({
          side: THREE.DoubleSide,
          uniforms: { tMap: { value: map ?? white }, tRough: { value: p.material.roughnessMap ?? white }, uMat: { value: map?.matrix ?? new THREE.Matrix3() } },
          vertexShader: 'varying vec2 vU; varying vec3 vN; uniform mat3 uMat; void main() { vU = (uMat * vec3(uv, 1.0)).xy; vN = normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
          fragmentShader: `varying vec2 vU; varying vec3 vN; uniform sampler2D tMap, tRough; void main() {
            ${glass ? 'vec3 c = vec3(0.0); float mask = 0.0;' : `vec3 c = texture2D(tMap, vU).rgb; float mask = ${plaster ? '1.0' : trim ? '0.5' : '0.0'}; ${plaster ? 'c = vec3(pow(dot(c, vec3(0.3, 0.55, 0.15)), 0.8) * 2.3);' : ''}`}
            ${pass ? `gl_FragColor = vec4(normalize(vN).xy * 0.5 + 0.5, ${glass ? '0.05' : 'texture2D(tRough, vU).g'}, ${glass ? '1.0' : '0.0'});` : 'gl_FragColor = vec4(sqrt(clamp(c, 0.0, 1.0)), mask);'} }`,
        })
        made.push(m)
        // the neighbours fill the margin, so that small copies of the picture do not bleed
        for (const dx of [-3, 0, 3]) for (const dy of [-mod.high, 0, mod.high]) { const o = new THREE.Mesh(p.geometry, m); o.position.set(dx, dy, 0); scene.add(o) }
      }
      const k = PAD / (CELL - 2 * PAD), col = i % COLS, line = Math.floor(i / COLS)
      cam.left = -3 - 3 * k; cam.right = 3 * k; cam.bottom = -mod.high * k; cam.top = mod.high * (1 + k); cam.near = -5; cam.far = 5
      cam.updateProjectionMatrix()
      rt.viewport.set(col * CELL, line * CELL, CELL, CELL); rt.scissor.set(col * CELL, line * CELL, CELL, CELL); rt.scissorTest = true
      gl.setRenderTarget(rt)
      gl.render(scene, cam)
    })
    rt.viewport.set(0, 0, W, H); rt.scissorTest = false
  })
  gl.setRenderTarget(was)
  gl.autoClear = auto
  gl.toneMapping = tone
  made.forEach((m) => m.dispose())
  return shots.map((s) => s.texture)
}

/** All the houses. Close to the camera they are the real thing, further off a picture of it. */
export function buildHouses(gl: THREE.WebGLRenderer, get: Kit, stone: THREE.Texture) {
  const group = new THREE.Group(), r = dice(40), houses: House[] = [], id = new Map(MODULES.map((m, i) => [m.name, i])), solid: THREE.BufferGeometry[] = []
  const mass = (cx: number, cz: number, yaw: number, w: number, h: number, d: number, tint: THREE.Color, y = 0) => {
    const g = new THREE.BoxGeometry(w, h, d).applyMatrix4(new THREE.Matrix4().makeRotationY(yaw).setPosition(cx, y + h / 2, cz)), n = g.getAttribute('position').count, c = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) tint.toArray(c, i * 3)
    g.setAttribute('color', new THREE.BufferAttribute(c, 3))
    solid.push(plain(g))
  }
  /** Any closed shape made of flat faces, given as corners: along the front, up, and back from it. */
  const put3 = (at: (along: number, back: number) => [number, number], faces: [number, number, number][][], tint: THREE.Color) => {
    const pos: number[] = []
    for (const f of faces) for (let i = 1; i < f.length - 1; i++) for (const [a, y, back] of [f[0], f[i], f[i + 1]]) { const [x, z] = at(a, back); pos.push(x, y, z) }
    const g = new THREE.BufferGeometry(), n = pos.length / 3, c = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) tint.toArray(c, i * 3)
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(n * 2), 2)); g.setAttribute('color', new THREE.BufferAttribute(c, 3))
    solid.push(plain(g))
  }
  const metal = new THREE.Color('#24282a'), slab = new THREE.Color('#b9b2a6'), SLATE = ['#4a4d52', '#7a4534', '#5a4a42', '#6b3d30', '#3f4a4c'], CLOTH = ['#7d2f28', '#2f4a3c', '#33475f', '#8a6a3a', '#59324a']
  for (const b of blocks) {
    if (b.park) continue
    b.house.forEach((p, side) => {
      if (!b.sides[side]) return
      const q = b.house[(side + 1) % b.house.length], long = Math.hypot(q[0] - p[0], q[1] - p[1]), dx = (q[0] - p[0]) / long, dz = (q[1] - p[1]) / long
      const yaw = Math.atan2(dz, -dx), bays = Math.floor((long - 1.6) / 3), pier = (long - bays * 3) / 2, corner = bays < 3
      // seen from the street a front runs from q on the left to p on the right
      const at = (along: number, back: number): [number, number] => [q[0] - dx * along - dz * back, q[1] - dz * along + dx * back]
      let last_ = -9
      for (let from = 0; from < bays;) {
        let n = 3 + Math.floor(r() * 5)
        if (bays - from - n < 3) n = Math.min(bays - from, 8)
        const [mx, mz] = at(pier + (from + n / 2) * 3, 0), town = Math.exp(-((mx - 150) ** 2 + (mz - 150) ** 2) / 150 ** 2)
        let floors = 3 + Math.floor(r() * 3 + town * 5 * r()) + (corner ? 1 : 0)
        if (floors === last_) floors += r() < 0.5 && floors > 3 ? -1 : 1 // neighbours are never equally high
        last_ = floors
        const tint = new THREE.Color(TINTS[Math.floor(r() * TINTS.length)]), style = Math.floor(r() * 4), door = Math.floor(n / 2), first = from === 0, last = from + n >= bays
        // the upper floors of some houses stand back behind a terrace
        const step = floors > 4 && n > 3 && r() < 0.5 ? (floors > 6 && r() < 0.6 ? 2 : 1) : 0, lower = floors - step, high = (f: number) => LOW + 3.2 + (f - 1) * 3 + 0.45, tall = high(lower), BACK = 2.4
        const h: House = { x: mx, z: mz, r: n * 1.5, tint, bays: [], near: false }
        const put = (mod: string, bay: number, y: number, back = 0) => { const [x, z] = at(pier + (from + bay + 1) * 3, back); h.bays.push({ mod: id.get(mod)!, x, y, z, yaw, shade: r() }) }
        for (let i = 0; i < n; i++) {
          put('base', i, 0)
          put(i === door ? 'door' : 'large_02', i, LOW)
          put('cornice', i, LOW + 3)
          for (let f = 1; f < floors; f++) {
            const up_ = f >= lower
            if (up_ && (i === 0 || i === n - 1)) continue
            const w = f === floors - 1 ? 'small_02' : style === 0 ? (f === 1 ? 'double_01' : 'double_02') : style === 1 ? (f % 2 ? 'small_01' : 'small_02') : style === 2 ? (f === 1 ? 'large_01' : 'large_02') : i % 2 ? 'double_02' : 'small_01'
            put(w, i, LOW + 3.2 + (f - 1) * 3 + (up_ ? 0.45 : 0), up_ ? BACK : 0)
          }
          put('crown', i, LOW + 3.2 + (lower - 1) * 3)
          if (step && i > 0 && i < n - 1) put('crown', i, LOW + 3.2 + (floors - 1) * 3 + 0.45, BACK)
        }
        houses.push(h)
        const wide = n * 3, extra = (first ? pier : 0) + (last ? pier : 0), mid = pier + (from + n / 2) * 3 + ((last ? pier : 0) - (first ? pier : 0)) / 2, left = pier + from * 3
        const dark = tint.clone().multiplyScalar(0.72), [bx, bz] = at(mid, 0.6 + 5.5), roof = new THREE.Color(SLATE[Math.floor(r() * SLATE.length)])
        const box = (along: number, back: number, w: number, high_: number, d: number, c: THREE.Color, y: number) => { const [x, z] = at(along, back); mass(x, z, yaw, w, high_, d, c, y) }
        mass(bx, bz, yaw, wide + extra - 0.3, tall, 11, dark)
        const [ix, iz] = at(pier + (from + n / 2) * 3, 0.44)
        mass(ix, iz, yaw, wide - 0.02, tall - 0.4, 0.3, new THREE.Color('#0c0d0f')) // the dark rooms
        // stone strips finish the ends of a row
        for (const [on, a] of [[first, pier / 2], [last, long - pier / 2]] as const) if (on) { const [cx, cz] = at(a, 0.35); mass(cx, cz, yaw, pier, tall, 0.8, tint.clone().multiplyScalar(0.8)) }
        /** A railing with thin bars. */
        const rail = (a0: number, a1: number, back: number, y: number, ends: number) => {
          box((a0 + a1) / 2, back, a1 - a0, 0.05, 0.05, metal, y + 0.98); box((a0 + a1) / 2, back, a1 - a0, 0.03, 0.03, metal, y + 0.1)
          const k = Math.max(2, Math.round((a1 - a0) / 0.24)); for (let i = 0; i <= k; i++) box(a0 + ((a1 - a0) * i) / k, back, 0.022, 1, 0.022, metal, y)
          if (ends) for (const a of [a0, a1]) { box(a, back + ends / 2, 0.05, 0.05, ends, metal, y + 0.98); for (let i = 1; i < 4; i++) box(a, back + (ends * i) / 4, 0.022, 1, 0.022, metal, y) }
        }
        let top = tall
        if (step) {
          const w = (n - 2) * 3, h1 = step * 3 + 0.45, c = left + wide / 2
          top = tall + h1
          box(c, BACK + 0.6 + 3.6, w - 0.1, h1, 7.2, dark, tall); box(c, BACK + 0.44, w - 0.02, h1 - 0.4, 0.3, new THREE.Color('#0c0d0f'), tall)
          for (const s of [0, 1]) box(c + (s ? 1 : -1) * (w / 2 + 0.1), BACK + 0.5, 0.35, h1, 0.8, tint.clone().multiplyScalar(0.8), tall)
          rail(left + 0.2, left + wide - 0.2, 0.25, tall, 0)
        }
        // balconies, one above the other
        if (!corner && style !== 1 && r() < 0.62) {
          const every = 1 + Math.floor(r() * 2), begin = Math.floor(r() * 2)
          for (let i = begin; i < n; i += every + 1) for (let f = 1 + Math.floor(r() * 2); f < lower - (r() < 0.4 ? 1 : 0); f++) {
            const a = left + (i + 0.5) * 3, y = LOW + 3.2 + (f - 1) * 3 + 0.02
            box(a, -0.42, 2.3, 0.14, 1.1, slab, y); rail(a - 1.08, a + 1.08, -0.9, y + 0.14, 0.85)
            for (const s of [-0.8, 0.8]) put3(at, [[[a + s, y, 0], [a + s, y, -0.7], [a + s, y - 0.5, 0]], [[a + s, y, 0], [a + s, y - 0.5, 0], [a + s, y, -0.7]]], slab)
          }
        }
        // cloth over the shop windows
        if (r() < 0.42) { const c = new THREE.Color(CLOTH[Math.floor(r() * CLOTH.length)]), y = LOW + 2.75; for (let i = 0; i < n; i++) if (i !== door) { const a0 = left + i * 3 + 0.25, a1 = a0 + 2.5; put3(at, [[[a0, y, 0], [a1, y, 0], [a1, y - 0.55, -1.15], [a0, y - 0.55, -1.15]], [[a0, y - 0.55, -1.15], [a1, y - 0.55, -1.15], [a1, y - 0.78, -1.15], [a0, y - 0.78, -1.15]], [[a0, y, 0], [a0, y - 0.55, -1.15], [a0, y - 0.55, 0]], [[a1, y, 0], [a1, y - 0.55, 0], [a1, y - 0.55, -1.15]], [[a0, y - 0.03, 0], [a0, y - 0.58, -1.15], [a1, y - 0.58, -1.15], [a1, y - 0.03, 0]]], c) } }
        // the roof: a steep one, a mansard with dormers, or flat with a parapet
        const a0 = left - (first ? pier : 0), a1 = left + wide + (last ? pier : 0), kind = corner ? 3 : step ? 2 : r() < 0.36 ? 0 : r() < 0.55 ? 1 : 2
        if (kind === 0) {
          const H = 3.2 + r() * 1.6, e = -0.35, d = 11.9, m = (e + d) / 2, y = top - 0.02
          put3(at, [[[a0, y, e], [a0, y + H, m], [a1, y + H, m], [a1, y, e]], [[a1, y, d], [a1, y + H, m], [a0, y + H, m], [a0, y, d]]], roof)
          put3(at, [[[a0, y, e], [a0, y, d], [a0, y + H, m]], [[a1, y, e], [a1, y + H, m], [a1, y, d]]], dark)
          for (let i = 0; i < 1 + r() * 2; i++) box(a0 + 1 + r() * (a1 - a0 - 2), m + (r() - 0.5) * 3, 0.9, H + 1.4, 0.7, new THREE.Color('#7b5241'), top)
        } else if (kind === 1) {
          const H = 2.7, inn = 1.5, y = top - 0.02
          put3(at, [[[a0, y, -0.1], [a0, y + H, inn], [a1, y + H, inn], [a1, y, -0.1]], [[a0, y + H, inn], [a0, y + H + 0.5, 6], [a1, y + H + 0.5, 6], [a1, y + H, inn]], [[a0, y + H + 0.5, 6], [a0, y + H, 10.6], [a1, y + H, 10.6], [a1, y + H + 0.5, 6]], [[a1, y, 11.7], [a1, y + H, 10.6], [a0, y + H, 10.6], [a0, y, 11.7]]], roof)
          put3(at, [[[a0, y, -0.1], [a0, y, 11.7], [a0, y + H, 10.6], [a0, y + H + 0.5, 6], [a0, y + H, inn]], [[a1, y, -0.1], [a1, y + H, inn], [a1, y + H + 0.5, 6], [a1, y + H, 10.6], [a1, y, 11.7]]], dark)
          for (let i = 0; i < n; i += 1 + (style % 2)) { const a = left + (i + 0.5) * 3; box(a, 0.95, 1.5, 1.75, 1.5, slab, y + 0.25); box(a, 0.19, 1, 1.25, 0.06, new THREE.Color('#15191c'), y + 0.45); box(a, 0.95, 1.8, 0.12, 1.75, roof, y + 2) }
        } else {
          for (const [a, back, w, d] of [[(a0 + a1) / 2, 0.75, a1 - a0 - 0.3, 0.3], [(a0 + a1) / 2, 11.4, a1 - a0 - 0.3, 0.3], [a0 + 0.3, 6, 0.3, 10.6], [a1 - 0.3, 6, 0.3, 10.6]]) if (!step) box(a, back, w, 0.75, d, dark, top)
          for (let i = 0; i < 1 + r() * 3; i++) box((a0 + a1) / 2 + (r() - 0.5) * (wide - 6) * 0.8, 4.5 + r() * 4, 1.2 + r() * 1.8, 0.7 + r() * 1.2, 1.2 + r() * 1.4, new THREE.Color('#8d8a85').multiplyScalar(0.5 + r() * 0.6), top)
          if (r() < 0.22 && !corner) { // a water tank on legs
            const [tx, tz] = at((a0 + a1) / 2 + (r() - 0.5) * 5, 6), tank = mergeGeometries([new THREE.CylinderGeometry(1.25, 1.35, 2.5, 14).translate(0, 3.1, 0), new THREE.ConeGeometry(1.5, 0.9, 14).translate(0, 4.8, 0), ...[0, 1, 2, 3].map((k) => new THREE.CylinderGeometry(0.07, 0.07, 1.9, 5).translate(Math.cos(k * 1.571 + 0.8), 0.95, Math.sin(k * 1.571 + 0.8)))])!.translate(tx, top, tz), k = tank.getAttribute('position').count, c = new Float32Array(k * 3), t = new THREE.Color('#5d4636')
            for (let i = 0; i < k; i++) t.toArray(c, i * 3)
            tank.setAttribute('color', new THREE.BufferAttribute(c, 3)); solid.push(plain(tank))
          }
        }
        if (corner) { // a pointed roof marks the corner of the street
          const [tx, tz] = at(long / 2, 3.1), cone = mergeGeometries([new THREE.CylinderGeometry(3.35, 3.35, 0.7, 8).translate(0, 0.35, 0), new THREE.ConeGeometry(3.6, 5.2, 8).translate(0, 3.3, 0), new THREE.CylinderGeometry(0.03, 0.05, 1.6, 5).translate(0, 6.5, 0)])!.rotateY(yaw + Math.PI / 8).translate(tx, top, tz), k = cone.getAttribute('position').count, c = new Float32Array(k * 3)
          for (let i = 0; i < k; i++) roof.toArray(c, i * 3)
          cone.setAttribute('color', new THREE.BufferAttribute(c, 3)); solid.push(plain(cone))
        }
        from += n
      }
    })
  }
  stone.wrapS = stone.wrapT = THREE.RepeatWrapping
  // ---- a few modern towers of glass with round corners in the yards of the larger blocks
  const glass: THREE.BufferGeometry[] = [], TOWERS = 4
  for (const b of blocks) {
    if (b.park || glass.length >= TOWERS) continue
    let best = 0, cx = 0, cz = 0
    for (let x = b.box[0]; x < b.box[2]; x += 3) for (let z = b.box[1]; z < b.box[3]; z += 3) { const d = -edgeOf(b.house, x, z).d; if (d > best) { best = d; cx = x; cz = z } }
    const R = Math.min(15, best - 15)
    if (R < 9) continue
    const high = 38 + r() * 26, turn = r() * 3, pts = 56, pos: number[] = [], at: number[] = [], ix: number[] = [], levels: [number, number][] = [[0, 1], [high * 0.72, 1], [high * 0.72 + 0.01, 0.84], [high, 0.84], [high + 0.6, 0.8], [high + 0.6, 0]]
    levels.forEach(([y, k], j) => { let run = 0, ox = 0, oz = 0; for (let i = 0; i <= pts; i++) { const a = (i / pts) * Math.PI * 2, q = (v: number) => Math.sign(v) * Math.abs(v) ** 0.62, x = q(Math.cos(a)) * R * k, z = q(Math.sin(a)) * R * 0.78 * k; if (i) run += Math.hypot(x - ox, z - oz); ox = x; oz = z; pos.push(cx + x * Math.cos(turn) - z * Math.sin(turn), y, cz + x * Math.sin(turn) + z * Math.cos(turn)); at.push(run, y); if (i && j) { const o = j * (pts + 1) + i; ix.push(o - pts - 2, o - 1, o - pts - 1, o - pts - 1, o - 1, o) } } })
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(at, 2)); g.setIndex(ix)
    glass.push(g)
    const c = new THREE.Color('#77736d'), base = new THREE.CylinderGeometry(R * 0.6, R * 0.6, high + 3, 20).translate(cx, (high + 3) / 2, cz), n = base.getAttribute('position').count, tint = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) c.toArray(tint, i * 3)
    base.setAttribute('color', new THREE.BufferAttribute(tint, 3)); solid.push(plain(base))
  }
  if (glass.length) {
    const all = mergeGeometries(glass.map((g) => { const n = plain(g); n.computeVertexNormals(); return n }))!, sheer = new THREE.MeshStandardMaterial({ color: '#2c3a42', roughness: 0.08, metalness: 0.55 })
    patch(sheer, 'tower', (s) => {
      Object.assign(s.uniforms, mood)
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vPane;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvPane = uv;')
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vPane; uniform float uNight; float bars = 0.0, room = 0.0;')
        .replace('#include <map_fragment>', `vec2 pane = vPane / vec2(1.5, 3.5), in_ = fract(pane), px = fwidth(pane); room = fract(sin(dot(floor(pane), vec2(12.9898, 78.233))) * 43758.5453);
          bars = max(1.0 - smoothstep(0.04, 0.04 + px.x, min(in_.x, 1.0 - in_.x)), 1.0 - smoothstep(0.10, 0.10 + px.y, in_.y)); bars = mix(bars, 0.16, clamp(max(px.x, px.y) * 1.5, 0.0, 1.0));
          diffuseColor.rgb = mix(diffuseColor.rgb * mix(0.7, 1.3, room), vec3(0.62, 0.63, 0.62), bars);`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, 0.5, bars);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = mix(metalness, 0.0, bars);')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += (1.0 - bars) * uNight * step(0.55, room) * mix(vec3(1.0, 0.75, 0.45), vec3(0.8, 0.9, 1.0), fract(room * 31.0)) * 0.35;')
    })
    const o = new THREE.Mesh(all, sheer)
    o.castShadow = o.receiveShadow = true
    group.add(o)
  }
  // plaster and brick with stains, and rows of tiles wherever the surface leans like a roof
  const wall = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 })
  patch(wall, 'walls', (s) => {
    Object.assign(s.uniforms, mood, { tStone: { value: stone } })
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAtW, vFace;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAtW = position; vFace = normal;')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vAtW, vFace; uniform sampler2D tStone; uniform float uWet; float tiles = 0.0; float across_ = 0.0;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 fn = normalize(vFace); vec2 along = normalize(vec2(-fn.z, fn.x) + 1e-5); across_ = dot(vAtW.xz, along);
        vec2 at = abs(fn.y) > 0.9 ? vAtW.xz : vec2(across_, vAtW.y);
        float grain = texture2D(tStone, at / 2.4).g * 1.5, stain = texture2D(tStone, at / 13.0 + 0.4).g * 1.6;
        tiles = smoothstep(0.25, 0.35, fn.y) * smoothstep(0.96, 0.9, fn.y);
        diffuseColor.rgb *= mix(1.0, grain * stain, 0.75) * (1.0 - 0.3 * uWet);
        if (tiles > 0.0) { float row = vAtW.y / 0.24, r1 = fract(row), c1 = fract(across_ / 0.32 + 0.5 * floor(row)); float one = fract(sin(floor(row) * 12.9 + floor(across_ / 0.32 + 0.5 * floor(row)) * 78.2) * 43758.5); float near_ = exp(-length(vViewPosition) * 0.02); diffuseColor.rgb *= mix(1.0, mix(0.55, 1.08, smoothstep(0.0, 0.25, r1)) * mix(0.75, 1.0, smoothstep(0.0, 0.1, c1)) * mix(0.75, 1.2, one), near_ * tiles); }`)
  })
  const body = new THREE.Mesh(mergeGeometries(solid), wall)
  body.castShadow = body.receiveShadow = true
  body.name = 'bodies'
  group.add(body)

  // ---- the pictures, for further away
  const [colour, shape] = photograph(gl, get), count = houses.reduce((n, h) => n + h.bays.length, 0)
  const pos = new Float32Array(count * 12), nor = new Int8Array(count * 16), uv = new Float32Array(count * 8), col = new Uint8Array(count * 16), who = new Uint16Array(count * 4), index = new Uint32Array(count * 6)
  let k = 0
  houses.forEach((h, house) => { for (const b of h.bays) {
    const c = Math.cos(b.yaw), s = Math.sin(b.yaw), mod = MODULES[b.mod], u0 = (b.mod % COLS) * CELL + PAD, v0 = Math.floor(b.mod / COLS) * CELL + PAD, inner = CELL - 2 * PAD
    for (let j = 0; j < 4; j++) {
      const a = j & 1, t = j >> 1, i = k * 4 + j, x = -3 + 3 * a
      pos.set([b.x + c * x + s * 0.02, b.y + mod.high * t, b.z - s * x + c * 0.02], i * 3)
      nor.set([s * 127, 0, c * 127, 0], i * 4)
      uv.set([(u0 + inner * a) / (COLS * CELL), (v0 + inner * t) / (ROWS * CELL)], i * 2)
      col.set([h.tint.r * 255, h.tint.g * 255, h.tint.b * 255, b.shade * 255], i * 4)
      who[i] = house
    }
    index.set([k * 4, k * 4 + 1, k * 4 + 2, k * 4 + 1, k * 4 + 3, k * 4 + 2], k * 6)
    k++
  } })
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('aTint', new THREE.BufferAttribute(col, 4, true)); g.setAttribute('aHouse', new THREE.BufferAttribute(who, 1)); g.setIndex(new THREE.BufferAttribute(index, 1))
  const flags = new Uint8Array(2048), shown = new THREE.DataTexture(flags, 2048, 1, THREE.RedFormat)
  shown.needsUpdate = true
  const flat = new THREE.MeshStandardMaterial({ roughness: 0.9 })
  patch(flat, 'flat', (s) => {
    Object.assign(s.uniforms, mood, { tColour: { value: colour }, tShape: { value: shape }, tNear: { value: shown } })
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aTint; attribute float aHouse; uniform sampler2D tNear; varying vec4 vTint; varying vec2 vAt; varying vec3 vRight;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTint = aTint; vAt = uv; vRight = normalMatrix * vec3(normal.z, 0.0, -normal.x);\nif (texelFetch(tNear, ivec2(int(aHouse), 0), 0).r > 0.5) transformed = vec3(0.0, -50.0, 0.0);')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tColour, tShape; uniform float uNight; varying vec4 vTint; varying vec2 vAt; varying vec3 vRight;')
      .replace('#include <map_fragment>', `vec4 seen = texture2D(tColour, vAt), form = texture2D(tShape, vAt);
        vec3 pane = mix(vec3(0.003, 0.004, 0.005), vec3(0.27, 0.24, 0.18), vTint.a > 0.72 ? 0.5 : vTint.a * 0.06);
        diffuseColor.rgb = mix(seen.rgb * seen.rgb * mix(vec3(1.0), vTint.rgb, seen.a), pane, form.a);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(form.b, 0.05, form.a);')
      .replace('#include <normal_fragment_maps>', '{ vec2 t = form.rg * 2.0 - 1.0; vec3 across = normalize(vRight), rise = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz); normal = normalize(normal * sqrt(max(0.04, 1.0 - dot(t, t))) + across * t.x + rise * t.y); }')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += form.a * uNight * step(0.62, vTint.a) * mix(vec3(1.0, 0.62, 0.28), vec3(0.95, 0.85, 0.7), fract(vTint.a * 37.0)) * (0.12 + 0.42 * fract(vTint.a * 91.0));')
  })
  const far = new THREE.Mesh(g, flat)
  far.receiveShadow = true
  far.frustumCulled = false
  far.name = 'fronts'
  group.add(far)

  // ---- the real thing, close by
  const looks = new Map<string, THREE.MeshStandardMaterial>()
  const dress = (m: THREE.MeshStandardMaterial) => {
    const was = looks.get(m.name)
    if (was) return was
    let to: THREE.MeshStandardMaterial
    if (/glass/.test(m.name)) {
      to = new THREE.MeshStandardMaterial({ name: m.name, roughness: 0.05 })
      patch(to, 'pane', (s) => {
        Object.assign(s.uniforms, mood)
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aLit; varying float vLit;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLit = aLit;')
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uNight; varying float vLit;')
          .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += uNight * step(0.62, vLit) * mix(vec3(1.0, 0.62, 0.28), vec3(0.95, 0.85, 0.7), fract(vLit * 37.0)) * (0.12 + 0.42 * fract(vLit * 91.0));')
      })
    } else {
      to = m.clone()
      if (to.map) to.map.anisotropy = 8
      // the scan is orange all over, so its colour is taken out and each house gets its own
      if (/plaster/.test(m.name)) patch(to, 'plaster', (s) => { s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb = vec3(pow(dot(diffuseColor.rgb, vec3(0.3, 0.55, 0.15)), 0.8) * 2.3);') })
    }
    looks.set(m.name, to)
    return to
  }
  const white = new THREE.Color('#fff'), black = new THREE.Color('#0b0f12'), curtain = new THREE.Color('#8d8674'), tmp = new THREE.Color()
  const real = MODULES.map((mod) => {
    const place = new THREE.InstancedBufferAttribute(new Float32Array(ROOM * 16), 16), lit = new THREE.InstancedBufferAttribute(new Float32Array(ROOM), 1)
    const meshes = mod.parts.flatMap((name) => get(name)).map((p) => {
      const m = dress(p.material), geometry = p.geometry.clone(), kind = /plaster/.test(m.name) ? 0 : /trim/.test(m.name) ? 1 : /glass/.test(m.name) ? 2 : 3
      if (kind === 2) geometry.setAttribute('aLit', lit)
      const o = new THREE.InstancedMesh(geometry, m, 1)
      o.instanceMatrix = place
      if (kind < 3) o.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(ROOM * 3), 3)
      o.count = 0
      o.frustumCulled = false
      o.castShadow = kind !== 2
      o.receiveShadow = true
      group.add(o)
      return { o, kind }
    })
    return { place, lit, meshes, n: 0 }
  })
  const turn = new THREE.Matrix4(), at = new THREE.Vector3(1e9, 0, 0)
  let close = CLOSE
  return {
    group, houses,
    /** Fewer houses in full detail, for slower machines. */
    reach(d: number) { close = d; at.x = 1e9 },
    update(cam: THREE.Vector3) {
      if ((cam.x - at.x) ** 2 + (cam.z - at.z) ** 2 < 9) return
      at.copy(cam)
      let changed = false
      houses.forEach((h, i) => {
        const near = Math.hypot(h.x - cam.x, h.z - cam.z) - h.r < close + (h.near ? 5 : 0)
        if (near !== h.near) { h.near = near; flags[i] = near ? 255 : 0; changed = true }
      })
      if (!changed) return
      shown.needsUpdate = true
      for (const m of real) m.n = 0
      for (const h of houses) if (h.near) for (const b of h.bays) {
        const m = real[b.mod]
        if (m.n >= ROOM) continue
        turn.makeRotationAxis(up, b.yaw).setPosition(b.x, b.y, b.z).toArray(m.place.array, m.n * 16)
        m.lit.array[m.n] = b.shade
        for (const { o, kind } of m.meshes) if (kind < 3) (kind === 0 ? h.tint : kind === 1 ? tmp.copy(h.tint).lerp(white, 0.5) : tmp.copy(black).lerp(curtain, b.shade > 0.72 ? 0.5 : b.shade * 0.06)).toArray(o.instanceColor!.array, m.n * 3)
        m.n++
      }
      for (const m of real) {
        for (const a of [m.place, m.lit]) { a.clearUpdateRanges(); a.addUpdateRange(0, m.n * a.itemSize); a.needsUpdate = true }
        for (const { o } of m.meshes) { o.count = m.n; if (o.instanceColor) { o.instanceColor.clearUpdateRanges(); o.instanceColor.addUpdateRange(0, m.n * 3); o.instanceColor.needsUpdate = true } }
      }
    },
  }
}
export type Houses = ReturnType<typeof buildHouses>
