import type { RefObject } from 'react'
import { inlandRoads, LAKE, road, type Point } from './track'

const line = (pts: Point[]) => `M${pts.filter((_, i) => i % 6 === 0 || i === pts.length - 1).map((p) => `${Math.round(p.x)} ${Math.round(p.z)}`).join('L')}`
const SHORE = `${line(road)}Z`
/** The island from above, with every road. The game moves the arrow. */
export function RoadMap({ marker }: { marker: RefObject<SVGGElement | null> }) {
  return (
    <svg aria-hidden viewBox="-900 -860 1860 1840" className="h-40 w-40 md:h-52 md:w-52" fill="none" strokeLinejoin="round" strokeLinecap="round">
      <path d={SHORE} fill="rgb(17 18 20 / 0.42)" stroke="rgb(17 18 20 / 0.42)" strokeWidth={90} />
      <circle cx={LAKE.x} cy={LAKE.z} r={LAKE.r} fill="rgb(150 195 225 / 0.65)" />
      {inlandRoads.map((t, i) => <path key={i} d={line(t.pts)} stroke="#fff" strokeOpacity={t.dirt ? 0.75 : 1} strokeWidth={t.dirt ? 16 : 26} strokeDasharray={t.dirt ? '4 34' : undefined} />)}
      <path d={SHORE} stroke="#fff" strokeWidth={32} />
      <g ref={marker}><path d="M0 105L72 -75L0 -32L-72 -75Z" fill="#ff3b30" stroke="#fff" strokeWidth={18} /></g>
    </svg>
  )
}
