import * as THREE from 'three'

/** Where the wiper turns, and the way its arm lies when it rests, in the car's own axes. */
export const WIPER = { x: 0, y: 0.772, z: 1.19 }, ARM = new THREE.Vector3(0, 0.447, -0.894), OUT = new THREE.Vector3(0, 0.894, 0.447)
const TURN = 1.7, HALF = 1.05 // seconds for there and back, and how far it goes to each side
/** The angle of the wiper at a moment, to the driver's side and to the other. */
export const wiperAt = (t: number) => HALF * Math.cos((t / TURN) * 2 * Math.PI)
