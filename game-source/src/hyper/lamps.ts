import * as THREE from 'three/webgpu'
import { T } from './kit'
const { uniform } = T
/** The headlights that are near: place and direction, with their strength in b.w. */
export const LAMPS = Array.from({ length: 6 }, () => ({ a: uniform(new THREE.Vector4()), b: uniform(new THREE.Vector4(0, 0, 1, 0)) })), TAIL = { a: uniform(new THREE.Vector4()), b: uniform(new THREE.Vector3(0, 0, 1)), c: uniform(new THREE.Vector3(1, 0, 0)) }
