import * as THREE from 'three'

/** The rear wing, hung from the two fins that the bodywork already has. It lies flat to go fast and stands up to brake. */
export function makeWing() {
  const chord = 0.3, half = 0.66, rows = 24, cols = 40, pos: number[] = [], index: number[] = []
  for (let i = 0; i <= cols; i++) {
    const k = (i / cols) * 2 - 1, x = k * half, tip = Math.abs(k) ** 3, c = chord * (1 - 0.16 * tip), droop = -0.03 * tip
    for (let j = 0; j <= rows; j++) {
      // round the outline: 0 and 1 are the back edge, the front edge is in the middle
      const a = (j / rows) * Math.PI * 2, u = (1 + Math.cos(a)) / 2, thick = 0.6 * 0.12 * (1.4845 * Math.sqrt(u) - 0.63 * u - 1.758 * u * u + 1.4215 * u ** 3 - 0.5075 * u ** 4), bend = -0.05 * Math.sin(Math.PI * u ** 0.8)
      pos.push(x, (bend + (j <= rows / 2 ? thick : -thick)) * c + droop, (0.3 - u) * c)
    }
  }
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) { const a = i * (rows + 1) + j, b = a + rows + 1; index.push(a, a + 1, b, b, a + 1, b + 1) }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setIndex(index)
  g.computeVertexNormals()
  const m = new THREE.MeshPhysicalMaterial({ color: '#15171a', metalness: 0.3, roughness: 0.38, clearcoat: 1, clearcoatRoughness: 0.05, side: THREE.DoubleSide }), wing = new THREE.Group(), blade = new THREE.Mesh(g, m)
  wing.add(blade)
  for (const s of [1, -1]) {
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.085, 0.27), m)
    plate.position.set(s * half, -0.04, -0.05)
    wing.add(plate)
  }
  wing.traverse((o) => { o.castShadow = true })
  wing.position.set(0, 1.035, -1.93)
  wing.name = 'wing'
  return wing
}
export const tiltWing = (wing: THREE.Object3D, k: number) => { wing.rotation.x = 0.02 - k * 0.62; wing.position.y = 1.035 + k * 0.05 }
