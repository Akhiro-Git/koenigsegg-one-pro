import { OUT, WIPER } from './Rain'
import * as THREE from 'three'
import { HELPS, IDLE, LIMIT, TYRES, type CarState, type Setup } from './chassis'

/** The parts of the car's inside that move: the steering wheel, the screens behind it and the mirrors. */
const RPM = 60 / (2 * Math.PI)
export const HUB = new THREE.Vector3(0.3235, 0.612, 0.384), AXIS = new THREE.Vector3(0, -0.097, 1).normalize()
export const uni = { uHand: { value: new THREE.Matrix3() }, uDash: { value: null as THREE.Texture | null }, uBehind: { value: null as THREE.Texture | null }, uMirrors: { value: 0 } }
const W = 1024, H = 768, FINE = 0.625, turn = new THREE.Matrix4()

/** Marks the pieces that turn with the steering wheel. A piece belongs to it when it lies wholly inside the box around the wheel. */
export function markHand(g: THREE.BufferGeometry) {
  const p = g.getAttribute('position'), index = g.getIndex()!, up = new Int32Array(p.count), first = new Map<string, number>()
  const root = (i: number) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i }
  for (let i = 0; i < p.count; i++) { const k = `${Math.round(p.getX(i) * 1e4)},${Math.round(p.getY(i) * 1e4)},${Math.round(p.getZ(i) * 1e4)}`, f = first.get(k); up[i] = f ?? i; if (f === undefined) first.set(k, i) }
  for (let i = 0; i < index.count; i += 3) { const a = root(index.getX(i)); up[root(index.getX(i + 1))] = a; up[root(index.getX(i + 2))] = a }
  const out = new Uint8Array(p.count)
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); if (x < 0.1 || x > 0.55 || y < 0.44 || y > 0.86 || z < 0.28 || z > 0.432) out[root(i)] = 1 }
  const mark = new Uint8Array(p.count)
  for (let i = 0; i < p.count; i++) mark[i] = out[root(i)] ? 0 : 1
  g.setAttribute('aHand', new THREE.BufferAttribute(mark, 1))
}

export function rigCockpit(car: THREE.Object3D) {
  if (car.userData.cockpit) return
  car.userData.cockpit = true
  cutGlass(car)
  for (const o of car.children as THREE.Mesh[]) if ((o.material as THREE.Material).name === 'Base') rigWiper(o)
  for (const o of car.children as THREE.Mesh[]) {
    const m = o.material as THREE.MeshStandardMaterial, part = m.name
    if (!['InCarbonFiber', 'Cockpit', 'Steel', 'Emissive'].includes(part)) continue
    markHand(o.geometry)
    const before = m.onBeforeCompile, key = m.customProgramCacheKey()
    m.onBeforeCompile = (s, r) => {
      before.call(m, s, r)
      Object.assign(s.uniforms, uni)
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float aHand;\nuniform mat3 uHand;')
        .replace('vCarN = objectNormal;', 'vCarN = objectNormal;\nif (aHand > 0.5) objectNormal = uHand * objectNormal;')
        .replace('vShade = _shade;', `vShade = _shade;\nif (aHand > 0.5) { vec3 hub = vec3(${HUB.toArray().join()}); transformed = hub + uHand * (transformed - hub); }`)
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uDash, uBehind;\nuniform float uMirrors;')
      if (part === 'Emissive') s.fragmentShader = s.fragmentShader.replace('#include <lights_physical_fragment>', `
        vec2 px = vec2(-1.0);
        if (vCar.z > 0.4 && vCar.z < 0.7) {
          vec2 t = vMapUv;
          if (t.x > 0.483 && t.x < 0.752 && t.y > 0.39 && t.y < 0.72) px = vec2((0.381 - vCar.x) / 0.115 * 576.0, (0.771 - vCar.y) / 0.090 * 450.0);
          else if (t.x > 0.24 && t.x < 0.44 && t.y > 0.405 && t.y < 0.665) px = vec2(576.0 + (0.435 - vCar.x) / 0.092 * 448.0, (0.706 - vCar.y) / 0.066 * 320.0);
          else if (t.x > 0.75 && t.x < 0.942 && t.y > 0.43 && t.y < 0.69) px = vec2(576.0 + (0.304 - vCar.x) / 0.092 * 448.0, 320.0 + (0.706 - vCar.y) / 0.066 * 320.0);
          else if (t.x > 0.285 && t.x < 0.483 && t.y < 0.442) px = vec2((0.083 - vCar.x) / 0.166 * 576.0, 450.0 + (0.619 - vCar.y) / 0.068 * 236.0);
        }
        if (px.x >= 0.0) { diffuseColor.rgb = vec3(0.006); metalnessFactor = 0.0; roughnessFactor = 0.25; totalEmissiveRadiance = texture2D(uDash, px / vec2(${W}.0, ${H}.0)).rgb * 0.62; }
        #include <lights_physical_fragment>`)
      if (part === 'Steel') s.fragmentShader = s.fragmentShader.replace('#include <lights_physical_fragment>', `
        // tangents of the angle that each mirror looks at
        vec2 back = vec2(9.0);
        if (abs(vCar.z - 0.547) < 0.003 && vCar.y > 0.9) back = vec2(vCar.x / 0.1025 * 0.40, (vCar.y - 0.9375) / 0.0265 * 0.11);
        else if (abs(vCar.x) > 0.99 && vCar.y > 0.82 && vCar.z > 0.24 && vCar.z < 0.33) back = vec2(sign(vCar.x) * mix(0.02, 0.62, (abs(vCar.x) - 0.994) / 0.136), (vCar.y - 0.875) / 0.048 * 0.24 - 0.05);
        if (back.x < 9.0 && uMirrors > 0.5) { diffuseColor.rgb = vec3(0.0); metalnessFactor = 0.0; roughnessFactor = 0.4; totalEmissiveRadiance = texture2D(uBehind, 0.5 + back * vec2(0.42, 1.68)).rgb * 0.85; }
        #include <lights_physical_fragment>`)
    }
    m.customProgramCacheKey = () => `${key}-cockpit`
    m.needsUpdate = true
  }
}

/** Takes the panes out of the cockpit's mesh. They must not hide the rain and the road from what is drawn after them. */
function cutGlass(car: THREE.Object3D) {
  const o = (car.children as THREE.Mesh[]).find((c) => (c.material as THREE.Material).name === 'Cockpit'), m = o?.material as THREE.MeshStandardMaterial | undefined, img = m?.map?.image as CanvasImageSource & { width: number; height: number } | undefined
  if (!o || !m || !img) return
  const w = 1024, h = 1024, g = Object.assign(document.createElement('canvas'), { width: w, height: h }).getContext('2d', { willReadFrequently: true })!
  g.drawImage(img, 0, 0, w, h)
  const seen = g.getImageData(0, 0, w, h).data, uv = o.geometry.getAttribute('uv'), old = o.geometry.index!, solid: number[] = [], glass: number[] = [], flip = m.map!.flipY
  for (let i = 0; i < old.count; i += 3) {
    const t = [old.getX(i), old.getX(i + 1), old.getX(i + 2)], wrap = (v: number) => v - Math.floor(v), u = wrap((uv.getX(t[0]) + uv.getX(t[1]) + uv.getX(t[2])) / 3), v = wrap((uv.getY(t[0]) + uv.getY(t[1]) + uv.getY(t[2])) / 3)
    ;(seen[(Math.floor((flip ? 1 - v : v) * (h - 1)) * w + Math.floor(u * (w - 1))) * 4 + 3] < 225 ? glass : solid).push(...t)
  }
  if (!glass.length) return
  const pane = m.clone(), shell = o.geometry.clone()
  pane.onBeforeCompile = m.onBeforeCompile; pane.customProgramCacheKey = m.customProgramCacheKey
  pane.depthWrite = false
  o.geometry.setIndex(solid); shell.setIndex(glass)
  const mesh = new THREE.Mesh(shell, pane)
  mesh.renderOrder = 4; mesh.frustumCulled = false
  car.add(mesh)
}

const wipe = { value: new THREE.Matrix3() }
function rigWiper(o: THREE.Mesh) {
  const p = o.geometry.getAttribute('position'), mark = new Float32Array(p.count), m = o.material as THREE.MeshStandardMaterial, before = m.onBeforeCompile, key = m.customProgramCacheKey()
  for (let i = 0; i < p.count; i++) mark[i] = Math.abs(p.getX(i)) < 0.012 && p.getY(i) > 0.755 && p.getZ(i) > 0.65 && p.getZ(i) < 1.215 ? 1 : 0
  o.geometry.setAttribute('aWipe', new THREE.BufferAttribute(mark, 1))
  m.onBeforeCompile = (s, r) => {
    before.call(m, s, r)
    s.uniforms.uWipe = wipe
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aWipe;\nuniform mat3 uWipe;')
      .replace('vCarN = objectNormal;', 'vCarN = objectNormal;\nif (aWipe > 0.5) objectNormal = uWipe * objectNormal;')
      .replace('vShade = _shade;', `vShade = _shade;\nif (aWipe > 0.5) { vec3 foot = vec3(${WIPER.x.toFixed(3)}, ${WIPER.y.toFixed(3)}, ${WIPER.z.toFixed(3)}); transformed = foot + uWipe * (transformed - foot); }`)
  }
  m.customProgramCacheKey = () => `${key}-wiper`
  m.needsUpdate = true
}
/** Turns the wiper. 0 is where it rests, plus goes to the car's left. */
export const turnWiper = (angle: number) => { wipe.value.setFromMatrix4(turn.makeRotationAxis(OUT, angle)) }

export function turnHand(wheel: number) {
  // anticlockwise for the driver when going left. The real wheel turns 2.7 times from lock to lock, but that hides the dials
  uni.uHand.value.setFromMatrix4(turn.makeRotationAxis(AXIS, -wheel * 8))
}

/** The view behind the car, drawn small for the three mirrors. */
export function makeMirrors() {
  const target = new THREE.WebGLRenderTarget(1280, 320, { type: THREE.HalfFloatType, samples: 2 }), cam = new THREE.PerspectiveCamera(2 * Math.atan(1 / 3.36) * (180 / Math.PI), 4, 0.6, 400)
  uni.uBehind.value = target.texture
  const at = new THREE.Vector3(), q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), 0)
  return {
    cam,
    off() { uni.uMirrors.value = 0 },
    draw(gl: THREE.WebGLRenderer, scene: THREE.Scene, car: THREE.Object3D) {
      uni.uMirrors.value = 1
      const auto = gl.shadowMap.autoUpdate, was = gl.getRenderTarget(), tone = gl.toneMapping
      gl.shadowMap.autoUpdate = false
      gl.toneMapping = THREE.NoToneMapping
      car.visible = false
      gl.setRenderTarget(target)
      gl.clear()
      gl.render(scene, cam)
      gl.setRenderTarget(was)
      gl.toneMapping = tone
      car.visible = true
      gl.shadowMap.autoUpdate = auto
    },
    place(car: THREE.Object3D) {
      cam.position.copy(car.localToWorld(at.set(0, 1.0, -0.9)))
      cam.quaternion.copy(car.quaternion).multiply(q) // a camera looks along -z, which is backwards for the car
      cam.updateMatrixWorld()
    },
    dispose: () => target.dispose(),
  }
}

/** The screens, drawn by hand on one picture. */
export function makeDash() {
  // kept in ordinary memory, because the graphics card is slow to hand a picture back
  const c = Object.assign(document.createElement('canvas'), { width: W * FINE, height: H * FINE }), g = c.getContext('2d', { willReadFrequently: true })!, tex = new THREE.CanvasTexture(c)
  g.scale(FINE, FINE)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.flipY = false
  tex.anisotropy = 8
  uni.uDash.value = tex
  const font = (px: number, bold = 500) => { g.font = `${bold} ${px}px "Instrument Sans Variable", sans-serif` }
  const text = (s: string, x: number, y: number, px: number, color = '#eef2f6', align: CanvasTextAlign = 'center', bold = 500) => { font(px, bold); g.fillStyle = color; g.textAlign = align; g.textBaseline = 'middle'; g.fillText(s, x, y) }
  const box = (x: number, y: number, w: number, h: number, draw: () => void) => { g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y); draw(); g.restore() }
  const A0 = Math.PI * 0.78, A1 = Math.PI * 2.22, ang = (k: number) => A0 + (A1 - A0) * k
  return {
    draw(s: CarState, set: Setup) {
      g.fillStyle = '#04060a'
      g.fillRect(0, 0, W, H)
      const rpm = s.revs * RPM, speed = Math.round(Math.abs(s.speed) * 3.6), gear = s.gear < 0 ? 'R' : speed < 1 && rpm < IDLE + 200 && s.gear === 1 ? 'N' : String(s.gear)
      box(0, 0, 576, 450, () => {
        const x = 288, y = 238, r = 190
        g.lineCap = 'butt'
        g.lineWidth = 20; g.strokeStyle = '#17202b'; g.beginPath(); g.arc(x, y, r, ang(0), ang(1)); g.stroke()
        g.strokeStyle = '#5a1210'; g.beginPath(); g.arc(x, y, r, ang(8 / 9), ang(1)); g.stroke()
        const k = Math.min(1, rpm / 9000), hot = rpm > LIMIT - 500
        g.strokeStyle = hot ? '#ff3b26' : '#39b7ff'; g.beginPath(); g.arc(x, y, r, ang(0), ang(k)); g.stroke()
        for (let i = 0; i <= 9; i++) { const a = ang(i / 9), cx = Math.cos(a), cy = Math.sin(a); g.strokeStyle = i > 7 ? '#ff5a46' : '#dfe7ef'; g.lineWidth = 4; g.beginPath(); g.moveTo(x + cx * (r - 14), y + cy * (r - 14)); g.lineTo(x + cx * (r - 32), y + cy * (r - 32)); g.stroke(); text(String(i), x + cx * (r - 54), y + cy * (r - 54), 30, i > 7 ? '#ff6a56' : '#dfe7ef') }
        text(gear, x, y - 26, 128, hot ? '#ff5a46' : '#ffffff', 'center', 600)
        text(String(speed), x, y + 78, 66, '#ffffff', 'center', 600)
        text('km/h', x, y + 124, 24, '#8fa3b5')
        if (s.working.tc || s.working.esc) text('GRIP', x - 92, y + 178, 26, '#ffb020', 'center', 700)
        if (s.working.abs) text('ABS', x + 92, y + 178, 26, '#ffb020', 'center', 700)
      })
      box(576, 0, 448, 320, () => {
        text('Tyres °C', 224, 40, 28, '#8fa3b5')
        s.wheels.forEach((w, i) => { const off = Math.abs(w.heat - TYRES[set.tyre].best), x = i % 2 ? 320 : 128, y = i < 2 ? 120 : 236; g.fillStyle = off < 22 ? '#1f7a44' : w.heat > TYRES[set.tyre].best ? '#a3341f' : '#1d5a86'; g.beginPath(); g.roundRect(x - 74, y - 42, 148, 84, 12); g.fill(); text(String(Math.round(w.heat)), x, y + 2, 52, '#fff', 'center', 600) })
      })
      box(576, 320, 448, 320, () => {
        const x = 130, y = 170, r = 96, k = r / 2
        text('g', x, 40, 28, '#8fa3b5')
        g.strokeStyle = '#2c3a48'; g.lineWidth = 3
        for (const q of [1, 2]) { g.beginPath(); g.arc(x, y, q * k, 0, 7); g.stroke() }
        g.fillStyle = '#ffb020'; g.beginPath(); g.arc(x + THREE.MathUtils.clamp(s.side / 9.81, -2, 2) * k, y + THREE.MathUtils.clamp(s.push / 9.81, -2, 2) * k, 13, 0, 7); g.fill()
        text('Boost', 336, 40, 28, '#8fa3b5'); g.fillStyle = '#17202b'; g.fillRect(262, 72, 148, 26); g.fillStyle = '#39b7ff'; g.fillRect(262, 72, 148 * s.boost, 26); text(`${(s.boost * 1.6).toFixed(1)} bar`, 336, 126, 34, '#fff', 'center', 600)
        text('Downforce', 336, 196, 28, '#8fa3b5'); text(`${Math.round((s.downF + s.downR) / 9.81)} kg`, 336, 240, 40, '#fff', 'center', 600)
      })
      box(0, 450, 576, 236, () => { text('One Pro', 288, 88, 66, '#fff', 'center', 600); text(`${HELPS[set.help].label} · ${set.auto ? 'Automatic' : 'Paddles'} · ${TYRES[set.tyre].label}`, 288, 156, 27, '#8fa3b5') })
      tex.needsUpdate = true
    },
    dispose: () => tex.dispose(),
  }
}
