import * as THREE from 'three'

type Puff = { x: number; y: number; z: number; vx: number; vy: number; vz: number; age: number; long: number; size: number; much: number }
/** Water mist and snow powder thrown up by the wheels. A fixed number of soft puffs, the oldest is used again first. */
export function buildSpray(most: number) {
  const at = new THREE.InstancedBufferAttribute(new Float32Array(most * 4), 4), much = new THREE.InstancedBufferAttribute(new Float32Array(most), 1), quad = new THREE.PlaneGeometry(2, 2), g = new THREE.InstancedBufferGeometry()
  g.index = quad.index; g.setAttribute('position', quad.getAttribute('position')); g.setAttribute('aAt', at); g.setAttribute('aMuch', much)
  at.setUsage(THREE.DynamicDrawUsage); much.setUsage(THREE.DynamicDrawUsage)
  const tone = { value: new THREE.Color() }, mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { uTone: tone },
    vertexShader: 'attribute vec4 aAt; attribute float aMuch; varying vec2 vU; varying float vA; void main() { vU = position.xy; vec4 c = viewMatrix * vec4(aAt.xyz, 1.0); vA = aMuch * smoothstep(0.8, 3.0, -c.z); c.xy += position.xy * aAt.w; gl_Position = vA > 0.0 ? projectionMatrix * c : vec4(2.0, 2.0, 2.0, 1.0); }',
    fragmentShader: 'varying vec2 vU; varying float vA; uniform vec3 uTone; void main() { float a = max(0.0, 1.0 - dot(vU, vU)); gl_FragColor = vec4(uTone, a * a * vA); }',
  })), puffs: Puff[] = Array.from({ length: most }, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, age: 9, long: 1, size: 1, much: 0 }))
  mesh.frustumCulled = false; mesh.renderOrder = 7; mesh.visible = false
  let next = 0, owed = 0, last = 0
  return {
    mesh, tone,
    /** from: the cars near by, with their speed. much is how wet or snowy the road is. */
    update(from: { x: number; y: number; z: number; yaw: number; speed: number; wide: number; back: number }[], much_: number, snow: boolean, dt: number) {
      if (much_ < 0.05 && last < 0.05) { mesh.visible = false; return }
      last = Math.max(much_, last - dt * 0.5); mesh.visible = true
      for (const c of from) {
        if (Math.abs(c.speed) < 7) continue
        owed += Math.min(1, Math.abs(c.speed) / 30) * much_ * dt * 52
        for (; owed > 1; owed--) {
          const p = puffs[next], side = Math.random() < 0.5 ? -1 : 1, sin = Math.sin(c.yaw), cos = Math.cos(c.yaw), a = side * c.wide + (Math.random() - 0.5) * 0.3, b = -c.back - Math.random() * 0.4, k = Math.min(1.3, Math.abs(c.speed) / 34)
          next = (next + 1) % most
          Object.assign(p, { x: c.x + a * cos + b * sin, y: c.y + 0.22, z: c.z + b * cos - a * sin, vx: sin * c.speed * 0.35 + (Math.random() - 0.5) * 1.6, vz: cos * c.speed * 0.35 + (Math.random() - 0.5) * 1.6, vy: 0.6 + Math.random() * 1.6 * k, age: 0, long: 0.55 + Math.random() * 0.6, size: 0.22 + 0.25 * Math.random(), much: (snow ? 0.42 : 0.2) * k })
        }
      }
      const slow = Math.exp(-2.2 * dt)
      puffs.forEach((p, i) => {
        p.age += dt
        const u = p.age / p.long
        if (u >= 1) { much.array[i] = 0; return }
        p.vx *= slow; p.vz *= slow; p.vy = p.vy * slow - (snow ? 0.5 : 1.1) * dt
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt
        at.setXYZW(i, p.x, p.y, p.z, p.size * (1 + 3.6 * u)); much.array[i] = p.much * (1 - u) * Math.min(1, u * 8)
      })
      at.needsUpdate = much.needsUpdate = true
    },
  }
}
