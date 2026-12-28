import { coverRows, fineRows, netRows } from './chart'
import { plant } from './plant'
import { useNet } from './world'

/** One helper on another processor core: it is sent a piece of work and sends back what came out. */
const work = { net: netRows, fine: fineRows, cover: coverRows }
self.onmessage = ({ data }: MessageEvent<{ id: number; what: 'use' | 'trees' | keyof typeof work; from: number; to: number; net: Float32Array }>) => {
  if (data.what === 'use') { useNet(data.net); return }
  const out = data.what === 'trees' ? plant() : work[data.what](data.from, data.to)
  ;(self as unknown as { postMessage(m: unknown, t: Transferable[]): void }).postMessage({ id: data.id, out }, Array.isArray(out) ? [] : [out.buffer as ArrayBuffer])
}
