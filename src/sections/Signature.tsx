import { MAKER } from '../brand'
import { SIGNATURE } from '../signature'

export function Signature({ cut, className }: { cut: keyof typeof SIGNATURE; className: string }) {
  const { box, d } = SIGNATURE[cut]
  return <svg role="img" aria-label={MAKER} viewBox={box} className={className}><path fill="currentColor" fillRule="evenodd" d={d} /></svg>
}
