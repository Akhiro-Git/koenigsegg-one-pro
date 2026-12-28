/** Works out the land and where the trees stand, on several processor cores at once, so that the page stays awake meanwhile. */
import { coverRows, FINE, fineRows, netRows } from './chart'
import { plant, type Tree } from './plant'
import { NET, useNet } from './world'

type Land = { fine: Float32Array; cover: Uint8Array; trees: Tree[] }
let land: Land | undefined
/** What came out. Only there after `survey`. */
export function surveyed() { if (!land) throw new Error('the land has not been worked out yet'); return land }

const strips = (rows: number, n: number) => Array.from({ length: n }, (_, i) => [Math.round((rows * i) / n), Math.round((rows * (i + 1)) / n)])
/** `tell` hears after each finished piece how much of the work is done, from 0 to 1. */
export async function survey(tell: (done: number) => void) {
  if (land) return land
  const net = new Float32Array(NET.nx * NET.nz), fine = new Float32Array(FINE.w * FINE.h * 2), cover = new Uint8Array(NET.nx * NET.nz * 4), hands: Worker[] = []
  // how long each kind of work takes, all its pieces together
  const cost = { net: 36, fine: 51, cover: 5, trees: 8 }
  let done = 0
  const add = (n: number) => tell(Math.min(1, (done += n) / 100))
  try {
    const waiting = new Map<number, { yes(v: unknown): void; no(e: Error): void }>(), idle: Worker[] = [], queue: ((w: Worker) => void)[] = []
    let id = 0
    const fail = () => { for (const w of waiting.values()) w.no(new Error('a helper stopped')); waiting.clear() }
    for (let i = 0; i < Math.max(2, Math.min(6, (navigator.hardwareConcurrency || 4) - 2)); i++) {
      const w = new Worker(new URL('./survey.worker.ts', import.meta.url), { type: 'module' })
      w.onerror = fail
      w.onmessage = ({ data }) => { waiting.get(data.id)?.yes(data.out); waiting.delete(data.id); const next = queue.shift(); if (next) next(w); else idle.push(w) }
      hands.push(w); idle.push(w)
    }
    const ask = <R>(what: string, from = 0, to = 0) => new Promise<R>((yes, no) => {
      const go = (w: Worker) => { waiting.set(++id, { yes: yes as (v: unknown) => void, no }); w.postMessage({ id, what, from, to }) }, w = idle.pop()
      if (w) go(w); else queue.push(go)
    })
    const share = async (what: 'net' | 'fine' | 'cover', rows: number, n: number, into: Float32Array | Uint8Array) => { await Promise.all(strips(rows, n).map(async ([from, to]) => { into.set(await ask<Float32Array>(what, from, to), (into.length / rows) * from); add(cost[what] / n) })) }
    await share('net', NET.nz, 20, net)
    useNet(net); for (const w of hands) w.postMessage({ what: 'use', net })
    const [trees] = await Promise.all([ask<Tree[]>('trees').then((t) => { add(cost.trees); return t }), share('cover', NET.nz, 16, cover), share('fine', FINE.h, 12, fine)])
    land = { fine, cover, trees }
  } catch (e) {
    // without helpers it is all done here, one after the other
    console.warn(e); net.set(netRows(0, NET.nz)); useNet(net); land = { fine: fineRows(0, FINE.h), cover: coverRows(0, NET.nz), trees: plant() }
  }
  for (const w of hands) w.terminate()
  tell(1)
  return land
}
