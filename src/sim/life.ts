import * as THREE from 'three'
import { dice } from '../drive/noise'
import type { CarState } from './chassis'
import { buildFleet, parkedCar, SHARE } from './fleet'
import { buildPeople, makeCrowd } from './people'
import { buildPets } from './pets'
import { makeTraffic } from './traffic'

export const FACES = 16
/** The other cars and the people of the city. */
export function buildLife(cars: ArrayBuffer, people: ArrayBuffer, pictures: THREE.Texture[], spots: { x: number; z: number; yaw: number }[], light: boolean) {
  const group = new THREE.Group(), many = light ? 10 : 26, fleet = buildFleet(cars, light ? 60 : 150, light ? 14 : 34), r = dice(9)
  const traffic = makeTraffic(fleet.size, SHARE, many), parked = spots.map((s) => parkedCar(fleet, s.x, s.z, s.yaw, r))
  const bodies = buildPeople(people, pictures, pictures.map((_, i) => i), light ? 8 : 16, light ? 10 : 24), crowd = makeCrowd(pictures.length, bodies.speeds, light ? 14 : 40)
  const pets = buildPets(light ? 2 : 3)
  group.add(fleet.group, bodies.group, pets.group)
  return {
    group, traffic, crowd, pets, small: [bodies.group, pets.group] as THREE.Object3D[],
    /** `share` is how many of the people are out. Gives how hard the player hit another car. */
    update(me: CarState, dt: number, t: number, look: number, wet: number, share: number) {
      traffic.update(me, dt, t, look, wet, crowd)
      crowd.update(me, traffic.cars, dt, t, share, look)
      pets.update(me, dt, t)
      return traffic.collide(me)
    },
    reset() { traffic.reset(); crowd.reset(); pets.reset() },
    draw(at: THREE.Vector3, t: number) { fleet.draw(traffic.cars, parked, at, t); bodies.draw(crowd.people, at); pets.draw(at) },
  }
}
export type Life = ReturnType<typeof buildLife>
