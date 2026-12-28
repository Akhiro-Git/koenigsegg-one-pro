/**
 * Most of the world never moves: the land, the road, walls, houses, and their copies in the reflections. The renderer still looks
 * after each of them for every picture, which keeps the processor busy for nothing. Here that is done once, and after that only
 * what all of them share is brought up to date, such as the camera and the light.
 *
 * This works because every value that changes over time is kept in the group they share (see `T.uniform` in kit). To be safe, each
 * thing still gets its full turn now and then, and at once when anything about it has changed.
 */
import type * as THREE from 'three/webgpu'

// what the renderer answers to "does this need looking after?"
const NONE = 0, SHARED = 1, TURN = 48
type Seen = { full: number; sign: number }
type Drawn = { id: number; object: THREE.Mesh & { instanceMatrix?: THREE.BufferAttribute }; material: THREE.Material; geometry: THREE.BufferGeometry; getNodeBuilderState(): { calm?: number }; calm?: Seen }
type Nodes = { needsRefresh(o: Drawn): number; nodeFrame: { renderId: number } }

const resting = new WeakSet<THREE.Object3D>()
/** Says that these never move and never change by themselves. They may still be hidden and shown. */
export const rest = (...all: THREE.Object3D[]) => { for (const a of all) a.traverse((o) => { if ((o as THREE.Mesh).isMesh) resting.add(o) }) }

/** Changes whenever something was written into the shape or the material. */
const sign = (o: Drawn) => {
  let n = o.material.version * 31 + (o.object.instanceMatrix?.version ?? 0) * 7 + (o.geometry.index?.version ?? 0)
  const a = o.geometry.attributes
  for (const k in a) n += ((a[k] as THREE.InterleavedBufferAttribute).data ?? (a[k] as THREE.BufferAttribute)).version
  return n
}

export function calm(renderer: THREE.WebGPURenderer) {
  const nodes = (renderer as unknown as { _nodes?: Nodes })._nodes, whole = nodes?.needsRefresh
  let round = 0, awake = 0
  if (nodes && whole) nodes.needsRefresh = (o) => {
    if (!resting.has(o.object)) return whole.call(nodes, o)
    const s = (o.calm ??= { full: 0, sign: 0 }), now = sign(o), state = o.getNodeBuilderState(), id = nodes.nodeFrame.renderId
    if (awake > 0 || s.full < 4 || s.sign !== now || (o.id + round) % TURN === 0) { s.full++; s.sign = now; state.calm = id; return whole.call(nodes, o) }
    // the first of each kind brings along what they all share
    if (state.calm === id) return NONE
    state.calm = id
    return SHARED
  }
  return {
    /** Once for every picture. */
    next() { round++; if (awake > 0) awake-- },
    /** Everything is looked after in full for a few pictures, after the weather or the size of the picture has changed. */
    wake(pictures = 6) { awake = Math.max(awake, pictures) },
  }
}
